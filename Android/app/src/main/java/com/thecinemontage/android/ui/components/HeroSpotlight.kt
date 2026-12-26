package com.thecinemontage.android.ui.components

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.models.CineScoring
import com.thecinemontage.android.models.PublicTitleDTO
import com.thecinemontage.android.models.VerdictTier
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.cinemaGlassPill
import com.thecinemontage.android.ui.theme.rememberIsExpandedScreen
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun HeroSpotlight(
    titles: List<PublicTitleDTO>,
    appState: AppState,
    onSelect: (PublicTitleDTO) -> Unit,
    modifier: Modifier = Modifier,
) {
    if (titles.isEmpty()) return

    val isWide = rememberIsExpandedScreen()
    val pagerState = rememberPagerState(pageCount = { titles.size })
    val scope = rememberCoroutineScope()

    LaunchedEffect(titles.size) {
        if (titles.size <= 1) return@LaunchedEffect
        while (true) {
            delay(8000)
            val next = (pagerState.currentPage + 1) % titles.size
            pagerState.animateScrollToPage(next)
        }
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(if (isWide) 540.dp else 495.dp)
    ) {
        HorizontalPager(
            state = pagerState,
            modifier = Modifier.fillMaxSize()
        ) { page ->
            HeroSlide(
                item = titles[page],
                appState = appState,
                onSelect = onSelect
            )
        }

        if (titles.size > 1) {
            Row(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 12.dp)
                    .cinemaGlassPill(forceDark = true)
                    .padding(horizontal = 12.dp, vertical = 6.dp)
                    .animateContentSize(),
                horizontalArrangement = Arrangement.spacedBy(7.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                titles.forEachIndexed { idx, _ ->
                    val active = idx == pagerState.currentPage
                    Box(
                        modifier = Modifier
                            .height(6.dp)
                            .width(if (active) 22.dp else 7.dp)
                            .clip(CircleShape)
                            .background(if (active) CinemaTheme.HeroGold else Color.White.copy(alpha = 0.35f))
                            .clickable {
                                scope.launch { pagerState.animateScrollToPage(idx) }
                            }
                    )
                }
            }
        }
    }
}

