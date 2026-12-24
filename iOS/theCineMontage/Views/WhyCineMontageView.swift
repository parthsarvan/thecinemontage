import SwiftUI

struct WhyCineMontageView: View {
    @State private var selectedGroup: PlatformGroup = .global

    enum PlatformGroup: String, CaseIterable, Identifiable {
        case global = "Global (5)"
        case indian = "Indian (4)"
        var id: String { rawValue }
    }

    private enum Status {
        case yes(String? = nil)
        case partial(String)
        case no
    }

    private struct Row: Identifiable {
        let id = UUID()
        let feature: String
        let cm: Status
        let others: [Status]
    }

    private var platforms: [String] {
        selectedGroup == .global
            ? ["IMDb", "Rotten Tom.", "IGN", "Letterboxd", "Trakt"]
            : ["Moctale", "TOI", "Indian Exp.", "Bollywood H."]
    }

    private var rows: [Row] {
        if selectedGroup == .global {
            return [
                Row(feature: "100% Ad-Free (Free)", cm: .yes("Free"), others: [.no, .no, .no, .partial("Pro"), .partial("VIP")]),
                Row(feature: "Movies & TV Together", cm: .yes(), others: [.yes(), .yes(), .yes(), .partial("Movies"), .yes()]),
                Row(feature: "IMAX / Theater / Couch Scale", cm: .yes("21-pt"), others: [.no, .no, .no, .no, .no]),
                Row(feature: "Equal Global Cinema", cm: .yes(), others: [.partial("Uneven"), .partial("West"), .partial("West"), .partial("Indie"), .partial("Partial")]),
                Row(feature: "Tonight's Pick Finder", cm: .yes(), others: [.no, .no, .no, .partial("Pro"), .partial("VIP")]),
                Row(feature: "Zero-Spoiler Push Alerts", cm: .yes(), others: [.no, .no, .no, .no, .partial("Air Dates")]),
                Row(feature: "Taste Match % & Block", cm: .yes(), others: [.no, .partial("Follow"), .no, .partial("No %"), .partial("Follow")]),
                Row(feature: "1-Tap Story Verdict Cards", cm: .yes(), others: [.no, .no, .no, .no, .no]),
                Row(feature: "Watch Diary + Free Wrapped", cm: .yes("Free"), others: [.no, .no, .no, .partial("Diary"), .partial("VIP")]),
            ]
        } else {
            return [
                Row(feature: "100% Ad-Free & Zero Pop-Ups", cm: .yes("Zero Ads"), others: [.yes("Clean"), .no, .no, .no]),
                Row(feature: "Actionable Where-to-Watch Scale", cm: .yes("21-pt"), others: [.partial("Tags"), .no, .no, .no]),
                Row(feature: "Hollywood + Bollywood + South + K/J", cm: .yes(), others: [.yes(), .partial("Articles"), .partial("Articles"), .partial("Bollywood")]),
                Row(feature: "Dual Scores (Editorial + Room)", cm: .yes(), others: [.partial("Room"), .partial("Editorial"), .partial("Editorial"), .partial("Editorial")]),
                Row(feature: "10-Second Tonight's Pick", cm: .yes(), others: [.no, .no, .no, .no]),
                Row(feature: "Zero-Spoiler Native Push Alerts", cm: .yes(), others: [.no, .partial("News"), .partial("News"), .no]),
                Row(feature: "Taste Match % + Follow & Block", cm: .yes(), others: [.partial("Clubs"), .no, .no, .no]),
                Row(feature: "1-Tap HD Story Verdict Cards", cm: .yes(), others: [.no, .no, .no, .no]),
                Row(feature: "Watch Diary + Free Wrapped", cm: .yes(), others: [.no, .no, .no, .no]),
            ]
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                // Hero
                VStack(spacing: 12) {
                    Label("100% AD-FREE • ZERO TRACKERS • ZERO PAYWALLS", systemImage: "eye.slash.fill")
                        .font(.system(size: 10, weight: .black))
                        .foregroundStyle(CinemaTheme.gold)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(CinemaTheme.gold.opacity(0.14), in: Capsule())
                        .overlay(Capsule().strokeBorder(CinemaTheme.gold.opacity(0.35), lineWidth: 0.9))

                    Text("Built for Cinema.\nNot Ad Networks.")
                        .font(.largeTitle.weight(.black))
                        .foregroundStyle(.white)
                        .multilineTextAlignment(.center)

                    Text("Instead of pop-ups and vague percentages, theCineMontage tells you honestly whether a title deserves IMAX, a regular theater, your couch, or a hard pass.")
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.76))
                        .multilineTextAlignment(.center)
                        .lineSpacing(3)
                }
                .padding(22)
                .frame(maxWidth: .infinity)
                .cinemaCard(cornerRadius: 24, accentBorder: CinemaTheme.gold)

