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
import com.thecinemontage.android.ui.theme.cinemaCard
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

    // Gentle auto-advance every 8s (matches website & iOS feel)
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
            .height(if (isWide) 530.dp else 485.dp)
    ) {
        HorizontalPager(
            state = pagerState,
            modifier = Modifier.fillMaxSize()
        ) { page ->
            val item = titles[page]
            HeroSlide(
                item = item,
                appState = appState,
                onSelect = onSelect
            )
        }

        if (titles.size > 1) {
            Row(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 12.dp)
                    .cinemaGlassPill()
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
                            .background(if (active) CinemaTheme.Gold else Color.White.copy(alpha = 0.32f))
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

        // Vertical cinematic scrim
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        0.0f to CinemaTheme.Background.copy(alpha = 0.30f),
                        0.38f to CinemaTheme.Background.copy(alpha = 0.52f),
                        0.82f to CinemaTheme.Background.copy(alpha = 0.94f),
                        1.0f to CinemaTheme.Background
                    )
                )
        )

        // Left-side vignette for crisp text readability
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.horizontalGradient(
                        0.0f to CinemaTheme.Background.copy(alpha = 0.72f),
                        0.65f to CinemaTheme.Background.copy(alpha = 0.18f),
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
                        .background(CinemaTheme.Surface.copy(alpha = 0.88f))
                        .border(1.dp, CinemaTheme.Gold.copy(alpha = 0.45f), CircleShape)
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.AutoAwesome,
                        contentDescription = null,
                        tint = CinemaTheme.Gold,
                        modifier = Modifier.size(12.dp)
                    )
                    Text(
                        text = "FEATURED ${item.type.displayName.uppercase()}",
                        color = CinemaTheme.Gold,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }

                Text(
                    text = "${item.formattedReleaseBadge} • ${item.language}",
                    color = Color.White.copy(alpha = 0.85f),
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
                color = Color.White.copy(alpha = 0.82f),
                fontSize = 13.5.sp,
                lineHeight = 19.sp,
                maxLines = if (isWide) 3 else 2,
                overflow = TextOverflow.Ellipsis,
                modifier = if (isWide) Modifier.widthIn(max = 580.dp) else Modifier.fillMaxWidth()
            )

            // Dual Score Cards side-by-side on Foldables/Tablets, Founder's Cut card on Phones
            Row(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier
                        .cinemaCard(cornerRadius = 15.dp, accentBorder = CinemaTheme.Gold)
                        .padding(horizontal = 12.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    val boxShape = RoundedCornerShape(10.dp)
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .clip(boxShape)
                            .background(fcTier.scoreBadgeFill, boxShape)
                            .then(
                                if (fcTier == VerdictTier.PREMIUM) {
                                    Modifier.border(1.dp, fcTier.badgeBorder, boxShape)
                                } else {
                                    Modifier
                                }
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = CineScoring.format(item.foundersCutScore),
                            color = fcTier.scoreBadgeText,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.Black
                        )
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.WorkspacePremium,
                                contentDescription = null,
                                tint = CinemaTheme.Gold,
                                modifier = Modifier.size(12.dp)
                            )
                            Text(
                                text = "THE FOUNDER'S CUT",
                                color = CinemaTheme.Gold,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                        Text(
                            text = item.foundersCutVerdict.message,
                            color = fcTier.accentColor,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                if (isWide) {
                    val roomTier = item.roomVerdict?.tier
                    val roomBoxShape = RoundedCornerShape(10.dp)
                    Row(
                        modifier = Modifier
                            .cinemaCard(cornerRadius = 15.dp, accentBorder = CinemaTheme.Indigo)
                            .padding(horizontal = 12.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(roomBoxShape)
                                .background(
                                    roomTier?.scoreBadgeFill ?: CinemaTheme.Indigo.copy(alpha = 0.25f),
                                    roomBoxShape
                                )
                                .border(
                                    1.dp,
                                    roomTier?.badgeBorder ?: CinemaTheme.Indigo.copy(alpha = 0.45f),
                                    roomBoxShape
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = item.roomScore?.let(CineScoring::format) ?: "—",
                                color = roomTier?.scoreBadgeText ?: Color.White,
                                fontSize = 17.sp,
                                fontWeight = FontWeight.Black
                            )
                        }
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Groups,
                                    contentDescription = null,
                                    tint = CinemaTheme.Indigo,
                                    modifier = Modifier.size(12.dp)
                                )
                                Text(
                                    text = "THE ROOM",
                                    color = CinemaTheme.Indigo,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                            Text(
                                text = if (item.roomReviewCount > 0) {
                                    "${item.roomReviewCount} audience ${if (item.roomReviewCount == 1) "review" else "reviews"}"
                                } else {
                                    "Be first to rate"
                                },
                                color = Color.White.copy(alpha = 0.85f),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }
            }

            // Action Row: Open Review + Watchlist + Compact Room Score Pill
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(Color.White)
                        .clickable { onSelect(item) }
                        .padding(horizontal = 18.dp, vertical = 11.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = "Open Review",
                        color = Color.Black,
                        fontSize = 13.5.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                        contentDescription = null,
                        tint = Color.Black,
                        modifier = Modifier.size(15.dp)
                    )
                }

                Row(
                    modifier = Modifier
                        .cinemaGlassPill(borderTint = if (inWatchlist) CinemaTheme.Gold else null)
                        .clickable { scope.launch { appState.toggleWatchlist(item) } }
                        .padding(horizontal = 15.dp, vertical = 11.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = if (inWatchlist) Icons.Filled.Bookmark else Icons.Outlined.BookmarkBorder,
                        contentDescription = null,
                        tint = if (inWatchlist) CinemaTheme.Gold else Color.White,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = if (inWatchlist) "Saved" else "Watchlist",
                        color = Color.White,
                        fontSize = 13.5.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                val roomScore = item.roomScore
                val roomVerdict = item.roomVerdict
                if (!isWide && roomScore != null && roomVerdict != null) {
                    Row(
                        modifier = Modifier
                            .cinemaGlassPill(borderTint = roomVerdict.tier.badgeBorder)
                            .padding(horizontal = 11.dp, vertical = 11.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Groups,
                            contentDescription = null,
                            tint = roomVerdict.tier.accentColor,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = CineScoring.format(roomScore),
                            color = Color.White,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Black
                        )
                    }
                }
            }
        }
    }
}
