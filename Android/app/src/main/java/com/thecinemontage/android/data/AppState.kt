package com.thecinemontage.android.data

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.thecinemontage.android.models.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import java.time.Instant

enum class AuthSheetMode { LOGIN, REGISTER }

enum class ExploreReleaseStatus { RELEASED, UPCOMING, ALL }

enum class ExploreScoreSource { FOUNDERS, CRITICS }

enum class ExploreSortOption(val label: String) {
    NEWEST("Newest Release"),
    CRITICS("Highest Approved Critics"),
    FOUNDERS_CUT("Highest Founder's Cut"),
    ROOM("Highest The Room"),
}

data class ExploreFilterPreset(
    val type: MediaType? = null,
    val status: ExploreReleaseStatus = ExploreReleaseStatus.RELEASED,
    val source: ExploreScoreSource = ExploreScoreSource.FOUNDERS,
    val tier: VerdictTier? = null,
    val windowDays: Int? = null,
    val sort: ExploreSortOption = ExploreSortOption.NEWEST,
    val requestId: Long = System.nanoTime(),
)

enum class AppTheme(val rawValue: String) {
    DARK("dark"),
    LIGHT("light");

    companion object {
        fun fromRaw(raw: String?): AppTheme = if (raw == "light") LIGHT else DARK
    }
}

class AppState {
    var theme by mutableStateOf(AppTheme.DARK)
        private set

    var user by mutableStateOf<AuthUser?>(null)
    var isAuthLoading by mutableStateOf(true)
    var showAuthSheet by mutableStateOf(false)
    var authSheetInitialMode by mutableStateOf(AuthSheetMode.LOGIN)

    var watchlistTitles by mutableStateOf<List<PublicTitleDTO>>(emptyList())
    var watchlistIds by mutableStateOf<Set<String>>(emptySet())

    var notifyingIds by mutableStateOf<Set<String>>(emptySet())
    var notifications by mutableStateOf<List<AppNotificationDTO>>(emptyList())
    var unreadNotificationCount by mutableIntStateOf(0)
    var showNotificationsSheet by mutableStateOf(false)
    var openAccountRequestTick by mutableLongStateOf(0L)
    var pendingExplorePreset by mutableStateOf<ExploreFilterPreset?>(null)

    fun openAccount() {
        openAccountRequestTick = System.currentTimeMillis()
    }

    fun openExplore(preset: ExploreFilterPreset) {
        pendingExplorePreset = preset
    }

    // v1.3–1.5 Social, Diary & OAuth state
    var followingIds by mutableStateOf<Set<String>>(emptySet())
    var blockedIds by mutableStateOf<Set<String>>(emptySet())
    var blockedUsers by mutableStateOf<List<BlockedUserDTO>>(emptyList())
    var diaryByTitleId by mutableStateOf<Map<String, DiaryEntrySummaryDTO>>(emptyMap())
    var oauthGoogleEnabled by mutableStateOf(true)

    // Instant 0ms Room/Critic score synchronization across Home, Movies, TV Series, Explore & Watchlist
    var lastUpdatedTitle by mutableStateOf<PublicTitleDTO?>(null)
    var lastUpdatedTimestamp by mutableLongStateOf(0L)

    // Deep links (App Links & Notification Alerts)
    var pendingDeepLinkSlug by mutableStateOf<String?>(null)
    // Contextual Android 13+ notification permission trigger (fires when tapping Notify Me)
    var notificationPermissionRequestTick by mutableLongStateOf(0L)

    fun loadSavedTheme() {
        theme = AppTheme.fromRaw(TokenStore.loadTheme())
    }

    fun updateTheme(next: AppTheme) {
        if (theme == next) return
        theme = next
        TokenStore.saveTheme(next.rawValue)
    }

    fun toggleTheme() {
        updateTheme(if (theme == AppTheme.DARK) AppTheme.LIGHT else AppTheme.DARK)
    }

    suspend fun bootstrap() {
        loadSavedTheme()
        isAuthLoading = true
        try {
            runCatching { ApiClient.fetchOAuthStatus() }.onSuccess {
                oauthGoogleEnabled = it.google
            }
            if (TokenStore.loadToken() == null) {
                clearUserLibrary()
                return
            }
            val me = runCatching { ApiClient.fetchMe() }.getOrNull()
            if (me != null) {
                user = me
                refreshUserLibrary()
                PushNotificationHelper.syncTokenIfSignedIn()
            } else {
                TokenStore.deleteToken()
                clearUserLibrary()
            }
        } finally {
            isAuthLoading = false
        }
    }