                // Comparison Table
                VStack(alignment: .leading, spacing: 12) {
                    Text("How theCineMontage Stacks Up")
                        .font(.title3.weight(.black))
                        .foregroundStyle(.white)

                    Picker("Platforms", selection: $selectedGroup) {
                        ForEach(PlatformGroup.allCases) { group in
                            Text(group.rawValue).tag(group)
                        }
                    }
                    .pickerStyle(.segmented)

                    Text("Swipe horizontally to compare platforms →")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.white.opacity(0.5))

                    ScrollView(.horizontal, showsIndicators: false) {
                        VStack(spacing: 0) {
                            // Header Row
                            HStack(spacing: 0) {
                                Text("FEATURE")
                                    .font(.system(size: 10, weight: .black))
                                    .foregroundStyle(.white.opacity(0.5))
                                    .frame(width: 156, alignment: .leading)
                                    .padding(.horizontal, 12)

                                Text("CineMontage")
                                    .font(.caption2.weight(.black))
                                    .foregroundStyle(CinemaTheme.gold)
                                    .frame(width: 86)
                                    .padding(.vertical, 12)
                                    .background(CinemaTheme.gold.opacity(0.12))

                                ForEach(platforms, id: \.self) { name in
                                    Text(name)
                                        .font(.caption2.weight(.bold))
                                        .foregroundStyle(.white.opacity(0.78))
                                        .frame(width: 78)
                                        .multilineTextAlignment(.center)
                                }
                            }
                            .background(Color.white.opacity(0.05))

                            ForEach(rows) { row in
                                Divider().overlay(Color.white.opacity(0.08))
                                HStack(spacing: 0) {
                                    Text(row.feature)
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(.white)
                                        .frame(width: 156, alignment: .leading)
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 11)

                                    statusCell(row.cm, highlight: true)
                                        .frame(width: 86)
                                        .padding(.vertical, 10)
                                        .background(CinemaTheme.gold.opacity(0.06))

                                    ForEach(Array(row.others.enumerated()), id: \.offset) { _, status in
                                        statusCell(status, highlight: false)
                                            .frame(width: 78)
                                            .padding(.vertical, 10)
                                    }
                                }
                            }
                        }
                        .background(CinemaTheme.surface)
                        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 18, style: .continuous)
                                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                        )
                    }
                }

                // 5-Tier Color Scale
                VStack(alignment: .leading, spacing: 12) {
                    Text("The 5-Tier Color Verdict Scale")
                        .font(.title3.weight(.black))
                        .foregroundStyle(.white)

                    let tiers: [(String, Double)] = [
                        ("4.0 – 5.0", 4.5),
                        ("3.5 – 3.7", 3.5),
                        ("3.0 – 3.3", 3.0),
                        ("2.0 – 2.7", 2.5),
                        ("0.0 – 1.7", 1.0),
                    ]
                    ForEach(tiers, id: \.0) { range, sample in
                        let mv = CineScoring.verdict(for: sample, type: .movie)
                        let tv = CineScoring.verdict(for: sample, type: .tvSeries)
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(range)
                                    .font(.caption.weight(.black).monospacedDigit())
                                    .foregroundStyle(mv.tier.scoreBadgeText)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 4)
                                    .background(mv.tier.scoreBadgeFill, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                                Text(mv.shortTag.uppercased())
                                    .font(.caption2.weight(.black))
                                    .foregroundStyle(mv.tier.accentColor)
                                Spacer()
                            }
                            Text("Movie: \(mv.message)")
                                .font(.caption)
                                .foregroundStyle(.white.opacity(0.86))
                            Text("Series: \(tv.message)")
                                .font(.caption)
                                .foregroundStyle(.white.opacity(0.72))
                        }
                        .padding(14)
                        .cinemaCard(cornerRadius: 16, accentBorder: mv.tier.badgeBorder)
                    }
                }
            }
            .padding(16)
            .padding(.bottom, 32)
        }
        .background(CinemaTheme.background.ignoresSafeArea())
        .navigationTitle("Why CineMontage")
        .navigationBarTitleDisplayMode(.inline)
    }

    @ViewBuilder
    private func statusCell(_ status: Status, highlight: Bool) -> some View {
        switch status {
        case .yes(let note):
            VStack(spacing: 3) {
                Image(systemName: "checkmark.circle.fill")
                    .font(.subheadline)
                    .foregroundStyle(highlight ? Color.green : Color.green.opacity(0.75))
                if let note {
                    Text(note)
                        .font(.system(size: 9, weight: .black))
                        .foregroundStyle(highlight ? CinemaTheme.gold : .white.opacity(0.55))
                }
            }
        case .partial(let label):
            VStack(spacing: 2) {
                Image(systemName: "minus.circle.fill")
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.35))
                Text(label)
                    .font(.system(size: 9, weight: .semibold))
                    .foregroundStyle(.white.opacity(0.55))
                    .multilineTextAlignment(.center)
            }
        case .no:
            Image(systemName: "xmark.circle.fill")
                .font(.caption)
                .foregroundStyle(.red.opacity(0.55))
        }
    }
}
