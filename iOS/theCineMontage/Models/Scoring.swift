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

    var accentColor: Color {
        switch self {
        case .premium: return Color(red: 0.98, green: 0.80, blue: 0.14) // Cinema Gold
        case .theater: return Color(red: 0.20, green: 0.83, blue: 0.60) // Emerald
        case .flex:    return Color(red: 0.22, green: 0.74, blue: 0.97) // Sky
        case .home:    return Color(red: 0.96, green: 0.62, blue: 0.04) // Amber
        case .skip:    return Color(red: 0.96, green: 0.35, blue: 0.44) // Rose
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
