package com.thecinemontage.android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.models.*
import com.thecinemontage.android.ui.theme.*
import kotlinx.coroutines.launch

private enum class ConnectionsTab(val apiKey: String, val label: String) {
    FOLLOWERS("followers", "Followers"),
    FOLLOWING("following", "Following"),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MemberProfileScreen(
    memberId: String,
    appState: AppState,
    onBack: () -> Unit,
    onSelectTitle: (PublicTitleDTO) -> Unit,
    onOpenMember: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var profile by remember(memberId) { mutableStateOf<MemberPublicProfileDTO?>(null) }
    var isLoading by remember(memberId) { mutableStateOf(true) }
    var isRefreshing by remember { mutableStateOf(false) }
    var errorMessage by remember(memberId) { mutableStateOf<String?>(null) }
    var isTogglingFollow by remember { mutableStateOf(false) }
    var isTogglingBlock by remember { mutableStateOf(false) }
    var activeConnectionsTab by remember { mutableStateOf<ConnectionsTab?>(null) }
    var showBlockConfirm by remember { mutableStateOf(false) }
    var menuExpanded by remember { mutableStateOf(false) }

    suspend fun loadProfile(fromRefresh: Boolean = false) {
        if (fromRefresh) isRefreshing = true else isLoading = true
        errorMessage = null
        try {
            profile = ApiClient.fetchMemberProfile(memberId)
        } catch (e: Exception) {
            errorMessage = e.message ?: "Couldn't load member profile."
        } finally {
            isLoading = false
            isRefreshing = false
        }
    }

    LaunchedEffect(memberId) { loadProfile() }

    if (showBlockConfirm) {
        AlertDialog(
            onDismissRequest = { showBlockConfirm = false },
            containerColor = CinemaTheme.Surface,
            titleContentColor = CinemaTheme.TextPrimary,
            textContentColor = CinemaTheme.TextSecondary,
            title = { Text("Block ${profile?.name ?: "Member"}?", fontWeight = FontWeight.Bold) },
            text = { Text("Blocking removes any follow connection in both directions and hides their reviews from your Room feed.") },
            dismissButton = {
                TextButton(onClick = { showBlockConfirm = false }) {
                    Text("Cancel", color = CinemaTheme.TextSecondary)
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showBlockConfirm = false
                        val id = profile?.id ?: return@Button
                        scope.launch {
                            isTogglingBlock = true
                            if (appState.blockUser(id)) loadProfile()
                            isTogglingBlock = false
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.DangerRed, contentColor = Color.White)
                ) {
                    Text("Block User", fontWeight = FontWeight.Bold)
                }
            }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CinemaTheme.Background)
            .statusBarsPadding()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .cinemaGlassPill()
                    .clickable { onBack() },
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = CinemaTheme.TextPrimary)
            }
            Text(
                text = profile?.name ?: "Member Profile",
                color = CinemaTheme.TextPrimary,
                fontSize = 19.sp,
                fontWeight = FontWeight.Black,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            if (profile != null && !profile!!.isSelf && appState.user != null) {
                Box {
                    IconButton(onClick = { menuExpanded = true }) {
                        Icon(Icons.Filled.MoreVert, contentDescription = "Options", tint = CinemaTheme.TextSecondary)
                    }
                    DropdownMenu(
                        expanded = menuExpanded,
                        onDismissRequest = { menuExpanded = false },
                        containerColor = CinemaTheme.Elevated
                    ) {
                        if (profile!!.isBlockedByViewer) {
                            DropdownMenuItem(
                                text = { Text("Unblock ${profile!!.name}", color = CinemaTheme.TextPrimary) },
                                onClick = {
                                    menuExpanded = false
                                    scope.launch {
                                        isTogglingBlock = true
                                        if (appState.unblockUser(profile!!.id)) loadProfile()
                                        isTogglingBlock = false
                                    }
                                }
                            )
                        } else {
                            DropdownMenuItem(
                                text = { Text("Block ${profile!!.name}", color = CinemaTheme.DangerRed) },
                                onClick = {
                                    menuExpanded = false
                                    showBlockConfirm = true
                                }
                            )
                        }
                    }
                }
            }
        }

