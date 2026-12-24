package com.thecinemontage.android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.models.*
import com.thecinemontage.android.ui.components.HeroSpotlight
import com.thecinemontage.android.ui.components.PosterCarousel
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.cinemaCard
import com.thecinemontage.android.ui.theme.cinemaGlassPill
import kotlinx.coroutines.launch

enum class ShowcaseMode(val mediaType: MediaType?, val navTitle: String) {
    ALL(null, "theCineMontage"),
    MOVIES(MediaType.MOVIE, "Movies"),
    SERIES(MediaType.TV_SERIES, "TV Series"),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ShowcaseFeedScreen(
    mode: ShowcaseMode,
    appState: AppState,
    onSelectTitle: (PublicTitleDTO) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var feed by remember(mode) { mutableStateOf<HomeFeedDTO?>(null) }
    var isLoading by remember(mode) { mutableStateOf(true) }
    var isRefreshing by remember(mode) { mutableStateOf(false) }
    var errorMessage by remember(mode) { mutableStateOf<String?>(null) }

    suspend fun loadFeed(fromRefresh: Boolean = false) {
        if (fromRefresh) isRefreshing = true else isLoading = true
        errorMessage = null
        try {
            feed = ApiClient.fetchFeed(mode.mediaType)
            if (fromRefresh) {
                appState.refreshUserLibrary()
            }
        } catch (e: Exception) {
            errorMessage = e.message ?: "Couldn't load catalog."
        } finally {
            isLoading = false
            isRefreshing = false
        }
    }

    LaunchedEffect(mode) {
        if (feed == null) loadFeed()
    }

    // 0ms instant Room score sync across Home, Movies & TV Series
    LaunchedEffect(appState.lastUpdatedTimestamp) {
        val updated = appState.lastUpdatedTitle ?: return@LaunchedEffect
        feed?.let { current -> feed = current.replacing(updated) }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(CinemaTheme.Background)
    ) {
        when {
            isLoading && feed == null -> {
                Column(
                    modifier = Modifier.align(Alignment.Center),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    CircularProgressIndicator(color = CinemaTheme.Gold)
                    Text(
                        text = "Loading ${mode.navTitle}…",
                        color = Color.White.copy(alpha = 0.65f),
                        fontSize = 14.sp
                    )
                }
            }
            errorMessage != null && feed == null -> {
                Column(
                    modifier = Modifier
                        .align(Alignment.Center)
                        .padding(32.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.WifiOff,
                        contentDescription = null,
                        tint = CinemaTheme.Gold,
                        modifier = Modifier.size(40.dp)
                    )
                    Text(
                        text = "Couldn't load catalog",
                        color = Color.White,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = errorMessage.orEmpty(),
                        color = Color.White.copy(alpha = 0.6f),
                        fontSize = 13.sp,
                        textAlign = TextAlign.Center
                    )
                    Button(
                        onClick = { scope.launch { loadFeed() } },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = CinemaTheme.Gold,
                            contentColor = Color.Black
                        ),
                        shape = CircleShape
                    ) {
                        Text("Try Again", fontWeight = FontWeight.Bold)
                    }
                }
            }
            feed != null -> {
                val currentFeed = feed!!
                PullToRefreshBox(
                    isRefreshing = isRefreshing,
                    onRefresh = { scope.launch { loadFeed(fromRefresh = true) } },
                    modifier = Modifier.fillMaxSize()
                ) {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(bottom = 32.dp),
                        verticalArrangement = Arrangement.spacedBy(26.dp)
                    ) {
                        item(key = "hero") {
                            HeroSpotlight(
                                titles = currentFeed.heroTitles,
                                appState = appState,
                                onSelect = onSelectTitle
                            )
                        }

                        item(key = "latest") {
                            PosterCarousel(
                                heading = when (mode) {
                                    ShowcaseMode.MOVIES -> "Latest Movies on theCineMontage"
                                    ShowcaseMode.SERIES -> "Latest TV Series on theCineMontage"
                                    ShowcaseMode.ALL -> "Latest on theCineMontage"
                                },
                                subtitle = if (currentFeed.latest30DayCount > 0) {
                                    "Real latest releases — ${currentFeed.latest30DayCount} from the last 30 days & this year"
                                } else {
                                    "Newest releases sorted by release date"
                                },
                                titles = currentFeed.latestTitles,
                                appState = appState,
                                onSelect = onSelectTitle
                            )
                        }

                        if (currentFeed.upcomingList.isNotEmpty()) {
                            item(key = "upcoming") {
                                PosterCarousel(
                                    heading = when (mode) {
                                        ShowcaseMode.MOVIES -> "Coming Soon — Upcoming Movies"
                                        ShowcaseMode.SERIES -> "Coming Soon — Upcoming TV Series"
                                        ShowcaseMode.ALL -> "Coming Soon on theCineMontage"
                                    },
                                    subtitle = "Tap Notify Me — we'll alert you the moment The Founder's Cut drops",
                                    titles = currentFeed.upcomingList,
                                    appState = appState,
                                    onSelect = onSelectTitle
                                )
                            }
                        }

                        val saved = appState.watchlistFor(mode.mediaType)
                        if (saved.isNotEmpty()) {
                            item(key = "watchlist") {
                                PosterCarousel(
                                    heading = when (mode) {
                                        ShowcaseMode.MOVIES -> "My Movie Watchlist"
                                        ShowcaseMode.SERIES -> "My Series Watchlist"
                                        ShowcaseMode.ALL -> "My Watchlist"
                                    },
                                    subtitle = "Saved for your next watch night",
                                    titles = saved,
                                    appState = appState,
                                    onSelect = onSelectTitle
                                )
                            }
                        }

                        item(key = "premium_recent") {
                            PosterCarousel(
                                heading = when (mode) {
                                    ShowcaseMode.MOVIES -> "IMAX, Dolby, 3D & 4DX Must-Watches"
                                    ShowcaseMode.SERIES -> "4K Big-TV Must-Binges"
                                    ShowcaseMode.ALL -> "IMAX, Dolby & 4K Must-Watches"
                                },
                                subtitle = if (currentFeed.premium60DayCount > 0) {
                                    "4.0 – 5.0 standouts from the last 60 days — newest to oldest"
                                } else {
                                    "Newest 4.0 – 5.0 standouts — newest to oldest"
                                },
                                titles = currentFeed.premiumRecentTitles,
                                appState = appState,
                                onSelect = onSelectTitle
                            )
                        }

                        item(key = "top_rated") {
                            PosterCarousel(
                                heading = when (mode) {
                                    ShowcaseMode.MOVIES -> "Top Rated Movies by Stars (4.0 – 5.0)"
                                    ShowcaseMode.SERIES -> "Top Rated TV Series by Stars (4.0 – 5.0)"
                                    ShowcaseMode.ALL -> "Top Rated by Stars (4.0 – 5.0)"
                                },
                                subtitle = "Highest-scored releases across the catalog",
                                titles = currentFeed.topRatedTitles,
                                appState = appState,
                                onSelect = onSelectTitle
                            )
                        }

                        item(key = "big_screen") {
                            PosterCarousel(
                                heading = when (mode) {
                                    ShowcaseMode.MOVIES -> "Big Screen Recommended (3.5 – 3.7)"
                                    ShowcaseMode.SERIES -> "Big-Screen Binge Worthy (3.5 – 3.7)"
                                    ShowcaseMode.ALL -> "Big Screen & Big TV Picks (3.5 – 3.7)"
                                },
                                subtitle = "Ranked by Founder's Cut stars",
                                titles = currentFeed.bigScreenPicks,
                                appState = appState,
                                onSelect = onSelectTitle
                            )
                        }

                        if (mode == ShowcaseMode.ALL) {
                            item(key = "movies_row") {
                                PosterCarousel(
                                    heading = "Movies",
                                    subtitle = "Newest theatrical & streaming films",
                                    titles = currentFeed.movies,
                                    appState = appState,
                                    onSelect = onSelectTitle
                                )
                            }
                            item(key = "series_row") {
                                PosterCarousel(
                                    heading = "TV Series",
                                    subtitle = "Newest series & binge verdicts",
                                    titles = currentFeed.tvSeries,
                                    appState = appState,
                                    onSelect = onSelectTitle
                                )
                            }
                            item(key = "couch_weekend") {
                                PosterCarousel(
                                    heading = "Couch Night & Weekend Watches (2.0 – 3.3)",
                                    subtitle = "Easy home & weekend watches ranked by stars",
                                    titles = currentFeed.couchAndWeekend,
                                    appState = appState,
                                    onSelect = onSelectTitle
                                )
                            }
                        } else {
                            item(key = "flex_row") {
                                PosterCarousel(
                                    heading = if (mode == ShowcaseMode.SERIES) {
                                        "Easy Weekend Watches (3.0 – 3.3)"
                                    } else {
                                        "Theater or Couch Picks (3.0 – 3.3)"
                                    },
                                    subtitle = "Ranked by stars",
                                    titles = currentFeed.flexPicks,
                                    appState = appState,
                                    onSelect = onSelectTitle
                                )
                            }
                            item(key = "home_row") {
                                PosterCarousel(
                                    heading = if (mode == ShowcaseMode.SERIES) {
                                        "Optional Watches (2.0 – 2.7)"
                                    } else {
                                        "Couch Night Watches (2.0 – 2.7)"
                                    },
                                    subtitle = "Ranked by stars",
                                    titles = currentFeed.homeOnlyPicks,
                                    appState = appState,
                                    onSelect = onSelectTitle
                                )
                            }
                        }

                        item(key = "guide") {
                            VerdictGuideSection(mode = mode)
                        }
                    }
                }
            }
        }

