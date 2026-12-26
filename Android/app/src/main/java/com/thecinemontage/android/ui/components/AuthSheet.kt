package com.thecinemontage.android.ui.components

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.R
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.data.AuthSheetMode
import com.thecinemontage.android.ui.screens.cinemaInputColors
import com.thecinemontage.android.ui.theme.CinemaTheme
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AuthSheet(
    appState: AppState,
    onDismiss: () -> Unit,
    onOpenPrivacy: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var mode by remember(appState.authSheetInitialMode) { mutableStateOf(appState.authSheetInitialMode) }
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var isSubmitting by remember { mutableStateOf(false) }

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
                .padding(horizontal = 22.dp, vertical = 8.dp)
                .navigationBarsPadding(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End
            ) {
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = "Close", tint = CinemaTheme.TextSecondary)
                }
            }

            Image(
                painter = painterResource(id = R.drawable.brand_logo),
                contentDescription = "theCineMontage",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(70.dp)
                    .clip(RoundedCornerShape(18.dp))
                    .border(1.dp, CinemaTheme.GoldText.copy(alpha = 0.45f), RoundedCornerShape(18.dp))
            )

            Text(
                text = if (mode == AuthSheetMode.LOGIN) "Sign in to theCineMontage" else "Join The Room",
                color = CinemaTheme.TextPrimary,
                fontSize = 22.sp,
                fontWeight = FontWeight.Black,
                textAlign = TextAlign.Center
            )

            Text(
                text = if (mode == AuthSheetMode.LOGIN) {
                    "Access your Watchlist, Diary, and rate titles on our stepped scale."
                } else {
                    "Create a free account to rate movies & TV shows in The Room."
                },
                color = CinemaTheme.TextSecondary,
                fontSize = 13.sp,
                textAlign = TextAlign.Center
            )

            // 1-Tap Google Sign-In (auto-verifies email & returns via thecinemontage://oauth?token=...)
            if (appState.oauthGoogleEnabled) {
                Button(
                    onClick = {
                        val intent = Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("${ApiClient.BASE_URL}/api/auth/google?platform=ios")
                        )
                        runCatching { context.startActivity(intent) }
                            .onFailure { errorMessage = "Couldn't open browser for Google sign-in." }
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (CinemaTheme.isLight) Color.White else Color.White,
                        contentColor = Color(0xFF0F172A)
                    ),
                    shape = RoundedCornerShape(13.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(13.dp))
                ) {
                    Text(
                        text = "G",
                        color = Color(0xFF4285F4),
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Black
                    )
                    Spacer(Modifier.width(10.dp))
                    Text(
                        text = "Continue with Google",
                        fontSize = 14.5.sp,
                        fontWeight = FontWeight.Bold
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    HorizontalDivider(modifier = Modifier.weight(1f), color = CinemaTheme.SubtleBorder)
                    Text(
                        text = "OR WITH EMAIL",
                        color = CinemaTheme.TextMuted,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold
                    )
                    HorizontalDivider(modifier = Modifier.weight(1f), color = CinemaTheme.SubtleBorder)
                }
            }

            // Segmented Toggle (Sign In / Create Account)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(CinemaTheme.Surface)
                    .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(12.dp))
                    .padding(4.dp)
            ) {
                listOf(AuthSheetMode.LOGIN to "Sign In", AuthSheetMode.REGISTER to "Create Account").forEach { (tabMode, label) ->
                    val active = mode == tabMode
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(9.dp))
                            .background(if (active) CinemaTheme.Gold else Color.Transparent)
                            .clickable {
                                mode = tabMode
                                errorMessage = null
                            }
                            .padding(vertical = 9.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = label,
                            color = if (active) Color.Black else CinemaTheme.TextSecondary,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            if (mode == AuthSheetMode.REGISTER) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Display Name") },
                    placeholder = { Text("e.g. Aarav Shah") },
                    leadingIcon = { Icon(Icons.Filled.Person, contentDescription = null) },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = cinemaInputColors(),
                    modifier = Modifier.fillMaxWidth()
                )
            }

            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email Address") },
                placeholder = { Text("you@example.com") },
                leadingIcon = { Icon(Icons.Filled.Email, contentDescription = null) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = cinemaInputColors(),
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                placeholder = { Text("Minimum 6 characters") },
                leadingIcon = { Icon(Icons.Filled.Lock, contentDescription = null) },
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = cinemaInputColors(),
                modifier = Modifier.fillMaxWidth()
            )

            errorMessage?.let { err ->
                Text(
                    text = err,
                    color = CinemaTheme.DangerText,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(CinemaTheme.DangerFill)
                        .border(0.8.dp, CinemaTheme.DangerBorder, RoundedCornerShape(12.dp))
                        .padding(12.dp)
                )
            }

            Button(
                onClick = {
                    scope.launch {
                        errorMessage = null
                        isSubmitting = true
                        try {
                            if (mode == AuthSheetMode.LOGIN) {
                                appState.signIn(email.trim(), password)
                            } else {
                                appState.register(name.trim(), email.trim(), password)
                            }
                            onDismiss()
                        } catch (e: Exception) {
                            errorMessage = e.message ?: "Authentication failed."
                        } finally {
                            isSubmitting = false
                        }
                    }
                },
                enabled = !isSubmitting,
                colors = ButtonDefaults.buttonColors(
                    containerColor = CinemaTheme.Gold,
                    contentColor = Color.Black
                ),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().height(50.dp)
            ) {
                if (isSubmitting) {
                    CircularProgressIndicator(
                        color = Color.Black,
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(Modifier.width(8.dp))
                }
                Text(
                    text = if (mode == AuthSheetMode.LOGIN) "Sign In" else "Create Free Account",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold
                )
            }

            if (mode == AuthSheetMode.REGISTER) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "Zero ads. Verify your email inside Account anytime for your Verified Member badge.",
                        color = CinemaTheme.TextMuted,
                        fontSize = 11.sp,
                        textAlign = TextAlign.Center
                    )
                    TextButton(onClick = {
                        onDismiss()
                        onOpenPrivacy()
                    }) {
                        Text("Read Privacy Policy", color = CinemaTheme.GoldText, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
        }
    }
}
