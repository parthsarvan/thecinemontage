import SwiftUI
import Observation

enum AppTheme: String, CaseIterable, Identifiable {
    case dark
    case light

    var id: String { rawValue }

    var colorScheme: ColorScheme {
        self == .light ? .light : .dark
    }

    var label: String {
        self == .light ? "Light" : "Dark"
    }

    var toggleSymbol: String {
        self == .light ? "circle.lefthalf.filled" : "sun.max.fill"
    }

    var toggleAccessibilityLabel: String {
        self == .light ? "Switch to Dark Mode" : "Switch to Light Mode"
    }
}

enum ExploreScoreSource: String, Equatable {
    case founders
    case critics
}

struct ExploreFilterPreset: Equatable {
    let id = UUID()
    var type: MediaType? = nil
    var status: ExploreReleaseStatus = .released
    var tier: VerdictTier? = nil
    var windowDays: Int? = nil
    var source: ExploreScoreSource = .founders
    var sort: ExploreSortOption = .newest
}

/// Payload for spawning a dedicated, exact-16:9 Cinema Screen trailer window in visionOS.
struct SpatialTrailerPayload: Codable, Hashable {
    let trailerKey: String
    let title: String
    let slug: String
    let foundersCutScore: Double
    let foundersCutTag: String
    let criticScore: Double?
    let roomScore: Double?
    let isUpcoming: Bool
}

/// Payload for spawning a borderless floating 3D Wall Poster lightbox in the user's room!
struct SpatialPosterPayload: Codable, Hashable {
    let slug: String
    let title: String
    let posterUrl: String
    let releaseYear: Int
    let foundersCutScore: Double
    let foundersCutTag: String
    let criticScore: Double?
    let roomScore: Double?
    let isUpcoming: Bool
}

@MainActor
@Observable
final class AppState {
    private static let themeStorageKey = "cinemontage_theme"

    var theme: AppTheme = {
        let saved = UserDefaults.standard.string(forKey: "cinemontage_theme")
        return saved == AppTheme.light.rawValue ? .light : .dark
    }()

    func setTheme(_ next: AppTheme) {
        guard theme != next else { return }
        theme = next
        UserDefaults.standard.set(next.rawValue, forKey: Self.themeStorageKey)
    }

    func toggleTheme() {
        setTheme(theme == .dark ? .light : .dark)
    }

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
    var showWrappedSheet = false
    var showAccountSheet = false
    var pendingExplorePreset: ExploreFilterPreset? = nil
    /// Toggles visionOS preferredSurroundingsEffect(.systemDark) to dim the physical room like a cinema.
    var isScreeningModeDimmed = false

    func openExplore(preset: ExploreFilterPreset) {
        pendingExplorePreset = preset
    }
    var pendingDeepLinkSlug: String? = nil
    var lastUpdatedTitle: PublicTitleDTO? = nil
    var lastUpdatedTimestamp: Date = .distantPast

