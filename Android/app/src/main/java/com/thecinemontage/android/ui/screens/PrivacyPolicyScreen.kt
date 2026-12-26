package com.thecinemontage.android.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.cinemaCard
import com.thecinemontage.android.ui.theme.cinemaGlassPill

@Composable
fun PrivacyPolicyScreen(onBack: () -> Unit) {
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CinemaTheme.Background)
            .statusBarsPadding()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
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
                text = "Privacy Policy",
                color = CinemaTheme.TextPrimary,
                fontSize = 19.sp,
                fontWeight = FontWeight.Black
            )
        }

        LazyColumn(
            contentPadding = PaddingValues(18.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(Icons.Filled.Shield, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(14.dp))
                        Text("PRIVACY POLICY", color = CinemaTheme.GoldText, fontSize = 10.5.sp, fontWeight = FontWeight.ExtraBold)
                    }
                    Text("Your Privacy on theCineMontage", color = CinemaTheme.TextPrimary, fontSize = 22.sp, fontWeight = FontWeight.Black)
                    Text(
                        "Applies to theCineMontage Web, iOS & Android Apps • Zero Ads & Zero Trackers",
                        color = CinemaTheme.TextMuted,
                        fontSize = 12.sp
                    )
                }
            }

            item {
                PolicySection(
                    "1. Information We Collect",
                    "You can browse theCineMontage, read The Founder's Cut, and read reviews in The Room as a guest without sharing personal data. If you create an account, we store only your display name, email address, securely hashed password (or OAuth link), your Watchlist, Watch Diary, and the reviews you publish."
                )
            }

            item {
                PolicySection(
                    "2. Zero Ads & Zero Tracking",
                    "We never serve third-party ads, never collect advertising identifiers, never sell your data, and never track you across other apps or websites."
                )
            }

            item {
                PolicySection(
                    "3. Permanent Account Deletion",
                    "You can permanently delete your entire account directly inside the Account tab at any time. Deleting your account immediately removes your profile, sign-in credentials, Watchlist, Watch Diary, and all reviews from our servers."
                )
            }

            item {
                PolicySection(
                    "4. Security & Storage",
                    "Your session token is encrypted using hardware-backed Android Keystore AES-GCM, passwords are salted and hashed with bcrypt, and all API communication uses HTTPS."
                )
            }

            item {
                PolicySection(
                    "5. Contact",
                    "Questions or data requests: parth.sarvan@icloud.com"
                )
            }

            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .cinemaCard(cornerRadius = 14.dp, accentBorder = CinemaTheme.Gold)
                        .clickable {
                            runCatching {
                                context.startActivity(
                                    Intent(Intent.ACTION_VIEW, Uri.parse("https://thecinemontage.com/privacy"))
                                )
                            }
                        }
                        .padding(vertical = 14.dp, horizontal = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.OpenInNew,
                        contentDescription = null,
                        tint = CinemaTheme.GoldText,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "View Full Policy on thecinemontage.com",
                        color = CinemaTheme.GoldText,
                        fontSize = 13.5.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}

@Composable
private fun PolicySection(title: String, body: String) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(CinemaTheme.Surface)
            .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(16.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(title, color = CinemaTheme.TextPrimary, fontSize = 14.5.sp, fontWeight = FontWeight.ExtraBold)
        Text(body, color = CinemaTheme.TextSecondary, fontSize = 13.sp, lineHeight = 19.sp)
    }
}