@Composable
private fun HeroSlide(
    item: PublicTitleDTO,
    appState: AppState,
    onSelect: (PublicTitleDTO) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val isWide = rememberIsExpandedScreen()
    val inWatchlist = appState.watchlistIds.contains(item.id)
    val fcTier = item.foundersCutVerdict.tier
    val heroDark = CinemaTheme.HeroDarkBackground

    Box(
        modifier = Modifier
            .fillMaxSize()
            .clickable { onSelect(item) }
    ) {
        AsyncImage(
            model = item.backdropUrl ?: item.posterUrl,
            contentDescription = item.title,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize()
        )

        // Vertical cinematic scrim (always dark over photography for crisp contrast in both modes)
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        0.0f to heroDark.copy(alpha = 0.35f),
                        0.40f to heroDark.copy(alpha = 0.56f),
                        0.84f to heroDark.copy(alpha = 0.94f),
                        1.0f to heroDark
                    )
                )
        )

        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.horizontalGradient(
                        0.0f to heroDark.copy(alpha = 0.74f),
                        0.65f to heroDark.copy(alpha = 0.18f),
                        1.0f to Color.Transparent
                    )
                )
        )

        Column(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .fillMaxWidth()
                .padding(start = if (isWide) 28.dp else 18.dp, end = if (isWide) 28.dp else 18.dp, bottom = 48.dp),
            verticalArrangement = Arrangement.spacedBy(11.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(Color(0xE011141E))
                        .border(1.dp, CinemaTheme.HeroGold.copy(alpha = 0.48f), CircleShape)
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.AutoAwesome,
                        contentDescription = null,
                        tint = CinemaTheme.HeroGold,
                        modifier = Modifier.size(12.dp)
                    )
                    Text(
                        text = "FEATURED ${item.type.displayName.uppercase()}",
                        color = CinemaTheme.HeroGold,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }

                Text(
                    text = "${item.formattedReleaseBadge} • ${item.language}",
                    color = Color.White.copy(alpha = 0.88f),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Text(
                text = item.title,
                color = Color.White,
                fontSize = if (isWide) 36.sp else 28.sp,
                lineHeight = if (isWide) 40.sp else 32.sp,
                fontWeight = FontWeight.Black,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )

            Text(
                text = item.intro,
                color = Color.White.copy(alpha = 0.84f),
                fontSize = 13.5.sp,
                lineHeight = 19.sp,
                maxLines = if (isWide) 3 else 2,
                overflow = TextOverflow.Ellipsis,
                modifier = if (isWide) Modifier.widthIn(max = 580.dp) else Modifier.fillMaxWidth()
            )

            // 3 Score Cards side-by-side on Foldables/Tablets, Founder's Cut card on Phones
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                // 1. Founder's Cut Card
                HeroScorePillCard(
                    scoreText = CineScoring.format(item.foundersCutScore),
                    boxFill = fcTier.scoreBadgeFill,
                    boxText = fcTier.scoreBadgeText,
                    boxBorder = if (fcTier == VerdictTier.PREMIUM) fcTier.badgeBorder else null,
                    accentBorder = CinemaTheme.HeroGold,
                    icon = Icons.Filled.WorkspacePremium,
                    iconTint = CinemaTheme.HeroGold,
                    label = "THE FOUNDER'S CUT",
                    subtitle = item.foundersCutVerdict.message,
                    subtitleColor = fcTier.accentColorDark
                )

                if (isWide) {
                    // 2. Approved Critics Card
                    val crTier = item.criticVerdict?.tier
                    HeroScorePillCard(
                        scoreText = item.criticScore?.let(CineScoring::format) ?: "—",
                        boxFill = crTier?.scoreBadgeFill ?: CinemaTheme.HeroPurple.copy(alpha = 0.22f),
                        boxText = crTier?.scoreBadgeText ?: Color.White,
                        boxBorder = crTier?.badgeBorder ?: CinemaTheme.HeroPurple.copy(alpha = 0.45f),
                        accentBorder = CinemaTheme.HeroPurple,
                        icon = Icons.Filled.Star,
                        iconTint = CinemaTheme.HeroPurple,
                        label = "APPROVED CRITICS",
                        subtitle = if (item.criticCount > 0) {
                            "${item.criticCount} ${if (item.criticCount == 1) "critic" else "critics"}"
                        } else {
                            "Awaiting critics"
                        },
                        subtitleColor = Color.White.copy(alpha = 0.85f)
                    )

                    // 3. The Room Card
                    val roomTier = item.roomVerdict?.tier
                    HeroScorePillCard(
                        scoreText = item.roomScore?.let(CineScoring::format) ?: "—",
                        boxFill = roomTier?.scoreBadgeFill ?: CinemaTheme.HeroIndigo.copy(alpha = 0.25f),
                        boxText = roomTier?.scoreBadgeText ?: Color.White,
                        boxBorder = roomTier?.badgeBorder ?: CinemaTheme.HeroIndigo.copy(alpha = 0.45f),
                        accentBorder = CinemaTheme.HeroIndigo,
                        icon = Icons.Filled.Groups,
                        iconTint = CinemaTheme.HeroIndigo,
                        label = "THE ROOM",
                        subtitle = if (item.roomReviewCount > 0) {
                            "${item.roomReviewCount} audience ${if (item.roomReviewCount == 1) "review" else "reviews"}"
                        } else {
                            "Be first to rate"
                        },
                        subtitleColor = Color.White.copy(alpha = 0.85f)
                    )
                }
            }

            // Action Row: Open Review + Watchlist + Compact Critics/Room Score Pills on Phones
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(Color.White)
                        .clickable { onSelect(item) }
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = "Open Review",
                        color = Color.Black,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                        contentDescription = null,
                        tint = Color.Black,
                        modifier = Modifier.size(14.dp)
                    )
                }

                Row(
                    modifier = Modifier
                        .cinemaGlassPill(
                            borderTint = if (inWatchlist) CinemaTheme.HeroGold else null,
                            forceDark = true
                        )
                        .clickable { scope.launch { appState.toggleWatchlist(item) } }
                        .padding(horizontal = 13.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Icon(
                        imageVector = if (inWatchlist) Icons.Filled.Bookmark else Icons.Outlined.BookmarkBorder,
                        contentDescription = null,
                        tint = if (inWatchlist) CinemaTheme.HeroGold else Color.White,
                        modifier = Modifier.size(15.dp)
                    )
                    Text(
                        text = if (inWatchlist) "Saved" else "Watchlist",
                        color = Color.White,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                if (!isWide) {
                    item.criticScore?.let { cs ->
                        Row(
                            modifier = Modifier
                                .cinemaGlassPill(borderTint = CinemaTheme.HeroPurple, forceDark = true)
                                .padding(horizontal = 10.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Star,
                                contentDescription = "Approved Critics",
                                tint = CinemaTheme.HeroPurple,
                                modifier = Modifier.size(13.dp)
                            )
                            Text(
                                text = CineScoring.format(cs),
                                color = Color.White,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Black
                            )
                        }
                    }

                    val roomScore = item.roomScore
                    val roomVerdict = item.roomVerdict
                    if (roomScore != null && roomVerdict != null) {
                        Row(
                            modifier = Modifier
                                .cinemaGlassPill(borderTint = roomVerdict.tier.badgeBorder, forceDark = true)
                                .padding(horizontal = 10.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Groups,
                                contentDescription = "The Room",
                                tint = roomVerdict.tier.accentColorDark,
                                modifier = Modifier.size(13.dp)
                            )
                            Text(
                                text = CineScoring.format(roomScore),
                                color = Color.White,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Black
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HeroScorePillCard(
    scoreText: String,
    boxFill: Color,
    boxText: Color,
    boxBorder: Color?,
    accentBorder: Color,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    iconTint: Color,
    label: String,
    subtitle: String,
    subtitleColor: Color,
) {
    val cardShape = RoundedCornerShape(15.dp)
    val boxShape = RoundedCornerShape(10.dp)
    Row(
        modifier = Modifier
            .clip(cardShape)
            .background(Color(0xE011141E), cardShape)
            .border(1.dp, accentBorder.copy(alpha = 0.42f), cardShape)
            .padding(horizontal = 11.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(9.dp)
    ) {
        Box(
            modifier = Modifier
                .size(38.dp)
                .clip(boxShape)
                .background(boxFill, boxShape)
                .then(if (boxBorder != null) Modifier.border(1.dp, boxBorder, boxShape) else Modifier),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = scoreText,
                color = boxText,
                fontSize = 16.sp,
                fontWeight = FontWeight.Black
            )
        }

        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = iconTint,
                    modifier = Modifier.size(12.dp)
                )
                Text(
                    text = label,
                    color = iconTint,
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.ExtraBold
                )
            }
            Text(
                text = subtitle,
                color = subtitleColor,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
