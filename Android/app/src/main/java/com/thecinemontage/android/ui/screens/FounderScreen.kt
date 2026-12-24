package com.thecinemontage.android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.cinemaCard
import com.thecinemontage.android.ui.theme.cinemaGlassPill

@Composable
fun FounderScreen(onBack: () -> Unit) {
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
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = Color.White)
            }
            Text(
                text = "The Founders",
                color = Color.White,
                fontSize = 19.sp,
                fontWeight = FontWeight.Black
            )
        }

        LazyColumn(
            contentPadding = PaddingValues(18.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .cinemaCard(cornerRadius = 22.dp, accentBorder = CinemaTheme.Gold)
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .cinemaGlassPill(borderTint = CinemaTheme.Gold)
                            .padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(Icons.Filled.Movie, contentDescription = null, tint = CinemaTheme.Gold, modifier = Modifier.size(13.dp))
                        Text(
                            text = "BEHIND THECINEMONTAGE",
                            color = CinemaTheme.Gold,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(58.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .background(
                                    Brush.linearGradient(listOf(CinemaTheme.Gold, Color(0xFFF97316)))
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("SB", color = Color.Black, fontSize = 22.sp, fontWeight = FontWeight.Black)
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(
                                text = "The Sarvan Brothers",
                                color = Color.White,
                                fontSize = 22.sp,
                                fontWeight = FontWeight.Black
                            )
                            Text(
                                text = "Founders & Creators of theCineMontage",
                                color = CinemaTheme.Gold,
                                fontSize = 13.5.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }

                    Text(
                        text = "theCineMontage was born from a simple frustration: deciding what to watch shouldn't mean dodging pop-ups, auto-playing video ads, or bouncing between multiple review apps. We built it to feel like cinema itself — dark, calm, fast, and brutally honest about where a movie or series deserves to be watched.",
                        color = Color.White.copy(alpha = 0.85f),
                        fontSize = 14.sp,
                        lineHeight = 21.sp
                    )
                }
            }

            item {
                PillarCard(
                    icon = Icons.Filled.WorkspacePremium,
                    color = CinemaTheme.Gold,
                    title = "The Founder's Cut",
                    body = "Every score is distilled onto our signature 21-point stepped scale (0 to 5) and translated into a clear watch verdict — from IMAX & Dolby must-sees to couch-night watches and hard passes."
                )
            }

            item {
                PillarCard(
                    icon = Icons.Filled.Groups,
                    color = CinemaTheme.Indigo,
                    title = "The Room",
                    body = "Members rate every movie and TV series on the exact same stepped scale inside The Room, standing right alongside The Founder's Cut."
                )
            }

            item {
                PillarCard(
                    icon = Icons.Filled.VisibilityOff,
                    color = Color(0xFF4ADE80),
                    title = "Zero Ads. Forever Clean.",
                    body = "No ad banners, no cross-app trackers, no clutter — just real posters, cast headshots, box office facts, and honest verdicts."
                )
            }

            item {
                Text(
                    text = "Movie & TV metadata, posters, and streaming availability data provided by TMDB / JustWatch.",
                    color = Color.White.copy(alpha = 0.45f),
                    fontSize = 11.sp,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp)
                )
            }
        }
    }
}

@Composable
private fun PillarCard(icon: ImageVector, color: Color, title: String, body: String) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(CinemaTheme.Surface)
            .border(1.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(18.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(22.dp))
        Text(title, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold)
        Text(body, color = Color.White.copy(alpha = 0.76f), fontSize = 13.sp, lineHeight = 19.sp)
    }
}
