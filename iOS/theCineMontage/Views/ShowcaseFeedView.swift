import SwiftUI

enum ShowcaseMode: String, CaseIterable, Hashable, Identifiable {
    case all
    case movies
    case series

    var id: String { rawValue }

    var mediaType: MediaType? {
        switch self {
        case .all: return nil
        case .movies: return .movie
        case .series: return .tvSeries
        }
    }

    var pillLabel: String {
        switch self {
        case .all: return "All"
        case .movies: return "Movies"
        case .series: return "TV Series"
        }
    }

    var pillIcon: String {
        switch self {
        case .all: return "sparkles"
        case .movies: return "film.fill"
        case .series: return "tv.fill"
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
    @Environment(AppState.self) private var appState
    @Environment(\.horizontalSizeClass) private var sizeClass

    private enum TheaterSortMode: String, CaseIterable, Identifiable {
        case latest = "Latest"
        case topRated = "Top Rated"
        var id: String { rawValue }
    }

    private enum MovieGuideContext: String, CaseIterable, Identifiable {
        case theaters = "In Theaters"
        case streaming = "Streaming & Home"
        var id: String { rawValue }
    }

    @State private var feedsByMode: [ShowcaseMode: HomeFeedDTO] = [:]
    @State private var loadingMode: ShowcaseMode? = nil
    @State private var errorMessage: String?
    @State private var movieGuideContext: MovieGuideContext = .theaters
    @State private var selectedTitle: PublicTitleDTO?
    @State private var showWrapped = false
    @State private var theaterSortMode: TheaterSortMode = .latest

    private func activeTheatersMovies(from feed: HomeFeedDTO) -> (movies: [PublicTitleDTO], usingFallbackAll: Bool) {
        let all = feed.inTheatersList
        guard !all.isEmpty else { return ([], false) }
        let region = appState.selectedTicketRegion
        let base: [PublicTitleDTO]
        let fallback: Bool
        if region == .global {
            base = all
            fallback = false
        } else {
            let filtered = all.filter { $0.isInTheaters(for: region) }
            if !filtered.isEmpty {
                base = filtered
                fallback = false
            } else {
                base = all
                fallback = true
            }
        }
        let sorted = base.sorted { a, b in
            switch theaterSortMode {
            case .latest:
                if abs(a.releaseTimestamp - b.releaseTimestamp) > 1e-3 {
                    return a.releaseTimestamp > b.releaseTimestamp
                }
                if abs(a.foundersCutScore - b.foundersCutScore) > 1e-6 {
                    return a.foundersCutScore > b.foundersCutScore
                }
                return a.title < b.title
            case .topRated:
                if abs(a.foundersCutScore - b.foundersCutScore) > 1e-6 {
                    return a.foundersCutScore > b.foundersCutScore
                }
                if abs(a.releaseTimestamp - b.releaseTimestamp) > 1e-3 {
                    return a.releaseTimestamp > b.releaseTimestamp
                }
                return a.title < b.title
            }
        }
        return (sorted, fallback)
    }

    private var mode: ShowcaseMode {
        appState.selectedHomeMode
    }

    private var currentFeed: HomeFeedDTO? {
        feedsByMode[mode]
    }

    private var isLoading: Bool {
        loadingMode == mode && currentFeed == nil
    }

    var body: some View {
        NavigationStack {
            ZStack {
                CinemaTheme.background.ignoresSafeArea()

                VStack(spacing: 0) {
                    // Top All · Movies · TV Series Pill Switcher
                    modeSwitcherBar

                    if isLoading {
                        Spacer()
                        VStack(spacing: 14) {
                            ProgressView()
                                .controlSize(.large)
                                .tint(CinemaTheme.gold)
                            Text("Loading \(mode.navTitle)…")
                                .font(.subheadline.weight(.medium))
                                .foregroundStyle(CinemaTheme.textMuted)
                        }
                        Spacer()
                    } else if let errorMessage, currentFeed == nil {
                        Spacer()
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
                                Task { await loadFeed(for: mode, force: true) }
                            }
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(.black)
                            .padding(.horizontal, 22)
                            .padding(.vertical, 10)
                            .background(CinemaTheme.gold, in: Capsule())
                        }
                        Spacer()
                    } else if let feed = currentFeed {
                        ScrollView(.vertical, showsIndicators: true) {
                            let theaterResult = mode != .series
                                ? activeTheatersMovies(from: feed)
                                : (movies: [PublicTitleDTO](), usingFallbackAll: false)
                            let activeTheaterIDs = Set(theaterResult.movies.map(\.id))
                            let dedupedLatestTitles = mode != .series && !activeTheaterIDs.isEmpty
                                ? Array(feed.latestTitles.filter { !activeTheaterIDs.contains($0.id) }.prefix(30))
                                : feed.latestTitles

                            VStack(spacing: 28) {
                                // Compact Value-Prop Strip + Movies in Theaters 1-Row Carousel (Home & Movies)
                                if mode != .series && !feed.inTheatersList.isEmpty {
                                    inTheatersSpotlightSection(
                                        allMovies: feed.inTheatersList,
                                        sortedMovies: theaterResult.movies,
                                        usingFallbackAll: theaterResult.usingFallbackAll
                                    )
                                } else {
                                    compactValuePropStrip
                                }

                                // Row 1: Real Latest (Zero overlap with active Movies in Theaters for selected region)
                                let latestSubtitle: String = {
                                    if feed.latest30DayCount > dedupedLatestTitles.count {
                                        return "Showing \(dedupedLatestTitles.count) of \(feed.latest30DayCount) from the last 30 days · See All →"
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
                                    titles: dedupedLatestTitles,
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

                                // Critics' Choice Tier 1 — 4.0+
                                if !feed.criticMustWatchList.isEmpty {
                                    PosterCarouselView(
                                        heading: mode == .movies
                                            ? "Critics' Must-Watch Movies (4.0+)"
                                            : mode == .series
                                                ? "Critics' Must-Binge TV Series (4.0+)"
                                                : "Critics' Must-Watches (4.0+)",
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

                                // Critics' Choice Tier 2 — 3.5+
                                if !feed.criticBigScreenList.isEmpty {
                                    PosterCarouselView(
                                        heading: mode == .movies
                                            ? "Critics' Big Screen Picks (3.5+)"
                                            : mode == .series
                                                ? "Critics' Big-Screen Binge Picks (3.5+)"
                                                : "Critics' Big Screen & Big TV Picks (3.5+)",
                                        subtitle: mode == .series
                                            ? "Critics' 3.5+ big-TV binges ranked by Approved Critics score"
                                            : mode == .movies
                                                ? "Critics' 3.5+ theater-worthy films ranked by Approved Critics score"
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

                                // Critics' Choice Tier 3 — 3.0+
                                if !feed.criticWeekendList.isEmpty {
                                    PosterCarouselView(
                                        heading: mode == .series
                                            ? "Critics' Easy Weekend Picks (3.0+)"
                                            : mode == .movies
                                                ? "Critics' Theater or Couch Picks (3.0+)"
                                                : "Critics' Theater & Weekend Picks (3.0+)",
                                        subtitle: mode == .series
                                            ? "Critics' 3.0+ easy weekend shows ranked by Approved Critics score"
                                            : mode == .movies
                                                ? "Critics' 3.0+ solid theater or couch watches ranked by Approved Critics score"
                                                : "Solid theater & weekend watches rated 3.0+ by Approved Critics",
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

                                // Founder's Cut Tier 1 — 4.0+
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "IMAX & Must-Watch Movies (4.0+)"
                                        : mode == .series
                                            ? "4K Big-TV Must-Binges (4.0+)"
                                            : "IMAX, 4K & Must-Watches (4.0+)",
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

                                // Founder's Cut Tier 2 — 3.5+
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "Big Screen Picks (3.5+)"
                                        : mode == .series
                                            ? "Big-Screen Binge Worthy (3.5+)"
                                            : "Big Screen & Big TV Picks (3.5+)",
                                    subtitle: mode == .series
                                        ? "Clear your schedule — 3.5+ big-TV binges ranked by theCineMontage (Founder's Cut)"
                                        : mode == .movies
                                            ? "Grab your popcorn — 3.5+ theater films ranked by theCineMontage (Founder's Cut)"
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

                                // Founder's Cut Tier 3 — 3.0+
                                PosterCarouselView(
                                    heading: mode == .series
                                        ? "Easy Weekend Watches (3.0+)"
                                        : "Theater or Couch Picks (3.0+)",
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

                                // Founder's Cut Tier 4 — 2.0+
                                PosterCarouselView(
                                    heading: mode == .movies
                                        ? "Couch Night Watches (2.0+)"
                                        : mode == .series
                                            ? "Optional Watches (2.0+)"
                                            : "Couch Night & Optional Watches (2.0+)",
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

                                // Founder's Cut Tier 5 — Below 2.0
                                if !feed.skipList.isEmpty {
                                    PosterCarouselView(
                                        heading: mode == .movies
                                            ? "Hard Passes (Below 2.0)"
                                            : mode == .series
                                                ? "Leave It on the Shelf (Below 2.0)"
                                                : "Hard Passes — Skip These (Below 2.0)",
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

                                // Tonight's Pick — 10-Second Finder (All view)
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
                            .padding(.top, 12)
                        }
                        .refreshable {
                            await loadFeed(for: mode, force: true)
                            await appState.refreshUserLibrary()
                        }
                    }
                }
            }
            .navigationTitle("theCineMontage")
            .navigationBarTitleDisplayMode(.inline)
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
        }
        .task(id: mode) {
            await loadFeed(for: mode, force: false)
        }
        .onChange(of: appState.lastUpdatedTimestamp) { _, _ in
            if let updated = appState.lastUpdatedTitle {
                for key in feedsByMode.keys {
                    if let existing = feedsByMode[key] {
                        feedsByMode[key] = existing.replacing(updated)
                    }
                }
            }
        }
    }

    // MARK: - Top All · Movies · TV Series Switcher
    private var modeSwitcherBar: some View {
        HStack(spacing: 8) {
            ForEach(ShowcaseMode.allCases) { item in
                let active = mode == item
                Button {
                    Haptics.light()
                    appState.selectedHomeMode = item
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: item.pillIcon)
                            .font(.system(size: 11, weight: .bold))
                        Text(item.pillLabel)
                            .font(.caption.weight(.heavy))
                    }
                    .foregroundStyle(active ? .black : CinemaTheme.textSecondary)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .background(
                        active ? CinemaTheme.gold : CinemaTheme.surface,
                        in: Capsule()
                    )
                    .overlay(
                        Capsule().strokeBorder(
                            active ? CinemaTheme.gold : CinemaTheme.subtleBorder,
                            lineWidth: 0.9
                        )
                    )
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, sizeClass == .regular ? 28 : 16)
        .padding(.vertical, 10)
        .background(CinemaTheme.background)
        .overlay(alignment: .bottom) {
            Divider().opacity(0.2)
        }
    }

    // MARK: - Compact Value-Prop Strip
    private var compactValuePropStrip: some View {
        HStack(spacing: 8) {
            Image(systemName: "sparkles")
                .font(.caption.weight(.bold))
                .foregroundStyle(CinemaTheme.goldText)
            Text(
                mode == .series
                    ? "100% Ad-Free TV Series Verdicts — 4K Must-Binges, Weekend Watches & Per-Season Scores."
                    : mode == .movies
                        ? "100% Ad-Free Movie Verdicts — Know if it's IMAX, Big Screen, Couch Night, or Hard Pass."
                        : "100% Ad-Free Movie & TV Verdicts in 10 Seconds — Three Perspectives, One Honest 0–5 Scale."
            )
            .font(.caption2.weight(.bold))
            .foregroundStyle(CinemaTheme.textSecondary)
            .lineLimit(2)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
        )
        .padding(.horizontal, sizeClass == .regular ? 28 : 16)
    }

    // MARK: - Movies in Theaters 1-Row Horizontal Carousel (Exact Web Parity)
    private func inTheatersSpotlightSection(
        allMovies: [PublicTitleDTO],
        sortedMovies: [PublicTitleDTO],
        usingFallbackAll: Bool
    ) -> some View {
        let region = appState.selectedTicketRegion
        let hPad: CGFloat = sizeClass == .regular ? 28 : 16
        let cardWidth: CGFloat = sizeClass == .regular ? 186 : 158
        let scrollKey = "\(region.rawValue)-\(theaterSortMode.rawValue)"

        return VStack(alignment: .leading, spacing: 12) {
            compactValuePropStrip

            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack(spacing: 6) {
                            HStack(spacing: 4) {
                                Image(systemName: "ticket.fill")
                                    .font(.system(size: 9, weight: .bold))
                                Text("IN CINEMAS NOW")
                                    .font(.system(size: 9, weight: .black))
                            }
                            .foregroundStyle(CinemaTheme.emeraldText)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3)
                            .background(CinemaTheme.emeraldText.opacity(0.14), in: Capsule())
                            .overlay(Capsule().strokeBorder(CinemaTheme.emeraldText.opacity(0.35), lineWidth: 0.7))

                            // Sort Toggle: Latest (default) | Top Rated
                            HStack(spacing: 2) {
                                ForEach(TheaterSortMode.allCases) { opt in
                                    let active = theaterSortMode == opt
                                    Button {
                                        Haptics.light()
                                        theaterSortMode = opt
                                    } label: {
                                        Text(opt.rawValue)
                                            .font(.system(size: 10, weight: .heavy))
                                            .foregroundStyle(
                                                active
                                                    ? (opt == .latest ? CinemaTheme.emeraldText : CinemaTheme.goldText)
                                                    : CinemaTheme.textMuted
                                            )
                                            .padding(.horizontal, 8)
                                            .padding(.vertical, 3.5)
                                            .background(
                                                active
                                                    ? (opt == .latest ? CinemaTheme.emeraldText.opacity(0.16) : CinemaTheme.gold.opacity(0.16))
                                                    : Color.clear,
                                                in: Capsule()
                                            )
                                            .overlay(
                                                Capsule().strokeBorder(
                                                    active
                                                        ? (opt == .latest ? CinemaTheme.emeraldText.opacity(0.4) : CinemaTheme.goldText.opacity(0.4))
                                                        : Color.clear,
                                                    lineWidth: 0.7
                                                )
                                            )
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                            .padding(2)
                            .background(CinemaTheme.surface, in: Capsule())
                            .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.7))
                        }

                        Text(
                            region != .global && !usingFallbackAll
                                ? "Movies in Theaters (\(region.shortLabel))"
                                : "Movies in Theaters"
                        )
                        .font(.title3.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)

                        Text(
                            theaterSortMode == .latest
                                ? "Newest theatrical releases first · \(sortedMovies.count) playing now"
                                : "Ranked highest to lowest by Founder's Cut · \(sortedMovies.count) playing now"
                        )
                        .font(.caption2)
                        .foregroundStyle(CinemaTheme.textMuted)
                    }

                    Spacer()

                    Button {
                        Haptics.light()
                        appState.openTheaters()
                    } label: {
                        HStack(spacing: 4) {
                            Text("See All")
                            Image(systemName: "arrow.right")
                                .font(.system(size: 10, weight: .bold))
                        }
                        .font(.caption.weight(.heavy))
                        .foregroundStyle(CinemaTheme.goldText)
                        .padding(.horizontal, 11)
                        .padding(.vertical, 6)
                        .background(CinemaTheme.gold.opacity(0.12), in: Capsule())
                        .overlay(Capsule().strokeBorder(CinemaTheme.goldText.opacity(0.35), lineWidth: 0.8))
                    }
                    .buttonStyle(.plain)
                }

                // Flag + Country Dropdown Picker (20 Global Markets + Search)
                let regionCounts: [TicketRegionCode: Int] = Dictionary(
                    uniqueKeysWithValues: TicketRegionCode.allCases.map { opt in
                        let c = opt == .global
                            ? allMovies.count
                            : allMovies.filter { $0.isInTheaters(for: opt) }.count
                        return (opt, c)
                    }
                )
                HStack {
                    CountryRegionPickerButton(
                        selectedRegion: region,
                        counts: regionCounts
                    ) { next in
                        appState.selectedTicketRegion = next
                    }
                    Spacer(minLength: 0)
                }
            }
            .padding(.horizontal, hPad)

            // Crisp 1-Row Horizontal Carousel (matches PosterCarouselView & Website)
            ScrollViewReader { scrollProxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(alignment: .top, spacing: 14) {
                        ForEach(sortedMovies) { movie in
                            PosterCardView(title: movie, fixedWidth: cardWidth) {
                                selectedTitle = movie
                            }
                            .id(movie.id)
                        }
                    }
                    .padding(.horizontal, hPad)
                    .padding(.vertical, 2)
                }
                .onChange(of: scrollKey) { _, _ in
                    if let firstId = sortedMovies.first?.id {
                        scrollProxy.scrollTo(firstId, anchor: .leading)
                    }
                }
            }
        }
    }

    private func loadFeed(for targetMode: ShowcaseMode, force: Bool) async {
        if !force && feedsByMode[targetMode] != nil { return }
        loadingMode = targetMode
        errorMessage = nil
        defer {
            if loadingMode == targetMode {
                loadingMode = nil
            }
        }

        do {
            let fetched = try await APIClient.shared.fetchFeed(type: targetMode.mediaType)
            feedsByMode[targetMode] = fetched
        } catch {
            errorMessage = error.localizedDescription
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
                    Text("Discrete 21-step scale (0, 0.3, 0.5, 0.7, 1.0 … 5.0) — every valid score maps cleanly into one threshold band below.")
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
            ("4.0+", 4.5),
            ("3.5+", 3.5),
            ("3.0+", 3.0),
            ("2.0+", 2.5),
            ("Below 2.0", 1.0)
        ]

        let isStreamingMovie = (type == .movie && movieGuideContext == .streaming)

        return VStack(alignment: .leading, spacing: 8) {
            if type == .movie {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(alignment: .center, spacing: 8) {
                        Label(title, systemImage: icon)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        Spacer(minLength: 4)
                        HStack(spacing: 2) {
                            ForEach(MovieGuideContext.allCases) { ctx in
                                let active = movieGuideContext == ctx
                                Button {
                                    Haptics.light()
                                    movieGuideContext = ctx
                                } label: {
                                    Text(ctx.rawValue)
                                        .font(.system(size: 10, weight: .heavy))
                                        .foregroundStyle(
                                            active
                                                ? (ctx == .theaters ? CinemaTheme.emeraldText : CinemaTheme.goldText)
                                                : CinemaTheme.textSecondary
                                        )
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 4)
                                        .background(
                                            active
                                                ? (ctx == .theaters ? CinemaTheme.emeraldText.opacity(0.16) : CinemaTheme.gold.opacity(0.16))
                                                : Color.clear,
                                            in: Capsule()
                                        )
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(2)
                        .background(CinemaTheme.surface, in: Capsule())
                        .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.7))
                    }
                    Text("Automatically switches to Streaming & Home tags once a movie leaves cinemas.")
                        .font(.caption2)
                        .foregroundStyle(CinemaTheme.textMuted)
                }
                .padding(.bottom, 2)
            } else {
                Label(title, systemImage: icon)
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .padding(.bottom, 2)
            }

            ForEach(rows, id: \.0) { range, score in
                let v = CineScoring.verdict(for: score, type: type, isClassic: isStreamingMovie)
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
                    VStack(alignment: .leading, spacing: 1) {
                        if type == .movie {
                            Text(v.shortTag)
                                .font(.caption2.weight(.heavy))
                                .foregroundStyle(CinemaTheme.textSecondary)
                        }
                        Text(v.message)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(.vertical, 5)
            }
        }
        .padding(14)
        .background(CinemaTheme.elevated, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}
