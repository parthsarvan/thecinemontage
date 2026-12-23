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
        case .premium: return "4 – 5 • IMAX / 4K"
        case .theater: return "3.5 – 3.7 • Big Screen"
        case .flex: return "3 – 3.3 • Flexible"
        case .home: return "2 – 2.7 • Couch"
        case .skip: return "0 – 1.7 • Hard Pass"
        }
    }

    /// 5-Tier Semantic Color Scale:
    /// 4–5 Dark Emerald Green | 3.5–3.7 Bright Lime Green | 3–3.3 Golden Yellow | 2–2.7 Warm Coral | 0–1.7 Deep Crimson Red
    var accentColor: Color {
        switch self {
        case .premium: return Color(red: 0.20, green: 0.83, blue: 0.56) // Emerald-400 text/accent
        case .theater: return Color(red: 0.74, green: 0.95, blue: 0.38) // Lime-300 text/accent
        case .flex:    return Color(red: 0.99, green: 0.88, blue: 0.28) // Yellow-300 text/accent
        case .home:    return Color(red: 0.99, green: 0.68, blue: 0.36) // Orange-300 coral text/accent
        case .skip:    return Color(red: 0.97, green: 0.44, blue: 0.44) // Red-400 text/accent
        }
    }

    var scoreBadgeFill: Color {
        switch self {
        case .premium: return Color(red: 0.02, green: 0.37, blue: 0.25) // Emerald-800 dark green
        case .theater: return Color(red: 0.64, green: 0.90, blue: 0.21) // Lime-400 bright light green
        case .flex:    return Color(red: 0.98, green: 0.80, blue: 0.08) // Yellow-400
        case .home:    return Color(red: 0.98, green: 0.57, blue: 0.24) // Orange-400 warm light red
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
        case .premium: return Color(red: 0.02, green: 0.37, blue: 0.25).opacity(0.90)
        case .theater: return Color(red: 0.64, green: 0.90, blue: 0.21).opacity(0.20)
        case .flex:    return Color(red: 0.98, green: 0.80, blue: 0.08).opacity(0.20)
        case .home:    return Color(red: 0.98, green: 0.45, blue: 0.09).opacity(0.25)
        case .skip:    return Color(red: 0.73, green: 0.11, blue: 0.11).opacity(0.80)
        }
    }

    var badgeForeground: Color {
        switch self {
        case .premium: return Color(red: 0.92, green: 0.99, blue: 0.96)
        case .theater: return Color(red: 0.85, green: 0.98, blue: 0.62)
        case .flex:    return Color(red: 0.99, green: 0.94, blue: 0.54)
        case .home:    return Color(red: 1.00, green: 0.84, blue: 0.67)
        case .skip:    return Color(red: 1.00, green: 0.95, blue: 0.95)
        }
    }

    var badgeBorder: Color {
        switch self {
        case .premium: return Color(red: 0.06, green: 0.73, blue: 0.51).opacity(0.75)
        case .theater: return Color(red: 0.64, green: 0.90, blue: 0.21).opacity(0.55)
        case .flex:    return Color(red: 0.98, green: 0.80, blue: 0.08).opacity(0.55)
        case .home:    return Color(red: 0.98, green: 0.57, blue: 0.24).opacity(0.55)
        case .skip:    return Color(red: 0.94, green: 0.27, blue: 0.27).opacity(0.75)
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

    static func verdict(for score: Double, type: MediaType) -> VerdictInfo {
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
                return VerdictInfo(tier: .home, message: "Skip the Ticket — Save It for Couch Night", shortTag: "Couch Watch")
            } else if s <= 3.3 {
                return VerdictInfo(tier: .flex, message: "Theater or Couch — Works Great Either Way", shortTag: "Theater / Home")
            } else if s <= 3.7 {
                return VerdictInfo(tier: .theater, message: "Grab Your Popcorn — Built for the Big Screen", shortTag: "Big Screen")
            } else {
                return VerdictInfo(tier: .premium, message: "Go All Out — IMAX, Dolby, 3D or 4DX Only", shortTag: "IMAX / Dolby")
            }
        }
    }
}
