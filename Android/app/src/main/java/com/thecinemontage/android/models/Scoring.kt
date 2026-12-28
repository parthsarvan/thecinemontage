package com.thecinemontage.android.models

import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.graphics.Color
import com.thecinemontage.android.ui.theme.CinemaTheme
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlin.math.abs
import kotlin.math.roundToInt

@Serializable
enum class MediaType {
    @SerialName("MOVIE")
    MOVIE,

    @SerialName("TV_SERIES")
    TV_SERIES;

    val displayName: String
        get() = if (this == TV_SERIES) "TV Series" else "Movie"

    val shortName: String
        get() = if (this == TV_SERIES) "TV" else "MOVIE"

    val pluralName: String
        get() = if (this == TV_SERIES) "TV Series" else "Movies"

    val apiValue: String
        get() = if (this == TV_SERIES) "TV_SERIES" else "MOVIE"
}

@Serializable
enum class VerdictTier {
    @SerialName("premium")
    PREMIUM,

    @SerialName("theater")
    THEATER,

    @SerialName("flex")
    FLEX,

    @SerialName("home")
    HOME,

    @SerialName("skip")
    SKIP;

    val apiValue: String
        get() = when (this) {
            PREMIUM -> "premium"
            THEATER -> "theater"
            FLEX -> "flex"
            HOME -> "home"
            SKIP -> "skip"
        }

    val filterLabel: String
        get() = when (this) {
            PREMIUM -> "4 – 5 • IMAX / 4K"
            THEATER -> "3.5 – 3.7 • Big Screen"
            FLEX -> "3 – 3.3 • Flexible"
            HOME -> "2 – 2.7 • Couch"
            SKIP -> "0 – 1.7 • Hard Pass"
        }

    // Dark-mode canonical accent color (safe on dark surfaces & hero banners)
    val accentColorDark: Color
        get() = when (this) {
            PREMIUM -> Color(0xFF34D399)
            THEATER -> Color(0xFFBEF264)
            FLEX -> Color(0xFFFDE047)
            HOME -> Color(0xFFFDBA74)
            SKIP -> Color(0xFFF87171)
        }

    // Adaptive accent color (WCAG-AA high contrast in Cool Slate Light Mode!)
    val accentColor: Color
        @Composable
        @ReadOnlyComposable
        get() = if (CinemaTheme.isLight) {
            when (this) {
                PREMIUM -> Color(0xFF047857)
                THEATER -> Color(0xFF4D7C0F)
                FLEX -> Color(0xFFA16207)
                HOME -> Color(0xFFC2410C)
                SKIP -> Color(0xFFB91C1C)
            }
        } else {
            accentColorDark
        }

    val scoreBadgeFill: Color
        get() = when (this) {
            PREMIUM -> Color(0xFF065F46) // Emerald-800 dark green
            THEATER -> Color(0xFFA3E635) // Lime-400 bright light green
            FLEX -> Color(0xFFFACC15)    // Yellow-400
            HOME -> Color(0xFFFB923C)    // Orange-400 warm coral
            SKIP -> Color(0xFFB91C1C)    // Red-700 deep crimson red
        }

    val scoreBadgeText: Color
        get() = when (this) {
            PREMIUM -> Color(0xFFECFDF5)
            SKIP -> Color.White
            THEATER, FLEX, HOME -> Color.Black
        }

    val badgeBackgroundDark: Color
        get() = when (this) {
            PREMIUM -> Color(0xFF065F46).copy(alpha = 0.90f)
            THEATER -> Color(0xFFA3E635).copy(alpha = 0.20f)
            FLEX -> Color(0xFFFACC15).copy(alpha = 0.20f)
            HOME -> Color(0xFFF97316).copy(alpha = 0.25f)
            SKIP -> Color(0xFFB91C1C).copy(alpha = 0.80f)
        }

    val badgeBackground: Color
        @Composable
        @ReadOnlyComposable
        get() = if (CinemaTheme.isLight) {
            when (this) {
                PREMIUM -> Color(0xFF065F46).copy(alpha = 0.14f)
                THEATER -> Color(0xFF65A30D).copy(alpha = 0.15f)
                FLEX -> Color(0xFFCA8A04).copy(alpha = 0.15f)
                HOME -> Color(0xFFEA580C).copy(alpha = 0.14f)
                SKIP -> Color(0xFFDC2626).copy(alpha = 0.14f)
            }
        } else {
            badgeBackgroundDark
        }

