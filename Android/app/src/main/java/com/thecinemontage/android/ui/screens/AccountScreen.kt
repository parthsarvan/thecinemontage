package com.thecinemontage.android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.data.AuthSheetMode
import com.thecinemontage.android.models.AccountDetailsDTO
import com.thecinemontage.android.models.CineScoring
import com.thecinemontage.android.models.PublicTitleDTO
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.cinemaCard
import com.thecinemontage.android.ui.theme.rememberIsExpandedScreen
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AccountScreen(
    appState: AppState,
    onSelectTitle: (PublicTitleDTO) -> Unit,
    onOpenFounders: () -> Unit,
    onOpenPrivacy: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var account by remember { mutableStateOf<AccountDetailsDTO?>(null) }
    var isRefreshing by remember { mutableStateOf(false) }

    var displayName by remember { mutableStateOf("") }
    var nameFeedback by remember { mutableStateOf<String?>(null) }
    var nameError by remember { mutableStateOf<String?>(null) }

    var currentPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var passFeedback by remember { mutableStateOf<String?>(null) }
    var passError by remember { mutableStateOf<String?>(null) }

    var deletePassword by remember { mutableStateOf("") }
    var deleteConfirm by remember { mutableStateOf("") }
    var deleteError by remember { mutableStateOf<String?>(null) }
    var isDeleting by remember { mutableStateOf(false) }
    var showDeletedAlert by remember { mutableStateOf(false) }
    var showSignOutConfirm by remember { mutableStateOf(false) }

    suspend fun loadAccount() {
        if (appState.user == null) {
            account = null
            return
        }
        runCatching { ApiClient.fetchAccount() }.onSuccess { acc ->
            account = acc
            displayName = acc.name
        }
    }

    LaunchedEffect(appState.user?.userId) {
        loadAccount()
    }

    if (showDeletedAlert) {
        AlertDialog(
            onDismissRequest = { showDeletedAlert = false },
            containerColor = CinemaTheme.Surface,
            titleContentColor = Color.White,
            textContentColor = Color.White.copy(alpha = 0.8f),
            title = { Text("Account Deleted", fontWeight = FontWeight.Bold) },
            text = { Text("Your account, watchlist, and all reviews in The Room have been permanently removed.") },
            confirmButton = {
                TextButton(onClick = { showDeletedAlert = false }) {
                    Text("OK", color = CinemaTheme.Gold, fontWeight = FontWeight.Bold)
                }
            }
        )
    }

    if (showSignOutConfirm) {
        AlertDialog(
            onDismissRequest = { showSignOutConfirm = false },
            containerColor = CinemaTheme.Surface,
            titleContentColor = Color.White,
            textContentColor = Color.White.copy(alpha = 0.8f),
            title = { Text("Sign Out?", fontWeight = FontWeight.Bold) },
            text = { Text("You'll need to sign back in to manage your Watchlist, Notify Me alerts, or rate titles in The Room.") },
            dismissButton = {
                TextButton(onClick = { showSignOutConfirm = false }) {
                    Text("Cancel", color = Color.White.copy(alpha = 0.75f))
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showSignOutConfirm = false
                        appState.signOut()
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = CinemaTheme.HeartRed,
                        contentColor = Color.White
                    )
                ) {
                    Text("Sign Out", fontWeight = FontWeight.Bold)
                }
            }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CinemaTheme.Background)
            .statusBarsPadding(),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        val isWide = rememberIsExpandedScreen()
        val columnModifier = if (isWide) {
            Modifier.widthIn(max = 720.dp).fillMaxSize()
        } else {
            Modifier.fillMaxSize()
        }

        Column(modifier = columnModifier) {
            Text(
                text = "Account",
                color = Color.White,
                fontSize = 30.sp,
                fontWeight = FontWeight.Black,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp)
            )

        if (appState.user == null) {
            LazyColumn(
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(18.dp),
                modifier = Modifier.fillMaxSize()
            ) {
                item {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .cinemaCard(cornerRadius = 22.dp)
                            .padding(22.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.AccountCircle,
                            contentDescription = null,
                            tint = CinemaTheme.Gold,
                            modifier = Modifier.size(54.dp)
                        )
                        Text(
                            text = "Your theCineMontage Account",
                            color = Color.White,
                            fontSize = 21.sp,
                            fontWeight = FontWeight.Black,
                            textAlign = TextAlign.Center
                        )
                        Text(
                            text = "Sign in or create a free account to build your Watchlist, rate titles in The Room, and manage your data.",
                            color = Color.White.copy(alpha = 0.65f),
                            fontSize = 13.5.sp,
                            textAlign = TextAlign.Center
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Button(
                                onClick = { appState.presentAuth(AuthSheetMode.REGISTER) },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = CinemaTheme.Gold,
                                    contentColor = Color.Black
                                ),
                                shape = CircleShape,
                                modifier = Modifier.weight(1f).height(46.dp)
                            ) {
                                Text("Create Account", fontWeight = FontWeight.Bold)
                            }
                            OutlinedButton(
                                onClick = { appState.presentAuth(AuthSheetMode.LOGIN) },
                                shape = CircleShape,
                                modifier = Modifier.weight(1f).height(46.dp)
                            ) {
                                Text("Sign In", color = Color.White, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
                item {
                    InfoLinksCard(onOpenFounders = onOpenFounders, onOpenPrivacy = onOpenPrivacy)
                }
            }
        } else {
            val signedUser = appState.user!!
            PullToRefreshBox(
                isRefreshing = isRefreshing,
                onRefresh = {
                    scope.launch {
                        isRefreshing = true
                        loadAccount()
                        appState.refreshWatchlist()
                        isRefreshing = false
                    }
                },
                modifier = Modifier.fillMaxSize()
            ) {
                LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 36.dp),
                    verticalArrangement = Arrangement.spacedBy(18.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    // Profile Card + Unmistakable Sign Out Button
                    item {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(20.dp))
                                .background(CinemaTheme.Surface)
                                .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(20.dp))
                                .padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(48.dp)
                                        .clip(CircleShape)
                                        .background(CinemaTheme.Gold),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = signedUser.name.take(2).uppercase(),
                                        color = Color.Black,
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.Black
                                    )
                                }
                                Spacer(Modifier.width(12.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = signedUser.name,
                                        color = Color.White,
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = signedUser.email,
                                        color = Color.White.copy(alpha = 0.6f),
                                        fontSize = 12.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Spacer(Modifier.width(8.dp))
                                Row(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(CinemaTheme.HeartRed.copy(alpha = 0.16f))
                                        .border(0.9.dp, CinemaTheme.HeartRed.copy(alpha = 0.42f), CircleShape)
                                        .clickable { showSignOutConfirm = true }
                                        .padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Filled.ExitToApp,
                                        contentDescription = null,
                                        tint = Color.White.copy(alpha = 0.92f),
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Text(
                                        text = "Sign Out",
                                        color = Color.White.copy(alpha = 0.92f),
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }

                            HorizontalDivider(color = Color.White.copy(alpha = 0.10f))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                OutlinedTextField(
                                    value = displayName,
                                    onValueChange = { displayName = it },
                                    placeholder = { Text("Display Name") },
                                    singleLine = true,
                                    shape = RoundedCornerShape(10.dp),
                                    colors = cinemaInputColors(),
                                    modifier = Modifier.weight(1f)
                                )
                                Button(
                                    onClick = {
                                        scope.launch {
                                            nameError = null; nameFeedback = null
                                            try {
                                                val updated = ApiClient.updateDisplayName(displayName)
                                                appState.user = updated
                                                nameFeedback = "Display name updated."
                                            } catch (e: Exception) {
                                                nameError = e.message
                                            }
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = Color.White,
                                        contentColor = Color.Black
                                    ),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier.height(52.dp)
                                ) {
                                    Text("Save", fontWeight = FontWeight.Bold)
                                }
                            }
                            nameFeedback?.let { Text(it, color = Color(0xFF4ADE80), fontSize = 12.sp) }
                            nameError?.let { Text(it, color = CinemaTheme.HeartRed, fontSize = 12.sp) }
                        }
                    }

                    // My Watchlist (Coming Soon titles NEVER show 0/5!)
                    item {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(20.dp))
                                .background(CinemaTheme.Surface)
                                .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(20.dp))
                                .padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(7.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Bookmark,
                                    contentDescription = null,
                                    tint = CinemaTheme.Gold,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = "My Watchlist (${appState.watchlistTitles.size})",
                                    color = Color.White,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }

                            if (appState.watchlistTitles.isEmpty()) {
                                Text(
                                    text = "Tap Add to Watchlist on any movie or TV series to save it here.",
                                    color = Color.White.copy(alpha = 0.55f),
                                    fontSize = 13.sp
                                )
                            } else {
                                appState.watchlistTitles.forEach { item ->
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(CinemaTheme.Background)
                                            .clickable { onSelectTitle(item) }
                                            .padding(10.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        AsyncImage(
                                            model = item.posterUrl,
                                            contentDescription = item.title,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier
                                                .width(44.dp)
                                                .height(66.dp)
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(CinemaTheme.Elevated)
                                        )
                                        Spacer(Modifier.width(12.dp))
                                        Column(
                                            modifier = Modifier.weight(1f),
                                            verticalArrangement = Arrangement.spacedBy(3.dp)
                                        ) {
                                            Text(
                                                text = item.title,
                                                color = Color.White,
                                                fontSize = 14.sp,
                                                fontWeight = FontWeight.Bold,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = "${item.type.displayName} • ${item.formattedReleaseBadge}",
                                                color = Color.White.copy(alpha = 0.55f),
                                                fontSize = 11.sp
                                            )
                                            if (item.isUpcomingRelease) {
                                                Text(
                                                    text = "Coming Soon • ${item.countdownBadge}",
                                                    color = CinemaTheme.Gold,
                                                    fontSize = 11.5.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            } else {
                                                Text(
                                                    text = "${CineScoring.format(item.foundersCutScore)} / 5 • ${item.foundersCutVerdict.shortTag}",
                                                    color = item.foundersCutVerdict.tier.accentColor,
                                                    fontSize = 11.5.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                        IconButton(
                                            onClick = { scope.launch { appState.toggleWatchlist(item) } },
                                            modifier = Modifier.size(32.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Close,
                                                contentDescription = "Remove",
                                                tint = Color.White.copy(alpha = 0.6f),
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Change Password
                    item {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(20.dp))
                                .background(CinemaTheme.Surface)
                                .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(20.dp))
                                .padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(7.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Key,
                                    contentDescription = null,
                                    tint = CinemaTheme.Gold,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = "Change Password",
                                    color = Color.White,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }

                            OutlinedTextField(
                                value = currentPassword,
                                onValueChange = { currentPassword = it },
                                placeholder = { Text("Current Password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                shape = RoundedCornerShape(10.dp),
                                colors = cinemaInputColors(),
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = newPassword,
                                onValueChange = { newPassword = it },
                                placeholder = { Text("New Password (min 6 chars)") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                shape = RoundedCornerShape(10.dp),
                                colors = cinemaInputColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            passFeedback?.let { Text(it, color = Color(0xFF4ADE80), fontSize = 12.sp) }
                            passError?.let { Text(it, color = CinemaTheme.HeartRed, fontSize = 12.sp) }

                            OutlinedButton(
                                onClick = {
                                    scope.launch {
                                        passError = null; passFeedback = null
                                        try {
                                            ApiClient.changePassword(currentPassword, newPassword)
                                            currentPassword = ""
                                            newPassword = ""
                                            passFeedback = "Password updated successfully."
                                        } catch (e: Exception) {
                                            passError = e.message
                                        }
                                    }
                                },
                                shape = CircleShape
                            ) {
                                Text("Update Password", color = Color.White, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    // Founders & Privacy Links
                    item {
                        InfoLinksCard(onOpenFounders = onOpenFounders, onOpenPrivacy = onOpenPrivacy)
                    }

                    // Permanent Account Deletion (Google Play & App Store Compliant)
                    item {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(20.dp))
                                .background(CinemaTheme.HeartRed.copy(alpha = 0.09f))
                                .border(1.dp, CinemaTheme.HeartRed.copy(alpha = 0.35f), RoundedCornerShape(20.dp))
                                .padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(7.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Warning,
                                    contentDescription = null,
                                    tint = CinemaTheme.HeartRed,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = "Delete Account Permanently",
                                    color = CinemaTheme.HeartRed,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }

                            Text(
                                text = "Permanently deletes your profile, credentials, Watchlist, and all ${account?.reviewCount ?: 0} of your reviews in The Room. This cannot be undone.",
                                color = Color.White.copy(alpha = 0.74f),
                                fontSize = 12.5.sp
                            )

                            OutlinedTextField(
                                value = deletePassword,
                                onValueChange = { deletePassword = it },
                                placeholder = { Text("Enter your password") },
                                visualTransformation = PasswordVisualTransformation(),
                                singleLine = true,
                                shape = RoundedCornerShape(10.dp),
                                colors = cinemaInputColors(),
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = deleteConfirm,
                                onValueChange = { deleteConfirm = it.uppercase() },
                                placeholder = { Text("Type DELETE to confirm") },
                                singleLine = true,
                                shape = RoundedCornerShape(10.dp),
                                colors = cinemaInputColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            deleteError?.let { Text(it, color = CinemaTheme.HeartRed, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }

                            val canDelete = !isDeleting && deleteConfirm.trim().equals("DELETE", ignoreCase = true)
                            Button(
                                onClick = {
                                    scope.launch {
                                        isDeleting = true
                                        deleteError = null
                                        try {
                                            ApiClient.deleteAccount(deletePassword, deleteConfirm)
                                            deletePassword = ""
                                            deleteConfirm = ""
                                            appState.signOut()
                                            showDeletedAlert = true
                                        } catch (e: Exception) {
                                            deleteError = e.message
                                        } finally {
                                            isDeleting = false
                                        }
                                    }
                                },
                                enabled = canDelete,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = CinemaTheme.HeartRed,
                                    contentColor = Color.White,
                                    disabledContainerColor = CinemaTheme.HeartRed.copy(alpha = 0.32f),
                                    disabledContentColor = Color.White.copy(alpha = 0.6f)
                                ),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth().height(46.dp)
                            ) {
                                Icon(Icons.Filled.Delete, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Permanently Delete My Account", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
        }
    }
}

@Composable
private fun InfoLinksCard(
    onOpenFounders: () -> Unit,
    onOpenPrivacy: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(CinemaTheme.Surface)
            .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(18.dp))
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { onOpenFounders() }
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(Icons.Filled.Movie, contentDescription = null, tint = CinemaTheme.Gold, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(10.dp))
            Text(
                text = "About the Founders — The Sarvan Brothers",
                color = Color.White,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.weight(1f)
            )
            Icon(
                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = null,
                tint = Color.White.copy(alpha = 0.4f)
            )
        }
        HorizontalDivider(color = Color.White.copy(alpha = 0.08f))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { onOpenPrivacy() }
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(Icons.Filled.VerifiedUser, contentDescription = null, tint = CinemaTheme.Gold, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(10.dp))
            Text(
                text = "Privacy Policy",
                color = Color.White,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.weight(1f)
            )
            Icon(
                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = null,
                tint = Color.White.copy(alpha = 0.4f)
            )
        }
    }
}

@Composable
fun cinemaInputColors() = OutlinedTextFieldDefaults.colors(
    focusedContainerColor = CinemaTheme.Background,
    unfocusedContainerColor = CinemaTheme.Background,
    focusedBorderColor = CinemaTheme.Gold,
    unfocusedBorderColor = CinemaTheme.SubtleBorder,
    focusedTextColor = Color.White,
    unfocusedTextColor = Color.White,
    cursorColor = CinemaTheme.Gold,
)
