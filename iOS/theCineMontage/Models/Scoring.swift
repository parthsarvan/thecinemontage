import SwiftUI

enum MediaType: String, Codable, CaseIterable, Hashable {
    case movie = "MOVIE"
    case tvSeries = "TV_SERIES"

    var displayName: String {
        self == .tvSeries ? "TV Series" : "Movie"
    }

    var pluralName: String {
        self == .tvSeries ? "TV Series" : "Movies"
    }
}

enum VerdictTier: String, Codable, CaseIterable, Identifiable {
    case premium
    case theater
    case flex
    case home
    case skip

    var id: String { rawValue }

    var filterLabel: String {
        switch self {
        case .premium: return "4.0+ • Must-Watch"
        case .theater: return "3.5+ • Big Screen"
        case .flex: return "3.0+ • Theater / Home"
        case .home: return "2.0+ • Couch Watch"
        case .skip: return "Below 2.0 • Hard Pass"
        }
    }

    /// 5-Tier Semantic Color Scale (Adaptive Dark & Cool Slate Light):
    /// 4–5 Dark Emerald Green | 3.5–3.7 Bright Lime Green | 3–3.3 Golden Yellow | 2–2.7 Warm Coral | 0–1.7 Deep Crimson Red
    var accentColor: Color {
        switch self {
        case .premium:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.20, green: 0.83, blue: 0.56, alpha: 1),
                light: UIColor(red: 0.02, green: 0.47, blue: 0.34, alpha: 1)
            )
        case .theater:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.74, green: 0.95, blue: 0.38, alpha: 1),
                light: UIColor(red: 0.30, green: 0.49, blue: 0.06, alpha: 1)
            )
        case .flex:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.99, green: 0.88, blue: 0.28, alpha: 1),
                light: UIColor(red: 0.63, green: 0.38, blue: 0.03, alpha: 1)
            )
        case .home:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.99, green: 0.68, blue: 0.36, alpha: 1),
                light: UIColor(red: 0.76, green: 0.25, blue: 0.05, alpha: 1)
            )
        case .skip:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.97, green: 0.44, blue: 0.44, alpha: 1),
                light: UIColor(red: 0.73, green: 0.11, blue: 0.11, alpha: 1)
            )
        }
    }

    /// Always-dark-hero-optimized badge colors (for TitleDetail Hero Scoreboard & Home Hero Spotlight)
    var heroBadgeBackground: Color {
        switch self {
        case .premium: return Color(red: 0.02, green: 0.37, blue: 0.25).opacity(0.90)
        case .theater: return Color(red: 0.64, green: 0.90, blue: 0.21).opacity(0.20)
        case .flex:    return Color(red: 0.98, green: 0.80, blue: 0.08).opacity(0.20)
        case .home:    return Color(red: 0.98, green: 0.45, blue: 0.09).opacity(0.25)
        case .skip:    return Color(red: 0.73, green: 0.11, blue: 0.11).opacity(0.80)
        }
    }

    var heroBadgeForeground: Color {
        switch self {
        case .premium: return Color(red: 0.92, green: 0.99, blue: 0.96)
        case .theater: return Color(red: 0.85, green: 0.98, blue: 0.62)
        case .flex:    return Color(red: 0.99, green: 0.94, blue: 0.54)
        case .home:    return Color(red: 1.00, green: 0.84, blue: 0.67)
        case .skip:    return Color(red: 1.00, green: 0.95, blue: 0.95)
        }
    }

    var scoreBadgeFill: Color {
        switch self {
        case .premium: return Color(red: 0.02, green: 0.37, blue: 0.25) // Emerald-800 dark green
        case .theater: return Color(red: 0.64, green: 0.90, blue: 0.21) // Lime-400 bright light green
        case .flex:    return Color(red: 0.98, green: 0.80, blue: 0.08) // Yellow-400
        case .home:    return Color(red: 0.98, green: 0.57, blue: 0.24) // Orange-400 warm coral
        case .skip:    return Color(red: 0.73, green: 0.11, blue: 0.11) // Red-700 deep crimson red
        }
    }

    var scoreBadgeText: Color {
        switch self {
        case .premium: return Color(red: 0.92, green: 0.99, blue: 0.96) // Crisp Emerald-50 white
        case .skip:    return .white
        case .theater, .flex, .home: return .black
        }
    }

    var badgeBackground: Color {
        switch self {
        case .premium:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.02, green: 0.37, blue: 0.25, alpha: 0.90),
                light: UIColor(red: 0.02, green: 0.47, blue: 0.34, alpha: 0.14)
            )
        case .theater:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.64, green: 0.90, blue: 0.21, alpha: 0.20),
                light: UIColor(red: 0.40, green: 0.64, blue: 0.05, alpha: 0.15)
            )
        case .flex:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.98, green: 0.80, blue: 0.08, alpha: 0.20),
                light: UIColor(red: 0.85, green: 0.55, blue: 0.02, alpha: 0.15)
            )
        case .home:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.98, green: 0.45, blue: 0.09, alpha: 0.25),
                light: UIColor(red: 0.92, green: 0.35, blue: 0.05, alpha: 0.14)
            )
        case .skip:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.73, green: 0.11, blue: 0.11, alpha: 0.80),
                light: UIColor(red: 0.86, green: 0.15, blue: 0.15, alpha: 0.12)
            )
        }
    }

    var badgeForeground: Color {
        switch self {
        case .premium:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.92, green: 0.99, blue: 0.96, alpha: 1),
                light: UIColor(red: 0.02, green: 0.37, blue: 0.27, alpha: 1)
            )
        case .theater:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.85, green: 0.98, blue: 0.62, alpha: 1),
                light: UIColor(red: 0.25, green: 0.38, blue: 0.07, alpha: 1)
            )
        case .flex:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.99, green: 0.94, blue: 0.54, alpha: 1),
                light: UIColor(red: 0.52, green: 0.30, blue: 0.05, alpha: 1)
            )
        case .home:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 1.00, green: 0.84, blue: 0.67, alpha: 1),
                light: UIColor(red: 0.60, green: 0.20, blue: 0.07, alpha: 1)
            )
        case .skip:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 1.00, green: 0.95, blue: 0.95, alpha: 1),
                light: UIColor(red: 0.73, green: 0.11, blue: 0.11, alpha: 1)
            )
        }
    }

    var badgeBorder: Color {
        switch self {
        case .premium:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.06, green: 0.73, blue: 0.51, alpha: 0.75),
                light: UIColor(red: 0.02, green: 0.47, blue: 0.34, alpha: 0.35)
            )
        case .theater:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.64, green: 0.90, blue: 0.21, alpha: 0.55),
                light: UIColor(red: 0.30, green: 0.49, blue: 0.06, alpha: 0.35)
            )
        case .flex:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.98, green: 0.80, blue: 0.08, alpha: 0.55),
                light: UIColor(red: 0.63, green: 0.38, blue: 0.03, alpha: 0.35)
            )
        case .home:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.98, green: 0.57, blue: 0.24, alpha: 0.55),
                light: UIColor(red: 0.76, green: 0.25, blue: 0.05, alpha: 0.35)
            )
        case .skip:
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.94, green: 0.27, blue: 0.27, alpha: 0.75),
                light: UIColor(red: 0.86, green: 0.15, blue: 0.15, alpha: 0.35)
            )
        }
    }

    var barFill: Color {
        switch self {
        case .premium: return Color(red: 0.02, green: 0.59, blue: 0.41) // Rich dark green bar
        case .theater: return Color(red: 0.64, green: 0.90, blue: 0.21) // Lime-400 bar
        case .flex:    return Color(red: 0.98, green: 0.80, blue: 0.08) // Yellow-400 bar
        case .home:    return Color(red: 0.98, green: 0.57, blue: 0.24) // Coral-orange bar
        case .skip:    return Color(red: 0.86, green: 0.15, blue: 0.15) // Red-600 bar
        }
    }
}

