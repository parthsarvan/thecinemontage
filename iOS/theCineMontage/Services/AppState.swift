import SwiftUI
import Observation

@MainActor
@Observable
final class AppState {
    var user: AuthUser?
    var isAuthLoading = true
    var showAuthSheet = false
    var authSheetInitialMode: AuthSheetMode = .login

    var watchlistTitles: [PublicTitleDTO] = []
    var watchlistIDs: Set<String> = []

    enum AuthSheetMode {
        case login
        case register
    }

    func bootstrap() async {
        isAuthLoading = true
        defer { isAuthLoading = false }

        if KeychainHelper.loadToken() == nil {
            user = nil
            watchlistTitles = []
            watchlistIDs = []
            return
        }

        do {
            let me = try await APIClient.shared.fetchMe()
            self.user = me
            if me != nil {
                await refreshWatchlist()
            } else {
                KeychainHelper.deleteToken()
            }
        } catch {
            self.user = nil
        }
    }

    func presentAuth(_ mode: AuthSheetMode = .login) {
        authSheetInitialMode = mode
        showAuthSheet = true
    }

    func signIn(email: String, password: String) async throws {
        let res = try await APIClient.shared.login(email: email, password: password)
        if let token = res.token {
            KeychainHelper.saveToken(token)
        }
        self.user = res.user
        self.showAuthSheet = false
        await refreshWatchlist()
    }

    func register(name: String, email: String, password: String) async throws {
        let res = try await APIClient.shared.register(name: name, email: email, password: password)
        if let token = res.token {
            KeychainHelper.saveToken(token)
        }
        self.user = res.user
        self.showAuthSheet = false
        await refreshWatchlist()
    }

    func signOut() {
        KeychainHelper.deleteToken()
        self.user = nil
        self.watchlistTitles = []
        self.watchlistIDs = []
    }

    func refreshWatchlist() async {
        guard user != nil else {
            watchlistTitles = []
            watchlistIDs = []
            return
        }
        do {
            let res = try await APIClient.shared.fetchWatchlist()
            self.watchlistTitles = res.titles
            self.watchlistIDs = Set(res.titleIds)
        } catch {
            // Keep previous state on transient network error
        }
    }

    func toggleWatchlist(for title: PublicTitleDTO) async -> Bool {
        guard user != nil else {
            presentAuth(.register)
            return false
        }

        let wasInList = watchlistIDs.contains(title.id)
        // Optimistic update for ultra-snappy feel
        if wasInList {
            watchlistIDs.remove(title.id)
            watchlistTitles.removeAll { $0.id == title.id }
        } else {
            watchlistIDs.insert(title.id)
            watchlistTitles.insert(title, at: 0)
        }

        do {
            let serverState = try await APIClient.shared.toggleWatchlist(titleId: title.id)
            if serverState {
                watchlistIDs.insert(title.id)
                if !watchlistTitles.contains(where: { $0.id == title.id }) {
                    watchlistTitles.insert(title, at: 0)
                }
            } else {
                watchlistIDs.remove(title.id)
                watchlistTitles.removeAll { $0.id == title.id }
            }
            return serverState
        } catch {
            await refreshWatchlist()
            return wasInList
        }
    }

    func watchlist(for type: MediaType?) -> [PublicTitleDTO] {
        guard let type else { return watchlistTitles }
        return watchlistTitles.filter { $0.type == type }
    }
}