    private fun clearUserLibrary() {
        user = null
        watchlistTitles = emptyList()
        watchlistIds = emptySet()
        notifyingIds = emptySet()
        notifications = emptyList()
        unreadNotificationCount = 0
        followingIds = emptySet()
        blockedIds = emptySet()
        blockedUsers = emptyList()
        diaryByTitleId = emptyMap()
    }

    fun presentAuth(mode: AuthSheetMode = AuthSheetMode.LOGIN) {
        authSheetInitialMode = mode
        showAuthSheet = true
    }

    suspend fun signIn(email: String, password: String) {
        val res = ApiClient.login(email, password)
        res.token?.let { TokenStore.saveToken(it) }
        user = res.user
        showAuthSheet = false
        refreshUserLibrary()
        PushNotificationHelper.syncTokenIfSignedIn()
    }

    suspend fun register(name: String, email: String, password: String) {
        val res = ApiClient.register(name, email, password)
        res.token?.let { TokenStore.saveToken(it) }
        user = res.user
        showAuthSheet = false
        refreshUserLibrary()
        PushNotificationHelper.syncTokenIfSignedIn()
    }

    suspend fun completeOAuthTokenLogin(token: String) {
        TokenStore.saveToken(token)
        val me = ApiClient.fetchMe()
            ?: run {
                TokenStore.deleteToken()
                throw ApiException("Could not complete Google sign-in. Please try again.")
            }
        user = me
        showAuthSheet = false
        refreshUserLibrary()
        PushNotificationHelper.syncTokenIfSignedIn()
    }

    fun signOut() {
        PushNotificationHelper.unregisterOnSignOut()
        TokenStore.deleteToken()
        clearUserLibrary()
    }

    suspend fun refreshUserLibrary() = coroutineScope {
        val w = async { refreshWatchlist() }
        val n = async { refreshNotifying() }
        val a = async { refreshNotifications() }
        val f = async { refreshFollowing() }
        val b = async { refreshBlocked() }
        val d = async { refreshDiary() }
        w.await(); n.await(); a.await(); f.await(); b.await(); d.await()
    }

    suspend fun refreshWatchlist() {
        if (user == null) {
            watchlistTitles = emptyList()
            watchlistIds = emptySet()
            return
        }
        runCatching { ApiClient.fetchWatchlist() }.onSuccess { res ->
            watchlistTitles = res.titles
            watchlistIds = res.titleIds.toSet()
        }
    }

    suspend fun refreshNotifying() {
        if (user == null) {
            notifyingIds = emptySet()
            return
        }
        runCatching { ApiClient.fetchNotifying() }.onSuccess { res ->
            notifyingIds = res.titleIds.toSet()
        }
    }

    suspend fun refreshNotifications() {
        if (user == null) {
            notifications = emptyList()
            unreadNotificationCount = 0
            return
        }
        runCatching { ApiClient.fetchNotifications() }.onSuccess { res ->
            notifications = res.notifications
            unreadNotificationCount = res.unreadCount
        }
    }

    suspend fun refreshFollowing() {
        if (user == null) {
            followingIds = emptySet()
            return
        }
        runCatching { ApiClient.fetchFollowingIds() }.onSuccess { ids ->
            followingIds = ids.toSet()
        }
    }

    suspend fun refreshBlocked() {
        if (user == null) {
            blockedIds = emptySet()
            blockedUsers = emptyList()
            return
        }
        runCatching { ApiClient.fetchBlockedUsers() }.onSuccess { res ->
            blockedIds = res.blockedIds.toSet()
            blockedUsers = res.blocked
        }
    }

    suspend fun refreshDiary() {
        if (user == null) {
            diaryByTitleId = emptyMap()
            return
        }
        runCatching { ApiClient.fetchDiary() }.onSuccess { map ->
            diaryByTitleId = map
        }
    }

    suspend fun toggleWatchlist(title: PublicTitleDTO): Boolean {
        if (user == null) {
            presentAuth(AuthSheetMode.REGISTER)
            return false
        }

        val wasInList = watchlistIds.contains(title.id)
        if (wasInList) {
            watchlistIds = watchlistIds - title.id
            watchlistTitles = watchlistTitles.filterNot { it.id == title.id }
        } else {
            watchlistIds = watchlistIds + title.id
            watchlistTitles = listOf(title) + watchlistTitles.filterNot { it.id == title.id }
        }

        return runCatching { ApiClient.toggleWatchlist(title.id) }.fold(
            onSuccess = { serverState ->
                if (serverState) {
                    watchlistIds = watchlistIds + title.id
                    if (watchlistTitles.none { it.id == title.id }) {
                        watchlistTitles = listOf(title) + watchlistTitles
                    }
                } else {
                    watchlistIds = watchlistIds - title.id
                    watchlistTitles = watchlistTitles.filterNot { it.id == title.id }
                }
                serverState
            },
            onFailure = {
                refreshWatchlist()
                wasInList
            }
        )
    }

