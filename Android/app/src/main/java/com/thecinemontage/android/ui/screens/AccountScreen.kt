package com.thecinemontage.android.ui.screens

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ExitToApp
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.data.AppTheme
import com.thecinemontage.android.data.AuthSheetMode
import com.thecinemontage.android.models.*
import com.thecinemontage.android.ui.theme.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import kotlin.math.min

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AccountScreen(
    appState: AppState,
    onBack: (() -> Unit)? = null,
    onSelectTitle: (PublicTitleDTO) -> Unit,
    onOpenMember: (String) -> Unit,
    onOpenWrapped: () -> Unit,
    onOpenWhyCineMontage: () -> Unit,
    onOpenFounders: () -> Unit,
    onOpenPrivacy: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var account by remember { mutableStateOf<AccountDetailsDTO?>(null) }
    var isRefreshing by remember { mutableStateOf(false) }

    var displayName by remember { mutableStateOf("") }
    var nameFeedback by remember { mutableStateOf<String?>(null) }
    var nameError by remember { mutableStateOf<String?>(null) }

    // Profile Photo Upload (v1.6)
    var isUploadingAvatar by remember { mutableStateOf(false) }
    var avatarFeedback by remember { mutableStateOf<String?>(null) }
    var avatarError by remember { mutableStateOf<String?>(null) }
    var showCodeOfConduct by remember { mutableStateOf(false) }

    // Email Verification OTP (v1.5)
    var verifyCodeSent by remember { mutableStateOf(false) }
    var verifyCodeInput by remember { mutableStateOf("") }
    var isSendingCode by remember { mutableStateOf(false) }
    var isConfirmingCode by remember { mutableStateOf(false) }
    var verifyCooldown by remember { mutableIntStateOf(0) }
    var verifyFeedback by remember { mutableStateOf<String?>(null) }
    var verifyError by remember { mutableStateOf<String?>(null) }

    // Approved Critics Application (v1.5)
    var criticApp by remember { mutableStateOf<CriticApplicationDTO?>(null) }
    var criticPubName by remember { mutableStateOf("") }
    var criticPlatforms by remember { mutableStateOf("") }
    var criticLinks by remember { mutableStateOf("") }
    var criticBio by remember { mutableStateOf("") }
    var isSubmittingCritic by remember { mutableStateOf(false) }
    var showCriticForm by remember { mutableStateOf(false) }
    var criticFeedback by remember { mutableStateOf<String?>(null) }
    var criticError by remember { mutableStateOf<String?>(null) }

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

    val isVerifiedMember = account?.isVerifiedMember ?: appState.user?.isVerifiedMember ?: false
    val isApprovedCritic = account?.isApprovedCritic ?: appState.user?.isApprovedCritic ?: false
    val criticPublicationName = account?.criticPublication ?: appState.user?.criticPublication
    val currentAvatarUrl = account?.resolvedAvatarUrl ?: appState.user?.resolvedAvatarUrl

    LaunchedEffect(verifyCooldown) {
        if (verifyCooldown > 0) {
            delay(1000)
            verifyCooldown -= 1
        }
    }

    suspend fun loadAccount() {
        if (appState.user == null) {
            account = null
            criticApp = null
            return
        }
        runCatching { ApiClient.fetchAccount() }.onSuccess { acc ->
            account = acc
            displayName = acc.name
            appState.user = AuthUser(
                userId = acc.userId,
                email = acc.email,
                name = acc.name,
                avatarUrl = acc.avatarUrl,
                role = acc.role,
                emailVerified = acc.emailVerified,
                isCritic = acc.isCritic,
                criticPublication = acc.criticPublication
            )
        }
        criticApp = runCatching { ApiClient.fetchCriticApplication() }.getOrNull()
    }

    val photoPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            isUploadingAvatar = true
            avatarError = null
            avatarFeedback = null
            try {
                val jpegBytes = withContext(Dispatchers.IO) {
                    val rawBmp = context.contentResolver.openInputStream(uri)?.use { stream ->
                        BitmapFactory.decodeStream(stream)
                    } ?: throw IllegalStateException("Could not read selected image.")
                    val side = min(rawBmp.width, rawBmp.height)
                    val x = (rawBmp.width - side) / 2
                    val y = (rawBmp.height - side) / 2
                    val cropped = Bitmap.createBitmap(rawBmp, x, y, side, side)
                    val scaled = Bitmap.createScaledBitmap(cropped, 256, 256, true)
                    val baos = ByteArrayOutputStream()
                    scaled.compress(Bitmap.CompressFormat.JPEG, 84, baos)
                    if (scaled != cropped) scaled.recycle()
                    if (cropped != rawBmp) cropped.recycle()
                    rawBmp.recycle()
                    baos.toByteArray()
                }
                ApiClient.uploadAvatar(jpegBytes)
                loadAccount()
                avatarFeedback = "Profile photo updated!"
            } catch (e: Exception) {
                avatarError = e.message ?: "Could not upload profile photo."
            } finally {
                isUploadingAvatar = false
            }
        }
    }

    LaunchedEffect(appState.user?.userId) {
        loadAccount()
    }

    if (showDeletedAlert) {
        AlertDialog(
            onDismissRequest = { showDeletedAlert = false },
            containerColor = CinemaTheme.Surface,
            titleContentColor = CinemaTheme.TextPrimary,
            textContentColor = CinemaTheme.TextSecondary,
            title = { Text("Account Deleted", fontWeight = FontWeight.Bold) },
            text = { Text("Your account, watchlist, Watch Diary, and all reviews have been permanently removed.") },
            confirmButton = {
                TextButton(onClick = { showDeletedAlert = false }) {
                    Text("OK", color = CinemaTheme.GoldText, fontWeight = FontWeight.Bold)
                }
            }
        )
    }

    if (showSignOutConfirm) {
        AlertDialog(
            onDismissRequest = { showSignOutConfirm = false },
            containerColor = CinemaTheme.Surface,
            titleContentColor = CinemaTheme.TextPrimary,
            textContentColor = CinemaTheme.TextSecondary,
            title = { Text("Sign Out?", fontWeight = FontWeight.Bold) },
            text = { Text("You'll need to sign back in to manage your Watchlist, Diary, Notify Me alerts, or rate titles.") },
            dismissButton = {
                TextButton(onClick = { showSignOutConfirm = false }) {
                    Text("Cancel", color = CinemaTheme.TextSecondary)
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showSignOutConfirm = false
                        appState.signOut()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.DangerRed, contentColor = Color.White)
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
        val columnModifier = if (isWide) Modifier.widthIn(max = 720.dp).fillMaxSize() else Modifier.fillMaxSize()

        Column(modifier = columnModifier) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (onBack != null) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .cinemaGlassPill()
                                .clickable { onBack() },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = CinemaTheme.TextPrimary)
                        }
                    }
                    Text("Account", color = CinemaTheme.TextPrimary, fontSize = if (onBack != null) 22.sp else 30.sp, fontWeight = FontWeight.Black)
                }
                if (onBack == null) {
                    QuickActionsMenuButton(appState = appState, onOpenWrapped = onOpenWrapped)
                }
            }

            if (appState.user == null) {
                LazyColumn(
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(18.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    item {
                        Column(
                            modifier = Modifier.fillMaxWidth().cinemaCard(cornerRadius = 22.dp).padding(22.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Icon(Icons.Filled.AccountCircle, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(54.dp))
                            Text("Your theCineMontage Account", color = CinemaTheme.TextPrimary, fontSize = 21.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center)
                            Text("Sign in with Google or email to build your Watchlist, Watch Diary, rate titles in The Room, and apply as an Approved Critic.", color = CinemaTheme.TextSecondary, fontSize = 13.5.sp, textAlign = TextAlign.Center)
                            Row(modifier = Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Button(
                                    onClick = { appState.presentAuth(AuthSheetMode.REGISTER) },
                                    colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.Gold, contentColor = Color.Black),
                                    shape = CircleShape,
                                    modifier = Modifier.weight(1f).height(46.dp)
                                ) { Text("Create Account", fontWeight = FontWeight.Bold) }
                                OutlinedButton(
                                    onClick = { appState.presentAuth(AuthSheetMode.LOGIN) },
                                    shape = CircleShape,
                                    modifier = Modifier.weight(1f).height(46.dp)
                                ) { Text("Sign In", color = CinemaTheme.TextPrimary, fontWeight = FontWeight.Bold) }
                            }
                        }
                    }
                    item { AppearanceCard(appState) }
                    item { InfoLinksCard(onOpenWhyCineMontage, onOpenFounders, { showCodeOfConduct = true }, onOpenPrivacy) }
                }
            } else {
                val signedUser = appState.user!!
                PullToRefreshBox(
                    isRefreshing = isRefreshing,
                    onRefresh = {
                        scope.launch {
                            isRefreshing = true
                            loadAccount()
                            appState.refreshUserLibrary()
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
                        // 1. Profile Card with Badges + Quick Links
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
                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(56.dp)
                                            .clickable(enabled = !isUploadingAvatar) {
                                                photoPickerLauncher.launch(
                                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                                )
                                            }
                                    ) {
                                        UserAvatar(
                                            name = signedUser.name,
                                            avatarUrl = currentAvatarUrl,
                                            size = 56.dp,
                                            isCritic = isApprovedCritic,
                                            ringColor = if (isApprovedCritic) CinemaTheme.PurpleAccent.copy(alpha = 0.6f) else CinemaTheme.Gold.copy(alpha = 0.5f)
                                        )
                                        if (isUploadingAvatar) {
                                            Box(
                                                modifier = Modifier
                                                    .matchParentSize()
                                                    .clip(CircleShape)
                                                    .background(Color.Black.opacityFallback(0.55f)),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
                                            }
                                        } else {
                                            Box(
                                                modifier = Modifier
                                                    .align(Alignment.BottomEnd)
                                                    .size(20.dp)
                                                    .clip(CircleShape)
                                                    .background(CinemaTheme.Gold)
                                                    .border(1.5.dp, CinemaTheme.Surface, CircleShape),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Icon(Icons.Filled.PhotoCamera, contentDescription = "Change Photo", tint = Color.Black, modifier = Modifier.size(11.dp))
                                            }
                                        }
                                    }
                                    Spacer(Modifier.width(12.dp))
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                            Text(signedUser.name, color = CinemaTheme.TextPrimary, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            if (isApprovedCritic) CriticBadge(iconSize = 13.dp)
                                            else if (isVerifiedMember) VerifiedBadge(iconSize = 13.dp)
                                        }
                                        Text(signedUser.email, color = CinemaTheme.TextMuted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        if (isApprovedCritic) {
                                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                CriticBadge(pill = true)
                                                criticPublicationName?.takeIf { it.isNotBlank() }?.let { pub ->
                                                    Text(pub, color = CinemaTheme.PurpleAccent, fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                }
                                            }
                                        } else if (isVerifiedMember) {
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
                                    }
                                    Spacer(Modifier.width(8.dp))
                                    Row(
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.DangerFill)
                                            .border(0.9.dp, CinemaTheme.DangerBorder, CircleShape)
                                            .clickable { showSignOutConfirm = true }
                                            .padding(horizontal = 11.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Icon(Icons.AutoMirrored.Filled.ExitToApp, contentDescription = null, tint = CinemaTheme.DangerText, modifier = Modifier.size(14.dp))
                                        Text("Sign Out", color = CinemaTheme.DangerText, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                                    }
                                }

                                // Profile Photo Actions
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Row(
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.SubtleFill)
                                            .border(0.9.dp, CinemaTheme.SubtleBorder, CircleShape)
                                            .clickable(enabled = !isUploadingAvatar) {
                                                photoPickerLauncher.launch(
                                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                                )
                                            }
                                            .padding(horizontal = 12.dp, vertical = 7.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                                    ) {
                                        Icon(Icons.Filled.AddAPhoto, contentDescription = null, tint = CinemaTheme.TextPrimary, modifier = Modifier.size(13.dp))
                                        Text(if (currentAvatarUrl != null) "Change Photo" else "Upload Photo", color = CinemaTheme.TextPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                                    }

                                    if (currentAvatarUrl != null) {
                                        Text(
                                            text = "Remove Photo",
                                            color = CinemaTheme.DangerText,
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(CinemaTheme.DangerFill)
                                                .clickable(enabled = !isUploadingAvatar) {
                                                    scope.launch {
                                                        isUploadingAvatar = true
                                                        avatarError = null; avatarFeedback = null
                                                        try {
                                                            ApiClient.removeAvatar()
                                                            loadAccount()
                                                            avatarFeedback = "Profile photo removed."
                                                        } catch (e: Exception) {
                                                            avatarError = e.message
                                                        } finally {
                                                            isUploadingAvatar = false
                                                        }
                                                    }
                                                }
                                                .padding(horizontal = 11.dp, vertical = 7.dp)
                                        )
                                    }
                                }
                                avatarFeedback?.let { Text(it, color = CinemaTheme.EmeraldText, fontSize = 12.sp) }
                                avatarError?.let { Text(it, color = CinemaTheme.DangerRed, fontSize = 12.sp) }

                                HorizontalDivider(color = CinemaTheme.SubtleBorder)

                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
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
                                            containerColor = if (CinemaTheme.isLight) CinemaTheme.TextPrimary else Color.White,
                                            contentColor = if (CinemaTheme.isLight) Color.White else Color.Black
                                        ),
                                        shape = RoundedCornerShape(10.dp),
                                        modifier = Modifier.height(52.dp)
                                    ) { Text("Save", fontWeight = FontWeight.Bold) }
                                }
                                nameFeedback?.let { Text(it, color = CinemaTheme.EmeraldText, fontSize = 12.sp) }
                                nameError?.let { Text(it, color = CinemaTheme.DangerRed, fontSize = 12.sp) }

                                // Quick Links: Profile & Followers + Diary & Wrapped
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    Row(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(CinemaTheme.SubtleFill)
                                            .border(0.8.dp, CinemaTheme.GoldText.copy(alpha = 0.32f), RoundedCornerShape(12.dp))
                                            .clickable { onOpenMember(signedUser.userId) }
                                            .padding(vertical = 10.dp),
                                        horizontalArrangement = Arrangement.Center,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(Icons.Filled.Groups, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(15.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("Profile & Followers", color = CinemaTheme.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                    }
                                    Row(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(CinemaTheme.Indigo.copy(alpha = 0.14f))
                                            .border(0.8.dp, CinemaTheme.Indigo.copy(alpha = 0.38f), RoundedCornerShape(12.dp))
                                            .clickable { onOpenWrapped() }
                                            .padding(vertical = 10.dp),
                                        horizontalArrangement = Arrangement.Center,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(Icons.Filled.AutoStories, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(15.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("Diary & Wrapped", color = CinemaTheme.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }

                        // 2. Email Verification Card (Standard -> Verified Member ✓)
                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(CinemaTheme.Surface)
                                    .border(
                                        1.dp,
                                        if (isVerifiedMember) CinemaTheme.SkyBadge.copy(alpha = 0.42f) else CinemaTheme.SubtleBorder,
                                        RoundedCornerShape(20.dp)
                                    )
                                    .padding(18.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                        Icon(
                                            imageVector = if (isVerifiedMember) Icons.Filled.Verified else Icons.Filled.MarkEmailRead,
                                            contentDescription = null,
                                            tint = if (isVerifiedMember) CinemaTheme.SkyBadge else CinemaTheme.TextPrimary,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Text("Email Verification", color = if (isVerifiedMember) CinemaTheme.SkyBadge else CinemaTheme.TextPrimary, fontSize = 16.5.sp, fontWeight = FontWeight.Bold)
                                    }
                                    if (isVerifiedMember) VerifiedBadge(pill = true)
                                }

                                if (isVerifiedMember) {
                                    Text(
                                        text = "Your email is verified. Your Verified Member badge appears on all your Room reviews and unlocks Approved Critic applications.",
                                        color = CinemaTheme.TextSecondary,
                                        fontSize = 12.5.sp,
                                        lineHeight = 18.sp
                                    )
                                } else {
                                    Text(
                                        text = "Verify ${signedUser.email} with a 6-digit code to upgrade to Verified Member (✓) and unlock Approved Critic applications.",
                                        color = CinemaTheme.TextSecondary,
                                        fontSize = 12.5.sp,
                                        lineHeight = 18.sp
                                    )

                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                        Button(
                                            onClick = {
                                                scope.launch {
                                                    isSendingCode = true; verifyError = null; verifyFeedback = null
                                                    try {
                                                        val res = ApiClient.sendEmailVerificationCode()
                                                        if (res.alreadyVerified == true) {
                                                            verifyFeedback = "Your email is already verified!"
                                                            loadAccount()
                                                        } else {
                                                            verifyCodeSent = true
                                                            verifyFeedback = res.message ?: "6-digit code sent to your email."
                                                            verifyCooldown = res.cooldownSeconds ?: 60
                                                        }
                                                    } catch (e: Exception) {
                                                        verifyError = e.message
                                                    } finally {
                                                        isSendingCode = false
                                                    }
                                                }
                                            },
                                            enabled = !isSendingCode && verifyCooldown == 0,
                                            colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.SkyBadge, contentColor = Color.White),
                                            shape = CircleShape
                                        ) {
                                            Text(
                                                text = when {
                                                    verifyCooldown > 0 -> "Resend in ${verifyCooldown}s"
                                                    verifyCodeSent -> "Resend Code"
                                                    else -> "Send 6-Digit Code"
                                                },
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.Black
                                            )
                                        }
                                        if (verifyCodeSent) {
                                            Text("Check inbox & spam", color = CinemaTheme.TextMuted, fontSize = 11.sp)
                                        }
                                    }

                                    if (verifyCodeSent) {
                                        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                            OutlinedTextField(
                                                value = verifyCodeInput,
                                                onValueChange = { raw -> verifyCodeInput = raw.filter { it.isDigit() }.take(6) },
                                                placeholder = { Text("6-digit code") },
                                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                                singleLine = true,
                                                shape = RoundedCornerShape(10.dp),
                                                colors = cinemaInputColors(),
                                                modifier = Modifier.weight(1f)
                                            )
                                            Button(
                                                onClick = {
                                                    scope.launch {
                                                        isConfirmingCode = true; verifyError = null; verifyFeedback = null
                                                        try {
                                                            val res = ApiClient.confirmEmailVerificationCode(verifyCodeInput)
                                                            res.user?.let { appState.user = it }
                                                            verifyCodeInput = ""
                                                            verifyCodeSent = false
                                                            verifyFeedback = res.message ?: "Email verified!"
                                                            loadAccount()
                                                        } catch (e: Exception) {
                                                            verifyError = e.message
                                                        } finally {
                                                            isConfirmingCode = false
                                                        }
                                                    }
                                                },
                                                enabled = verifyCodeInput.length == 6 && !isConfirmingCode,
                                                colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.Gold, contentColor = Color.Black),
                                                shape = RoundedCornerShape(10.dp),
                                                modifier = Modifier.height(52.dp)
                                            ) { Text("Verify", fontWeight = FontWeight.Black) }
                                        }
                                    }

                                    verifyFeedback?.let { Text(it, color = CinemaTheme.EmeraldText, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                                    verifyError?.let { Text(it, color = CinemaTheme.DangerRed, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                                }
                            }
                        }

                        // 3. Approved Critics Program Card
                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(CinemaTheme.Surface)
                                    .border(
                                        1.dp,
                                        if (isApprovedCritic) CinemaTheme.PurpleAccent.copy(alpha = 0.45f) else CinemaTheme.SubtleBorder,
                                        RoundedCornerShape(20.dp)
                                    )
                                    .padding(18.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                        Icon(Icons.Filled.Star, contentDescription = null, tint = CinemaTheme.PurpleAccent, modifier = Modifier.size(18.dp))
                                        Text("Approved Critics Program", color = CinemaTheme.PurpleAccent, fontSize = 16.5.sp, fontWeight = FontWeight.Bold)
                                    }
                                    if (isApprovedCritic) {
                                        CriticBadge(pill = true)
                                    } else {
                                        criticApp?.let { app ->
                                            val pillColor = when (app.status.uppercase()) {
                                                "APPROVED" -> CinemaTheme.PurpleAccent
                                                "PENDING" -> CinemaTheme.GoldText
                                                "DECLINED" -> CinemaTheme.DangerRed
                                                else -> Color(0xFFF97316)
                                            }
                                            Text(
                                                text = if (app.status.equals("PENDING", true)) "PENDING REVIEW" else app.status.uppercase(),
                                                color = pillColor,
                                                fontSize = 9.5.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                modifier = Modifier
                                                    .clip(CircleShape)
                                                    .background(pillColor.copy(alpha = 0.15f))
                                                    .border(0.8.dp, pillColor.copy(alpha = 0.4f), CircleShape)
                                                    .padding(horizontal = 8.dp, vertical = 3.dp)
                                            )
                                        }
                                    }
                                }

                                when {
                                    isApprovedCritic -> {
                                        criticPublicationName?.takeIf { it.isNotBlank() }?.let { pub ->
                                            Text("Publication / Outlet: $pub", color = CinemaTheme.TextPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.Bold)
                                        }
                                        Text("Your ratings automatically power the Approved Critics score across every movie & TV series and unlock co-branded Critic Verdict Cards.", color = CinemaTheme.TextSecondary, fontSize = 12.5.sp, lineHeight = 18.sp)
                                        Button(
                                            onClick = {
                                                runCatching {
                                                    context.startActivity(
                                                        android.content.Intent(
                                                            android.content.Intent.ACTION_VIEW,
                                                            android.net.Uri.parse("https://thecinemontage.com/account#critic-import")
                                                        )
                                                    )
                                                }
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.PurpleAccent, contentColor = Color.White),
                                            shape = RoundedCornerShape(12.dp),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Icon(Icons.Filled.RssFeed, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(7.dp))
                                            Text("Import Reviews from Your Website ↗", fontSize = 12.5.sp, fontWeight = FontWeight.Black)
                                        }
                                    }
                                    !isVerifiedMember -> {
                                        Text("Publish film & TV critiques on YouTube, Rotten Tomatoes, IGN, Letterboxd, Substack, or your own outlet? Apply for free to power the Approved Critics score.", color = CinemaTheme.TextSecondary, fontSize = 12.5.sp, lineHeight = 18.sp)
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(12.dp))
                                                .background(CinemaTheme.Elevated)
                                                .padding(12.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(Icons.Filled.Lock, contentDescription = null, tint = CinemaTheme.TextMuted, modifier = Modifier.size(16.dp))
                                            Text("Verify your email above first to unlock the Critic application.", color = CinemaTheme.TextMuted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                        }
                                    }
                                    criticApp != null && (criticApp!!.status.equals("PENDING", true) || !showCriticForm) -> {
                                        val app = criticApp!!
                                        Text("Outlet: ${app.publicationName}", color = CinemaTheme.TextPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.Bold)
                                        if (app.status.equals("PENDING", true)) {
                                            Text("Your application is under review by The Sarvan Brothers. Once approved, your Critic badge activates automatically.", color = CinemaTheme.TextSecondary, fontSize = 12.5.sp, lineHeight = 18.sp)
                                        } else {
                                            Text(app.adminNotes?.takeIf { it.isNotBlank() } ?: "You may submit an updated application below.", color = CinemaTheme.TextSecondary, fontSize = 12.5.sp)
                                            Button(
                                                onClick = {
                                                    criticPubName = app.publicationName
                                                    criticPlatforms = app.existingPlatforms.orEmpty()
                                                    criticLinks = app.portfolioLinks
                                                    criticBio = app.bio
                                                    showCriticForm = true
                                                },
                                                colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.PurpleAccent, contentColor = Color.White),
                                                shape = CircleShape
                                            ) { Text("Update & Reapply", fontSize = 12.sp, fontWeight = FontWeight.Black) }
                                        }
                                    }
                                    else -> {
                                        Text("Verified Members who publish film & TV criticism can apply for free to join our Approved Critics panel.", color = CinemaTheme.TextSecondary, fontSize = 12.5.sp, lineHeight = 18.sp)
                                        if (!showCriticForm) {
                                            Button(
                                                onClick = { showCriticForm = true },
                                                colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.PurpleAccent, contentColor = Color.White),
                                                shape = CircleShape
                                            ) {
                                                Icon(Icons.Filled.Star, contentDescription = null, modifier = Modifier.size(15.dp))
                                                Spacer(Modifier.width(6.dp))
                                                Text("Apply to Become a Critic", fontSize = 12.5.sp, fontWeight = FontWeight.Black)
                                            }
                                        } else {
                                            OutlinedTextField(value = criticPubName, onValueChange = { criticPubName = it }, placeholder = { Text("Publication, Channel, or Handle *") }, singleLine = true, shape = RoundedCornerShape(10.dp), colors = cinemaInputColors(), modifier = Modifier.fillMaxWidth())
                                            OutlinedTextField(value = criticPlatforms, onValueChange = { criticPlatforms = it }, placeholder = { Text("Existing Platforms (RT, IGN, IMDb, YouTube)") }, singleLine = true, shape = RoundedCornerShape(10.dp), colors = cinemaInputColors(), modifier = Modifier.fillMaxWidth())
                                            OutlinedTextField(value = criticLinks, onValueChange = { criticLinks = it }, placeholder = { Text("Links to Past Reviews / Portfolio *") }, minLines = 2, maxLines = 4, shape = RoundedCornerShape(10.dp), colors = cinemaInputColors(), modifier = Modifier.fillMaxWidth())
                                            OutlinedTextField(value = criticBio, onValueChange = { criticBio = it }, placeholder = { Text("Short Critic Bio (min 20 chars) *") }, minLines = 3, maxLines = 5, shape = RoundedCornerShape(10.dp), colors = cinemaInputColors(), modifier = Modifier.fillMaxWidth())
                                            Row(
                                                modifier = Modifier.clickable { showCodeOfConduct = true },
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                                            ) {
                                                Icon(Icons.Filled.Gavel, contentDescription = null, tint = CinemaTheme.PurpleAccent, modifier = Modifier.size(13.dp))
                                                Text("Read Critics Code of Conduct", color = CinemaTheme.PurpleAccent, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                                            }
                                            criticFeedback?.let { Text(it, color = CinemaTheme.EmeraldText, fontSize = 12.sp) }
                                            criticError?.let { Text(it, color = CinemaTheme.DangerRed, fontSize = 12.sp) }
                                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                                Button(
                                                    onClick = {
                                                        val pub = criticPubName.trim()
                                                        val links = criticLinks.trim()
                                                        val bio = criticBio.trim()
                                                        criticError = null; criticFeedback = null
                                                        if (pub.length < 2) { criticError = "Enter your publication or handle."; return@Button }
                                                        if (links.length < 5) { criticError = "Provide at least one portfolio link."; return@Button }
                                                        if (bio.length < 20) { criticError = "Write a bio of at least 20 characters."; return@Button }
                                                        scope.launch {
                                                            isSubmittingCritic = true
                                                            try {
                                                                val res = ApiClient.submitCriticApplication(pub, criticPlatforms.trim(), links, bio)
                                                                criticApp = res.application
                                                                criticFeedback = res.message ?: "Application submitted!"
                                                                showCriticForm = false
                                                            } catch (e: Exception) {
                                                                criticError = e.message
                                                            } finally {
                                                                isSubmittingCritic = false
                                                            }
                                                        }
                                                    },
                                                    enabled = !isSubmittingCritic,
                                                    colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.PurpleAccent, contentColor = Color.White),
                                                    shape = CircleShape
                                                ) { Text(if (isSubmittingCritic) "Submitting…" else "Submit Application", fontSize = 12.sp, fontWeight = FontWeight.Black) }
                                                TextButton(onClick = { showCriticForm = false; criticError = null }) {
                                                    Text("Cancel", color = CinemaTheme.TextMuted)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // 3b. Universal Bulk Ratings & Reviews Importer (Routes to Browser on theCineMontage Web)
                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(CinemaTheme.Surface)
                                    .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(20.dp))
                                    .padding(18.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                        Icon(Icons.Filled.UploadFile, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(18.dp))
                                        Text("Import Your Ratings", color = CinemaTheme.TextPrimary, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                                    }
                                    Text(
                                        text = "Letterboxd · IMDb · CSV",
                                        color = CinemaTheme.GoldText,
                                        fontSize = 9.5.sp,
                                        fontWeight = FontWeight.Black,
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.Gold.copy(alpha = 0.14f))
                                            .padding(horizontal = 8.dp, vertical = 3.dp)
                                    )
                                }
                                Text(
                                    text = "Transfer your existing ratings & reviews in bulk from Letterboxd (.zip / CSV), IMDb (ratings.csv), or our Excel/CSV template on theCineMontage Web. Imported scores sync straight back to this app automatically.",
                                    color = CinemaTheme.TextSecondary,
                                    fontSize = 12.5.sp,
                                    lineHeight = 18.sp
                                )
                                Button(
                                    onClick = {
                                        runCatching {
                                            context.startActivity(
                                                android.content.Intent(
                                                    android.content.Intent.ACTION_VIEW,
                                                    android.net.Uri.parse("https://thecinemontage.com/account#import-ratings")
                                                )
                                            )
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.Gold, contentColor = Color.Black),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.AutoMirrored.Filled.OpenInNew, contentDescription = null, modifier = Modifier.size(15.dp))
                                    Spacer(Modifier.width(7.dp))
                                    Text("Open Bulk Importer in Browser", fontSize = 13.sp, fontWeight = FontWeight.Black)
                                }
                            }
                        }

                        // 4. Appearance Card (Dark Default / Cool Slate Light)
                        item { AppearanceCard(appState) }

                        // 5. My Watchlist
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
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                    Icon(Icons.Filled.Bookmark, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(18.dp))
                                    Text("My Watchlist (${appState.watchlistTitles.size})", color = CinemaTheme.TextPrimary, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                                }
                                if (appState.watchlistTitles.isEmpty()) {
                                    Text("Tap Watchlist on any movie or TV series to save it here.", color = CinemaTheme.TextMuted, fontSize = 13.sp)
                                } else {
                                    appState.watchlistTitles.forEach { item ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(12.dp))
                                                .background(CinemaTheme.Elevated)
                                                .clickable { onSelectTitle(item) }
                                                .padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            AsyncImage(
                                                model = item.posterUrl,
                                                contentDescription = item.title,
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier.width(44.dp).height(66.dp).clip(RoundedCornerShape(8.dp))
                                            )
                                            Spacer(Modifier.width(12.dp))
                                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                                Text(item.title, color = CinemaTheme.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                Text("${item.type.displayName} • ${item.formattedReleaseBadge}", color = CinemaTheme.TextMuted, fontSize = 11.sp)
                                                if (item.isUpcomingRelease) {
                                                    Text("Coming Soon • ${item.countdownBadge}", color = CinemaTheme.GoldText, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                                                } else {
                                                    Text("${CineScoring.format(item.foundersCutScore)} / 5 • ${item.foundersCutVerdict.shortTag}", color = item.foundersCutVerdict.tier.accentColor, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                                                }
                                            }
                                            IconButton(onClick = { scope.launch { appState.toggleWatchlist(item) } }, modifier = Modifier.size(32.dp)) {
                                                Icon(Icons.Filled.Close, contentDescription = "Remove", tint = CinemaTheme.TextMuted, modifier = Modifier.size(16.dp))
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // 6. Change Password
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
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                    Icon(Icons.Filled.Key, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(18.dp))
                                    Text("Change Password", color = CinemaTheme.TextPrimary, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                                }
                                OutlinedTextField(value = currentPassword, onValueChange = { currentPassword = it }, placeholder = { Text("Current Password") }, visualTransformation = PasswordVisualTransformation(), singleLine = true, shape = RoundedCornerShape(10.dp), colors = cinemaInputColors(), modifier = Modifier.fillMaxWidth())
                                OutlinedTextField(value = newPassword, onValueChange = { newPassword = it }, placeholder = { Text("New Password (min 6 chars)") }, visualTransformation = PasswordVisualTransformation(), singleLine = true, shape = RoundedCornerShape(10.dp), colors = cinemaInputColors(), modifier = Modifier.fillMaxWidth())
                                passFeedback?.let { Text(it, color = CinemaTheme.EmeraldText, fontSize = 12.sp) }
                                passError?.let { Text(it, color = CinemaTheme.DangerRed, fontSize = 12.sp) }
                                OutlinedButton(
                                    onClick = {
                                        scope.launch {
                                            passError = null; passFeedback = null
                                            try {
                                                ApiClient.changePassword(currentPassword, newPassword)
                                                currentPassword = ""; newPassword = ""
                                                passFeedback = "Password updated successfully."
                                            } catch (e: Exception) {
                                                passError = e.message
                                            }
                                        }
                                    },
                                    shape = CircleShape
                                ) { Text("Update Password", color = CinemaTheme.TextPrimary, fontWeight = FontWeight.Bold) }
                            }
                        }

                        // 7. Blocked Users Management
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
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                    Icon(Icons.Filled.Block, contentDescription = null, tint = CinemaTheme.DangerRed, modifier = Modifier.size(18.dp))
                                    Text("Blocked Users (${appState.blockedUsers.size})", color = CinemaTheme.TextPrimary, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                                }
                                if (appState.blockedUsers.isEmpty()) {
                                    Text("You haven't blocked anyone. You can block a user from their profile or any Room review.", color = CinemaTheme.TextMuted, fontSize = 12.5.sp)
                                } else {
                                    appState.blockedUsers.forEach { blocked ->
                                        Row(
                                            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(CinemaTheme.Elevated).padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(blocked.name, color = CinemaTheme.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                            TextButton(onClick = { scope.launch { appState.unblockUser(blocked.id) } }) {
                                                Text("Unblock", color = CinemaTheme.GoldText, fontWeight = FontWeight.Bold)
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // 8. Info Links
                        item { InfoLinksCard(onOpenWhyCineMontage, onOpenFounders, { showCodeOfConduct = true }, onOpenPrivacy) }

                        // 9. Permanent Account Deletion (OAuth-Aware)
                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(CinemaTheme.DangerFill)
                                    .border(1.dp, CinemaTheme.DangerBorder, RoundedCornerShape(20.dp))
                                    .padding(18.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                    Icon(Icons.Filled.Warning, contentDescription = null, tint = CinemaTheme.DangerRed, modifier = Modifier.size(18.dp))
                                    Text("Delete Account Permanently", color = CinemaTheme.DangerRed, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                                }
                                Text("Permanently deletes your profile, credentials, Watchlist, Watch Diary, and all ${account?.reviewCount ?: 0} of your reviews. This cannot be undone.", color = CinemaTheme.DangerText, fontSize = 12.5.sp)
                                if (account?.isOAuthUser != true) {
                                    OutlinedTextField(value = deletePassword, onValueChange = { deletePassword = it }, placeholder = { Text("Enter your password") }, visualTransformation = PasswordVisualTransformation(), singleLine = true, shape = RoundedCornerShape(10.dp), colors = cinemaInputColors(), modifier = Modifier.fillMaxWidth())
                                } else {
                                    Text("Signed in via Google or Apple — just type DELETE below to confirm.", color = CinemaTheme.GoldText, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                                }
                                OutlinedTextField(value = deleteConfirm, onValueChange = { deleteConfirm = it.uppercase() }, placeholder = { Text("Type DELETE to confirm") }, singleLine = true, shape = RoundedCornerShape(10.dp), colors = cinemaInputColors(), modifier = Modifier.fillMaxWidth())
                                deleteError?.let { Text(it, color = CinemaTheme.DangerRed, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                                val canDelete = !isDeleting && deleteConfirm.trim().equals("DELETE", ignoreCase = true)
                                Button(
                                    onClick = {
                                        scope.launch {
                                            isDeleting = true; deleteError = null
                                            try {
                                                ApiClient.deleteAccount(deletePassword, deleteConfirm)
                                                deletePassword = ""; deleteConfirm = ""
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
                                        containerColor = Color(0xFFDC2626),
                                        contentColor = Color.White,
                                        disabledContainerColor = Color(0xFFDC2626).copy(alpha = 0.42f),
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

    if (showCodeOfConduct) {
        CriticsCodeOfConductSheet(onDismiss = { showCodeOfConduct = false })
    }
}

private fun Color.opacityFallback(alpha: Float): Color = this.copy(alpha = alpha)

@Composable
private fun AppearanceCard(appState: AppState) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(CinemaTheme.Surface)
            .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(20.dp))
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                Icon(Icons.Filled.Contrast, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(18.dp))
                Text("Appearance", color = CinemaTheme.TextPrimary, fontSize = 17.sp, fontWeight = FontWeight.Bold)
            }
            Text(if (appState.theme == AppTheme.DARK) "Dark (Default)" else "Cool Slate Light", color = CinemaTheme.TextMuted, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            listOf(AppTheme.DARK to "Dark Mode", AppTheme.LIGHT to "Light Mode").forEach { (opt, label) ->
                val selected = appState.theme == opt
                val bg = when {
                    selected && opt == AppTheme.DARK -> CinemaTheme.Gold
                    selected && opt == AppTheme.LIGHT -> CinemaTheme.Indigo
                    else -> CinemaTheme.Elevated
                }
                val fg = when {
                    selected && opt == AppTheme.DARK -> Color.Black
                    selected && opt == AppTheme.LIGHT -> Color.White
                    else -> CinemaTheme.TextPrimary
                }
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .background(bg)
                        .border(if (selected) 0.dp else 1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(12.dp))
                        .clickable { appState.updateTheme(opt) }
                        .padding(vertical = 11.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(if (opt == AppTheme.DARK) Icons.Filled.Contrast else Icons.Filled.LightMode, contentDescription = null, tint = fg, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(label, color = fg, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun InfoLinksCard(
    onOpenWhyCineMontage: () -> Unit,
    onOpenFounders: () -> Unit,
    onOpenCodeOfConduct: () -> Unit,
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
            modifier = Modifier.fillMaxWidth().clickable { onOpenWhyCineMontage() }.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(Icons.Filled.WorkspacePremium, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(10.dp))
            Text("Why CineMontage — Compare Platforms", color = CinemaTheme.GoldText, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = CinemaTheme.GoldText.copy(alpha = 0.65f))
        }
        HorizontalDivider(color = CinemaTheme.SubtleBorder)
        Row(
            modifier = Modifier.fillMaxWidth().clickable { onOpenFounders() }.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(Icons.Filled.Movie, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(10.dp))
            Text("About the Founders — The Sarvan Brothers", color = CinemaTheme.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = CinemaTheme.TextMuted)
        }
        HorizontalDivider(color = CinemaTheme.SubtleBorder)
        Row(
            modifier = Modifier.fillMaxWidth().clickable { onOpenCodeOfConduct() }.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(Icons.Filled.Gavel, contentDescription = null, tint = CinemaTheme.PurpleAccent, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(10.dp))
            Text("Critics Code of Conduct", color = CinemaTheme.PurpleAccent, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = CinemaTheme.TextMuted)
        }
        HorizontalDivider(color = CinemaTheme.SubtleBorder)
        Row(
            modifier = Modifier.fillMaxWidth().clickable { onOpenPrivacy() }.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(Icons.Filled.VerifiedUser, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(10.dp))
            Text("Privacy Policy", color = CinemaTheme.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = CinemaTheme.TextMuted)
        }
    }
}

@Composable
fun cinemaInputColors() = OutlinedTextFieldDefaults.colors(
    focusedContainerColor = CinemaTheme.InputFill,
    unfocusedContainerColor = CinemaTheme.InputFill,
    focusedBorderColor = CinemaTheme.Gold,
    unfocusedBorderColor = CinemaTheme.SubtleBorder,
    focusedTextColor = CinemaTheme.TextPrimary,
    unfocusedTextColor = CinemaTheme.TextPrimary,
    cursorColor = CinemaTheme.Gold,
)
