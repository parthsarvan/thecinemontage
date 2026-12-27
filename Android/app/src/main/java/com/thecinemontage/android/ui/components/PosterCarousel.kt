package com.thecinemontage.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.models.PublicTitleDTO
import com.thecinemontage.android.ui.theme.CinemaTheme
import com.thecinemontage.android.ui.theme.rememberIsExpandedScreen

@Composable
fun PosterCarousel(
    heading: String,
    subtitle: String?,
    titles: List<PublicTitleDTO>,
    appState: AppState,
    onSelect: (PublicTitleDTO) -> Unit,
    modifier: Modifier = Modifier,
    onSeeAll: (() -> Unit)? = null,
) {
    if (titles.isEmpty()) return
    val isWide = rememberIsExpandedScreen()
    val horizontalPad = if (isWide) 24.dp else 16.dp
    val cardWidth = if (isWide) 186.dp else 166.dp

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = horizontalPad),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = heading,
                    color = CinemaTheme.TextPrimary,
                    fontSize = 19.sp,
                    fontWeight = FontWeight.ExtraBold
                )
                if (!subtitle.isNullOrBlank()) {
                    Text(
                        text = subtitle,
                        color = CinemaTheme.TextMuted,
                        fontSize = 12.sp
                    )
                }
            }

            if (onSeeAll != null) {
                Text(
                    text = "See All →",
                    color = CinemaTheme.GoldText,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(CinemaTheme.Gold.copy(alpha = 0.14f), CircleShape)
                        .border(0.8.dp, CinemaTheme.GoldText.copy(alpha = 0.34f), CircleShape)
                        .clickable { onSeeAll() }
                        .padding(horizontal = 10.dp, vertical = 5.dp)
                )
            }
        }

        LazyRow(
            contentPadding = PaddingValues(horizontal = horizontalPad),
            horizontalArrangement = Arrangement.spacedBy(if (isWide) 15.dp else 13.dp)
        ) {
            items(titles, key = { it.id }) { item ->
                PosterCard(
                    title = item,
                    appState = appState,
                    onSelect = onSelect,
                    fixedWidth = cardWidth
                )
            }
        }
    }
}
