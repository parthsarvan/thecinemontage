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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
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

    // Rate Composer State
    var draftScore by remember(initialTitle.slug) { mutableDoubleStateOf(3.5) }
    var draftComment by remember(initialTitle.slug) { mutableStateOf("") }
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

    // Filter out blocked users & float followed reviewers first
    val visibleReviews = remember(reviews, appState.blockedIds, appState.followingIds) {
        reviews
            .filterNot { appState.blockedIds.contains(it.userId) }
            .sortedByDescending { if (appState.followingIds.contains(it.userId)) 1 else 0 }
    }
    val criticReviews = remember(visibleReviews) { visibleReviews.filter { it.isApprovedCritic } }
    val audienceReviews = remember(visibleReviews) { visibleReviews.filterNot { it.isApprovedCritic } }

    suspend fun loadFullDetails() {
        isLoadingDetails = true
        runCatching { ApiClient.fetchTitleDetail(initialTitle.slug) }.onSuccess { detail ->
            title = detail.title
            appState.broadcastUpdatedTitle(detail.title)
            liveNotifyCount = detail.title.waitingCount
            reviews = detail.reviews
            similarTitles = detail.similarTitles
            myReview = detail.myReview
            detail.myReview?.let {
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
                isCriticCard = rev.isApprovedCritic
            )
        }
        shareCardState = ShareCardSheetState(primary = founderCard, alternate = mine)
    }

    fun openPersonalReviewCard(rev: RoomReviewDTO) {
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
                    "★ Approved Critic • ${rev.userCriticPublication ?: rev.userName}"
                } else {
                    "My Verdict"
                },
                reviewerName = rev.userName,
                quote = rev.comment,
                isCriticCard = rev.isApprovedCritic
            )
        )
    }

    suspend fun submitReview() {
        isSavingReview = true
        reviewError = null
        reviewMessage = null
        try {
            val res = ApiClient.submitReview(title.slug, draftScore, draftComment)
            title = res.title
            appState.broadcastUpdatedTitle(res.title)
            myReview = res.review
            reviews = listOf(res.review) + reviews.filterNot { it.userId == res.review.userId }
            reviewMessage = if (isCriticUser) {
                "Your score is now live in Approved Critics!"
            } else {
                "Your score is now live in The Room!"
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
        try {
            val res = ApiClient.deleteMyReview(title.slug)
            title = res.title
            appState.broadcastUpdatedTitle(res.title)
            appState.user?.userId?.let { uid ->
                reviews = reviews.filterNot { it.userId == uid }
            }
            myReview = null
            draftScore = 3.5
            draftComment = ""
            reviewMessage = "Review removed."
        } catch (e: Exception) {
            reviewError = e.message ?: "Could not delete review."
        } finally {
            isSavingReview = false
        }
    }

    // Confirm Review Dialog
    if (showConfirmReviewDialog) {
        val chosen = CineScoring.verdict(draftScore, title.type)
        AlertDialog(
            onDismissRequest = { if (!isSavingReview) showConfirmReviewDialog = false },
            containerColor = CinemaTheme.Surface,
            titleContentColor = CinemaTheme.TextPrimary,
            textContentColor = CinemaTheme.TextSecondary,
            title = {
                Text(
                    text = if (isCriticUser) {
                        if (myReview != null) "Update Your Critic Score?" else "Post Your Critic Score?"
                    } else {
                        if (myReview != null) "Update Your Room Score?" else "Post Your Room Score?"
                    },
                    fontWeight = FontWeight.Black
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(text = "Rate \"${title.title}\"?", fontSize = 14.sp)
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
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = 44.dp),
            verticalArrangement = Arrangement.spacedBy(24.dp)
        ) {
            // 1. Full-Bleed Hero Header + Tagline + Cert + Director/Creator + 3-Pillar Scoreboard + Actions + Where to Watch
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
                                // Type + Certification + Release + Runtime
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    modifier = Modifier.horizontalScroll(rememberScrollState())
                                ) {
                                    Text(
                                        text = title.type.displayName.uppercase(),
                                        color = CinemaTheme.HeroGold,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Black,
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
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(5.dp))
                                                .background(Color.White.copy(alpha = 0.12f))
                                                .border(0.9.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(5.dp))
                                                .padding(horizontal = 6.dp, vertical = 2.5.dp)
                                        )
                                    }
                                    Text(
                                        text = title.formattedReleaseBadge,
                                        color = Color.White.copy(alpha = 0.86f),
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                    title.runtime?.takeIf { it.isNotBlank() }?.let { rt ->
                                        Text(
                                            text = "• $rt",
                                            color = Color.White.copy(alpha = 0.78f),
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                    }
                                }

                                Text(
                                    text = title.title,
                                    color = Color.White,
                                    fontSize = if (isWide) 32.sp else 23.sp,
                                    lineHeight = if (isWide) 36.sp else 27.sp,
                                    fontWeight = FontWeight.Black
                                )

                                // Official Tagline
                                title.tagline?.trim()?.takeIf { it.isNotEmpty() }?.let { tagline ->
                                    Text(
                                        text = "\"$tagline\"",
                                        color = CinemaTheme.HeroGold.copy(alpha = 0.92f),
                                        fontSize = 12.5.sp,
                                        fontStyle = FontStyle.Italic,
                                        fontWeight = FontWeight.Medium,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }

                                // Option 2 Clean Hero Credit: Director / Creator ONLY (no duplicate network!)
                                title.directorOrCreator?.trim()?.takeIf { it.isNotEmpty() }?.let { credit ->
                                    val prefix = if (title.type == MediaType.TV_SERIES) "Created by" else "Directed by"
                                    Text(
                                        text = "$prefix $credit",
                                        color = Color.White.copy(alpha = 0.82f),
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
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

                        if (title.intro.isNotBlank()) {
                            Text(
                                text = title.intro,
                                color = Color.White.copy(alpha = 0.86f),
                                fontSize = 14.sp,
                                lineHeight = 20.sp
                            )
                        }

                        // 3-Pillar Hero Scoreboard (Released titles only — Option A, no duplicate bottom cards!)
                        if (!title.isUpcomingRelease) {
                            val fcTier = title.foundersCutVerdict.tier
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(Color(0xE611141E))
                                    .border(1.dp, Color.White.copy(alpha = 0.14f), RoundedCornerShape(18.dp))
                                    .padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    // Pillar 1: Founder's Cut
                                    HeroPillarTile(
                                        label = "FOUNDER'S CUT",
                                        scoreText = CineScoring.format(title.foundersCutScore),
                                        subText = title.foundersCutVerdict.shortTag,
                                        badgeFill = fcTier.scoreBadgeFill,
                                        badgeText = fcTier.scoreBadgeText,
                                        accentColor = CinemaTheme.HeroGold,
                                        modifier = Modifier.weight(1f)
                                    )

                                    // Pillar 2: Approved Critics
                                    val crTier = title.criticVerdict?.tier
                                    HeroPillarTile(
                                        label = "★ CRITICS",
                                        scoreText = title.criticScore?.let(CineScoring::format) ?: "—",
                                        subText = if (title.criticCount > 0) "${title.criticCount} ${if (title.criticCount == 1) "critic" else "critics"}" else "Awaiting",
                                        badgeFill = crTier?.scoreBadgeFill ?: CinemaTheme.HeroPurple.copy(alpha = 0.22f),
                                        badgeText = crTier?.scoreBadgeText ?: Color.White,
                                        accentColor = CinemaTheme.HeroPurple,
                                        modifier = Modifier.weight(1f)
                                    )

                                    // Pillar 3: The Room
                                    val rmTier = title.roomVerdict?.tier
                                    HeroPillarTile(
                                        label = "THE ROOM",
                                        scoreText = title.roomScore?.let(CineScoring::format) ?: "—",
                                        subText = if (title.roomReviewCount > 0) "${title.roomReviewCount} ${if (title.roomReviewCount == 1) "rating" else "ratings"}" else "Rate now",
                                        badgeFill = rmTier?.scoreBadgeFill ?: CinemaTheme.HeroIndigo.copy(alpha = 0.22f),
                                        badgeText = rmTier?.scoreBadgeText ?: Color.White,
                                        accentColor = CinemaTheme.HeroIndigo,
                                        modifier = Modifier.weight(1f)
                                    )
                                }

                                // Founder's Cut Verdict Tagline + Direct "Read Review ->" Link
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(11.dp))
                                        .background(fcTier.badgeBackgroundDark)
                                        .border(0.9.dp, fcTier.badgeBorder, RoundedCornerShape(11.dp))
                                        .clickable(enabled = !title.foundersCutReview.isNullOrBlank()) {
                                            showEditorialReader = true
                                        }
                                        .padding(horizontal = 11.dp, vertical = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = title.foundersCutVerdict.message,
                                        color = fcTier.badgeForegroundDark,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.weight(1f)
                                    )
                                    if (!title.foundersCutReview.isNullOrBlank()) {
                                        Spacer(Modifier.width(8.dp))
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                                        ) {
                                            Text(
                                                text = "Read Review",
                                                color = CinemaTheme.HeroGold,
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Black
                                            )
                                            Icon(
                                                imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                                                contentDescription = null,
                                                tint = CinemaTheme.HeroGold,
                                                modifier = Modifier.size(12.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // Action Row: Notify Me (if upcoming) + Watchlist + Watch Diary + Verdict Card + No-Spoiler Share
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
                                    text = if (inWatchlist) "In Watchlist" else "Watchlist",
                                    color = Color.White,
                                    fontSize = 12.5.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }

                            // Watch Diary 1-Tap Venue Logger
                            if (!title.isUpcomingRelease) {
                                Box {
                                    Row(
                                        modifier = Modifier
                                            .cinemaGlassPill(
                                                borderTint = if (diaryEntry != null) Color(0xFF34D399) else null,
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
                                            imageVector = if (diaryEntry != null) Icons.Filled.CheckCircle else Icons.Filled.AutoStories,
                                            contentDescription = null,
                                            tint = if (diaryEntry != null) Color(0xFF34D399) else CinemaTheme.HeroGold,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Text(
                                            text = if (diaryEntry != null) "Logged: ${diaryEntry.venue.shortLabel}" else "Log Watch",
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
                                                        text = venue.label,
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

                                // Share HD Verdict Card Button
                                Row(
                                    modifier = Modifier
                                        .cinemaGlassPill(borderTint = CinemaTheme.HeroGold, forceDark = true)
                                        .clickable { openHeroShareCard() }
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Style,
                                        contentDescription = null,
                                        tint = CinemaTheme.HeroGold,
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Text(
                                        text = "Verdict Card",
                                        color = Color.White,
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }

                            // Native Android No-Spoiler Share Link
                            Row(
                                modifier = Modifier
                                    .cinemaGlassPill(forceDark = true)
                                    .clickable {
                                        val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_SUBJECT, "${title.title} — theCineMontage")
                                            putExtra(Intent.EXTRA_TEXT, title.noSpoilerShareMessage)
                                        }
                                        context.startActivity(Intent.createChooser(shareIntent, "Share via"))
                                    }
                                    .padding(horizontal = 14.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Filled.Share, contentDescription = null, tint = Color.White, modifier = Modifier.size(15.dp))
                                Text("Share", color = Color.White, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }

                        // Where to Watch + Digital / OTT Release Date Pill
                        if (title.watchProvidersList.isNotEmpty() || title.formattedDigitalDate != null) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(Color.White.copy(alpha = 0.05f))
                                    .border(0.8.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(16.dp))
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
                                            color = Color.White.copy(alpha = 0.82f),
                                            fontSize = 10.5.sp,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                    }
                                    title.formattedDigitalDate?.let { digital ->
                                        Text(
                                            text = "Digital / OTT: $digital",
                                            color = Color(0xFF38BDF8),
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(Color(0xFF38BDF8).copy(alpha = 0.14f))
                                                .padding(horizontal = 8.dp, vertical = 3.dp)
                                        )
                                    }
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
                                                        else Color.White.copy(alpha = 0.16f),
                                                        pillShape
                                                    )
                                                    .padding(horizontal = 11.dp, vertical = 7.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                when {
                                                    provider.isTheater -> Icon(
                                                        imageVector = Icons.Filled.ConfirmationNumber,
                                                        contentDescription = null,
                                                        tint = CinemaTheme.HeroGold,
                                                        modifier = Modifier.size(16.dp)
                                                    )
                                                    provider.logoUrl != null -> AsyncImage(
                                                        model = provider.logoUrl,
                                                        contentDescription = provider.name,
                                                        contentScale = ContentScale.Crop,
                                                        modifier = Modifier
                                                            .size(20.dp)
                                                            .clip(RoundedCornerShape(5.dp))
                                                    )
                                                    else -> Icon(
                                                        imageVector = Icons.Filled.Tv,
                                                        contentDescription = null,
                                                        tint = Color.White.copy(alpha = 0.75f),
                                                        modifier = Modifier.size(15.dp)
                                                    )
                                                }
                                                Text(
                                                    text = provider.name,
                                                    color = if (provider.isTheater) Color(0xFFFDE68A) else Color.White,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                if (provider.isRent) {
                                                    Text(
                                                        text = "Rent/Buy",
                                                        color = Color.White.copy(alpha = 0.55f),
                                                        fontSize = 9.5.sp,
                                                        fontWeight = FontWeight.SemiBold
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // 2. Coming Soon Countdown (when upcoming)
            if (title.isUpcomingRelease) {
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

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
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
                    }
                }
            }

            // 3. Founder's Cut Written Review Preview Card -> Opens Editorial Reader Sheet
            val reviewText = title.foundersCutReview
            if (!title.isUpcomingRelease && !reviewText.isNullOrBlank()) {
                item(key = "founders_note") {
                    FoundersCutPreviewCard(
                        title = title,
                        reviewText = reviewText,
                        onReadFull = { showEditorialReader = true },
                        modifier = Modifier.padding(horizontal = hPad)
                    )
                }
            }

            // 4. Official Trailer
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

            // 5. Interactive Top Billed Cast (Tap any actor -> CastActorProfileSheet!)
            if (title.castDetails.isNotEmpty()) {
                item(key = "cast") {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = hPad),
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
                            contentPadding = PaddingValues(horizontal = hPad),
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
                                        Text(
                                            text = actor.name,
                                            color = CinemaTheme.TextPrimary,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        if (!actor.character.isNullOrBlank()) {
                                            Text(
                                                text = actor.character,
                                                color = CinemaTheme.TextMuted,
                                                fontSize = 10.5.sp,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // 6. TV Series Seasons & Episode Guide (Minimal Cards -> SeasonReviewReaderSheet!)
            if (title.type == MediaType.TV_SERIES && title.seasonsList.isNotEmpty()) {
                item(key = "seasons") {
                    val sortedSeasons = remember(title.seasonsList) { title.seasonsList.sortedBy { it.seasonNumber } }
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = hPad),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = "Seasons & Episode Guide",
                                    color = CinemaTheme.TextPrimary,
                                    fontSize = 19.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                                Text(
                                    text = "${sortedSeasons.size} ${if (sortedSeasons.size == 1) "Season" else "Seasons"}",
                                    color = CinemaTheme.TextSecondary,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(CinemaTheme.SubtleFill)
                                        .padding(horizontal = 8.dp, vertical = 3.dp)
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

                                        // Top-right badge: Score OR Coming Soon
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
                                        } else if (season.score != null && sVerdict != null) {
                                            Text(
                                                text = "${CineScoring.format(season.score)} /5",
                                                color = sVerdict.tier.scoreBadgeText,
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Black,
                                                modifier = Modifier
                                                    .align(Alignment.TopEnd)
                                                    .padding(7.dp)
                                                    .clip(RoundedCornerShape(7.dp))
                                                    .background(sVerdict.tier.scoreBadgeFill)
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

                                    Column(
                                        modifier = Modifier.padding(10.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Text(
                                            text = season.displayName,
                                            color = CinemaTheme.TextPrimary,
                                            fontSize = 13.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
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

                                        val hasWritten = !season.isUpcomingSeason && !season.review.isNullOrBlank()
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(CircleShape)
                                                .background(if (hasWritten) CinemaTheme.Gold.copy(alpha = 0.16f) else CinemaTheme.SubtleFill)
                                                .border(
                                                    0.8.dp,
                                                    if (hasWritten) CinemaTheme.GoldText.copy(alpha = 0.45f) else CinemaTheme.SubtleBorder,
                                                    CircleShape
                                                )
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

            // 7. Enriched Movie / Series Facts Card
            item(key = "facts") {
                Column(
                    modifier = Modifier
                        .padding(horizontal = hPad)
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(CinemaTheme.Surface)
                        .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(18.dp))
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(Icons.Filled.Info, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(14.dp))
                        Text(
                            text = if (title.type == MediaType.TV_SERIES) "SERIES FACTS" else "MOVIE FACTS",
                            color = CinemaTheme.GoldText,
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }

                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        FactCell("STATUS", title.status ?: "Released", Icons.Filled.Verified, Modifier.weight(1f))
                        FactCell("ORIGINAL LANGUAGE", title.language, Icons.Filled.Public, Modifier.weight(1f))
                    }

                    val hasCertOrNet = !title.certification.isNullOrBlank() || !title.networkOrStudio.isNullOrBlank()
                    if (hasCertOrNet) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            FactCell("CONTENT RATING", title.certification?.ifBlank { "NR" } ?: "NR", Icons.Filled.Shield, Modifier.weight(1f))
                            FactCell(
                                if (title.type == MediaType.TV_SERIES) "ORIGINAL NETWORK" else "STUDIO",
                                title.networkOrStudio?.ifBlank { "—" } ?: "—",
                                Icons.Filled.Business,
                                Modifier.weight(1f)
                            )
                        }
                    }

                    title.directorOrCreator?.takeIf { it.isNotBlank() }?.let { creator ->
                        FactCell(
                            if (title.type == MediaType.TV_SERIES) "CREATED BY" else "DIRECTED BY",
                            creator,
                            Icons.Filled.MovieCreation,
                            Modifier.fillMaxWidth()
                        )
                    }

                    if (title.type == MediaType.MOVIE) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            FactCell("BUDGET", formatUsd(title.budget), Icons.Filled.AttachMoney, Modifier.weight(1f))
                            FactCell("REVENUE", formatUsd(title.revenue), Icons.AutoMirrored.Filled.TrendingUp, Modifier.weight(1f))
                        }
                    }
                }
            }

            // 8. Dedicated Approved Critics Section (when released & has critic reviews)
            if (!title.isUpcomingRelease && criticReviews.isNotEmpty()) {
                item(key = "approved_critics") {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = hPad),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(7.dp)
                            ) {
                                Icon(Icons.Filled.Star, contentDescription = null, tint = CinemaTheme.PurpleAccent, modifier = Modifier.size(20.dp))
                                Text("Approved Critics", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                                Text(
                                    text = "${criticReviews.size}",
                                    color = CinemaTheme.PurpleAccent,
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Black,
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(CinemaTheme.PurpleAccent.copy(alpha = 0.16f))
                                        .padding(horizontal = 8.dp, vertical = 2.dp)
                                )
                            }
                            if (isCriticUser) {
                                TextButton(onClick = { showRateSheet = true }) {
                                    Text(
                                        text = if (myReview != null) "Edit Critic Review" else "+ Post Critic Review",
                                        color = CinemaTheme.PurpleAccent,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Black
                                    )
                                }
                            }
                        }

                        LazyRow(
                            contentPadding = PaddingValues(horizontal = hPad),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            items(criticReviews, key = { it.id }) { rev ->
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

            // 9. The Room Community Reviews Section
            item(key = "the_room") {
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
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = hPad),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Filled.Groups, contentDescription = null, tint = CinemaTheme.Indigo, modifier = Modifier.size(20.dp))
                                Text("The Room Reviews", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                                Text(
                                    text = "${audienceReviews.size}",
                                    color = CinemaTheme.TextSecondary,
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(CinemaTheme.SubtleFill)
                                        .padding(horizontal = 8.dp, vertical = 2.dp)
                                )
                            }

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                if (audienceReviews.size > 3) {
                                    TextButton(onClick = { showAllRoomSheet = true }) {
                                        Text("View all", color = CinemaTheme.GoldText, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                                Button(
                                    onClick = {
                                        if (appState.user == null) {
                                            appState.presentAuth(AuthSheetMode.REGISTER)
                                        } else {
                                            showRateSheet = true
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = if (isCriticUser) CinemaTheme.PurpleAccent else CinemaTheme.Gold,
                                        contentColor = if (isCriticUser) Color.White else Color.Black
                                    ),
                                    shape = CircleShape,
                                    contentPadding = PaddingValues(horizontal = 13.dp, vertical = 6.dp)
                                ) {
                                    Text(
                                        text = when {
                                            isCriticUser && myReview != null -> "Edit Critic"
                                            isCriticUser -> "+ Rate (Critic)"
                                            myReview != null -> "Edit Rating"
                                            else -> "+ Rate"
                                        },
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Black
                                    )
                                }
                            }
                        }

                        if (isLoadingDetails && audienceReviews.isEmpty()) {
                            Box(Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = CinemaTheme.Gold)
                            }
                        } else if (audienceReviews.isEmpty()) {
                            Text(
                                text = "The Room is quiet so far — be the first member to rate ${title.title}.",
                                color = CinemaTheme.TextMuted,
                                fontSize = 13.sp,
                                textAlign = TextAlign.Center,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = hPad)
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(CinemaTheme.Surface)
                                    .border(0.9.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(16.dp))
                                    .padding(24.dp)
                            )
                        } else {
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = hPad),
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                items(audienceReviews.take(20), key = { it.id }) { rev ->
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

            // 10. More Like This Carousel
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
                            text = "Counts toward Approved Critics",
                            color = CinemaTheme.TextSecondary,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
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

                reviewError?.let {
                    Text(it, color = CinemaTheme.DangerRed, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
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
                        myReview?.let { saved ->
                            Button(
                                onClick = {
                                    showRateSheet = false
                                    openPersonalReviewCard(saved)
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.Gold, contentColor = Color.Black),
                                shape = CircleShape,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
                            ) {
                                Text("Share My Verdict Card", fontSize = 12.sp, fontWeight = FontWeight.Black)
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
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
                                isCriticUser && myReview != null -> "Update Critic Review"
                                isCriticUser -> "Post Approved Critic Review"
                                myReview != null -> "Update My Review"
                                else -> "Post to The Room"
                            },
                            fontWeight = FontWeight.Black
                        )
                    }

                    if (myReview != null) {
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
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "The Room (${audienceReviews.size})",
                        color = CinemaTheme.TextPrimary,
                        fontSize = 19.sp,
                        fontWeight = FontWeight.Black
                    )
                    TextButton(onClick = { showAllRoomSheet = false }) {
                        Text("Done", color = CinemaTheme.TextPrimary, fontWeight = FontWeight.Bold)
                    }
                }
                HorizontalDivider(color = CinemaTheme.SubtleBorder)
                LazyColumn(
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    items(audienceReviews, key = { it.id }) { rev ->
                        ReviewCardItem(
                            rev = rev,
                            title = title,
                            appState = appState,
                            reportedReviewIds = reportedReviewIds,
                            fixedWidth = null,
                            onExpand = {
                                showAllRoomSheet = false
                                expandedRoomReview = rev
                            },
                            onViewProfile = {
                                showAllRoomSheet = false
                                onOpenMember(rev.userId)
                            },
                            onShareOwnCard = {
                                showAllRoomSheet = false
                                openPersonalReviewCard(rev)
                            },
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

@Composable
private fun HeroPillarTile(
    label: String,
    scoreText: String,
    subText: String,
    badgeFill: Color,
    badgeText: Color,
    accentColor: Color,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(Color.White.copy(alpha = 0.05f))
            .border(0.8.dp, accentColor.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
            .padding(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Text(
            text = label,
            color = accentColor,
            fontSize = 8.5.sp,
            fontWeight = FontWeight.ExtraBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(9.dp))
                .background(badgeFill)
                .padding(horizontal = 12.dp, vertical = 4.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = scoreText,
                color = badgeText,
                fontSize = 18.sp,
                fontWeight = FontWeight.Black
            )
        }
        Text(
            text = subText,
            color = Color.White.copy(alpha = 0.72f),
            fontSize = 9.5.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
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

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .clickable { onViewProfile() },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(9.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.linearGradient(
                                if (rev.isApprovedCritic) listOf(CinemaTheme.PurpleAccent, CinemaTheme.Indigo)
                                else listOf(CinemaTheme.Indigo, Color(0xFF9333EA))
                            )
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Text(rev.userName.take(2).uppercase(), color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Black)
                }

                Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = rev.userName,
                            color = CinemaTheme.TextPrimary,
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        if (rev.isApprovedCritic) {
                            CriticBadge(iconSize = 12.dp)
                        } else if (rev.isVerifiedMember) {
                            VerifiedBadge(iconSize = 12.dp)
                        }
                    }
                    if (rev.isApprovedCritic && !rev.userCriticPublication.isNullOrBlank()) {
                        Text(
                            text = "${rev.userCriticPublication} • ${rev.relativeTime}".trimEnd(' ', '•'),
                            color = CinemaTheme.PurpleAccent,
                            fontSize = 10.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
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
                    DropdownMenu(
                        expanded = menuExpanded,
                        onDismissRequest = { menuExpanded = false },
                        containerColor = CinemaTheme.Elevated
                    ) {
                        DropdownMenuItem(
                            text = { Text("View Profile", color = CinemaTheme.TextPrimary) },
                            onClick = { menuExpanded = false; onViewProfile() }
                        )
                        DropdownMenuItem(
                            text = { Text(if (reportedReviewIds.contains(rev.id)) "Reported" else "Report Review", color = CinemaTheme.DangerRed) },
                            onClick = { menuExpanded = false; onReport() }
                        )
                        if (appState.user != null) {
                            DropdownMenuItem(
                                text = { Text("Block ${rev.userName}", color = CinemaTheme.DangerRed) },
                                onClick = { menuExpanded = false; onBlock() }
                            )
                        }
                    }
                }
            }
        }

        // Single clean verdict pill
        Row(
            modifier = Modifier
                .clip(CircleShape)
                .background(CinemaTheme.SubtleFill)
                .padding(horizontal = 9.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Box(Modifier.size(7.dp).clip(CircleShape).background(v.tier.barFill))
            Text(
                text = v.message,
                color = v.tier.accentColor,
                fontSize = 10.5.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }

        if (trimmed.isNotEmpty()) {
            Column(
                modifier = Modifier.clickable(enabled = isCarousel && isLong) { onExpand() },
                verticalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Text(
                    text = trimmed,
                    color = CinemaTheme.TextSecondary,
                    fontSize = 13.5.sp,
                    lineHeight = 19.sp,
                    maxLines = if (isCarousel) 4 else Int.MAX_VALUE,
                    overflow = TextOverflow.Ellipsis
                )
                if (isCarousel && isLong) {
                    Text(
                        text = "Read Full Review →",
                        color = CinemaTheme.GoldText,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Black
                    )
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(top = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = if (rev.isApprovedCritic) "Approved Critic" else "The Room",
                    color = if (rev.isApprovedCritic) CinemaTheme.PurpleAccent else CinemaTheme.TextMuted,
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.SemiBold
                )
                if (isOwn) {
                    Text(
                        text = "Share My Card",
                        color = CinemaTheme.GoldText,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.clickable { onShareOwnCard() }
                    )
                }
            }
            Text(
                text = "View profile ↗",
                color = CinemaTheme.TextSecondary,
                fontSize = 10.5.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.clickable { onViewProfile() }
            )
        }
    }
}

@Composable
private fun FactCell(label: String, value: String, icon: ImageVector, modifier: Modifier = Modifier) {
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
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
