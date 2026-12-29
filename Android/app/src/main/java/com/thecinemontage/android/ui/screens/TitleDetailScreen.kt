package com.thecinemontage.android.ui.screens

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.automirrored.filled.TrendingUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.data.AuthSheetMode
import com.thecinemontage.android.models.*
import com.thecinemontage.android.ui.components.*
import com.thecinemontage.android.ui.theme.*
import kotlinx.coroutines.launch
import java.text.NumberFormat
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TitleDetailScreen(
    initialTitle: PublicTitleDTO,
    appState: AppState,
    onBack: () -> Unit,
    onSelectTitle: (PublicTitleDTO) -> Unit,
    onOpenMember: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()
    val isWide = rememberIsExpandedScreen()
    val hPad = if (isWide) 28.dp else 16.dp

    var title by remember(initialTitle.slug) { mutableStateOf(initialTitle) }
    var reviews by remember(initialTitle.slug) { mutableStateOf<List<RoomReviewDTO>>(emptyList()) }
    var similarTitles by remember(initialTitle.slug) { mutableStateOf<List<PublicTitleDTO>>(emptyList()) }
    var myReview by remember(initialTitle.slug) { mutableStateOf<RoomReviewDTO?>(null) }
    var isLoadingDetails by remember(initialTitle.slug) { mutableStateOf(true) }
    var liveNotifyCount by remember(initialTitle.slug) { mutableIntStateOf(initialTitle.waitingCount) }

    // Modal Sheets State
    var showEditorialReader by remember { mutableStateOf(false) }
    var selectedSeasonNumber by remember { mutableStateOf<Int?>(null) }
    var selectedCastActor by remember { mutableStateOf<CastDetailDTO?>(null) }
    var expandedRoomReview by remember { mutableStateOf<RoomReviewDTO?>(null) }
    var shareCardState by remember { mutableStateOf<ShareCardSheetState?>(null) }
    var showRateSheet by remember { mutableStateOf(false) }
    var showAllRoomSheet by remember { mutableStateOf(false) }
    var showDiaryMenu by remember { mutableStateOf(false) }
    var showShareMenu by remember { mutableStateOf(false) }

    // Rate Composer & Per-Season Filter State (v1.6)
    var draftScore by remember(initialTitle.slug) { mutableDoubleStateOf(3.5) }
    var draftComment by remember(initialTitle.slug) { mutableStateOf("") }
    var selectedReviewSeason by remember(initialTitle.slug) { mutableIntStateOf(0) }
    var activeSeasonFilter by remember(initialTitle.slug) { mutableStateOf<Int?>(null) }
    var isSavingReview by remember { mutableStateOf(false) }
    var reviewMessage by remember { mutableStateOf<String?>(null) }
    var reviewError by remember { mutableStateOf<String?>(null) }
    var showConfirmReviewDialog by remember { mutableStateOf(false) }
    var showReportDialog by remember { mutableStateOf(false) }
    var reportedReviewIds by remember { mutableStateOf<Set<String>>(emptySet()) }

    val inWatchlist = appState.watchlistIds.contains(title.id)
    val isNotifying = appState.notifyingIds.contains(title.id)
    val diaryEntry = appState.diaryByTitleId[title.id]
    val isCriticUser = appState.user?.isApprovedCritic == true

    // Filter out blocked users & float own + followed reviewers first (exact iOS order)
    val visibleReviews = remember(reviews, appState.blockedIds, appState.followingIds, appState.user?.userId) {
        reviews
            .filterNot { appState.blockedIds.contains(it.userId) }
            .sortedWith(
                compareByDescending<RoomReviewDTO> { it.userId == appState.user?.userId }
                    .thenByDescending { appState.followingIds.contains(it.userId) }
                    .thenByDescending { it.updatedAt }
            )
    }
    val criticReviews = remember(visibleReviews) { visibleReviews.filter { it.isApprovedCritic } }
    val audienceReviews = remember(visibleReviews) { visibleReviews.filterNot { it.isApprovedCritic } }
    val isMultiSeasonTV = title.isMultiSeasonSeries

    val defaultReviewSeasonNumber = remember(title.seasonsList, isMultiSeasonTV, isCriticUser) {
        if (!isMultiSeasonTV) 0
        else title.seasonsList.filterNot { it.isUpcomingSeason }.maxByOrNull { it.seasonNumber }?.seasonNumber
            ?: (if (isCriticUser) title.seasonsList.minByOrNull { it.seasonNumber }?.seasonNumber else null)
            ?: 0
    }

    val myReviewsList = remember(reviews, appState.user?.userId) {
        val uid = appState.user?.userId ?: return@remember emptyList()
        reviews.filter { it.userId == uid }
    }

    fun myReviewForSeason(seasonNum: Int): RoomReviewDTO? =
        myReviewsList.firstOrNull { it.seasonNum == seasonNum }

    val activeDraftReview = myReviewForSeason(if (isMultiSeasonTV) selectedReviewSeason else 0)

    val displayedCriticReviews = remember(criticReviews, activeSeasonFilter, isMultiSeasonTV) {
        if (!isMultiSeasonTV || activeSeasonFilter == null) criticReviews
        else criticReviews.filter { it.seasonNum == activeSeasonFilter }
    }

    val displayedAudienceReviews = remember(audienceReviews, activeSeasonFilter, isMultiSeasonTV) {
        if (!isMultiSeasonTV || activeSeasonFilter == null) audienceReviews
        else audienceReviews.filter { it.seasonNum == activeSeasonFilter }
    }

    fun seasonBadgeLabel(seasonNum: Int): String =
        if (seasonNum > 0) "Season $seasonNum" else "Overall Series"

    fun openRateSheet(requestedSeason: Int? = null) {
        if (appState.user == null) {
            appState.presentAuth(AuthSheetMode.REGISTER)
            return
        }
        val target = when {
            requestedSeason != null && isMultiSeasonTV -> requestedSeason
            isMultiSeasonTV -> defaultReviewSeasonNumber
            else -> 0
        }
        selectedReviewSeason = target
        val existing = myReviewForSeason(target)
        draftScore = existing?.score ?: 3.5
        draftComment = existing?.comment.orEmpty()
        reviewError = null
        reviewMessage = null
        showRateSheet = true
    }

    suspend fun loadFullDetails() {
        isLoadingDetails = true
        runCatching { ApiClient.fetchTitleDetail(initialTitle.slug) }.onSuccess { detail ->
            title = detail.title
            appState.broadcastUpdatedTitle(detail.title)
            liveNotifyCount = detail.title.waitingCount
            reviews = detail.reviews
            similarTitles = detail.similarTitles
            myReview = detail.myReview
            val initSeason = if (detail.title.isMultiSeasonSeries) {
                detail.title.seasonsList.filterNot { it.isUpcomingSeason }.maxByOrNull { it.seasonNumber }?.seasonNumber ?: 0
            } else 0
            selectedReviewSeason = initSeason
            val matched = detail.reviews.firstOrNull { it.userId == appState.user?.userId && it.seasonNum == initSeason }
                ?: detail.myReview
            matched?.let {
                draftScore = it.score
                draftComment = it.comment.orEmpty()
            }
        }
        isLoadingDetails = false
    }

    LaunchedEffect(initialTitle.slug, appState.user?.userId) {
        loadFullDetails()
    }

    fun openHeroShareCard() {
        val founderCard = VerdictCardPayload(
            title = title.title,
            slug = title.slug,
            releaseYear = title.releaseYear,
            mediaType = title.type,
            language = title.language,
            posterUrl = title.posterUrl,
            score = title.foundersCutScore,
            verdict = title.foundersCutVerdict,
            sourceLabel = "The Founder's Cut",
            reviewerName = "The Sarvan Brothers",
            criticScore = title.criticScore,
            criticCount = title.criticCount,
            roomScore = title.roomScore,
            roomCount = title.roomReviewCount,
        )
        val mine = myReview?.let { rev ->
            VerdictCardPayload(
                title = title.title,
                slug = title.slug,
                releaseYear = title.releaseYear,
                mediaType = title.type,
                language = title.language,
                posterUrl = title.posterUrl,
                score = rev.score,
                verdict = CineScoring.verdict(rev.score, title.type),
                sourceLabel = if (rev.isApprovedCritic) {
                    "★ Approved Critic • ${rev.userCriticPublication ?: rev.userName}"
                } else {
                    "My Verdict"
                },
                reviewerName = rev.userName,
                quote = rev.comment,
                isCriticCard = rev.isApprovedCritic,
                criticPublication = rev.userCriticPublication,
                externalReviewHost = rev.externalHostLabel
            )
        }
        shareCardState = ShareCardSheetState(primary = founderCard, alternate = mine)
    }

    fun openPersonalReviewCard(rev: RoomReviewDTO) {
        val seasonTag = if (rev.seasonNum > 0) " • SEASON ${rev.seasonNum}" else ""
        shareCardState = ShareCardSheetState(
            primary = VerdictCardPayload(
                title = title.title,
                slug = title.slug,
                releaseYear = title.releaseYear,
                mediaType = title.type,
                language = title.language,
                posterUrl = title.posterUrl,
                score = rev.score,
                verdict = CineScoring.verdict(rev.score, title.type),
                sourceLabel = if (rev.isApprovedCritic) {
                    "★ Approved Critic • ${rev.userCriticPublication ?: rev.userName}$seasonTag"
                } else {
                    "My Verdict$seasonTag"
                },
                reviewerName = rev.userName,
                quote = rev.comment,
                isCriticCard = rev.isApprovedCritic,
                criticPublication = rev.userCriticPublication,
                externalReviewHost = rev.externalHostLabel
            )
        )
    }

    suspend fun submitReview() {
        isSavingReview = true
        reviewError = null
        reviewMessage = null
        val targetSeason = if (isMultiSeasonTV) selectedReviewSeason else 0
        try {
            val res = ApiClient.submitReview(title.slug, draftScore, draftComment, targetSeason)
            title = res.title
            appState.broadcastUpdatedTitle(res.title)
            myReview = res.review
            reviews = listOf(res.review) + reviews.filterNot { it.userId == res.review.userId && it.seasonNum == res.review.seasonNum }
            val scopeNote = if (isMultiSeasonTV) " (${seasonBadgeLabel(targetSeason)})" else ""
            reviewMessage = if (isCriticUser) {
                "Your score$scopeNote is now live in Approved Critics!"
            } else {
                "Your score$scopeNote is now live in The Room!"
            }
        } catch (e: Exception) {
            reviewError = e.message ?: "Could not submit review."
        } finally {
            isSavingReview = false
        }
    }

    suspend fun deleteMyReview() {
        isSavingReview = true
        reviewError = null
        reviewMessage = null
        val target = activeDraftReview ?: myReview
        try {
            val res = ApiClient.deleteMyReview(title.slug, target?.id)
            title = res.title
            appState.broadcastUpdatedTitle(res.title)
            if (target != null) {
                reviews = reviews.filterNot { it.id == target.id }
            } else {
                appState.user?.userId?.let { uid -> reviews = reviews.filterNot { it.userId == uid } }
            }
            myReview = reviews.firstOrNull { it.userId == appState.user?.userId }
            draftScore = 3.5
            draftComment = ""
            reviewMessage = "Review removed."
        } catch (e: Exception) {
            reviewError = e.message ?: "Could not delete review."
        } finally {
            isSavingReview = false
        }
    }

    // Compute exact LazyColumn index of the Reviews Hub so tapping the Hero Scoreboard scrolls right to it!
    val hasUpcomingBanner = title.isUpcomingRelease
    val hasTrailer = title.cleanTrailerKey != null
    val hasSeasons = title.type == MediaType.TV_SERIES && title.seasonsList.isNotEmpty()
    val reviewsHubIndex = 1 +
        (if (hasUpcomingBanner) 1 else 0) +
        (if (hasTrailer) 1 else 0) +
        1 + // cast_and_facts
        (if (hasSeasons) 1 else 0)

    // Confirm Review Dialog
    if (showConfirmReviewDialog) {
        val chosen = CineScoring.verdict(draftScore, title.type)
        val hasExisting = activeDraftReview != null
        val scopeSuffix = if (isMultiSeasonTV) " (${seasonBadgeLabel(selectedReviewSeason)})" else ""
        AlertDialog(
            onDismissRequest = { if (!isSavingReview) showConfirmReviewDialog = false },
            containerColor = CinemaTheme.Surface,
            titleContentColor = CinemaTheme.TextPrimary,
            textContentColor = CinemaTheme.TextSecondary,
            title = {
                Text(
                    text = if (isCriticUser) {
                        if (hasExisting) "Update Your Critic Score?" else "Post Your Critic Score?"
                    } else {
                        if (hasExisting) "Update Your Room Score?" else "Post Your Room Score?"
                    },
                    fontWeight = FontWeight.Black
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(text = "Rate \"${title.title}\"$scopeSuffix?", fontSize = 14.sp)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(chosen.tier.badgeBackground)
                            .border(1.dp, chosen.tier.badgeBorder, RoundedCornerShape(12.dp))
                            .padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "${CineScoring.format(draftScore)} / 5",
                            color = chosen.tier.scoreBadgeText,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Black,
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(chosen.tier.scoreBadgeFill)
                                .padding(horizontal = 9.dp, vertical = 5.dp)
                        )
                        Text(
                            text = chosen.message,
                            color = chosen.tier.badgeForeground,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            },
            dismissButton = {
                TextButton(onClick = { showConfirmReviewDialog = false }) {
                    Text("Cancel", color = CinemaTheme.TextSecondary)
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showConfirmReviewDialog = false
                        scope.launch { submitReview() }
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isCriticUser) CinemaTheme.PurpleAccent else CinemaTheme.Gold,
                        contentColor = if (isCriticUser) Color.White else Color.Black
                    )
                ) {
                    Text(if (myReview != null) "Confirm & Update" else "Confirm & Post", fontWeight = FontWeight.Bold)
                }
            }
        )
    }

    if (showReportDialog) {
        AlertDialog(
            onDismissRequest = { showReportDialog = false },
            containerColor = CinemaTheme.Surface,
            titleContentColor = CinemaTheme.TextPrimary,
            textContentColor = CinemaTheme.TextSecondary,
            title = { Text("Review Reported", fontWeight = FontWeight.Bold) },
            text = { Text("Thanks for keeping The Room respectful. Our moderation team has been notified.") },
            confirmButton = {
                TextButton(onClick = { showReportDialog = false }) {
                    Text("OK", color = CinemaTheme.GoldText, fontWeight = FontWeight.Bold)
                }
            }
        )
    }

    val heroDark = CinemaTheme.HeroDarkBackground

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(CinemaTheme.Background)
    ) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = 44.dp),
            verticalArrangement = Arrangement.spacedBy(26.dp)
        ) {
            // 1. HERO SECTION — Exact iOS 1.5.0 Order:
            //    Poster+Meta -> Intro -> Quick Actions -> Where to Watch -> 3-Panel Hero Scoreboard
            item(key = "hero") {
                Box(modifier = Modifier.fillMaxWidth()) {
                    AsyncImage(
                        model = title.backdropUrl ?: title.posterUrl,
                        contentDescription = title.title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.matchParentSize()
                    )
                    Box(
                        modifier = Modifier
                            .matchParentSize()
                            .background(
                                Brush.verticalGradient(
                                    0.0f to heroDark.copy(alpha = 0.45f),
                                    0.45f to heroDark.copy(alpha = 0.84f),
                                    1.0f to heroDark
                                )
                            )
                    )

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(start = hPad, end = hPad, top = 58.dp, bottom = 18.dp),
                        verticalArrangement = Arrangement.spacedBy(15.dp)
                    ) {
                        // 1A. Poster + Meta
                        Row(
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.spacedBy(16.dp)
                        ) {
                            AsyncImage(
                                model = title.posterUrl,
                                contentDescription = title.title,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .width(if (isWide) 148.dp else 112.dp)
                                    .height(if (isWide) 222.dp else 168.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(Color(0xFF191D2B))
                                    .border(1.dp, Color.White.copy(alpha = 0.2f), RoundedCornerShape(14.dp))
                            )

                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(7.dp)
                            ) {
                                Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Text(
                                            text = title.type.displayName.uppercase(),
                                            color = CinemaTheme.HeroGold,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Black,
                                            maxLines = 1,
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(CinemaTheme.HeroGold.copy(alpha = 0.16f))
                                                .border(0.8.dp, CinemaTheme.HeroGold.copy(alpha = 0.38f), CircleShape)
                                                .padding(horizontal = 8.dp, vertical = 3.5.dp)
                                        )
                                        title.certification?.takeIf { it.isNotBlank() }?.let { cert ->
                                            Text(
                                                text = cert,
                                                color = Color.White,
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Black,
                                                maxLines = 1,
                                                modifier = Modifier
                                                    .clip(RoundedCornerShape(5.dp))
                                                    .background(Color.White.copy(alpha = 0.10f))
                                                    .border(0.9.dp, Color.White.copy(alpha = 0.30f), RoundedCornerShape(5.dp))
                                                    .padding(horizontal = 6.dp, vertical = 2.5.dp)
                                            )
                                        }
                                    }
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                                    ) {
                                        Text(
                                            text = title.formattedReleaseBadge,
                                            color = Color.White.copy(alpha = 0.85f),
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            maxLines = 1
                                        )
                                        title.runtime?.takeIf { it.isNotBlank() }?.let { rt ->
                                            Text(
                                                text = "• $rt",
                                                color = Color.White.copy(alpha = 0.78f),
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                maxLines = 1
                                            )
                                        }
                                    }
                                }

                                Text(
                                    text = title.title,
                                    color = Color.White,
                                    fontSize = if (isWide) 32.sp else 23.sp,
                                    lineHeight = if (isWide) 36.sp else 27.sp,
                                    fontWeight = FontWeight.Black
                                )

                                title.tagline?.trim()?.takeIf { it.isNotEmpty() }?.let { tagline ->
                                    Text(
                                        text = "“$tagline”",
                                        color = Color(0xFFFDF08A).copy(alpha = 0.90f),
                                        fontSize = 12.5.sp,
                                        fontStyle = FontStyle.Italic,
                                        fontWeight = FontWeight.Medium,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }

                                // Option 2 Clean Hero Credit: Directed by / Created by ONLY
                                title.directorOrCreator?.trim()?.takeIf { it.isNotEmpty() }?.let { credit ->
                                    val prefix = if (title.type == MediaType.TV_SERIES) "Created by" else "Directed by"
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                                    ) {
                                        Icon(Icons.Filled.MovieCreation, contentDescription = null, tint = CinemaTheme.HeroGold, modifier = Modifier.size(12.dp))
                                        Text(prefix, color = Color.White.copy(alpha = 0.65f), fontSize = 11.5.sp)
                                        Text(credit, color = Color.White, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                }

                                if (title.genres.isNotEmpty()) {
                                    Row(
                                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        title.genres.forEach { genre ->
                                            Text(
                                                text = genre,
                                                color = Color.White.copy(alpha = 0.9f),
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                modifier = Modifier
                                                    .clip(CircleShape)
                                                    .background(Color.White.copy(alpha = 0.11f))
                                                    .border(0.8.dp, Color.White.copy(alpha = 0.18f), CircleShape)
                                                    .padding(horizontal = 9.dp, vertical = 4.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // 1B. Intro / Synopsis
                        if (title.intro.isNotBlank()) {
                            Text(
                                text = title.intro,
                                color = Color.White.copy(alpha = 0.86f),
                                fontSize = 14.sp,
                                lineHeight = 20.sp
                            )
                        }

                        // 1C. Quick Actions Row (BEFORE Where to Watch & Scoreboard — exact iOS order!)
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(9.dp)
                        ) {
                            if (title.isUpcomingRelease) {
                                Row(
                                    modifier = Modifier
                                        .then(
                                            if (isNotifying) Modifier.clip(CircleShape).background(CinemaTheme.HeroGold)
                                            else Modifier.cinemaGlassPill(borderTint = CinemaTheme.HeroGold, forceDark = true)
                                        )
                                        .clickable {
                                            scope.launch {
                                                appState.toggleNotify(title)?.let { res ->
                                                    liveNotifyCount = res.notifyCount
                                                }
                                            }
                                        }
                                        .padding(horizontal = 15.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Icon(
                                        imageVector = if (isNotifying) Icons.Filled.NotificationsActive else Icons.Outlined.Notifications,
                                        contentDescription = null,
                                        tint = if (isNotifying) Color.Black else CinemaTheme.HeroGold,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = if (isNotifying) "Notification Set ✓" else "Notify Me When Reviewed",
                                        color = if (isNotifying) Color.Black else Color.White,
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }

                            Row(
                                modifier = Modifier
                                    .then(
                                        if (inWatchlist) {
                                            Modifier
                                                .clip(CircleShape)
                                                .background(Color(0xFFEF4444).copy(alpha = 0.22f))
                                                .border(1.dp, Color(0xFFEF4444).copy(alpha = 0.6f), CircleShape)
                                        } else {
                                            Modifier.cinemaGlassPill(borderTint = Color(0xFFEF4444).copy(alpha = 0.45f), forceDark = true)
                                        }
                                    )
                                    .clickable { scope.launch { appState.toggleWatchlist(title) } }
                                    .padding(horizontal = 14.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = if (inWatchlist) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                                    contentDescription = null,
                                    tint = Color(0xFFEF4444),
                                    modifier = Modifier.size(15.dp)
                                )
                                Text(
                                    text = if (inWatchlist) "In Watchlist" else "Add to Watchlist",
                                    color = Color.White,
                                    fontSize = 12.5.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }

                            if (!title.isUpcomingRelease) {
                                Box {
                                    Row(
                                        modifier = Modifier
                                            .cinemaGlassPill(
                                                borderTint = if (diaryEntry != null) Color(0xFF34D399) else CinemaTheme.HeroIndigo,
                                                forceDark = true
                                            )
                                            .clickable {
                                                if (appState.user == null) {
                                                    appState.presentAuth(AuthSheetMode.REGISTER)
                                                } else {
                                                    showDiaryMenu = true
                                                }
                                            }
                                            .padding(horizontal = 14.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            imageVector = if (diaryEntry != null) Icons.Filled.CheckCircle else Icons.Filled.Visibility,
                                            contentDescription = null,
                                            tint = if (diaryEntry != null) Color(0xFF34D399) else CinemaTheme.HeroIndigo,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Text(
                                            text = if (diaryEntry != null) "Watched (${diaryEntry.venue.shortLabel})" else "Log Watched",
                                            color = Color.White,
                                            fontSize = 12.5.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }

                                    DropdownMenu(
                                        expanded = showDiaryMenu,
                                        onDismissRequest = { showDiaryMenu = false },
                                        containerColor = CinemaTheme.Elevated
                                    ) {
                                        WatchVenue.entries.forEach { venue ->
                                            DropdownMenuItem(
                                                text = {
                                                    Text(
                                                        text = if (diaryEntry?.venue == venue) "${venue.label} ✓" else venue.label,
                                                        color = if (diaryEntry?.venue == venue) CinemaTheme.GoldText else CinemaTheme.TextPrimary,
                                                        fontWeight = FontWeight.SemiBold
                                                    )
                                                },
                                                onClick = {
                                                    showDiaryMenu = false
                                                    scope.launch { appState.logDiary(title.id, venue) }
                                                }
                                            )
                                        }
                                        if (diaryEntry != null) {
                                            HorizontalDivider(color = CinemaTheme.SubtleBorder)
                                            DropdownMenuItem(
                                                text = { Text("Remove from Diary", color = CinemaTheme.DangerRed) },
                                                onClick = {
                                                    showDiaryMenu = false
                                                    scope.launch { appState.removeDiary(title.id) }
                                                }
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // 1D. Where to Watch (BEFORE Hero Scoreboard — exact iOS order!)
                        if (title.watchProvidersList.isNotEmpty() || title.formattedDigitalDate != null) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(Color.White.copy(alpha = 0.04f))
                                    .border(0.8.dp, Color.White.copy(alpha = 0.11f), RoundedCornerShape(16.dp))
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(9.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                                    ) {
                                        Icon(Icons.Filled.Tv, contentDescription = null, tint = CinemaTheme.HeroGold, modifier = Modifier.size(14.dp))
                                        Text(
                                            text = if (title.isUpcomingRelease) "RELEASING ON" else "WHERE TO WATCH",
                                            color = Color.White.copy(alpha = 0.78f),
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                    }
                                    Text("Data via TMDB / JustWatch", color = Color.White.copy(alpha = 0.42f), fontSize = 9.5.sp)
                                }

                                if (title.watchProvidersList.isNotEmpty()) {
                                    Row(
                                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        title.watchProvidersList.forEach { provider ->
                                            val pillShape = RoundedCornerShape(11.dp)
                                            Row(
                                                modifier = Modifier
                                                    .clip(pillShape)
                                                    .background(
                                                        if (provider.isTheater) CinemaTheme.HeroGold.copy(alpha = 0.16f)
                                                        else Color(0xFF11141E),
                                                        pillShape
                                                    )
                                                    .border(
                                                        0.9.dp,
                                                        if (provider.isTheater) CinemaTheme.HeroGold.copy(alpha = 0.45f)
                                                        else Color.White.copy(alpha = 0.15f),
                                                        pillShape
                                                    )
                                                    .padding(horizontal = 11.dp, vertical = 7.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                when {
                                                    provider.isTheater -> Icon(Icons.Filled.ConfirmationNumber, contentDescription = null, tint = CinemaTheme.HeroGold, modifier = Modifier.size(16.dp))
                                                    provider.logoUrl != null -> AsyncImage(
                                                        model = provider.logoUrl,
                                                        contentDescription = provider.name,
                                                        contentScale = ContentScale.Crop,
                                                        modifier = Modifier.size(20.dp).clip(RoundedCornerShape(5.dp))
                                                    )
                                                    else -> Icon(Icons.Filled.Tv, contentDescription = null, tint = Color.White.copy(alpha = 0.75f), modifier = Modifier.size(15.dp))
                                                }
                                                Text(
                                                    text = provider.name,
                                                    color = if (provider.isTheater) Color(0xFFFDE68A) else Color.White,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                if (provider.isRent) {
                                                    Text("Rent/Buy", color = Color.White.copy(alpha = 0.52f), fontSize = 9.5.sp, fontWeight = FontWeight.SemiBold)
                                                }
                                            }
                                        }
                                    }
                                }

                                title.formattedDigitalDate?.let { digital ->
                                    Row(
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(Color(0xFF38BDF8).copy(alpha = 0.14f))
                                            .border(0.8.dp, Color(0xFF38BDF8).copy(alpha = 0.34f), CircleShape)
                                            .padding(horizontal = 10.dp, vertical = 4.5.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                                    ) {
                                        Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = Color(0xFF7DD3FC), modifier = Modifier.size(12.dp))
                                        Text("Digital / OTT: $digital", color = Color(0xFFBAE6FD), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }

                        // 1E. Flagship 3-Panel Hero Scoreboard (Exact iOS 1.5.0 & Web Match!)
                        if (!title.isUpcomingRelease) {
                            val hasWrittenReview = !title.foundersCutReview.isNullOrBlank()
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(Color(0xEB11141E))
                                    .border(1.dp, Color.White.copy(alpha = 0.14f), RoundedCornerShape(18.dp))
                                    .clickable {
                                        scope.launch { listState.animateScrollToItem(reviewsHubIndex) }
                                    }
                            ) {
                                if (isWide) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min)
                                    ) {
                                        HeroScorePanelFounders(title, Modifier.weight(1f))
                                        Box(Modifier.width(1.dp).fillMaxHeight().background(Color.White.copy(alpha = 0.10f)))
                                        HeroScorePanelCritics(title, Modifier.weight(1f))
                                        Box(Modifier.width(1.dp).fillMaxHeight().background(Color.White.copy(alpha = 0.10f)))
                                        HeroScorePanelRoom(title, Modifier.weight(1f))
                                    }
                                } else {
                                    Column(modifier = Modifier.fillMaxWidth()) {
                                        HeroScorePanelFounders(title, Modifier.fillMaxWidth())
                                        HorizontalDivider(color = Color.White.copy(alpha = 0.10f))
                                        HeroScorePanelCritics(title, Modifier.fillMaxWidth())
                                        HorizontalDivider(color = Color.White.copy(alpha = 0.10f))
                                        HeroScorePanelRoom(title, Modifier.fillMaxWidth())
                                    }
                                }

                                HorizontalDivider(color = Color.White.copy(alpha = 0.10f))

                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(Color.White.copy(alpha = 0.03f))
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = "Three perspectives · Founder's Cut, Critics & Room",
                                        color = Color.White.copy(alpha = 0.56f),
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Text(
                                            text = if (hasWrittenReview) "Read Reviews" else "Jump to Reviews",
                                            color = CinemaTheme.HeroGold,
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                        Icon(Icons.Filled.ArrowDownward, contentDescription = null, tint = CinemaTheme.HeroGold, modifier = Modifier.size(13.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // 2. Coming Soon Countdown (when upcoming)
            if (hasUpcomingBanner) {
                item(key = "upcoming_banner") {
                    Column(
                        modifier = Modifier
                            .padding(horizontal = hPad)
                            .cinemaCard(cornerRadius = 20.dp, accentBorder = CinemaTheme.Gold)
                            .padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(
                            modifier = Modifier
                                .clip(CircleShape)
                                .background(CinemaTheme.Gold.copy(alpha = 0.14f))
                                .border(0.8.dp, CinemaTheme.GoldText.copy(alpha = 0.38f), CircleShape)
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(Icons.Filled.Schedule, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(13.dp))
                            Text("COMING SOON — VERDICT PENDING", color = CinemaTheme.GoldText, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(title.formattedFullReleaseDate, color = CinemaTheme.TextPrimary, fontSize = 22.sp, fontWeight = FontWeight.Black)
                            Text(
                                text = title.countdownBadge,
                                color = CinemaTheme.GoldText,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(CinemaTheme.Gold.copy(alpha = 0.14f))
                                    .border(0.8.dp, CinemaTheme.GoldText.copy(alpha = 0.35f), RoundedCornerShape(8.dp))
                                    .padding(horizontal = 9.dp, vertical = 4.dp)
                            )
                        }
                        Text(
                            text = if (liveNotifyCount > 0) {
                                "$liveNotifyCount ${if (liveNotifyCount == 1) "member" else "members"} waiting • Tap Notify Me above to get alerted when The Founder's Cut drops."
                            } else {
                                "Tap Notify Me When Reviewed above and we'll alert you the moment The Founder's Cut verdict drops — zero spoilers, zero ads."
                            },
                            color = CinemaTheme.TextSecondary,
                            fontSize = 12.5.sp,
                            lineHeight = 18.sp
                        )

                        val earlyScore = title.criticScore
                        val earlyVerdict = title.criticVerdict
                        if (earlyScore != null && earlyVerdict != null && title.criticCount > 0) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(CinemaTheme.PurpleAccent.copy(alpha = 0.12f))
                                    .border(0.9.dp, CinemaTheme.PurpleAccent.copy(alpha = 0.35f), RoundedCornerShape(14.dp))
                                    .padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(width = 44.dp, height = 40.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(earlyVerdict.tier.scoreBadgeFill),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(CineScoring.format(earlyScore), color = earlyVerdict.tier.scoreBadgeText, fontSize = 16.sp, fontWeight = FontWeight.Black)
                                }
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Icon(Icons.Filled.Star, contentDescription = null, tint = CinemaTheme.PurpleAccent, modifier = Modifier.size(12.dp))
                                        Text("EARLY APPROVED CRITICS (${title.criticCount})", color = CinemaTheme.PurpleAccent, fontSize = 10.sp, fontWeight = FontWeight.Black)
                                    }
                                    Text(earlyVerdict.message, color = CinemaTheme.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 2)
                                }
                            }
                        }
                    }
                }
            }

            // 3. Official Trailer (EXACT iOS Position: Directly after Hero!)
            val trailerKey = title.cleanTrailerKey
            if (trailerKey != null) {
                item(key = "trailer") {
                    TrailerPlayer(
                        trailerKey = trailerKey,
                        title = title.title,
                        backdropUrl = title.backdropUrl,
                        modifier = Modifier
                            .padding(horizontal = hPad)
                            .widthIn(max = 760.dp)
                    )
                }
            }

            // 4. Top Billed Cast + Facts (EXACT iOS Position: Side-by-side on Foldables/Tablets, Cast then Facts on Phones!)
            item(key = "cast_and_facts") {
                val castSection: @Composable (Modifier, Boolean) -> Unit = { mod, padInside ->
                    if (title.castDetails.isNotEmpty()) {
                        Column(modifier = mod, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = if (padInside) hPad else 0.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text("Top Billed Cast", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                                    Text("Tap any actor for age, bio & filmography", color = CinemaTheme.TextMuted, fontSize = 11.5.sp)
                                }
                                Text("${title.castDetails.size} cast", color = CinemaTheme.TextMuted, fontSize = 12.sp)
                            }

                            LazyRow(
                                contentPadding = PaddingValues(horizontal = if (padInside) hPad else 0.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                items(title.castDetails) { actor ->
                                    Column(
                                        modifier = Modifier
                                            .width(122.dp)
                                            .clip(RoundedCornerShape(14.dp))
                                            .background(CinemaTheme.Surface)
                                            .border(0.8.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(14.dp))
                                            .clickable { selectedCastActor = actor }
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(152.dp)
                                                .background(CinemaTheme.Elevated),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            if (actor.profileUrl != null) {
                                                AsyncImage(
                                                    model = actor.profileUrl,
                                                    contentDescription = actor.name,
                                                    contentScale = ContentScale.Crop,
                                                    modifier = Modifier.fillMaxSize()
                                                )
                                            } else {
                                                Text(actor.initials, color = CinemaTheme.TextMuted, fontSize = 20.sp, fontWeight = FontWeight.Black)
                                            }
                                        }
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(64.dp)
                                                .padding(9.dp),
                                            verticalArrangement = Arrangement.spacedBy(2.dp)
                                        ) {
                                            Text(actor.name, color = CinemaTheme.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                            if (!actor.character.isNullOrBlank()) {
                                                Text(actor.character, color = CinemaTheme.TextMuted, fontSize = 10.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                val factsSection: @Composable (Modifier) -> Unit = { mod ->
                    Column(
                        modifier = mod
                            .clip(RoundedCornerShape(18.dp))
                            .background(CinemaTheme.Surface)
                            .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(18.dp))
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            Icon(Icons.Filled.Info, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(14.dp))
                            Text(
                                text = if (title.type == MediaType.TV_SERIES) "SERIES FACTS" else "MOVIE FACTS",
                                color = CinemaTheme.GoldText,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }

                        if (isWide) {
                            FactCell("STATUS", title.status ?: "Released", Icons.Filled.Verified, Modifier.fillMaxWidth())
                            title.certification?.takeIf { it.isNotBlank() }?.let {
                                FactCell("CONTENT RATING", it, Icons.Filled.Shield, Modifier.fillMaxWidth())
                            }
                            title.directorOrCreator?.takeIf { it.isNotBlank() }?.let {
                                FactCell(if (title.type == MediaType.TV_SERIES) "CREATED BY" else "DIRECTOR", it, Icons.Filled.MovieCreation, Modifier.fillMaxWidth())
                            }
                            title.networkOrStudio?.takeIf { it.isNotBlank() }?.let {
                                FactCell(if (title.type == MediaType.TV_SERIES) "NETWORK" else "STUDIO", it, Icons.Filled.Business, Modifier.fillMaxWidth())
                            }
                            FactCell("ORIGINAL LANGUAGE", title.language, Icons.Filled.Public, Modifier.fillMaxWidth())
                            if (title.type == MediaType.MOVIE) {
                                FactCell("BUDGET", formatUsd(title.budget), Icons.Filled.AttachMoney, Modifier.fillMaxWidth())
                                FactCell("REVENUE", formatUsd(title.revenue), Icons.AutoMirrored.Filled.TrendingUp, Modifier.fillMaxWidth())
                            }
                        } else {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                                FactCell("STATUS", title.status ?: "Released", Icons.Filled.Verified, Modifier.weight(1f))
                                FactCell("ORIGINAL LANGUAGE", title.language, Icons.Filled.Public, Modifier.weight(1f))
                            }
                            if (!title.certification.isNullOrBlank() || !title.networkOrStudio.isNullOrBlank()) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                                    FactCell("CONTENT RATING", title.certification?.ifBlank { "NR" } ?: "NR", Icons.Filled.Shield, Modifier.weight(1f))
                                    FactCell(
                                        if (title.type == MediaType.TV_SERIES) "NETWORK" else "STUDIO",
                                        title.networkOrStudio?.ifBlank { "—" } ?: "—",
                                        Icons.Filled.Business,
                                        Modifier.weight(1f)
                                    )
                                }
                            }
                            title.directorOrCreator?.takeIf { it.isNotBlank() }?.let { creator ->
                                FactCell(if (title.type == MediaType.TV_SERIES) "CREATED BY" else "DIRECTED BY", creator, Icons.Filled.MovieCreation, Modifier.fillMaxWidth())
                            }
                            if (title.type == MediaType.MOVIE) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                                    FactCell("BUDGET", formatUsd(title.budget), Icons.Filled.AttachMoney, Modifier.weight(1f))
                                    FactCell("REVENUE", formatUsd(title.revenue), Icons.AutoMirrored.Filled.TrendingUp, Modifier.weight(1f))
                                }
                            }
                        }
                    }
                }

                if (isWide && title.castDetails.isNotEmpty()) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = hPad),
                        horizontalArrangement = Arrangement.spacedBy(22.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        castSection(Modifier.weight(1f), false)
                        factsSection(Modifier.width(276.dp))
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(22.dp)) {
                        castSection(Modifier.fillMaxWidth(), true)
                        factsSection(Modifier.fillMaxWidth().padding(horizontal = hPad))
                    }
                }
            }

            // 5. TV Series Seasons & Episode Guide (EXACT iOS Position: After Cast & Facts, Before Reviews Hub!)
            if (hasSeasons) {
                item(key = "seasons") {
                    val sortedSeasons = remember(title.seasonsList) { title.seasonsList.sortedBy { it.seasonNumber } }
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = hPad),
                            verticalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Box(Modifier.width(4.dp).height(20.dp).clip(CircleShape).background(CinemaTheme.Gold))
                                Text("Seasons & Episode Guide", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                                Text(
                                    text = "${sortedSeasons.size} ${if (sortedSeasons.size == 1) "Season" else "Seasons"}",
                                    color = CinemaTheme.TextSecondary,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.clip(CircleShape).background(CinemaTheme.SubtleFill).padding(horizontal = 8.dp, vertical = 3.dp)
                                )
                            }
                            if (sortedSeasons.size > 1) {
                                Text(
                                    text = "Season-by-season scores & reviews",
                                    color = CinemaTheme.TextMuted,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Medium,
                                    modifier = Modifier.padding(start = 12.dp)
                                )
                            }
                        }

                        LazyRow(
                            contentPadding = PaddingValues(horizontal = hPad),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            items(sortedSeasons, key = { it.seasonNumber }) { season ->
                                val sVerdict = season.liveVerdict
                                Column(
                                    modifier = Modifier
                                        .width(152.dp)
                                        .clip(RoundedCornerShape(16.dp))
                                        .background(CinemaTheme.Surface)
                                        .border(0.9.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(16.dp))
                                        .clickable { selectedSeasonNumber = season.seasonNumber }
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .aspectRatio(2f / 3f)
                                            .background(CinemaTheme.Elevated)
                                    ) {
                                        AsyncImage(
                                            model = season.posterUrl ?: title.posterUrl,
                                            contentDescription = season.displayName,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.fillMaxSize()
                                        )

                                        if (season.isUpcomingSeason) {
                                            Text(
                                                text = "Coming Soon",
                                                color = Color.Black,
                                                fontSize = 9.5.sp,
                                                fontWeight = FontWeight.Black,
                                                modifier = Modifier
                                                    .align(Alignment.TopEnd)
                                                    .padding(7.dp)
                                                    .clip(RoundedCornerShape(7.dp))
                                                    .background(CinemaTheme.HeroGold)
                                                    .padding(horizontal = 7.dp, vertical = 3.dp)
                                            )
                                        }

                                        if (season.isRecentSeason) {
                                            Text(
                                                text = "NEW",
                                                color = Color.White,
                                                fontSize = 9.sp,
                                                fontWeight = FontWeight.Black,
                                                modifier = Modifier
                                                    .align(Alignment.TopStart)
                                                    .padding(7.dp)
                                                    .clip(RoundedCornerShape(6.dp))
                                                    .background(Color(0xFF059669))
                                                    .padding(horizontal = 6.dp, vertical = 2.5.dp)
                                            )
                                        }
                                    }

                                    Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text(season.displayName, color = CinemaTheme.TextPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        val meta = buildList {
                                            if (season.episodeCount > 0) add("${season.episodeCount} eps")
                                            season.formattedAirDate?.let { add(it) }
                                        }.joinToString(" • ")
                                        Text(
                                            text = meta.ifBlank { if (season.isUpcomingSeason) "TBA" else "Season ${season.seasonNumber}" },
                                            color = CinemaTheme.TextMuted,
                                            fontSize = 10.5.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )

                                        // 3-Score Per-Season Mini Strip (Founder | ★ Critics | 👥 Room)
                                        if (!season.isUpcomingSeason || season.calibratedCriticScore != null) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.spacedBy(3.5.dp)
                                            ) {
                                                Row(
                                                    modifier = Modifier
                                                        .weight(1f)
                                                        .clip(RoundedCornerShape(5.dp))
                                                        .background(sVerdict?.tier?.scoreBadgeFill ?: CinemaTheme.SubtleFill)
                                                        .padding(vertical = 3.dp),
                                                    horizontalArrangement = Arrangement.Center,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Icon(Icons.Filled.WorkspacePremium, contentDescription = null, tint = sVerdict?.tier?.scoreBadgeText ?: CinemaTheme.TextMuted, modifier = Modifier.size(9.dp))
                                                    Spacer(Modifier.width(1.5.dp))
                                                    Text(season.score?.let(CineScoring::format) ?: "—", color = sVerdict?.tier?.scoreBadgeText ?: CinemaTheme.TextMuted, fontSize = 9.5.sp, fontWeight = FontWeight.Black)
                                                }
                                                val cs = season.calibratedCriticScore
                                                Row(
                                                    modifier = Modifier
                                                        .weight(1f)
                                                        .clip(RoundedCornerShape(5.dp))
                                                        .background(CinemaTheme.PurpleAccent.copy(alpha = 0.14f))
                                                        .padding(vertical = 3.dp),
                                                    horizontalArrangement = Arrangement.Center,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Icon(Icons.Filled.Star, contentDescription = null, tint = CinemaTheme.PurpleAccent, modifier = Modifier.size(9.dp))
                                                    Spacer(Modifier.width(1.5.dp))
                                                    Text(cs?.let(CineScoring::format) ?: "—", color = CinemaTheme.PurpleAccent, fontSize = 9.5.sp, fontWeight = FontWeight.Bold)
                                                }
                                                val rs = season.calibratedRoomScore
                                                Row(
                                                    modifier = Modifier
                                                        .weight(1f)
                                                        .clip(RoundedCornerShape(5.dp))
                                                        .background(if (rs != null) CinemaTheme.Indigo.copy(alpha = 0.14f) else CinemaTheme.SubtleFill)
                                                        .padding(vertical = 3.dp),
                                                    horizontalArrangement = Arrangement.Center,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Icon(Icons.Filled.Groups, contentDescription = null, tint = if (rs != null) CinemaTheme.Indigo else CinemaTheme.TextMuted, modifier = Modifier.size(9.dp))
                                                    Spacer(Modifier.width(1.5.dp))
                                                    Text(rs?.let(CineScoring::format) ?: "—", color = if (rs != null) CinemaTheme.Indigo else CinemaTheme.TextMuted, fontSize = 9.5.sp, fontWeight = FontWeight.Bold)
                                                }
                                            }
                                        }

                                        val hasWritten = !season.isUpcomingSeason && !season.review.isNullOrBlank()
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(CircleShape)
                                                .background(if (hasWritten) CinemaTheme.Gold.copy(alpha = 0.16f) else CinemaTheme.SubtleFill)
                                                .border(0.8.dp, if (hasWritten) CinemaTheme.GoldText.copy(alpha = 0.45f) else CinemaTheme.SubtleBorder, CircleShape)
                                                .padding(vertical = 5.dp),
                                            horizontalArrangement = Arrangement.Center,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = if (hasWritten) "Read Review →" else "Season Info →",
                                                color = if (hasWritten) CinemaTheme.GoldText else CinemaTheme.TextSecondary,
                                                fontSize = 10.5.sp,
                                                fontWeight = FontWeight.ExtraBold
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // 6. UNIFIED REVIEWS HUB — Exact iOS 1.5.0 Order:
            //    Divider -> The Founder's Cut Review -> Approved Critics (ALWAYS shown!) -> The Room Reviews
            item(key = "reviews_hub") {
                Column(verticalArrangement = Arrangement.spacedBy(22.dp)) {
                    HorizontalDivider(
                        modifier = Modifier.padding(horizontal = hPad),
                        color = CinemaTheme.SubtleBorder
                    )

                    if (!title.isUpcomingRelease) {
                        // Row 1: The Founder's Cut Review
                        val reviewText = title.foundersCutReview?.trim()
                        if (!reviewText.isNullOrEmpty()) {
                            Column(
                                modifier = Modifier.padding(horizontal = hPad),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Box(Modifier.width(4.dp).height(20.dp).clip(CircleShape).background(CinemaTheme.Gold))
                                        Text("The Founder's Cut Review", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.Black)
                                    }
                                    if (title.isMultiSeasonSeries) {
                                        Text(
                                            text = "OVERALL SERIES VERDICT",
                                            color = CinemaTheme.GoldText,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Black,
                                            letterSpacing = 0.8.sp,
                                            modifier = Modifier
                                                .padding(start = 12.dp)
                                                .clip(CircleShape)
                                                .background(CinemaTheme.Gold.copy(alpha = 0.14f))
                                                .border(0.9.dp, CinemaTheme.Gold.copy(alpha = 0.35f), CircleShape)
                                                .padding(horizontal = 9.dp, vertical = 3.dp)
                                        )
                                    }
                                }
                                FoundersCutPreviewCard(
                                    title = title,
                                    reviewText = reviewText,
                                    onReadFull = { showEditorialReader = true }
                                )
                            }
                        }
                    }

                    // Season Filter Bar for Multi-Season TV Series (v1.6)
                    if (isMultiSeasonTV && (criticReviews.isNotEmpty() || audienceReviews.isNotEmpty())) {
                        val orderedDesc = remember(title.seasonsList) { title.seasonsList.sortedByDescending { it.seasonNumber } }
                        val overallCnt = visibleReviews.count { it.seasonNum == 0 }
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                text = "FILTER REVIEWS BY SEASON",
                                color = CinemaTheme.TextMuted,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black,
                                modifier = Modifier.padding(horizontal = hPad)
                            )
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState())
                                    .padding(horizontal = hPad),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                SeasonFilterChip("All (${criticReviews.size + audienceReviews.size})", activeSeasonFilter == null) {
                                    activeSeasonFilter = null
                                }
                                orderedDesc.forEach { s ->
                                    val cnt = visibleReviews.count { it.seasonNum == s.seasonNumber }
                                    SeasonFilterChip(
                                        label = if (cnt > 0) "S${s.seasonNumber} ($cnt)" else "Season ${s.seasonNumber}",
                                        selected = activeSeasonFilter == s.seasonNumber
                                    ) {
                                        activeSeasonFilter = s.seasonNumber
                                    }
                                }
                                if (overallCnt > 0) {
                                    SeasonFilterChip("Overall ($overallCnt)", activeSeasonFilter == 0) {
                                        activeSeasonFilter = 0
                                    }
                                }
                            }
                        }
                    }

                    // Row 2A: Approved Critics (ALWAYS visible — unlocked early for press screenings!)
                    val upcoming = title.isUpcomingRelease
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = hPad),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Box(Modifier.width(4.dp).height(20.dp).clip(CircleShape).background(CinemaTheme.PurpleAccent))
                                Text(if (upcoming) "Early Approved Critics" else "Approved Critics", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.Black)
                                Text(
                                    text = "${displayedCriticReviews.size}",
                                    color = CinemaTheme.PurpleAccent,
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(CinemaTheme.PurpleAccent.copy(alpha = 0.14f))
                                        .padding(horizontal = 8.dp, vertical = 2.5.dp)
                                )
                            }

                            if (isCriticUser) {
                                Row(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(CinemaTheme.PurpleAccent)
                                        .clickable { openRateSheet(activeSeasonFilter) }
                                        .padding(horizontal = 12.dp, vertical = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(Icons.Filled.Star, contentDescription = null, tint = Color.White, modifier = Modifier.size(12.dp))
                                    Text(
                                        text = when {
                                            upcoming && myReviewsList.isNotEmpty() -> "Edit Early Review"
                                            upcoming -> "Post Early Review"
                                            myReviewsList.isNotEmpty() -> "Edit Critic Review"
                                            else -> "Post Critic Review"
                                        },
                                        color = Color.White,
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Black
                                    )
                                }
                            }
                        }

                        if (displayedCriticReviews.isEmpty()) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = hPad)
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(CinemaTheme.PurpleAccent.copy(alpha = 0.08f))
                                    .border(0.9.dp, CinemaTheme.PurpleAccent.copy(alpha = 0.28f), RoundedCornerShape(16.dp))
                                    .padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = when {
                                        activeSeasonFilter != null -> "No Approved Critic reviews for ${seasonBadgeLabel(activeSeasonFilter!!)} yet"
                                        upcoming -> "No early press-screening reviews for ${title.title} yet"
                                        else -> "No Approved Critic reviews for ${title.title} yet"
                                    },
                                    color = CinemaTheme.TextPrimary,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = if (upcoming) {
                                        "Approved Critics with press-screening access can publish early verdicts ahead of release day — isolated from audience scores."
                                    } else {
                                        "Critic ratings stay separate from audience scores so they're never skewed. Publish film/TV reviews? Apply as a Critic in Account."
                                    },
                                    color = CinemaTheme.TextSecondary,
                                    fontSize = 12.sp,
                                    lineHeight = 17.sp
                                )
                            }
                        } else {
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = hPad),
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                items(displayedCriticReviews, key = { it.id }) { rev ->
                                    ReviewCardItem(
                                        rev = rev,
                                        title = title,
                                        appState = appState,
                                        reportedReviewIds = reportedReviewIds,
                                        fixedWidth = 296.dp,
                                        onExpand = { expandedRoomReview = rev },
                                        onViewProfile = { onOpenMember(rev.userId) },
                                        onShareOwnCard = { openPersonalReviewCard(rev) },
                                        onReport = {
                                            reportedReviewIds = reportedReviewIds + rev.id
                                            showReportDialog = true
                                        },
                                        onBlock = { scope.launch { appState.blockUser(rev.userId) } }
                                    )
                                }
                            }
                        }
                    }

                    // Row 2B: The Room Reviews
                    if (title.isUpcomingRelease) {
                        Column(
                            modifier = Modifier
                                .padding(horizontal = hPad)
                                .fillMaxWidth()
                                .cinemaCard(cornerRadius = 20.dp)
                                .padding(22.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Filled.Groups, contentDescription = null, tint = CinemaTheme.Indigo, modifier = Modifier.size(28.dp))
                            Text("The Room Opens on Release Day", color = CinemaTheme.TextPrimary, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                            Text(
                                text = "To keep scores honest, member reviews unlock once ${title.title} releases. Tap Notify Me above to be first in The Room!",
                                color = CinemaTheme.TextSecondary,
                                fontSize = 12.5.sp,
                                textAlign = TextAlign.Center
                            )
                        }
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(horizontal = hPad),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Box(Modifier.width(4.dp).height(20.dp).clip(CircleShape).background(CinemaTheme.Indigo))
                                    Text("The Room Reviews", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.Black)
                                    Text(
                                        text = "${displayedAudienceReviews.size}",
                                        color = CinemaTheme.TextSecondary,
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.clip(CircleShape).background(CinemaTheme.SubtleFill).padding(horizontal = 8.dp, vertical = 2.5.dp)
                                    )
                                }

                                if (displayedAudienceReviews.isNotEmpty()) {
                                    Text(
                                        text = "View All",
                                        color = CinemaTheme.TextPrimary,
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.SubtleFill)
                                            .clickable { showAllRoomSheet = true }
                                            .padding(horizontal = 11.dp, vertical = 6.dp)
                                    )
                                }
                            }

                            // Primary Rate / Edit CTA (hidden for Approved Critics who use Critics section above — exact iOS match!)
                            if (!isCriticUser) {
                                val primaryOwn = myReviewsList.firstOrNull()
                                Row(
                                    modifier = Modifier.padding(horizontal = hPad),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.Gold)
                                            .clickable { openRateSheet(activeSeasonFilter) }
                                            .padding(horizontal = 16.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            imageVector = if (primaryOwn != null) Icons.Filled.Edit else Icons.Filled.Add,
                                            contentDescription = null,
                                            tint = Color.Black,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Text(
                                            text = when {
                                                primaryOwn != null && isMultiSeasonTV -> "Rate / Edit Season"
                                                primaryOwn != null -> "Edit My Room Rating"
                                                else -> "Rate in The Room"
                                            },
                                            color = Color.Black,
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Black
                                        )
                                    }

                                    primaryOwn?.let { mine ->
                                        Row(
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(CinemaTheme.Gold.copy(alpha = 0.16f))
                                                .border(0.9.dp, CinemaTheme.GoldText.copy(alpha = 0.38f), CircleShape)
                                                .clickable { openPersonalReviewCard(mine) }
                                                .padding(horizontal = 13.dp, vertical = 10.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                                        ) {
                                            Icon(Icons.Filled.Style, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(14.dp))
                                            Text("Share My Card", color = CinemaTheme.GoldText, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }

                            if (isLoadingDetails && displayedAudienceReviews.isEmpty()) {
                                Box(Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) {
                                    CircularProgressIndicator(color = CinemaTheme.Gold)
                                }
                            } else if (displayedAudienceReviews.isEmpty()) {
                                Text(
                                    text = if (activeSeasonFilter != null) {
                                        "No Room reviews for ${seasonBadgeLabel(activeSeasonFilter!!)} yet — be the first!"
                                    } else {
                                        "The Room is quiet so far — be the first member to rate ${title.title}."
                                    },
                                    color = CinemaTheme.TextMuted,
                                    fontSize = 13.sp,
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = hPad)
                                        .clip(RoundedCornerShape(16.dp))
                                        .background(CinemaTheme.Surface)
                                        .border(0.9.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(16.dp))
                                        .padding(22.dp)
                                )
                            } else {
                                LazyRow(
                                    contentPadding = PaddingValues(horizontal = hPad),
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    items(displayedAudienceReviews.take(20), key = { it.id }) { rev ->
                                        ReviewCardItem(
                                            rev = rev,
                                            title = title,
                                            appState = appState,
                                            reportedReviewIds = reportedReviewIds,
                                            fixedWidth = 296.dp,
                                            onExpand = { expandedRoomReview = rev },
                                            onViewProfile = { onOpenMember(rev.userId) },
                                            onShareOwnCard = { openPersonalReviewCard(rev) },
                                            onReport = {
                                                reportedReviewIds = reportedReviewIds + rev.id
                                                showReportDialog = true
                                            },
                                            onBlock = { scope.launch { appState.blockUser(rev.userId) } }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // 7. More Like This Carousel
            if (similarTitles.isNotEmpty()) {
                item(key = "similar") {
                    PosterCarousel(
                        heading = "More Like This",
                        subtitle = if (title.genres.isEmpty()) {
                            "Similar picks on theCineMontage"
                        } else {
                            "Similar ${title.type.pluralName.lowercase()} in ${title.genres.take(3).joinToString(", ")}"
                        },
                        titles = similarTitles,
                        appState = appState,
                        onSelect = onSelectTitle
                    )
                }
            }
        }

        // Floating Back Button
        Box(
            modifier = Modifier
                .align(Alignment.TopStart)
                .statusBarsPadding()
                .padding(top = 10.dp, start = 14.dp)
                .size(40.dp)
                .cinemaGlassPill(forceDark = true)
                .clickable { onBack() },
            contentAlignment = Alignment.Center
        ) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = Color.White, modifier = Modifier.size(20.dp))
        }

        // Floating Top-Right Share Menu (Exact iOS Option 2 Parity: Share Link + Share HD Verdict Card)
        Box(
            modifier = Modifier
                .align(Alignment.TopEnd)
                .statusBarsPadding()
                .padding(top = 10.dp, end = 14.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .cinemaGlassPill(forceDark = true)
                    .clickable { showShareMenu = true },
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Filled.Share, contentDescription = "Share", tint = Color.White, modifier = Modifier.size(19.dp))
            }
            DropdownMenu(
                expanded = showShareMenu,
                onDismissRequest = { showShareMenu = false },
                containerColor = CinemaTheme.Elevated
            ) {
                DropdownMenuItem(
                    text = {
                        Text(
                            text = if (title.isUpcomingRelease) "Share Upcoming Link" else "Share Review Link",
                            color = CinemaTheme.TextPrimary,
                            fontWeight = FontWeight.SemiBold
                        )
                    },
                    leadingIcon = { Icon(Icons.Filled.Link, contentDescription = null, tint = CinemaTheme.TextSecondary) },
                    onClick = {
                        showShareMenu = false
                        val shareIntent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_SUBJECT, "${title.title} — theCineMontage")
                            putExtra(Intent.EXTRA_TEXT, title.noSpoilerShareMessage)
                        }
                        context.startActivity(Intent.createChooser(shareIntent, "Share via"))
                    }
                )
                if (!title.isUpcomingRelease) {
                    DropdownMenuItem(
                        text = {
                            Text(
                                text = "Share HD Verdict Card",
                                color = CinemaTheme.GoldText,
                                fontWeight = FontWeight.Bold
                            )
                        },
                        leadingIcon = { Icon(Icons.Filled.Style, contentDescription = null, tint = CinemaTheme.GoldText) },
                        onClick = {
                            showShareMenu = false
                            openHeroShareCard()
                        }
                    )
                }
            }
        }
    }

    // Modal Sheets
    if (showEditorialReader && !title.foundersCutReview.isNullOrBlank()) {
        FoundersCutReaderSheet(
            title = title,
            reviewText = title.foundersCutReview!!,
            onDismiss = { showEditorialReader = false }
        )
    }

    selectedSeasonNumber?.let { sNum ->
        SeasonReviewReaderSheet(
            showTitle = title.title,
            seasons = title.seasonsList,
            initialSeasonNumber = sNum,
            isCriticUser = isCriticUser,
            onRateSeason = { targetSeason -> openRateSheet(targetSeason) },
            onDismiss = { selectedSeasonNumber = null }
        )
    }

    selectedCastActor?.let { actor ->
        CastActorProfileSheet(
            actor = actor,
            title = title,
            appState = appState,
            onDismiss = { selectedCastActor = null },
            onSelectTitle = onSelectTitle
        )
    }

    expandedRoomReview?.let { rev ->
        RoomReviewReaderSheet(
            review = rev,
            title = title,
            isOwn = rev.userId == appState.user?.userId,
            onDismiss = { expandedRoomReview = null },
            onViewProfile = onOpenMember,
            onShareCard = { openPersonalReviewCard(it) }
        )
    }

    shareCardState?.let { state ->
        ShareVerdictCardSheet(
            state = state,
            onDismiss = { shareCardState = null }
        )
    }

    // Rate Modal Sheet (Critic-aware)
    if (showRateSheet) {
        ModalBottomSheet(
            onDismissRequest = { showRateSheet = false },
            containerColor = CinemaTheme.Background,
            contentColor = CinemaTheme.TextPrimary,
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 32.dp)
                    .navigationBarsPadding(),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "Rate ${title.title}",
                        color = CinemaTheme.TextPrimary,
                        fontSize = 19.sp,
                        fontWeight = FontWeight.Black,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = { showRateSheet = false }) {
                        Icon(Icons.Filled.Close, contentDescription = "Close", tint = CinemaTheme.TextSecondary)
                    }
                }

                if (isCriticUser) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(CinemaTheme.PurpleAccent.copy(alpha = 0.12f))
                            .border(0.9.dp, CinemaTheme.PurpleAccent.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                            .padding(horizontal = 12.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        CriticBadge(pill = true)
                        Text(
                            text = if (title.isUpcomingRelease) "Early Press Review — counts toward Approved Critics" else "Counts toward Approved Critics",
                            color = CinemaTheme.TextSecondary,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }

                // Per-Season Picker for Multi-Season TV Series (v1.6)
                if (isMultiSeasonTV) {
                    val orderedSeasons = remember(title.seasonsList) { title.seasonsList.sortedByDescending { it.seasonNumber } }
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("WHICH SEASON ARE YOU REVIEWING?", color = CinemaTheme.TextMuted, fontSize = 10.sp, fontWeight = FontWeight.Black)
                        Row(
                            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            orderedSeasons.forEach { s ->
                                val locked = s.isUpcomingSeason && !isCriticUser
                                val selected = selectedReviewSeason == s.seasonNumber
                                val hasRated = myReviewForSeason(s.seasonNumber) != null
                                Row(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(
                                            when {
                                                selected && isCriticUser -> CinemaTheme.PurpleAccent
                                                selected -> CinemaTheme.Gold
                                                else -> CinemaTheme.Surface
                                            }
                                        )
                                        .border(0.9.dp, if (selected) Color.Transparent else CinemaTheme.SubtleBorder, CircleShape)
                                        .clickable(enabled = !locked) {
                                            selectedReviewSeason = s.seasonNumber
                                            val ex = myReviewForSeason(s.seasonNumber)
                                            draftScore = ex?.score ?: 3.5
                                            draftComment = ex?.comment.orEmpty()
                                            reviewError = null; reviewMessage = null
                                        }
                                        .padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    if (hasRated) {
                                        Box(Modifier.size(6.dp).clip(CircleShape).background(if (selected) Color.Black else CinemaTheme.EmeraldText))
                                    }
                                    Text(
                                        text = if (s.isUpcomingSeason && isCriticUser) "S${s.seasonNumber} (Early)" else "Season ${s.seasonNumber}",
                                        color = when {
                                            locked -> CinemaTheme.TextMuted.copy(alpha = 0.5f)
                                            selected && isCriticUser -> Color.White
                                            selected -> Color.Black
                                            else -> CinemaTheme.TextPrimary
                                        },
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                    if (locked) {
                                        Icon(Icons.Filled.Lock, contentDescription = null, tint = CinemaTheme.TextMuted.copy(alpha = 0.5f), modifier = Modifier.size(11.dp))
                                    }
                                }
                            }
                            val overallSel = selectedReviewSeason == 0
                            val hasOverall = myReviewForSeason(0) != null
                            Row(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(
                                        when {
                                            overallSel && isCriticUser -> CinemaTheme.PurpleAccent
                                            overallSel -> CinemaTheme.Gold
                                            else -> CinemaTheme.Surface
                                        }
                                    )
                                    .border(0.9.dp, if (overallSel) Color.Transparent else CinemaTheme.SubtleBorder, CircleShape)
                                    .clickable {
                                        selectedReviewSeason = 0
                                        val ex = myReviewForSeason(0)
                                        draftScore = ex?.score ?: 3.5
                                        draftComment = ex?.comment.orEmpty()
                                        reviewError = null; reviewMessage = null
                                    }
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                if (hasOverall) {
                                    Box(Modifier.size(6.dp).clip(CircleShape).background(if (overallSel) Color.Black else CinemaTheme.EmeraldText))
                                }
                                Text(
                                    text = "Overall Series",
                                    color = when {
                                        overallSel && isCriticUser -> Color.White
                                        overallSel -> Color.Black
                                        else -> CinemaTheme.TextPrimary
                                    },
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }

                SteppedScorePicker(
                    selectedScore = draftScore,
                    onScoreChange = { draftScore = it },
                    mediaType = title.type,
                    isCritic = isCriticUser
                )

                OutlinedTextField(
                    value = draftComment,
                    onValueChange = { if (it.length <= 1500) draftComment = it },
                    label = { Text("Your Review (optional — line breaks preserved)") },
                    placeholder = { Text("Worth IMAX, big TV, or skip?") },
                    minLines = 3,
                    maxLines = 6,
                    shape = RoundedCornerShape(12.dp),
                    colors = cinemaInputColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                reviewError?.let { Text(it, color = CinemaTheme.DangerRed, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                reviewMessage?.let { msg ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(CinemaTheme.EmeraldText.copy(alpha = 0.12f))
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(msg, color = CinemaTheme.EmeraldText, fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
                        (activeDraftReview ?: myReview)?.let { saved ->
                            Button(
                                onClick = {
                                    showRateSheet = false
                                    openPersonalReviewCard(saved)
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.Gold, contentColor = Color.Black),
                                shape = CircleShape,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
                            ) { Text("Share My Verdict Card", fontSize = 12.sp, fontWeight = FontWeight.Black) }
                        }
                    }
                }

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Button(
                        onClick = { showConfirmReviewDialog = true },
                        enabled = !isSavingReview,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isCriticUser) CinemaTheme.PurpleAccent else CinemaTheme.Gold,
                            contentColor = if (isCriticUser) Color.White else Color.Black
                        ),
                        shape = RoundedCornerShape(13.dp),
                        modifier = Modifier.weight(1f).height(48.dp)
                    ) {
                        if (isSavingReview) {
                            CircularProgressIndicator(
                                color = if (isCriticUser) Color.White else Color.Black,
                                strokeWidth = 2.dp,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(Modifier.width(8.dp))
                        }
                        Text(
                            text = when {
                                isCriticUser && activeDraftReview != null -> "Update Critic Review"
                                isCriticUser -> "Post Approved Critic Review"
                                activeDraftReview != null -> "Update My Review"
                                else -> "Post to The Room"
                            },
                            fontWeight = FontWeight.Black
                        )
                    }

                    if (activeDraftReview != null) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clip(RoundedCornerShape(13.dp))
                                .background(CinemaTheme.DangerFill)
                                .clickable(enabled = !isSavingReview) { scope.launch { deleteMyReview() } },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Filled.Delete, contentDescription = "Delete", tint = CinemaTheme.DangerRed)
                        }
                    }
                }
            }
        }
    }

    // View All Room Reviews Sheet
    if (showAllRoomSheet) {
        ModalBottomSheet(
            onDismissRequest = { showAllRoomSheet = false },
            containerColor = CinemaTheme.Background,
            contentColor = CinemaTheme.TextPrimary,
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 600.dp)
                    .navigationBarsPadding()
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("The Room (${displayedAudienceReviews.size})", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.Black)
                    TextButton(onClick = { showAllRoomSheet = false }) {
                        Text("Done", color = CinemaTheme.TextPrimary, fontWeight = FontWeight.Bold)
                    }
                }
                HorizontalDivider(color = CinemaTheme.SubtleBorder)
                LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(displayedAudienceReviews, key = { it.id }) { rev ->
                        ReviewCardItem(
                            rev = rev,
                            title = title,
                            appState = appState,
                            reportedReviewIds = reportedReviewIds,
                            fixedWidth = null,
                            onExpand = { showAllRoomSheet = false; expandedRoomReview = rev },
                            onViewProfile = { showAllRoomSheet = false; onOpenMember(rev.userId) },
                            onShareOwnCard = { showAllRoomSheet = false; openPersonalReviewCard(rev) },
                            onReport = { reportedReviewIds = reportedReviewIds + rev.id; showReportDialog = true },
                            onBlock = { scope.launch { appState.blockUser(rev.userId) } }
                        )
                    }
                }
            }
        }
    }
}

// MARK: - 3-Panel Flagship Hero Scoreboard Panels (Exact iOS 1.5.0 Match)
@Composable
private fun HeroScorePanelFounders(title: PublicTitleDTO, modifier: Modifier = Modifier) {
    val tier = title.foundersCutVerdict.tier
    HeroScorePanelBody(
        scoreText = CineScoring.format(title.foundersCutScore),
        showOutOfFive = true,
        badgeFill = tier.scoreBadgeFill,
        badgeText = tier.scoreBadgeText,
        icon = Icons.Filled.WorkspacePremium,
        label = if (title.isMultiSeasonSeries) "FOUNDER'S CUT · OVERALL" else "THE FOUNDER'S CUT",
        labelColor = CinemaTheme.HeroGold,
        subtitle = title.foundersCutVerdict.shortTag,
        subtitleColor = tier.badgeForegroundDark,
        progressFraction = (title.foundersCutScore / 5.0).toFloat(),
        progressColor = tier.barFill,
        message = title.foundersCutVerdict.message,
        messageColor = tier.badgeForegroundDark,
        messageBg = tier.badgeBackgroundDark,
        messageBorder = tier.badgeBorder,
        modifier = modifier
    )
}

@Composable
private fun HeroScorePanelCritics(title: PublicTitleDTO, modifier: Modifier = Modifier) {
    val purple = CinemaTheme.HeroPurple
    val tier = title.criticVerdict?.tier
    HeroScorePanelBody(
        scoreText = title.criticScore?.let(CineScoring::format) ?: "—",
        showOutOfFive = title.criticScore != null,
        badgeFill = tier?.scoreBadgeFill ?: purple.copy(alpha = 0.16f),
        badgeText = tier?.scoreBadgeText ?: purple,
        icon = Icons.Filled.Star,
        label = "CRITICS",
        labelColor = purple,
        subtitle = if (title.criticCount > 0) "${title.criticCount} ${if (title.criticCount == 1) "review" else "reviews"}" else "No critic reviews",
        subtitleColor = Color.White.copy(alpha = 0.88f),
        progressFraction = ((title.criticScore ?: 0.0) / 5.0).toFloat(),
        progressColor = tier?.barFill ?: purple.copy(alpha = 0.3f),
        message = title.criticVerdict?.message ?: "Approved critics only — apply in Account Settings",
        messageColor = tier?.badgeForegroundDark ?: Color.White.copy(alpha = 0.68f),
        messageBg = tier?.badgeBackgroundDark ?: purple.copy(alpha = 0.12f),
        messageBorder = tier?.badgeBorder ?: purple.copy(alpha = 0.28f),
        modifier = modifier
    )
}

@Composable
private fun HeroScorePanelRoom(title: PublicTitleDTO, modifier: Modifier = Modifier) {
    val indigo = Color(0xFFA5B4FC)
    val tier = title.roomVerdict?.tier
    HeroScorePanelBody(
        scoreText = title.roomScore?.let(CineScoring::format) ?: "—",
        showOutOfFive = title.roomScore != null,
        badgeFill = tier?.scoreBadgeFill ?: Color.White.copy(alpha = 0.08f),
        badgeText = tier?.scoreBadgeText ?: Color.White.copy(alpha = 0.72f),
        icon = Icons.Filled.Groups,
        label = "THE ROOM",
        labelColor = indigo,
        subtitle = if (title.roomReviewCount > 0) "${title.roomReviewCount} ${if (title.roomReviewCount == 1) "review" else "reviews"}" else "No reviews yet",
        subtitleColor = Color.White.copy(alpha = 0.88f),
        progressFraction = ((title.roomScore ?: 0.0) / 5.0).toFloat(),
        progressColor = tier?.barFill ?: indigo.copy(alpha = 0.3f),
        message = title.roomVerdict?.message ?: "No audience ratings yet — be the first in The Room",
        messageColor = tier?.badgeForegroundDark ?: Color.White.copy(alpha = 0.64f),
        messageBg = tier?.badgeBackgroundDark ?: Color.White.copy(alpha = 0.06f),
        messageBorder = tier?.badgeBorder ?: Color.White.copy(alpha = 0.12f),
        modifier = modifier
    )
}

@Composable
private fun HeroScorePanelBody(
    scoreText: String,
    showOutOfFive: Boolean,
    badgeFill: Color,
    badgeText: Color,
    icon: ImageVector,
    label: String,
    labelColor: Color,
    subtitle: String,
    subtitleColor: Color,
    progressFraction: Float,
    progressColor: Color,
    message: String,
    messageColor: Color,
    messageBg: Color,
    messageBorder: Color,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier.padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier
                    .defaultMinSize(minWidth = 60.dp, minHeight = 44.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(badgeFill)
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.Center
            ) {
                Text(scoreText, color = badgeText, fontSize = 19.sp, fontWeight = FontWeight.Black)
                if (showOutOfFive) {
                    Text("/5", color = badgeText.copy(alpha = 0.78f), fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(bottom = 2.dp, start = 1.dp))
                }
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Icon(icon, contentDescription = null, tint = labelColor, modifier = Modifier.size(12.dp))
                    Text(label, color = labelColor, fontSize = 10.sp, fontWeight = FontWeight.Black, maxLines = 1)
                }
                Text(subtitle, color = subtitleColor, fontSize = 13.5.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(CircleShape)
                .background(Color.White.copy(alpha = 0.10f))
        ) {
            if (progressFraction > 0f) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(progressFraction.coerceIn(0f, 1f))
                        .fillMaxHeight()
                        .clip(CircleShape)
                        .background(progressColor)
                )
            }
        }

        Text(
            text = message,
            color = messageColor,
            fontSize = 11.5.sp,
            lineHeight = 16.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(messageBg)
                .border(0.9.dp, messageBorder, RoundedCornerShape(10.dp))
                .padding(horizontal = 10.dp, vertical = 8.dp)
        )
    }
}

@Composable
private fun ReviewCardItem(
    rev: RoomReviewDTO,
    title: PublicTitleDTO,
    appState: AppState,
    reportedReviewIds: Set<String>,
    fixedWidth: androidx.compose.ui.unit.Dp?,
    onExpand: () -> Unit,
    onViewProfile: () -> Unit,
    onShareOwnCard: () -> Unit,
    onReport: () -> Unit,
    onBlock: () -> Unit,
) {
    val v = CineScoring.verdict(rev.score, title.type)
    val isOwn = rev.userId == appState.user?.userId
    val isFollowing = appState.followingIds.contains(rev.userId)
    val isCarousel = fixedWidth != null
    val trimmed = rev.comment?.trim().orEmpty()
    val isLong = trimmed.length > 160 || trimmed.count { it == '\n' } >= 4
    var menuExpanded by remember { mutableStateOf(false) }

    val cardModifier = if (fixedWidth != null) Modifier.width(fixedWidth) else Modifier.fillMaxWidth()

    Column(
        modifier = cardModifier
            .clip(RoundedCornerShape(18.dp))
            .background(CinemaTheme.Surface)
            .border(
                0.9.dp,
                when {
                    rev.isApprovedCritic -> CinemaTheme.PurpleAccent.copy(alpha = 0.42f)
                    isFollowing -> CinemaTheme.GoldText.copy(alpha = 0.35f)
                    else -> CinemaTheme.SubtleBorder
                },
                RoundedCornerShape(18.dp)
            )
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(3.dp)
                .clip(CircleShape)
                .background(v.tier.barFill)
        )

        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Row(
                modifier = Modifier.weight(1f).clickable { onViewProfile() },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(9.dp)
            ) {
                UserAvatar(
                    name = rev.userName,
                    avatarUrl = rev.resolvedAvatarUrl,
                    size = 34.dp,
                    isCritic = rev.isApprovedCritic
                )

                Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(rev.userName, color = CinemaTheme.TextPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (rev.isApprovedCritic) CriticBadge(iconSize = 12.dp)
                        else if (rev.isVerifiedMember) VerifiedBadge(iconSize = 12.dp)
                    }
                    if (rev.isApprovedCritic && !rev.userCriticPublication.isNullOrBlank()) {
                        Text("${rev.userCriticPublication} • ${rev.relativeTime}".trimEnd(' ', '•'), color = CinemaTheme.PurpleAccent, fontSize = 10.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    } else if (rev.relativeTime.isNotEmpty()) {
                        Text(rev.relativeTime, color = CinemaTheme.TextMuted, fontSize = 10.5.sp)
                    }
                }
            }

            Text(
                text = "${CineScoring.format(rev.score)} / 5",
                color = v.tier.badgeForeground,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Black,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(v.tier.badgeBackground)
                    .border(0.9.dp, v.tier.badgeBorder, RoundedCornerShape(8.dp))
                    .padding(horizontal = 8.dp, vertical = 4.dp)
            )

            if (!isOwn) {
                Box {
                    IconButton(onClick = { menuExpanded = true }, modifier = Modifier.size(28.dp)) {
                        Icon(Icons.Filled.MoreVert, contentDescription = "Options", tint = CinemaTheme.TextMuted, modifier = Modifier.size(16.dp))
                    }
                    DropdownMenu(expanded = menuExpanded, onDismissRequest = { menuExpanded = false }, containerColor = CinemaTheme.Elevated) {
                        DropdownMenuItem(text = { Text("View Profile", color = CinemaTheme.TextPrimary) }, onClick = { menuExpanded = false; onViewProfile() })
                        DropdownMenuItem(text = { Text(if (reportedReviewIds.contains(rev.id)) "Reported" else "Report Review", color = CinemaTheme.DangerRed) }, onClick = { menuExpanded = false; onReport() })
                        if (appState.user != null) {
                            DropdownMenuItem(text = { Text("Block ${rev.userName}", color = CinemaTheme.DangerRed) }, onClick = { menuExpanded = false; onBlock() })
                        }
                    }
                }
            }
        }

        if (!rev.isApprovedCritic || title.isMultiSeasonSeries) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (!rev.isApprovedCritic) {
                    Row(
                        modifier = Modifier
                            .weight(1f, fill = false)
                            .clip(CircleShape)
                            .background(CinemaTheme.SubtleFill)
                            .padding(horizontal = 9.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Box(Modifier.size(7.dp).clip(CircleShape).background(v.tier.barFill))
                        Text(v.message, color = v.tier.accentColor, fontSize = 10.5.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                if (title.isMultiSeasonSeries) {
                    val badgeColor = if (rev.isApprovedCritic) CinemaTheme.PurpleAccent else CinemaTheme.GoldText
                    Text(
                        text = if (rev.seasonNum > 0) "S${rev.seasonNum}" else "Overall",
                        color = badgeColor,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Black,
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(badgeColor.copy(alpha = 0.15f))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }
        }

        if (trimmed.isNotEmpty()) {
            Column(
                modifier = Modifier.clickable(enabled = isCarousel && isLong) { onExpand() },
                verticalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Text(trimmed, color = CinemaTheme.TextSecondary, fontSize = 13.5.sp, lineHeight = 19.sp, maxLines = if (isCarousel) 4 else Int.MAX_VALUE, overflow = TextOverflow.Ellipsis)
                if (isCarousel && isLong) {
                    Text("Read Full Review →", color = CinemaTheme.GoldText, fontSize = 11.5.sp, fontWeight = FontWeight.Black)
                }
            }
        }

        if (rev.isApprovedCritic) {
            rev.safeExternalReviewUrl?.let { extUrl ->
                val outletLabel = rev.userCriticPublication?.trim()?.takeIf { it.isNotEmpty() }
                    ?: rev.externalHostLabel
                    ?: rev.userName
                val ctx = LocalContext.current
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(CinemaTheme.PurpleAccent.copy(alpha = 0.14f))
                        .border(0.9.dp, CinemaTheme.PurpleAccent.copy(alpha = 0.42f), RoundedCornerShape(10.dp))
                        .clickable {
                            runCatching {
                                ctx.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(extUrl)))
                            }
                        }
                        .padding(horizontal = 11.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = "Read Full Review at $outletLabel",
                        color = CinemaTheme.PurpleAccent,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.OpenInNew,
                        contentDescription = null,
                        tint = CinemaTheme.PurpleAccent,
                        modifier = Modifier.size(13.dp)
                    )
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(top = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = if (rev.isApprovedCritic) "Approved Critic" else "The Room",
                    color = if (rev.isApprovedCritic) CinemaTheme.PurpleAccent else CinemaTheme.TextMuted,
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.SemiBold
                )
                if (isOwn) {
                    Text("Share My Card", color = CinemaTheme.GoldText, fontSize = 10.5.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onShareOwnCard() })
                }
            }
            Text("View profile ↗", color = CinemaTheme.TextSecondary, fontSize = 10.5.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onViewProfile() })
        }
    }
}

@Composable
private fun SeasonFilterChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Text(
        text = label,
        color = if (selected) Color.Black else CinemaTheme.TextSecondary,
        fontSize = 12.sp,
        fontWeight = FontWeight.Bold,
        modifier = Modifier
            .clip(CircleShape)
            .background(if (selected) CinemaTheme.Gold else CinemaTheme.Surface)
            .border(0.9.dp, if (selected) Color.Transparent else CinemaTheme.SubtleBorder, CircleShape)
            .clickable { onClick() }
            .padding(horizontal = 12.dp, vertical = 7.dp)
    )
}

@Composable
private fun FactCell(label: String, value: String, icon: ImageVector, modifier: Modifier = Modifier) {
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Icon(icon, contentDescription = null, tint = CinemaTheme.TextMuted, modifier = Modifier.size(12.dp))
            Text(label, color = CinemaTheme.TextMuted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
        }
        Text(value, color = CinemaTheme.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.Bold)
    }
}

private fun formatUsd(amount: Double?): String {
    if (amount == null || amount <= 0) return "—"
    return NumberFormat.getCurrencyInstance(Locale.US).apply {
        maximumFractionDigits = 0
    }.format(amount)
}
