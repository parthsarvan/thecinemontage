package com.thecinemontage.android.ui.screens

import android.content.Intent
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
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.data.AuthSheetMode
import com.thecinemontage.android.models.*
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.cinemaCard
import com.thecinemontage.android.ui.theme.cinemaGlassPill
import kotlinx.coroutines.launch
import java.time.LocalDate

@Composable
fun WrappedScreen(
    appState: AppState,
    onBack: () -> Unit,
    onSelectTitle: (PublicTitleDTO) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val currentYear = remember { LocalDate.now().year }
    val years = remember(currentYear) { listOf(currentYear, currentYear - 1, currentYear - 2) }

    var selectedYear by remember { mutableIntStateOf(currentYear) }
    var wrapped by remember { mutableStateOf<WrappedDTO?>(null) }
    var isLoading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    suspend fun loadWrapped(year: Int) {
        if (appState.user == null) {
            wrapped = null
            isLoading = false
            return
        }
        isLoading = true
        errorMessage = null
        try {
            wrapped = ApiClient.fetchWrapped(year)
        } catch (e: Exception) {
            errorMessage = e.message ?: "Couldn't load your Watch Diary."
        } finally {
            isLoading = false
        }
    }

    LaunchedEffect(selectedYear, appState.user?.userId) {
        loadWrapped(selectedYear)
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
                text = "Diary & Wrapped",
                color = CinemaTheme.TextPrimary,
                fontSize = 19.sp,
                fontWeight = FontWeight.Black,
                modifier = Modifier.weight(1f)
            )
            wrapped?.let { w ->
                IconButton(onClick = {
                    val shareText = "My $selectedYear theCineMontage Wrapped — ${w.persona}! ${w.totalTitles} titles logged (${w.venueCounts.IMAX} IMAX, ${w.venueCounts.THEATER} Theater, ${w.venueCounts.COUCH} Couch). https://thecinemontage.com"
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, shareText)
                    }
                    context.startActivity(Intent.createChooser(intent, "Share Wrapped"))
                }) {
                    Icon(Icons.Filled.Share, contentDescription = "Share Wrapped", tint = CinemaTheme.GoldText)
                }
            }
        }

        if (appState.user == null) {
            Column(
                modifier = Modifier.fillMaxSize().padding(28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Icon(Icons.Filled.AutoStories, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(48.dp))
                Spacer(Modifier.height(12.dp))
                Text("Sign in for Watch Diary & Wrapped", color = CinemaTheme.TextPrimary, fontSize = 19.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center)
                Spacer(Modifier.height(6.dp))
                Text("Log every movie & TV series by venue (IMAX, Theater, Couch) and unlock your free yearly CineMontage Wrapped.", color = CinemaTheme.TextSecondary, fontSize = 13.sp, textAlign = TextAlign.Center)
                Spacer(Modifier.height(16.dp))
                Button(
                    onClick = { appState.presentAuth(AuthSheetMode.REGISTER) },
                    colors = ButtonDefaults.buttonColors(containerColor = CinemaTheme.Gold, contentColor = Color.Black),
                    shape = CircleShape
                ) {
                    Text("Sign In / Join Free", fontWeight = FontWeight.Black)
                }
            }
        } else {
            // Year Switcher
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                years.forEach { yr ->
                    val active = selectedYear == yr
                    Text(
                        text = yr.toString(),
                        color = if (active) Color.Black else CinemaTheme.TextPrimary,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Black,
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(if (active) CinemaTheme.Gold else CinemaTheme.Surface)
                            .border(0.9.dp, if (active) CinemaTheme.Gold else CinemaTheme.SubtleBorder, CircleShape)
                            .clickable { selectedYear = yr }
                            .padding(horizontal = 16.dp, vertical = 7.dp)
                    )
                }
            }

            when {
                isLoading -> {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = CinemaTheme.Gold)
                    }
                }
                errorMessage != null -> {
                    Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                        Text(errorMessage.orEmpty(), color = CinemaTheme.DangerRed, textAlign = TextAlign.Center)
                    }
                }
                wrapped != null -> {
                    val w = wrapped!!
                    LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                        modifier = Modifier.fillMaxSize()
                    ) {
                        // Persona Hero Card
                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .cinemaCard(cornerRadius = 22.dp, accentBorder = CinemaTheme.Gold)
                                    .padding(20.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text("CINEMONTAGE WRAPPED • ${w.year}", color = CinemaTheme.GoldText, fontSize = 10.5.sp, fontWeight = FontWeight.ExtraBold)
                                Text(w.persona, color = CinemaTheme.TextPrimary, fontSize = 26.sp, fontWeight = FontWeight.Black)
                                Text(
                                    text = "${w.memberName} logged ${w.totalTitles} ${if (w.totalTitles == 1) "title" else "titles"} (${w.movieCount} movies • ${w.seriesCount} series)",
                                    color = CinemaTheme.TextSecondary,
                                    fontSize = 13.sp
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    WrappedStatBox("${w.totalTitles}", "Logged", Modifier.weight(1f))
                                    WrappedStatBox("${w.totalHours}h", "Est. Hours", Modifier.weight(1f))
                                    WrappedStatBox(w.averageScore?.let(CineScoring::format) ?: "—", "Avg Score", Modifier.weight(1f))
                                }
                            }
                        }

                        // Venue Breakdown
                        item {
                            Column(
                                modifier = Modifier.fillMaxWidth().cinemaCard(cornerRadius = 18.dp).padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text("Where You Watched", color = CinemaTheme.TextPrimary, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    WrappedStatBox("${w.venueCounts.IMAX}", "IMAX / Dolby", Modifier.weight(1f))
                                    WrappedStatBox("${w.venueCounts.THEATER}", "Theater", Modifier.weight(1f))
                                    WrappedStatBox("${w.venueCounts.COUCH}", "Couch", Modifier.weight(1f))
                                }
                            }
                        }

                        // Highest Rated Title
                        w.highestRatedTitle?.let { top ->
                            item {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .cinemaCard(cornerRadius = 18.dp, accentBorder = top.verdict.tier.badgeBorder)
                                        .clickable {
                                            scope.launch {
                                                runCatching { ApiClient.fetchTitleDetail(top.slug) }
                                                    .onSuccess { onSelectTitle(it.title) }
                                            }
                                        }
                                        .padding(14.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    AsyncImage(
                                        model = top.posterUrl,
                                        contentDescription = top.title,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.width(52.dp).height(78.dp).clip(RoundedCornerShape(9.dp))
                                    )
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text("HIGHEST RATED IN ${w.year}", color = CinemaTheme.GoldText, fontSize = 9.5.sp, fontWeight = FontWeight.ExtraBold)
                                        Text(top.title, color = CinemaTheme.TextPrimary, fontSize = 16.sp, fontWeight = FontWeight.Black)
                                        Text(
                                            "${CineScoring.format(top.score)} / 5 • ${top.verdict.shortTag}",
                                            color = top.verdict.tier.accentColor,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }

                        // Top Genres & Languages
                        if (w.topGenres.isNotEmpty() || w.topLanguages.isNotEmpty()) {
                            item {
                                Column(
                                    modifier = Modifier.fillMaxWidth().cinemaCard(cornerRadius = 18.dp).padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    if (w.topGenres.isNotEmpty()) {
                                        Text("Top Genres", color = CinemaTheme.TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold)
                                        Text(
                                            w.topGenres.take(5).joinToString("  •  ") { "${it.name} (${it.count})" },
                                            color = CinemaTheme.TextSecondary,
                                            fontSize = 12.5.sp
                                        )
                                    }
                                    if (w.topLanguages.isNotEmpty()) {
                                        Text("Top Languages", color = CinemaTheme.TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold)
                                        Text(
                                            w.topLanguages.take(5).joinToString("  •  ") { "${it.name} (${it.count})" },
                                            color = CinemaTheme.TextSecondary,
                                            fontSize = 12.5.sp
                                        )
                                    }
                                }
                            }
                        }

                        // Watch Diary Timeline
                        item {
                            Text(
                                text = "Watch Diary Timeline (${w.diaryTimeline.size})",
                                color = CinemaTheme.TextPrimary,
                                fontSize = 18.sp,
                                fontWeight = FontWeight.Black
                            )
                        }

                        if (w.diaryTimeline.isEmpty()) {
                            item {
                                Text(
                                    text = "No watches logged in ${w.year} yet. Tap \"Log Watch\" on any movie or TV series to start your diary!",
                                    color = CinemaTheme.TextMuted,
                                    fontSize = 13.sp,
                                    modifier = Modifier.fillMaxWidth().cinemaCard(cornerRadius = 16.dp).padding(18.dp)
                                )
                            }
                        } else {
                            items(w.diaryTimeline, key = { it.id }) { entry ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .cinemaCard(cornerRadius = 14.dp)
                                        .clickable {
                                            scope.launch {
                                                runCatching { ApiClient.fetchTitleDetail(entry.title.slug) }
                                                    .onSuccess { onSelectTitle(it.title) }
                                            }
                                        }
                                        .padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    AsyncImage(
                                        model = entry.title.posterUrl,
                                        contentDescription = entry.title.title,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.width(44.dp).height(66.dp).clip(RoundedCornerShape(8.dp))
                                    )
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text(entry.title.title, color = CinemaTheme.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(
                                            text = "${entry.venue.label} • ${CineDateUtils.formatYmd(entry.watchedOn) ?: entry.title.releaseYear}",
                                            color = CinemaTheme.TextMuted,
                                            fontSize = 11.5.sp
                                        )
                                        entry.myScore?.let { s ->
                                            Text(
                                                text = "My Score: ${CineScoring.format(s)} / 5",
                                                color = entry.myVerdict?.tier?.accentColor ?: CinemaTheme.GoldText,
                                                fontSize = 11.5.sp,
                                                fontWeight = FontWeight.Bold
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

@Composable
private fun WrappedStatBox(value: String, label: String, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(CinemaTheme.SubtleFill)
            .border(0.8.dp, CinemaTheme.SubtleBorder, RoundedCornerShape(12.dp))
            .padding(vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(value, color = CinemaTheme.TextPrimary, fontSize = 18.sp, fontWeight = FontWeight.Black)
        Text(label, color = CinemaTheme.TextMuted, fontSize = 10.5.sp, fontWeight = FontWeight.Bold)
    }
}
