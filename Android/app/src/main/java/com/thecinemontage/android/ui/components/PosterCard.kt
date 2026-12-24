package com.thecinemontage.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.models.CineScoring
import com.thecinemontage.android.models.PublicTitleDTO
import com.thecinemontage.android.models.VerdictTier
import com.thecinemontage.android.ui.theme.CinemaTheme
import kotlinx.coroutines.launch

@Composable
fun PosterCard(
    title: PublicTitleDTO,
    appState: AppState,
    onSelect: (PublicTitleDTO) -> Unit,
    modifier: Modifier = Modifier,
    fixedWidth: Dp? = null,
) {
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val inWatchlist = appState.watchlistIds.contains(title.id)
    val isNotifying = appState.notifyingIds.contains(title.id)
    val providers = title.watchProvidersList
    val primaryProvider = providers.firstOrNull()
    val extraProviderCount = (providers.size - 1).coerceAtLeast(0)

    val cardShape = RoundedCornerShape(16.dp)
    val borderColor = if (title.isUpcomingRelease) {
        CinemaTheme.Gold.copy(alpha = 0.30f)
    } else {
        CinemaTheme.SubtleBorder
    }

    val sizedModifier = if (fixedWidth != null) modifier.width(fixedWidth) else modifier.fillMaxWidth()

    Column(
        modifier = sizedModifier
            .clip(cardShape)
            .background(CinemaTheme.Surface, cardShape)
            .border(0.9.dp, borderColor, cardShape)
            .clickable {
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onSelect(title)
            }
    ) {
        // Unobstructed 2:3 HD Poster Artwork — Zero text overlay on poster
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(2f / 3f)
                .background(CinemaTheme.Elevated),
            contentAlignment = Alignment.Center
        ) {
            AsyncImage(
                model = title.posterUrl,
                contentDescription = title.title,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
        }

        // Structured Metadata Footer
        Column(
            modifier = Modifier.padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "${title.type.shortName} • ${title.formattedReleaseBadge.uppercase()}",
                    color = Color.White.copy(alpha = 0.55f),
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(4.dp))
                Text(
                    text = title.language,
                    color = Color.White.copy(alpha = 0.40f),
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            // Title + Direct Red Heart Watchlist Toggle
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = title.title,
                    color = Color.White,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(4.dp))
                Box(
                    modifier = Modifier
                        .size(26.dp)
                        .clip(RoundedCornerShape(13.dp))
                        .clickable {
                            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            scope.launch { appState.toggleWatchlist(title) }
                        },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = if (inWatchlist) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        contentDescription = if (inWatchlist) "Remove from Watchlist" else "Add to Watchlist",
                        tint = if (inWatchlist) CinemaTheme.HeartRed else Color.White.copy(alpha = 0.45f),
                        modifier = Modifier.size(16.dp)
                    )
                }
            }

            // Compact Platform-Only Where to Watch Micro-Strip
            if (primaryProvider != null) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    val pillShape = RoundedCornerShape(6.dp)
                    Row(
                        modifier = Modifier
                            .weight(1f, fill = false)
                            .clip(pillShape)
                            .background(
                                if (primaryProvider.isTheater) CinemaTheme.Gold.copy(alpha = 0.12f)
                                else Color.White.copy(alpha = 0.05f),
                                pillShape
                            )
                            .border(
                                0.7.dp,
                                if (primaryProvider.isTheater) CinemaTheme.Gold.copy(alpha = 0.35f)
                                else Color.White.copy(alpha = 0.12f),
                                pillShape
                            )
                            .padding(horizontal = 6.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        when {
                            primaryProvider.isTheater -> Icon(
                                imageVector = Icons.Filled.ConfirmationNumber,
                                contentDescription = null,
                                tint = CinemaTheme.Gold,
                                modifier = Modifier.size(11.dp)
                            )
                            primaryProvider.logoUrl != null -> AsyncImage(
                                model = primaryProvider.logoUrl,
                                contentDescription = primaryProvider.name,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(13.dp)
                                    .clip(RoundedCornerShape(3.dp))
                            )
                            else -> Icon(
                                imageVector = Icons.Filled.Tv,
                                contentDescription = null,
                                tint = Color.White.copy(alpha = 0.65f),
                                modifier = Modifier.size(11.dp)
                            )
                        }
                        Text(
                            text = primaryProvider.name,
                            color = if (primaryProvider.isTheater) Color(0xFFFDE68A) else Color.White.copy(alpha = 0.84f),
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    if (extraProviderCount > 0) {
                        Text(
                            text = "+$extraProviderCount",
                            color = Color.White.copy(alpha = 0.58f),
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(Color.White.copy(alpha = 0.05f))
                                .border(0.7.dp, Color.White.copy(alpha = 0.10f), RoundedCornerShape(6.dp))
                                .padding(horizontal = 5.dp, vertical = 3.dp)
                        )
                    }
                }
            }

            if (title.isUpcomingRelease) {
                // Coming Soon Countdown Badge
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(CinemaTheme.Gold.copy(alpha = 0.14f))
                        .border(0.8.dp, CinemaTheme.Gold.copy(alpha = 0.34f), RoundedCornerShape(6.dp))
                        .padding(horizontal = 7.dp, vertical = 3.5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.Schedule,
                        contentDescription = null,
                        tint = Color(0xFFFCD34D),
                        modifier = Modifier.size(11.dp)
                    )
                    Text(
                        text = title.countdownBadge,
                        color = Color(0xFFFDE68A),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                // Direct Notify Me / Notification Set Toggle
                val btnShape = RoundedCornerShape(8.dp)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(btnShape)
                        .background(if (isNotifying) CinemaTheme.Gold else CinemaTheme.Gold.copy(alpha = 0.12f), btnShape)
                        .border(
                            0.8.dp,
                            CinemaTheme.Gold.copy(alpha = if (isNotifying) 1f else 0.38f),
                            btnShape
                        )
                        .clickable {
                            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            scope.launch { appState.toggleNotify(title) }
                        }
                        .padding(horizontal = 6.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center
                ) {
                    Icon(
                        imageVector = if (isNotifying) Icons.Filled.NotificationsActive else Icons.Outlined.Notifications,
                        contentDescription = null,
                        tint = if (isNotifying) Color.Black else CinemaTheme.Gold,
                        modifier = Modifier.size(12.dp)
                    )
                    Spacer(Modifier.width(4.dp))
                    Text(
                        text = if (isNotifying) "Notification Set ✓" else "Notify Me",
                        color = if (isNotifying) Color.Black else CinemaTheme.Gold,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            } else {
                // Scores Row: 5-Tier Color-Coded Founder's Cut + The Room
                val fcTier = title.foundersCutVerdict.tier
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    val fcShape = RoundedCornerShape(6.dp)
                    Row(
                        modifier = Modifier
                            .clip(fcShape)
                            .background(fcTier.scoreBadgeFill, fcShape)
                            .then(
                                if (fcTier == VerdictTier.PREMIUM) {
                                    Modifier.border(0.8.dp, fcTier.badgeBorder, fcShape)
                                } else {
                                    Modifier
                                }
                            )
                            .padding(horizontal = 7.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.WorkspacePremium,
                            contentDescription = "The Founder's Cut",
                            tint = fcTier.scoreBadgeText,
                            modifier = Modifier.size(11.dp)
                        )
                        Text(
                            text = CineScoring.format(title.foundersCutScore),
                            color = fcTier.scoreBadgeText,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Black
                        )
                    }

                    val roomScore = title.roomScore
                    val roomVerdict = title.roomVerdict
                    if (roomScore != null && roomVerdict != null) {
                        val rvShape = RoundedCornerShape(6.dp)
                        Row(
                            modifier = Modifier
                                .clip(rvShape)
                                .background(roomVerdict.tier.badgeBackground, rvShape)
                                .border(0.8.dp, roomVerdict.tier.badgeBorder, rvShape)
                                .padding(horizontal = 7.dp, vertical = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Groups,
                                contentDescription = "The Room",
                                tint = roomVerdict.tier.badgeForeground,
                                modifier = Modifier.size(11.dp)
                            )
                            Text(
                                text = CineScoring.format(roomScore),
                                color = roomVerdict.tier.badgeForeground,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    } else {
                        Text(
                            text = "No Room score",
                            color = Color.White.copy(alpha = 0.38f),
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }

                // Centered 5-Tier Verdict Pill
                val tagShape = RoundedCornerShape(8.dp)
                Text(
                    text = title.foundersCutVerdict.shortTag,
                    color = fcTier.badgeForeground,
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(tagShape)
                        .background(fcTier.badgeBackground, tagShape)
                        .border(0.9.dp, fcTier.badgeBorder, tagShape)
                        .padding(horizontal = 6.dp, vertical = 5.dp)
                )
            }
        }
    }
}
