import SwiftUI

struct TitleDetailView: View {
    let initialTitle: PublicTitleDTO

    @Environment(AppState.self) private var appState
    @Environment(\.horizontalSizeClass) private var sizeClass

    @State private var title: PublicTitleDTO
    @State private var reviews: [RoomReviewDTO] = []
    @State private var similarTitles: [PublicTitleDTO] = []
    @State private var myReview: RoomReviewDTO?
    @State private var isLoadingDetails = true

    // Composer & Sheets
    @State private var draftScore: Double = 3.5
    @State private var draftComment = ""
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

    var body: some View {
        @Bindable var state = appState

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

                        if !title.isUpcomingRelease {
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

                            // Row 2A: Approved Critics Section
                            approvedCriticsSection
                        }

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
            .trackScrollForToolbarHiding($state.hideChromeOnScroll)
        }
        .navigationBarTitleDisplayMode(.inline)
        .toolbarVisibility(appState.hideChromeOnScroll ? .hidden : .visible, for: .tabBar)
        .onDisappear {
            appState.hideChromeOnScroll = false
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
                    activeIndex: sheet.index
                )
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
                    HStack(spacing: 6) {
                        Text(title.type.displayName.uppercased())
                            .font(.system(size: 10, weight: .black))
                            .foregroundStyle(CinemaTheme.gold)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
                            .overlay(Capsule().strokeBorder(CinemaTheme.gold.opacity(0.35), lineWidth: 0.8))

                        if let cert = title.certification, !cert.isEmpty {
                            Text(cert)
                                .font(.system(size: 10, weight: .black))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 3.5)
                                .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 6, style: .continuous)
                                        .strokeBorder(Color.white.opacity(0.28), lineWidth: 0.9)
                                )
                        }

                        Text(title.formattedReleaseBadge)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.white.opacity(0.82))

                        if let runtime = title.runtime {
                            Text("• \(runtime)")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.white.opacity(0.75))
                                .lineLimit(1)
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

            // 3. Quick Actions: Notify Me / Watchlist / Log Watched Venue / Verdict Card / Share Review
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

                            // 1-Tap HD Verdict Card PNG Generator
                            Button {
                                Haptics.light()
                                openHeroShareCard()
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: "photo.on.rectangle.angled")
                                        .foregroundStyle(CinemaTheme.gold)
                                    Text("Verdict Card")
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(.white)
                                }
                                .padding(.horizontal, 15)
                                .padding(.vertical, 10)
                                .liquidGlassPill(borderTint: CinemaTheme.gold.opacity(0.55), interactive: true)
                            }
                            .buttonStyle(.plain)
                        }

                        // No-Spoiler Native iOS Share Review Link
                        ShareLink(
                            item: title.webShareURL,
                            subject: Text("\(title.title) — theCineMontage"),
                            message: Text(title.noSpoilerShareMessage)
                        ) {
                            HStack(spacing: 6) {
                                Image(systemName: "square.and.arrow.up")
                                Text(title.isUpcomingRelease ? "Share Upcoming" : "Share Review")
                                    .font(.subheadline.weight(.semibold))
                            }
                            .foregroundStyle(.white)
                            .padding(.horizontal, 15)
                            .padding(.vertical, 10)
                            .liquidGlassPill(interactive: true)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            // 4. Where to Watch (Platform-Only — Clean Pills)
            if !title.watchProvidersList.isEmpty {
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

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(title.watchProvidersList) { provider in
                                HStack(spacing: 6) {
                                    if provider.isTheater {
                                        Image(systemName: "ticket.fill")
                                            .font(.caption.weight(.bold))
                                            .foregroundStyle(CinemaTheme.gold)
                                    } else if let logo = provider.logoUrl {
                                        CachedAsyncImage(urlString: logo) {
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
                            // Panel 1: The Founder's Cut
                            VStack(alignment: .leading, spacing: 11) {
                                HStack(spacing: 12) {
                                    HStack(alignment: .firstTextBaseline, spacing: 1.5) {
                                        Text(CineScoring.format(title.foundersCutScore))
                                            .font(.title3.weight(.black).monospacedDigit())
                                        Text("/5")
                                            .font(.caption2.weight(.bold))
                                            .opacity(0.75)
                                    }
                                    .foregroundStyle(title.foundersCutVerdict.tier.scoreBadgeText)
                                    .frame(minWidth: 64, minHeight: 46)
                                    .padding(.horizontal, 10)
                                    .background(
                                        title.foundersCutVerdict.tier.scoreBadgeFill,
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
                                        Text(title.foundersCutVerdict.shortTag)
                                            .font(.subheadline.weight(.heavy))
                                            .foregroundStyle(title.foundersCutVerdict.tier.heroBadgeForeground)
                                            .lineLimit(1)
                                    }
                                    Spacer(minLength: 0)
                                }

                                GeometryReader { geo in
                                    ZStack(alignment: .leading) {
                                        Capsule().fill(Color.white.opacity(0.1))
                                        Capsule()
                                            .fill(title.foundersCutVerdict.tier.barFill)
                                            .frame(width: geo.size.width * CGFloat(title.foundersCutScore / 5.0))
                                    }
                                }
                                .frame(height: 6)

                                Text(title.foundersCutVerdict.message)
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(title.foundersCutVerdict.tier.heroBadgeForeground)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(.horizontal, 11)
                                    .padding(.vertical, 8)
                                    .background(
                                        title.foundersCutVerdict.tier.heroBadgeBackground,
                                        in: RoundedRectangle(cornerRadius: 11, style: .continuous)
                                    )
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 11, style: .continuous)
                                            .strokeBorder(title.foundersCutVerdict.tier.badgeBorder, lineWidth: 0.9)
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
                                                ? "\(title.criticCount) \(title.criticCount == 1 ? "critic" : "critics")"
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
                    CachedAsyncImage(urlString: title.backdropUrl ?? title.posterUrl) {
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

                                    if let score, let verdict {
                                        Text("\(CineScoring.format(score))/5")
                                            .font(.system(size: 10.5, weight: .black).monospacedDigit())
                                            .foregroundStyle(verdict.tier.scoreBadgeText)
                                            .padding(.horizontal, 7)
                                            .padding(.vertical, 3.5)
                                            .background(verdict.tier.scoreBadgeFill, in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                                            .padding(8)
                                    } else if upcoming {
                                        Text("Coming Soon")
                                            .font(.system(size: 9.5, weight: .heavy))
                                            .foregroundStyle(CinemaTheme.gold)
                                            .padding(.horizontal, 7)
                                            .padding(.vertical, 3.5)
                                            .background(Color.black.opacity(0.82), in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                                            .padding(8)
                                    } else if season.isBrandNewSeason {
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

    // MARK: - Row 2A: Approved Critics Section
    private var approvedCriticsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Capsule()
                    .fill(CinemaTheme.purpleAccent)
                    .frame(width: 4, height: 20)
                Text("Approved Critics")
                    .font(.title3.weight(.black))
                    .foregroundStyle(CinemaTheme.textPrimary)
                Text("\(criticReviews.count)")
                    .font(.caption.weight(.bold).monospacedDigit())
                    .foregroundStyle(CinemaTheme.purpleAccent)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(CinemaTheme.purpleAccent.opacity(0.14), in: Capsule())

                Spacer()

                if appState.user?.isApprovedCritic == true {
                    Button {
                        Haptics.light()
                        reviewError = nil
                        reviewMessage = nil
                        showRateSheet = true
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "star.fill")
                                .font(.caption2)
                            Text(myReview != nil ? "Edit Critic Review" : "Post Critic Review")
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

            if criticReviews.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text("No Approved Critic reviews for \(title.title) yet")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("Critic ratings stay separate from audience scores so they're never skewed. Publish film/TV reviews? Apply as a Critic in your Account tab.")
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
                        ForEach(criticReviews) { rev in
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
                        Text("\(audienceReviews.count)")
                            .font(.caption.weight(.bold).monospacedDigit())
                            .foregroundStyle(CinemaTheme.textSecondary)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(CinemaTheme.subtleFill, in: Capsule())

                        Spacer()

                        if !audienceReviews.isEmpty {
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
                        HStack(spacing: 10) {
                            Button {
                                Haptics.light()
                                if appState.user == nil {
                                    appState.presentAuth(.register)
                                } else {
                                    reviewError = nil
                                    reviewMessage = nil
                                    showRateSheet = true
                                }
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: myReview != nil ? "pencil" : "plus")
                                        .font(.caption.weight(.black))
                                    Text(myReview != nil ? "Edit My Room Rating" : "Rate in The Room")
                                        .font(.subheadline.weight(.black))
                                }
                                .foregroundStyle(.black)
                                .padding(.horizontal, 16)
                                .padding(.vertical, 10)
                                .background(CinemaTheme.gold, in: Capsule())
                            }
                            .buttonStyle(.plain)

                            if let myReview {
                                Button {
                                    Haptics.light()
                                    openPersonalReviewCard(myReview)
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
                    if isLoadingDetails && audienceReviews.isEmpty {
                        ProgressView()
                            .tint(CinemaTheme.goldText)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 20)
                    } else if audienceReviews.isEmpty {
                        Text("The Room is quiet so far — be the first member to rate \(title.title).")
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
                                ForEach(Array(audienceReviews.prefix(20))) { rev in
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

    private func isLongRoomComment(_ text: String) -> Bool {
        let normalized = text.replacingOccurrences(of: "\r\n", with: "\n")
        let lineCount = normalized.components(separatedBy: "\n").count
        return normalized.count > 160 || lineCount > 4
    }

    private func roomReviewCard(_ rev: RoomReviewDTO, fixedWidth: CGFloat?) -> some View {
        let v = CineScoring.verdict(for: rev.score, type: title.type)
        let isOwn = rev.userId == appState.user?.userId
        let isFollowing = appState.followingIDs.contains(rev.userId)
        let isCarousel = fixedWidth != nil
        let trimmedComment = rev.comment?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let showReadFull = isCarousel && !trimmedComment.isEmpty && isLongRoomComment(trimmedComment)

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
                        Text(String(rev.userName.prefix(2)).uppercased())
                            .font(.caption2.weight(.black))
                            .foregroundStyle(.white)
                            .frame(width: 36, height: 36)
                            .background(
                                LinearGradient(
                                    colors: [CinemaTheme.indigo, .purple],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                ),
                                in: Circle()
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

            // Single clean verdict pill (no duplicate shortTag prefix)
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

            // Exact plain-text user comment preserving user line breaks (4-line preview in carousel + Read Full Review)
            if !trimmedComment.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text(trimmedComment)
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .lineSpacing(3)
                        .lineLimit(isCarousel ? 4 : nil)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: !isCarousel)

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
        let v = CineScoring.verdict(for: rev.score, type: title.type)
        let isOwn = rev.userId == appState.user?.userId
        let trimmedComment = rev.comment?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""

        return NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // Reviewer & Score Header Card
                    VStack(alignment: .leading, spacing: 14) {
                        HStack(spacing: 12) {
                            Text(String(rev.userName.prefix(2)).uppercased())
                                .font(.subheadline.weight(.black))
                                .foregroundStyle(.white)
                                .frame(width: 46, height: 46)
                                .background(
                                    LinearGradient(
                                        colors: [CinemaTheme.indigo, .purple],
                                        startPoint: .topLeading,
                                        endPoint: .bottomTrailing
                                    ),
                                    in: Circle()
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
                    .padding(16)
                    .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.indigo)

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
            .navigationTitle("\(title.title) — Review")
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

    // MARK: - Rate in The Room Modal Sheet
    private var rateInTheRoomSheet: some View {
        let isCriticUser = appState.user?.isApprovedCritic == true

        return NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if isCriticUser {
                        HStack(spacing: 8) {
                            CriticBadgeView(pill: true)
                            Text("Counts toward Approved Critics")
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

                            if let saved = myReview {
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
                                        ? (myReview != nil ? "Update Critic Review" : "Post Approved Critic Review")
                                        : (myReview != nil ? "Update My Review" : "Post to The Room")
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

                        if myReview != nil {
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
                    ? (myReview != nil ? "Update Your Critic Score?" : "Post Your Critic Score?")
                    : (myReview != nil ? "Update Your Room Score?" : "Post Your Room Score?"),
                isPresented: $showConfirmReviewAlert
            ) {
                Button("Cancel", role: .cancel) {}
                Button(myReview != nil ? "Confirm & Update" : "Confirm & Post") {
                    Task { await submitReview() }
                }
            } message: {
                let chosen = CineScoring.verdict(for: draftScore, type: title.type)
                Text("Rate \"\(title.title)\" \(CineScoring.format(draftScore)) / 5 — \(chosen.message)?")
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
    }

    // MARK: - View All Room Reviews Sheet
    private var allRoomReviewsSheet: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(spacing: 12) {
                    ForEach(audienceReviews) { rev in
                        roomReviewCard(rev, fixedWidth: nil)
                    }
                }
                .padding(16)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle("The Room (\(audienceReviews.count))")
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
        let founderCard = VerdictCardPayload(
            title: title.title,
            slug: title.slug,
            releaseYear: title.releaseYear,
            mediaType: title.type,
            language: title.language,
            posterUrl: title.posterUrl,
            score: title.foundersCutScore,
            verdict: title.foundersCutVerdict,
            sourceLabel: "The Founder's Cut",
            reviewerName: "The Sarvan Brothers",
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
                verdict: CineScoring.verdict(for: mine.score, type: title.type),
                sourceLabel: mine.isApprovedCritic
                    ? "★ Approved Critic • \(mine.userCriticPublication ?? mine.userName)"
                    : "My Verdict",
                reviewerName: mine.userName,
                quote: mine.comment,
                isCriticCard: mine.isApprovedCritic
            )
        }

        shareCardPayload = ShareCardSheetState(primary: founderCard, alternate: myCard)
    }

    private func openPersonalReviewCard(_ rev: RoomReviewDTO) {
        let card = VerdictCardPayload(
            title: title.title,
            slug: title.slug,
            releaseYear: title.releaseYear,
            mediaType: title.type,
            language: title.language,
            posterUrl: title.posterUrl,
            score: rev.score,
            verdict: CineScoring.verdict(for: rev.score, type: title.type),
            sourceLabel: rev.isApprovedCritic
                ? "★ Approved Critic • \(rev.userCriticPublication ?? rev.userName)"
                : "My Verdict",
            reviewerName: rev.userName,
            quote: rev.comment,
            isCriticCard: rev.isApprovedCritic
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
            if let existing = detail.myReview {
                self.draftScore = existing.score
                self.draftComment = existing.comment ?? ""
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

        do {
            let res = try await APIClient.shared.submitReview(
                slug: title.slug,
                score: draftScore,
                comment: draftComment
            )
            self.title = res.title
            appState.broadcastUpdatedTitle(res.title)
            self.myReview = res.review
            self.reviews.removeAll { $0.userId == res.review.userId }
            self.reviews.insert(res.review, at: 0)
            self.reviewMessage = appState.user?.isApprovedCritic == true
                ? "Your score is now live in Approved Critics!"
                : "Your score is now live in The Room!"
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

        do {
            let res = try await APIClient.shared.deleteMyReview(slug: title.slug)
            self.title = res.title
            appState.broadcastUpdatedTitle(res.title)
            if let uid = appState.user?.userId {
                self.reviews.removeAll { $0.userId == uid }
            }
            self.myReview = nil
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