        // Top-right Floating Notification Bell (when signed in)
        if (appState.user != null) {
            NotificationBellButton(
                appState = appState,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .statusBarsPadding()
                    .padding(top = 10.dp, end = 14.dp)
            )
        }
    }
}

@Composable
fun NotificationBellButton(
    appState: AppState,
    modifier: Modifier = Modifier,
) {
    val scope = rememberCoroutineScope()
    val unread = appState.unreadNotificationCount
    Box(
        modifier = modifier
            .size(40.dp)
            .cinemaGlassPill(borderTint = if (unread > 0) CinemaTheme.Gold else null)
            .clickable {
                appState.showNotificationsSheet = true
                scope.launch { appState.refreshNotifications() }
            },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = if (unread > 0) Icons.Filled.NotificationsActive else Icons.Filled.Notifications,
            contentDescription = "Review Alerts",
            tint = if (unread > 0) CinemaTheme.Gold else Color.White.copy(alpha = 0.9f),
            modifier = Modifier.size(20.dp)
        )
        if (unread > 0) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .offset(x = (-3).dp, y = 3.dp)
                    .clip(CircleShape)
                    .background(CinemaTheme.Gold)
                    .padding(horizontal = 4.dp, vertical = 1.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = if (unread > 9) "9+" else unread.toString(),
                    color = Color.Black,
                    fontSize = 8.5.sp,
                    fontWeight = FontWeight.Black
                )
            }
        }
    }
}

