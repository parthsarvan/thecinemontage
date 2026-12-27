package com.thecinemontage.android.ui.theme

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.thecinemontage.android.data.AppState
import com.thecinemontage.android.data.AppTheme
import kotlinx.coroutines.launch

@Composable
fun rememberIsExpandedScreen(): Boolean {
    return LocalConfiguration.current.screenWidthDp >= 600
}

/**
 * Adaptive semantic palette for both Cinema Dark Mode (Default) and Cool Slate Light Mode,
 * matching iOS 1.5.0 & Web 1.5.0 WCAG-AA contrast tokens.
 */
data class CinemaPalette(
    val isLight: Boolean,
    val background: Color,
    val surface: Color,
    val elevated: Color,
    val navBarSurface: Color,
    val glassSurface: Color,
    val inputFill: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val subtleBorder: Color,
    val subtleFill: Color,
    val gold: Color,
    val goldText: Color,
    val indigo: Color,
    val skyBadge: Color,
    val purpleAccent: Color,
    val emeraldText: Color,
    val dangerRed: Color,
    val dangerText: Color,
    val dangerFill: Color,
    val dangerBorder: Color,
    val heartRed: Color,
)

private val DarkPalette = CinemaPalette(
    isLight = false,
    background = Color(0xFF08090D),
    surface = Color(0xFF11141E),
    elevated = Color(0xFF191D2B),
    navBarSurface = Color(0xEE0B0D14),
    glassSurface = Color(0xCC121624),
    inputFill = Color(0xFF08090D),
    textPrimary = Color.White,
    textSecondary = Color.White.copy(alpha = 0.76f),
    textMuted = Color.White.copy(alpha = 0.52f),
    subtleBorder = Color.White.copy(alpha = 0.11f),
    subtleFill = Color.White.copy(alpha = 0.06f),
    gold = Color(0xFFF5C518),
    goldText = Color(0xFFF5C518),
    indigo = Color(0xFF818CF8),
    skyBadge = Color(0xFF38BDF8),
    purpleAccent = Color(0xFFC084FC),
    emeraldText = Color(0xFF34D399),
    dangerRed = Color(0xFFEF4444),
    dangerText = Color(0xFFFCA5A5),
    dangerFill = Color(0xFFEF4444).copy(alpha = 0.14f),
    dangerBorder = Color(0xFFEF4444).copy(alpha = 0.42f),
    heartRed = Color(0xFFEF4444),
)

private val CoolSlateLightPalette = CinemaPalette(
    isLight = true,
    background = Color(0xFFEAEEF5),
    surface = Color(0xFFF4F6FA),
    elevated = Color(0xFFFFFFFF),
    navBarSurface = Color(0xF5F4F6FA),
    glassSurface = Color(0xE8FFFFFF),
    inputFill = Color(0xFFFFFFFF),
    textPrimary = Color(0xFF0F172A),
    textSecondary = Color(0xFF334155),
    textMuted = Color(0xFF64748B),
    subtleBorder = Color(0xFF0F172A).copy(alpha = 0.11f),
    subtleFill = Color(0xFF0F172A).copy(alpha = 0.05f),
    gold = Color(0xFFF5C518),
    goldText = Color(0xFFA16207),
    indigo = Color(0xFF4F46E5),
    skyBadge = Color(0xFF0284C7),
    purpleAccent = Color(0xFF7E22CE),
    emeraldText = Color(0xFF047857),
    dangerRed = Color(0xFFDC2626),
    dangerText = Color(0xFFB91C1C),
    dangerFill = Color(0xFFDC2626).copy(alpha = 0.10f),
    dangerBorder = Color(0xFFDC2626).copy(alpha = 0.35f),
    heartRed = Color(0xFFDC2626),
)

val LocalCinemaColors = staticCompositionLocalOf { DarkPalette }

object CinemaTheme {
    // Dynamic theme-aware colors via CompositionLocal
    val colors: CinemaPalette
        @Composable
        @ReadOnlyComposable
        get() = LocalCinemaColors.current

    val isLight: Boolean
        @Composable
        @ReadOnlyComposable
        get() = LocalCinemaColors.current.isLight

