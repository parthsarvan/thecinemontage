package com.thecinemontage.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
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
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.models.*
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.CriticBadge
import com.thecinemontage.android.ui.theme.UserAvatar
import com.thecinemontage.android.ui.theme.VerifiedBadge
import com.thecinemontage.android.ui.theme.cinemaCard

data class ParsedEditorialReview(
    val headline: String?,
    val deck: String?,
    val bodyParagraphs: List<String>,
    val whatWorks: String?,
    val whatDoesnt: String?,
    val finalCall: String?,
) {
    val excerpt: String
        get() = if (!deck.isNullOrBlank()) deck else bodyParagraphs.firstOrNull().orEmpty()

    companion object {
        private val knownScaleTaglines = setOf(
            "Go All Out — IMAX, Dolby, 3D or 4DX Only",
            "Grab Your Popcorn — Built for the Big Screen",
            "Theater or Couch — Works Great Either Way",
            "Skip the Ticket — Save It for Couch Night",
            "Hard Pass — Protect Your Two Hours",
            "Drop Everything — Binge in 4K on Your Biggest TV",
            "Clear Your Schedule — Big-Screen Binge Worthy",
            "Easy Weekend Watch — TV or Tablet Ready",
            "Watch Only If You're Out of Shows",
            "Leave It on the Shelf — Total Skip",
        )

        private val scorePrefixRegex = Regex("""^\d+(?:\.\d+)?\s*/\s*5\s*[—–\-:]\s*""")

        fun safeFinalCall(rawFinalCall: String?, liveVerdictMessage: String): String {
            val raw = rawFinalCall?.trim().orEmpty()
            if (raw.isEmpty()) return liveVerdictMessage
            val cleaned = raw.replace(scorePrefixRegex, "").trim()
            if (cleaned.isEmpty() || knownScaleTaglines.contains(cleaned)) {
                return liveVerdictMessage
            }
            return cleaned
        }

        fun parse(raw: String): ParsedEditorialReview {
            val lines = raw
                .replace("\r\n", "\n")
                .split("\n")
                .map { it.trim() }
                .filter { it.isNotEmpty() }

            if (lines.isEmpty()) {
                return ParsedEditorialReview(null, null, emptyList(), null, null, null)
            }

            val bodyLines = mutableListOf<String>()
            val verdictLines = mutableListOf<String>()
            var inVerdict = false

            for (line in lines) {
                val lower = line.lowercase()
                if (!inVerdict && (
                        (lower.contains("verdict") && line.length < 60) ||
                            lower.startsWith("• what works") ||
                            lower.startsWith("- what works") ||
                            lower.startsWith("what works:")
                        )
                ) {
                    inVerdict = true
                    if (lower.contains("verdict") && !lower.contains("what works")) {
                        continue
                    }
                }
                if (inVerdict) verdictLines.add(line) else bodyLines.add(line)
            }

            val paragraphs = bodyLines.toMutableList()
            var headline: String? = null
            var deck: String? = null

            val first = paragraphs.firstOrNull()
            if (first != null && paragraphs.size >= 2 && first.length <= 130 && !first.endsWith(".")) {
                headline = paragraphs.removeAt(0)
                val second = paragraphs.firstOrNull()
                if (second != null && paragraphs.size >= 2 && second.length <= 200) {
                    deck = paragraphs.removeAt(0)
                }
            }

            var whatWorks: String? = null
            var whatDoesnt: String? = null
            var finalCall: String? = null

            for (vLine in verdictLines) {
                val cleaned = vLine.trimStart('•', '-', '*', ' ').trim()
                val lower = cleaned.lowercase()
                when {
                    lower.startsWith("what works:") -> {
                        whatWorks = cleaned.substringAfter(":").trim()
                    }
                    lower.startsWith("what doesn't:") || lower.startsWith("what doesn’t:") -> {
                        whatDoesnt = cleaned.substringAfter(":").trim()
                    }
                    lower.startsWith("final call:") || lower.startsWith("final rating:") -> {
                        finalCall = cleaned.substringAfter(":").trim()
                    }
                    else -> paragraphs.add(vLine)
                }
            }

            return ParsedEditorialReview(
                headline = headline,
                deck = deck,
                bodyParagraphs = paragraphs,
                whatWorks = whatWorks,
                whatDoesnt = whatDoesnt,
                finalCall = finalCall
            )
        }
    }
}