struct VerdictInfo: Codable, Hashable {
    let tier: VerdictTier
    let message: String
    let shortTag: String
}

enum CineScoring {
    static let steppedScale: [Double] = [
        0, 0.3, 0.5, 0.7,
        1, 1.3, 1.5, 1.7,
        2, 2.3, 2.5, 2.7,
        3, 3.3, 3.5, 3.7,
        4, 4.3, 4.5, 4.7,
        5
    ]

    static func snap(_ value: Double) -> Double {
        let clamped = min(5.0, max(0.0, value))
        var best = steppedScale[0]
        var bestDiff = abs(clamped - best)
        for candidate in steppedScale {
            let diff = abs(clamped - candidate)
            if diff < bestDiff - 1e-9 || (abs(diff - bestDiff) <= 1e-9 && candidate > best) {
                best = candidate
                bestDiff = diff
            }
        }
        return best
    }

    static func format(_ score: Double) -> String {
        let s = snap(score)
        if abs(s.rounded() - s) < 1e-6 {
            return String(Int(s.rounded()))
        }
        return String(format: "%.1f", s)
    }

    static func isCatalogClassicMovie(
        type: MediaType,
        releaseYear: Int,
        inTheaters: Bool = false,
        now: Date = Date()
    ) -> Bool {
        guard type == .movie, !inTheaters else { return false }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        let currentYear = cal.component(.year, from: now)
        return releaseYear > 0 && releaseYear <= currentYear - 2
    }