    val Background: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.background
    val Surface: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.surface
    val Elevated: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.elevated
    val NavBarSurface: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.navBarSurface
    val GlassSurface: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.glassSurface
    val InputFill: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.inputFill
    val TextPrimary: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.textPrimary
    val TextSecondary: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.textSecondary
    val TextMuted: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.textMuted
    val SubtleBorder: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.subtleBorder
    val SubtleFill: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.subtleFill
    val Gold: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.gold
    val GoldText: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.goldText
    val Indigo: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.indigo
    val SkyBadge: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.skyBadge
    val PurpleAccent: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.purpleAccent
    val EmeraldText: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.emeraldText
    val DangerRed: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.dangerRed
    val DangerText: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.dangerText
    val DangerFill: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.dangerFill
    val DangerBorder: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.dangerBorder
    val HeartRed: Color @Composable @ReadOnlyComposable get() = LocalCinemaColors.current.heartRed

    // Non-composable constants for Hero dark scrims & Canvas Verdict Cards
    val HeroDarkBackground = Color(0xFF08090D)
    val HeroGold = Color(0xFFF5C518)
    val HeroIndigo = Color(0xFF818CF8)
    val HeroPurple = Color(0xFFC084FC)
}

@Composable
fun Modifier.cinemaCard(
    cornerRadius: Dp = 20.dp,
    accentBorder: Color? = null,
): Modifier {
    val palette = CinemaTheme.colors
    val shape = RoundedCornerShape(cornerRadius)
    val base = this
        .clip(shape)
        .background(palette.surface.copy(alpha = if (palette.isLight) 1f else 0.94f), shape)
    val withTint = if (accentBorder != null) {
        base.background(
            Brush.linearGradient(
                colors = listOf(
                    accentBorder.copy(alpha = if (palette.isLight) 0.06f else 0.09f),
                    Color.Transparent
                )
            ),
            shape
        )
    } else {
        base
    }
    return withTint.border(
        width = 1.dp,
        color = accentBorder?.copy(alpha = 0.40f) ?: palette.subtleBorder,
        shape = shape
    )
}

@Composable
fun Modifier.cinemaGlassPill(
    borderTint: Color? = null,
    shape: Shape = CircleShape,
    forceDark: Boolean = false,
): Modifier {
    val palette = if (forceDark) DarkPalette else CinemaTheme.colors
    return this
        .clip(shape)
        .background(palette.glassSurface, shape)
        .border(
            width = 1.dp,
            color = borderTint?.copy(alpha = 0.48f)
                ?: if (palette.isLight) palette.subtleBorder else Color.White.copy(alpha = 0.18f),
            shape = shape
        )
}

private val CinemaDarkColors = darkColorScheme(
    primary = DarkPalette.gold,
    onPrimary = Color.Black,
    secondary = DarkPalette.indigo,
    onSecondary = Color.White,
    background = DarkPalette.background,
    onBackground = Color.White,
    surface = DarkPalette.surface,
    onSurface = Color.White,
    surfaceVariant = DarkPalette.elevated,
    onSurfaceVariant = DarkPalette.textSecondary,
    outline = DarkPalette.subtleBorder,
    error = DarkPalette.dangerRed,
    onError = Color.White,
)

private val CinemaLightColors = lightColorScheme(
    primary = CoolSlateLightPalette.gold,
    onPrimary = Color.Black,
    secondary = CoolSlateLightPalette.indigo,
    onSecondary = Color.White,
    background = CoolSlateLightPalette.background,
    onBackground = CoolSlateLightPalette.textPrimary,
    surface = CoolSlateLightPalette.surface,
    onSurface = CoolSlateLightPalette.textPrimary,
    surfaceVariant = CoolSlateLightPalette.elevated,
    onSurfaceVariant = CoolSlateLightPalette.textSecondary,
    outline = CoolSlateLightPalette.subtleBorder,
    error = CoolSlateLightPalette.dangerRed,
    onError = Color.White,
)

