package com.thecinemontage.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.models.CineScoring
import com.thecinemontage.android.models.MediaType
import com.thecinemontage.android.models.VerdictTier
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.rememberIsExpandedScreen
import kotlin.math.abs
import kotlin.math.roundToInt

@Composable
fun SteppedScorePicker(
    selectedScore: Double,
    onScoreChange: (Double) -> Unit,
    mediaType: MediaType,
    modifier: Modifier = Modifier,
) {
    val haptics = LocalHapticFeedback.current
    val scale = CineScoring.steppedScale
    val currentIndex = scale.indexOfFirst { abs(it - selectedScore) < 1e-6 }.takeIf { it >= 0 } ?: 14
    val verdict = CineScoring.verdict(selectedScore, mediaType)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(CinemaTheme.Background)
            .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(16.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "YOUR ROOM SCORE",
                color = Color.White.copy(alpha = 0.55f),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold
            )
            Row(verticalAlignment = Alignment.Bottom) {
                Text(
                    text = CineScoring.format(selectedScore),
                    color = Color.White,
                    fontSize = 28.sp,
                    fontWeight = FontWeight.Black
                )
                Spacer(Modifier.width(4.dp))
                Text(
                    text = "/ 5",
                    color = Color.White.copy(alpha = 0.45f),
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(bottom = 3.dp)
                )
            }
        }

        Slider(
            value = currentIndex.toFloat(),
            onValueChange = { raw ->
                val idx = raw.roundToInt().coerceIn(0, scale.lastIndex)
                val next = scale[idx]
                if (abs(next - selectedScore) > 1e-6) {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onScoreChange(next)
                }
            },
            valueRange = 0f..scale.lastIndex.toFloat(),
            steps = scale.size - 2,
            colors = SliderDefaults.colors(
                thumbColor = verdict.tier.barFill,
                activeTrackColor = verdict.tier.barFill,
                inactiveTrackColor = Color.White.copy(alpha = 0.14f)
            )
        )

        // 21 Exact Stepped Scale Pills: 7 columns (3 full rows!) on Foldables/Tablets, 5 on Phones
        val isWide = rememberIsExpandedScreen()
        val columnCount = if (isWide) 7 else 5
        val rows = scale.chunked(columnCount)
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            rows.forEach { rowItems ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    rowItems.forEach { step ->
                        val isSelected = abs(step - selectedScore) < 1e-6
                        val stepTier = CineScoring.verdict(step, mediaType).tier
                        val pillShape = RoundedCornerShape(8.dp)
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(pillShape)
                                .background(
                                    if (isSelected) stepTier.scoreBadgeFill else Color.White.copy(alpha = 0.07f),
                                    pillShape
                                )
                                .then(
                                    if (isSelected && stepTier == VerdictTier.PREMIUM) {
                                        Modifier.border(1.dp, stepTier.badgeBorder, pillShape)
                                    } else {
                                        Modifier
                                    }
                                )
                                .clickable {
                                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    onScoreChange(step)
                                }
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = CineScoring.format(step),
                                color = if (isSelected) stepTier.scoreBadgeText else Color.White.copy(alpha = 0.85f),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                    // Pad final row cleanly so pills stay aligned
                    repeat(columnCount - rowItems.size) {
                        Spacer(Modifier.weight(1f))
                    }
                }
            }
        }

        // Live 5-Tier Verdict Preview Banner
        val bannerShape = RoundedCornerShape(12.dp)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(bannerShape)
                .background(verdict.tier.badgeBackground, bannerShape)
                .border(1.dp, verdict.tier.badgeBorder, bannerShape)
                .padding(11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = verdict.message,
                color = verdict.tier.badgeForeground,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f)
            )
            Spacer(Modifier.width(8.dp))
            Text(
                text = verdict.shortTag.uppercase(),
                color = verdict.tier.badgeForeground,
                fontSize = 9.5.sp,
                fontWeight = FontWeight.Black,
                modifier = Modifier
                    .clip(CircleShape)
                    .background(Color.Black.copy(alpha = 0.32f))
                    .padding(horizontal = 8.dp, vertical = 3.dp)
            )
        }
    }
}
