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
        @Bindable var state = appState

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
                        LazyVStack(spacing: 28) {
                            // Full-bleed Hero Spotlight
                            HeroSpotlightView(titles: feed.heroTitles) { title in
                                selectedTitle = title
                            }

                            // Row 1: Real Latest (Last 30 Days & Current Year)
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

                            // Coming Soon Carousel — Tap Notify Me to get alerted when reviewed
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

                            // Tonight's Pick — 10-Second Platform + Cinema + Mood Finder
                            TonightsPickView(defaultType: mode.mediaType) { picked in
                                selectedTitle = picked
                            }
                            .padding(.horizontal, sizeClass == .regular ? 28 : 16)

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

                            // Row 2: IMAX, Dolby & 4K Must-Watches (Last 60 Days, Newest -> Oldest)
                            PosterCarouselView(
                                heading: mode == .movies
                                    ? "IMAX, Dolby, 3D & 4DX Must-Watches"
                                    : mode == .series
                                        ? "4K Big-TV Must-Binges"
                                        : "IMAX, Dolby & 4K Must-Watches",
                                subtitle: feed.premium60DayCount > 0
                                    ? "4.0 – 5.0 standouts from the last 60 days — newest to oldest"
                                    : "Newest 4.0 – 5.0 standouts — newest to oldest",
                                titles: feed.premiumRecentTitles,
                                onSelect: { selectedTitle = $0 },
                                onSeeAll: {
                                    appState.openExplore(preset: ExploreFilterPreset(
                                        type: mode.mediaType,
                                        status: .released,
                                        tier: .premium,
                                        windowDays: feed.premium60DayCount > 0 ? 60 : nil,
                                        sort: .newest
                                    ))
                                }
                            )

                            // Row 3: Top Rated by Stars (4.0 - 5.0)
                            PosterCarouselView(
                                heading: mode == .movies
                                    ? "Top Rated Movies by Stars (4.0 – 5.0)"
                                    : mode == .series
                                        ? "Top Rated TV Series by Stars (4.0 – 5.0)"
                                        : "Top Rated by Stars (4.0 – 5.0)",
                                subtitle: "Highest-scored releases across the catalog",
                                titles: feed.topRatedTitles,
                                onSelect: { selectedTitle = $0 },
                                onSeeAll: {
                                    appState.openExplore(preset: ExploreFilterPreset(
                                        type: mode.mediaType,
                                        status: .released,
                                        tier: .premium,
                                        sort: .foundersCut
                                    ))
                                }
                            )

                            // Row 4: Big Screen & Big TV Picks (3.5 - 3.7)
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
                                }
                            )

                            if mode == .all {
                                PosterCarouselView(
                                    heading: "Movies",
                                    subtitle: "Newest theatrical & streaming films",
                                    titles: feed.movies,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: .movie,
                                            status: .released,
                                            sort: .newest
                                        ))
                                    }
                                )

                                PosterCarouselView(
                                    heading: "TV Series",
                                    subtitle: "Newest series & binge verdicts",
                                    titles: feed.tvSeries,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: .tvSeries,
                                            status: .released,
                                            sort: .newest
                                        ))
                                    }
                                )

                                PosterCarouselView(
                                    heading: "Couch Night & Weekend Watches (2.0 – 3.3)",
                                    subtitle: "Easy home & weekend watches ranked by stars",
                                    titles: feed.couchAndWeekend,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: nil,
                                            status: .released,
                                            tier: .flex,
                                            sort: .foundersCut
                                        ))
                                    }
                                )
                            } else {
                                PosterCarouselView(
                                    heading: mode == .series
                                        ? "Easy Weekend Watches (3.0 – 3.3)"
                                        : "Theater or Couch Picks (3.0 – 3.3)",
                                    subtitle: "Ranked by stars",
                                    titles: feed.flexPicks,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .released,
                                            tier: .flex,
                                            sort: .foundersCut
                                        ))
                                    }
                                )

                                PosterCarouselView(
                                    heading: mode == .series
                                        ? "Optional Watches (2.0 – 2.7)"
                                        : "Couch Night Watches (2.0 – 2.7)",
                                    subtitle: "Ranked by stars",
                                    titles: feed.homeOnlyPicks,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .released,
                                            tier: .home,
                                            sort: .foundersCut
                                        ))
                                    }
                                )
                            }

                            // Verdict Guide Card
                            verdictGuideSection
                                .padding(.horizontal, sizeClass == .regular ? 28 : 16)
                                .padding(.bottom, 28)
                        }
                    }
                    .ignoresSafeArea(edges: .top)
                    .trackScrollForToolbarHiding($state.hideChromeOnScroll)
                    .refreshable {
                        await loadFeed()
                        await appState.refreshUserLibrary()
                    }
                }
            }
            .navigationDestination(item: $selectedTitle) { title in
                TitleDetailView(initialTitle: title)
            }
            .navigationDestination(isPresented: $showWrapped) {
                WrappedView()
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    QuickActionsToolbarMenu(onOpenWrapped: { showWrapped = true })
                }
            }
            .toolbarVisibility(appState.hideChromeOnScroll ? .hidden : .visible, for: .navigationBar, .tabBar)
            .toolbarBackground(.hidden, for: .navigationBar)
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