@Composable
fun TheCineMontageTheme(
    appTheme: AppTheme = AppTheme.DARK,
    content: @Composable () -> Unit,
) {
    val palette = if (appTheme == AppTheme.LIGHT) CoolSlateLightPalette else DarkPalette
    val colorScheme = if (appTheme == AppTheme.LIGHT) CinemaLightColors else CinemaDarkColors
    CompositionLocalProvider(LocalCinemaColors provides palette) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = Typography(),
            content = content
        )
    }
}

/**
 * Reusable Verified Member badge (sky-blue checkmark icon or pill).
 */
@Composable
fun VerifiedBadge(
    pill: Boolean = false,
    iconSize: Dp = 14.dp,
    modifier: Modifier = Modifier,
) {
    val sky = CinemaTheme.SkyBadge
    if (pill) {
        Row(
            modifier = modifier
                .clip(CircleShape)
                .background(sky.copy(alpha = 0.14f))
                .border(0.8.dp, sky.copy(alpha = 0.42f), CircleShape)
                .padding(horizontal = 8.dp, vertical = 3.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Icon(
                imageVector = Icons.Filled.Verified,
                contentDescription = "Verified Member",
                tint = sky,
                modifier = Modifier.size(11.dp)
            )
            Text(
                text = "VERIFIED MEMBER",
                color = sky,
                fontSize = 9.5.sp,
                fontWeight = FontWeight.ExtraBold
            )
        }
    } else {
        Icon(
            imageVector = Icons.Filled.Verified,
            contentDescription = "Verified Member",
            tint = sky,
            modifier = modifier.size(iconSize)
        )
    }
}

/**
 * Reusable Approved Critic badge (purple star icon or pill).
 */
@Composable
fun CriticBadge(
    pill: Boolean = false,
    iconSize: Dp = 14.dp,
    modifier: Modifier = Modifier,
) {
    val purple = CinemaTheme.PurpleAccent
    if (pill) {
        Row(
            modifier = modifier
                .clip(CircleShape)
                .background(purple.copy(alpha = 0.15f))
                .border(0.8.dp, purple.copy(alpha = 0.45f), CircleShape)
                .padding(horizontal = 8.dp, vertical = 3.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Icon(
                imageVector = Icons.Filled.Star,
                contentDescription = "Approved Critic",
                tint = purple,
                modifier = Modifier.size(11.dp)
            )
            Text(
                text = "APPROVED CRITIC",
                color = purple,
                fontSize = 9.5.sp,
                fontWeight = FontWeight.ExtraBold
            )
        }
    } else {
        Icon(
            imageVector = Icons.Filled.Star,
            contentDescription = "Approved Critic",
            tint = purple,
            modifier = modifier.size(iconSize)
        )
    }
}

/**
 * Reusable user/critic avatar that renders an uploaded profile photo (`avatarUrl`)
 * or falls back cleanly to a 2-letter gradient initials circle/rounded badge.
 */
@Composable
fun UserAvatar(
    name: String,
    avatarUrl: String?,
    size: Dp = 40.dp,
    cornerRadius: Dp? = null,
    isCritic: Boolean = false,
    ringColor: Color? = null,
    modifier: Modifier = Modifier,
) {
    val shape = if (cornerRadius != null) RoundedCornerShape(cornerRadius) else CircleShape
    val initials = name.trim()
        .split(" ")
        .filter { it.isNotBlank() }
        .take(2)
        .mapNotNull { it.firstOrNull()?.uppercaseChar() }
        .joinToString("")
        .ifEmpty { name.trim().take(2).uppercase().ifEmpty { "M" } }
    val gradient = if (isCritic) {
        Brush.linearGradient(listOf(CinemaTheme.PurpleAccent, CinemaTheme.Indigo))
    } else {
        Brush.linearGradient(listOf(CinemaTheme.Indigo, Color(0xFF9333EA)))
    }
    val borderCol = ringColor ?: Color.White.copy(alpha = 0.18f)

    Box(
        modifier = modifier
            .size(size)
            .clip(shape)
            .background(gradient, shape)
            .border(1.2.dp, borderCol, shape),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = initials,
            color = Color.White,
            fontSize = (size.value * 0.34f).coerceAtLeast(10f).sp,
            fontWeight = FontWeight.Black
        )
        if (!avatarUrl.isNullOrBlank()) {
            AsyncImage(
                model = avatarUrl,
                contentDescription = name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize().clip(shape)
            )
        }
    }
}

/**
 * Unified 1-tap Quick Actions Menu button (matches iOS 1.6.0 QuickActionsToolbarMenu):
 * My Account + Review Alerts (with badge) + Diary & Wrapped + Dark/Light Mode Toggle.
 */
@Composable
fun QuickActionsMenuButton(
    appState: AppState,
    onOpenWrapped: () -> Unit,
    modifier: Modifier = Modifier,
    forceDarkSurface: Boolean = false,
) {
    val scope = rememberCoroutineScope()
    var expanded by remember { mutableStateOf(false) }
    val unread = appState.unreadNotificationCount

    Box(modifier = modifier) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .cinemaGlassPill(
                    borderTint = if (appState.user != null && unread > 0) CinemaTheme.Gold else null,
                    forceDark = forceDarkSurface
                )
                .clickable { expanded = true },
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Filled.MoreHoriz,
                contentDescription = "Quick Menu",
                tint = if (forceDarkSurface) Color.White else CinemaTheme.TextPrimary,
                modifier = Modifier.size(21.dp)
            )
            if (appState.user != null && unread > 0) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .offset(x = (-6).dp, y = 7.dp)
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(CinemaTheme.HeroGold)
                )
            }
        }

        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false },
            containerColor = CinemaTheme.Elevated
        ) {
            DropdownMenuItem(
                text = {
                    Text(
                        text = appState.user?.name?.takeIf { it.isNotBlank() }?.let { "My Account ($it)" } ?: "Account & Sign In",
                        color = CinemaTheme.TextPrimary,
                        fontWeight = FontWeight.Bold
                    )
                },
                leadingIcon = {
                    Icon(
                        imageVector = Icons.Filled.AccountCircle,
                        contentDescription = null,
                        tint = CinemaTheme.GoldText
                    )
                },
                onClick = {
                    expanded = false
                    appState.openAccount()
                }
            )
            HorizontalDivider(color = CinemaTheme.SubtleBorder)

            if (appState.user != null) {
                DropdownMenuItem(
                    text = {
                        Text(
                            text = if (unread > 0) "Review Alerts (${if (unread > 9) "9+" else unread})" else "Review Alerts",
                            color = CinemaTheme.TextPrimary,
                            fontWeight = FontWeight.SemiBold
                        )
                    },
                    leadingIcon = {
                        Icon(
                            imageVector = if (unread > 0) Icons.Filled.NotificationsActive else Icons.Filled.Notifications,
                            contentDescription = null,
                            tint = if (unread > 0) CinemaTheme.GoldText else CinemaTheme.TextSecondary
                        )
                    },
                    onClick = {
                        expanded = false
                        appState.showNotificationsSheet = true
                        scope.launch { appState.refreshNotifications() }
                    }
                )
                DropdownMenuItem(
                    text = {
                        Text(
                            text = "Diary & Wrapped",
                            color = CinemaTheme.TextPrimary,
                            fontWeight = FontWeight.SemiBold
                        )
                    },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Filled.AutoStories,
                            contentDescription = null,
                            tint = CinemaTheme.GoldText
                        )
                    },
                    onClick = {
                        expanded = false
                        onOpenWrapped()
                    }
                )
                HorizontalDivider(color = CinemaTheme.SubtleBorder)
            }

            DropdownMenuItem(
                text = {
                    Text(
                        text = if (appState.theme == AppTheme.DARK) "Switch to Light Mode" else "Switch to Dark Mode",
                        color = CinemaTheme.TextPrimary,
                        fontWeight = FontWeight.SemiBold
                    )
                },
                leadingIcon = {
                    Icon(
                        imageVector = if (appState.theme == AppTheme.DARK) Icons.Filled.LightMode else Icons.Filled.Contrast,
                        contentDescription = null,
                        tint = CinemaTheme.GoldText
                    )
                },
                onClick = {
                    expanded = false
                    appState.toggleTheme()
                }
            )
        }
    }
}
