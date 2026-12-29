package com.thecinemontage.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.models.PublicTitleDTO
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.cinemaCard
import kotlinx.coroutines.launch

@Composable
fun TonightsPickBanner(
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .cinemaCard(cornerRadius = 18.dp, accentBorder = CinemaTheme.Gold)
            .clickable { onOpen() }
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Box(
            modifier = Modifier
                .size(42.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(CinemaTheme.Gold.copy(alpha = 0.16f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Filled.AutoAwesome,
                contentDescription = null,
                tint = CinemaTheme.GoldText,
                modifier = Modifier.size(22.dp)
            )
        }
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = "Tonight's Pick — 10-Second Finder",
                color = CinemaTheme.TextPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.Black
            )
            Text(
                text = "Filter by Netflix, Prime, Apple TV+, In Theaters & minimum verdict",
                color = CinemaTheme.TextSecondary,
                fontSize = 11.5.sp
            )
        }
        Icon(
            imageVector = Icons.Filled.Shuffle,
            contentDescription = "Find a pick",
            tint = CinemaTheme.GoldText,
            modifier = Modifier.size(20.dp)
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TonightsPickSheet(
    appState: AppState,
    onDismiss: () -> Unit,
    onSelectTitle: (PublicTitleDTO) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val platforms = listOf(
        "ALL" to "Any Platform",
        "THEATER" to "In Theaters",
        "Netflix" to "Netflix",
        "Amazon Prime Video" to "Prime Video",
        "Apple TV" to "Apple TV+",
        "Disney" to "Disney+",
        "Hulu" to "Hulu",
        "Max" to "Max",
    )
    val types = listOf("ALL" to "All", "MOVIE" to "Movies", "TV_SERIES" to "TV Series")
    val languages = listOf("ALL" to "Any Language", "English" to "English", "Hindi" to "Hindi", "Korean" to "Korean", "Telugu" to "Telugu", "Tamil" to "Tamil", "Japanese" to "Japanese")
    val genres = listOf("ALL" to "Any Genre", "Action" to "Action", "Drama" to "Drama", "Thriller" to "Thriller", "Comedy" to "Comedy", "Sci-Fi" to "Sci-Fi", "Horror" to "Horror", "Crime" to "Crime", "Animation" to "Animation")
    val minScores = listOf("4.0" to "4.0+ Must-Watch", "3.5" to "3.5+ Big Screen", "3.0" to "3.0+ Solid", "0" to "Any Score")

    var platform by remember { mutableStateOf("ALL") }
    var type by remember { mutableStateOf("ALL") }
    var lang by remember { mutableStateOf("ALL") }
    var genre by remember { mutableStateOf("ALL") }
    var minScore by remember { mutableStateOf("3.5") }

    var picks by remember { mutableStateOf<List<PublicTitleDTO>>(emptyList()) }
    var totalMatches by remember { mutableIntStateOf(0) }
    var isLoading by remember { mutableStateOf(true) }

    suspend fun loadPicks() {
        isLoading = true
        runCatching { ApiClient.fetchPicks(platform, type, lang, genre, minScore) }
            .onSuccess { res ->
                picks = res.picks
                totalMatches = res.totalMatches
            }
        isLoading = false
    }

    LaunchedEffect(platform, type, lang, genre, minScore) {
        loadPicks()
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
                .padding(bottom = 28.dp)
                .navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = CinemaTheme.GoldText)
                    Text(
                        text = "Tonight's Pick",
                        color = CinemaTheme.TextPrimary,
                        fontSize = 21.sp,
                        fontWeight = FontWeight.Black
                    )
                }
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = "Close", tint = CinemaTheme.TextSecondary)
                }
            }

            PickFilterRow("WHERE", platforms, platform) { platform = it }
            PickFilterRow("FORMAT", types, type) { type = it }
            PickFilterRow("MIN VERDICT", minScores, minScore) { minScore = it }
            PickFilterRow("LANGUAGE", languages, lang) { lang = it }
            PickFilterRow("GENRE", genres, genre) { genre = it }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "$totalMatches matching ${if (totalMatches == 1) "title" else "titles"}",
                    color = CinemaTheme.TextSecondary,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Button(
                    onClick = { scope.launch { loadPicks() } },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = CinemaTheme.Gold,
                        contentColor = Color.Black
                    ),
                    shape = CircleShape,
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
                ) {
                    Icon(Icons.Filled.Shuffle, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(5.dp))
                    Text("Shuffle Picks", fontSize = 12.sp, fontWeight = FontWeight.Black)
                }
            }

            if (isLoading) {
                Box(Modifier.fillMaxWidth().height(180.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = CinemaTheme.Gold)
                }
            } else if (picks.isEmpty()) {
                Text(
                    text = "No titles match those filters yet — try loosening minimum verdict or platform.",
                    color = CinemaTheme.TextMuted,
                    fontSize = 13.sp,
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 24.dp)
                )
            } else {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 20.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    items(picks, key = { it.id }) { item ->
                        PosterCard(
                            title = item,
                            appState = appState,
                            onSelect = {
                                onDismiss()
                                onSelectTitle(it)
                            },
                            fixedWidth = 172.dp
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun PickFilterRow(
    label: String,
    options: List<Pair<String, String>>,
    selected: String,
    onSelect: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = label,
            color = CinemaTheme.TextMuted,
            fontSize = 10.sp,
            fontWeight = FontWeight.ExtraBold,
            modifier = Modifier.padding(horizontal = 20.dp)
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            options.forEach { (value, display) ->
                val active = selected == value
                Text(
                    text = display,
                    color = if (active) Color.Black else CinemaTheme.TextPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(if (active) CinemaTheme.Gold else CinemaTheme.Surface)
                        .border(
                            0.9.dp,
                            if (active) CinemaTheme.Gold else CinemaTheme.SubtleBorder,
                            CircleShape
                        )
                        .clickable { onSelect(value) }
                        .padding(horizontal = 12.dp, vertical = 6.dp)
                )
            }
        }
    }
}
