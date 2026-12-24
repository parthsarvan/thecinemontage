package com.thecinemontage.android.data

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.thecinemontage.android.models.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope

enum class AuthSheetMode { LOGIN, REGISTER }

class AppState {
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

    // Instant 0ms Room score synchronization across Home, Movies, TV Series, Explore & Watchlist
    var lastUpdatedTitle by mutableStateOf<PublicTitleDTO?>(null)
    var lastUpdatedTimestamp by mutableLongStateOf(0L)

    // Deep links (App Links & Notification Alerts)
    var pendingDeepLinkSlug by mutableStateOf<String?>(null)
    // Contextual Android 13+ notification permission trigger (fires when tapping Notify Me)
    var notificationPermissionRequestTick by mutableLongStateOf(0L)

    suspend fun bootstrap() {
        isAuthLoading = true
        try {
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

    fun signOut() {
        PushNotificationHelper.unregisterOnSignOut()
        TokenStore.deleteToken()
        clearUserLibrary()
    }

    suspend fun refreshUserLibrary() = coroutineScope {
        val w = async { refreshWatchlist() }
        val n = async { refreshNotifying() }
        val a = async { refreshNotifications() }
        w.await(); n.await(); a.await()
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
