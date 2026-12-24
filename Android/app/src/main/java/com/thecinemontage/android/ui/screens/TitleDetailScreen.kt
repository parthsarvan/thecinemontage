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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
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
import com.thecinemontage.android.ui.components.PosterCarousel
import com.thecinemontage.android.ui.components.SteppedScorePicker
import com.thecinemontage.android.ui.components.TrailerPlayer
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.cinemaCard
import com.thecinemontage.android.ui.theme.cinemaGlassPill
import com.thecinemontage.android.ui.theme.rememberIsExpandedScreen
import kotlinx.coroutines.launch
import java.text.NumberFormat
import java.util.Locale

@Composable
fun TitleDetailScreen(
    initialTitle: PublicTitleDTO,
    appState: AppState,
    onBack: () -> Unit,
    onSelectTitle: (PublicTitleDTO) -> Unit,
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
            reviewMessage = "Your score is now live in The Room."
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

    // Room Score Confirmation Dialog (Matches Web & iOS v1.2.0)
    if (showConfirmReviewDialog) {
        val chosen = CineScoring.verdict(draftScore, title.type)
        AlertDialog(
            onDismissRequest = { if (!isSavingReview) showConfirmReviewDialog = false },
            containerColor = CinemaTheme.Surface,
            titleContentColor = Color.White,
            textContentColor = Color.White.copy(alpha = 0.85f),
            title = {
                Text(
                    text = if (myReview != null) "Update Your Room Score?" else "Post Your Room Score?",
                    fontWeight = FontWeight.Black
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "Are you sure you want to rate \"${title.title}\"?",
                        fontSize = 14.sp
                    )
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
                    Text("Cancel", color = Color.White.copy(alpha = 0.75f))
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showConfirmReviewDialog = false
                        scope.launch { submitReview() }
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = CinemaTheme.Gold,
                        contentColor = Color.Black
                    )
                ) {
                    Text(
                        text = if (myReview != null) "Confirm & Update" else "Confirm & Post",
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        )
    }

    if (showReportDialog) {
        AlertDialog(
            onDismissRequest = { showReportDialog = false },
            containerColor = CinemaTheme.Surface,
            titleContentColor = Color.White,
            textContentColor = Color.White.copy(alpha = 0.8f),
            title = { Text("Review Reported", fontWeight = FontWeight.Bold) },
            text = {
                Text("Thanks for keeping The Room respectful. Our moderation team has been notified and will review this post.")
            },
            confirmButton = {
                TextButton(onClick = { showReportDialog = false }) {
                    Text("OK", color = CinemaTheme.Gold, fontWeight = FontWeight.Bold)
                }
            }
        )
    }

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
            // 1. Full-Bleed Hero Header + Actions + Where to Watch
            item(key = "hero") {
                Box(modifier = Modifier.fillMaxWidth()) {
                    AsyncImage(
                        model = title.backdropUrl ?: title.posterUrl,
                        contentDescription = title.title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .matchParentSize()
                    )
                    Box(
                        modifier = Modifier
                            .matchParentSize()
                            .background(
                                Brush.verticalGradient(
                                    0.0f to CinemaTheme.Background.copy(alpha = 0.42f),
                                    0.45f to CinemaTheme.Background.copy(alpha = 0.82f),
                                    1.0f to CinemaTheme.Background
                                )
                            )
                    )

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(start = hPad, end = hPad, top = 58.dp, bottom = 8.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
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
                                    .width(if (isWide) 148.dp else 114.dp)
                                    .height(if (isWide) 222.dp else 170.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(CinemaTheme.Elevated)
                                    .border(1.dp, Color.White.copy(alpha = 0.18f), RoundedCornerShape(14.dp))
                            )

                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = title.type.displayName.uppercase(),
                                        color = CinemaTheme.Gold,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Black,
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.Gold.copy(alpha = 0.16f))
                                            .border(0.8.dp, CinemaTheme.Gold.copy(alpha = 0.35f), CircleShape)
                                            .padding(horizontal = 8.dp, vertical = 4.dp)
                                    )
                                    Text(
                                        text = title.formattedReleaseBadge,
                                        color = Color.White.copy(alpha = 0.82f),
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                    title.runtime?.let { rt ->
                                        Text(
                                            text = "• $rt",
                                            color = Color.White.copy(alpha = 0.75f),
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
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

                                if (title.genres.isNotEmpty()) {
                                    Row(
                                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        title.genres.forEach { genre ->
                                            Text(
                                                text = genre,
                                                color = Color.White.copy(alpha = 0.88f),
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                modifier = Modifier
                                                    .clip(CircleShape)
                                                    .background(Color.White.copy(alpha = 0.10f))
                                                    .border(0.8.dp, Color.White.copy(alpha = 0.16f), CircleShape)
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

                        // Action Row: Notify Me (if upcoming) + Watchlist + No-Spoiler Share
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            if (title.isUpcomingRelease) {
                                Row(
                                    modifier = Modifier
                                        .then(
                                            if (isNotifying) {
                                                Modifier.clip(CircleShape).background(CinemaTheme.Gold)
                                            } else {
                                                Modifier.cinemaGlassPill(borderTint = CinemaTheme.Gold)
                                            }
                                        )
                                        .clickable {
                                            scope.launch {
                                                appState.toggleNotify(title)?.let { res ->
                                                    liveNotifyCount = res.notifyCount
                                                }
                                            }
                                        }
                                        .padding(horizontal = 16.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Icon(
                                        imageVector = if (isNotifying) Icons.Filled.NotificationsActive else Icons.Outlined.Notifications,
                                        contentDescription = null,
                                        tint = if (isNotifying) Color.Black else CinemaTheme.Gold,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = if (isNotifying) "Notification Set ✓" else "Notify Me When Reviewed",
                                        color = if (isNotifying) Color.Black else Color.White,
                                        fontSize = 13.sp,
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
                                                .background(CinemaTheme.HeartRed.copy(alpha = 0.18f))
                                                .border(1.dp, CinemaTheme.HeartRed.copy(alpha = 0.55f), CircleShape)
                                        } else {
                                            Modifier.cinemaGlassPill(borderTint = CinemaTheme.HeartRed.copy(alpha = 0.45f))
                                        }
                                    )
                                    .clickable { scope.launch { appState.toggleWatchlist(title) } }
                                    .padding(horizontal = 16.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = if (inWatchlist) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                                    contentDescription = null,
                                    tint = CinemaTheme.HeartRed,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = if (inWatchlist) "In My Watchlist" else "Add to Watchlist",
                                    color = Color.White,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }

                            // Native Android No-Spoiler Share Sheet
                            Row(
                                modifier = Modifier
                                    .cinemaGlassPill()
                                    .clickable {
                                        val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_SUBJECT, "${title.title} — theCineMontage")
                                            putExtra(Intent.EXTRA_TEXT, title.noSpoilerShareMessage)
                                        }
                                        context.startActivity(Intent.createChooser(shareIntent, "Share via"))
                                    }
                                    .padding(horizontal = 16.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Share,
                                    contentDescription = null,
                                    tint = Color.White,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = if (title.isUpcomingRelease) "Share Upcoming" else "Share Review",
                                    color = Color.White,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }

                        // Platform-Only Where to Watch Strip
                        if (title.watchProvidersList.isNotEmpty()) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(Color.White.copy(alpha = 0.04f))
                                    .border(0.8.dp, Color.White.copy(alpha = 0.10f), RoundedCornerShape(16.dp))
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
                                        Icon(
                                            imageVector = Icons.Filled.Tv,
                                            contentDescription = null,
                                            tint = CinemaTheme.Gold,
                                            modifier = Modifier.size(14.dp)
                                        )
                                        Text(
                                            text = if (title.isUpcomingRelease) "RELEASING ON" else "WHERE TO WATCH",
                                            color = Color.White.copy(alpha = 0.78f),
                                            fontSize = 10.5.sp,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                    }
                                    Text(
                                        text = "Data via TMDB / JustWatch",
                                        color = Color.White.copy(alpha = 0.42f),
                                        fontSize = 9.5.sp
                                    )
                                }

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
                                                    if (provider.isTheater) CinemaTheme.Gold.copy(alpha = 0.14f)
                                                    else CinemaTheme.Surface,
                                                    pillShape
                                                )
                                                .border(
                                                    0.9.dp,
                                                    if (provider.isTheater) CinemaTheme.Gold.copy(alpha = 0.42f)
                                                    else Color.White.copy(alpha = 0.14f),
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
                                                    tint = CinemaTheme.Gold,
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
                                                    tint = Color.White.copy(alpha = 0.7f),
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
                                                    color = Color.White.copy(alpha = 0.5f),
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

            // 2. Coming Soon Countdown OR Dual 5-Tier Verdict Cards
            item(key = "verdicts") {
                if (title.isUpcomingRelease) {
                    Column(
                        modifier = Modifier
                            .padding(horizontal = 16.dp)
                            .cinemaCard(cornerRadius = 20.dp, accentBorder = CinemaTheme.Gold)
                            .padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(CinemaTheme.Gold.copy(alpha = 0.14f))
                                    .border(0.8.dp, CinemaTheme.Gold.copy(alpha = 0.35f), CircleShape)
                                    .padding(horizontal = 10.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Schedule,
                                    contentDescription = null,
                                    tint = CinemaTheme.Gold,
                                    modifier = Modifier.size(13.dp)
                                )
                                Text(
                                    text = "COMING SOON — VERDICT PENDING",
                                    color = CinemaTheme.Gold,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                text = title.formattedFullReleaseDate,
                                color = Color.White,
                                fontSize = 22.sp,
                                fontWeight = FontWeight.Black
                            )
                            Text(
                                text = title.countdownBadge,
                                color = CinemaTheme.Gold,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(CinemaTheme.Gold.copy(alpha = 0.14f))
                                    .border(0.8.dp, CinemaTheme.Gold.copy(alpha = 0.35f), RoundedCornerShape(8.dp))
                                    .padding(horizontal = 9.dp, vertical = 4.dp)
                            )
                        }

                        Text(
                            text = if (liveNotifyCount > 0) {
                                "$liveNotifyCount ${if (liveNotifyCount == 1) "member" else "members"} waiting • Tap Notify Me above to get alerted when The Founder's Cut drops."
                            } else {
                                "Tap Notify Me When Reviewed above and we'll alert you the moment The Founder's Cut verdict drops — zero spoilers, zero ads."
                            },
                            color = Color.White.copy(alpha = 0.76f),
                            fontSize = 12.5.sp,
                            lineHeight = 18.sp
                        )
                    }
                } else {
                    // Side-by-side Dual Verdict Cards on Foldables/Tablets, Stacked on Phones
                    val foundersCutCard: @Composable (Modifier) -> Unit = { cardModifier ->
                        val fcTier = title.foundersCutVerdict.tier
                        Column(
                            modifier = cardModifier
                                .cinemaCard(cornerRadius = 20.dp, accentBorder = CinemaTheme.Gold)
                                .padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.WorkspacePremium,
                                        contentDescription = null,
                                        tint = CinemaTheme.Gold,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = "THE FOUNDER'S CUT",
                                        color = CinemaTheme.Gold,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                }
                                Text(
                                    text = "Out of 5",
                                    color = Color.White.copy(alpha = 0.5f),
                                    fontSize = 11.sp
                                )
                            }

                            Row(verticalAlignment = Alignment.Bottom) {
                                Text(
                                    text = CineScoring.format(title.foundersCutScore),
                                    color = Color.White,
                                    fontSize = 38.sp,
                                    fontWeight = FontWeight.Black
                                )
                                Spacer(Modifier.width(5.dp))
                                Text(
                                    text = "/ 5",
                                    color = Color.White.copy(alpha = 0.45f),
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(bottom = 5.dp)
                                )
                            }

                            ScoreProgressBar(
                                fraction = (title.foundersCutScore / 5.0).toFloat(),
                                fillColor = fcTier.barFill
                            )

                            Text(
                                text = title.foundersCutVerdict.message,
                                color = fcTier.badgeForeground,
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(11.dp))
                                    .background(fcTier.badgeBackground)
                                    .border(1.dp, fcTier.badgeBorder, RoundedCornerShape(11.dp))
                                    .padding(10.dp)
                            )
                        }
                    }

                    val theRoomCard: @Composable (Modifier) -> Unit = { cardModifier ->
                        val roomTier = title.roomVerdict?.tier
                        Column(
                            modifier = cardModifier
                                .cinemaCard(cornerRadius = 20.dp, accentBorder = CinemaTheme.Indigo)
                                .padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Groups,
                                        contentDescription = null,
                                        tint = CinemaTheme.Indigo,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = "THE ROOM",
                                        color = CinemaTheme.Indigo,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                }
                                Text(
                                    text = "${title.roomReviewCount} ${if (title.roomReviewCount == 1) "review" else "reviews"}",
                                    color = Color.White.copy(alpha = 0.5f),
                                    fontSize = 11.sp
                                )
                            }

                            Row(verticalAlignment = Alignment.Bottom) {
                                Text(
                                    text = title.roomScore?.let(CineScoring::format) ?: "—",
                                    color = Color.White,
                                    fontSize = 38.sp,
                                    fontWeight = FontWeight.Black
                                )
                                if (title.roomScore != null) {
                                    Spacer(Modifier.width(5.dp))
                                    Text(
                                        text = "/ 5",
                                        color = Color.White.copy(alpha = 0.45f),
                                        fontSize = 17.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(bottom = 5.dp)
                                    )
                                }
                            }

                            ScoreProgressBar(
                                fraction = ((title.roomScore ?: 0.0) / 5.0).toFloat(),
                                fillColor = roomTier?.barFill ?: CinemaTheme.Indigo.copy(alpha = 0.35f)
                            )

                            Text(
                                text = title.roomVerdict?.message ?: "No audience reviews yet — enter The Room below!",
                                color = roomTier?.badgeForeground ?: Color.White.copy(alpha = 0.6f),
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(11.dp))
                                    .background(roomTier?.badgeBackground ?: Color.White.copy(alpha = 0.06f))
                                    .border(
                                        1.dp,
                                        roomTier?.badgeBorder ?: Color.White.copy(alpha = 0.1f),
                                        RoundedCornerShape(11.dp)
                                    )
                                    .padding(10.dp)
                            )
                        }
                    }

                    if (isWide) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = hPad),
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            foundersCutCard(Modifier.weight(1f))
                            theRoomCard(Modifier.weight(1f))
                        }
                    } else {
                        Column(
                            modifier = Modifier.padding(horizontal = hPad),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            foundersCutCard(Modifier.fillMaxWidth())
                            theRoomCard(Modifier.fillMaxWidth())
                        }
                    }
                }
            }

            // 3. Founder's Written Note (when available)
            val note = title.foundersCutReview
            if (!note.isNullOrBlank()) {
                item(key = "founders_note") {
                    Column(
                        modifier = Modifier
                            .padding(horizontal = 16.dp)
                            .cinemaCard(cornerRadius = 18.dp, accentBorder = CinemaTheme.Gold)
                            .padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.FormatQuote,
                                contentDescription = null,
                                tint = CinemaTheme.Gold,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = "THE FOUNDER'S CUT — WRITTEN NOTE",
                                color = CinemaTheme.Gold,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                        Text(
                            text = note,
                            color = Color.White.copy(alpha = 0.9f),
                            fontSize = 14.sp,
                            lineHeight = 21.sp
                        )
                    }
                }
            }

            // 4. Official Trailer (Directly Above Top Billed Cast — Capped cleanly on wide screens)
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

            // 5. Top Billed Cast
            if (title.castDetails.isNotEmpty()) {
                item(key = "cast") {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Top Billed Cast",
                                color = Color.White,
                                fontSize = 19.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text(
                                text = "${title.castDetails.size} cast",
                                color = Color.White.copy(alpha = 0.5f),
                                fontSize = 12.sp
                            )
                        }

                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            items(title.castDetails) { actor ->
                                Column(
                                    modifier = Modifier
                                        .width(122.dp)
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(CinemaTheme.Surface)
                                        .border(0.8.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(14.dp))
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(156.dp)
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
                                            Text(
                                                text = actor.initials,
                                                color = Color.White.copy(alpha = 0.4f),
                                                fontSize = 20.sp,
                                                fontWeight = FontWeight.Black
                                            )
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
                                            color = Color.White,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        if (!actor.character.isNullOrBlank()) {
                                            Text(
                                                text = actor.character,
                                                color = Color.White.copy(alpha = 0.55f),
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

            // 6. Movie / Series Facts Card
            item(key = "facts") {
                Column(
                    modifier = Modifier
                        .padding(horizontal = 16.dp)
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
                        Icon(
                            imageVector = Icons.Filled.Info,
                            contentDescription = null,
                            tint = CinemaTheme.Gold,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = if (title.type == MediaType.TV_SERIES) "SERIES FACTS" else "MOVIE FACTS",
                            color = CinemaTheme.Gold,
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        FactCell("STATUS", title.status ?: "Released", Icons.Filled.Verified, Modifier.weight(1f))
                        FactCell("ORIGINAL LANGUAGE", title.language, Icons.Filled.Public, Modifier.weight(1f))
                    }

                    if (title.type == MediaType.MOVIE) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            FactCell("BUDGET", formatUsd(title.budget), Icons.Filled.AttachMoney, Modifier.weight(1f))
                            FactCell("REVENUE", formatUsd(title.revenue), Icons.AutoMirrored.Filled.TrendingUp, Modifier.weight(1f))
                        }
                    }
                }
            }

            // 7. The Room Composer & Community Reviews
            item(key = "the_room") {
                if (title.isUpcomingRelease) {
                    Column(
                        modifier = Modifier
                            .padding(horizontal = 16.dp)
                            .fillMaxWidth()
                            .cinemaCard(cornerRadius = 20.dp)
                            .padding(22.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Groups,
                            contentDescription = null,
                            tint = CinemaTheme.Indigo,
                            modifier = Modifier.size(28.dp)
                        )
                        Text(
                            text = "The Room Opens on Release Day",
                            color = Color.White,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "To keep scores honest, member reviews unlock once ${title.title} releases. Tap Notify Me above to be first in The Room!",
                            color = Color.White.copy(alpha = 0.64f),
                            fontSize = 12.5.sp,
                            textAlign = TextAlign.Center
                        )
                    }
                } else {
                    Column(
                        modifier = Modifier.padding(horizontal = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Groups,
                                    contentDescription = null,
                                    tint = CinemaTheme.Indigo,
                                    modifier = Modifier.size(20.dp)
                                )
                                Text(
                                    text = "The Room",
                                    color = Color.White,
                                    fontSize = 19.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                            Text(
                                text = "${reviews.size} ${if (reviews.size == 1) "review" else "reviews"}",
                                color = Color.White.copy(alpha = 0.5f),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }

                        // Composer or Guest CTA
                        if (appState.user == null) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(CinemaTheme.Surface)
                                    .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(18.dp))
                                    .padding(20.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Lock,
                                    contentDescription = null,
                                    tint = CinemaTheme.Indigo,
                                    modifier = Modifier.size(26.dp)
                                )
                                Text(
                                    text = "Account required to rate in The Room",
                                    color = Color.White,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "Guests can browse and read every review freely. Create a free account to post your stepped score.",
                                    color = Color.White.copy(alpha = 0.62f),
                                    fontSize = 12.5.sp,
                                    textAlign = TextAlign.Center
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    Button(
                                        onClick = { appState.presentAuth(AuthSheetMode.REGISTER) },
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = CinemaTheme.Gold,
                                            contentColor = Color.Black
                                        ),
                                        shape = CircleShape
                                    ) {
                                        Text("Create Account", fontWeight = FontWeight.Bold, fontSize = 12.5.sp)
                                    }
                                    OutlinedButton(
                                        onClick = { appState.presentAuth(AuthSheetMode.LOGIN) },
                                        shape = CircleShape
                                    ) {
                                        Text("Sign In", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.5.sp)
                                    }
                                }
                            }
                        } else {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(CinemaTheme.Surface)
                                    .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(18.dp))
                                    .padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(14.dp)
                            ) {
                                SteppedScorePicker(
                                    selectedScore = draftScore,
                                    onScoreChange = { draftScore = it },
                                    mediaType = title.type
                                )

                                OutlinedTextField(
                                    value = draftComment,
                                    onValueChange = { if (it.length <= 1500) draftComment = it },
                                    label = { Text("Your Review (optional)") },
                                    placeholder = { Text("Worth IMAX, big TV, or skip?") },
                                    minLines = 3,
                                    maxLines = 5,
                                    shape = RoundedCornerShape(12.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedContainerColor = CinemaTheme.Background,
                                        unfocusedContainerColor = CinemaTheme.Background,
                                        focusedBorderColor = CinemaTheme.Gold,
                                        unfocusedBorderColor = CinemaTheme.SubtleBorder,
                                        focusedTextColor = Color.White,
                                        unfocusedTextColor = Color.White,
                                    ),
                                    modifier = Modifier.fillMaxWidth()
                                )

                                reviewError?.let {
                                    Text(it, color = CinemaTheme.HeartRed, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                }
                                reviewMessage?.let {
                                    Text(it, color = Color(0xFF4ADE80), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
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
                                            containerColor = CinemaTheme.Gold,
                                            contentColor = Color.Black
                                        ),
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.weight(1f).height(46.dp)
                                    ) {
                                        if (isSavingReview) {
                                            CircularProgressIndicator(
                                                color = Color.Black,
                                                strokeWidth = 2.dp,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Spacer(Modifier.width(8.dp))
                                        }
                                        Text(
                                            text = if (myReview != null) "Update My Review" else "Post to The Room",
                                            fontWeight = FontWeight.Bold
                                        )
                                    }

                                    if (myReview != null) {
                                        Box(
                                            modifier = Modifier
                                                .size(46.dp)
                                                .clip(RoundedCornerShape(12.dp))
                                                .background(CinemaTheme.HeartRed.copy(alpha = 0.16f))
                                                .clickable(enabled = !isSavingReview) {
                                                    scope.launch { deleteMyReview() }
                                                },
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Delete,
                                                contentDescription = "Delete my review",
                                                tint = CinemaTheme.HeartRed,
                                                modifier = Modifier.size(20.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // Reviews List
                        if (isLoadingDetails && reviews.isEmpty()) {
                            Box(Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = CinemaTheme.Gold)
                            }
                        } else if (reviews.isEmpty()) {
                            Text(
                                text = "The Room is quiet so far — be the first member to rate ${title.title}.",
                                color = Color.White.copy(alpha = 0.55f),
                                fontSize = 13.sp,
                                textAlign = TextAlign.Center,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(CinemaTheme.Surface.copy(alpha = 0.7f))
                                    .padding(24.dp)
                            )
                        } else {
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                reviews.forEach { rev ->
                                    val v = CineScoring.verdict(rev.score, title.type)
                                    var menuExpanded by remember { mutableStateOf(false) }

                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(16.dp))
                                            .background(CinemaTheme.Surface)
                                            .border(0.8.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(16.dp))
                                            .padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(34.dp)
                                                    .clip(CircleShape)
                                                    .background(
                                                        Brush.linearGradient(
                                                            listOf(CinemaTheme.Indigo, Color(0xFF9333EA))
                                                        )
                                                    ),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Text(
                                                    text = rev.userName.take(2).uppercase(),
                                                    color = Color.White,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Black
                                                )
                                            }
                                            Spacer(Modifier.width(10.dp))
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = rev.userName,
                                                    color = Color.White,
                                                    fontSize = 14.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                Text(
                                                    text = v.shortTag,
                                                    color = v.tier.accentColor,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.SemiBold
                                                )
                                            }
                                            Text(
                                                text = "${CineScoring.format(rev.score)} / 5",
                                                color = v.tier.badgeForeground,
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.Black,
                                                modifier = Modifier
                                                    .clip(RoundedCornerShape(8.dp))
                                                    .background(v.tier.badgeBackground)
                                                    .border(0.9.dp, v.tier.badgeBorder, RoundedCornerShape(8.dp))
                                                    .padding(horizontal = 9.dp, vertical = 5.dp)
                                            )

                                            if (rev.userId != appState.user?.userId) {
                                                Box {
                                                    IconButton(
                                                        onClick = { menuExpanded = true },
                                                        modifier = Modifier.size(30.dp)
                                                    ) {
                                                        Icon(
                                                            imageVector = Icons.Filled.MoreVert,
                                                            contentDescription = "Options",
                                                            tint = Color.White.copy(alpha = 0.5f),
                                                            modifier = Modifier.size(16.dp)
                                                        )
                                                    }
                                                    DropdownMenu(
                                                        expanded = menuExpanded,
                                                        onDismissRequest = { menuExpanded = false },
                                                        containerColor = CinemaTheme.Elevated
                                                    ) {
                                                        DropdownMenuItem(
                                                            text = {
                                                                Text(
                                                                    if (reportedReviewIds.contains(rev.id)) "Reported" else "Report Review",
                                                                    color = CinemaTheme.HeartRed
                                                                )
                                                            },
                                                            onClick = {
                                                                menuExpanded = false
                                                                reportedReviewIds = reportedReviewIds + rev.id
                                                                showReportDialog = true
                                                            }
                                                        )
                                                    }
                                                }
                                            }
                                        }

                                        if (!rev.comment.isNullOrBlank()) {
                                            Text(
                                                text = rev.comment,
                                                color = Color.White.copy(alpha = 0.86f),
                                                fontSize = 14.sp,
                                                lineHeight = 20.sp
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // 8. More Like This Carousel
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
                .cinemaGlassPill()
                .clickable { onBack() },
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                contentDescription = "Back",
                tint = Color.White,
                modifier = Modifier.size(20.dp)
            )
        }
    }
}

@Composable
private fun ScoreProgressBar(fraction: Float, fillColor: Color) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(7.dp)
            .clip(CircleShape)
            .background(Color.White.copy(alpha = 0.10f))
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth(fraction.coerceIn(0f, 1f))
                .fillMaxHeight()
                .clip(CircleShape)
                .background(fillColor)
        )
    }
}

@Composable
private fun FactCell(label: String, value: String, icon: ImageVector, modifier: Modifier = Modifier) {
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = Color.White.copy(alpha = 0.45f),
                modifier = Modifier.size(12.dp)
            )
            Text(
                text = label,
                color = Color.White.copy(alpha = 0.48f),
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold
            )
        }
        Text(
            text = value,
            color = Color.White,
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold
        )
    }
}

private fun formatUsd(amount: Double?): String {
    if (amount == null || amount <= 0) return "—"
    return NumberFormat.getCurrencyInstance(Locale.US).apply {
        maximumFractionDigits = 0
    }.format(amount)
}