        when {
            isLoading && profile == null -> {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = CinemaTheme.Gold)
                }
            }
            errorMessage != null && profile == null -> {
                Column(
                    modifier = Modifier.fillMaxSize().padding(28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center
                ) {
                    Text(errorMessage.orEmpty(), color = CinemaTheme.TextSecondary, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(12.dp))
                    Button(
                        onClick = { scope.launch { loadProfile() } },
                        colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.Gold, contentColor = Color.Black),
                        shape = CircleShape
                    ) {
                        Text("Retry", fontWeight = FontWeight.Bold)
                    }
                }
            }
            profile != null -> {
                val p = profile!!
                PullToRefreshBox(
                    isRefreshing = isRefreshing,
                    onRefresh = { scope.launch { loadProfile(fromRefresh = true) } },
                    modifier = Modifier.fillMaxSize()
                ) {
                    LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                        modifier = Modifier.fillMaxSize()
                    ) {
                        // Header Card
                        item(key = "header") {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .cinemaCard(
                                        cornerRadius = 22.dp,
                                        accentBorder = if (p.isApprovedCritic) CinemaTheme.PurpleAccent else CinemaTheme.Gold
                                    )
                                    .padding(18.dp),
                                verticalArrangement = Arrangement.spacedBy(14.dp)
                            ) {
                                Row(
                                    verticalAlignment = Alignment.Top,
                                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                                ) {
                                    UserAvatar(
                                        name = p.name,
                                        avatarUrl = p.resolvedAvatarUrl,
                                        size = 56.dp,
                                        isCritic = p.isApprovedCritic,
                                        ringColor = if (p.isApprovedCritic) CinemaTheme.PurpleAccent.copy(alpha = 0.6f) else CinemaTheme.Gold.copy(alpha = 0.5f)
                                    )

                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Text(
                                                text = p.name,
                                                color = CinemaTheme.TextPrimary,
                                                fontSize = 20.sp,
                                                fontWeight = FontWeight.Black
                                            )
                                            if (p.isApprovedCritic) {
                                                CriticBadge(iconSize = 15.dp)
                                            } else if (p.isVerifiedMember) {
                                                VerifiedBadge(iconSize = 15.dp)
                                            }
                                        }

                                        if (p.isApprovedCritic) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                CriticBadge(pill = true)
                                                p.criticPublication?.takeIf { it.isNotBlank() }?.let { pub ->
                                                    Text(
                                                        text = pub,
                                                        color = CinemaTheme.PurpleAccent,
                                                        fontSize = 11.5.sp,
                                                        fontWeight = FontWeight.SemiBold,
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis
                                                    )
                                                }
                                            }
                                        } else if (p.isVerifiedMember) {
                                            VerifiedBadge(pill = true)
                                        } else {
                                            Text(
                                                text = "STANDARD MEMBER",
                                                color = CinemaTheme.TextMuted,
                                                fontSize = 9.5.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                modifier = Modifier
                                                    .clip(CircleShape)
                                                    .background(CinemaTheme.SubtleFill)
                                                    .border(0.8.dp, CinemaTheme.SubtleBorder, CircleShape)
                                                    .padding(horizontal = 8.dp, vertical = 3.dp)
                                            )
                                        }

                                        Text(
                                            text = "Member since ${CineDateUtils.formatMonthYear(p.memberSince)}",
                                            color = CinemaTheme.TextMuted,
                                            fontSize = 11.5.sp
                                        )

                                        p.tasteMatch?.let { match ->
                                            Row(
                                                modifier = Modifier
                                                    .clip(CircleShape)
                                                    .background(CinemaTheme.EmeraldText.copy(alpha = 0.14f))
                                                    .border(0.8.dp, CinemaTheme.EmeraldText.copy(alpha = 0.35f), CircleShape)
                                                    .padding(horizontal = 10.dp, vertical = 4.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                                            ) {
                                                Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = CinemaTheme.EmeraldText, modifier = Modifier.size(12.dp))
                                                Text(
                                                    text = "${match.percentage}% Taste Match (${match.sharedCount} shared)",
                                                    color = CinemaTheme.EmeraldText,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.ExtraBold
                                                )
                                            }
                                        }
                                    }
                                }

                                if (!p.isSelf && !p.isBlockedByViewer && !p.viewerIsBlocked) {
                                    val following = p.isFollowing || appState.followingIds.contains(p.id)
                                    Button(
                                        onClick = {
                                            scope.launch {
                                                isTogglingFollow = true
                                                if (appState.toggleFollow(p.id) != null) loadProfile()
                                                isTogglingFollow = false
                                            }
                                        },
                                        enabled = !isTogglingFollow,
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = if (following) CinemaTheme.SubtleFill else CinemaTheme.Gold,
                                            contentColor = if (following) CinemaTheme.TextPrimary else Color.Black
                                        ),
                                        shape = CircleShape,
                                        modifier = Modifier.fillMaxWidth().height(42.dp)
                                    ) {
                                        Text(
                                            text = if (following) "Following ✓" else "Follow Reviewer",
                                            fontWeight = FontWeight.Black
                                        )
                                    }
                                }

                                // 4 Stats Tiles (Followers & Following tappable!)
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    StatMiniTile("${p.reviewCount}", "Reviews", false, Modifier.weight(1f))
                                    StatMiniTile(p.averageScore?.let(CineScoring::format) ?: "—", "Avg Score", false, Modifier.weight(1f))
                                    StatMiniTile(
                                        value = "${p.followerCount}",
                                        label = "Followers",
                                        tappable = true,
                                        modifier = Modifier.weight(1f).clickable { activeConnectionsTab = ConnectionsTab.FOLLOWERS }
                                    )
                                    StatMiniTile(
                                        value = "${p.followingCount}",
                                        label = "Following",
                                        tappable = true,
                                        modifier = Modifier.weight(1f).clickable { activeConnectionsTab = ConnectionsTab.FOLLOWING }
                                    )
                                }
                            }
                        }

                        if (p.isBlockedByViewer) {
                            item(key = "blocked") {
                                Column(
                                    modifier = Modifier.fillMaxWidth().cinemaCard(cornerRadius = 18.dp).padding(22.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Icon(Icons.Filled.Block, contentDescription = null, tint = CinemaTheme.DangerRed, modifier = Modifier.size(30.dp))
                                    Text("You blocked ${p.name}", color = CinemaTheme.TextPrimary, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                                    OutlinedButton(
                                        onClick = {
                                            scope.launch {
                                                isTogglingBlock = true
                                                if (appState.unblockUser(p.id)) loadProfile()
                                                isTogglingBlock = false
                                            }
                                        },
                                        shape = CircleShape
                                    ) {
                                        Text(if (isTogglingBlock) "Unblocking…" else "Unblock User", color = CinemaTheme.TextPrimary)
                                    }
                                }
                            }
                        } else if (p.reviews.isEmpty()) {
                            item(key = "empty") {
                                Column(
                                    modifier = Modifier.fillMaxWidth().cinemaCard(cornerRadius = 18.dp).padding(24.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text("No reviews yet", color = CinemaTheme.TextPrimary, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                                    Text("Ratings posted by ${p.name} will appear here.", color = CinemaTheme.TextMuted, fontSize = 12.5.sp)
                                }
                            }
                        } else {
                            item(key = "reviews_heading") {
                                Text(
                                    text = if (p.isApprovedCritic) "Critic Reviews (${p.reviewCount})" else "Reviews in The Room (${p.reviewCount})",
                                    color = CinemaTheme.TextPrimary,
                                    fontSize = 19.sp,
                                    fontWeight = FontWeight.Black
                                )
                            }
                            items(p.reviews, key = { it.id }) { rev ->
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .cinemaCard(cornerRadius = 16.dp)
                                        .clickable {
                                            scope.launch {
                                                runCatching { ApiClient.fetchTitleDetail(rev.title.slug) }
                                                    .onSuccess { onSelectTitle(it.title) }
                                            }
                                        }
                                        .padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.Top,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                                    ) {
                                        AsyncImage(
                                            model = rev.title.posterUrl,
                                            contentDescription = rev.title.title,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier
                                                .width(52.dp)
                                                .height(78.dp)
                                                .clip(RoundedCornerShape(9.dp))
                                                .background(CinemaTheme.Elevated)
                                        )
                                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Text(rev.title.title, color = CinemaTheme.TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.Black)
                                            Text(
                                                "${rev.title.type.displayName} • ${rev.title.releaseYear} • ${rev.title.language}",
                                                color = CinemaTheme.TextMuted,
                                                fontSize = 11.sp
                                            )
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(7.dp)
                                            ) {
                                                Text(
                                                    text = "${CineScoring.format(rev.score)} / 5",
                                                    color = rev.verdict.tier.scoreBadgeText,
                                                    fontSize = 11.5.sp,
                                                    fontWeight = FontWeight.Black,
                                                    modifier = Modifier
                                                        .clip(RoundedCornerShape(7.dp))
                                                        .background(rev.verdict.tier.scoreBadgeFill)
                                                        .padding(horizontal = 8.dp, vertical = 3.dp)
                                                )
                                                if (!p.isApprovedCritic) {
                                                    Text(
                                                        text = rev.verdict.shortTag,
                                                        color = rev.verdict.tier.accentColor,
                                                        fontSize = 11.5.sp,
                                                        fontWeight = FontWeight.Bold
                                                    )
                                                }
                                            }
                                        }
                                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = CinemaTheme.TextMuted)
                                    }
                                    rev.comment?.trim()?.takeIf { it.isNotEmpty() }?.let { comment ->
                                        Text(comment, color = CinemaTheme.TextSecondary, fontSize = 13.5.sp, lineHeight = 19.sp)
                                    }
                                    if (p.isApprovedCritic) {
                                        rev.safeExternalReviewUrl?.let { extUrl ->
                                            val outletLabel = p.criticPublication?.trim()?.takeIf { it.isNotEmpty() } ?: p.name
                                            val ctx = androidx.compose.ui.platform.LocalContext.current
                                            Row(
                                                modifier = Modifier
                                                    .clip(RoundedCornerShape(10.dp))
                                                    .background(CinemaTheme.PurpleAccent.copy(alpha = 0.14f))
                                                    .border(0.9.dp, CinemaTheme.PurpleAccent.copy(alpha = 0.42f), RoundedCornerShape(10.dp))
                                                    .clickable {
                                                        runCatching {
                                                            ctx.startActivity(
                                                                android.content.Intent(
                                                                    android.content.Intent.ACTION_VIEW,
                                                                    android.net.Uri.parse(extUrl)
                                                                )
                                                            )
                                                        }
                                                    }
                                                    .padding(horizontal = 12.dp, vertical = 7.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                Text(
                                                    text = "Read Full Review at $outletLabel",
                                                    color = CinemaTheme.PurpleAccent,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Icon(
                                                    imageVector = Icons.AutoMirrored.Filled.OpenInNew,
                                                    contentDescription = null,
                                                    tint = CinemaTheme.PurpleAccent,
                                                    modifier = Modifier.size(13.dp)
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
    }

    // Followers / Following Sheet
    val tabToShow = activeConnectionsTab
    if (tabToShow != null && profile != null) {
        MemberConnectionsSheet(
            memberId = profile!!.id,
            memberName = profile!!.name,
            isSelf = profile!!.isSelf,
            initialTab = tabToShow,
            appState = appState,
            onDismiss = { activeConnectionsTab = null },
            onOpenMember = { id ->
                activeConnectionsTab = null
                onOpenMember(id)
            },
            onCountChanged = { scope.launch { loadProfile() } }
        )
    }
}

@Composable
private fun StatMiniTile(value: String, label: String, tappable: Boolean, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(CinemaTheme.SubtleFill)
            .border(
                0.8.dp,
                if (tappable) CinemaTheme.GoldText.copy(alpha = 0.35f) else CinemaTheme.SubtleBorder,
                RoundedCornerShape(12.dp)
            )
            .padding(vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Text(value, color = CinemaTheme.TextPrimary, fontSize = 16.sp, fontWeight = FontWeight.Black)
        Text(label, color = if (tappable) CinemaTheme.GoldText else CinemaTheme.TextMuted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MemberConnectionsSheet(
    memberId: String,
    memberName: String,
    isSelf: Boolean,
    initialTab: ConnectionsTab,
    appState: AppState,
    onDismiss: () -> Unit,
    onOpenMember: (String) -> Unit,
    onCountChanged: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var tab by remember(initialTab) { mutableStateOf(initialTab) }
    var users by remember { mutableStateOf<List<MemberConnectionDTO>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }

    suspend fun loadList() {
        isLoading = true
        users = runCatching { ApiClient.fetchMemberConnections(memberId, tab.apiKey) }.getOrDefault(emptyList())
        isLoading = false
    }

    LaunchedEffect(tab) { loadList() }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = CinemaTheme.Background,
        contentColor = CinemaTheme.TextPrimary,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 320.dp, max = 560.dp)
                .navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(memberName, color = CinemaTheme.TextPrimary, fontSize = 18.sp, fontWeight = FontWeight.Black)
                TextButton(onClick = onDismiss) { Text("Done", color = CinemaTheme.TextPrimary, fontWeight = FontWeight.Bold) }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp)
                    .clip(CircleShape)
                    .background(CinemaTheme.Surface)
                    .border(1.dp, CinemaTheme.SubtleBorder, CircleShape)
                    .padding(4.dp)
            ) {
                ConnectionsTab.entries.forEach { t ->
                    val active = tab == t
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(CircleShape)
                            .background(if (active) CinemaTheme.Gold else Color.Transparent)
                            .clickable { tab = t }
                            .padding(vertical = 8.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(t.label, color = if (active) Color.Black else CinemaTheme.TextSecondary, fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }

            if (isLoading) {
                Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = CinemaTheme.Gold)
                }
            } else if (users.isEmpty()) {
                Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                    Text(
                        text = if (tab == ConnectionsTab.FOLLOWERS) "No followers yet." else "Not following anyone yet.",
                        color = CinemaTheme.TextMuted
                    )
                }
            } else {
                LazyColumn(
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    items(users, key = { it.id }) { u ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .cinemaCard(cornerRadius = 14.dp)
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                modifier = Modifier.weight(1f).clickable { onOpenMember(u.id) },
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Box(
                                    modifier = Modifier.size(36.dp).clip(CircleShape).background(CinemaTheme.Indigo),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(u.name.take(2).uppercase(), color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Black)
                                }
                                Column {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Text(u.name, color = CinemaTheme.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        if (u.isApprovedCritic) CriticBadge(iconSize = 12.dp)
                                        else if (u.isVerifiedMember) VerifiedBadge(iconSize = 12.dp)
                                    }
                                    val sub = if (u.isApprovedCritic && !u.criticPublication.isNullOrBlank()) {
                                        "${u.criticPublication} • ${u.reviewCount} ${if (u.reviewCount == 1) "review" else "reviews"}"
                                    } else {
                                        "${u.reviewCount} ${if (u.reviewCount == 1) "review" else "reviews"}"
                                    }
                                    Text(
                                        text = sub,
                                        color = if (u.isApprovedCritic) CinemaTheme.PurpleAccent else CinemaTheme.TextMuted,
                                        fontSize = 11.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }

                            if (isSelf && tab == ConnectionsTab.FOLLOWERS) {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(
                                        text = "Remove",
                                        color = CinemaTheme.TextPrimary,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.SubtleFill)
                                            .clickable {
                                                scope.launch {
                                                    if (appState.removeFollower(u.id) != null) {
                                                        users = users.filterNot { it.id == u.id }
                                                        onCountChanged()
                                                    }
                                                }
                                            }
                                            .padding(horizontal = 10.dp, vertical = 6.dp)
                                    )
                                    Text(
                                        text = "Block",
                                        color = CinemaTheme.DangerRed,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.DangerFill)
                                            .clickable {
                                                scope.launch {
                                                    if (appState.blockUser(u.id)) {
                                                        users = users.filterNot { it.id == u.id }
                                                        onCountChanged()
                                                    }
                                                }
                                            }
                                            .padding(horizontal = 10.dp, vertical = 6.dp)
                                    )
                                }
                            } else if (!u.isSelf && appState.user != null) {
                                val following = appState.followingIds.contains(u.id) || u.isFollowing
                                Text(
                                    text = if (following) "Following" else "Follow",
                                    color = if (following) CinemaTheme.TextPrimary else Color.Black,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(if (following) CinemaTheme.SubtleFill else CinemaTheme.Gold)
                                        .clickable {
                                            scope.launch {
                                                appState.toggleFollow(u.id)
                                                loadList()
                                                onCountChanged()
                                            }
                                        }
                                        .padding(horizontal = 12.dp, vertical = 6.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
