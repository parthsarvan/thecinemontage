package com.thecinemontage.android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.data.ExploreReleaseStatus
import com.thecinemontage.android.data.ExploreScoreSource
import com.thecinemontage.android.data.ExploreSortOption
import com.thecinemontage.android.models.*
import com.thecinemontage.android.ui.components.PosterCard
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.QuickActionsMenuButton
import com.thecinemontage.android.ui.theme.cinemaGlassPill
import com.thecinemontage.android.ui.theme.rememberIsExpandedScreen
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExploreScreen(
    appState: AppState,
    onSelectTitle: (PublicTitleDTO) -> Unit,
    onOpenWrapped: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val isWide = rememberIsExpandedScreen()
    val hPad = if (isWide) 24.dp else 16.dp
    var allTitles by remember { mutableStateOf<List<PublicTitleDTO>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }
    var isRefreshing by remember { mutableStateOf(false) }
    var hasFullCatalog by remember { mutableStateOf(false) }
    var isLoadingFullCatalog by remember { mutableStateOf(false) }
    var totalCatalogCount by remember { mutableIntStateOf(0) }
    var serverUpcomingCount by remember { mutableIntStateOf(0) }
    var loadedSliceSignature by remember { mutableStateOf<String?>(null) }
    var didInit by remember { mutableStateOf(false) }

    var searchText by remember { mutableStateOf("") }
    var scoreSource by remember { mutableStateOf(ExploreScoreSource.FOUNDERS) }
    var releaseStatus by remember { mutableStateOf(ExploreReleaseStatus.RELEASED) }
    var windowDays by remember { mutableStateOf<Int?>(null) }
    var selectedType by remember { mutableStateOf<MediaType?>(null) }
    var selectedTier by remember { mutableStateOf<VerdictTier?>(null) }
    var selectedGenre by remember { mutableStateOf("ALL") }
    var selectedLanguage by remember { mutableStateOf("ALL") }
    var selectedYear by remember { mutableStateOf("ALL") }
    var sortOption by remember { mutableStateOf(ExploreSortOption.NEWEST) }

    fun sliceSignatureFor(
        source: ExploreScoreSource,
        status: ExploreReleaseStatus,
        winDays: Int?,
        type: MediaType?,
        tier: VerdictTier?,
    ): String = "${source.name}|${status.name}|${winDays ?: 0}|${type?.apiValue ?: "ALL"}|${tier?.apiValue ?: "ALL"}"

    val currentServerSliceSignature = sliceSignatureFor(scoreSource, releaseStatus, windowDays, selectedType, selectedTier)

    suspend fun loadSmartFilteredSlice(
        type: MediaType?,
        status: ExploreReleaseStatus,
        source: ExploreScoreSource,
        tier: VerdictTier?,
        winDays: Int?,
        fromRefresh: Boolean = false,
    ) {
        val targetSig = sliceSignatureFor(source, status, winDays, type, tier)
        if (fromRefresh) isRefreshing = true else isLoading = true
        runCatching {
            ApiClient.fetchFilteredTitles(
                type = type,
                status = status,
                source = source,
                tier = tier,
                windowDays = winDays,
            )
        }.onSuccess { res ->
            allTitles = res.titles
            loadedSliceSignature = targetSig
            res.totalCount?.let { totalCatalogCount = maxOf(it, res.titles.size) }
            res.upcomingCount?.let { serverUpcomingCount = it }
        }
        isLoading = false
        isRefreshing = false
    }

    suspend fun loadFullCatalog(fromRefresh: Boolean = false) {
        when {
            fromRefresh -> isRefreshing = true
            allTitles.isEmpty() -> isLoading = true
            else -> isLoadingFullCatalog = true
        }
        runCatching { ApiClient.fetchAllTitles(includeUpcoming = true) }
            .onSuccess { titles ->
                allTitles = titles
                hasFullCatalog = true
                loadedSliceSignature = null
                totalCatalogCount = titles.size
                serverUpcomingCount = titles.count { it.isUpcomingRelease }
            }
        isLoading = false
        isRefreshing = false
        isLoadingFullCatalog = false
    }

    // Apply incoming smart "See All →" filter preset or initial full load without double-fetching
    LaunchedEffect(appState.pendingExplorePreset) {
        val preset = appState.pendingExplorePreset
        if (preset != null) {
            didInit = true
            val effectiveWindow = if (preset.status == ExploreReleaseStatus.UPCOMING) null else preset.windowDays
            val effectiveTier = if (preset.status == ExploreReleaseStatus.UPCOMING) null else preset.tier
            searchText = ""
            scoreSource = preset.source
            releaseStatus = preset.status
            windowDays = effectiveWindow
            selectedType = preset.type
            selectedTier = effectiveTier
            selectedGenre = "ALL"
            selectedLanguage = "ALL"
            selectedYear = "ALL"
            sortOption = preset.sort
            appState.pendingExplorePreset = null
            if (!hasFullCatalog) {
                loadedSliceSignature = null
                loadSmartFilteredSlice(
                    type = preset.type,
                    status = preset.status,
                    source = preset.source,
                    tier = effectiveTier,
                    winDays = effectiveWindow,
                )
            }
        } else if (!didInit) {
            didInit = true
            if (allTitles.isEmpty()) {
                loadFullCatalog()
            }
        }
    }

    // Lazily hydrate full catalog if user widens or changes any server-side filter after entering via "See All ->"
    LaunchedEffect(currentServerSliceSignature) {
        val loaded = loadedSliceSignature
        if (!hasFullCatalog && loaded != null && loaded != currentServerSliceSignature) {
            loadFullCatalog()
        }
    }

    // 0ms instant Room/Critic score sync
    LaunchedEffect(appState.lastUpdatedTimestamp) {
        val updated = appState.lastUpdatedTitle ?: return@LaunchedEffect
        if (allTitles.any { it.id == updated.id }) {
            allTitles = allTitles.map { if (it.id == updated.id) updated else it }
        }
    }

    val availableGenres = remember(allTitles) { allTitles.flatMap { it.genres }.distinct().sorted() }
    val availableLanguages = remember(allTitles) { allTitles.map { it.language }.distinct().sorted() }
    val availableYears = remember(allTitles) { allTitles.map { it.releaseYear }.distinct().sortedDescending() }
    val upcomingCount = remember(allTitles, hasFullCatalog, serverUpcomingCount) {
        if (hasFullCatalog) allTitles.count { it.isUpcomingRelease } else serverUpcomingCount
    }

    val hasActiveFilters = scoreSource != ExploreScoreSource.FOUNDERS ||
        releaseStatus != ExploreReleaseStatus.RELEASED ||
        windowDays != null ||
        selectedType != null ||
        selectedTier != null ||
        selectedGenre != "ALL" ||
        selectedLanguage != "ALL" ||
        selectedYear != "ALL" ||
        searchText.isNotBlank()

    fun resetFilters() {
        searchText = ""
        scoreSource = ExploreScoreSource.FOUNDERS
        releaseStatus = ExploreReleaseStatus.RELEASED
        windowDays = null
        selectedType = null
        selectedTier = null
        selectedGenre = "ALL"
        selectedLanguage = "ALL"
        selectedYear = "ALL"
        sortOption = ExploreSortOption.NEWEST
        if (!hasFullCatalog) {
            scope.launch { loadFullCatalog() }
        }
    }

    val filteredTitles = remember(
        allTitles, searchText, scoreSource, releaseStatus, windowDays, selectedType,
        selectedTier, selectedGenre, selectedLanguage, selectedYear, sortOption
    ) {
        val q = searchText.trim().lowercase()
        val nowSec = System.currentTimeMillis() / 1000L
        val maxFutureSec = nowSec + 7L * 86_400L
        val minWindowSec = windowDays?.let { nowSec - it.toLong() * 86_400L }

        val keyed = ArrayList<Pair<PublicTitleDTO, Long>>(allTitles.size)
        for (item in allTitles) {
            if (releaseStatus == ExploreReleaseStatus.RELEASED && item.isUpcomingRelease) continue
            if (releaseStatus == ExploreReleaseStatus.UPCOMING && !item.isUpcomingRelease) continue
            if (selectedType != null && item.type != selectedType) continue
            if (scoreSource == ExploreScoreSource.CRITICS && item.criticScore == null) continue
            if (releaseStatus != ExploreReleaseStatus.UPCOMING && selectedTier != null) {
                if (scoreSource == ExploreScoreSource.CRITICS) {
                    if (item.isUpcomingRelease || item.criticVerdict?.tier != selectedTier) continue
                } else {
                    if (item.isUpcomingRelease || item.foundersCutVerdict.tier != selectedTier) continue
                }
            }
            if (selectedGenre != "ALL" && item.genres.none { it.equals(selectedGenre, ignoreCase = true) }) {
                continue
            }
            if (selectedLanguage != "ALL" && !item.language.equals(selectedLanguage, ignoreCase = true)) {
                continue
            }
            if (selectedYear != "ALL" && item.releaseYear.toString() != selectedYear) {
                continue
            }
            if (q.isNotEmpty()) {
                val matches = item.title.lowercase().contains(q) ||
                    item.language.lowercase().contains(q) ||
                    item.releaseYear.toString().contains(q) ||
                    item.genres.any { it.lowercase().contains(q) } ||
                    item.castMembers.any { it.lowercase().contains(q) }
                if (!matches) continue
            }
            val ts = item.releaseTimestamp
            if (minWindowSec != null && releaseStatus != ExploreReleaseStatus.UPCOMING) {
                if (item.isUpcomingRelease || ts < minWindowSec || ts > maxFutureSec) continue
            }
            keyed.add(item to ts)
        }

        val sorted = if (releaseStatus == ExploreReleaseStatus.UPCOMING) {
            keyed.sortedWith(compareBy<Pair<PublicTitleDTO, Long>> { it.second }.thenByDescending { it.first.waitingCount })
        } else if (selectedTier == VerdictTier.SKIP && sortOption == ExploreSortOption.NEWEST) {
            keyed.sortedWith(compareByDescending<Pair<PublicTitleDTO, Long>> { it.second }.thenBy { it.first.foundersCutScore })
        } else {
            when (sortOption) {
                ExploreSortOption.NEWEST -> keyed.sortedWith(
                    compareByDescending<Pair<PublicTitleDTO, Long>> { it.second }.thenByDescending { it.first.foundersCutScore }
                )
                ExploreSortOption.FOUNDERS_CUT -> keyed.sortedWith(
                    compareByDescending<Pair<PublicTitleDTO, Long>> { it.first.foundersCutScore }.thenByDescending { it.second }
                )
                ExploreSortOption.CRITICS -> keyed.sortedWith(
                    compareByDescending<Pair<PublicTitleDTO, Long>> { it.first.criticScore ?: -1.0 }.thenByDescending { it.first.foundersCutScore }
                )
                ExploreSortOption.ROOM -> keyed.sortedWith(
                    compareByDescending<Pair<PublicTitleDTO, Long>> { it.first.roomScore ?: -1.0 }.thenByDescending { it.first.foundersCutScore }
                )
            }
        }
        sorted.map { it.first }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CinemaTheme.Background)
            .statusBarsPadding()
    ) {
        // Header + Quick Actions Menu
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Explore",
                color = CinemaTheme.TextPrimary,
                fontSize = 30.sp,
                fontWeight = FontWeight.Black
            )
            QuickActionsMenuButton(
                appState = appState,
                onOpenWrapped = onOpenWrapped
            )
        }

        // Search Bar
        OutlinedTextField(
            value = searchText,
            onValueChange = { searchText = it },
            placeholder = {
                Text(
                    "Title, actor, genre, language…",
                    color = CinemaTheme.TextMuted,
                    fontSize = 14.sp
                )
            },
            leadingIcon = {
                Icon(
                    imageVector = Icons.Filled.Search,
                    contentDescription = null,
                    tint = CinemaTheme.TextMuted
                )
            },
            trailingIcon = {
                if (searchText.isNotEmpty()) {
                    IconButton(onClick = { searchText = "" }) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Clear search",
                            tint = CinemaTheme.TextSecondary
                        )
                    }
                }
            },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = CinemaTheme.Surface,
                unfocusedContainerColor = CinemaTheme.Surface,
                focusedBorderColor = CinemaTheme.Gold,
                unfocusedBorderColor = CinemaTheme.SubtleBorder,
                focusedTextColor = CinemaTheme.TextPrimary,
                unfocusedTextColor = CinemaTheme.TextPrimary,
                cursorColor = CinemaTheme.Gold,
            ),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
        )

        Spacer(Modifier.height(10.dp))

        if (isLoading && allTitles.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = CinemaTheme.Gold)
            }
        } else {
            PullToRefreshBox(
                isRefreshing = isRefreshing,
                onRefresh = {
                    scope.launch {
                        if (hasFullCatalog) {
                            loadFullCatalog(fromRefresh = true)
                        } else {
                            loadSmartFilteredSlice(
                                type = selectedType,
                                status = releaseStatus,
                                source = scoreSource,
                                tier = selectedTier,
                                winDays = windowDays,
                                fromRefresh = true,
                            )
                        }
                    }
                },
                modifier = Modifier.fillMaxSize()
            ) {
                LazyVerticalGrid(
                    columns = GridCells.Adaptive(minSize = if (isWide) 178.dp else 156.dp),
                    contentPadding = PaddingValues(start = hPad, end = hPad, top = 4.dp, bottom = 30.dp),
                    horizontalArrangement = Arrangement.spacedBy(if (isWide) 14.dp else 12.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    item(span = { GridItemSpan(maxLineSpan) }, key = "filters") {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                FilterPill(
                                    label = "Reviewed",
                                    active = releaseStatus == ExploreReleaseStatus.RELEASED,
                                    accent = CinemaTheme.Indigo,
                                    activeTextColor = Color.White,
                                ) { releaseStatus = ExploreReleaseStatus.RELEASED }

                                FilterPill(
                                    label = if (upcomingCount > 0) "Coming Soon ($upcomingCount)" else "Coming Soon",
                                    active = releaseStatus == ExploreReleaseStatus.UPCOMING,
                                    accent = CinemaTheme.Gold,
                                    activeTextColor = Color.Black,
                                ) {
                                    releaseStatus = ExploreReleaseStatus.UPCOMING
                                    selectedTier = null
                                    windowDays = null
                                }

                                FilterPill(
                                    label = "All Status",
                                    active = releaseStatus == ExploreReleaseStatus.ALL,
                                    accent = CinemaTheme.Indigo,
                                    activeTextColor = Color.White,
                                ) { releaseStatus = ExploreReleaseStatus.ALL }

                                if (releaseStatus != ExploreReleaseStatus.UPCOMING) {
                                    FilterPill(
                                        label = if (scoreSource == ExploreScoreSource.CRITICS) "★ Critics' Choice ×" else "★ Critics' Choice",
                                        active = scoreSource == ExploreScoreSource.CRITICS,
                                        accent = CinemaTheme.PurpleAccent,
                                        activeTextColor = Color.White,
                                    ) {
                                        if (scoreSource == ExploreScoreSource.CRITICS) {
                                            scoreSource = ExploreScoreSource.FOUNDERS
                                            if (sortOption == ExploreSortOption.CRITICS) sortOption = ExploreSortOption.NEWEST
                                        } else {
                                            scoreSource = ExploreScoreSource.CRITICS
                                            sortOption = ExploreSortOption.CRITICS
                                        }
                                    }

                                    val windowTextColor = if (CinemaTheme.isLight) Color.White else Color.Black
                                    FilterPill(
                                        label = if (windowDays == 30) "Last 30 Days ×" else "Last 30 Days",
                                        active = windowDays == 30,
                                        accent = CinemaTheme.EmeraldText,
                                        activeTextColor = windowTextColor,
                                    ) {
                                        windowDays = if (windowDays == 30) null else 30
                                    }
                                    if (windowDays == 60) {
                                        FilterPill(
                                            label = "Last 60 Days ×",
                                            active = true,
                                            accent = CinemaTheme.EmeraldText,
                                            activeTextColor = windowTextColor,
                                        ) {
                                            windowDays = null
                                        }
                                    }
                                }

                                Box(
                                    Modifier
                                        .width(1.dp)
                                        .height(18.dp)
                                        .background(CinemaTheme.SubtleBorder)
                                )

                                FilterPill("All", selectedType == null, CinemaTheme.Gold, Color.Black) { selectedType = null }
                                FilterPill("Movies", selectedType == MediaType.MOVIE, CinemaTheme.Gold, Color.Black) { selectedType = MediaType.MOVIE }
                                FilterPill("TV Series", selectedType == MediaType.TV_SERIES, CinemaTheme.Gold, Color.Black) { selectedType = MediaType.TV_SERIES }

                                if (releaseStatus != ExploreReleaseStatus.UPCOMING) {
                                    Box(
                                        Modifier
                                            .width(1.dp)
                                            .height(18.dp)
                                            .background(CinemaTheme.SubtleBorder)
                                    )
                                    VerdictTier.entries.forEach { tier ->
                                        FilterPill(
                                            label = tier.filterLabel,
                                            active = selectedTier == tier,
                                            accent = tier.scoreBadgeFill,
                                            activeTextColor = tier.scoreBadgeText,
                                        ) {
                                            selectedTier = if (selectedTier == tier) null else tier
                                        }
                                    }
                                }
                            }

                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                DropdownFilterChip(
                                    label = if (selectedGenre == "ALL") "Genre" else selectedGenre,
                                    icon = Icons.Filled.TheaterComedy,
                                    active = selectedGenre != "ALL",
                                    options = listOf("ALL" to "All Genres") + availableGenres.map { it to it },
                                    onSelect = { selectedGenre = it }
                                )
                                DropdownFilterChip(
                                    label = if (selectedLanguage == "ALL") "Language" else selectedLanguage,
                                    icon = Icons.Filled.Public,
                                    active = selectedLanguage != "ALL",
                                    options = listOf("ALL" to "All Languages") + availableLanguages.map { it to it },
                                    onSelect = { selectedLanguage = it }
                                )
                                DropdownFilterChip(
                                    label = if (selectedYear == "ALL") "Year" else selectedYear,
                                    icon = Icons.Filled.CalendarToday,
                                    active = selectedYear != "ALL",
                                    options = listOf("ALL" to "All Years") + availableYears.map { it.toString() to it.toString() },
                                    onSelect = { selectedYear = it }
                                )
                                DropdownFilterChip(
                                    label = sortOption.label,
                                    icon = Icons.Filled.SwapVert,
                                    active = true,
                                    options = ExploreSortOption.entries.map { it.name to it.label },
                                    onSelect = { name -> sortOption = ExploreSortOption.valueOf(name) }
                                )
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                if (isLoadingFullCatalog) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        CircularProgressIndicator(
                                            color = CinemaTheme.GoldText,
                                            strokeWidth = 2.dp,
                                            modifier = Modifier.size(14.dp)
                                        )
                                        Text(
                                            text = "Loading full catalog…",
                                            color = CinemaTheme.TextMuted,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Medium
                                        )
                                    }
                                } else {
                                    Text(
                                        text = "Showing ${filteredTitles.size} of ${maxOf(totalCatalogCount, allTitles.size)} titles",
                                        color = CinemaTheme.TextMuted,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Medium
                                    )
                                }
                                if (hasActiveFilters) {
                                    Row(
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .clickable { resetFilters() }
                                            .padding(horizontal = 6.dp, vertical = 3.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.Refresh,
                                            contentDescription = null,
                                            tint = CinemaTheme.GoldText,
                                            modifier = Modifier.size(14.dp)
                                        )
                                        Text(
                                            text = "Reset",
                                            color = CinemaTheme.GoldText,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }

                    if (filteredTitles.isEmpty()) {
                        item(span = { GridItemSpan(maxLineSpan) }, key = "empty") {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 56.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.MovieFilter,
                                    contentDescription = null,
                                    tint = CinemaTheme.TextMuted,
                                    modifier = Modifier.size(44.dp)
                                )
                                Text(
                                    text = "No matching titles",
                                    color = CinemaTheme.TextPrimary,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "Try clearing a filter or broadening your search.",
                                    color = CinemaTheme.TextMuted,
                                    fontSize = 12.5.sp
                                )
                                Button(
                                    onClick = { resetFilters() },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = CinemaTheme.Gold,
                                        contentColor = Color.Black
                                    ),
                                    shape = CircleShape
                                ) {
                                    Text("Reset All Filters", fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    } else {
                        items(filteredTitles, key = { it.id }) { item ->
                            PosterCard(
                                title = item,
                                appState = appState,
                                onSelect = onSelectTitle,
                                highlightCritics = scoreSource == ExploreScoreSource.CRITICS
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun FilterPill(
    label: String,
    active: Boolean,
    accent: Color,
    activeTextColor: Color,
    onClick: () -> Unit,
) {
    Text(
        text = label,
        color = if (active) activeTextColor else CinemaTheme.TextPrimary,
        fontSize = 12.sp,
        fontWeight = FontWeight.Bold,
        modifier = Modifier
            .then(
                if (active) {
                    Modifier
                        .clip(CircleShape)
                        .background(accent, CircleShape)
                } else {
                    Modifier.cinemaGlassPill()
                }
            )
            .clickable { onClick() }
            .padding(horizontal = 13.dp, vertical = 7.5.dp)
    )
}

@Composable
private fun DropdownFilterChip(
    label: String,
    icon: ImageVector,
    active: Boolean,
    options: List<Pair<String, String>>,
    onSelect: (String) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        Row(
            modifier = Modifier
                .cinemaGlassPill(borderTint = if (active) CinemaTheme.GoldText else null)
                .clickable { expanded = true }
                .padding(horizontal = 11.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (active) CinemaTheme.GoldText else CinemaTheme.TextSecondary,
                modifier = Modifier.size(13.dp)
            )
            Text(
                text = label,
                color = if (active) CinemaTheme.GoldText else CinemaTheme.TextPrimary,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1
            )
            Icon(
                imageVector = Icons.Filled.KeyboardArrowDown,
                contentDescription = null,
                tint = if (active) CinemaTheme.GoldText else CinemaTheme.TextMuted,
                modifier = Modifier.size(14.dp)
            )
        }

        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false },
            containerColor = CinemaTheme.Elevated
        ) {
            options.forEach { (value, display) ->
                DropdownMenuItem(
                    text = { Text(display, color = CinemaTheme.TextPrimary, fontSize = 13.sp) },
                    onClick = {
                        expanded = false
                        onSelect(value)
                    }
                )
            }
        }
    }
}
