import SwiftUI

struct TitleDetailView: View {
    let initialTitle: PublicTitleDTO

    @Environment(AppState.self) private var appState
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.openURL) private var openURL

    @State private var title: PublicTitleDTO
    @State private var reviews: [RoomReviewDTO] = []
    @State private var similarTitles: [PublicTitleDTO] = []
    @State private var myReview: RoomReviewDTO?
    @State private var isLoadingDetails = true

    // Composer & Sheets
    @State private var draftScore: Double = 3.5
    @State private var draftComment = ""
    @State private var draftExternalReviewUrl = ""
    @State private var selectedReviewSeason: Int = 0
    @State private var activeSeasonFilter: Int? = nil
    @State private var isSavingReview = false
    @State private var reviewMessage: String?
    @State private var reviewError: String?
    @State private var showConfirmReviewAlert = false
    @State private var showRateSheet = false
    @State private var showAllReviewsSheet = false
    @State private var showFoundersReaderSheet = false
    @State private var expandedRoomReview: RoomReviewDTO?
    @State private var shareCardPayload: ShareCardSheetState?
    @State private var selectedCastActor: CastDetailDTO?
    @State private var selectedSeasonSheet: SeasonSheetState?
    @State private var showWhyScaleSheet = false
    @State private var showCodeOfConductSheet = false

    // Moderation & Navigation
    @State private var reportedReviewIDs: Set<String> = []
    @State private var showReportConfirmation = false
    @State private var nextSelectedTitle: PublicTitleDTO?
    @State private var selectedMemberId: String?
    @State private var liveNotifyCount: Int

    struct ShareCardSheetState: Identifiable {
        let id = UUID()
        let primary: VerdictCardPayload
        let alternate: VerdictCardPayload?
    }

    struct SeasonSheetState: Identifiable {
        let id = UUID()
        let index: Int
    }

    init(initialTitle: PublicTitleDTO) {
        self.initialTitle = initialTitle
        self._title = State(initialValue: initialTitle)
        self._liveNotifyCount = State(initialValue: initialTitle.waitingCount)
    }

    private var inWatchlist: Bool {
        appState.watchlistIDs.contains(title.id)
    }

    private var isNotifying: Bool {
        appState.notifyingIDs.contains(title.id)
    }

    private var diaryEntry: DiaryEntrySummaryDTO? {
        appState.diaryByTitleID[title.id]
    }

    /// Filter blocked users & bubble followed reviewers to the front
    private var visibleReviews: [RoomReviewDTO] {
        let filtered = reviews.filter { !appState.blockedIDs.contains($0.userId) }
        return filtered.sorted { a, b in
            let aOwn = a.userId == appState.user?.userId
            let bOwn = b.userId == appState.user?.userId
            if aOwn != bOwn { return aOwn }
            let aFollow = appState.followingIDs.contains(a.userId)
            let bFollow = appState.followingIDs.contains(b.userId)
            if aFollow != bFollow { return aFollow }
            return a.updatedAt > b.updatedAt
        }
    }

    private var criticReviews: [RoomReviewDTO] {
        visibleReviews.filter { $0.isApprovedCritic }
    }

    private var audienceReviews: [RoomReviewDTO] {
        visibleReviews.filter { !$0.isApprovedCritic }
    }

    private var isMultiSeasonTV: Bool {
        title.isMultiSeasonSeries
    }

    private var defaultReviewSeasonNumber: Int {
        guard isMultiSeasonTV else { return 0 }
        let aired = title.seasonsList.filter { !$0.isUpcomingSeason }
        if let latest = aired.max(by: { $0.seasonNumber < $1.seasonNumber }) {
            return latest.seasonNumber
        }
        if appState.user?.isApprovedCritic == true,
           let first = title.seasonsList.min(by: { $0.seasonNumber < $1.seasonNumber }) {
            return first.seasonNumber
        }
        return 0
    }

    private var myReviewsList: [RoomReviewDTO] {
        guard let uid = appState.user?.userId else { return [] }
        return reviews.filter { $0.userId == uid }
    }

    private func myReview(forSeason seasonNum: Int) -> RoomReviewDTO? {
        myReviewsList.first { $0.seasonNum == seasonNum }
    }

    private var activeDraftReview: RoomReviewDTO? {
        myReview(forSeason: isMultiSeasonTV ? selectedReviewSeason : 0)
    }

    private var displayedCriticReviews: [RoomReviewDTO] {
        guard isMultiSeasonTV, let filter = activeSeasonFilter else { return criticReviews }
        return criticReviews.filter { $0.seasonNum == filter }
    }

    private var displayedAudienceReviews: [RoomReviewDTO] {
        guard isMultiSeasonTV, let filter = activeSeasonFilter else { return audienceReviews }
        return audienceReviews.filter { $0.seasonNum == filter }
    }

    private func seasonBadgeLabel(_ seasonNum: Int) -> String {
        seasonNum > 0 ? "Season \(seasonNum)" : "Overall Series"
    }

    private func openRateSheet(forSeason requestedSeason: Int? = nil) {
        if appState.user == nil {
            appState.presentAuth(.register)
            return
        }
        let target: Int
        if let requestedSeason, isMultiSeasonTV {
            target = requestedSeason
        } else if isMultiSeasonTV {
            target = defaultReviewSeasonNumber
        } else {
            target = 0
        }
        selectedReviewSeason = target
        if let existing = myReview(forSeason: target) {
            draftScore = existing.score
            draftComment = existing.comment ?? ""
            draftExternalReviewUrl = existing.externalReviewUrl ?? ""
        } else {
            draftScore = 3.5
            draftComment = ""
            draftExternalReviewUrl = ""
        }
        reviewError = nil
        reviewMessage = nil
        showRateSheet = true
    }

    var body: some View {
        ScrollViewReader { scrollProxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 26) {
                    // 1. Hero + Quick Actions + Compact 1-line Score Strip + Where to Watch
                    heroHeaderSection(scrollProxy: scrollProxy)

                    if title.isUpcomingRelease {
                        upcomingCountdownSection
                            .padding(.horizontal, horizontalPadding)
                    }

                    // 2. Official Trailer (Above Top Billed Cast — Option A Flow)
                    if let trailerKey = title.cleanTrailerKey {
                        TrailerPlayerView(
                            trailerKey: trailerKey,
                            title: title.title,
                            backdropUrl: title.backdropUrl
                        )
                        .padding(.horizontal, horizontalPadding)
                    }

                    // 3. Top Billed Cast + Facts
                    if sizeClass == .regular {
                        HStack(alignment: .top, spacing: 22) {
                            topBilledCastSection
                                .frame(maxWidth: .infinity)
                            factsSidebarSection
                                .frame(width: 280)
                        }
                        .padding(.horizontal, horizontalPadding)
                    } else {
                        VStack(alignment: .leading, spacing: 22) {
                            topBilledCastSection
                            factsSidebarSection
                                .padding(.horizontal, horizontalPadding)
                        }
                    }

                    // 3B. TV Series Seasons & Episode Guide Strip (with per-season scores & reviews)
                    if title.type == .tvSeries && !title.seasonsList.isEmpty {
                        seasonsGuideSection
                    }

                    // 4. Unified Reviews Hub (Scores live in Hero Scoreboard above)
                    VStack(alignment: .leading, spacing: 22) {
                        Rectangle()
                            .fill(CinemaTheme.subtleBorder)
                            .frame(height: 1)
                            .padding(.horizontal, horizontalPadding)

                        if !title.isUpcomingRelease && title.hasFoundersCutScore {
                            // Row 1: Founder's Cut Editorial Card -> Reader Sheet
                            if let note = title.foundersCutReview?.trimmingCharacters(in: .whitespacesAndNewlines),
                               !note.isEmpty {
                                VStack(alignment: .leading, spacing: 10) {
                                    VStack(alignment: .leading, spacing: 5) {
                                        HStack(spacing: 8) {
                                            Capsule()
                                                .fill(CinemaTheme.gold)
                                                .frame(width: 4, height: 20)
                                            Text("The Founder's Cut Review")
                                                .font(.title3.weight(.black))
                                                .foregroundStyle(CinemaTheme.textPrimary)
                                        }
                                        if title.isMultiSeasonSeries {
                                            Text("OVERALL SERIES VERDICT")
                                                .font(.system(size: 10, weight: .black))
                                                .tracking(0.8)
                                                .foregroundStyle(CinemaTheme.goldText)
                                                .padding(.horizontal, 9)
                                                .padding(.vertical, 3.5)
                                                .background(CinemaTheme.gold.opacity(0.14), in: Capsule())
                                                .overlay(
                                                    Capsule().stroke(CinemaTheme.gold.opacity(0.35), lineWidth: 1)
                                                )
                                                .padding(.leading, 12)
                                        }
                                    }

                                    FoundersCutPreviewCard(
                                        title: title,
                                        reviewText: note,
                                        onReadFull: { showFoundersReaderSheet = true }
                                    )
                                }
                                .padding(.horizontal, horizontalPadding)
                            }
                        }

                        // Compact Editorial & Scoring Methodology Note
                        scoringMethodologyCard
                            .padding(.horizontal, horizontalPadding)

                        // Season Filter Bar for Multi-Season TV Series
                        if isMultiSeasonTV && (!criticReviews.isEmpty || !audienceReviews.isEmpty) {
                            seasonReviewsFilterBar
                        }

                        // Row 2A: Approved Critics Section (ALWAYS visible — unlocked early for press screenings!)
                        approvedCriticsSection

                        // Row 2B: The Room Audience Horizontal Carousel
                        theRoomSection
                    }
                    .id("verdicts-hub")

                    // 5. More Like This
                    if !similarTitles.isEmpty {
                        PosterCarouselView(
                            heading: "More Like This",
                            subtitle: title.genres.isEmpty
                                ? "Similar picks on theCineMontage"
                                : "Similar \(title.type.pluralName.lowercased()) in \(title.genres.prefix(3).joined(separator: ", "))",
                            titles: similarTitles,
                            onSelect: { nextSelectedTitle = $0 }
                        )
                    }
                }
                .padding(.bottom, 42)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .ignoresSafeArea(edges: .top)
        }
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    ShareLink(
                        item: title.webShareURL,
                        subject: Text("\(title.title) — theCineMontage"),
                        message: Text(title.noSpoilerShareMessage)
                    ) {
                        Label(
                            title.isUpcomingRelease ? "Share Upcoming Link" : "Share Review Link",
                            systemImage: "link"
                        )
                    }

                    if !title.isUpcomingRelease {
                        Button {
                            Haptics.light()
                            openHeroShareCard()
                        } label: {
                            Label("Share HD Verdict Card", systemImage: "photo.on.rectangle.angled")
                        }
                    }
                } label: {
                    Image(systemName: "square.and.arrow.up")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
                .accessibilityLabel("Share")
            }
        }
        .navigationDestination(item: $nextSelectedTitle) { next in
            TitleDetailView(initialTitle: next)
        }
        .navigationDestination(item: $selectedMemberId) { memberId in
            MemberProfileView(memberId: memberId)
        }
        // Isolated sheet layers so SwiftUI never drops a modal presentation
        .sheet(isPresented: $showFoundersReaderSheet) {
            if let note = title.foundersCutReview {
                FoundersCutReaderSheet(
                    title: title,
                    reviewText: note,
                    onShareCard: { openHeroShareCard() }
                )
            }
        }
        .background {
            Color.clear.sheet(item: $shareCardPayload) { state in
                ShareVerdictCardSheet(
                    primary: state.primary,
                    alternate: state.alternate
                )
            }
        }
        .background {
            Color.clear.sheet(isPresented: $showRateSheet) {
                rateInTheRoomSheet
            }
        }
        .background {
            Color.clear.sheet(isPresented: $showAllReviewsSheet) {
                allRoomReviewsSheet
            }
        }
        .background {
            Color.clear.sheet(item: $expandedRoomReview) { rev in
                roomReviewReaderSheet(rev)
            }
        }
        .background {
            Color.clear.sheet(item: $selectedCastActor) { actor in
                CastActorProfileSheet(
                    actor: actor,
                    titleName: title.title,
                    titleSlug: title.slug,
                    releaseDate: title.releaseDate,
                    releaseYear: title.releaseYear,
                    onSelectTitle: { nextSelectedTitle = $0 }
                )
            }
        }
        .background {
            Color.clear.sheet(item: $selectedSeasonSheet) { sheet in
                SeasonReviewReaderSheet(
                    seriesTitle: title.title,
                    seriesPosterUrl: title.posterUrl,
                    seasons: title.seasonsList,
                    activeIndex: sheet.index,
                    onRateSeason: { seasonNum in
                        openRateSheet(forSeason: seasonNum)
                    }
                )
            }
        }
        .background {
            Color.clear.sheet(isPresented: $showWhyScaleSheet) {
                NavigationStack {
                    WhyCineMontageView()
                        .toolbar {
                            ToolbarItem(placement: .topBarTrailing) {
                                Button("Done") { showWhyScaleSheet = false }
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                            }
                        }
                }
                .preferredColorScheme(appState.theme.colorScheme)
            }
        }
        .background {
            Color.clear.sheet(isPresented: $showCodeOfConductSheet) {
                CriticsCodeOfConductSheet()
            }
        }
        .alert("Review Reported", isPresented: $showReportConfirmation) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Thanks for keeping The Room respectful. Our moderation team has been notified and will review this post.")
        }
        .task(id: initialTitle.slug) {
            await loadFullDetails()
        }
        .onChange(of: appState.user?.userId) { _, _ in
            Task { await loadFullDetails() }
        }
        .onChange(of: selectedMemberId) { _, newVal in
            if newVal != nil {
                showAllReviewsSheet = false
            }
        }
    }

    private var horizontalPadding: CGFloat {
        sizeClass == .regular ? 28 : 16
    }

    // MARK: - Hero Header
    private func heroHeaderSection(scrollProxy: ScrollViewProxy) -> some View {
        let isWide = sizeClass == .regular

        return VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .bottom, spacing: 16) {
                CachedAsyncImage(urlString: title.posterUrl) {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .fill(CinemaTheme.elevated)
                }
                .frame(width: isWide ? 148 : 112, height: isWide ? 222 : 168)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(Color.white.opacity(0.18), lineWidth: 1)
                )
                .shadow(color: .black.opacity(0.65), radius: 14, y: 8)

                VStack(alignment: .leading, spacing: 8) {
                    VStack(alignment: .leading, spacing: 5) {
                        HStack(spacing: 6) {
                            Text(title.type.displayName.uppercased())
                                .font(.system(size: 10, weight: .black))
                                .foregroundStyle(CinemaTheme.gold)
                                .lineLimit(1)
                                .fixedSize(horizontal: true, vertical: false)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
                                .overlay(Capsule().strokeBorder(CinemaTheme.gold.opacity(0.35), lineWidth: 0.8))

                            if let cert = title.certification, !cert.isEmpty {
                                Text(cert)
                                    .font(.system(size: 10, weight: .black))
                                    .foregroundStyle(.white)
                                    .lineLimit(1)
                                    .fixedSize(horizontal: true, vertical: false)
                                    .padding(.horizontal, 7)
                                    .padding(.vertical, 3.5)
                                    .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 6, style: .continuous)
                                            .strokeBorder(Color.white.opacity(0.28), lineWidth: 0.9)
                                    )
                            }
                        }

                        HStack(spacing: 5) {
                            Text(title.formattedReleaseBadge)
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.white.opacity(0.84))
                                .lineLimit(1)

                            if let runtime = title.runtime {
                                Text("• \(runtime)")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(.white.opacity(0.76))
                                    .lineLimit(1)
                            }
                        }
                    }

                    Text(title.title)
                        .font(isWide ? .largeTitle.weight(.black) : .title2.weight(.black))
                        .foregroundStyle(.white)
                        .fixedSize(horizontal: false, vertical: true)

                    if let tagline = title.tagline, !tagline.isEmpty {
                        Text("“\(tagline)”")
                            .font(.caption.italic().weight(.medium))
                            .foregroundStyle(Color(red: 0.99, green: 0.94, blue: 0.54).opacity(0.88))
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    if let dir = title.directorOrCreator, !dir.isEmpty {
                        HStack(spacing: 5) {
                            Image(systemName: "film.stack")
                                .font(.caption2)
                                .foregroundStyle(CinemaTheme.gold)
                            Text(title.type == .tvSeries ? "Created by" : "Directed by")
                                .font(.caption2.weight(.medium))
                                .foregroundStyle(.white.opacity(0.65))
                            Text(dir)
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(.white)
                                .lineLimit(1)
                        }
                    }

                    if !title.genres.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 6) {
                                ForEach(title.genres, id: \.self) { genre in
                                    Text(genre)
                                        .font(.caption2.weight(.semibold))
                                        .foregroundStyle(.white.opacity(0.88))
                                        .padding(.horizontal, 9)
                                        .padding(.vertical, 4)
                                        .background(Color.white.opacity(0.1), in: Capsule())
                                        .overlay(Capsule().strokeBorder(Color.white.opacity(0.15), lineWidth: 0.8))
                                }
                            }
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }

            // 2. Intro / Synopsis (exact same order as Website)
            Text(title.intro)
                .font(.subheadline)
                .foregroundStyle(.white.opacity(0.86))
                .lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)

            // 3. Quick Actions: Notify Me / Watchlist / Log Watched Venue (Share Link & HD Verdict Card live in top-right Share menu)
            ScrollView(.horizontal, showsIndicators: false) {
                LiquidGlassGroup(spacing: 10) {
                    HStack(spacing: 10) {
                        if title.isUpcomingRelease {
                            Button {
                                Haptics.light()
                                Task {
                                    if let res = await appState.toggleNotify(for: title) {
                                        liveNotifyCount = res.notifyCount
                                    }
                                }
                            } label: {
                                if isNotifying {
                                    HStack(spacing: 6) {
                                        Image(systemName: "bell.badge.fill")
                                        Text("Notification Set ✓")
                                            .font(.subheadline.weight(.bold))
                                    }
                                    .foregroundStyle(.black)
                                    .padding(.horizontal, 16)
                                    .padding(.vertical, 10)
                                    .background(CinemaTheme.gold, in: Capsule())
                                } else {
                                    HStack(spacing: 6) {
                                        Image(systemName: "bell.fill")
                                            .foregroundStyle(CinemaTheme.gold)
                                        Text("Notify Me When Reviewed")
                                            .font(.subheadline.weight(.bold))
                                            .foregroundStyle(.white)
                                    }
                                    .padding(.horizontal, 16)
                                    .padding(.vertical, 10)
                                    .liquidGlassPill(borderTint: CinemaTheme.gold, interactive: true)
                                }
                            }
                            .buttonStyle(.plain)
                        }

                        Button {
                            Haptics.light()
                            Task { _ = await appState.toggleWatchlist(for: title) }
                        } label: {
                            if inWatchlist {
                                HStack(spacing: 6) {
                                    Image(systemName: "heart.fill")
                                        .foregroundStyle(Color.red)
                                    Text("In Watchlist")
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(.white)
                                }
                                .padding(.horizontal, 15)
                                .padding(.vertical, 10)
                                .background(Color.red.opacity(0.18), in: Capsule())
                                .overlay(Capsule().strokeBorder(Color.red.opacity(0.55), lineWidth: 1))
                            } else {
                                HStack(spacing: 6) {
                                    Image(systemName: "heart")
                                        .foregroundStyle(Color.red.opacity(0.85))
                                    Text("Add to Watchlist")
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(.white)
                                }
                                .padding(.horizontal, 15)
                                .padding(.vertical, 10)
                                .liquidGlassPill(borderTint: Color.red.opacity(0.45), interactive: true)
                            }
                        }
                        .buttonStyle(.plain)

                        // Watch Diary Venue Picker (IMAX / Theater / Couch)
                        if !title.isUpcomingRelease {
                            Menu {
                                ForEach(WatchVenue.allCases) { venue in
                                    Button {
                                        Haptics.success()
                                        Task { _ = await appState.logDiary(titleId: title.id, venue: venue) }
                                    } label: {
                                        Label(
                                            diaryEntry?.venue == venue ? "\(venue.label) ✓" : venue.label,
                                            systemImage: venue.sfSymbol
                                        )
                                    }
                                }
                                if diaryEntry != nil {
                                    Divider()
                                    Button("Remove from Diary", role: .destructive) {
                                        Haptics.light()
                                        Task { await appState.removeDiary(titleId: title.id) }
                                    }
                                }
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: diaryEntry?.venue.sfSymbol ?? "eye.fill")
                                        .foregroundStyle(diaryEntry != nil ? Color.green : CinemaTheme.indigo)
                                    Text(diaryEntry.map { "Watched (\($0.venue.shortLabel))" } ?? "Log Watched")
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(.white)
                                }
                                .padding(.horizontal, 15)
                                .padding(.vertical, 10)
                                .background(
                                    diaryEntry != nil ? Color.green.opacity(0.16) : Color.clear,
                                    in: Capsule()
                                )
                                .liquidGlassPill(
                                    borderTint: diaryEntry != nil ? Color.green.opacity(0.6) : CinemaTheme.indigo.opacity(0.5),
                                    interactive: true
                                )
                            }
                        }
                    }
                }
            }

            // 4. Where to Watch (Platform-Only — Clean Pills + Find Theater Showtimes)
            let shownProviders = title.displayWatchProviders
            if !shownProviders.isEmpty || title.isInTheatersNow {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Label(
                            title.isUpcomingRelease ? "RELEASING ON" : "WHERE TO WATCH",
                            systemImage: "tv.fill"
                        )
                        .font(.system(size: 10, weight: .heavy))
                        .foregroundStyle(.white.opacity(0.75))
                        Spacer()
                        Text("Data via TMDB / JustWatch")
                            .font(.system(size: 9.5, weight: .medium))
                            .foregroundStyle(.white.opacity(0.4))
                    }

                    if !shownProviders.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(shownProviders) { provider in
                                HStack(spacing: 6) {
                                    if provider.isTheater {
                                        Image(systemName: "ticket.fill")
                                            .font(.caption.weight(.bold))
                                            .foregroundStyle(CinemaTheme.gold)
                                    } else if let logo = provider.logoUrl {
                                        CachedAsyncImage(urlString: logo, contentMode: .fit, maxPixelSize: 64) {
                                            RoundedRectangle(cornerRadius: 5).fill(CinemaTheme.elevated)
                                        }
                                        .frame(width: 20, height: 20)
                                        .clipShape(RoundedRectangle(cornerRadius: 5, style: .continuous))
                                    } else {
                                        Image(systemName: "tv")
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(.white.opacity(0.7))
                                    }

                                    Text(provider.name)
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(provider.isTheater ? Color(red: 0.99, green: 0.88, blue: 0.45) : .white)

                                    if provider.isRent {
                                        Text("Rent/Buy")
                                            .font(.system(size: 9.5, weight: .semibold))
                                            .foregroundStyle(.white.opacity(0.5))
                                    }
                                }
                                .padding(.horizontal, 11)
                                .padding(.vertical, 7)
                                .background(
                                    provider.isTheater
                                        ? CinemaTheme.gold.opacity(0.14)
                                        : CinemaTheme.heroSurface.opacity(0.95),
                                    in: RoundedRectangle(cornerRadius: 11, style: .continuous)
                                )
                                .overlay(
                                    RoundedRectangle(cornerRadius: 11, style: .continuous)
                                        .strokeBorder(
                                            provider.isTheater
                                                ? CinemaTheme.gold.opacity(0.42)
                                                : Color.white.opacity(0.14),
                                            lineWidth: 0.9
                                        )
                                )
                            }
                        }
                    }
                    }

                    if title.isInTheatersNow {
                        let ticketLinks = CineTheaterLinks.buildLinks(
                            title: title.title,
                            region: appState.selectedTicketRegion
                        )
                        if let primary = ticketLinks.first {
                            VStack(alignment: .leading, spacing: 7) {
                                HStack(spacing: 8) {
                                    Button {
                                        Haptics.light()
                                        openURL(primary.url)
                                    } label: {
                                        HStack(spacing: 5) {
                                            Image(systemName: "ticket.fill")
                                                .font(.system(size: 10.5, weight: .bold))
                                            Text(primary.label)
                                                .font(.caption.weight(.black))
                                            Image(systemName: "arrow.up.right")
                                                .font(.system(size: 9.5, weight: .bold))
                                        }
                                        .foregroundStyle(.black)
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 7)
                                        .background(CinemaTheme.gold, in: Capsule())
                                    }
                                    .buttonStyle(.plain)

                                    Spacer(minLength: 4)

                                    Button {
                                        Haptics.light()
                                        appState.openTheaters()
                                    } label: {
                                        Text("All Theaters →")
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(Color(red: 0.43, green: 0.91, blue: 0.72))
                                    }
                                    .buttonStyle(.plain)
                                }

                                let directChains = Array(ticketLinks.dropFirst())
                                if !directChains.isEmpty {
                                    ScrollView(.horizontal, showsIndicators: false) {
                                        HStack(spacing: 6) {
                                            Text("Book directly:")
                                                .font(.caption2.weight(.semibold))
                                                .foregroundStyle(.white.opacity(0.6))
                                            ForEach(directChains) { partner in
                                                Button {
                                                    Haptics.light()
                                                    openURL(partner.url)
                                                } label: {
                                                    HStack(spacing: 3) {
                                                        Text(partner.shortLabel)
                                                        Image(systemName: "arrow.up.right")
                                                            .font(.system(size: 8.5, weight: .bold))
                                                            .opacity(0.75)
                                                    }
                                                    .font(.caption2.weight(.bold))
                                                    .foregroundStyle(.white.opacity(0.9))
                                                    .padding(.horizontal, 9)
                                                    .padding(.vertical, 4.5)
                                                    .background(Color.white.opacity(0.08), in: Capsule())
                                                    .overlay(Capsule().strokeBorder(Color.white.opacity(0.18), lineWidth: 0.8))
                                                }
                                                .buttonStyle(.plain)
                                            }
                                        }
                                    }
                                }
                            }
                            .padding(.top, 4)
                        }
                    }

                    if let digitalDate = title.formattedDigitalReleaseDate {
                        HStack(spacing: 6) {
                            Image(systemName: "sparkles.tv")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(Color(red: 0.49, green: 0.83, blue: 0.99))
                            Text("Digital / OTT: \(digitalDate)")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(Color(red: 0.73, green: 0.90, blue: 0.99))
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(Color.cyan.opacity(0.12), in: Capsule())
                        .overlay(Capsule().strokeBorder(Color.cyan.opacity(0.32), lineWidth: 0.8))
                    }
                }
                .padding(12)
                .background(Color.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .strokeBorder(Color.white.opacity(0.1), lineWidth: 0.8)
                )
            }

            // 5. Flagship Hero Dual-Score Scoreboard (Exact Website Option A Match!)
            if !title.isUpcomingRelease {
                let hasWrittenReview = !(title.foundersCutReview?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true)
                let scoreGridLayout = sizeClass == .regular
                    ? AnyLayout(HStackLayout(alignment: .top, spacing: 0))
                    : AnyLayout(VStackLayout(alignment: .leading, spacing: 0))

                Button {
                    Haptics.light()
                    withAnimation(.easeInOut(duration: 0.35)) {
                        scrollProxy.scrollTo("verdicts-hub", anchor: .top)
                    }
                } label: {
                    VStack(spacing: 0) {
                        scoreGridLayout {
                            // Panel 1: The Founder's Cut (shows honest "Not Yet Scored" on Critics-Only titles)
                            VStack(alignment: .leading, spacing: 11) {
                                HStack(spacing: 12) {
                                    HStack(alignment: .firstTextBaseline, spacing: 1.5) {
                                        Text(title.hasFoundersCutScore ? CineScoring.format(title.foundersCutScore) : "—")
                                            .font(.title3.weight(.black).monospacedDigit())
                                        if title.hasFoundersCutScore {
                                            Text("/5")
                                                .font(.caption2.weight(.bold))
                                                .opacity(0.75)
                                        }
                                    }
                                    .foregroundStyle(
                                        title.hasFoundersCutScore
                                            ? title.foundersCutVerdict.tier.scoreBadgeText
                                            : .white.opacity(0.7)
                                    )
                                    .frame(minWidth: 64, minHeight: 46)
                                    .padding(.horizontal, 10)
                                    .background(
                                        title.hasFoundersCutScore
                                            ? title.foundersCutVerdict.tier.scoreBadgeFill
                                            : Color.white.opacity(0.08),
                                        in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    )

                                    VStack(alignment: .leading, spacing: 2) {
                                        Label(
                                            title.isMultiSeasonSeries ? "FOUNDER'S CUT · OVERALL" : "THE FOUNDER'S CUT",
                                            systemImage: "rosette"
                                        )
                                            .font(.system(size: 10.5, weight: .black))
                                            .foregroundStyle(CinemaTheme.gold)
                                            .lineLimit(1)
                                        Text(title.hasFoundersCutScore ? title.foundersCutVerdict.shortTag : "Not Yet Scored")
                                            .font(.subheadline.weight(.heavy))
                                            .foregroundStyle(
                                                title.hasFoundersCutScore
                                                    ? title.foundersCutVerdict.tier.heroBadgeForeground
                                                    : .white.opacity(0.75)
                                            )
                                            .lineLimit(1)
                                    }
                                    Spacer(minLength: 0)
                                }

                                GeometryReader { geo in
                                    ZStack(alignment: .leading) {
                                        Capsule().fill(Color.white.opacity(0.1))
                                        if title.hasFoundersCutScore {
                                            Capsule()
                                                .fill(title.foundersCutVerdict.tier.barFill)
                                                .frame(width: geo.size.width * CGFloat(title.foundersCutScore / 5.0))
                                        }
                                    }
                                }
                                .frame(height: 6)

                                Text(
                                    title.hasFoundersCutScore
                                        ? title.foundersCutVerdict.message
                                        : "Independent or festival release — Approved Critics & The Room verdicts stand on their own"
                                )
                                    .font(.caption.weight(title.hasFoundersCutScore ? .bold : .semibold))
                                    .foregroundStyle(
                                        title.hasFoundersCutScore
                                            ? title.foundersCutVerdict.tier.heroBadgeForeground
                                            : Color.white.opacity(0.65)
                                    )
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(.horizontal, 11)
                                    .padding(.vertical, 8)
                                    .background(
                                        title.hasFoundersCutScore
                                            ? title.foundersCutVerdict.tier.heroBadgeBackground
                                            : Color.white.opacity(0.06),
                                        in: RoundedRectangle(cornerRadius: 11, style: .continuous)
                                    )
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 11, style: .continuous)
                                            .strokeBorder(
                                                title.hasFoundersCutScore
                                                    ? title.foundersCutVerdict.tier.badgeBorder
                                                    : Color.white.opacity(0.1),
                                                lineWidth: 0.9
                                            )
                                    )
                            }
                            .padding(14)
                            .frame(maxWidth: .infinity, alignment: .leading)

                            if sizeClass == .regular {
                                Rectangle()
                                    .fill(Color.white.opacity(0.1))
                                    .frame(width: 1)
                            } else {
                                Rectangle()
                                    .fill(Color.white.opacity(0.1))
                                    .frame(height: 1)
                            }

                            // Panel 2: Approved Critics
                            let criticPurple = Color(red: 0.753, green: 0.518, blue: 0.988)
                            VStack(alignment: .leading, spacing: 11) {
                                HStack(spacing: 12) {
                                    HStack(alignment: .firstTextBaseline, spacing: 1.5) {
                                        Text(title.criticScore.map(CineScoring.format) ?? "—")
                                            .font(.title3.weight(.black).monospacedDigit())
                                        if title.criticScore != nil {
                                            Text("/5")
                                                .font(.caption2.weight(.bold))
                                                .opacity(0.75)
                                        }
                                    }
                                    .foregroundStyle(title.criticVerdict?.tier.scoreBadgeText ?? criticPurple)
                                    .frame(minWidth: 64, minHeight: 46)
                                    .padding(.horizontal, 10)
                                    .background(
                                        title.criticVerdict?.tier.scoreBadgeFill ?? criticPurple.opacity(0.14),
                                        in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    )

                                    VStack(alignment: .leading, spacing: 2) {
                                        Label("CRITICS", systemImage: "star.fill")
                                            .font(.system(size: 10.5, weight: .black))
                                            .foregroundStyle(criticPurple)
                                        Text(
                                            title.criticCount > 0
                                                ? "\(title.criticCount) \(title.criticCount == 1 ? "review" : "reviews")"
                                                : "No critic reviews"
                                        )
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(.white.opacity(0.88))
                                        .lineLimit(1)
                                    }
                                    Spacer(minLength: 0)
                                }

                                GeometryReader { geo in
                                    ZStack(alignment: .leading) {
                                        Capsule().fill(Color.white.opacity(0.1))
                                        if let cScore = title.criticScore, let cv = title.criticVerdict {
                                            Capsule()
                                                .fill(cv.tier.barFill)
                                                .frame(width: geo.size.width * CGFloat(cScore / 5.0))
                                        }
                                    }
                                }
                                .frame(height: 6)

                                let cTier = title.criticVerdict?.tier
                                Text(title.criticVerdict?.message ?? "Approved critics only — apply in Account Settings")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(cTier?.heroBadgeForeground ?? Color.white.opacity(0.68))
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(.horizontal, 11)
                                    .padding(.vertical, 8)
                                    .background(
                                        cTier?.heroBadgeBackground ?? criticPurple.opacity(0.12),
                                        in: RoundedRectangle(cornerRadius: 11, style: .continuous)
                                    )
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 11, style: .continuous)
                                            .strokeBorder(cTier?.badgeBorder ?? criticPurple.opacity(0.28), lineWidth: 0.9)
                                    )
                            }
                            .padding(14)
                            .frame(maxWidth: .infinity, alignment: .leading)

                            if sizeClass == .regular {
                                Rectangle()
                                    .fill(Color.white.opacity(0.1))
                                    .frame(width: 1)
                            } else {
                                Rectangle()
                                    .fill(Color.white.opacity(0.1))
                                    .frame(height: 1)
                            }

                            // Panel 3: The Room (Audience)
                            VStack(alignment: .leading, spacing: 11) {
                                HStack(spacing: 12) {
                                    HStack(alignment: .firstTextBaseline, spacing: 1.5) {
                                        Text(title.roomScore.map(CineScoring.format) ?? "—")
                                            .font(.title3.weight(.black).monospacedDigit())
                                        if title.roomScore != nil {
                                            Text("/5")
                                                .font(.caption2.weight(.bold))
                                                .opacity(0.75)
                                        }
                                    }
                                    .foregroundStyle(title.roomVerdict?.tier.scoreBadgeText ?? .white.opacity(0.7))
                                    .frame(minWidth: 64, minHeight: 46)
                                    .padding(.horizontal, 10)
                                    .background(
                                        title.roomVerdict?.tier.scoreBadgeFill ?? Color.white.opacity(0.08),
                                        in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    )

                                    VStack(alignment: .leading, spacing: 2) {
                                        Label("THE ROOM", systemImage: "person.2.fill")
                                            .font(.system(size: 10.5, weight: .black))
                                            .foregroundStyle(Color(red: 0.65, green: 0.71, blue: 0.99))
                                        Text(
                                            title.roomReviewCount > 0
                                                ? "\(title.roomReviewCount) \(title.roomReviewCount == 1 ? "review" : "reviews")"
                                                : "No reviews yet"
                                        )
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(.white.opacity(0.88))
                                        .lineLimit(1)
                                    }
                                    Spacer(minLength: 0)
                                }

                                GeometryReader { geo in
                                    ZStack(alignment: .leading) {
                                        Capsule().fill(Color.white.opacity(0.1))
                                        if let room = title.roomScore, let v = title.roomVerdict {
                                            Capsule()
                                                .fill(v.tier.barFill)
                                                .frame(width: geo.size.width * CGFloat(room / 5.0))
                                        }
                                    }
                                }
                                .frame(height: 6)

                                let roomTier = title.roomVerdict?.tier
                                Text(title.roomVerdict?.message ?? "No audience ratings yet — be the first in The Room")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(roomTier?.heroBadgeForeground ?? Color.white.opacity(0.62))
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(.horizontal, 11)
                                    .padding(.vertical, 8)
                                    .background(
                                        roomTier?.heroBadgeBackground ?? Color.white.opacity(0.06),
                                        in: RoundedRectangle(cornerRadius: 11, style: .continuous)
                                    )
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 11, style: .continuous)
                                            .strokeBorder(roomTier?.badgeBorder ?? Color.white.opacity(0.1), lineWidth: 0.9)
                                    )
                            }
                            .padding(14)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }

                        // Action Footer Bar
                        HStack(spacing: 8) {
                            Text("Three perspectives · Founder's Cut, Critics & Room")
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(.white.opacity(0.55))
                                .lineLimit(1)
                            Spacer(minLength: 4)
                            HStack(spacing: 4) {
                                Text(hasWrittenReview ? "Read Reviews" : "Jump to Reviews")
                                    .font(.caption.weight(.heavy))
                                Image(systemName: "arrow.down")
                                    .font(.caption2.weight(.black))
                            }
                            .foregroundStyle(CinemaTheme.gold)
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(Color.white.opacity(0.035))
                        .overlay(alignment: .top) {
                            Rectangle()
                                .fill(Color.white.opacity(0.1))
                                .frame(height: 1)
                        }
                    }
                    .background(CinemaTheme.heroSurface.opacity(0.95), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 18, style: .continuous)
                            .strokeBorder(Color.white.opacity(0.16), lineWidth: 1)
                    )
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .shadow(color: .black.opacity(0.45), radius: 14, y: 6)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, horizontalPadding)
        .padding(.top, 104)
        .padding(.bottom, 18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            Color.clear
                .overlay {
                    CachedAsyncImage(
                        urlString: title.backdropUrl ?? title.posterUrl,
                        maxPixelSize: 1280
                    ) {
                        Rectangle().fill(CinemaTheme.heroSurface)
                    }
                    .scaledToFill()
                }
                .clipped()
                .overlay {
                    LinearGradient(
                        colors: [
                            CinemaTheme.heroBackground.opacity(0.45),
                            CinemaTheme.heroBackground.opacity(0.82),
                            CinemaTheme.heroBackground
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                }
        }
        .clipped()
        .environment(\.colorScheme, .dark)
    }

    // MARK: - Coming Soon Countdown Card
    private var upcomingCountdownSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label("COMING SOON — VERDICT PENDING", systemImage: "calendar.badge.clock")
                    .font(.caption2.weight(.heavy))
                    .foregroundStyle(CinemaTheme.goldText)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.goldText.opacity(0.35), lineWidth: 0.8))

                Spacer()

                Text(
                    liveNotifyCount > 0
                        ? "\(liveNotifyCount) \(liveNotifyCount == 1 ? "member" : "members") waiting"
                        : "Be first to get alerted"
                )
                .font(.caption2.weight(.semibold))
                .foregroundStyle(CinemaTheme.textMuted)
            }

            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(title.formattedFullReleaseDate)
                    .font(.title2.weight(.black))
                    .foregroundStyle(CinemaTheme.textPrimary)

                Text(title.countdownBadge)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(CinemaTheme.goldText)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 4)
                    .background(CinemaTheme.gold.opacity(0.16), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .strokeBorder(CinemaTheme.goldText.opacity(0.35), lineWidth: 0.8)
                    )
            }

            Text("Tap Notify Me When Reviewed above and we'll send you an instant push alert the moment The Founder's Cut verdict drops — zero spoilers, zero ads.")
                .font(.caption)
                .foregroundStyle(CinemaTheme.textSecondary)
                .lineSpacing(3)

            if let earlyScore = title.criticScore, let earlyVerdict = title.criticVerdict, title.criticCount > 0 {
                HStack(spacing: 12) {
                    Text(CineScoring.format(earlyScore))
                        .font(.headline.weight(.black).monospacedDigit())
                        .foregroundStyle(earlyVerdict.tier.scoreBadgeText)
                        .frame(width: 44, height: 40)
                        .background(earlyVerdict.tier.scoreBadgeFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 5) {
                            Image(systemName: "star.fill")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(CinemaTheme.purpleAccent)
                            Text("EARLY APPROVED CRITICS (\(title.criticCount))")
                                .font(.system(size: 10, weight: .black))
                                .foregroundStyle(CinemaTheme.purpleAccent)
                        }
                        Text(earlyVerdict.message)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .lineLimit(2)
                    }
                    Spacer(minLength: 0)
                }
                .padding(12)
                .background(CinemaTheme.purpleAccent.opacity(0.12), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(CinemaTheme.purpleAccent.opacity(0.35), lineWidth: 0.9)
                )
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cinemaCard(cornerRadius: 20, accentBorder: CinemaTheme.goldText.opacity(0.4))
    }

    // MARK: - Interactive Top Billed Cast (Tap for Age, Bio & Filmography)
    private var topBilledCastSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Top Billed Cast")
                        .font(.title3.weight(.heavy))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("Tap any actor for age, bio & CineMontage titles")
                        .font(.caption2)
                        .foregroundStyle(CinemaTheme.textMuted)
                }
                Spacer()
                if !title.castDetails.isEmpty {
                    Text("\(title.castDetails.count) cast")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textMuted)
                }
            }
            .padding(.horizontal, sizeClass == .regular ? 0 : horizontalPadding)

            if title.castDetails.isEmpty {
                Text("No cast listed.")
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textMuted)
                    .padding(.horizontal, sizeClass == .regular ? 0 : horizontalPadding)
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 12) {
                        ForEach(title.castDetails) { actor in
                            Button {
                                Haptics.light()
                                selectedCastActor = actor
                            } label: {
                                VStack(alignment: .leading, spacing: 0) {
                                    CachedAsyncImage(urlString: actor.profileUrl) {
                                        ZStack {
                                            CinemaTheme.elevated
                                            Text(actor.initials)
                                                .font(.title3.weight(.black))
                                                .foregroundStyle(CinemaTheme.textMuted)
                                        }
                                    }
                                    .frame(width: 122, height: 158)
                                    .clipped()

                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(actor.name)
                                            .font(.caption.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                            .lineLimit(2)
                                        if let char = actor.character, !char.isEmpty {
                                            Text(char)
                                                .font(.caption2)
                                                .foregroundStyle(CinemaTheme.textMuted)
                                                .lineLimit(2)
                                        }
                                    }
                                    .padding(9)
                                    .frame(width: 122, height: 64, alignment: .topLeading)
                                }
                                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                                )
                                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, sizeClass == .regular ? 0 : horizontalPadding)
                }
            }
        }
    }

    // MARK: - TV Series Seasons & Episode Guide (Per-Season Scores & Reviews)
    private var seasonsGuideSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 8) {
                    Capsule()
                        .fill(CinemaTheme.gold)
                        .frame(width: 4, height: 20)
                    Label("Seasons & Episode Guide", systemImage: "square.stack.3d.up.fill")
                        .font(.title3.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("\(title.seasonsList.count)")
                        .font(.caption.weight(.bold).monospacedDigit())
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(CinemaTheme.subtleFill, in: Capsule())
                    Spacer()
                }
                if title.seasonsList.count > 1 {
                    Text("Season-by-season scores & reviews")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(CinemaTheme.textMuted)
                        .padding(.leading, 12)
                }
            }
            .padding(.horizontal, horizontalPadding)

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 12) {
                    ForEach(Array(title.seasonsList.enumerated()), id: \.element.id) { idx, season in
                        let upcoming = season.isUpcomingSeason
                        let score = season.calibratedScore
                        let verdict = score.map { CineScoring.verdict(for: $0, type: .tvSeries) }

                        Button {
                            Haptics.light()
                            selectedSeasonSheet = SeasonSheetState(index: idx)
                        } label: {
                            VStack(alignment: .leading, spacing: 0) {
                                ZStack(alignment: .topTrailing) {
                                    CachedAsyncImage(urlString: season.posterUrl ?? title.posterUrl) {
                                        ZStack {
                                            CinemaTheme.elevated
                                            Image(systemName: "tv")
                                                .foregroundStyle(CinemaTheme.textMuted)
                                        }
                                    }
                                    .frame(width: 146, height: 218)
                                    .clipped()

                                    if upcoming {
                                        Text("Coming Soon")
                                            .font(.system(size: 9.5, weight: .heavy))
                                            .foregroundStyle(CinemaTheme.gold)
                                            .padding(.horizontal, 7)
                                            .padding(.vertical, 3.5)
                                            .background(Color.black.opacity(0.82), in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                                            .padding(8)
                                    } else if season.isBrandNewSeason && score == nil {
                                        Text("New")
                                            .font(.system(size: 9.5, weight: .heavy))
                                            .foregroundStyle(CinemaTheme.gold)
                                            .padding(.horizontal, 7)
                                            .padding(.vertical, 3.5)
                                            .background(Color.black.opacity(0.82), in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                                            .padding(8)
                                    }
                                }

                                VStack(alignment: .leading, spacing: 6) {
                                    Text(season.name)
                                        .font(.caption.weight(.heavy))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                        .lineLimit(1)

                                    HStack(spacing: 4) {
                                        if let eps = season.episodeCount {
                                            Text("\(eps) \(eps == 1 ? "ep" : "eps")")
                                                .font(.system(size: 10.5, weight: .bold))
                                                .foregroundStyle(CinemaTheme.goldText)
                                        }
                                        if let my = season.formattedMonthYear {
                                            Text(season.episodeCount != nil ? "• \(my)" : my)
                                                .font(.system(size: 10.5))
                                                .foregroundStyle(CinemaTheme.textMuted)
                                                .lineLimit(1)
                                        }
                                    }

                                    // 3-Score Per-Season Mini Strip: Founder | ★ Critics | 👥 Room
                                    if !upcoming || season.calibratedCriticScore != nil {
                                        HStack(spacing: 3.5) {
                                            HStack(spacing: 2) {
                                                Image(systemName: "rosette")
                                                    .font(.system(size: 8.5, weight: .bold))
                                                Text(score.map(CineScoring.format) ?? "—")
                                                    .font(.system(size: 10, weight: .black).monospacedDigit())
                                            }
                                            .foregroundStyle(verdict?.tier.scoreBadgeText ?? CinemaTheme.textMuted)
                                            .frame(maxWidth: .infinity)
                                            .padding(.vertical, 3)
                                            .background(
                                                verdict?.tier.scoreBadgeFill ?? CinemaTheme.subtleFill,
                                                in: RoundedRectangle(cornerRadius: 5, style: .continuous)
                                            )

                                            let cs = season.calibratedCriticScore
                                            HStack(spacing: 2) {
                                                Image(systemName: "star.fill")
                                                    .font(.system(size: 8))
                                                Text(cs.map(CineScoring.format) ?? "—")
                                                    .font(.system(size: 10, weight: .bold).monospacedDigit())
                                            }
                                            .foregroundStyle(CinemaTheme.purpleAccent)
                                            .frame(maxWidth: .infinity)
                                            .padding(.vertical, 3)
                                            .background(
                                                CinemaTheme.purpleAccent.opacity(0.13),
                                                in: RoundedRectangle(cornerRadius: 5, style: .continuous)
                                            )

                                            let rs = season.calibratedRoomScore
                                            HStack(spacing: 2) {
                                                Image(systemName: "person.2.fill")
                                                    .font(.system(size: 8))
                                                Text(rs.map(CineScoring.format) ?? "—")
                                                    .font(.system(size: 10, weight: .bold).monospacedDigit())
                                            }
                                            .foregroundStyle(rs != nil ? CinemaTheme.indigo : CinemaTheme.textMuted)
                                            .frame(maxWidth: .infinity)
                                            .padding(.vertical, 3)
                                            .background(
                                                rs != nil ? CinemaTheme.indigo.opacity(0.14) : CinemaTheme.subtleFill,
                                                in: RoundedRectangle(cornerRadius: 5, style: .continuous)
                                            )
                                        }
                                    }

                                    Text(season.hasWrittenReview ? "Read Review →" : "Season Info →")
                                        .font(.system(size: 10, weight: .heavy))
                                        .foregroundStyle(season.hasWrittenReview ? CinemaTheme.goldText : CinemaTheme.textSecondary)
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 3.5)
                                        .background(
                                            season.hasWrittenReview ? CinemaTheme.gold.opacity(0.14) : CinemaTheme.subtleFill,
                                            in: Capsule()
                                        )
                                        .overlay(
                                            Capsule().strokeBorder(
                                                season.hasWrittenReview ? CinemaTheme.goldText.opacity(0.35) : CinemaTheme.subtleBorder,
                                                lineWidth: 0.7
                                            )
                                        )
                                }
                                .padding(10)
                                .frame(width: 146, alignment: .leading)
                            }
                            .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 16, style: .continuous)
                                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                            )
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, horizontalPadding)
            }
        }
    }

    // MARK: - Movie / Series Facts
    private var factsSidebarSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            Label(
                title.type == .tvSeries ? "SERIES FACTS" : "MOVIE FACTS",
                systemImage: "info.circle.fill"
            )
            .font(.caption2.weight(.heavy))
            .foregroundStyle(CinemaTheme.goldText)

            LazyVGrid(
                columns: sizeClass == .regular
                    ? [GridItem(.flexible())]
                    : [GridItem(.flexible()), GridItem(.flexible())],
                alignment: .leading,
                spacing: 14
            ) {
                factRow(label: "Status", value: title.status ?? "Released", icon: "checkmark.seal")
                if let cert = title.certification, !cert.isEmpty {
                    factRow(label: "Content Rating", value: cert, icon: "shield")
                }
                if let dir = title.directorOrCreator, !dir.isEmpty {
                    factRow(label: title.type == .tvSeries ? "Created By" : "Director", value: dir, icon: "film.stack")
                }
                if let net = title.networkOrStudio, !net.isEmpty {
                    factRow(label: title.type == .tvSeries ? "Network" : "Studio", value: net, icon: "building.2")
                }
                factRow(label: "Original Language", value: title.language, icon: "globe")
                if title.type == .movie {
                    factRow(label: "Budget", value: formatUSD(title.budget), icon: "dollarsign.circle")
                    factRow(label: "Revenue", value: formatUSD(title.revenue), icon: "chart.line.uptrend.xyaxis")
                }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }

    private func factRow(label: String, value: String, icon: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Label(label.uppercased(), systemImage: icon)
                .font(.system(size: 10, weight: .bold))
                .foregroundStyle(CinemaTheme.textMuted)
            Text(value)
                .font(.subheadline.weight(.bold).monospacedDigit())
                .foregroundStyle(CinemaTheme.textPrimary)
        }
    }

    // MARK: - Compact Editorial & Scoring Methodology Card
    private var scoringMethodologyCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "info.circle.fill")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(CinemaTheme.goldText)
                    .padding(.top, 1)

                VStack(alignment: .leading, spacing: 4) {
                    Text("HOW OUR SCORING WORKS")
                        .font(.caption2.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("All verdicts use our discrete 21-step 0–5 watch scale. Approved Critics are human-vetted and isolated from audience scores (with early press-screening access), while The Room unlocks on release day (00:00 GMT) to prevent review-bombing.")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .lineSpacing(3)
                }
            }

            HStack(spacing: 8) {
                Button {
                    Haptics.light()
                    showWhyScaleSheet = true
                } label: {
                    Text("Our Scale →")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(CinemaTheme.goldText)
                        .padding(.horizontal, 11)
                        .padding(.vertical, 6)
                        .background(CinemaTheme.gold.opacity(0.14), in: Capsule())
                        .overlay(Capsule().strokeBorder(CinemaTheme.goldText.opacity(0.35), lineWidth: 0.8))
                }
                .buttonStyle(.plain)

                Button {
                    Haptics.light()
                    showCodeOfConductSheet = true
                } label: {
                    Text("Critic Standards →")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(CinemaTheme.purpleAccent)
                        .padding(.horizontal, 11)
                        .padding(.vertical, 6)
                        .background(CinemaTheme.purpleAccent.opacity(0.14), in: Capsule())
                        .overlay(Capsule().strokeBorder(CinemaTheme.purpleAccent.opacity(0.35), lineWidth: 0.8))
                }
                .buttonStyle(.plain)
            }
            .padding(.leading, 26)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.9)
        )
    }

    // MARK: - Season Filter Bar (Multi-Season TV Series)
    private var seasonReviewsFilterBar: some View {
        let totalCount = criticReviews.count + audienceReviews.count
        let orderedSeasons = title.seasonsList.sorted { $0.seasonNumber > $1.seasonNumber }
        let overallCount = visibleReviews.filter { $0.seasonNum == 0 }.count

        return VStack(alignment: .leading, spacing: 8) {
            Text("FILTER REVIEWS BY SEASON")
                .font(.system(size: 10, weight: .black))
                .foregroundStyle(CinemaTheme.textMuted)
                .padding(.horizontal, horizontalPadding)

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    seasonFilterPill(label: "All (\(totalCount))", isSelected: activeSeasonFilter == nil) {
                        activeSeasonFilter = nil
                    }
                    ForEach(orderedSeasons) { s in
                        let cnt = visibleReviews.filter { $0.seasonNum == s.seasonNumber }.count
                        seasonFilterPill(
                            label: cnt > 0 ? "S\(s.seasonNumber) (\(cnt))" : "Season \(s.seasonNumber)",
                            isSelected: activeSeasonFilter == s.seasonNumber
                        ) {
                            activeSeasonFilter = s.seasonNumber
                        }
                    }
                    if overallCount > 0 {
                        seasonFilterPill(
                            label: "Overall (\(overallCount))",
                            isSelected: activeSeasonFilter == 0
                        ) {
                            activeSeasonFilter = 0
                        }
                    }
                }
                .padding(.horizontal, horizontalPadding)
            }
        }
    }

    private func seasonFilterPill(label: String, isSelected: Bool, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.selection()
            withAnimation(.easeInOut(duration: 0.18)) { action() }
        } label: {
            Text(label)
                .font(.caption.weight(.bold))
                .foregroundStyle(isSelected ? .black : CinemaTheme.textSecondary)
                .padding(.horizontal, 12)
                .padding(.vertical, 7)
                .background(
                    isSelected ? CinemaTheme.gold : CinemaTheme.surface,
                    in: Capsule()
                )
                .overlay(
                    Capsule().strokeBorder(
                        isSelected ? Color.clear : CinemaTheme.subtleBorder,
                        lineWidth: 0.9
                    )
                )
        }
        .buttonStyle(.plain)
    }

    // MARK: - Row 2A: Approved Critics Section (Unlocked Early on Upcoming Releases!)
    private var approvedCriticsSection: some View {
        let upcoming = title.isUpcomingRelease
        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Capsule()
                    .fill(CinemaTheme.purpleAccent)
                    .frame(width: 4, height: 20)
                Text(upcoming ? "Early Approved Critics" : "Approved Critics")
                    .font(.title3.weight(.black))
                    .foregroundStyle(CinemaTheme.textPrimary)
                Text("\(displayedCriticReviews.count)")
                    .font(.caption.weight(.bold).monospacedDigit())
                    .foregroundStyle(CinemaTheme.purpleAccent)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(CinemaTheme.purpleAccent.opacity(0.14), in: Capsule())

                Spacer()

                if appState.user?.isApprovedCritic == true {
                    Button {
                        Haptics.light()
                        openRateSheet()
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "star.fill")
                                .font(.caption2)
                            Text(
                                upcoming
                                    ? (!myReviewsList.isEmpty ? "Edit Early Review" : "Post Early Review")
                                    : (!myReviewsList.isEmpty ? "Edit Critic Review" : "Post Critic Review")
                            )
                            .font(.caption.weight(.black))
                        }
                        .foregroundStyle(.white)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 7)
                        .background(CinemaTheme.purpleAccent, in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, horizontalPadding)

            if displayedCriticReviews.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text(
                        activeSeasonFilter != nil
                            ? "No Approved Critic reviews for \(seasonBadgeLabel(activeSeasonFilter!)) yet"
                            : (upcoming
                                ? "No early press-screening reviews for \(title.title) yet"
                                : "No Approved Critic reviews for \(title.title) yet")
                    )
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(CinemaTheme.textPrimary)
                    Text(
                        upcoming
                            ? "Approved Critics with press-screening access can publish early verdicts ahead of release day — isolated from audience scores."
                            : "Critic ratings stay separate from audience scores so they're never skewed. Publish film/TV reviews? Apply as a Critic in Account."
                    )
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .lineSpacing(3)
                }
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(CinemaTheme.purpleAccent.opacity(0.08), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .strokeBorder(CinemaTheme.purpleAccent.opacity(0.28), lineWidth: 0.9)
                )
                .padding(.horizontal, horizontalPadding)
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: 14) {
                        ForEach(displayedCriticReviews) { rev in
                            roomReviewCard(rev, fixedWidth: 296)
                        }
                    }
                    .padding(.horizontal, horizontalPadding)
                    .padding(.vertical, 2)
                }
            }
        }
    }

    // MARK: - Row 2: Horizontal Room Reviews Carousel
    private var theRoomSection: some View {
        Group {
            if title.isUpcomingRelease {
                VStack(spacing: 10) {
                    Image(systemName: "person.2.fill")
                        .font(.title2)
                        .foregroundStyle(CinemaTheme.indigo)
                    Text("The Room Opens on Release Day")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("To keep scores honest, member reviews unlock once \(title.title) releases. Tap Notify Me above to be first in The Room!")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .multilineTextAlignment(.center)
                }
                .padding(22)
                .frame(maxWidth: .infinity)
                .cinemaCard(cornerRadius: 20)
                .padding(.horizontal, horizontalPadding)
            } else {
                VStack(alignment: .leading, spacing: 14) {
                    // Header + Rate CTA + View All
                    HStack(spacing: 8) {
                        Capsule()
                            .fill(CinemaTheme.indigo)
                            .frame(width: 4, height: 20)
                        Text("The Room Reviews")
                            .font(.title3.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        Text("\(displayedAudienceReviews.count)")
                            .font(.caption.weight(.bold).monospacedDigit())
                            .foregroundStyle(CinemaTheme.textSecondary)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(CinemaTheme.subtleFill, in: Capsule())

                        Spacer()

                        if !displayedAudienceReviews.isEmpty {
                            Button("View All") {
                                Haptics.light()
                                showAllReviewsSheet = true
                            }
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(.horizontal, 11)
                            .padding(.vertical, 7)
                            .background(CinemaTheme.subtleFill, in: Capsule())
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, horizontalPadding)

                    // Primary Rate / Edit CTA (hidden for Approved Critics who use the Critics section above)
                    if appState.user?.isApprovedCritic != true {
                        let primaryOwnReview = myReviewsList.first
                        HStack(spacing: 10) {
                            Button {
                                Haptics.light()
                                openRateSheet(forSeason: activeSeasonFilter)
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: primaryOwnReview != nil ? "pencil" : "plus")
                                        .font(.caption.weight(.black))
                                    Text(
                                        primaryOwnReview != nil
                                            ? (isMultiSeasonTV ? "Rate / Edit Season" : "Edit My Room Rating")
                                            : "Rate in The Room"
                                    )
                                    .font(.subheadline.weight(.black))
                                }
                                .foregroundStyle(.black)
                                .padding(.horizontal, 16)
                                .padding(.vertical, 10)
                                .background(CinemaTheme.gold, in: Capsule())
                            }
                            .buttonStyle(.plain)

                            if let primaryOwnReview {
                                Button {
                                    Haptics.light()
                                    openPersonalReviewCard(primaryOwnReview)
                                } label: {
                                    HStack(spacing: 5) {
                                        Image(systemName: "photo.on.rectangle.angled")
                                            .font(.caption.weight(.bold))
                                        Text("Share My Card")
                                            .font(.caption.weight(.bold))
                                    }
                                    .foregroundStyle(CinemaTheme.goldText)
                                    .padding(.horizontal, 13)
                                    .padding(.vertical, 10)
                                    .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
                                    .overlay(Capsule().strokeBorder(CinemaTheme.goldText.opacity(0.35), lineWidth: 0.9))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal, horizontalPadding)
                    }

                    // Horizontal Carousel of Audience Room Cards
                    if isLoadingDetails && displayedAudienceReviews.isEmpty {
                        ProgressView()
                            .tint(CinemaTheme.goldText)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 20)
                    } else if displayedAudienceReviews.isEmpty {
                        Text(
                            activeSeasonFilter != nil
                                ? "No Room reviews for \(seasonBadgeLabel(activeSeasonFilter!)) yet — be the first!"
                                : "The Room is quiet so far — be the first member to rate \(title.title)."
                        )
                        .font(.footnote)
                        .foregroundStyle(CinemaTheme.textMuted)
                        .frame(maxWidth: .infinity)
                        .padding(22)
                        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 16, style: .continuous)
                                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.9)
                        )
                        .padding(.horizontal, horizontalPadding)
                    } else {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(alignment: .top, spacing: 14) {
                                ForEach(Array(displayedAudienceReviews.prefix(20))) { rev in
                                    roomReviewCard(rev, fixedWidth: 296)
                                }
                            }
                            .padding(.horizontal, horizontalPadding)
                            .padding(.vertical, 2)
                        }
                    }
                }
            }
        }
    }

    private func isLongRoomComment(_ text: String, threshold: Int = 160) -> Bool {
        let normalized = text.replacingOccurrences(of: "\r\n", with: "\n")
        let lineCount = normalized.components(separatedBy: "\n").count
        return normalized.count > threshold || lineCount > 4
    }

    private func roomReviewCard(_ rev: RoomReviewDTO, fixedWidth: CGFloat?) -> some View {
        let v = CineScoring.verdict(for: rev.score, type: title.type, isClassic: title.isClassicMovie)
        let isOwn = rev.userId == appState.user?.userId
        let isFollowing = appState.followingIDs.contains(rev.userId)
        let isCarousel = fixedWidth != nil
        let trimmedComment = rev.comment?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let showReadFull = !trimmedComment.isEmpty && isLongRoomComment(trimmedComment, threshold: isCarousel ? 160 : 320)

        return VStack(alignment: .leading, spacing: 11) {
            // Top colored bar
            Capsule()
                .fill(v.tier.barFill)
                .frame(height: 3)

            // Reviewer Header (Tap to open Member Profile)
            HStack(spacing: 10) {
                Button {
                    Haptics.light()
                    selectedMemberId = rev.userId
                } label: {
                    HStack(spacing: 10) {
                        UserAvatarView(
                            name: rev.userName,
                            avatarURL: rev.resolvedAvatarURL,
                            size: 36,
                            isCritic: rev.isApprovedCritic
                        )

                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 5) {
                                Text(rev.userName)
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                                    .lineLimit(1)
                                if rev.isApprovedCritic {
                                    CriticBadgeView(size: 12)
                                } else if rev.isVerifiedMember {
                                    VerifiedBadgeView(size: 12)
                                }
                                if isFollowing {
                                    Text("Following")
                                        .font(.system(size: 9, weight: .black))
                                        .foregroundStyle(CinemaTheme.goldText)
                                        .padding(.horizontal, 6)
                                        .padding(.vertical, 2)
                                        .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
                                }
                            }
                            if rev.isApprovedCritic, let outlet = rev.userCriticPublication, !outlet.isEmpty {
                                Text("\(outlet) • \(rev.relativeTime)")
                                    .font(.caption2)
                                    .foregroundStyle(CinemaTheme.purpleAccent)
                                    .lineLimit(1)
                            } else if !rev.relativeTime.isEmpty {
                                Text(rev.relativeTime)
                                    .font(.caption2)
                                    .foregroundStyle(CinemaTheme.textMuted)
                            }
                        }
                    }
                }
                .buttonStyle(.plain)

                Spacer()

                Text("\(CineScoring.format(rev.score)) / 5")
                    .font(.caption.weight(.black).monospacedDigit())
                    .foregroundStyle(v.tier.badgeForeground)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 5)
                    .background(v.tier.badgeBackground, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .strokeBorder(v.tier.badgeBorder, lineWidth: 0.9)
                    )

                if !isOwn {
                    Menu {
                        Button {
                            selectedMemberId = rev.userId
                        } label: {
                            Label("View Profile", systemImage: "person.crop.circle")
                        }
                        Button(role: .destructive) {
                            reportedReviewIDs.insert(rev.id)
                            showReportConfirmation = true
                        } label: {
                            Label(
                                reportedReviewIDs.contains(rev.id) ? "Reported" : "Report Review",
                                systemImage: "flag"
                            )
                        }
                        if appState.user != nil {
                            Button(role: .destructive) {
                                Task { _ = await appState.blockUser(memberId: rev.userId) }
                            } label: {
                                Label("Block \(rev.userName)", systemImage: "hand.raised.slash")
                            }
                        }
                    } label: {
                        Image(systemName: "ellipsis")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.textMuted)
                            .padding(6)
                    }
                }
            }

            // Verdict pill (hidden on Approved Critic cards — critics keep their own editorial voice) + optional Season badge
            if !rev.isApprovedCritic || isMultiSeasonTV {
                HStack(spacing: 6) {
                    if !rev.isApprovedCritic {
                        HStack(spacing: 6) {
                            Circle()
                                .fill(v.tier.barFill)
                                .frame(width: 7, height: 7)
                            Text(v.message)
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(v.tier.accentColor)
                                .lineLimit(1)
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(CinemaTheme.subtleFill, in: Capsule())
                    }

                    if isMultiSeasonTV {
                        Text(rev.seasonNum > 0 ? "S\(rev.seasonNum)" : "Overall")
                            .font(.system(size: 10, weight: .black))
                            .foregroundStyle(rev.isApprovedCritic ? CinemaTheme.purpleAccent : CinemaTheme.goldText)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(
                                (rev.isApprovedCritic ? CinemaTheme.purpleAccent : CinemaTheme.gold).opacity(0.15),
                                in: Capsule()
                            )
                            .fixedSize(horizontal: true, vertical: false)
                    }
                }
            }

            // Exact plain-text user comment preserving user line breaks (4-line preview in carousel + Read Full Review)
            if !trimmedComment.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text(trimmedComment)
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .lineSpacing(3)
                        .lineLimit(showReadFull ? 4 : nil)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: !showReadFull)

                    if showReadFull {
                        Button {
                            Haptics.light()
                            expandedRoomReview = rev
                        } label: {
                            HStack(spacing: 4) {
                                Text("Read Full Review")
                                    .font(.caption.weight(.black))
                                Image(systemName: "arrow.right")
                                    .font(.caption2.weight(.black))
                            }
                            .foregroundStyle(CinemaTheme.goldText)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .contentShape(Rectangle())
                .onTapGesture {
                    if showReadFull {
                        Haptics.light()
                        expandedRoomReview = rev
                    }
                }
            } else if rev.isApprovedCritic && rev.resolvedExternalReviewURL == nil {
                Text("Rated \(CineScoring.format(rev.score))/5 — star rating only")
                    .font(.caption.italic())
                    .foregroundStyle(CinemaTheme.textMuted)
            }

            // Direct clickable redirect to Critic's original full review on their website
            if rev.isApprovedCritic, let externalURL = rev.resolvedExternalReviewURL {
                let outletLabel = rev.userCriticPublication?.trimmingCharacters(in: .whitespacesAndNewlines)
                let siteLabel = (outletLabel?.isEmpty == false ? outletLabel! : (rev.externalHostLabel ?? rev.userName))
                Link(destination: externalURL) {
                    HStack(spacing: 6) {
                        Text("Read Full Review at \(siteLabel)")
                            .font(.caption.weight(.bold))
                            .lineLimit(1)
                        Image(systemName: "arrow.up.right.square")
                            .font(.caption.weight(.bold))
                    }
                    .foregroundStyle(CinemaTheme.purpleAccent)
                    .padding(.horizontal, 11)
                    .padding(.vertical, 7)
                    .background(CinemaTheme.purpleAccent.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .strokeBorder(CinemaTheme.purpleAccent.opacity(0.42), lineWidth: 0.9)
                    )
                }
            }

            Spacer(minLength: 4)

            // Footer: Share My Card ONLY on own review + View profile link
            HStack {
                Text(rev.isApprovedCritic ? "Approved Critic" : "The Room")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(rev.isApprovedCritic ? CinemaTheme.purpleAccent : CinemaTheme.textMuted)

                if isOwn {
                    Button {
                        Haptics.light()
                        openPersonalReviewCard(rev)
                    } label: {
                        Label("Share My Card", systemImage: "photo.on.rectangle.angled")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(CinemaTheme.goldText)
                    }
                    .buttonStyle(.plain)
                }

                Spacer()

                Button {
                    Haptics.light()
                    selectedMemberId = rev.userId
                } label: {
                    HStack(spacing: 3) {
                        Text("View profile")
                        Image(systemName: "arrow.up.right")
                    }
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(CinemaTheme.textSecondary)
                }
                .buttonStyle(.plain)
            }
            .padding(.top, 4)
        }
        .padding(14)
        .frame(width: fixedWidth, alignment: .topLeading)
        .frame(maxWidth: fixedWidth == nil ? .infinity : nil, alignment: .topLeading)
        .frame(minHeight: isCarousel ? 210 : nil, alignment: .topLeading)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(isFollowing ? CinemaTheme.goldText.opacity(0.32) : CinemaTheme.subtleBorder, lineWidth: 0.9)
        )
    }

    // MARK: - Full Room Review Reader Sheet
    private func roomReviewReaderSheet(_ rev: RoomReviewDTO) -> some View {
        let v = CineScoring.verdict(for: rev.score, type: title.type, isClassic: title.isClassicMovie)
        let isOwn = rev.userId == appState.user?.userId
        let trimmedComment = rev.comment?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""

        return NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // Reviewer & Score Header Card
                    VStack(alignment: .leading, spacing: 14) {
                        HStack(spacing: 12) {
                            UserAvatarView(
                                name: rev.userName,
                                avatarURL: rev.resolvedAvatarURL,
                                size: 46,
                                isCritic: rev.isApprovedCritic
                            )

                            VStack(alignment: .leading, spacing: 2) {
                                HStack(spacing: 5) {
                                    Text(rev.userName)
                                        .font(.headline.weight(.black))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                    if rev.isApprovedCritic {
                                        CriticBadgeView(size: 14)
                                    } else if rev.isVerifiedMember {
                                        VerifiedBadgeView(size: 14)
                                    }
                                }
                                if rev.isApprovedCritic {
                                    let outlet = rev.userCriticPublication?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                                    Text(
                                        outlet.isEmpty
                                            ? (rev.relativeTime.isEmpty ? "Approved Critic" : "Posted \(rev.relativeTime) • Approved Critic")
                                            : (rev.relativeTime.isEmpty ? "Approved Critic • \(outlet)" : "\(outlet) • \(rev.relativeTime)")
                                    )
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.purpleAccent)
                                } else {
                                    Text(rev.relativeTime.isEmpty ? "The Room Member" : "Posted \(rev.relativeTime) • The Room")
                                        .font(.caption)
                                        .foregroundStyle(CinemaTheme.textMuted)
                                }
                            }

                            Spacer()

                            Text("\(CineScoring.format(rev.score)) / 5")
                                .font(.subheadline.weight(.black).monospacedDigit())
                                .foregroundStyle(v.tier.scoreBadgeText)
                                .padding(.horizontal, 11)
                                .padding(.vertical, 6)
                                .background(v.tier.scoreBadgeFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        }

                        if !rev.isApprovedCritic {
                            HStack(spacing: 8) {
                                Circle()
                                    .fill(v.tier.barFill)
                                    .frame(width: 8, height: 8)
                                Text(v.message)
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(v.tier.badgeForeground)
                            }
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(v.tier.badgeBackground, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(v.tier.badgeBorder, lineWidth: 0.9)
                            )
                        }

                        if rev.isApprovedCritic, let externalURL = rev.resolvedExternalReviewURL {
                            let outletLabel = rev.userCriticPublication?.trimmingCharacters(in: .whitespacesAndNewlines)
                            let siteLabel = (outletLabel?.isEmpty == false ? outletLabel! : (rev.externalHostLabel ?? rev.userName))
                            Link(destination: externalURL) {
                                HStack(spacing: 6) {
                                    Text("Read Full Review at \(siteLabel)")
                                        .font(.subheadline.weight(.bold))
                                    Image(systemName: "arrow.up.right.square")
                                        .font(.subheadline.weight(.bold))
                                }
                                .foregroundStyle(CinemaTheme.purpleAccent)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .background(CinemaTheme.purpleAccent.opacity(0.15), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                                        .strokeBorder(CinemaTheme.purpleAccent.opacity(0.45), lineWidth: 1)
                                )
                            }
                        }
                    }
                    .padding(16)
                    .cinemaCard(cornerRadius: 18, accentBorder: rev.isApprovedCritic ? CinemaTheme.purpleAccent : CinemaTheme.indigo)

                    // Full Uncut User Review (preserves all line breaks)
                    if !trimmedComment.isEmpty {
                        Text(trimmedComment)
                            .font(.body)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .lineSpacing(5)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(18)
                            .cinemaCard(cornerRadius: 18)
                    }

                    // Quick Actions: View Profile (+ Share My Card on own review)
                    HStack(spacing: 10) {
                        Button {
                            Haptics.light()
                            let targetId = rev.userId
                            expandedRoomReview = nil
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                                selectedMemberId = targetId
                            }
                        } label: {
                            HStack(spacing: 6) {
                                Image(systemName: "person.crop.circle")
                                Text("View \(rev.userName)'s Profile")
                                    .font(.subheadline.weight(.bold))
                            }
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                            .liquidGlassPill(interactive: true)
                        }
                        .buttonStyle(.plain)

                        if isOwn {
                            Button {
                                Haptics.light()
                                expandedRoomReview = nil
                                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                                    openPersonalReviewCard(rev)
                                }
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: "photo.on.rectangle.angled")
                                    Text("Share Card")
                                        .font(.subheadline.weight(.black))
                                }
                                .foregroundStyle(.black)
                                .padding(.horizontal, 16)
                                .padding(.vertical, 12)
                                .background(CinemaTheme.gold, in: Capsule())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(20)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle(rev.isApprovedCritic ? "Full Critic Review" : "Full Room Review")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { expandedRoomReview = nil }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
    }

    // MARK: - Rate in The Room Modal Sheet (with Per-Season Picker for Multi-Season TV!)
    private var rateInTheRoomSheet: some View {
        let isCriticUser = appState.user?.isApprovedCritic == true
        let currentExisting = activeDraftReview
        let orderedSeasons = title.seasonsList.sorted { $0.seasonNumber > $1.seasonNumber }

        return NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if isCriticUser {
                        HStack(spacing: 8) {
                            CriticBadgeView(pill: true)
                            Text(
                                title.isUpcomingRelease
                                    ? "Early Press Review — counts toward Approved Critics"
                                    : "Counts toward Approved Critics"
                            )
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(CinemaTheme.textSecondary)
                            Spacer()
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 9)
                        .background(CinemaTheme.purpleAccent.opacity(0.12), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .strokeBorder(CinemaTheme.purpleAccent.opacity(0.35), lineWidth: 0.9)
                        )
                    }

                    // Per-Season Picker for Multi-Season TV Series
                    if isMultiSeasonTV {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("WHICH SEASON ARE YOU REVIEWING?")
                                .font(.system(size: 10, weight: .black))
                                .foregroundStyle(CinemaTheme.textMuted)

                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    ForEach(orderedSeasons) { s in
                                        let locked = s.isUpcomingSeason && !isCriticUser
                                        let selected = selectedReviewSeason == s.seasonNumber
                                        let hasRated = myReview(forSeason: s.seasonNumber) != nil

                                        Button {
                                            guard !locked else { return }
                                            Haptics.selection()
                                            selectedReviewSeason = s.seasonNumber
                                            if let ex = myReview(forSeason: s.seasonNumber) {
                                                draftScore = ex.score
                                                draftComment = ex.comment ?? ""
                                                draftExternalReviewUrl = ex.externalReviewUrl ?? ""
                                            } else {
                                                draftScore = 3.5
                                                draftComment = ""
                                                draftExternalReviewUrl = ""
                                            }
                                            reviewError = nil
                                            reviewMessage = nil
                                        } label: {
                                            HStack(spacing: 5) {
                                                if hasRated {
                                                    Circle()
                                                        .fill(selected ? .black : CinemaTheme.emeraldText)
                                                        .frame(width: 6, height: 6)
                                                }
                                                Text(s.isUpcomingSeason && isCriticUser ? "S\(s.seasonNumber) (Early)" : "Season \(s.seasonNumber)")
                                                    .font(.caption.weight(.bold))
                                                if locked {
                                                    Image(systemName: "lock.fill")
                                                        .font(.system(size: 9))
                                                }
                                            }
                                            .foregroundStyle(
                                                locked
                                                    ? CinemaTheme.textMuted.opacity(0.5)
                                                    : (selected ? (isCriticUser ? .white : .black) : CinemaTheme.textPrimary)
                                            )
                                            .padding(.horizontal, 12)
                                            .padding(.vertical, 8)
                                            .background(
                                                selected
                                                    ? (isCriticUser ? CinemaTheme.purpleAccent : CinemaTheme.gold)
                                                    : CinemaTheme.surface,
                                                in: Capsule()
                                            )
                                            .overlay(
                                                Capsule().strokeBorder(
                                                    selected ? Color.clear : CinemaTheme.subtleBorder,
                                                    lineWidth: 0.9
                                                )
                                            )
                                        }
                                        .disabled(locked)
                                        .buttonStyle(.plain)
                                    }

                                    // Overall Series option
                                    let overallSelected = selectedReviewSeason == 0
                                    let hasOverall = myReview(forSeason: 0) != nil
                                    Button {
                                        Haptics.selection()
                                        selectedReviewSeason = 0
                                        if let ex = myReview(forSeason: 0) {
                                            draftScore = ex.score
                                            draftComment = ex.comment ?? ""
                                            draftExternalReviewUrl = ex.externalReviewUrl ?? ""
                                        } else {
                                            draftScore = 3.5
                                            draftComment = ""
                                            draftExternalReviewUrl = ""
                                        }
                                        reviewError = nil
                                        reviewMessage = nil
                                    } label: {
                                        HStack(spacing: 5) {
                                            if hasOverall {
                                                Circle()
                                                    .fill(overallSelected ? .black : CinemaTheme.emeraldText)
                                                    .frame(width: 6, height: 6)
                                            }
                                            Text("Overall Series")
                                                .font(.caption.weight(.bold))
                                        }
                                        .foregroundStyle(
                                            overallSelected ? (isCriticUser ? .white : .black) : CinemaTheme.textPrimary
                                        )
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 8)
                                        .background(
                                            overallSelected
                                                ? (isCriticUser ? CinemaTheme.purpleAccent : CinemaTheme.gold)
                                                : CinemaTheme.surface,
                                            in: Capsule()
                                        )
                                        .overlay(
                                            Capsule().strokeBorder(
                                                overallSelected ? Color.clear : CinemaTheme.subtleBorder,
                                                lineWidth: 0.9
                                            )
                                        )
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    }

                    SteppedScorePickerView(selectedScore: $draftScore, mediaType: title.type)

                    VStack(alignment: .leading, spacing: 6) {
                        Text("Your Review (optional — line breaks preserved)")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(CinemaTheme.textSecondary)
                        TextField(
                            "Worth IMAX, big TV, or skip?",
                            text: $draftComment,
                            axis: .vertical
                        )
                        .lineLimit(4...8)
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .padding(12)
                        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                        )
                    }

                    // Optional direct full-review URL input for Approved Critics
                    if isCriticUser {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Link to Your Full Review (Optional)")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.purpleAccent)
                            TextField(
                                "https://yoursite.com/your-review",
                                text: $draftExternalReviewUrl
                            )
                            .keyboardType(.URL)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .font(.subheadline)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(12)
                            .background(CinemaTheme.elevated, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(CinemaTheme.purpleAccent.opacity(0.35), lineWidth: 1)
                            )
                        }
                    }

                    if let reviewError {
                        Text(reviewError)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(CinemaTheme.dangerRed)
                    }
                    if let reviewMessage {
                        VStack(alignment: .leading, spacing: 10) {
                            Label(reviewMessage, systemImage: "checkmark.circle.fill")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.emeraldText)

                            if let saved = currentExisting ?? myReview {
                                Button {
                                    showRateSheet = false
                                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                                        openPersonalReviewCard(saved)
                                    }
                                } label: {
                                    HStack(spacing: 6) {
                                        Image(systemName: "photo.on.rectangle.angled")
                                        Text("Share My Verdict Card")
                                            .font(.caption.weight(.black))
                                    }
                                    .foregroundStyle(.black)
                                    .padding(.horizontal, 14)
                                    .padding(.vertical, 8)
                                    .background(CinemaTheme.gold, in: Capsule())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(CinemaTheme.emeraldText.opacity(0.12), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }

                    HStack(spacing: 10) {
                        Button {
                            Haptics.light()
                            showConfirmReviewAlert = true
                        } label: {
                            HStack(spacing: 6) {
                                if isSavingReview { ProgressView().tint(isCriticUser ? .white : .black) }
                                Text(
                                    isCriticUser
                                        ? (currentExisting != nil ? "Update Critic Review" : "Post Approved Critic Review")
                                        : (currentExisting != nil ? "Update My Review" : "Post to The Room")
                                )
                                    .font(.headline.weight(.black))
                            }
                            .foregroundStyle(isCriticUser ? .white : .black)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 14)
                            .background(
                                isCriticUser ? CinemaTheme.purpleAccent : CinemaTheme.gold,
                                in: RoundedRectangle(cornerRadius: 14, style: .continuous)
                            )
                        }
                        .disabled(isSavingReview)
                        .buttonStyle(.plain)

                        if currentExisting != nil {
                            Button {
                                Task { await deleteMyReview() }
                            } label: {
                                Image(systemName: "trash")
                                    .foregroundStyle(CinemaTheme.dangerRed)
                                    .padding(14)
                                    .background(CinemaTheme.dangerFill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(20)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle("Rate \(title.title)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { showRateSheet = false }
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
            .alert(
                isCriticUser
                    ? (currentExisting != nil ? "Update Your Critic Score?" : "Post Your Critic Score?")
                    : (currentExisting != nil ? "Update Your Room Score?" : "Post Your Room Score?"),
                isPresented: $showConfirmReviewAlert
            ) {
                Button("Cancel", role: .cancel) {}
                Button(currentExisting != nil ? "Confirm & Update" : "Confirm & Post") {
                    Task { await submitReview() }
                }
            } message: {
                let chosen = CineScoring.verdict(for: draftScore, type: title.type, isClassic: title.isClassicMovie)
                let scopeSuffix = isMultiSeasonTV ? " (\(seasonBadgeLabel(selectedReviewSeason)))" : ""
                Text("Rate \"\(title.title)\"\(scopeSuffix) \(CineScoring.format(draftScore)) / 5 — \(chosen.message)?")
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
    }

    // MARK: - View All Room Reviews Sheet
    private var allRoomReviewsSheet: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(spacing: 12) {
                    ForEach(displayedAudienceReviews) { rev in
                        roomReviewCard(rev, fixedWidth: nil)
                    }
                }
                .padding(16)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle("The Room (\(displayedAudienceReviews.count))")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { showAllReviewsSheet = false }
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
    }

    // MARK: - Helpers & Actions
    private func openHeroShareCard() {
        let primaryScore: Double
        let primaryVerdict: VerdictInfo
        let primarySourceLabel: String
        let primaryReviewerName: String
        if title.hasFoundersCutScore {
            primaryScore = title.foundersCutScore
            primaryVerdict = title.foundersCutVerdict
            primarySourceLabel = "The Founder's Cut"
            primaryReviewerName = "The Sarvan Brothers"
        } else if let cScore = title.criticScore, let cVerdict = title.criticVerdict {
            primaryScore = cScore
            primaryVerdict = cVerdict
            primarySourceLabel = "★ Approved Critics (\(title.criticCount))"
            primaryReviewerName = "theCineMontage Critics"
        } else if let rScore = title.roomScore, let rVerdict = title.roomVerdict {
            primaryScore = rScore
            primaryVerdict = rVerdict
            primarySourceLabel = "The Room (\(title.roomReviewCount))"
            primaryReviewerName = "theCineMontage Room"
        } else {
            primaryScore = title.foundersCutScore
            primaryVerdict = title.foundersCutVerdict
            primarySourceLabel = "theCineMontage"
            primaryReviewerName = "theCineMontage"
        }

        let founderCard = VerdictCardPayload(
            title: title.title,
            slug: title.slug,
            releaseYear: title.releaseYear,
            mediaType: title.type,
            language: title.language,
            posterUrl: title.posterUrl,
            score: primaryScore,
            verdict: primaryVerdict,
            sourceLabel: primarySourceLabel,
            reviewerName: primaryReviewerName,
            quote: nil,
            criticScore: title.criticScore,
            criticCount: title.criticCount,
            roomScore: title.roomScore,
            roomCount: title.roomReviewCount
        )

        var myCard: VerdictCardPayload?
        if let mine = myReview {
            myCard = VerdictCardPayload(
                title: title.title,
                slug: title.slug,
                releaseYear: title.releaseYear,
                mediaType: title.type,
                language: title.language,
                posterUrl: title.posterUrl,
                score: mine.score,
                verdict: CineScoring.verdict(for: mine.score, type: title.type, isClassic: title.isClassicMovie),
                sourceLabel: mine.isApprovedCritic
                    ? "★ Approved Critic • \(mine.userCriticPublication ?? mine.userName)"
                    : "My Verdict",
                reviewerName: mine.userName,
                quote: mine.comment,
                isCriticCard: mine.isApprovedCritic,
                criticPublication: mine.userCriticPublication,
                externalReviewHost: mine.externalHostLabel
            )
        }

        shareCardPayload = ShareCardSheetState(primary: founderCard, alternate: myCard)
    }

    private func openPersonalReviewCard(_ rev: RoomReviewDTO) {
        let seasonTag = rev.seasonNum > 0 ? " • SEASON \(rev.seasonNum)" : ""
        let card = VerdictCardPayload(
            title: title.title,
            slug: title.slug,
            releaseYear: title.releaseYear,
            mediaType: title.type,
            language: title.language,
            posterUrl: title.posterUrl,
            score: rev.score,
            verdict: CineScoring.verdict(for: rev.score, type: title.type, isClassic: title.isClassicMovie),
            sourceLabel: rev.isApprovedCritic
                ? "★ Approved Critic • \(rev.userCriticPublication ?? rev.userName)\(seasonTag)"
                : "My Verdict\(seasonTag)",
            reviewerName: rev.userName,
            quote: rev.comment,
            isCriticCard: rev.isApprovedCritic,
            criticPublication: rev.userCriticPublication,
            externalReviewHost: rev.externalHostLabel
        )
        shareCardPayload = ShareCardSheetState(primary: card, alternate: nil)
    }

    private func loadFullDetails() async {
        isLoadingDetails = true
        defer { isLoadingDetails = false }
        do {
            let detail = try await APIClient.shared.fetchTitleDetail(slug: initialTitle.slug)
            self.title = detail.title
            appState.broadcastUpdatedTitle(detail.title)
            self.liveNotifyCount = detail.title.waitingCount
            self.reviews = detail.reviews
            self.similarTitles = detail.similarTitles
            self.myReview = detail.myReview
            self.selectedReviewSeason = defaultReviewSeasonNumber
            if let existing = myReview(forSeason: selectedReviewSeason) ?? detail.myReview {
                self.draftScore = existing.score
                self.draftComment = existing.comment ?? ""
                self.draftExternalReviewUrl = existing.externalReviewUrl ?? ""
            }
        } catch {
            // Keep initialTitle rendered cleanly
        }
    }

    private func submitReview() async {
        isSavingReview = true
        reviewError = nil
        reviewMessage = nil
        defer { isSavingReview = false }

        let targetSeason = isMultiSeasonTV ? selectedReviewSeason : 0
        let trimmedExternal = appState.user?.isApprovedCritic == true
            ? draftExternalReviewUrl.trimmingCharacters(in: .whitespacesAndNewlines)
            : nil
        do {
            let res = try await APIClient.shared.submitReview(
                slug: title.slug,
                score: draftScore,
                comment: draftComment,
                seasonNumber: targetSeason,
                externalReviewUrl: trimmedExternal
            )
            self.title = res.title
            appState.broadcastUpdatedTitle(res.title)
            self.myReview = res.review
            self.reviews.removeAll { $0.userId == res.review.userId && $0.seasonNum == res.review.seasonNum }
            self.reviews.insert(res.review, at: 0)
            let scopeNote = isMultiSeasonTV ? " (\(seasonBadgeLabel(targetSeason)))" : ""
            self.reviewMessage = appState.user?.isApprovedCritic == true
                ? "Your score\(scopeNote) is now live in Approved Critics!"
                : "Your score\(scopeNote) is now live in The Room!"
            Haptics.success()
        } catch {
            self.reviewError = error.localizedDescription
        }
    }

    private func deleteMyReview() async {
        isSavingReview = true
        reviewError = nil
        reviewMessage = nil
        defer { isSavingReview = false }

        let targetReview = activeDraftReview ?? myReview
        do {
            let res = try await APIClient.shared.deleteMyReview(
                slug: title.slug,
                reviewId: targetReview?.id
            )
            self.title = res.title
            appState.broadcastUpdatedTitle(res.title)
            if let rid = targetReview?.id {
                self.reviews.removeAll { $0.id == rid }
            } else if let uid = appState.user?.userId {
                self.reviews.removeAll { $0.userId == uid }
            }
            self.myReview = myReviewsList.first
            self.draftScore = 3.5
            self.draftComment = ""
            self.reviewMessage = "Review removed."
        } catch {
            self.reviewError = error.localizedDescription
        }
    }

    private func formatUSD(_ value: Double?) -> String {
        guard let value, value > 0 else { return "—" }
        let fmt = NumberFormatter()
        fmt.numberStyle = .currency
        fmt.currencyCode = "USD"
        fmt.maximumFractionDigits = 0
        return fmt.string(from: NSNumber(value: value)) ?? "—"
    }
}