@Composable
fun FoundersCutPreviewCard(
    title: PublicTitleDTO,
    reviewText: String,
    onReadFull: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val parsed = remember(reviewText) { ParsedEditorialReview.parse(reviewText) }
    val fcTier = title.foundersCutVerdict.tier

    Column(
        modifier = modifier
            .fillMaxWidth()
            .cinemaCard(cornerRadius = 20.dp, accentBorder = CinemaTheme.Gold)
            .clickable { onReadFull() }
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            AsyncImage(
                model = "https://thecinemontage.com/images/founders-sarvan-brothers.jpg",
                contentDescription = "The Sarvan Brothers",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(CinemaTheme.Elevated)
                    .border(1.dp, CinemaTheme.Gold.copy(alpha = 0.55f), RoundedCornerShape(12.dp))
            )

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.WorkspacePremium,
                        contentDescription = null,
                        tint = CinemaTheme.GoldText,
                        modifier = Modifier.size(13.dp)
                    )
                    Text(
                        text = if (title.isMultiSeasonSeries) "OVERALL SERIES VERDICT" else "THE FOUNDER'S CUT",
                        color = CinemaTheme.GoldText,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Text(
                    text = if (title.isMultiSeasonSeries) "The Sarvan Brothers • All seasons" else "The Sarvan Brothers • 1 min read",
                    color = CinemaTheme.TextMuted,
                    fontSize = 11.5.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(fcTier.scoreBadgeFill),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = CineScoring.format(title.foundersCutScore),
                    color = fcTier.scoreBadgeText,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Black
                )
            }
        }

        if (!parsed.headline.isNullOrBlank()) {
            Text(
                text = parsed.headline,
                color = CinemaTheme.TextPrimary,
                fontSize = 17.sp,
                lineHeight = 22.sp,
                fontWeight = FontWeight.Black
            )
        }

        if (parsed.excerpt.isNotBlank()) {
            Text(
                text = parsed.excerpt,
                color = CinemaTheme.TextSecondary,
                fontSize = 13.5.sp,
                lineHeight = 19.sp,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis
            )
        }

        HorizontalDivider(color = CinemaTheme.SubtleBorder)

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = title.foundersCutVerdict.shortTag,
                color = fcTier.accentColor,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f).padding(end = 10.dp)
            )

            Row(
                modifier = Modifier
                    .clip(CircleShape)
                    .background(CinemaTheme.Gold.copy(alpha = 0.16f))
                    .border(0.9.dp, CinemaTheme.GoldText.copy(alpha = 0.42f), CircleShape)
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = "Read Full Review",
                    color = CinemaTheme.GoldText,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.ExtraBold
                )
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                    contentDescription = null,
                    tint = CinemaTheme.GoldText,
                    modifier = Modifier.size(12.dp)
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FoundersCutReaderSheet(
    title: PublicTitleDTO,
    reviewText: String,
    onDismiss: () -> Unit,
) {
    val parsed = remember(reviewText) { ParsedEditorialReview.parse(reviewText) }
    val fcTier = title.foundersCutVerdict.tier
    val safeCall = ParsedEditorialReview.safeFinalCall(parsed.finalCall, title.foundersCutVerdict.message)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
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
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                AsyncImage(
                    model = "https://thecinemontage.com/images/founders-sarvan-brothers.jpg",
                    contentDescription = "The Sarvan Brothers",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(42.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(CinemaTheme.Elevated)
                        .border(1.dp, CinemaTheme.Gold.copy(alpha = 0.55f), RoundedCornerShape(12.dp))
                )

                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = if (title.isMultiSeasonSeries) {
                            "THE FOUNDER'S CUT • OVERALL SERIES • ${title.title.uppercase()}"
                        } else {
                            "THE FOUNDER'S CUT • ${title.title.uppercase()}"
                        },
                        color = CinemaTheme.GoldText,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "The Sarvan Brothers • 1 min read",
                        color = CinemaTheme.TextMuted,
                        fontSize = 12.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Text(
                    text = "${CineScoring.format(title.foundersCutScore)} / 5",
                    color = fcTier.scoreBadgeText,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Black,
                    modifier = Modifier
                        .clip(RoundedCornerShape(9.dp))
                        .background(fcTier.scoreBadgeFill)
                        .padding(horizontal = 10.dp, vertical = 5.dp)
                )

                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = "Close", tint = CinemaTheme.TextSecondary)
                }
            }

            HorizontalDivider(color = CinemaTheme.SubtleBorder)

            if (!parsed.headline.isNullOrBlank()) {
                Text(
                    text = parsed.headline,
                    color = CinemaTheme.TextPrimary,
                    fontSize = 24.sp,
                    lineHeight = 30.sp,
                    fontWeight = FontWeight.Black
                )
            }

            if (!parsed.deck.isNullOrBlank()) {
                Text(
                    text = parsed.deck,
                    color = CinemaTheme.TextPrimary.copy(alpha = 0.90f),
                    fontSize = 15.5.sp,
                    lineHeight = 23.sp,
                    fontWeight = FontWeight.Medium
                )
            }

            parsed.bodyParagraphs.forEach { para ->
                Text(
                    text = para,
                    color = CinemaTheme.TextSecondary,
                    fontSize = 15.sp,
                    lineHeight = 23.sp
                )
            }

            // Unified Verdict Box
            VerdictSummaryBox(
                heading = if (title.isMultiSeasonSeries) {
                    "THE FOUNDER'S CUT VERDICT — ${title.title.uppercase()} (OVERALL SERIES)"
                } else {
                    "THE FOUNDER'S CUT VERDICT — ${title.title.uppercase()}"
                },
                score = title.foundersCutScore,
                verdict = title.foundersCutVerdict,
                whatWorks = parsed.whatWorks,
                whatDoesnt = parsed.whatDoesnt,
                finalCall = safeCall
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SeasonReviewReaderSheet(
    showTitle: String,
    seasons: List<SeasonGuideDTO>,
    initialSeasonNumber: Int,
    isCriticUser: Boolean = false,
    onRateSeason: ((Int) -> Unit)? = null,
    onDismiss: () -> Unit,
) {
    val sorted = remember(seasons) { seasons.sortedBy { it.seasonNumber } }
    var currentIndex by remember(initialSeasonNumber, sorted) {
        mutableIntStateOf(
            sorted.indexOfFirst { it.seasonNumber == initialSeasonNumber }.coerceAtLeast(0)
        )
    }
    val season = sorted.getOrNull(currentIndex) ?: return
    val parsed = remember(season.review) {
        season.review?.takeIf { it.isNotBlank() }?.let { ParsedEditorialReview.parse(it) }
    }
    val liveVerdict = season.liveVerdict

    ModalBottomSheet(
        onDismissRequest = onDismiss,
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
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                AsyncImage(
                    model = "https://thecinemontage.com/images/founders-sarvan-brothers.jpg",
                    contentDescription = "The Sarvan Brothers",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(42.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(CinemaTheme.Elevated)
                        .border(1.dp, CinemaTheme.Gold.copy(alpha = 0.55f), RoundedCornerShape(12.dp))
                )

                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "THE FOUNDER'S CUT • ${showTitle.uppercase()} — ${season.displayName.uppercase()}",
                        color = CinemaTheme.GoldText,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    val meta = buildList {
                        if (season.episodeCount > 0) add("${season.episodeCount} episodes")
                        season.formattedAirDate?.let { add(it) }
                        if (season.isUpcomingSeason) add("Coming Soon")
                    }.joinToString(" • ")
                    Text(
                        text = meta.ifBlank { "By The Sarvan Brothers" },
                        color = CinemaTheme.TextMuted,
                        fontSize = 12.sp
                    )
                }

                if (!season.isUpcomingSeason && season.score != null && liveVerdict != null) {
                    Text(
                        text = "${CineScoring.format(season.score)} / 5",
                        color = liveVerdict.tier.scoreBadgeText,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Black,
                        modifier = Modifier
                            .clip(RoundedCornerShape(9.dp))
                            .background(liveVerdict.tier.scoreBadgeFill)
                            .padding(horizontal = 10.dp, vertical = 5.dp)
                    )
                }

                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = "Close", tint = CinemaTheme.TextSecondary)
                }
            }

            HorizontalDivider(color = CinemaTheme.SubtleBorder)

            // 3-Perspective Per-Season Consensus Strip (Critics & The Room alongside Founder's Cut)
            if (!season.isUpcomingSeason || season.calibratedCriticScore != null) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val cScore = season.calibratedCriticScore
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .background(CinemaTheme.PurpleAccent.copy(alpha = 0.10f))
                            .border(0.8.dp, CinemaTheme.PurpleAccent.copy(alpha = 0.28f), RoundedCornerShape(10.dp))
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(Icons.Filled.Star, contentDescription = null, tint = CinemaTheme.PurpleAccent, modifier = Modifier.size(13.dp))
                        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                            Text("CRITICS", color = CinemaTheme.PurpleAccent, fontSize = 9.sp, fontWeight = FontWeight.Black)
                            Text(
                                text = if (cScore != null) "${CineScoring.format(cScore)}/5 (${season.criticCount})" else "No reviews",
                                color = if (cScore != null) CinemaTheme.TextPrimary else CinemaTheme.TextMuted,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    if (!season.isUpcomingSeason) {
                        val rScore = season.calibratedRoomScore
                        Row(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(CinemaTheme.Indigo.copy(alpha = 0.10f))
                                .border(0.8.dp, CinemaTheme.Indigo.copy(alpha = 0.28f), RoundedCornerShape(10.dp))
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Filled.Groups, contentDescription = null, tint = CinemaTheme.Indigo, modifier = Modifier.size(13.dp))
                            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                Text("THE ROOM", color = CinemaTheme.Indigo, fontSize = 9.sp, fontWeight = FontWeight.Black)
                                Text(
                                    text = if (rScore != null) "${CineScoring.format(rScore)}/5 (${season.roomCount})" else "No reviews",
                                    color = if (rScore != null) CinemaTheme.TextPrimary else CinemaTheme.TextMuted,
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }
            }

            if (onRateSeason != null && (!season.isUpcomingSeason || isCriticUser)) {
                Button(
                    onClick = {
                        val target = season.seasonNumber
                        onDismiss()
                        onRateSeason(target)
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isCriticUser) CinemaTheme.PurpleAccent else CinemaTheme.Gold,
                        contentColor = if (isCriticUser) Color.White else Color.Black
                    ),
                    shape = CircleShape,
                    modifier = Modifier.fillMaxWidth().height(42.dp)
                ) {
                    Icon(
                        imageVector = if (isCriticUser) Icons.Filled.Star else Icons.Filled.AddCircle,
                        contentDescription = null,
                        modifier = Modifier.size(15.dp)
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = when {
                            season.isUpcomingSeason && isCriticUser -> "Post Early Critic Review for ${season.displayName}"
                            isCriticUser -> "Rate ${season.displayName} as Critic"
                            else -> "Rate ${season.displayName} in The Room"
                        },
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Black
                    )
                }
            }

            if (season.isUpcomingSeason) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .cinemaCard(cornerRadius = 18.dp, accentBorder = CinemaTheme.Gold)
                        .padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "${season.displayName} — Coming Soon",
                        color = CinemaTheme.TextPrimary,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Black
                    )
                    Text(
                        text = season.overview?.takeIf { it.isNotBlank() }
                            ?: "This season hasn't premiered yet. The Founder's Cut score and full review will publish once episodes drop.",
                        color = CinemaTheme.TextSecondary,
                        fontSize = 14.sp,
                        lineHeight = 20.sp
                    )
                }
            } else {
                if (parsed != null) {
                    if (!parsed.headline.isNullOrBlank()) {
                        Text(
                            text = parsed.headline,
                            color = CinemaTheme.TextPrimary,
                            fontSize = 22.sp,
                            lineHeight = 28.sp,
                            fontWeight = FontWeight.Black
                        )
                    }
                    if (!parsed.deck.isNullOrBlank()) {
                        Text(
                            text = parsed.deck,
                            color = CinemaTheme.TextPrimary.copy(alpha = 0.90f),
                            fontSize = 15.sp,
                            lineHeight = 22.sp,
                            fontWeight = FontWeight.Medium
                        )
                    }
                    parsed.bodyParagraphs.forEach { para ->
                        Text(
                            text = para,
                            color = CinemaTheme.TextSecondary,
                            fontSize = 14.5.sp,
                            lineHeight = 22.sp
                        )
                    }

                    if (season.score != null && liveVerdict != null) {
                        VerdictSummaryBox(
                            heading = "THE FOUNDER'S CUT VERDICT — ${showTitle.uppercase()} (${season.displayName.uppercase()})",
                            score = season.score,
                            verdict = liveVerdict,
                            whatWorks = parsed.whatWorks,
                            whatDoesnt = parsed.whatDoesnt,
                            finalCall = ParsedEditorialReview.safeFinalCall(parsed.finalCall, liveVerdict.message)
                        )
                    }
                } else {
                    if (!season.overview.isNullOrBlank()) {
                        Text(
                            text = "Season Synopsis",
                            color = CinemaTheme.TextPrimary,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = season.overview,
                            color = CinemaTheme.TextSecondary,
                            fontSize = 14.5.sp,
                            lineHeight = 22.sp
                        )
                    } else {
                        Text(
                            text = "Full season review coming soon.",
                            color = CinemaTheme.TextMuted,
                            fontSize = 14.sp
                        )
                    }
                    if (season.score != null && liveVerdict != null) {
                        VerdictSummaryBox(
                            heading = "SEASON VERDICT",
                            score = season.score,
                            verdict = liveVerdict,
                            whatWorks = null,
                            whatDoesnt = null,
                            finalCall = liveVerdict.message
                        )
                    }
                }
            }

            // Prev / Next Season Navigation Bar
            if (sorted.size > 1) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    OutlinedButton(
                        onClick = { if (currentIndex > 0) currentIndex -= 1 },
                        enabled = currentIndex > 0,
                        shape = CircleShape
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Prev Season", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }

                    Text(
                        text = "Season ${currentIndex + 1} of ${sorted.size}",
                        color = CinemaTheme.TextMuted,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )

                    OutlinedButton(
                        onClick = { if (currentIndex < sorted.lastIndex) currentIndex += 1 },
                        enabled = currentIndex < sorted.lastIndex,
                        shape = CircleShape
                    ) {
                        Text("Next Season", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.width(4.dp))
                        Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, modifier = Modifier.size(15.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun VerdictSummaryBox(
    heading: String,
    score: Double,
    verdict: VerdictInfo,
    whatWorks: String?,
    whatDoesnt: String?,
    finalCall: String,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .cinemaCard(cornerRadius = 18.dp, accentBorder = CinemaTheme.Gold)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(13.dp))
            Text(
                text = heading,
                color = CinemaTheme.GoldText,
                fontSize = 10.sp,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 2
            )
        }

        if (!whatWorks.isNullOrBlank()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(CinemaTheme.EmeraldText.copy(alpha = 0.10f))
                    .border(0.8.dp, CinemaTheme.EmeraldText.copy(alpha = 0.32f), RoundedCornerShape(12.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = CinemaTheme.EmeraldText, modifier = Modifier.size(14.dp))
                    Text("WHAT WORKS", color = CinemaTheme.EmeraldText, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                }
                Text(whatWorks, color = CinemaTheme.TextPrimary, fontSize = 13.sp, lineHeight = 18.sp)
            }
        }

        if (!whatDoesnt.isNullOrBlank()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(CinemaTheme.DangerFill)
                    .border(0.8.dp, CinemaTheme.DangerBorder, RoundedCornerShape(12.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Icon(Icons.Filled.Cancel, contentDescription = null, tint = CinemaTheme.DangerRed, modifier = Modifier.size(14.dp))
                    Text("WHAT DOESN'T", color = CinemaTheme.DangerRed, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                }
                Text(whatDoesnt, color = CinemaTheme.TextPrimary, fontSize = 13.sp, lineHeight = 18.sp)
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(CinemaTheme.Elevated)
                .border(0.9.dp, verdict.tier.badgeBorder, RoundedCornerShape(14.dp))
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Column(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(verdict.tier.scoreBadgeFill)
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = CineScoring.format(score),
                    color = verdict.tier.scoreBadgeText,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Black
                )
                Text(
                    text = "OUT OF 5",
                    color = verdict.tier.scoreBadgeText.copy(alpha = 0.85f),
                    fontSize = 8.sp,
                    fontWeight = FontWeight.ExtraBold
                )
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    text = "FINAL CALL • ${verdict.shortTag.uppercase()}",
                    color = verdict.tier.accentColor,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.ExtraBold
                )
                Text(
                    text = finalCall,
                    color = CinemaTheme.TextPrimary,
                    fontSize = 13.5.sp,
                    fontWeight = FontWeight.Bold,
                    lineHeight = 18.sp
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CastActorProfileSheet(
    actor: CastDetailDTO,
    title: PublicTitleDTO,
    appState: AppState,
    onDismiss: () -> Unit,
    onSelectTitle: (PublicTitleDTO) -> Unit,
) {
    var profile by remember(actor.name) { mutableStateOf<CastPersonProfileDTO?>(null) }
    var filmography by remember(actor.name) { mutableStateOf<List<PublicTitleDTO>>(emptyList()) }
    var isLoading by remember(actor.name) { mutableStateOf(true) }

    LaunchedEffect(actor.name, actor.tmdbPersonId, title.slug) {
        isLoading = true
        runCatching {
            ApiClient.fetchCastProfile(
                personId = actor.tmdbPersonId,
                name = actor.name,
                releaseDate = title.releaseDate,
                releaseYear = title.releaseYear,
                excludeSlug = title.slug
            )
        }.onSuccess { res ->
            profile = res.person
            filmography = res.alsoOnCineMontage
        }
        isLoading = false
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = CinemaTheme.Background,
        contentColor = CinemaTheme.TextPrimary,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(bottom = 32.dp)
                .navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(78.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(CinemaTheme.Elevated),
                    contentAlignment = Alignment.Center
                ) {
                    val photo = profile?.profileUrl ?: actor.profileUrl
                    if (photo != null) {
                        AsyncImage(
                            model = photo,
                            contentDescription = actor.name,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        Text(actor.initials, color = CinemaTheme.TextMuted, fontSize = 24.sp, fontWeight = FontWeight.Black)
                    }
                }

                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(
                        text = profile?.name?.ifBlank { actor.name } ?: actor.name,
                        color = CinemaTheme.TextPrimary,
                        fontSize = 21.sp,
                        fontWeight = FontWeight.Black
                    )
                    if (!actor.character.isNullOrBlank()) {
                        Text(
                            text = "as ${actor.character}",
                            color = CinemaTheme.GoldText,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    profile?.knownForDepartment?.takeIf { it.isNotBlank() }?.let { dept ->
                        Text(text = dept, color = CinemaTheme.TextMuted, fontSize = 11.5.sp)
                    }
                }

                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = "Close", tint = CinemaTheme.TextSecondary)
                }
            }

            if (isLoading) {
                Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = CinemaTheme.Gold)
                }
            } else {
                val p = profile
                if (p != null) {
                    // Age & Release Age Pills
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        p.age?.let { age ->
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .cinemaCard(cornerRadius = 14.dp)
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Text("CURRENT AGE", color = CinemaTheme.TextMuted, fontSize = 9.5.sp, fontWeight = FontWeight.ExtraBold)
                                Text(
                                    text = if (!p.deathday.isNullOrBlank()) "$age (deceased)" else "$age years old",
                                    color = CinemaTheme.TextPrimary,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Black
                                )
                            }
                        }
                        p.ageAtRelease?.let { releaseAge ->
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .cinemaCard(cornerRadius = 14.dp, accentBorder = CinemaTheme.Gold)
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Text("AGE AT ${title.releaseYear} RELEASE", color = CinemaTheme.GoldText, fontSize = 9.5.sp, fontWeight = FontWeight.ExtraBold)
                                Text(
                                    text = "$releaseAge years old",
                                    color = CinemaTheme.TextPrimary,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Black
                                )
                            }
                        }
                    }

                    // Born & Birthplace
                    val bday = CineDateUtils.formatYmd(p.birthday)
                    val place = p.placeOfBirth?.takeIf { it.isNotBlank() }
                    if (bday != null || place != null) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 20.dp)
                                .cinemaCard(cornerRadius = 14.dp)
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            bday?.let {
                                Text("Born: $it", color = CinemaTheme.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            }
                            place?.let {
                                Text("Birthplace: $it", color = CinemaTheme.TextSecondary, fontSize = 12.5.sp)
                            }
                        }
                    }

                    // Bio
                    val bio = p.biography?.trim().orEmpty()
                    if (bio.isNotEmpty()) {
                        Column(
                            modifier = Modifier.padding(horizontal = 20.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text("Biography", color = CinemaTheme.TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold)
                            Text(
                                text = bio,
                                color = CinemaTheme.TextSecondary,
                                fontSize = 13.5.sp,
                                lineHeight = 20.sp
                            )
                        }
                    }
                }

                if (filmography.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "Also on theCineMontage (${filmography.size})",
                            color = CinemaTheme.TextPrimary,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier.padding(horizontal = 20.dp)
                        )
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 20.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            items(filmography, key = { it.id }) { item ->
                                PosterCard(
                                    title = item,
                                    appState = appState,
                                    onSelect = {
                                        onDismiss()
                                        onSelectTitle(it)
                                    },
                                    fixedWidth = 156.dp
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RoomReviewReaderSheet(
    review: RoomReviewDTO,
    title: PublicTitleDTO,
    isOwn: Boolean,
    onDismiss: () -> Unit,
    onViewProfile: (String) -> Unit,
    onShareCard: (RoomReviewDTO) -> Unit,
) {
    val v = CineScoring.verdict(review.score, title.type)
    val comment = review.comment?.trim().orEmpty()

    ModalBottomSheet(
        onDismissRequest = onDismiss,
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
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                UserAvatar(
                    name = review.userName,
                    avatarUrl = review.resolvedAvatarUrl,
                    size = 44.dp,
                    isCritic = review.isApprovedCritic
                )

                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Text(
                            text = review.userName,
                            color = CinemaTheme.TextPrimary,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Black
                        )
                        if (review.isApprovedCritic) {
                            CriticBadge(iconSize = 14.dp)
                        } else if (review.isVerifiedMember) {
                            VerifiedBadge(iconSize = 14.dp)
                        }
                    }
                    val sub = if (review.isApprovedCritic) {
                        val pub = review.userCriticPublication?.trim().orEmpty()
                        if (pub.isNotEmpty()) "$pub • ${review.relativeTime}" else "Approved Critic • ${review.relativeTime}"
                    } else {
                        if (review.relativeTime.isNotEmpty()) "Posted ${review.relativeTime} • The Room" else "The Room Member"
                    }
                    Text(
                        text = sub.trimEnd(' ', '•'),
                        color = if (review.isApprovedCritic) CinemaTheme.PurpleAccent else CinemaTheme.TextMuted,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                Text(
                    text = "${CineScoring.format(review.score)} / 5",
                    color = v.tier.scoreBadgeText,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Black,
                    modifier = Modifier
                        .clip(RoundedCornerShape(9.dp))
                        .background(v.tier.scoreBadgeFill)
                        .padding(horizontal = 10.dp, vertical = 5.dp)
                )
            }

            Text(
                text = v.message,
                color = v.tier.badgeForeground,
                fontSize = 12.5.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(v.tier.badgeBackground)
                    .border(0.9.dp, v.tier.badgeBorder, RoundedCornerShape(12.dp))
                    .padding(11.dp)
            )

            if (comment.isNotEmpty()) {
                Text(
                    text = comment,
                    color = CinemaTheme.TextPrimary,
                    fontSize = 15.sp,
                    lineHeight = 23.sp,
                    modifier = Modifier
                        .fillMaxWidth()
                        .cinemaCard(cornerRadius = 16.dp)
                        .padding(16.dp)
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        onDismiss()
                        onViewProfile(review.userId)
                    },
                    shape = CircleShape,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Filled.Person, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("View Profile", fontWeight = FontWeight.Bold, maxLines = 1)
                }

                if (isOwn) {
                    Button(
                        onClick = {
                            onDismiss()
                            onShareCard(review)
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = CinemaTheme.Gold,
                            contentColor = Color.Black
                        ),
                        shape = CircleShape
                    ) {
                        Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Share Card", fontWeight = FontWeight.Black)
                    }
                }
            }
        }
    }
}
