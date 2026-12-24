package com.thecinemontage.android.ui.theme

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

@Composable
fun rememberIsExpandedScreen(): Boolean {
    return LocalConfiguration.current.screenWidthDp >= 600
}

object CinemaTheme {
    val Background = Color(0xFF08090D)
    val Surface = Color(0xFF11141E)
    val Elevated = Color(0xFF191D2B)
    val Gold = Color(0xFFF5C518)
    val Indigo = Color(0xFF818CF8)
    val HeartRed = Color(0xFFEF4444)
    val SubtleBorder = Color.White.copy(alpha = 0.11f)
    val GlassSurface = Color(0xCC121624)
    val NavBarSurface = Color(0xEE0B0D14)
}

fun Modifier.cinemaCard(
    cornerRadius: Dp = 20.dp,
    accentBorder: Color? = null,
): Modifier {
    val shape = RoundedCornerShape(cornerRadius)
    val base = this
        .clip(shape)
        .background(CinemaTheme.Surface.copy(alpha = 0.94f), shape)
    val withTint = if (accentBorder != null) {
        base.background(
            Brush.linearGradient(
                colors = listOf(accentBorder.copy(alpha = 0.09f), Color.Transparent)
            ),
            shape
        )
    } else {
        base
    }
    return withTint.border(
        width = 1.dp,
        color = accentBorder?.copy(alpha = 0.38f) ?: CinemaTheme.SubtleBorder,
        shape = shape
    )
}

fun Modifier.cinemaGlassPill(
    borderTint: Color? = null,
    shape: Shape = CircleShape,
): Modifier = this
    .clip(shape)
    .background(CinemaTheme.GlassSurface, shape)
    .border(
        width = 1.dp,
        color = borderTint?.copy(alpha = 0.45f) ?: Color.White.copy(alpha = 0.18f),
        shape = shape
    )

private val CinemaDarkColors = darkColorScheme(
    primary = CinemaTheme.Gold,
    onPrimary = Color.Black,
    secondary = CinemaTheme.Indigo,
    onSecondary = Color.White,
    background = CinemaTheme.Background,
    onBackground = Color.White,
    surface = CinemaTheme.Surface,
    onSurface = Color.White,
    surfaceVariant = CinemaTheme.Elevated,
    onSurfaceVariant = Color.White.copy(alpha = 0.72f),
    outline = CinemaTheme.SubtleBorder,
    error = Color(0xFFEF4444),
    onError = Color.White,
)

@Composable
fun TheCineMontageTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CinemaDarkColors,
        typography = Typography(),
        content = content
    )
}
