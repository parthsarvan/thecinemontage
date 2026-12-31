import SwiftUI

struct WhyCineMontageView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.openURL) private var openURL
    @State private var selectedGroup: PlatformGroup = .global

    private struct FeatureHighlight: Identifiable {
        var id: String { title }
        let icon: String
        let accent: Color
        let title: String
        let desc: String
        let cta: String
        let destination: FeatureDest
    }

    private enum FeatureDest {
        case wrapped
        case founder
        case none
    }

    private var featureCards: [FeatureHighlight] {
        [
            FeatureHighlight(
                icon: "sparkles",
                accent: CinemaTheme.gold,
                title: "10-Second Tonight's Pick",
                desc: "Filter by Netflix, Prime, Apple TV+, In Theaters, language, genre, and minimum verdict — then tap Shuffle for instant picks.",
                cta: "Available right on Home",
                destination: .none
            ),
            FeatureHighlight(
                icon: "photo.on.rectangle.angled",
                accent: Color(red: 0.20, green: 0.83, blue: 0.56),
                title: "1-Tap HD Verdict Cards",
                desc: "Generate dark-cinema 9:16 Instagram Story & 1:1 X cards featuring the poster, your exact score, and verdict tagline in one tap.",
                cta: "Tap Verdict Card on any title",
                destination: .none
            ),
            FeatureHighlight(
                icon: "person.2.fill",
                accent: CinemaTheme.indigo,
                title: "3 Perspectives: Founder, Critics & Room",
                desc: "Founder's Cut, Approved Critics (isolated from review-bombing & unlocked early for press screenings), and The Room with live Taste Match %.",
                cta: "Explore Approved Critics & The Room",
                destination: .none
            ),
            FeatureHighlight(
                icon: "book.pages.fill",
                accent: .orange,
                title: "Watch Diary & Yearly Wrapped",
                desc: "Log every watch by venue (IMAX, Theater, or Couch) and export your shareable yearly CineMontage Wrapped story card for free.",
                cta: "Open My Wrapped →",
                destination: .wrapped
            ),
            FeatureHighlight(
                icon: "bell.badge.fill",
                accent: .red,
                title: "Zero-Spoiler Notify Me Alerts",
                desc: "Tap Notify Me on any Coming Soon release and get a native lock-screen push alert the moment The Founder's Cut verdict drops.",
                cta: "Tap Notify Me on Coming Soon",
                destination: .none
            ),
            FeatureHighlight(
                icon: "iphone.gen3",
                accent: .cyan,
                title: "Web & Native iOS Live Today",
                desc: "Blazing-fast experience across desktop web, iPhone, and iPad — with 1-tap Apple & Google login. Native Android (Closed Testing) & Apple Vision Pro coming soon.",
                cta: "Meet the Founders →",
                destination: .founder
            ),
        ]
    }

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
        var id: String { feature }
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
                Row(feature: "100% Ad-Free (No Paywall)", cm: .yes("Free & Ad-Free"), others: [.no, .no, .no, .partial("Paid Pro"), .partial("Paid VIP")]),
                Row(feature: "Movies & TV Together", cm: .yes(), others: [.yes(), .yes(), .yes(), .partial("Movies Primary"), .yes()]),
                Row(feature: "IMAX / Theater / Couch Scale", cm: .yes("21-pt"), others: [.no, .no, .no, .no, .no]),
                Row(feature: "3 Scores (Founder + Critics + Room)", cm: .yes("3-Tier"), others: [.no, .partial("2-Tier"), .no, .no, .no]),
                Row(feature: "Per-Season TV Ratings", cm: .yes(), others: [.no, .partial("Partial"), .partial("Articles"), .no, .yes()]),
                Row(feature: "Curated Global Cinema", cm: .yes(), others: [.partial("US-Led"), .partial("West"), .partial("West"), .partial("Indie"), .partial("Partial")]),
                Row(feature: "Tonight's Pick Finder", cm: .yes(), others: [.partial("Basic"), .partial("Browse"), .no, .partial("Pro"), .partial("VIP")]),
                Row(feature: "Zero-Spoiler Verdict-Drop Alerts", cm: .yes(), others: [.no, .no, .no, .no, .partial("Air Dates")]),
                Row(feature: "Taste Match % & Block", cm: .yes(), others: [.no, .partial("Follow"), .no, .partial("Follow & Block"), .partial("Follow")]),
                Row(feature: "1-Tap Story Verdict Cards", cm: .yes(), others: [.no, .no, .no, .partial("Basic Card"), .no]),
                Row(feature: "Watch Diary + Free Wrapped", cm: .yes("Free"), others: [.partial("Ratings"), .no, .no, .partial("Diary & Year"), .partial("VIP Stats")]),
            ]
        } else {
            return [
                Row(feature: "100% Ad-Free & Zero Pop-Ups", cm: .yes("Zero Ads"), others: [.yes("Clean UI"), .no, .no, .no]),
                Row(feature: "Actionable Where-to-Watch Scale", cm: .yes("21-pt"), others: [.partial("Tag Scale"), .no, .no, .no]),
                Row(feature: "Hollywood + Bollywood + South + K/J", cm: .yes(), others: [.yes(), .partial("Articles"), .partial("Articles"), .partial("Bollywood")]),
                Row(feature: "3 Scores (Founder + Critics + Room)", cm: .yes("3-Tier"), others: [.partial("Community"), .partial("Editorial"), .partial("Editorial"), .partial("Editorial")]),
                Row(feature: "10-Second Tonight's Pick", cm: .yes(), others: [.no, .no, .no, .no]),
                Row(feature: "Zero-Spoiler Verdict-Drop Alerts", cm: .yes(), others: [.no, .partial("News"), .partial("News"), .no]),
                Row(feature: "Taste Match % + Follow & Block", cm: .yes(), others: [.partial("Clubs"), .no, .no, .no]),
                Row(feature: "1-Tap HD Story Verdict Cards", cm: .yes(), others: [.no, .no, .no, .no]),
                Row(feature: "Watch Diary + Yearly Wrapped", cm: .yes(), others: [.no, .no, .no, .no]),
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
                        .foregroundStyle(CinemaTheme.goldText)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
                        .overlay(Capsule().strokeBorder(CinemaTheme.goldText.opacity(0.35), lineWidth: 0.9))

                    Text("Built for Cinema.\nNot Ad Networks.")
                        .font(.largeTitle.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .multilineTextAlignment(.center)

                    Text("Instead of pop-ups and vague percentages, theCineMontage tells you honestly whether a title deserves IMAX, a regular theater, your couch, or a hard pass.")
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .multilineTextAlignment(.center)
                        .lineSpacing(3)
                }
                .padding(22)
                .frame(maxWidth: .infinity)
                .cinemaCard(cornerRadius: 24, accentBorder: CinemaTheme.goldText)

                // Comparison Table
                VStack(alignment: .leading, spacing: 12) {
                    Text("How theCineMontage Stacks Up")
                        .font(.title3.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)

                    Picker("Platforms", selection: $selectedGroup) {
                        ForEach(PlatformGroup.allCases) { group in
                            Text(group.rawValue).tag(group)
                        }
                    }
                    .pickerStyle(.segmented)

                    if sizeClass != .regular {
                        Text("Swipe horizontally to compare platforms →")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(CinemaTheme.textMuted)
                    }

                    if sizeClass == .regular {
                        comparisonTableContent(isWide: true)
                    } else {
                        ScrollView(.horizontal, showsIndicators: false) {
                            comparisonTableContent(isWide: false)
                        }
                    }
                }

                // 5-Tier Color Scale
                VStack(alignment: .leading, spacing: 12) {
                    Text("The 5-Tier Color Verdict Scale")
                        .font(.title3.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)

                    let tiers: [(String, Double)] = [
                        ("4.0+", 4.5),
                        ("3.5+", 3.5),
                        ("3.0+", 3.0),
                        ("2.0+", 2.5),
                        ("Below 2.0", 1.0),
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
                                .foregroundStyle(CinemaTheme.textPrimary)
                            Text("Series: \(tv.message)")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textSecondary)
                        }
                        .padding(14)
                        .cinemaCard(cornerRadius: 16, accentBorder: mv.tier.badgeBorder)
                    }
                }

                // 4. Built for Modern Movie Lovers (6 Feature Cards)
                VStack(alignment: .leading, spacing: 14) {
                    VStack(alignment: .leading, spacing: 4) {
                        Label("BUILT FOR MODERN MOVIE LOVERS", systemImage: "checkmark.shield.fill")
                            .font(.caption2.weight(.black))
                            .foregroundStyle(CinemaTheme.goldText)
                        Text("Everything You Need — Zero Clutter")
                            .font(.title3.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                    }

                    let columns = sizeClass == .regular
                        ? [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]
                        : [GridItem(.flexible())]

                    LazyVGrid(columns: columns, spacing: 12) {
                        ForEach(featureCards) { card in
                            switch card.destination {
                            case .wrapped:
                                NavigationLink {
                                    WrappedView()
                                } label: {
                                    featureCardBody(card)
                                }
                                .buttonStyle(.plain)
                            case .founder:
                                NavigationLink {
                                    FounderView()
                                } label: {
                                    featureCardBody(card)
                                }
                                .buttonStyle(.plain)
                            case .none:
                                featureCardBody(card)
                            }
                        }
                    }
                }

                // 5. Global Cinema Promise + Bottom CTA
                VStack(alignment: .leading, spacing: 14) {
                    Label("HOLLYWOOD • BOLLYWOOD • SOUTH INDIAN • KOREAN • JAPANESE", systemImage: "globe")
                        .font(.system(size: 10, weight: .black))
                        .foregroundStyle(CinemaTheme.goldText)

                    Text("Ready to Ditch Pop-Ups Forever?")
                        .font(.title2.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)

                    Text("Join The Room in 1 tap with Apple, Google, or Email — completely free, forever ad-free.")
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .lineSpacing(3)

                    HStack(spacing: 10) {
                        if appState.user == nil {
                            Button {
                                Haptics.light()
                                appState.presentAuth(.register)
                            } label: {
                                Text("Join The Room Free")
                                    .font(.subheadline.weight(.black))
                                    .foregroundStyle(.black)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 12)
                                    .background(CinemaTheme.gold, in: Capsule())
                            }
                            .buttonStyle(.plain)
                        } else {
                            NavigationLink {
                                WrappedView()
                            } label: {
                                Text("Open My Wrapped")
                                    .font(.subheadline.weight(.black))
                                    .foregroundStyle(.black)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 12)
                                    .background(CinemaTheme.gold, in: Capsule())
                            }
                            .buttonStyle(.plain)
                        }

                        NavigationLink {
                            FounderView()
                        } label: {
                            Text("Meet The Founders")
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 12)
                                .liquidGlassPill(interactive: true)
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.top, 4)
                }
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .leading)
                .cinemaCard(cornerRadius: 22, accentBorder: CinemaTheme.goldText.opacity(0.45))

                // Methodology & Charter + For Critics Links
                HStack(spacing: 10) {
                    Button {
                        Haptics.light()
                        if let url = URL(string: "https://thecinemontage.com/methodology") {
                            openURL(url)
                        }
                    } label: {
                        Label("Methodology & Charter", systemImage: "checkmark.shield.fill")
                            .font(.caption.weight(.black))
                            .foregroundStyle(.black)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 11)
                            .background(CinemaTheme.gold, in: Capsule())
                    }
                    .buttonStyle(.plain)

                    Button {
                        Haptics.light()
                        if let url = URL(string: "https://thecinemontage.com/for-critics") {
                            openURL(url)
                        }
                    } label: {
                        Label("For Critics", systemImage: "star.fill")
                            .font(.caption.weight(.black))
                            .foregroundStyle(CinemaTheme.purpleAccent)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 11)
                            .background(CinemaTheme.purpleAccent.opacity(0.14), in: Capsule())
                            .overlay(Capsule().strokeBorder(CinemaTheme.purpleAccent.opacity(0.45), lineWidth: 0.9))
                    }
                    .buttonStyle(.plain)
                }

                // 6. Disclaimer & Trademarks
                VStack(alignment: .leading, spacing: 6) {
                    Text("DISCLAIMER & TRADEMARKS")
                        .font(.system(size: 10, weight: .black))
                        .foregroundStyle(CinemaTheme.textSecondary)
                    Text("All third-party names, brands, and trademarks mentioned on this page (including IMDb, Rotten Tomatoes, IGN, Letterboxd, Trakt, Moctale, Times of India, Indian Express, and Bollywood Hungama) are the property of their respective owners and are referenced strictly for factual feature comparison. theCineMontage is an independent platform and is not affiliated with, sponsored by, or endorsed by any of the platforms listed above. Feature availability reflects publicly available free tiers as of December 2026 and is subject to change. Catalog metadata, posters, and streaming availability are sourced via TMDB, JustWatch, OMDb, and MDBList; this product uses the TMDB API but is not endorsed or certified by TMDB.")
                        .font(.caption2)
                        .foregroundStyle(CinemaTheme.textMuted)
                        .lineSpacing(3)
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                )
            }
            .padding(16)
            .padding(.bottom, 32)
        }
        .background(CinemaTheme.background.ignoresSafeArea())
        .navigationTitle("Why CineMontage")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                QuickActionsToolbarMenu()
            }
        }
    }

    private func featureCardBody(_ card: FeatureHighlight) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Image(systemName: card.icon)
                .font(.headline.weight(.bold))
                .foregroundStyle(card.accent)
                .frame(width: 40, height: 40)
                .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 11, style: .continuous)
                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                )

            Text(card.title)
                .font(.headline.weight(.black))
                .foregroundStyle(CinemaTheme.textPrimary)
                .multilineTextAlignment(.leading)

            Text(card.desc)
                .font(.caption)
                .foregroundStyle(CinemaTheme.textSecondary)
                .multilineTextAlignment(.leading)
                .lineSpacing(3)

            Spacer(minLength: 4)

            Text(card.cta)
                .font(.caption2.weight(.black))
                .foregroundStyle(CinemaTheme.goldText)
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .cinemaCard(cornerRadius: 18)
    }

    @ViewBuilder
    private func comparisonTableContent(isWide: Bool) -> some View {
        VStack(spacing: 0) {
            // Header Row
            HStack(spacing: 0) {
                Text("FEATURE")
                    .font(.system(size: 10, weight: .black))
                    .foregroundStyle(CinemaTheme.textMuted)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 12)
                    .frame(width: isWide ? 210 : 156, alignment: .leading)

                Text("CineMontage")
                    .font(.caption2.weight(.black))
                    .foregroundStyle(CinemaTheme.goldText)
                    .padding(.vertical, 12)
                    .padding(.horizontal, 4)
                    .frame(
                        minWidth: isWide ? 0 : 90,
                        maxWidth: isWide ? .infinity : 90,
                        maxHeight: .infinity
                    )
                    .background(CinemaTheme.gold.opacity(0.14))

                ForEach(platforms, id: \.self) { name in
                    Text(name)
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .multilineTextAlignment(.center)
                        .padding(.vertical, 12)
                        .padding(.horizontal, 4)
                        .frame(
                            minWidth: isWide ? 0 : 78,
                            maxWidth: isWide ? .infinity : 78,
                            maxHeight: .infinity
                        )
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .background(CinemaTheme.elevated)

            ForEach(rows) { row in
                Divider().overlay(CinemaTheme.subtleBorder)
                HStack(spacing: 0) {
                    Text(row.feature)
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 12)
                        .frame(width: isWide ? 210 : 156, alignment: .leading)

                    statusCell(row.cm, highlight: true)
                        .padding(.vertical, 10)
                        .padding(.horizontal, 4)
                        .frame(
                            minWidth: isWide ? 0 : 90,
                            maxWidth: isWide ? .infinity : 90,
                            maxHeight: .infinity
                        )
                        .background(CinemaTheme.gold.opacity(0.08))

                    ForEach(Array(row.others.enumerated()), id: \.offset) { _, status in
                        statusCell(status, highlight: false)
                            .padding(.vertical, 10)
                            .padding(.horizontal, 4)
                            .frame(
                                minWidth: isWide ? 0 : 78,
                                maxWidth: isWide ? .infinity : 78,
                                maxHeight: .infinity
                            )
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: isWide ? .infinity : nil)
        .background(CinemaTheme.surface)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }

    @ViewBuilder
    private func statusCell(_ status: Status, highlight: Bool) -> some View {
        switch status {
        case .yes(let note):
            VStack(spacing: 3) {
                Image(systemName: "checkmark.circle.fill")
                    .font(.subheadline)
                    .foregroundStyle(highlight ? CinemaTheme.emeraldText : CinemaTheme.emeraldText.opacity(0.8))
                if let note {
                    Text(note)
                        .font(.system(size: 9, weight: .black))
                        .foregroundStyle(highlight ? CinemaTheme.goldText : CinemaTheme.textMuted)
                }
            }
        case .partial(let label):
            VStack(spacing: 2) {
                Image(systemName: "minus.circle.fill")
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textMuted.opacity(0.75))
                Text(label)
                    .font(.system(size: 9, weight: .semibold))
                    .foregroundStyle(CinemaTheme.textMuted)
                    .multilineTextAlignment(.center)
            }
        case .no:
            Image(systemName: "xmark.circle.fill")
                .font(.caption)
                .foregroundStyle(CinemaTheme.dangerRed)
        }
    }
}