    // v1.3 Social, Diary & OAuth state
    var followingIDs: Set<String> = []
    var blockedIDs: Set<String> = []
    var blockedUsers: [BlockedUserDTO] = []
    var diaryByTitleID: [String: DiaryEntrySummaryDTO] = [:]
    var oauthGoogleEnabled = true
    var oauthAppleEnabled = true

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
        followingIDs = []
        blockedIDs = []
        blockedUsers = []
        diaryByTitleID = [:]
    }

    func presentAuth(_ mode: AuthSheetMode = .login) {
        authSheetInitialMode = mode
        if showAccountSheet || showNotificationsSheet || showWrappedSheet {
            showAccountSheet = false
            showNotificationsSheet = false
            showWrappedSheet = false
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(320))
                showAuthSheet = true
            }
        } else {
            showAuthSheet = true
        }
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

    func signInWithApple(identityToken: String, name: String?) async throws {
        let res = try await APIClient.shared.signInWithAppleNative(
            identityToken: identityToken,
            name: name
        )
        if let token = res.token {
            KeychainHelper.saveToken(token)
        }
        self.user = res.user
        self.showAuthSheet = false
        await refreshUserLibrary()
        await PushNotificationManager.shared.syncCachedTokenIfSignedIn()
    }

    func completeOAuthTokenLogin(_ token: String) async throws {
        KeychainHelper.saveToken(token)
        guard let me = try await APIClient.shared.fetchMe() else {
            KeychainHelper.deleteToken()
            throw APIError.serverError("Could not complete sign-in. Please try again.")
        }
        self.user = me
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

    /// Fetches all 6 user library endpoints in parallel and commits them in ONE single @MainActor
    /// batch so cold launch triggers 1 SwiftUI observation update instead of 6–7 staggered redraws.
    func refreshUserLibrary() async {
        guard user != nil else { return }

        async let watchlistTask = try? APIClient.shared.fetchWatchlist()
        async let notifyingTask = try? APIClient.shared.fetchNotifying()
        async let notificationsTask = try? APIClient.shared.fetchNotifications()
        async let followingTask = try? APIClient.shared.fetchFollowingIds()
        async let blockedTask = try? APIClient.shared.fetchBlockedUsers()
        async let diaryTask = try? APIClient.shared.fetchDiary()

        let (wRes, nRes, aRes, fRes, bRes, dRes) = await (
            watchlistTask,
            notifyingTask,
            notificationsTask,
            followingTask,
            blockedTask,
            diaryTask
        )

        if let wRes {
            self.watchlistTitles = wRes.titles
            self.watchlistIDs = Set(wRes.titleIds)
        }
        if let nRes {
            self.notifyingIDs = Set(nRes.titleIds)
        }
        if let aRes {
            self.notifications = aRes.notifications
            self.unreadNotificationCount = aRes.unreadCount
        }
        if let fRes {
            self.followingIDs = Set(fRes)
        }
        if let bRes {
            self.blockedIDs = Set(bRes.blockedIds)
            self.blockedUsers = bRes.blocked
        }
        if let dRes {
            self.diaryByTitleID = dRes
        }
    }

    func refreshFollowing() async {
        guard user != nil else {
            followingIDs = []
            return
        }
        if let ids = try? await APIClient.shared.fetchFollowingIds() {
            followingIDs = Set(ids)
        }
    }

    func refreshBlocked() async {
        guard user != nil else {
            blockedIDs = []
            blockedUsers = []
            return
        }
        if let res = try? await APIClient.shared.fetchBlockedUsers() {
            blockedIDs = Set(res.blockedIds)
            blockedUsers = res.blocked
        }
    }

    func refreshDiary() async {
        guard user != nil else {
            diaryByTitleID = [:]
            return
        }
        if let map = try? await APIClient.shared.fetchDiary() {
            diaryByTitleID = map
        }
    }

    func toggleFollow(memberId: String) async -> (following: Bool, followerCount: Int)? {
        guard user != nil else {
            presentAuth(.register)
            return nil
        }
        let wasFollowing = followingIDs.contains(memberId)
        if wasFollowing {
            followingIDs.remove(memberId)
        } else {
            followingIDs.insert(memberId)
        }
        do {
            let res = try await APIClient.shared.toggleFollow(memberId: memberId)
            if res.following {
                followingIDs.insert(memberId)
            } else {
                followingIDs.remove(memberId)
            }
            return (res.following, res.followerCount)
        } catch {
            await refreshFollowing()
            return nil
        }
    }

    func blockUser(memberId: String) async -> Bool {
        guard user != nil else {
            presentAuth(.login)
            return false
        }
        do {
            let ok = try await APIClient.shared.blockUser(memberId: memberId)
            if ok {
                blockedIDs.insert(memberId)
                followingIDs.remove(memberId)
                await refreshBlocked()
            }
            return ok
        } catch {
            return false
        }
    }

    func unblockUser(memberId: String) async -> Bool {
        guard user != nil else { return false }
        do {
            _ = try await APIClient.shared.unblockUser(memberId: memberId)
            blockedIDs.remove(memberId)
            blockedUsers.removeAll { $0.id == memberId }
            return true
        } catch {
            return false
        }
    }

    func removeFollower(followerId: String) async -> Int? {
        guard user != nil else { return nil }
        let res = try? await APIClient.shared.removeFollower(followerId: followerId)
        return res?.followerCount
    }

    func logDiary(titleId: String, venue: WatchVenue) async -> Bool {
        guard user != nil else {
            presentAuth(.register)
            return false
        }
        let previous = diaryByTitleID[titleId]
        diaryByTitleID[titleId] = DiaryEntrySummaryDTO(
            venue: venue,
            watchedOn: ISO8601DateFormatter().string(from: Date())
        )
        do {
            let saved = try await APIClient.shared.logDiary(titleId: titleId, venue: venue)
            diaryByTitleID[titleId] = saved
            return true
        } catch {
            if let previous {
                diaryByTitleID[titleId] = previous
            } else {
                diaryByTitleID.removeValue(forKey: titleId)
            }
            return false
        }
    }

    func removeDiary(titleId: String) async {
        guard user != nil else { return }
        let previous = diaryByTitleID.removeValue(forKey: titleId)
        do {
            try await APIClient.shared.removeDiary(titleId: titleId)
        } catch {
            if let previous {
                diaryByTitleID[titleId] = previous
            }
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