    suspend fun toggleNotify(title: PublicTitleDTO): NotifyToggleResponse? {
        if (user == null) {
            presentAuth(AuthSheetMode.REGISTER)
            return null
        }

        val wasNotifying = notifyingIds.contains(title.id)
        notifyingIds = if (wasNotifying) notifyingIds - title.id else notifyingIds + title.id
        if (!wasNotifying) {
            notificationPermissionRequestTick = System.currentTimeMillis()
            PushNotificationHelper.syncTokenIfSignedIn()
        }

        return runCatching { ApiClient.toggleNotify(title.id) }.fold(
            onSuccess = { res ->
                notifyingIds = if (res.interested) notifyingIds + title.id else notifyingIds - title.id
                res
            },
            onFailure = {
                refreshNotifying()
                null
            }
        )
    }

    suspend fun toggleFollow(memberId: String): FollowToggleResponse? {
        if (user == null) {
            presentAuth(AuthSheetMode.REGISTER)
            return null
        }
        val wasFollowing = followingIds.contains(memberId)
        followingIds = if (wasFollowing) followingIds - memberId else followingIds + memberId
        return runCatching { ApiClient.toggleFollow(memberId) }.fold(
            onSuccess = { res ->
                followingIds = if (res.following) followingIds + memberId else followingIds - memberId
                res
            },
            onFailure = {
                refreshFollowing()
                null
            }
        )
    }

    suspend fun blockUser(memberId: String): Boolean {
        if (user == null) {
            presentAuth(AuthSheetMode.LOGIN)
            return false
        }
        return runCatching { ApiClient.blockUser(memberId) }.fold(
            onSuccess = { ok ->
                if (ok) {
                    blockedIds = blockedIds + memberId
                    followingIds = followingIds - memberId
                    refreshBlocked()
                }
                ok
            },
            onFailure = { false }
        )
    }

    suspend fun unblockUser(memberId: String): Boolean {
        if (user == null) return false
        return runCatching { ApiClient.unblockUser(memberId) }.fold(
            onSuccess = {
                blockedIds = blockedIds - memberId
                blockedUsers = blockedUsers.filterNot { it.id == memberId }
                true
            },
            onFailure = { false }
        )
    }

    suspend fun removeFollower(followerId: String): Int? {
        if (user == null) return null
        return runCatching { ApiClient.removeFollower(followerId).followerCount }.getOrNull()
    }

    suspend fun logDiary(titleId: String, venue: WatchVenue): Boolean {
        if (user == null) {
            presentAuth(AuthSheetMode.REGISTER)
            return false
        }
        val previous = diaryByTitleId[titleId]
        diaryByTitleId = diaryByTitleId + (titleId to DiaryEntrySummaryDTO(venue, Instant.now().toString()))
        return runCatching { ApiClient.logDiary(titleId, venue) }.fold(
            onSuccess = { saved ->
                diaryByTitleId = diaryByTitleId + (titleId to saved)
                true
            },
            onFailure = {
                diaryByTitleId = if (previous != null) diaryByTitleId + (titleId to previous) else diaryByTitleId - titleId
                false
            }
        )
    }

    suspend fun removeDiary(titleId: String) {
        if (user == null) return
        val previous = diaryByTitleId[titleId]
        diaryByTitleId = diaryByTitleId - titleId
        runCatching { ApiClient.removeDiary(titleId) }.onFailure {
            if (previous != null) {
                diaryByTitleId = diaryByTitleId + (titleId to previous)
            }
        }
    }

    suspend fun markNotificationRead(item: AppNotificationDTO) {
        if (!item.read) {
            notifications = notifications.map { if (it.id == item.id) it.copy(read = true) else it }
            unreadNotificationCount = (unreadNotificationCount - 1).coerceAtLeast(0)
        }
        runCatching { ApiClient.markNotificationRead(item.id) }.onSuccess {
            unreadNotificationCount = it
        }
    }

    suspend fun markAllNotificationsRead() {
        notifications = notifications.map { it.copy(read = true) }
        unreadNotificationCount = 0
        runCatching { ApiClient.markAllNotificationsRead() }.onSuccess {
            unreadNotificationCount = it
        }
    }

    fun broadcastUpdatedTitle(updated: PublicTitleDTO) {
        lastUpdatedTitle = updated
        lastUpdatedTimestamp = System.currentTimeMillis()
        if (watchlistTitles.any { it.id == updated.id }) {
            watchlistTitles = watchlistTitles.map { if (it.id == updated.id) updated else it }
        }
    }

    fun watchlistFor(type: MediaType?): List<PublicTitleDTO> {
        return if (type == null) watchlistTitles else watchlistTitles.filter { it.type == type }
    }
}
