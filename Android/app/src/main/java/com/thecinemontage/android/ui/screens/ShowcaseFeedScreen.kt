package com.thecinemontage.android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import com.thecinemontage.android.data.ExploreFilterPreset
import com.thecinemontage.android.data.ExploreReleaseStatus
import com.thecinemontage.android.data.ExploreSortOption
import com.thecinemontage.android.models.*
import com.thecinemontage.android.ui.components.HeroSpotlight
import com.thecinemontage.android.ui.components.PosterCarousel
import com.thecinemontage.android.ui.components.TonightsPickBanner
import com.thecinemontage.android.ui.components.TonightsPickSheet
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.QuickActionsMenuButton
import com.thecinemontage.android.ui.theme.cinemaCard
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
    onOpenWrapped: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var feed by remember(mode) { mutableStateOf<HomeFeedDTO?>(null) }
    var isLoading by remember(mode) { mutableStateOf(true) }
    var isRefreshing by remember(mode) { mutableStateOf(false) }
    var errorMessage by remember(mode) { mutableStateOf<String?>(null) }
    var showTonightsPick by remember { mutableStateOf(false) }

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

    // 0ms instant Room/Critic score sync across Home, Movies & TV Series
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
                        color = CinemaTheme.TextSecondary,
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
                        tint = CinemaTheme.GoldText,
                        modifier = Modifier.size(40.dp)
                    )
                    Text(
                        text = "Couldn't load catalog",
                        color = CinemaTheme.TextPrimary,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = errorMessage.orEmpty(),
                        color = CinemaTheme.TextMuted,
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
                            val latestSubtitle = when {
                                currentFeed.latest30DayCount > currentFeed.latestTitles.size ->
                                    "Showing ${currentFeed.latestTitles.size} of ${currentFeed.latest30DayCount} from the last 30 days · See All →"
                                currentFeed.latest30DayCount >= 14 ->
                                    "${currentFeed.latest30DayCount} new releases from the last 30 days"
                                currentFeed.latest30DayCount > 0 ->
                                    "Real latest releases — ${currentFeed.latest30DayCount} from the last 30 days & this year"
                                else ->
                                    "Newest releases sorted by release date"
                            }
                            PosterCarousel(
                                heading = when (mode) {
                                    ShowcaseMode.MOVIES -> "Latest Movies on theCineMontage"
                                    ShowcaseMode.SERIES -> "Latest TV Series on theCineMontage"
                                    ShowcaseMode.ALL -> "Latest on theCineMontage"
                                },
                                subtitle = latestSubtitle,
                                titles = currentFeed.latestTitles,
                                appState = appState,
                                onSelect = onSelectTitle,
                                onSeeAll = {
                                    appState.openExplore(
                                        ExploreFilterPreset(
                                            type = mode.mediaType,
                                            status = ExploreReleaseStatus.RELEASED,
                                            windowDays = 30,
                                            sort = ExploreSortOption.NEWEST,
                                        )
                                    )
                                }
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
                                    onSelect = onSelectTitle,
                                    onSeeAll = {
                                        appState.openExplore(
                                            ExploreFilterPreset(
                                                type = mode.mediaType,
                                                status = ExploreReleaseStatus.UPCOMING,
                                            )
                                        )
                                    }
                                )
                            }
                        }

                        // Tonight's Pick — exact same placement as iOS (after Coming Soon on all 3 tabs!)
                        item(key = "tonights_pick") {
                            TonightsPickBanner(
                                onOpen = { showTonightsPick = true },
                                modifier = Modifier.padding(horizontal = 16.dp)
                            )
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
                                onSelect = onSelectTitle,
                                onSeeAll = {
                                    appState.openExplore(
                                        ExploreFilterPreset(
                                            type = mode.mediaType,
                                            status = ExploreReleaseStatus.RELEASED,
                                            tier = VerdictTier.PREMIUM,
                                            windowDays = if (currentFeed.premium60DayCount > 0) 60 else null,
                                            sort = ExploreSortOption.NEWEST,
                                        )
                                    )
                                }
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
                                onSelect = onSelectTitle,
                                onSeeAll = {
                                    appState.openExplore(
                                        ExploreFilterPreset(
                                            type = mode.mediaType,
                                            status = ExploreReleaseStatus.RELEASED,
                                            tier = VerdictTier.PREMIUM,
                                            sort = ExploreSortOption.FOUNDERS_CUT,
                                        )
                                    )
                                }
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
                                onSelect = onSelectTitle,
                                onSeeAll = {
                                    appState.openExplore(
                                        ExploreFilterPreset(
                                            type = mode.mediaType,
                                            status = ExploreReleaseStatus.RELEASED,
                                            tier = VerdictTier.THEATER,
                                            sort = ExploreSortOption.FOUNDERS_CUT,
                                        )
                                    )
                                }
                            )
                        }

                        if (mode == ShowcaseMode.ALL) {
                            item(key = "movies_row") {
                                PosterCarousel(
                                    heading = "Movies",
                                    subtitle = "Newest theatrical & streaming films",
                                    titles = currentFeed.movies,
                                    appState = appState,
                                    onSelect = onSelectTitle,
                                    onSeeAll = {
                                        appState.openExplore(
                                            ExploreFilterPreset(
                                                type = MediaType.MOVIE,
                                                status = ExploreReleaseStatus.RELEASED,
                                                sort = ExploreSortOption.NEWEST,
                                            )
                                        )
                                    }
                                )
                            }
                            item(key = "series_row") {
                                PosterCarousel(
                                    heading = "TV Series",
                                    subtitle = "Newest series & binge verdicts",
                                    titles = currentFeed.tvSeries,
                                    appState = appState,
                                    onSelect = onSelectTitle,
                                    onSeeAll = {
                                        appState.openExplore(
                                            ExploreFilterPreset(
                                                type = MediaType.TV_SERIES,
                                                status = ExploreReleaseStatus.RELEASED,
                                                sort = ExploreSortOption.NEWEST,
                                            )
                                        )
                                    }
                                )
                            }
                            item(key = "couch_weekend") {
                                PosterCarousel(
                                    heading = "Couch Night & Weekend Watches (2.0 – 3.3)",
                                    subtitle = "Easy home & weekend watches ranked by stars",
                                    titles = currentFeed.couchAndWeekend,
                                    appState = appState,
                                    onSelect = onSelectTitle,
                                    onSeeAll = {
                                        appState.openExplore(
                                            ExploreFilterPreset(
                                                type = null,
                                                status = ExploreReleaseStatus.RELEASED,
                                                tier = VerdictTier.FLEX,
                                                sort = ExploreSortOption.FOUNDERS_CUT,
                                            )
                                        )
                                    }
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
                                    onSelect = onSelectTitle,
                                    onSeeAll = {
                                        appState.openExplore(
                                            ExploreFilterPreset(
                                                type = mode.mediaType,
                                                status = ExploreReleaseStatus.RELEASED,
                                                tier = VerdictTier.FLEX,
                                                sort = ExploreSortOption.FOUNDERS_CUT,
                                            )
                                        )
                                    }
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
                                    onSelect = onSelectTitle,
                                    onSeeAll = {
                                        appState.openExplore(
                                            ExploreFilterPreset(
                                                type = mode.mediaType,
                                                status = ExploreReleaseStatus.RELEASED,
                                                tier = VerdictTier.HOME,
                                                sort = ExploreSortOption.FOUNDERS_CUT,
                                            )
                                        )
                                    }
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

        // Top-right Unified Quick Actions Menu (Alerts + Diary & Wrapped + Dark/Light Mode)
        QuickActionsMenuButton(
            appState = appState,
            onOpenWrapped = onOpenWrapped,
            forceDarkSurface = true,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .statusBarsPadding()
                .padding(top = 10.dp, end = 14.dp)
        )
    }

    if (showTonightsPick) {
        TonightsPickSheet(
            appState = appState,
            onDismiss = { showTonightsPick = false },
            onSelectTitle = onSelectTitle
        )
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
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Icon(
                    imageVector = Icons.Filled.AutoAwesome,
                    contentDescription = null,
                    tint = CinemaTheme.GoldText,
                    modifier = Modifier.size(13.dp)
                )
                Text(
                    text = "THE CINEMONTAGE GUIDE",
                    color = CinemaTheme.GoldText,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.ExtraBold
                )
            }
            Text(
                text = "Three Perspectives. One Honest Scale.",
                color = CinemaTheme.TextPrimary,
                fontSize = 19.sp,
                fontWeight = FontWeight.Black
            )
            Text(
                text = "The Founder's Cut · Approved Critics (★) · The Room — all rated on our signature 21-point stepped 0–5 watch scale.",
                color = CinemaTheme.TextSecondary,
                fontSize = 12.sp,
                lineHeight = 17.sp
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
            .background(CinemaTheme.Elevated)
            .border(0.8.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(16.dp))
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
                tint = if (isSeries) CinemaTheme.Indigo else CinemaTheme.GoldText,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = title,
                color = CinemaTheme.TextPrimary,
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
                    color = CinemaTheme.TextPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}
