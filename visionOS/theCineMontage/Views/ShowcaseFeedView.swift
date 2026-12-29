import SwiftUI

enum ShowcaseMode: Hashable {
    case all
    case movies
    case series

    var mediaType: MediaType? {
        switch self {
        case .all: return nil
        case .movies: return .movie
        case .series: return .tvSeries
        }
    }

    var navTitle: String {
        switch self {
        case .all: return "theCineMontage"
        case .movies: return "Movies"
        case .series: return "TV Series"
        }
    }
}

struct ShowcaseFeedView: View {
    let mode: ShowcaseMode

    @Environment(AppState.self) private var appState
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var feed: HomeFeedDTO?
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var selectedTitle: PublicTitleDTO?
    @State private var showWrapped = false

    var body: some View {
        NavigationStack {
            ZStack {
                CinemaTheme.background.ignoresSafeArea()

                if isLoading && feed == nil {
                    VStack(spacing: 14) {
                        ProgressView()
                            .controlSize(.large)
                            .tint(CinemaTheme.gold)
                        Text("Loading \(mode.navTitle)…")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(CinemaTheme.textMuted)
                    }
                } else if let errorMessage, feed == nil {
                    VStack(spacing: 14) {
                        Image(systemName: "wifi.exclamationmark")
                            .font(.largeTitle)
                            .foregroundStyle(CinemaTheme.goldText)
                        Text("Couldn't load catalog")
                            .font(.headline.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        Text(errorMessage)
                            .font(.caption)
                            .foregroundStyle(CinemaTheme.textSecondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 32)
                        Button("Try Again") {
                            Task { await loadFeed() }
                        }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.black)
                        .padding(.horizontal, 22)
                        .padding(.vertical, 10)
                        .background(CinemaTheme.gold, in: Capsule())
                    }
                } else if let feed {
                    ScrollView {
                        VStack(spacing: 28) {
                            // 1. Full-bleed Hero Spotlight
                            HeroSpotlightView(titles: feed.heroTitles) { title in
                                selectedTitle = title
                            }

                            // 2. Latest on theCineMontage (Last 30 Days & Current Year)
                            let latestSubtitle: String = {
                                if feed.latest30DayCount > feed.latestTitles.count {
                                    return "Showing \(feed.latestTitles.count) of \(feed.latest30DayCount) from the last 30 days · See All →"
                                } else if feed.latest30DayCount >= 14 {
                                    return "\(feed.latest30DayCount) new releases from the last 30 days"
                                } else if feed.latest30DayCount > 0 {
                                    return "Real latest releases — \(feed.latest30DayCount) from the last 30 days & this year"
                                }
                                return "Newest releases sorted by release date"
                            }()
                            PosterCarouselView(
                                heading: mode == .movies
                                    ? "Latest Movies on theCineMontage"
                                    : mode == .series
                                        ? "Latest TV Series on theCineMontage"
                                        : "Latest on theCineMontage",
                                subtitle: latestSubtitle,
                                titles: feed.latestTitles,
                                onSelect: { selectedTitle = $0 },
                                onSeeAll: {
                                    appState.openExplore(preset: ExploreFilterPreset(
                                        type: mode.mediaType,
                                        status: .released,
                                        windowDays: 30,
                                        sort: .newest
                                    ))
                                }
                            )

                            // 3. Coming Soon Carousel — Tap Notify Me to get alerted when reviewed
                            if !feed.upcomingList.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "Coming Soon — Upcoming Movies"
                                        : mode == .series
                                            ? "Coming Soon — Upcoming TV Series"
                                            : "Coming Soon on theCineMontage",
                                    subtitle: "Tap Notify Me — we'll send a push alert when The Founder's Cut drops",
                                    titles: feed.upcomingList,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .upcoming
                                        ))
                                    }
                                )
                            }

                            // Member Watchlist (filtered automatically by mode)
                            let saved = appState.watchlist(for: mode.mediaType)
                            if !saved.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "My Movie Watchlist"
                                        : mode == .series
                                            ? "My Series Watchlist"
                                            : "My Watchlist",
                                    subtitle: "Saved for your next watch night",
                                    titles: saved,
                                    onSelect: { selectedTitle = $0 }
                                )
                            }

                            // 4. Approved Critics' Choice: 4.0 – 5.0
                            if !feed.criticMustWatchList.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "Critics' Must-Watch Movies (4.0 – 5.0)"
                                        : mode == .series
                                            ? "Critics' Must-Binge Series (4.0 – 5.0)"
                                            : "Critics' Must-Watches (4.0 – 5.0)",
                                    subtitle: "Top-rated by our accredited Approved Critics panel",
                                    titles: feed.criticMustWatchList,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .released,
                                            tier: .premium,
                                            source: .critics,
                                            sort: .critics
                                        ))
                                    },
                                    accent: .critic
                                )
                            }

                            // 5. Approved Critics' Choice: 3.5 – 3.7
                            if !feed.criticBigScreenList.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "Critics' Big Screen Picks (3.5 – 3.7)"
                                        : mode == .series
                                            ? "Critics' Binge-Worthy Series (3.5 – 3.7)"
                                            : "Critics' Big Screen & Big TV Picks (3.5 – 3.7)",
                                    subtitle: "Strong critical recommendations rated 3.5 – 3.7",
                                    titles: feed.criticBigScreenList,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .released,
                                            tier: .theater,
                                            source: .critics,
                                            sort: .critics
                                        ))
                                    },
                                    accent: .critic
                                )
                            }

                            // 6. Approved Critics' Choice: 3.0 – 3.3
                            if !feed.criticWeekendList.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "Critics' Theater or Couch Picks (3.0 – 3.3)"
                                        : mode == .series
                                            ? "Critics' Easy Weekend Watches (3.0 – 3.3)"
                                            : "Critics' Theater & Weekend Picks (3.0 – 3.3)",
                                    subtitle: "Solid theater & weekend watches rated 3.0 – 3.3 by Approved Critics",
                                    titles: feed.criticWeekendList,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .released,
                                            tier: .flex,
                                            source: .critics,
                                            sort: .critics
                                        ))
                                    },
                                    accent: .critic
                                )
                            }

                            // 7. theCineMontage Founder's Cut Tier 1: 4.0 – 5.0
                            PosterCarouselView(
                                heading: mode == .movies
                                    ? "IMAX, Dolby, 3D & 4DX Must-Watches (4.0 – 5.0)"
                                    : mode == .series
                                        ? "4K Big-TV Must-Binges (4.0 – 5.0)"
                                        : "IMAX, Dolby & 4K Must-Watches (4.0 – 5.0)",
                                subtitle: "Highest-scored releases across the catalog — ranked by stars",
                                titles: feed.topRatedTitles,
                                onSelect: { selectedTitle = $0 },
                                onSeeAll: {
                                    appState.openExplore(preset: ExploreFilterPreset(
                                        type: mode.mediaType,
                                        status: .released,
                                        tier: .premium,
                                        sort: .foundersCut
                                    ))
                                },
                                accent: .founder
                            )

                            // 8. theCineMontage Founder's Cut Tier 2: 3.5 – 3.7
                            PosterCarouselView(
                                heading: mode == .movies
                                    ? "Big Screen Recommended (3.5 – 3.7)"
                                    : mode == .series
                                        ? "Big-Screen Binge Worthy (3.5 – 3.7)"
                                        : "Big Screen & Big TV Picks (3.5 – 3.7)",
                                subtitle: "Ranked by Founder's Cut stars",
                                titles: feed.bigScreenPicks,
                                onSelect: { selectedTitle = $0 },
                                onSeeAll: {
                                    appState.openExplore(preset: ExploreFilterPreset(
                                        type: mode.mediaType,
                                        status: .released,
                                        tier: .theater,
                                        sort: .foundersCut
                                    ))
                                },
                                accent: .founder
                            )

                            // 9. theCineMontage Founder's Cut Tier 3: 3.0 – 3.3
                            PosterCarouselView(
                                heading: mode == .series
                                    ? "Easy Weekend Watches (3.0 – 3.3)"
                                    : mode == .movies
                                        ? "Theater or Couch Picks (3.0 – 3.3)"
                                        : "Theater or Couch Picks (3.0 – 3.3)",
                                subtitle: "Works great in theaters or on your couch — ranked by stars",
                                titles: feed.flexPicks,
                                onSelect: { selectedTitle = $0 },
                                onSeeAll: {
                                    appState.openExplore(preset: ExploreFilterPreset(
                                        type: mode.mediaType,
                                        status: .released,
                                        tier: .flex,
                                        sort: .foundersCut
                                    ))
                                },
                                accent: .founder
                            )

                            // 10. theCineMontage Founder's Cut Tier 4: 2.0 – 2.7
                            PosterCarouselView(
                                heading: mode == .series
                                    ? "Optional Watches (2.0 – 2.7)"
                                    : mode == .movies
                                        ? "Couch Night Watches (2.0 – 2.7)"
                                        : "Couch Night & Optional Watches (2.0 – 2.7)",
                                subtitle: "Save the ticket — stream at home — ranked by stars",
                                titles: feed.homeOnlyPicks,
                                onSelect: { selectedTitle = $0 },
                                onSeeAll: {
                                    appState.openExplore(preset: ExploreFilterPreset(
                                        type: mode.mediaType,
                                        status: .released,
                                        tier: .home,
                                        sort: .foundersCut
                                    ))
                                },
                                accent: .founder
                            )

                            // 11. theCineMontage Founder's Cut Tier 5: 0 – 1.7
                            if !feed.hardPassList.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .series
                                        ? "Leave It on the Shelf (0 – 1.7)"
                                        : "Hard Passes — Skip These (0 – 1.7)",
                                    subtitle: "Protect your hours — ranked by stars",
                                    titles: feed.hardPassList,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .released,
                                            tier: .skip,
                                            sort: .foundersCut
                                        ))
                                    },
                                    accent: .founder
                                )
                            }

                            // 12. Tonight's Pick — 10-Second Finder (Clean closer above Guide!)
                            TonightsPickView(defaultType: mode.mediaType) { picked in
                                selectedTitle = picked
                            }
                            .padding(.horizontal, sizeClass == .regular ? 28 : 16)

                            // Verdict Guide Card
                            verdictGuideSection
                                .padding(.horizontal, sizeClass == .regular ? 28 : 16)
                                .padding(.bottom, 28)
                        }
                        .padding(.top, 4)
                    }
                    .refreshable {
                        await loadFeed()
                        await appState.refreshUserLibrary()
                    }
                }
            }
            .spatialNavTitle(mode.navTitle)
            .navigationDestination(item: $selectedTitle) { title in
                TitleDetailView(initialTitle: title)
            }
            .navigationDestination(isPresented: $showWrapped) {
                WrappedView()
            }
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    ScreeningDimToggleButton(compact: true)
                    QuickActionsToolbarMenu(onOpenWrapped: { showWrapped = true })
                }
            }
        }
        .task {
            if feed == nil {
                await loadFeed()
            }
        }
        .onChange(of: appState.lastUpdatedTimestamp) { _, _ in
            if let updated = appState.lastUpdatedTitle, let currentFeed = feed {
                feed = currentFeed.replacing(updated)
            }
        }
    }

    private func loadFeed() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            self.feed = try await APIClient.shared.fetchFeed(type: mode.mediaType)
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }

    private var verdictGuideSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Label("THE CINEMONTAGE GUIDE", systemImage: "sparkles")
                        .font(.caption2.weight(.heavy))
                        .foregroundStyle(CinemaTheme.goldText)
                    Text("Three Perspectives. One Honest Scale.")
                        .font(.title3.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("Founder's Cut · Approved Critics · The Room")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(CinemaTheme.textSecondary)
                }
                Spacer()
            }

            if mode == .all || mode == .movies {
                verdictLadderCard(title: "Movie Watch Verdicts", icon: "film", type: .movie)
            }

            if mode == .all || mode == .series {
                verdictLadderCard(title: "TV Series Verdicts", icon: "tv", type: .tvSeries)
            }
        }
        .padding(18)
        .cinemaCard(cornerRadius: 22)
    }

    private func verdictLadderCard(title: String, icon: String, type: MediaType) -> some View {
        let rows: [(String, Double)] = [
            ("4 – 5", 4.5),
            ("3.5 – 3.7", 3.5),
            ("3 – 3.3", 3.0),
            ("2 – 2.7", 2.5),
            ("0 – 1.7", 1.0)
        ]

        return VStack(alignment: .leading, spacing: 8) {
            Label(title, systemImage: icon)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(CinemaTheme.textPrimary)
                .padding(.bottom, 2)

            ForEach(rows, id: \.0) { range, score in
                let v = CineScoring.verdict(for: score, type: type)
                HStack(alignment: .center, spacing: 10) {
                    Text(range)
                        .font(.caption2.weight(.black).monospacedDigit())
                        .foregroundStyle(v.tier.badgeForeground)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(v.tier.badgeBackground, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 6, style: .continuous)
                                .strokeBorder(v.tier.badgeBorder, lineWidth: 0.9)
                        )
                    Text(v.message)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(.vertical, 5)
            }
        }
        .padding(14)
        .background(CinemaTheme.elevated, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}
