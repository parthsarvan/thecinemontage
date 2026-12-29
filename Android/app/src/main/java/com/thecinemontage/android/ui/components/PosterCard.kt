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
    highlightCritics: Boolean = false,
) {
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val isCriticHighlight = highlightCritics && title.criticScore != null && title.criticVerdict != null
    val inWatchlist = appState.watchlistIds.contains(title.id)
    val isNotifying = appState.notifyingIds.contains(title.id)
    val providers = title.watchProvidersList
    val primaryProvider = providers.firstOrNull()
    val extraProviderCount = (providers.size - 1).coerceAtLeast(0)

    // Parse returning-season Coming Soon titles ("S24 · Super Wings") for crisp S# badge + clean title
    val returningSeason: Pair<String, String>? = if (title.isUpcomingRelease && title.title.startsWith("S")) {
        val sepIdx = title.title.indexOf(" · ")
        if (sepIdx > 1) {
            val num = title.title.substring(1, sepIdx)
            val rest = title.title.substring(sepIdx + 3)
            if (num.isNotEmpty() && num.all { it.isDigit() } && rest.isNotEmpty()) num to rest else null
        } else {
            null
        }
    } else {
        null
    }
    val displayTitle = returningSeason?.second ?: title.title

    val cardShape = RoundedCornerShape(16.dp)
    val borderColor = when {
        title.isUpcomingRelease -> CinemaTheme.GoldText.copy(alpha = 0.35f)
        isCriticHighlight -> CinemaTheme.PurpleAccent.copy(alpha = 0.45f)
        else -> CinemaTheme.SubtleBorder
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
                if (returningSeason != null) {
                    Row(
                        modifier = Modifier.weight(1f),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Text(
                            text = "TV •",
                            color = CinemaTheme.TextMuted,
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1
                        )
                        Text(
                            text = "S${returningSeason.first}",
                            color = CinemaTheme.GoldText,
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.Black,
                            maxLines = 1
                        )
                        Text(
                            text = "• ${title.formattedReleaseBadge.uppercase()}",
                            color = CinemaTheme.TextMuted,
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                } else {
                    Text(
                        text = "${title.type.shortName} • ${title.formattedReleaseBadge.uppercase()}",
                        color = CinemaTheme.TextMuted,
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                }
                Spacer(Modifier.width(4.dp))
                Text(
                    text = title.language,
                    color = CinemaTheme.TextMuted.copy(alpha = 0.75f),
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
                    text = displayTitle,
                    color = CinemaTheme.TextPrimary,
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
                        tint = if (inWatchlist) CinemaTheme.HeartRed else CinemaTheme.TextMuted,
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
                                if (primaryProvider.isTheater) CinemaTheme.Gold.copy(alpha = 0.14f)
                                else CinemaTheme.SubtleFill,
                                pillShape
                            )
                            .border(
                                0.7.dp,
                                if (primaryProvider.isTheater) CinemaTheme.GoldText.copy(alpha = 0.35f)
                                else CinemaTheme.SubtleBorder,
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
                                tint = CinemaTheme.GoldText,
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
                                tint = CinemaTheme.TextSecondary,
                                modifier = Modifier.size(11.dp)
                            )
                        }
                        Text(
                            text = primaryProvider.name,
                            color = if (primaryProvider.isTheater) CinemaTheme.GoldText else CinemaTheme.TextSecondary,
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    if (extraProviderCount > 0) {
                        Text(
                            text = "+$extraProviderCount",
                            color = CinemaTheme.TextMuted,
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(CinemaTheme.SubtleFill)
                                .border(0.7.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(6.dp))
                                .padding(horizontal = 5.dp, vertical = 3.dp)
                        )
                    }
                }
            }

            if (title.isUpcomingRelease) {
                // Coming Soon Countdown Badge (+ Early Approved Critics pill if reviewed)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(CinemaTheme.Gold.copy(alpha = 0.14f))
                            .border(0.8.dp, CinemaTheme.GoldText.copy(alpha = 0.34f), RoundedCornerShape(6.dp))
                            .padding(horizontal = 7.dp, vertical = 3.5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Schedule,
                            contentDescription = null,
                            tint = CinemaTheme.GoldText,
                            modifier = Modifier.size(11.dp)
                        )
                        Text(
                            text = title.countdownBadge,
                            color = CinemaTheme.GoldText,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    val earlyCritic = title.criticScore
                    if (earlyCritic != null && title.criticCount > 0) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(CinemaTheme.PurpleAccent.copy(alpha = 0.16f))
                                .border(0.8.dp, CinemaTheme.PurpleAccent.copy(alpha = 0.42f), RoundedCornerShape(6.dp))
                                .padding(horizontal = 6.dp, vertical = 3.5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Star,
                                contentDescription = null,
                                tint = CinemaTheme.PurpleAccent,
                                modifier = Modifier.size(10.dp)
                            )
                            Text(
                                text = CineScoring.format(earlyCritic),
                                color = CinemaTheme.PurpleAccent,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black
                            )
                        }
                    }
                }

                // Direct Notify Me / Notification Set Toggle
                val btnShape = RoundedCornerShape(8.dp)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(btnShape)
                        .background(if (isNotifying) CinemaTheme.Gold else CinemaTheme.Gold.copy(alpha = 0.14f), btnShape)
                        .border(
                            0.8.dp,
                            CinemaTheme.GoldText.copy(alpha = if (isNotifying) 1f else 0.42f),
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
                        tint = if (isNotifying) Color.Black else CinemaTheme.GoldText,
                        modifier = Modifier.size(12.dp)
                    )
                    Spacer(Modifier.width(4.dp))
                    Text(
                        text = if (isNotifying) "Notification Set ✓" else "Notify Me",
                        color = if (isNotifying) Color.Black else CinemaTheme.GoldText,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            } else {
                // 3-Pillar Scores Row: Founder's Cut · ★ Critics · 👥 The Room (1/3 · 1/3 · 1/3 matching iOS)
                val fcTier = title.foundersCutVerdict.tier
                val criticScore = title.criticScore
                val criticVerdict = title.criticVerdict
                val roomScore = title.roomScore
                val roomVerdict = title.roomVerdict

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    // 1. Founder's Cut
                    val fcShape = RoundedCornerShape(6.dp)
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .clip(fcShape)
                            .background(if (isCriticHighlight) fcTier.badgeBackground else fcTier.scoreBadgeFill, fcShape)
                            .then(
                                if (isCriticHighlight || fcTier == VerdictTier.PREMIUM) {
                                    Modifier.border(0.8.dp, fcTier.badgeBorder, fcShape)
                                } else {
                                    Modifier
                                }
                            )
                            .padding(horizontal = 3.dp, vertical = 3.5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterHorizontally)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.WorkspacePremium,
                            contentDescription = "The Founder's Cut",
                            tint = if (isCriticHighlight) fcTier.badgeForeground else fcTier.scoreBadgeText,
                            modifier = Modifier.size(10.dp)
                        )
                        Text(
                            text = CineScoring.format(title.foundersCutScore),
                            color = if (isCriticHighlight) fcTier.badgeForeground else fcTier.scoreBadgeText,
                            fontSize = 11.sp,
                            fontWeight = if (isCriticHighlight) FontWeight.Bold else FontWeight.Black,
                            maxLines = 1,
                            softWrap = false
                        )
                    }

                    // 2. Approved Critics (★)
                    val crShape = RoundedCornerShape(6.dp)
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .clip(crShape)
                            .background(
                                if (isCriticHighlight) CinemaTheme.PurpleAccent
                                else criticVerdict?.tier?.badgeBackground ?: CinemaTheme.PurpleAccent.copy(alpha = 0.12f),
                                crShape
                            )
                            .border(
                                0.8.dp,
                                if (isCriticHighlight) CinemaTheme.PurpleAccent
                                else criticVerdict?.tier?.badgeBorder ?: CinemaTheme.PurpleAccent.copy(alpha = 0.34f),
                                crShape
                            )
                            .padding(horizontal = 3.dp, vertical = 3.5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterHorizontally)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Star,
                            contentDescription = "Approved Critics",
                            tint = if (isCriticHighlight) Color.White else (criticVerdict?.tier?.badgeForeground ?: CinemaTheme.PurpleAccent),
                            modifier = Modifier.size(9.5.dp)
                        )
                        Text(
                            text = criticScore?.let(CineScoring::format) ?: "—",
                            color = if (isCriticHighlight) Color.White else (criticVerdict?.tier?.badgeForeground ?: CinemaTheme.PurpleAccent),
                            fontSize = 11.sp,
                            fontWeight = if (isCriticHighlight) FontWeight.Black else FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false
                        )
                    }

                    // 3. The Room (👥)
                    val rvShape = RoundedCornerShape(6.dp)
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .clip(rvShape)
                            .background(
                                roomVerdict?.tier?.badgeBackground ?: CinemaTheme.SubtleFill,
                                rvShape
                            )
                            .border(
                                0.8.dp,
                                roomVerdict?.tier?.badgeBorder ?: CinemaTheme.SubtleBorder,
                                rvShape
                            )
                            .padding(horizontal = 3.dp, vertical = 3.5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterHorizontally)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Groups,
                            contentDescription = "The Room",
                            tint = roomVerdict?.tier?.badgeForeground ?: CinemaTheme.TextMuted,
                            modifier = Modifier.size(10.dp)
                        )
                        Text(
                            text = roomScore?.let(CineScoring::format) ?: "—",
                            color = roomVerdict?.tier?.badgeForeground ?: CinemaTheme.TextMuted,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }

                // Centered 5-Tier Verdict Pill
                val tagShape = RoundedCornerShape(8.dp)
                if (isCriticHighlight && criticVerdict != null) {
                    Text(
                        text = "★ ${criticVerdict.shortTag}",
                        color = CinemaTheme.PurpleAccent,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.Bold,
                        textAlign = TextAlign.Center,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(tagShape)
                            .background(CinemaTheme.PurpleAccent.copy(alpha = 0.16f), tagShape)
                            .border(0.9.dp, CinemaTheme.PurpleAccent.copy(alpha = 0.45f), tagShape)
                            .padding(horizontal = 6.dp, vertical = 5.dp)
                    )
                } else {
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
}
