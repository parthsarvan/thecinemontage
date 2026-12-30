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
                    ScrollView(.vertical, showsIndicators: true) {
                        VStack(spacing: 28) {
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

                            // Row 2: Coming Soon (Next 60 Days, up to 30 tiles)
                            if !feed.upcomingList.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "Coming Soon — Upcoming Movies"
                                        : mode == .series
                                            ? "Coming Soon — Upcoming TV Series"
                                            : "Coming Soon on theCineMontage",
                                    subtitle: feed.upcoming60Count > feed.upcomingList.count
                                        ? "Showing \(feed.upcomingList.count) of \(feed.upcoming60Count) releasing in the next 60 days · tap Notify Me"
                                        : "Releasing in the next 60 days — tap Notify Me to get alerted when The Founder's Cut drops",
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

                            // Member Watchlist (only shown if signed in with saved titles)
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

                            // Row 4: Critics' Choice Tier 1 — 4.0 to 5.0 (20 tiles, purple-badged)
                            if !feed.criticMustWatchList.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "Critics' Must-Watch Movies (4.0 – 5.0)"
                                        : mode == .series
                                            ? "Critics' Must-Binge TV Series (4.0 – 5.0)"
                                            : "Critics' Must-Watches (4.0 – 5.0)",
                                    subtitle: mode == .series
                                        ? "Top-rated TV series from our Approved Critics panel — ranked by critics' score"
                                        : mode == .movies
                                            ? "Top-rated movies from our Approved Critics panel — ranked by critics' score"
                                            : "Top-rated movies & TV series from our Approved Critics panel — ranked by critics' score",
                                    titles: feed.criticMustWatchList,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .released,
                                            source: .critics,
                                            tier: .premium,
                                            sort: .critics
                                        ))
                                    },
                                    accent: .critic
                                )
                            }

                            // Row 5: Critics' Choice Tier 2 — 3.5 to 3.7 (20 tiles, purple-badged)
                            if !feed.criticBigScreenList.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "Critics' Big Screen Picks (3.5 – 3.7)"
                                        : mode == .series
                                            ? "Critics' Big-Screen Binge Picks (3.5 – 3.7)"
                                            : "Critics' Big Screen & Big TV Picks (3.5 – 3.7)",
                                    subtitle: mode == .series
                                        ? "Critics' 3.5 – 3.7 big-TV binges ranked by Approved Critics score"
                                        : mode == .movies
                                            ? "Critics' 3.5 – 3.7 theater-worthy films ranked by Approved Critics score"
                                            : "Strong big-screen films & binges championed by Approved Critics",
                                    titles: feed.criticBigScreenList,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .released,
                                            source: .critics,
                                            tier: .theater,
                                            sort: .critics
                                        ))
                                    },
                                    accent: .critic
                                )
                            }

                            // Row 6: Critics' Choice Tier 3 — 3.0 to 3.3 (20 tiles, purple-badged)
                            if !feed.criticWeekendList.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .series
                                        ? "Critics' Easy Weekend Picks (3.0 – 3.3)"
                                        : mode == .movies
                                            ? "Critics' Theater or Couch Picks (3.0 – 3.3)"
                                            : "Critics' Theater & Weekend Picks (3.0 – 3.3)",
                                    subtitle: mode == .series
                                        ? "Critics' 3.0 – 3.3 easy weekend shows ranked by Approved Critics score"
                                        : mode == .movies
                                            ? "Critics' 3.0 – 3.3 solid theater or couch watches ranked by Approved Critics score"
                                            : "Solid theater & weekend watches rated 3.0 – 3.3 by Approved Critics",
                                    titles: feed.criticWeekendList,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .released,
                                            source: .critics,
                                            tier: .flex,
                                            sort: .critics
                                        ))
                                    },
                                    accent: .critic
                                )
                            }

                            // Row 7: Founder's Cut Tier 1 — 4.0 to 5.0 (All-Time, 20 tiles)
                            PosterCarouselView(
                                heading: mode == .movies
                                    ? "IMAX & Dolby Must-Watches (4.0 – 5.0)"
                                    : mode == .series
                                        ? "4K Big-TV Must-Binges (4.0 – 5.0)"
                                        : "IMAX, Dolby & 4K Must-Watches (4.0 – 5.0)",
                                subtitle: mode == .series
                                    ? "Highest-scored TV series across the catalog — ranked by theCineMontage (Founder's Cut)"
                                    : mode == .movies
                                        ? "Highest-scored movies across the catalog — ranked by theCineMontage (Founder's Cut)"
                                        : "Highest-scored movies & TV series across the catalog — ranked by theCineMontage (Founder's Cut)",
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

                            // Row 8: Tier 2 — 3.5 to 3.7 (All-Time, 20 tiles)
                            PosterCarouselView(
                                heading: mode == .movies
                                    ? "Big Screen Picks (3.5 – 3.7)"
                                    : mode == .series
                                        ? "Big-Screen Binge Worthy (3.5 – 3.7)"
                                        : "Big Screen & Big TV Picks (3.5 – 3.7)",
                                subtitle: mode == .series
                                    ? "Clear your schedule — 3.5 – 3.7 big-TV binges ranked by theCineMontage (Founder's Cut)"
                                    : mode == .movies
                                        ? "Grab your popcorn — 3.5 – 3.7 theater films ranked by theCineMontage (Founder's Cut)"
                                        : "Strong theater-worthy films & big-screen binges ranked by theCineMontage (Founder's Cut)",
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

                            // Row 9: Tier 3 — 3.0 to 3.3 (All-Time, 20 tiles)
                            PosterCarouselView(
                                heading: mode == .series
                                    ? "Easy Weekend Watches (3.0 – 3.3)"
                                    : "Theater or Couch Picks (3.0 – 3.3)",
                                subtitle: mode == .series
                                    ? "TV or tablet ready — ranked by theCineMontage (Founder's Cut)"
                                    : mode == .movies
                                        ? "Works great in theater or at home — ranked by theCineMontage (Founder's Cut)"
                                        : "Works great in theater, TV, or couch — ranked by theCineMontage (Founder's Cut)",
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

                            // Row 10: Tier 4 — 2.0 to 2.7 (All-Time, 20 tiles)
                            PosterCarouselView(
                                heading: mode == .movies
                                    ? "Couch Night Watches (2.0 – 2.7)"
                                    : mode == .series
                                        ? "Optional Watches (2.0 – 2.7)"
                                        : "Couch Night & Optional Watches (2.0 – 2.7)",
                                subtitle: mode == .series
                                    ? "Watch only if you're out of shows — ranked by theCineMontage (Founder's Cut)"
                                    : mode == .movies
                                        ? "Skip the ticket and save it for couch night — ranked by theCineMontage (Founder's Cut)"
                                        : "Skip the ticket — save these for a casual couch night",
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

                            // Row 11: Tier 5 — 0 to 1.7 Hard Passes / Leave It on the Shelf (All-Time, 20 tiles)
                            if !feed.skipList.isEmpty {
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "Hard Passes (0 – 1.7)"
                                        : mode == .series
                                            ? "Leave It on the Shelf (0 – 1.7)"
                                            : "Hard Passes — Skip These (0 – 1.7)",
                                    subtitle: mode == .series
                                        ? "Leave it on the shelf — newest total skips to avoid"
                                        : mode == .movies
                                            ? "Protect your two hours — newest hard passes to avoid"
                                            : "Protect your time — newest hard passes & total skips to avoid",
                                    titles: feed.skipList,
                                    onSelect: { selectedTitle = $0 },
                                    onSeeAll: {
                                        appState.openExplore(preset: ExploreFilterPreset(
                                            type: mode.mediaType,
                                            status: .released,
                                            tier: .skip,
                                            sort: .newest
                                        ))
                                    },
                                    accent: .founder
                                )
                            }

                            // Row 8 (Home Only): Tonight's Pick — 10-Second Finder
                            if mode == .all {
                                TonightsPickView(defaultType: nil) { picked in
                                    selectedTitle = picked
                                }
                                .padding(.horizontal, sizeClass == .regular ? 28 : 16)
                            }

                            // Verdict Guide Card
                            verdictGuideSection
                                .padding(.horizontal, sizeClass == .regular ? 28 : 16)
                                .padding(.bottom, 28)
                        }
                    }
                    .ignoresSafeArea(edges: .top)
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
                    Text("Discrete 21-step scale (0, 0.3, 0.5, 0.7, 1.0 … 5.0) — every valid score maps cleanly into one band below.")
                        .font(.caption2)
                        .foregroundStyle(CinemaTheme.textMuted)
                        .lineSpacing(2)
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
