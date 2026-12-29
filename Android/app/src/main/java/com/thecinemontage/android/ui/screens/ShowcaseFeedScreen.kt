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
import com.thecinemontage.android.data.ExploreScoreSource
import com.thecinemontage.android.data.ExploreSortOption
import com.thecinemontage.android.models.*
import com.thecinemontage.android.ui.components.HeroSpotlight
import com.thecinemontage.android.ui.components.PosterCarousel
import com.thecinemontage.android.ui.components.PosterCarouselAccent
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

                        // Row 2: Coming Soon (Next 60 Days, up to 30 tiles)
                        if (currentFeed.upcomingList.isNotEmpty()) {
                            item(key = "upcoming") {
                                PosterCarousel(
                                    heading = when (mode) {
                                        ShowcaseMode.MOVIES -> "Coming Soon — Upcoming Movies"
                                        ShowcaseMode.SERIES -> "Coming Soon — Upcoming TV Series"
                                        ShowcaseMode.ALL -> "Coming Soon on theCineMontage"
                                    },
                                    subtitle = if (currentFeed.upcoming60Count > currentFeed.upcomingList.size) {
                                        "Showing ${currentFeed.upcomingList.size} of ${currentFeed.upcoming60Count} releasing in the next 60 days · tap Notify Me"
                                    } else {
                                        "Releasing in the next 60 days — tap Notify Me to get alerted when The Founder's Cut drops"
                                    },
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

                        // Member Watchlist (only shown if signed in with saved titles)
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

                        // Row 4: Critics' Choice Tier 1 — 4.0 to 5.0 (20 tiles, purple-badged)
                        if (currentFeed.criticMustWatchList.isNotEmpty()) {
                            item(key = "critic_premium") {
                                PosterCarousel(
                                    heading = when (mode) {
                                        ShowcaseMode.MOVIES -> "Critics' Must-Watch Movies (4.0 – 5.0)"
                                        ShowcaseMode.SERIES -> "Critics' Must-Binge TV Series (4.0 – 5.0)"
                                        ShowcaseMode.ALL -> "Critics' Must-Watches (4.0 – 5.0)"
                                    },
                                    subtitle = when (mode) {
                                        ShowcaseMode.SERIES -> "Top-rated TV series from our Approved Critics panel — ranked by critics' score"
                                        ShowcaseMode.MOVIES -> "Top-rated movies from our Approved Critics panel — ranked by critics' score"
                                        ShowcaseMode.ALL -> "Top-rated movies & TV series from our Approved Critics panel — ranked by critics' score"
                                    },
                                    titles = currentFeed.criticMustWatchList,
                                    appState = appState,
                                    onSelect = onSelectTitle,
                                    onSeeAll = {
                                        appState.openExplore(
                                            ExploreFilterPreset(
                                                type = mode.mediaType,
                                                status = ExploreReleaseStatus.RELEASED,
                                                source = ExploreScoreSource.CRITICS,
                                                tier = VerdictTier.PREMIUM,
                                                sort = ExploreSortOption.CRITICS,
                                            )
                                        )
                                    },
                                    accent = PosterCarouselAccent.CRITIC
                                )
                            }
                        }

                        // Row 5: Critics' Choice Tier 2 — 3.5 to 3.7 (20 tiles, purple-badged)
                        if (currentFeed.criticBigScreenList.isNotEmpty()) {
                            item(key = "critic_theater") {
                                PosterCarousel(
                                    heading = when (mode) {
                                        ShowcaseMode.MOVIES -> "Critics' Big Screen Picks (3.5 – 3.7)"
                                        ShowcaseMode.SERIES -> "Critics' Big-Screen Binge Picks (3.5 – 3.7)"
                                        ShowcaseMode.ALL -> "Critics' Big Screen & Big TV Picks (3.5 – 3.7)"
                                    },
                                    subtitle = when (mode) {
                                        ShowcaseMode.SERIES -> "Critics' 3.5 – 3.7 big-TV binges ranked by Approved Critics score"
                                        ShowcaseMode.MOVIES -> "Critics' 3.5 – 3.7 theater-worthy films ranked by Approved Critics score"
                                        ShowcaseMode.ALL -> "Strong big-screen films & binges championed by Approved Critics"
                                    },
                                    titles = currentFeed.criticBigScreenList,
                                    appState = appState,
                                    onSelect = onSelectTitle,
                                    onSeeAll = {
                                        appState.openExplore(
                                            ExploreFilterPreset(
                                                type = mode.mediaType,
                                                status = ExploreReleaseStatus.RELEASED,
                                                source = ExploreScoreSource.CRITICS,
                                                tier = VerdictTier.THEATER,
                                                sort = ExploreSortOption.CRITICS,
                                            )
                                        )
                                    },
                                    accent = PosterCarouselAccent.CRITIC
                                )
                            }
                        }

                        // Row 6: Critics' Choice Tier 3 — 3.0 to 3.3 (20 tiles, purple-badged)
                        if (currentFeed.criticWeekendList.isNotEmpty()) {
                            item(key = "critic_flex") {
                                PosterCarousel(
                                    heading = when (mode) {
                                        ShowcaseMode.SERIES -> "Critics' Easy Weekend Picks (3.0 – 3.3)"
                                        ShowcaseMode.MOVIES -> "Critics' Theater or Couch Picks (3.0 – 3.3)"
                                        ShowcaseMode.ALL -> "Critics' Theater & Weekend Picks (3.0 – 3.3)"
                                    },
                                    subtitle = when (mode) {
                                        ShowcaseMode.SERIES -> "Critics' 3.0 – 3.3 easy weekend shows ranked by Approved Critics score"
                                        ShowcaseMode.MOVIES -> "Critics' 3.0 – 3.3 solid theater or couch watches ranked by Approved Critics score"
                                        ShowcaseMode.ALL -> "Solid theater & weekend watches rated 3.0 – 3.3 by Approved Critics"
                                    },
                                    titles = currentFeed.criticWeekendList,
                                    appState = appState,
                                    onSelect = onSelectTitle,
                                    onSeeAll = {
                                        appState.openExplore(
                                            ExploreFilterPreset(
                                                type = mode.mediaType,
                                                status = ExploreReleaseStatus.RELEASED,
                                                source = ExploreScoreSource.CRITICS,
                                                tier = VerdictTier.FLEX,
                                                sort = ExploreSortOption.CRITICS,
                                            )
                                        )
                                    },
                                    accent = PosterCarouselAccent.CRITIC
                                )
                            }
                        }

                        // Row 7: Founder's Cut Tier 1 — 4.0 to 5.0 (All-Time, 20 tiles)
                        item(key = "tier_premium") {
                            PosterCarousel(
                                heading = when (mode) {
                                    ShowcaseMode.MOVIES -> "IMAX & Dolby Must-Watches (4.0 – 5.0)"
                                    ShowcaseMode.SERIES -> "4K Big-TV Must-Binges (4.0 – 5.0)"
                                    ShowcaseMode.ALL -> "IMAX, Dolby & 4K Must-Watches (4.0 – 5.0)"
                                },
                                subtitle = when (mode) {
                                    ShowcaseMode.SERIES -> "Highest-scored TV series across the catalog — ranked by stars"
                                    ShowcaseMode.MOVIES -> "Highest-scored movies across the catalog — ranked by stars"
                                    ShowcaseMode.ALL -> "Highest-scored movies & TV series across the catalog — ranked by stars"
                                },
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
                                },
                                accent = PosterCarouselAccent.FOUNDER
                            )
                        }

                        // Row 8: Tier 2 — 3.5 to 3.7 (All-Time, 20 tiles)
                        item(key = "tier_theater") {
                            PosterCarousel(
                                heading = when (mode) {
                                    ShowcaseMode.MOVIES -> "Big Screen Picks (3.5 – 3.7)"
                                    ShowcaseMode.SERIES -> "Big-Screen Binge Worthy (3.5 – 3.7)"
                                    ShowcaseMode.ALL -> "Big Screen & Big TV Picks (3.5 – 3.7)"
                                },
                                subtitle = when (mode) {
                                    ShowcaseMode.SERIES -> "Clear your schedule — 3.5 – 3.7 big-TV binges ranked by stars"
                                    ShowcaseMode.MOVIES -> "Grab your popcorn — 3.5 – 3.7 theater films ranked by stars"
                                    ShowcaseMode.ALL -> "Strong theater-worthy films & big-screen binges ranked by stars"
                                },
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
                                },
                                accent = PosterCarouselAccent.FOUNDER
                            )
                        }

                        // Row 9: Tier 3 — 3.0 to 3.3 (All-Time, 20 tiles)
                        item(key = "tier_flex") {
                            PosterCarousel(
                                heading = if (mode == ShowcaseMode.SERIES) {
                                    "Easy Weekend Watches (3.0 – 3.3)"
                                } else {
                                    "Theater or Couch Picks (3.0 – 3.3)"
                                },
                                subtitle = when (mode) {
                                    ShowcaseMode.SERIES -> "TV or tablet ready — ranked by stars"
                                    ShowcaseMode.MOVIES -> "Works great in theater or at home — ranked by stars"
                                    ShowcaseMode.ALL -> "Works great in theater, TV, or couch — ranked by stars"
                                },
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
                                },
                                accent = PosterCarouselAccent.FOUNDER
                            )
                        }

                        // Row 10: Tier 4 — 2.0 to 2.7 (All-Time, 20 tiles)
                        item(key = "tier_home") {
                            PosterCarousel(
                                heading = when (mode) {
                                    ShowcaseMode.MOVIES -> "Couch Night Watches (2.0 – 2.7)"
                                    ShowcaseMode.SERIES -> "Optional Watches (2.0 – 2.7)"
                                    ShowcaseMode.ALL -> "Couch Night & Optional Watches (2.0 – 2.7)"
                                },
                                subtitle = when (mode) {
                                    ShowcaseMode.SERIES -> "Watch only if you're out of shows — ranked by stars"
                                    ShowcaseMode.MOVIES -> "Skip the ticket and save it for couch night — ranked by stars"
                                    ShowcaseMode.ALL -> "Skip the ticket — save these for a casual couch night"
                                },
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
                                },
                                accent = PosterCarouselAccent.FOUNDER
                            )
                        }

                        // Row 11: Tier 5 — 0 to 1.7 Hard Passes / Leave It on the Shelf (All-Time, 20 tiles)
                        if (currentFeed.skipList.isNotEmpty()) {
                            item(key = "tier_skip") {
                                PosterCarousel(
                                    heading = when (mode) {
                                        ShowcaseMode.MOVIES -> "Hard Passes (0 – 1.7)"
                                        ShowcaseMode.SERIES -> "Leave It on the Shelf (0 – 1.7)"
                                        ShowcaseMode.ALL -> "Hard Passes — Skip These (0 – 1.7)"
                                    },
                                    subtitle = when (mode) {
                                        ShowcaseMode.SERIES -> "Leave it on the shelf — newest total skips to avoid"
                                        ShowcaseMode.MOVIES -> "Protect your two hours — newest hard passes to avoid"
                                        ShowcaseMode.ALL -> "Protect your time — newest hard passes & total skips to avoid"
                                    },
                                    titles = currentFeed.skipList,
                                    appState = appState,
                                    onSelect = onSelectTitle,
                                    onSeeAll = {
                                        appState.openExplore(
                                            ExploreFilterPreset(
                                                type = mode.mediaType,
                                                status = ExploreReleaseStatus.RELEASED,
                                                tier = VerdictTier.SKIP,
                                                sort = ExploreSortOption.NEWEST,
                                            )
                                        )
                                    },
                                    accent = PosterCarouselAccent.FOUNDER
                                )
                            }
                        }

                        // Row 8 (Home Only): Tonight's Pick — 10-Second Finder
                        if (mode == ShowcaseMode.ALL) {
                            item(key = "tonights_pick") {
                                TonightsPickBanner(
                                    onOpen = { showTonightsPick = true },
                                    modifier = Modifier.padding(horizontal = 16.dp)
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
