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

    var notifyingIDs: Set<String> = []
    var notifications: [AppNotificationDTO] = []
    var unreadNotificationCount: Int = 0
    var showNotificationsSheet = false
    var pendingDeepLinkSlug: String? = nil
    var lastUpdatedTitle: PublicTitleDTO? = nil
    var lastUpdatedTimestamp: Date = .distantPast

    enum AuthSheetMode {
        case login
        case register
    }

    func bootstrap() async {
        isAuthLoading = true
        defer { isAuthLoading = false }

        if KeychainHelper.loadToken() == nil {
            clearUserLibrary()
            return
        }

        do {
            let me = try await APIClient.shared.fetchMe()
            self.user = me
            if me != nil {
                await refreshUserLibrary()
                await PushNotificationManager.shared.syncCachedTokenIfSignedIn()
            } else {
                KeychainHelper.deleteToken()
                clearUserLibrary()
            }
        } catch {
            self.user = nil
        }
    }

    private func clearUserLibrary() {
        user = nil
        watchlistTitles = []
        watchlistIDs = []
        notifyingIDs = []
        notifications = []
        unreadNotificationCount = 0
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
        await refreshUserLibrary()
        await PushNotificationManager.shared.syncCachedTokenIfSignedIn()
    }

    func register(name: String, email: String, password: String) async throws {
        let res = try await APIClient.shared.register(name: name, email: email, password: password)
        if let token = res.token {
            KeychainHelper.saveToken(token)
        }
        self.user = res.user
        self.showAuthSheet = false
        await refreshUserLibrary()
        await PushNotificationManager.shared.syncCachedTokenIfSignedIn()
    }

    func signOut() {
        Task {
            await PushNotificationManager.shared.unregisterOnSignOut()
        }
        KeychainHelper.deleteToken()
        clearUserLibrary()
    }

    func refreshUserLibrary() async {
        await withTaskGroup(of: Void.self) { group in
            group.addTask { await self.refreshWatchlist() }
            group.addTask { await self.refreshNotifying() }
            group.addTask { await self.refreshNotifications() }
        }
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

    func refreshNotifying() async {
        guard user != nil else {
            notifyingIDs = []
            return
        }
        do {
            let res = try await APIClient.shared.fetchNotifying()
            self.notifyingIDs = Set(res.titleIds)
        } catch {
            // Keep previous state
        }
    }

    func refreshNotifications() async {
        guard user != nil else {
            notifications = []
            unreadNotificationCount = 0
            return
        }
        do {
            let res = try await APIClient.shared.fetchNotifications()
            self.notifications = res.notifications
            self.unreadNotificationCount = res.unreadCount
        } catch {
            // Keep previous state
        }
    }

    func toggleWatchlist(for title: PublicTitleDTO) async -> Bool {
        guard user != nil else {
            presentAuth(.register)
            return false
        }

        let wasInList = watchlistIDs.contains(title.id)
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

    func toggleNotify(for title: PublicTitleDTO) async -> (interested: Bool, notifyCount: Int)? {
        guard user != nil else {
            presentAuth(.register)
            return nil
        }

        let wasNotifying = notifyingIDs.contains(title.id)
        if wasNotifying {
            notifyingIDs.remove(title.id)
        } else {
            notifyingIDs.insert(title.id)
            // Ask for native iOS push permission at the exact moment user wants an alert!
            await PushNotificationManager.shared.requestPermissionIfNeeded()
        }

        do {
            let res = try await APIClient.shared.toggleNotify(titleId: title.id)
            if res.interested {
                notifyingIDs.insert(title.id)
            } else {
                notifyingIDs.remove(title.id)
            }
            return (res.interested, res.notifyCount)
        } catch {
            await refreshNotifying()
            return nil
        }
    }

    func markNotificationRead(_ item: AppNotificationDTO) async {
        if let idx = notifications.firstIndex(where: { $0.id == item.id }), !notifications[idx].read {
            let existing = notifications[idx]
            notifications[idx] = AppNotificationDTO(
                id: existing.id,
                type: existing.type,
                heading: existing.heading,
                message: existing.message,
                linkSlug: existing.linkSlug,
                posterUrl: existing.posterUrl,
                read: true,
                createdAt: existing.createdAt
            )
            unreadNotificationCount = max(0, unreadNotificationCount - 1)
        }
        if let count = try? await APIClient.shared.markNotificationRead(id: item.id) {
            unreadNotificationCount = count
        }
    }

    func markAllNotificationsRead() async {
        notifications = notifications.map { n in
            AppNotificationDTO(
                id: n.id,
                type: n.type,
                heading: n.heading,
                message: n.message,
                linkSlug: n.linkSlug,
                posterUrl: n.posterUrl,
                read: true,
                createdAt: n.createdAt
            )
        }
        unreadNotificationCount = 0
        if let count = try? await APIClient.shared.markAllNotificationsRead() {
            unreadNotificationCount = count
        }
    }

    func broadcastUpdatedTitle(_ updated: PublicTitleDTO) {
        lastUpdatedTitle = updated
        lastUpdatedTimestamp = Date()
        if let idx = watchlistTitles.firstIndex(where: { $0.id == updated.id }) {
            watchlistTitles[idx] = updated
        }
    }

    func watchlist(for type: MediaType?) -> [PublicTitleDTO] {
        guard let type else { return watchlistTitles }
        return watchlistTitles.filter { $0.type == type }
    }
}