    val badgeForegroundDark: Color
        get() = when (this) {
            PREMIUM -> Color(0xFFECFDF5)
            THEATER -> Color(0xFFD9F99D)
            FLEX -> Color(0xFFFEF08A)
            HOME -> Color(0xFFFFEDD5)
            SKIP -> Color(0xFFFEF2F2)
        }

    val badgeForeground: Color
        @Composable
        @ReadOnlyComposable
        get() = if (CinemaTheme.isLight) {
            when (this) {
                PREMIUM -> Color(0xFF065F46)
                THEATER -> Color(0xFF3F6212)
                FLEX -> Color(0xFF854D0E)
                HOME -> Color(0xFF9A3412)
                SKIP -> Color(0xFF991B1B)
            }
        } else {
            badgeForegroundDark
        }

    val badgeBorder: Color
        get() = when (this) {
            PREMIUM -> Color(0xFF10B981).copy(alpha = 0.72f)
            THEATER -> Color(0xFF84CC16).copy(alpha = 0.55f)
            FLEX -> Color(0xFFEAB308).copy(alpha = 0.55f)
            HOME -> Color(0xFFF97316).copy(alpha = 0.55f)
            SKIP -> Color(0xFFEF4444).copy(alpha = 0.72f)
        }

    val barFill: Color
        get() = when (this) {
            PREMIUM -> Color(0xFF059669)
            THEATER -> Color(0xFF84CC16)
            FLEX -> Color(0xFFEAB308)
            HOME -> Color(0xFFFB923C)
            SKIP -> Color(0xFFDC2626)
        }
}

@Serializable
data class VerdictInfo(
    val tier: VerdictTier = VerdictTier.FLEX,
    val message: String = "",
    val shortTag: String = "",
)

object CineScoring {
    val steppedScale: List<Double> = listOf(
        0.0, 0.3, 0.5, 0.7,
        1.0, 1.3, 1.5, 1.7,
        2.0, 2.3, 2.5, 2.7,
        3.0, 3.3, 3.5, 3.7,
        4.0, 4.3, 4.5, 4.7,
        5.0
    )

    fun snap(value: Double): Double {
        val clamped = value.coerceIn(0.0, 5.0)
        var best = steppedScale[0]
        var bestDiff = abs(clamped - best)
        for (candidate in steppedScale) {
            val diff = abs(clamped - candidate)
            if (diff < bestDiff - 1e-9 || (abs(diff - bestDiff) <= 1e-9 && candidate > best)) {
                best = candidate
                bestDiff = diff
            }
        }
        return best
    }

    fun format(score: Double): String {
        val s = snap(score)
        val rounded = s.roundToInt()
        return if (abs(rounded.toDouble() - s) < 1e-6) {
            rounded.toString()
        } else {
            "%.1f".format(s)
        }
    }

    fun verdict(score: Double, type: MediaType): VerdictInfo {
        val s = snap(score)
        return if (type == MediaType.TV_SERIES) {
            when {
                s <= 1.7 -> VerdictInfo(VerdictTier.SKIP, "Leave It on the Shelf — Total Skip", "Hard Pass")
                s <= 2.7 -> VerdictInfo(VerdictTier.HOME, "Watch Only If You're Out of Shows", "Optional")
                s <= 3.3 -> VerdictInfo(VerdictTier.FLEX, "Easy Weekend Watch — TV or Tablet Ready", "Weekend Watch")
                s <= 3.7 -> VerdictInfo(VerdictTier.THEATER, "Clear Your Schedule — Big-Screen Binge Worthy", "Big TV Binge")
                else -> VerdictInfo(VerdictTier.PREMIUM, "Drop Everything — Binge in 4K on Your Biggest TV", "4K Must-Binge")
            }
        } else {
            when {
                s <= 1.7 -> VerdictInfo(VerdictTier.SKIP, "Hard Pass — Protect Your Two Hours", "Hard Pass")
                s <= 2.7 -> VerdictInfo(VerdictTier.HOME, "Skip the Ticket — Save It for Couch Night", "Couch Watch")
                s <= 3.3 -> VerdictInfo(VerdictTier.FLEX, "Theater or Couch — Works Great Either Way", "Theater / Home")
                s <= 3.7 -> VerdictInfo(VerdictTier.THEATER, "Grab Your Popcorn — Built for the Big Screen", "Big Screen")
                else -> VerdictInfo(VerdictTier.PREMIUM, "Go All Out — IMAX, Dolby, 3D or 4DX Only", "IMAX / Dolby")
            }
        }
    }
}