    static func verdict(for score: Double, type: MediaType, isClassic: Bool = false) -> VerdictInfo {
        let s = snap(score)
        if type == .tvSeries {
            if s <= 1.7 {
                return VerdictInfo(tier: .skip, message: "Leave It on the Shelf — Total Skip", shortTag: "Hard Pass")
            } else if s <= 2.7 {
                return VerdictInfo(tier: .home, message: "Watch Only If You're Out of Shows", shortTag: "Optional")
            } else if s <= 3.3 {
                return VerdictInfo(tier: .flex, message: "Easy Weekend Watch — TV or Tablet Ready", shortTag: "Weekend Watch")
            } else if s <= 3.7 {
                return VerdictInfo(tier: .theater, message: "Clear Your Schedule — Big-Screen Binge Worthy", shortTag: "Big TV Binge")
            } else {
                return VerdictInfo(tier: .premium, message: "Drop Everything — Binge in 4K on Your Biggest TV", shortTag: "4K Must-Binge")
            }
        } else {
            if s <= 1.7 {
                return VerdictInfo(tier: .skip, message: "Hard Pass — Protect Your Two Hours", shortTag: "Hard Pass")
            } else if s <= 2.7 {
                return VerdictInfo(
                    tier: .home,
                    message: isClassic ? "Casual Couch Watch — Fine Background Pick" : "Skip the Ticket — Save It for Couch Night",
                    shortTag: "Couch Watch"
                )
            } else if s <= 3.3 {
                return VerdictInfo(
                    tier: .flex,
                    message: isClassic ? "Solid Movie Night — Great on Any Screen" : "Theater or Couch — Works Great Either Way",
                    shortTag: isClassic ? "Movie Night" : "Theater / Home"
                )
            } else if s <= 3.7 {
                return VerdictInfo(
                    tier: .theater,
                    message: isClassic ? "Grab Your Popcorn — Essential Big-TV Watch" : "Grab Your Popcorn — Built for the Big Screen",
                    shortTag: isClassic ? "Big-TV Pick" : "Big Screen"
                )
            } else {
                return VerdictInfo(
                    tier: .premium,
                    message: isClassic ? "All-Time Must-Watch — Play It on Your Biggest Screen" : "Go All Out — IMAX, Dolby, 3D or 4DX Only",
                    shortTag: isClassic ? "Must-Watch" : "IMAX / Dolby"
                )
            }
        }
    }
}
