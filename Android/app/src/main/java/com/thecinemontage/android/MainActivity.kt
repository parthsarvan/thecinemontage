package com.thecinemontage.android

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color as AndroidColor
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import com.thecinemontage.android.data.PushNotificationHelper
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.models.PublicTitleDTO
import com.thecinemontage.android.ui.components.AuthSheet
import com.thecinemontage.android.ui.components.NotificationsSheet
import com.thecinemontage.android.ui.screens.*
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.TheCineMontageTheme
import com.thecinemontage.android.ui.theme.rememberIsExpandedScreen
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val appState = AppState()
    private var incomingDeepLinkUri by mutableStateOf<Uri?>(null)
    private var incomingPushSlug by mutableStateOf<String?>(null)

    private fun extractPushSlug(intent: Intent?): String? {
        val extras = intent?.extras ?: return null
        return extras.getString(PushNotificationHelper.EXTRA_SLUG)?.takeIf { it.isNotBlank() }
            ?: extras.getString("slug")?.takeIf { it.isNotBlank() }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
        )

        incomingDeepLinkUri = intent?.data
        incomingPushSlug = extractPushSlug(intent)

        setContent {
            TheCineMontageTheme {
                RootCineMontageApp(
                    appState = appState,
                    incomingUri = incomingDeepLinkUri,
                    onConsumedUri = { incomingDeepLinkUri = null },
                    incomingPushSlug = incomingPushSlug,
                    onConsumedPushSlug = { incomingPushSlug = null }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        intent.data?.let { uri ->
            incomingDeepLinkUri = uri
        }
        extractPushSlug(intent)?.let { slug ->
            incomingPushSlug = slug
        }
    }
}

private enum class AppTab(val label: String, val icon: ImageVector) {
    HOME("Home", Icons.Filled.Home),
    MOVIES("Movies", Icons.Filled.Movie),
    SERIES("TV Series", Icons.Filled.Tv),
    EXPLORE("Explore", Icons.Filled.Search),
    ACCOUNT("Account", Icons.Filled.AccountCircle),
}

private sealed interface OverlayRoute {
    data class TitleDetail(val title: PublicTitleDTO) : OverlayRoute
    data object Founders : OverlayRoute
    data object Privacy : OverlayRoute
}

@Composable
private fun RootCineMontageApp(
    appState: AppState,
    incomingUri: Uri?,
    onConsumedUri: () -> Unit,
    incomingPushSlug: String?,
    onConsumedPushSlug: () -> Unit,
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val scope = rememberCoroutineScope()
    var selectedTab by remember { mutableStateOf(AppTab.HOME) }
    val backStack = remember { mutableStateListOf<OverlayRoute>() }

    // Contextual Android 13+ notification permission launcher (fires when user taps Notify Me)
    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            PushNotificationHelper.syncTokenIfSignedIn()
        }
    }

    LaunchedEffect(appState.notificationPermissionRequestTick) {
        if (appState.notificationPermissionRequestTick == 0L) return@LaunchedEffect
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val status = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            )
            if (status != PackageManager.PERMISSION_GRANTED) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    fun pushRoute(route: OverlayRoute) {
        backStack.add(route)
    }

    fun popRoute() {
        if (backStack.isNotEmpty()) {
            backStack.removeAt(backStack.lastIndex)
        }
    }

    fun openBySlug(slug: String) {
        scope.launch {
            runCatching { ApiClient.fetchTitleDetail(slug) }.onSuccess { detail ->
                appState.broadcastUpdatedTitle(detail.title)
                pushRoute(OverlayRoute.TitleDetail(detail.title))
            }
        }
    }

    // Bootstrap Auth + Watchlist + Alerts on startup
    LaunchedEffect(Unit) {
        appState.bootstrap()
    }

    // Handle tapped FCM Push Notification (cold launch OR warm launch)
    LaunchedEffect(incomingPushSlug) {
        val slug = incomingPushSlug ?: return@LaunchedEffect
        onConsumedPushSlug()
        appState.showNotificationsSheet = false
        openBySlug(slug)
        appState.refreshNotifications()
    }

    // Handle Android App Links (https://thecinemontage.com/title/...)
    LaunchedEffect(incomingUri) {
        val uri = incomingUri ?: return@LaunchedEffect
        onConsumedUri()
        val host = uri.host?.lowercase() ?: return@LaunchedEffect
        if (host != "thecinemontage.com" && host != "www.thecinemontage.com") return@LaunchedEffect

        val segments = uri.pathSegments.orEmpty()
        when (segments.firstOrNull()?.lowercase()) {
            "title" -> segments.getOrNull(1)?.takeIf { it.isNotBlank() }?.let(::openBySlug)
            "movies" -> {
                backStack.clear()
                selectedTab = AppTab.MOVIES
            }
            "series" -> {
                backStack.clear()
                selectedTab = AppTab.SERIES
            }
            "explore" -> {
                backStack.clear()
                selectedTab = AppTab.EXPLORE
            }
            "founder" -> pushRoute(OverlayRoute.Founders)
            else -> {
                backStack.clear()
                selectedTab = AppTab.HOME
            }
        }
    }

    // Hardware / Gesture Back Button handling
    BackHandler(enabled = backStack.isNotEmpty()) {
        popRoute()
    }

    val activeOverlay = backStack.lastOrNull()
    val isWide = rememberIsExpandedScreen()

    Scaffold(
        containerColor = CinemaTheme.Background,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        bottomBar = {
            if (activeOverlay == null && !isWide) {
                NavigationBar(
                    containerColor = CinemaTheme.NavBarSurface,
                    tonalElevation = 0.dp,
                ) {
                    AppTab.entries.forEach { tab ->
                        val selected = selectedTab == tab
                        NavigationBarItem(
                            selected = selected,
                            onClick = { selectedTab = tab },
                            icon = {
                                Icon(
                                    imageVector = tab.icon,
                                    contentDescription = tab.label
                                )
                            },
                            label = {
                                Text(
                                    text = tab.label,
                                    fontSize = 10.5.sp,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    maxLines = 1
                                )
                            },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = CinemaTheme.Gold,
                                selectedTextColor = CinemaTheme.Gold,
                                indicatorColor = CinemaTheme.Gold.copy(alpha = 0.16f),
                                unselectedIconColor = Color.White.copy(alpha = 0.52f),
                                unselectedTextColor = Color.White.copy(alpha = 0.52f),
                            )
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        Row(
            modifier = Modifier
                .fillMaxSize()
                .background(CinemaTheme.Background)
                .padding(bottom = if (activeOverlay == null && !isWide) innerPadding.calculateBottomPadding() else 0.dp)
        ) {
            // Left NavigationRail when unfolded on Galaxy Z Fold / Fold 8 Ultra / Tablets (matches iOS sidebarAdaptable!)
            if (activeOverlay == null && isWide) {
                NavigationRail(
                    containerColor = CinemaTheme.NavBarSurface,
                    modifier = Modifier.fillMaxHeight()
                ) {
                    Spacer(Modifier.height(16.dp))
                    AppTab.entries.forEach { tab ->
                        val selected = selectedTab == tab
                        NavigationRailItem(
                            selected = selected,
                            onClick = { selectedTab = tab },
                            icon = {
                                Icon(
                                    imageVector = tab.icon,
                                    contentDescription = tab.label
                                )
                            },
                            label = {
                                Text(
                                    text = tab.label,
                                    fontSize = 10.5.sp,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    maxLines = 1
                                )
                            },
                            colors = NavigationRailItemDefaults.colors(
                                selectedIconColor = CinemaTheme.Gold,
                                selectedTextColor = CinemaTheme.Gold,
                                indicatorColor = CinemaTheme.Gold.copy(alpha = 0.16f),
                                unselectedIconColor = Color.White.copy(alpha = 0.52f),
                                unselectedTextColor = Color.White.copy(alpha = 0.52f),
                            )
                        )
                    }
                }
                HorizontalDivider(
                    modifier = Modifier.fillMaxHeight().width(1.dp),
                    color = Color.White.copy(alpha = 0.08f)
                )
            }

            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .background(CinemaTheme.Background)
            ) {
                when (activeOverlay) {
                    is OverlayRoute.TitleDetail -> {
                        TitleDetailScreen(
                            initialTitle = activeOverlay.title,
                            appState = appState,
                            onBack = { popRoute() },
                            onSelectTitle = { pushRoute(OverlayRoute.TitleDetail(it)) }
                        )
                    }
                    OverlayRoute.Founders -> {
                        FounderScreen(onBack = { popRoute() })
                    }
                    OverlayRoute.Privacy -> {
                        PrivacyPolicyScreen(onBack = { popRoute() })
                    }
                    null -> {
                        when (selectedTab) {
                            AppTab.HOME -> ShowcaseFeedScreen(
                                mode = ShowcaseMode.ALL,
                                appState = appState,
                                onSelectTitle = { pushRoute(OverlayRoute.TitleDetail(it)) }
                            )
                            AppTab.MOVIES -> ShowcaseFeedScreen(
                                mode = ShowcaseMode.MOVIES,
                                appState = appState,
                                onSelectTitle = { pushRoute(OverlayRoute.TitleDetail(it)) }
                            )
                            AppTab.SERIES -> ShowcaseFeedScreen(
                                mode = ShowcaseMode.SERIES,
                                appState = appState,
                                onSelectTitle = { pushRoute(OverlayRoute.TitleDetail(it)) }
                            )
                            AppTab.EXPLORE -> ExploreScreen(
                                appState = appState,
                                onSelectTitle = { pushRoute(OverlayRoute.TitleDetail(it)) }
                            )
                            AppTab.ACCOUNT -> AccountScreen(
                                appState = appState,
                                onSelectTitle = { pushRoute(OverlayRoute.TitleDetail(it)) },
                                onOpenFounders = { pushRoute(OverlayRoute.Founders) },
                                onOpenPrivacy = { pushRoute(OverlayRoute.Privacy) }
                            )
                        }
                    }
                }
            }
        }
    }

    if (appState.showAuthSheet) {
        AuthSheet(
            appState = appState,
            onDismiss = { appState.showAuthSheet = false },
            onOpenPrivacy = { pushRoute(OverlayRoute.Privacy) }
        )
    }

    if (appState.showNotificationsSheet) {
        NotificationsSheet(
            appState = appState,
            onDismiss = { appState.showNotificationsSheet = false },
            onOpenSlug = ::openBySlug
        )
    }
}
