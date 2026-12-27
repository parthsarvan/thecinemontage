package com.thecinemontage.android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.data.AuthSheetMode
import com.thecinemontage.android.models.CineScoring
import com.thecinemontage.android.models.MediaType
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.QuickActionsMenuButton
import com.thecinemontage.android.ui.theme.cinemaCard
import com.thecinemontage.android.ui.theme.cinemaGlassPill

private sealed interface CompareStatus {
    data class Yes(val note: String? = null) : CompareStatus
    data class Partial(val label: String) : CompareStatus
    data object No : CompareStatus
}

private data class CompareRow(val feature: String, val cm: CompareStatus, val others: List<CompareStatus>)

@Composable
fun WhyCineMontageScreen(
    appState: AppState,
    onBack: (() -> Unit)? = null,
    onOpenWrapped: () -> Unit,
    onOpenFounders: () -> Unit,
) {
    var selectedIndian by remember { mutableStateOf(false) }

    val platforms = if (!selectedIndian) {
        listOf("IMDb", "Rotten Tom.", "IGN", "Letterboxd", "Trakt")
    } else {
        listOf("Moctale", "TOI", "Indian Exp.", "Bollywood H.")
    }

    val rows = remember(selectedIndian) {
        if (!selectedIndian) {
            listOf(
                CompareRow("100% Ad-Free (Free)", CompareStatus.Yes("Free"), listOf(CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.Partial("Pro"), CompareStatus.Partial("VIP"))),
                CompareRow("Movies & TV Together", CompareStatus.Yes(), listOf(CompareStatus.Yes(), CompareStatus.Yes(), CompareStatus.Yes(), CompareStatus.Partial("Movies"), CompareStatus.Yes())),
                CompareRow("IMAX / Theater / Couch Scale", CompareStatus.Yes("21-pt"), listOf(CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.No)),
                CompareRow("3 Scores (Founder + Critics + Room)", CompareStatus.Yes("3-Tier"), listOf(CompareStatus.Partial("1 Score"), CompareStatus.Partial("2 Scores"), CompareStatus.Partial("1 Score"), CompareStatus.Partial("Room"), CompareStatus.Partial("Room"))),
                CompareRow("Per-Season TV Ratings", CompareStatus.Yes(), listOf(CompareStatus.No, CompareStatus.Partial("Partial"), CompareStatus.Partial("Articles"), CompareStatus.No, CompareStatus.Yes())),
                CompareRow("Tonight's Pick Finder", CompareStatus.Yes(), listOf(CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.Partial("Pro"), CompareStatus.Partial("VIP"))),
                CompareRow("Zero-Spoiler Push Alerts", CompareStatus.Yes(), listOf(CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.Partial("Air Dates"))),
                CompareRow("Taste Match % & Block", CompareStatus.Yes(), listOf(CompareStatus.No, CompareStatus.Partial("Follow"), CompareStatus.No, CompareStatus.Partial("No %"), CompareStatus.Partial("Follow"))),
                CompareRow("1-Tap Story Verdict Cards", CompareStatus.Yes(), listOf(CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.No)),
                CompareRow("Watch Diary + Free Wrapped", CompareStatus.Yes("Free"), listOf(CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.Partial("Diary"), CompareStatus.Partial("VIP"))),
            )
        } else {
            listOf(
                CompareRow("100% Ad-Free & Zero Pop-Ups", CompareStatus.Yes("Zero Ads"), listOf(CompareStatus.Yes("Clean"), CompareStatus.No, CompareStatus.No, CompareStatus.No)),
                CompareRow("Actionable Where-to-Watch Scale", CompareStatus.Yes("21-pt"), listOf(CompareStatus.Partial("Tags"), CompareStatus.No, CompareStatus.No, CompareStatus.No)),
                CompareRow("Hollywood + Bollywood + South + K/J", CompareStatus.Yes(), listOf(CompareStatus.Yes(), CompareStatus.Partial("Articles"), CompareStatus.Partial("Articles"), CompareStatus.Partial("Bollywood"))),
                CompareRow("3 Scores (Founder + Critics + Room)", CompareStatus.Yes("3-Tier"), listOf(CompareStatus.Partial("Room"), CompareStatus.Partial("Editorial"), CompareStatus.Partial("Editorial"), CompareStatus.Partial("Editorial"))),
                CompareRow("10-Second Tonight's Pick", CompareStatus.Yes(), listOf(CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.No)),
                CompareRow("Zero-Spoiler Native Push Alerts", CompareStatus.Yes(), listOf(CompareStatus.No, CompareStatus.Partial("News"), CompareStatus.Partial("News"), CompareStatus.No)),
                CompareRow("Taste Match % + Follow & Block", CompareStatus.Yes(), listOf(CompareStatus.Partial("Clubs"), CompareStatus.No, CompareStatus.No, CompareStatus.No)),
                CompareRow("1-Tap HD Story Verdict Cards", CompareStatus.Yes(), listOf(CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.No)),
                CompareRow("Watch Diary + Free Wrapped", CompareStatus.Yes(), listOf(CompareStatus.No, CompareStatus.No, CompareStatus.No, CompareStatus.No)),
            )
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CinemaTheme.Background)
            .statusBarsPadding()
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (onBack != null) {
                    Box(
                        modifier = Modifier.size(38.dp).cinemaGlassPill().clickable { onBack() },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = CinemaTheme.TextPrimary)
                    }
                }
                Text(
                    text = "Why CineMontage",
                    color = CinemaTheme.TextPrimary,
                    fontSize = if (onBack == null) 28.sp else 19.sp,
                    fontWeight = FontWeight.Black
                )
            }
            QuickActionsMenuButton(
                appState = appState,
                onOpenWrapped = onOpenWrapped
            )
        }

        LazyColumn(
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            // Hero
            item {
                Column(
                    modifier = Modifier.fillMaxWidth().cinemaCard(cornerRadius = 22.dp, accentBorder = CinemaTheme.Gold).padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = "100% AD-FREE • ZERO TRACKERS • ZERO PAYWALLS",
                        color = CinemaTheme.GoldText,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(CinemaTheme.Gold.copy(alpha = 0.16f))
                            .padding(horizontal = 12.dp, vertical = 5.dp)
                    )
                    Text(
                        text = "Built for Cinema.\nNot Ad Networks.",
                        color = CinemaTheme.TextPrimary,
                        fontSize = 27.sp,
                        lineHeight = 32.sp,
                        fontWeight = FontWeight.Black,
                        textAlign = TextAlign.Center
                    )
                    Text(
                        text = "Instead of pop-ups and vague percentages, theCineMontage tells you honestly whether a title deserves IMAX, a regular theater, your couch, or a hard pass.",
                        color = CinemaTheme.TextSecondary,
                        fontSize = 13.5.sp,
                        lineHeight = 19.sp,
                        textAlign = TextAlign.Center
                    )
                }
            }

            // Comparison Table
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("How theCineMontage Stacks Up", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.Black)

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(CircleShape)
                            .background(CinemaTheme.Surface)
                            .border(1.dp, CinemaTheme.SubtleBorder, CircleShape)
                            .padding(4.dp)
                    ) {
                        listOf(false to "Global (5)", true to "Indian (4)").forEach { (isInd, label) ->
                            val active = selectedIndian == isInd
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(CircleShape)
                                    .background(if (active) CinemaTheme.Gold else Color.Transparent)
                                    .clickable { selectedIndian = isInd }
                                    .padding(vertical = 8.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(label, color = if (active) Color.Black else CinemaTheme.TextSecondary, fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .clip(RoundedCornerShape(16.dp))
                            .background(CinemaTheme.Surface)
                            .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(16.dp))
                    ) {
                        Column {
                            Row(modifier = Modifier.background(CinemaTheme.Elevated), verticalAlignment = Alignment.CenterVertically) {
                                Text("FEATURE", color = CinemaTheme.TextMuted, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.width(154.dp).padding(12.dp))
                                Text("CineMontage", color = CinemaTheme.GoldText, fontSize = 11.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center, modifier = Modifier.width(86.dp).background(CinemaTheme.Gold.copy(alpha = 0.14f)).padding(vertical = 12.dp))
                                platforms.forEach { name ->
                                    Text(name, color = CinemaTheme.TextSecondary, fontSize = 10.5.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.width(76.dp).padding(vertical = 12.dp))
                                }
                            }
                            rows.forEach { row ->
                                HorizontalDivider(color = CinemaTheme.SubtleBorder)
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(row.feature, color = CinemaTheme.TextPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, modifier = Modifier.width(154.dp).padding(horizontal = 12.dp, vertical = 10.dp))
                                    CompareCell(row.cm, highlight = true, modifier = Modifier.width(86.dp).background(CinemaTheme.Gold.copy(alpha = 0.08f)).padding(vertical = 10.dp))
                                    row.others.forEach { st ->
                                        CompareCell(st, highlight = false, modifier = Modifier.width(76.dp).padding(vertical = 10.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // 5-Tier Scale
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("The 5-Tier Color Verdict Scale", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.Black)
                    listOf("4.0 – 5.0" to 4.5, "3.5 – 3.7" to 3.5, "3.0 – 3.3" to 3.0, "2.0 – 2.7" to 2.5, "0.0 – 1.7" to 1.0).forEach { (range, score) ->
                        val mv = CineScoring.verdict(score, MediaType.MOVIE)
                        val tv = CineScoring.verdict(score, MediaType.TV_SERIES)
                        Column(
                            modifier = Modifier.fillMaxWidth().cinemaCard(cornerRadius = 15.dp, accentBorder = mv.tier.badgeBorder).padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(
                                    text = range,
                                    color = mv.tier.scoreBadgeText,
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Black,
                                    modifier = Modifier.clip(RoundedCornerShape(7.dp)).background(mv.tier.scoreBadgeFill).padding(horizontal = 9.dp, vertical = 3.dp)
                                )
                                Text(mv.shortTag.uppercase(), color = mv.tier.accentColor, fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                            }
                            Text("Movie: ${mv.message}", color = CinemaTheme.TextPrimary, fontSize = 12.sp)
                            Text("Series: ${tv.message}", color = CinemaTheme.TextSecondary, fontSize = 12.sp)
                        }
                    }
                }
            }

            // Bottom CTA
            item {
                Column(
                    modifier = Modifier.fillMaxWidth().cinemaCard(cornerRadius = 20.dp, accentBorder = CinemaTheme.Gold).padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text("Ready to Ditch Pop-Ups Forever?", color = CinemaTheme.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Black)
                    Text("Join The Room with Google or Email — completely free, forever ad-free across Web, iOS & Android.", color = CinemaTheme.TextSecondary, fontSize = 13.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(
                            onClick = {
                                if (appState.user == null) appState.presentAuth(AuthSheetMode.REGISTER) else onOpenWrapped()
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.Gold, contentColor = Color.Black),
                            shape = CircleShape,
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (appState.user == null) "Join Free" else "My Wrapped", fontWeight = FontWeight.Black)
                        }
                        OutlinedButton(onClick = onOpenFounders, shape = CircleShape, modifier = Modifier.weight(1f)) {
                            Text("The Founders", color = CinemaTheme.TextPrimary, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CompareCell(status: CompareStatus, highlight: Boolean, modifier: Modifier = Modifier) {
    Column(modifier = modifier, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        when (status) {
            is CompareStatus.Yes -> {
                Icon(Icons.Filled.CheckCircle, contentDescription = "Yes", tint = CinemaTheme.EmeraldText, modifier = Modifier.size(16.dp))
                status.note?.let { Text(it, color = if (highlight) CinemaTheme.GoldText else CinemaTheme.TextMuted, fontSize = 9.sp, fontWeight = FontWeight.ExtraBold) }
            }
            is CompareStatus.Partial -> {
                Icon(Icons.Filled.RemoveCircle, contentDescription = "Partial", tint = CinemaTheme.TextMuted, modifier = Modifier.size(15.dp))
                Text(status.label, color = CinemaTheme.TextMuted, fontSize = 9.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
            }
            CompareStatus.No -> {
                Icon(Icons.Filled.Cancel, contentDescription = "No", tint = CinemaTheme.DangerRed, modifier = Modifier.size(15.dp))
            }
        }
    }
}