@Composable
private fun VerdictGuideSection(mode: ShowcaseMode) {
    Column(
        modifier = Modifier
            .padding(horizontal = 16.dp)
            .cinemaCard(cornerRadius = 22.dp)
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Icon(
                    imageVector = Icons.Filled.AutoAwesome,
                    contentDescription = null,
                    tint = CinemaTheme.Gold,
                    modifier = Modifier.size(13.dp)
                )
                Text(
                    text = "THE CINEMONTAGE GUIDE",
                    color = CinemaTheme.Gold,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.ExtraBold
                )
            }
            Text(
                text = "Two Perspectives. One Honest Scale.",
                color = Color.White,
                fontSize = 19.sp,
                fontWeight = FontWeight.Black
            )
        }

        if (mode == ShowcaseMode.ALL || mode == ShowcaseMode.MOVIES) {
            VerdictLadderCard(title = "Movie Watch Verdicts", isSeries = false)
        }
        if (mode == ShowcaseMode.ALL || mode == ShowcaseMode.SERIES) {
            VerdictLadderCard(title = "TV Series Verdicts", isSeries = true)
        }
    }
}

@Composable
private fun VerdictLadderCard(title: String, isSeries: Boolean) {
    val type = if (isSeries) MediaType.TV_SERIES else MediaType.MOVIE
    val rows = listOf(
        "4 – 5" to 4.5,
        "3.5 – 3.7" to 3.5,
        "3 – 3.3" to 3.0,
        "2 – 2.7" to 2.5,
        "0 – 1.7" to 1.0,
    )
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Color.Black.copy(alpha = 0.34f))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(9.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(
                imageVector = if (isSeries) Icons.Filled.Tv else Icons.Filled.Movie,
                contentDescription = null,
                tint = if (isSeries) CinemaTheme.Indigo else CinemaTheme.Gold,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = title,
                color = Color.White,
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold
            )
        }

        rows.forEach { (range, sampleScore) ->
            val v = CineScoring.verdict(sampleScore, type)
            val badgeShape = RoundedCornerShape(6.dp)
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = range,
                    color = v.tier.badgeForeground,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Black,
                    modifier = Modifier
                        .clip(badgeShape)
                        .background(v.tier.badgeBackground, badgeShape)
                        .border(0.9.dp, v.tier.badgeBorder, badgeShape)
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                )
                Text(
                    text = v.message,
                    color = Color.White.copy(alpha = 0.88f),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}
