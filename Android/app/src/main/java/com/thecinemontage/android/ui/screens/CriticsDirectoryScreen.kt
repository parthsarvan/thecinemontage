package com.thecinemontage.android.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.data.AuthSheetMode
import com.thecinemontage.android.models.CineScoring
import com.thecinemontage.android.models.PublicCriticDTO
import com.thecinemontage.android.ui.theme.*
import kotlinx.coroutines.launch

private enum class CriticSortOption(val label: String, val shortLabel: String) {
    JOIN_ORDER("Join Order (#1 First)", "#1 First"),
    MOST_REVIEWS("Most Reviews", "Most Reviews"),
    NAME_AZ("Name (A–Z)", "A–Z"),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CriticsDirectoryScreen(
    appState: AppState,
    onOpenMember: (String) -> Unit,
    onOpenWrapped: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var critics by remember { mutableStateOf<List<PublicCriticDTO>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }
    var isRefreshing by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var searchText by remember { mutableStateOf("") }
    var sortBy by remember { mutableStateOf(CriticSortOption.JOIN_ORDER) }
    var sortMenuExpanded by remember { mutableStateOf(false) }
    var showCodeOfConduct by remember { mutableStateOf(false) }

    suspend fun loadCritics(fromRefresh: Boolean = false) {
        if (fromRefresh) isRefreshing = true else isLoading = true
        errorMessage = null
        try {
            critics = ApiClient.fetchCriticsDirectory().critics
        } catch (e: Exception) {
            errorMessage = e.message ?: "Could not load Approved Critics."
        } finally {
            isLoading = false
            isRefreshing = false
        }
    }

    LaunchedEffect(Unit) { loadCritics() }

    val filteredCritics = remember(critics, searchText, sortBy) {
        val q = searchText.trim().lowercase()
        val matched = if (q.isEmpty()) critics else critics.filter { c ->
            c.name.lowercase().contains(q) ||
                c.publication.lowercase().contains(q) ||
                (c.existingPlatforms?.lowercase()?.contains(q) == true)
        }
        when (sortBy) {
            CriticSortOption.JOIN_ORDER -> matched.sortedBy { it.joinOrder }
            CriticSortOption.MOST_REVIEWS -> matched.sortedWith(
                compareByDescending<PublicCriticDTO> { it.reviewCount }.thenBy { it.joinOrder }
            )
            CriticSortOption.NAME_AZ -> matched.sortedBy { it.name.lowercase() }
        }
    }

    val totalCriticReviews = remember(critics) { critics.sumOf { it.reviewCount } }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CinemaTheme.Background)
            .statusBarsPadding()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Approved Critics",
                color = CinemaTheme.TextPrimary,
                fontSize = 26.sp,
                fontWeight = FontWeight.Black
            )
            QuickActionsMenuButton(
                appState = appState,
                onOpenWrapped = onOpenWrapped
            )
        }

        PullToRefreshBox(
            isRefreshing = isRefreshing,
            onRefresh = { scope.launch { loadCritics(fromRefresh = true) } },
            modifier = Modifier.fillMaxSize()
        ) {
            LazyColumn(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
                modifier = Modifier.fillMaxSize()
            ) {
                // Hero Card
                item(key = "hero") {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .cinemaCard(cornerRadius = 22.dp, accentBorder = CinemaTheme.PurpleAccent)
                            .padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(11.dp)
                    ) {
                        Row(
                            modifier = Modifier
                                .clip(CircleShape)
                                .background(CinemaTheme.PurpleAccent.copy(alpha = 0.16f))
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(Icons.Filled.Star, contentDescription = null, tint = CinemaTheme.PurpleAccent, modifier = Modifier.size(12.dp))
                            Text("APPROVED CRITICS PANEL", color = CinemaTheme.PurpleAccent, fontSize = 10.sp, fontWeight = FontWeight.Black)
                        }

                        Text(
                            text = "Founding Approved Critics",
                            color = CinemaTheme.TextPrimary,
                            fontSize = 25.sp,
                            fontWeight = FontWeight.Black
                        )

                        Text(
                            text = "Independent film & TV critics powering theCineMontage's dedicated Critics Score — listed in Founding join order, isolated from review-bombing, 100% ad-free, and unlocked early for press screenings.",
                            color = CinemaTheme.TextSecondary,
                            fontSize = 13.sp,
                            lineHeight = 19.sp
                        )

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            StatChip(
                                icon = Icons.Filled.Star,
                                tint = CinemaTheme.PurpleAccent,
                                text = "${critics.size} ${if (critics.size == 1) "Critic" else "Critics"}"
                            )
                            StatChip(
                                icon = Icons.Filled.FormatQuote,
                                tint = CinemaTheme.GoldText,
                                text = "$totalCriticReviews Verdicts"
                            )
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(9.dp), modifier = Modifier.padding(top = 2.dp)) {
                            Row(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(CinemaTheme.PurpleAccent)
                                    .clickable {
                                        if (appState.user == null) {
                                            appState.presentAuth(AuthSheetMode.REGISTER)
                                        } else {
                                            appState.openAccount()
                                        }
                                    }
                                    .padding(horizontal = 14.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(Icons.Filled.Star, contentDescription = null, tint = Color.White, modifier = Modifier.size(13.dp))
                                Text("Apply as a Critic", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Black)
                            }

                            Row(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(CinemaTheme.SubtleFill)
                                    .border(1.dp, CinemaTheme.SubtleBorder, CircleShape)
                                    .clickable { showCodeOfConduct = true }
                                    .padding(horizontal = 13.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(Icons.Filled.Gavel, contentDescription = null, tint = CinemaTheme.TextPrimary, modifier = Modifier.size(13.dp))
                                Text("Code of Conduct", color = CinemaTheme.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }

                // Search & Sort Controls
                if (critics.isNotEmpty()) {
                    item(key = "controls") {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            OutlinedTextField(
                                value = searchText,
                                onValueChange = { searchText = it },
                                placeholder = { Text("Search critic, publication, or platform…", fontSize = 13.sp) },
                                leadingIcon = {
                                    Icon(Icons.Filled.Search, contentDescription = null, tint = CinemaTheme.TextMuted)
                                },
                                trailingIcon = {
                                    if (searchText.isNotEmpty()) {
                                        IconButton(onClick = { searchText = "" }) {
                                            Icon(Icons.Filled.Close, contentDescription = "Clear", tint = CinemaTheme.TextMuted)
                                        }
                                    }
                                },
                                singleLine = true,
                                shape = CircleShape,
                                colors = cinemaInputColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                    Box(Modifier.width(4.dp).height(18.dp).clip(CircleShape).background(CinemaTheme.PurpleAccent))
                                    Text("Accredited Roster", color = CinemaTheme.TextPrimary, fontSize = 17.sp, fontWeight = FontWeight.Black)
                                    Text(
                                        text = "${filteredCritics.size}",
                                        color = CinemaTheme.PurpleAccent,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.PurpleAccent.copy(alpha = 0.16f))
                                            .padding(horizontal = 8.dp, vertical = 2.5.dp)
                                    )
                                }

                                Box {
                                    Row(
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.Surface)
                                            .border(1.dp, CinemaTheme.SubtleBorder, CircleShape)
                                            .clickable { sortMenuExpanded = true }
                                            .padding(horizontal = 11.dp, vertical = 6.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Icon(Icons.Filled.SwapVert, contentDescription = null, tint = CinemaTheme.TextSecondary, modifier = Modifier.size(14.dp))
                                        Text(sortBy.shortLabel, color = CinemaTheme.TextSecondary, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                                    }
                                    DropdownMenu(
                                        expanded = sortMenuExpanded,
                                        onDismissRequest = { sortMenuExpanded = false },
                                        containerColor = CinemaTheme.Elevated
                                    ) {
                                        CriticSortOption.entries.forEach { opt ->
                                            DropdownMenuItem(
                                                text = {
                                                    Text(
                                                        text = opt.label,
                                                        color = if (sortBy == opt) CinemaTheme.GoldText else CinemaTheme.TextPrimary,
                                                        fontWeight = if (sortBy == opt) FontWeight.Bold else FontWeight.Medium
                                                    )
                                                },
                                                onClick = {
                                                    sortBy = opt
                                                    sortMenuExpanded = false
                                                }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                when {
                    isLoading && critics.isEmpty() -> {
                        item(key = "loading") {
                            Box(Modifier.fillMaxWidth().padding(36.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = CinemaTheme.PurpleAccent)
                            }
                        }
                    }
                    errorMessage != null && critics.isEmpty() -> {
                        item(key = "error") {
                            Column(
                                modifier = Modifier.fillMaxWidth().padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text(errorMessage.orEmpty(), color = CinemaTheme.DangerRed, fontSize = 13.sp)
                                TextButton(onClick = { scope.launch { loadCritics() } }) {
                                    Text("Retry", color = CinemaTheme.GoldText, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                    filteredCritics.isEmpty() -> {
                        item(key = "empty") {
                            Text(
                                text = if (critics.isEmpty()) "Founding Critics panel is open — apply inside Account!" else "No critics matched \"$searchText\".",
                                color = CinemaTheme.TextMuted,
                                fontSize = 13.5.sp,
                                modifier = Modifier.fillMaxWidth().padding(28.dp)
                            )
                        }
                    }
                    else -> {
                        items(filteredCritics, key = { it.id }) { critic ->
                            CriticDirectoryCard(
                                critic = critic,
                                onOpenMember = { onOpenMember(critic.id) },
                                onOpenUrl = { url ->
                                    runCatching {
                                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                    }
                                }
                            )
                        }
                    }
                }

                // Recruiting Footer Banner
                item(key = "footer") {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 4.dp, bottom = 28.dp)
                            .cinemaCard(cornerRadius = 20.dp, accentBorder = CinemaTheme.PurpleAccent.copy(alpha = 0.6f))
                            .padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(9.dp)
                    ) {
                        Text("FREE · MERIT-BASED · ZERO ADS", color = CinemaTheme.PurpleAccent, fontSize = 10.sp, fontWeight = FontWeight.Black)
                        Text("Publish film or TV reviews? Join our Founding Critics panel.", color = CinemaTheme.TextPrimary, fontSize = 17.sp, fontWeight = FontWeight.Black)
                        Text(
                            text = "Get your ★ Critic badge, publication credit on every review, early press-screening review access, per-season TV ratings, and 1-click HD Verdict Cards.",
                            color = CinemaTheme.TextSecondary,
                            fontSize = 13.sp,
                            lineHeight = 19.sp
                        )
                        Button(
                            onClick = {
                                if (appState.user == null) {
                                    appState.presentAuth(AuthSheetMode.REGISTER)
                                } else {
                                    appState.openAccount()
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.Gold, contentColor = Color.Black),
                            shape = CircleShape,
                            modifier = Modifier.padding(top = 2.dp)
                        ) {
                            Text("Apply in Account", fontWeight = FontWeight.Black)
                            Spacer(Modifier.width(5.dp))
                            Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, modifier = Modifier.size(15.dp))
                        }
                    }
                }
            }
        }
    }

    if (showCodeOfConduct) {
        CriticsCodeOfConductSheet(onDismiss = { showCodeOfConduct = false })
    }
}

@Composable
private fun StatChip(icon: ImageVector, tint: Color, text: String) {
    Row(
        modifier = Modifier
            .clip(CircleShape)
            .background(CinemaTheme.SubtleFill)
            .border(1.dp, CinemaTheme.SubtleBorder, CircleShape)
            .padding(horizontal = 10.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(12.dp))
        Text(text, color = CinemaTheme.TextPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun CriticDirectoryCard(
    critic: PublicCriticDTO,
    onOpenMember: () -> Unit,
    onOpenUrl: (String) -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(CinemaTheme.Surface)
            .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(18.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .clickable { onOpenMember() },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                UserAvatar(
                    name = critic.name,
                    avatarUrl = critic.resolvedAvatarUrl,
                    size = 44.dp,
                    cornerRadius = 12.dp,
                    isCritic = true,
                    ringColor = CinemaTheme.PurpleAccent.copy(alpha = 0.45f)
                )
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = critic.name,
                            color = CinemaTheme.TextPrimary,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Black,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        CriticBadge(iconSize = 13.dp)
                    }
                    Text(
                        text = critic.publication,
                        color = CinemaTheme.GoldText,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            Spacer(Modifier.width(8.dp))
            Text(
                text = "#${critic.joinOrder}",
                color = CinemaTheme.PurpleAccent,
                fontSize = 11.sp,
                fontWeight = FontWeight.Black,
                modifier = Modifier
                    .clip(RoundedCornerShape(7.dp))
                    .background(CinemaTheme.PurpleAccent.copy(alpha = 0.16f))
                    .padding(horizontal = 7.dp, vertical = 3.dp)
            )
        }

        if (critic.platformList.isNotEmpty()) {
            Text(
                text = critic.platformList.joinToString(" · "),
                color = CinemaTheme.TextMuted,
                fontSize = 11.5.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }

        if (critic.portfolioUrls.isNotEmpty()) {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                critic.portfolioUrls.forEach { url ->
                    Row(
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(CinemaTheme.SubtleFill)
                            .border(0.8.dp, CinemaTheme.SubtleBorder, CircleShape)
                            .clickable { onOpenUrl(url) }
                            .padding(horizontal = 9.dp, vertical = 4.5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = prettyHostLabel(url),
                            color = CinemaTheme.TextSecondary,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1
                        )
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.OpenInNew,
                            contentDescription = null,
                            tint = CinemaTheme.TextMuted,
                            modifier = Modifier.size(11.dp)
                        )
                    }
                }
            }
        }

        HorizontalDivider(color = CinemaTheme.SubtleBorder)

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = "${critic.reviewCount} ${if (critic.reviewCount == 1) "Review" else "Reviews"}",
                    color = CinemaTheme.TextSecondary,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Bold
                )
                critic.avgScore?.let { avg ->
                    Text("· Avg ${CineScoring.format(avg)}/5", color = CinemaTheme.TextMuted, fontSize = 11.5.sp)
                }
                if (critic.formattedApprovedMonth.isNotEmpty()) {
                    Text("· Since ${critic.formattedApprovedMonth}", color = CinemaTheme.TextMuted, fontSize = 11.sp)
                }
            }

            Text(
                text = "View Reviews →",
                color = CinemaTheme.GoldText,
                fontSize = 12.sp,
                fontWeight = FontWeight.Black,
                modifier = Modifier.clickable { onOpenMember() }
            )
        }
    }
}

private fun prettyHostLabel(urlStr: String): String {
    val host = runCatching { Uri.parse(urlStr).host.orEmpty().removePrefix("www.") }.getOrDefault("")
    return when {
        host.contains("rottentomatoes.com") -> "Rotten Tomatoes"
        host.contains("youtube.com") || host.contains("youtu.be") -> "YouTube"
        host.contains("letterboxd.com") -> "Letterboxd"
        host.contains("substack.com") -> "Substack"
        host.contains("linktr.ee") -> "Linktree"
        host.contains("imdb.com") -> "IMDb"
        host.isNotBlank() -> host
        else -> "Website"
    }
}

private data class ConductRule(
    val icon: ImageVector,
    val title: String,
    val color: Color,
    val body: String,
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CriticsCodeOfConductSheet(onDismiss: () -> Unit) {
    val rules = listOf(
        ConductRule(Icons.Filled.VerifiedUser, "1. Editorial Independence", CinemaTheme.GoldText, "Every score and review must reflect your genuine opinion. Never accept payment, gifts, or undisclosed incentives for favorable scores."),
        ConductRule(Icons.Filled.Visibility, "2. Watched-It-Yourself Criticism", Color(0xFF06B6D4), "Only review movies or TV seasons you genuinely watched. Zero plagiarized text, copy-pasted press releases, or coordinated review-bombing."),
        ConductRule(Icons.Filled.Schedule, "3. Early Screening & Embargo Integrity", CinemaTheme.PurpleAccent, "Approved Critics get early pre-release review access. Honor official studio/festival embargoes and avoid unwarned major spoilers."),
        ConductRule(Icons.Filled.Gavel, "4. Critique the Work, Not the Person", CinemaTheme.EmeraldText, "Sharp criticism of filmmaking is welcome. Hate speech, slurs, harassment, or personal attacks are never allowed."),
        ConductRule(Icons.Filled.WorkspacePremium, "5. Conflict of Interest Disclosure", Color(0xFFF97316), "Abstain or clearly disclose if you worked on a title or hold a financial/personal stake in its creators."),
        ConductRule(Icons.Filled.Star, "6. Fair Moderation", CinemaTheme.Indigo, "Approved Critic (★) status is free and merit-based. theCineMontage may remove reviews or revoke status for violations."),
    )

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
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("Critics Code of Conduct", color = CinemaTheme.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Black)
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = "Close", tint = CinemaTheme.TextSecondary)
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .cinemaCard(cornerRadius = 16.dp, accentBorder = CinemaTheme.PurpleAccent)
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text("EDITORIAL STANDARDS", color = CinemaTheme.PurpleAccent, fontSize = 10.sp, fontWeight = FontWeight.Black)
                Text(
                    text = "Every accredited critic on theCineMontage agrees to uphold these core standards to keep our Critics Score honest and free from review-bombing.",
                    color = CinemaTheme.TextSecondary,
                    fontSize = 13.sp,
                    lineHeight = 19.sp
                )
            }

            rules.forEach { rule ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(15.dp))
                        .background(CinemaTheme.Surface)
                        .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(15.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                        Icon(rule.icon, contentDescription = null, tint = rule.color, modifier = Modifier.size(16.dp))
                        Text(rule.title, color = CinemaTheme.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.ExtraBold)
                    }
                    Text(rule.body, color = CinemaTheme.TextSecondary, fontSize = 12.5.sp, lineHeight = 18.sp)
                }
            }
        }
    }
}
