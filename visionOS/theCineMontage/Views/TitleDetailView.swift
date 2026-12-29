import SwiftUI

/// True visionOS-First 2-Column "Spatial Screening Stage" for Movie & TV Series details.
/// Left column stays permanently anchored with the floating 3D poster, 3-tier scoreboard, and actions;
/// Right stage switches effortlessly between Overview & Cast, full Founder's Cut / Seasons,
/// side-by-side Critics & Room, and More Like This — zero 3,000px vertical iPad scrolling!
struct TitleDetailView: View {
    let initialTitle: PublicTitleDTO

    @Environment(AppState.self) private var appState
    @Environment(\.openWindow) private var openWindow
    @Environment(\.openURL) private var openURL

    enum StageTab: String, CaseIterable, Identifiable {
        case overview = "Overview & Cast"
        case review = "Founder's Cut"
        case community = "Critics & Room"
        case similar = "More Like This"

        var id: String { rawValue }
    }

    struct ShareCardSheetState: Identifiable {
        let id = UUID()
        let primary: VerdictCardPayload
        let alternate: VerdictCardPayload?
    }

    struct SeasonSheetState: Identifiable {
        let id = UUID()
        let index: Int
    }

    @State private var title: PublicTitleDTO
    @State private var reviews: [RoomReviewDTO] = []
    @State private var similarTitles: [PublicTitleDTO] = []
    @State private var myReview: RoomReviewDTO?
    @State private var isLoadingDetails = true
    @State private var activeStage: StageTab = .overview

    // Composer & Sheets
    @State private var draftScore: Double = 3.5
    @State private var draftComment = ""
    @State private var draftExternalUrl = ""
    @State private var selectedReviewSeason: Int = 0
    @State private var activeSeasonFilter: Int? = nil
    @State private var isSavingReview = false
    @State private var reviewMessage: String?
    @State private var reviewError: String?
    @State private var showConfirmReviewAlert = false
    @State private var showRateSheet = false
    @State private var expandedRoomReview: RoomReviewDTO?
    @State private var shareCardPayload: ShareCardSheetState?
    @State private var selectedCastActor: CastDetailDTO?
    @State private var selectedSeasonSheet: SeasonSheetState?
    @State private var reportedReviewIDs: Set<String> = []
    @State private var showReportConfirmation = false
    @State private var nextSelectedTitle: PublicTitleDTO?
    @State private var selectedMemberId: String?

    init(initialTitle: PublicTitleDTO) {
        self.initialTitle = initialTitle
        _title = State(initialValue: initialTitle)
    }

    private var inWatchlist: Bool { appState.watchlistIDs.contains(title.id) }
    private var isNotifying: Bool { appState.notifyingIDs.contains(title.id) }
    private var diaryEntry: DiaryEntrySummaryDTO? { appState.diaryByTitleID[title.id] }
    private var isMultiSeasonTV: Bool { title.isMultiSeasonSeries }

    private var reviewTabTitle: String {
        (title.type == .tvSeries && !title.seasonsList.isEmpty) ? "Seasons & Review" : "Founder's Cut"
    }

    private var releasedSeasonNumbers: [Int] {
        title.seasonsList.filter { !$0.isUpcomingSeason }.map(\.seasonNumber).sorted()
    }

    private var reviewableSeasonNumbers: [Int] {
        let isCritic = appState.user?.isApprovedCritic == true
        let list = isCritic ? title.seasonsList : title.seasonsList.filter { !$0.isUpcomingSeason }
        return list.map(\.seasonNumber).sorted()
    }

    private var defaultReviewSeasonNumber: Int {
        guard isMultiSeasonTV else { return 0 }
        if let latest = releasedSeasonNumbers.last { return latest }
        return reviewableSeasonNumbers.last ?? 0
    }

    private var visibleReviews: [RoomReviewDTO] {
        reviews.filter { !appState.blockedIDs.contains($0.userId) }
    }

    private var criticReviews: [RoomReviewDTO] {
        visibleReviews.filter { $0.isApprovedCritic }
    }

    private var audienceReviews: [RoomReviewDTO] {
        visibleReviews.filter { !$0.isApprovedCritic }
    }

    private var myReviewsList: [RoomReviewDTO] {
        guard let uid = appState.user?.userId else { return [] }
        return reviews.filter { $0.userId == uid }
    }

    private func myReview(forSeason seasonNum: Int) -> RoomReviewDTO? {
        myReviewsList.first { $0.seasonNum == seasonNum }
    }

    private var activeDraftReview: RoomReviewDTO? {
        myReview(forSeason: selectedReviewSeason)
    }

    private var displayedCriticReviews: [RoomReviewDTO] {
        guard isMultiSeasonTV, let filter = activeSeasonFilter else { return criticReviews }
        return criticReviews.filter { $0.seasonNum == filter }
    }

    private var displayedAudienceReviews: [RoomReviewDTO] {
        guard isMultiSeasonTV, let filter = activeSeasonFilter else { return audienceReviews }
        return audienceReviews.filter { $0.seasonNum == filter }
    }

    private var cinemaTrailerPayload: SpatialTrailerPayload? {
        guard let key = title.cleanTrailerKey else { return nil }
        return SpatialTrailerPayload(
            trailerKey: key,
            title: title.title,
            slug: title.slug,
            foundersCutScore: title.foundersCutScore,
            foundersCutTag: title.foundersCutVerdict.shortTag,
            criticScore: title.criticScore,
            roomScore: title.roomScore,
            isUpcoming: title.isUpcomingRelease
        )
    }

    private var wallPosterPayload: SpatialPosterPayload {
        SpatialPosterPayload(
            slug: title.slug,
            title: title.title,
            posterUrl: title.posterUrl,
            releaseYear: title.releaseYear,
            foundersCutScore: title.foundersCutScore,
            foundersCutTag: title.foundersCutVerdict.shortTag,
            criticScore: title.criticScore,
            roomScore: title.roomScore,
            isUpcoming: title.isUpcomingRelease
        )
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
            draftExternalUrl = existing.externalReviewUrl ?? ""
        } else {
            draftScore = 3.5
            draftComment = ""
            draftExternalUrl = ""
        }
        reviewError = nil
        reviewMessage = nil
        showRateSheet = true
    }

    var body: some View {
        ZStack {
            // Full-bleed living cinema atmosphere constrained strictly via Color.clear.overlay
            // so scaledToFill() never expands the ZStack past the window edges, while preserving
            // Apple Vision Pro's crisp translucent frosted glass aesthetic!
            Color.clear
                .overlay {
                    CachedAsyncImage(urlString: title.backdropUrl ?? title.posterUrl, maxPixelSize: 1280) {
                        Color.clear
                    }
                    .scaledToFill()
                    .blur(radius: 48)
                    .opacity(appState.theme == .light ? 0.14 : 0.22)
                }
                .clipped()
                .overlay {
                    if appState.theme == .light {
                        CinemaTheme.background
                    } else {
                        LinearGradient(
                            colors: [
                                Color.black.opacity(0.14),
                                Color.black.opacity(0.28),
                                Color.black.opacity(0.42)
                            ],
                            startPoint: .topLeading,
                            endPoint: .bottomTrailing
                        )
                    }
                }
                .ignoresSafeArea()

            // True 2-Column Spatial Screening Stage
            HStack(alignment: .top, spacing: 26) {
                // LEFT ANCHORED COLUMN: Floating 3D Poster + 3-Pillar Scoreboard + Actions
                ScrollView(.vertical, showsIndicators: false) {
                    leftAnchoredColumn
                        .padding(.bottom, 24)
                }
                .frame(width: 376)

                // Subtle vertical spatial divider
                Rectangle()
                    .fill(CinemaTheme.subtleBorder)
                    .frame(width: 1)
                    .padding(.vertical, 8)

                // RIGHT INTERACTIVE STAGE: Segmented Switcher + Dedicated Stage Content
                VStack(alignment: .leading, spacing: 18) {
                    spatialStageSwitcher

                    ScrollView(.vertical, showsIndicators: false) {
                        Group {
                            switch activeStage {
                            case .overview:
                                overviewAndCastStage
                            case .review:
                                foundersAndSeasonsStage
                            case .community:
                                criticsAndRoomSplitStage
                            case .similar:
                                moreLikeThisStage
                            }
                        }
                        .padding(.bottom, 28)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            }
            .padding(.horizontal, 28)
            .padding(.top, 14)
        }
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                ScreeningDimToggleButton(compact: true)

                Button {
                    openWindow(id: "wall-poster", value: wallPosterPayload)
                } label: {
                    Image(systemName: "photo.artframe")
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
                .accessibilityLabel("Hang Wall Poster")

                Button {
                    openWindow(id: "title-window", value: title.slug)
                } label: {
                    Image(systemName: "macwindow.badge.plus")
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
                .accessibilityLabel("Pop Out Side-by-Side Window")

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
                            openHeroShareCard()
                        } label: {
                            Label("Share HD Verdict Card", systemImage: "photo.on.rectangle.angled")
                        }
                    }
                } label: {
                    Image(systemName: "square.and.arrow.up")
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
        .sheet(item: $shareCardPayload) { state in
            ShareVerdictCardSheet(primary: state.primary, alternate: state.alternate)
        }
        .background {
            Color.clear.sheet(item: $selectedCastActor) { actor in
                CastActorProfileSheet(
                    actor: actor,
                    titleName: title.title,
                    titleSlug: title.slug,
                    releaseDate: title.releaseDate,
                    releaseYear: title.releaseYear,
                    onSelectTitle: { next in
                        selectedCastActor = nil
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                            nextSelectedTitle = next
                        }
                    }
                )
                .spatialSheetSize(width: 820, height: 760)
            }
        }
        .background {
            Color.clear.sheet(item: $selectedSeasonSheet) { state in
                SeasonReviewReaderSheet(
                    seriesTitle: title.title,
                    seriesPosterUrl: title.posterUrl,
                    seasons: title.seasonsList,
                    activeIndex: state.index,
                    onRateSeason: { seasonNum in
                        selectedSeasonSheet = nil
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                            openRateSheet(forSeason: seasonNum)
                        }
                    }
                )
                .spatialSheetSize(width: 860, height: 780)
            }
        }
        .background {
            Color.clear.sheet(isPresented: $showRateSheet) {
                rateSheetView
                    .spatialSheetSize(width: 680, height: 760)
            }
        }
        .background {
            Color.clear.sheet(item: $expandedRoomReview) { review in
                expandedReviewSheet(review)
                    .spatialSheetSize(width: 680, height: 680)
            }
        }
        .alert("Report Submitted", isPresented: $showReportConfirmation) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Thanks for helping keep The Room constructive and spoiler-safe.")
        }
        .task(id: initialTitle.slug) {
            await loadFullDetails()
        }
    }

    // MARK: - LEFT ANCHORED COLUMN
    private var leftAnchoredColumn: some View {
        VStack(alignment: .leading, spacing: 16) {
            // Top Poster + Identity Row
            HStack(alignment: .bottom, spacing: 16) {
                CachedAsyncImage(urlString: title.posterUrl, maxPixelSize: 640) {
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .fill(CinemaTheme.heroSurface)
                }
                .frame(width: 148, height: 222)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .strokeBorder(
                            title.foundersCutVerdict.tier == .premium
                                ? CinemaTheme.emeraldText.opacity(0.6)
                                : Color.white.opacity(0.24),
                            lineWidth: 1.2
                        )
                )
                .shadow(color: .black.opacity(0.65), radius: 18, y: 10)
                // True 3D Z-depth lift in front of the glass window
                .offset(z: 26)

                VStack(alignment: .leading, spacing: 7) {
                    HStack(spacing: 6) {
                        Text(title.type.displayName.uppercased())
                            .font(.system(size: 10, weight: .black))
                            .foregroundStyle(CinemaTheme.goldText)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(CinemaTheme.gold.opacity(0.22), in: Capsule())

                        if let cert = title.certification, !cert.isEmpty {
                            Text(cert)
                                .font(.system(size: 10, weight: .black))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 3.5)
                                .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 6))
                        }
                    }

                    Text(title.title)
                        .font(.title2.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .fixedSize(horizontal: false, vertical: true)

                    Text([title.formattedReleaseBadge, title.runtime, title.language].compactMap { $0 }.joined(separator: " • "))
                        .font(.caption.weight(.medium))
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .fixedSize(horizontal: false, vertical: true)

                    if let dir = title.directorOrCreator, !dir.isEmpty {
                        Text("\(title.type == .tvSeries ? "Creator" : "Director"): \(dir)")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(CinemaTheme.textMuted)
                            .lineLimit(2)
                    }
                }
            }

            if let tagline = title.tagline, !tagline.isEmpty {
                Text("“\(tagline)”")
                    .font(.caption.italic().weight(.semibold))
                    .foregroundStyle(CinemaTheme.goldText)
                    .fixedSize(horizontal: false, vertical: true)
            }

            // 3-Pillar Spatial Scoreboard OR Coming Soon Countdown
            if title.isUpcomingRelease {
                upcomingAnchoredCard
            } else {
                threePillarAnchoredScoreboard
            }

            // Primary Spatial Action Buttons
            VStack(spacing: 10) {
                if let payload = cinemaTrailerPayload {
                    Button {
                        openWindow(id: "cinema-trailer", value: payload)
                    } label: {
                        Label("Play in Cinema Screen (16:9)", systemImage: "play.rectangle.fill")
                            .font(.subheadline.weight(.black))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 4)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(CinemaTheme.gold)
                    .foregroundStyle(.black)
                }

                HStack(spacing: 10) {
                    if !title.isUpcomingRelease || appState.user?.isApprovedCritic == true {
                        Button {
                            openRateSheet()
                        } label: {
                            Label(
                                myReview == nil ? "Rate" : "Edit Rating",
                                systemImage: "star.bubble.fill"
                            )
                            .font(.caption.weight(.bold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 3)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(appState.user?.isApprovedCritic == true ? CinemaTheme.purpleAccent : CinemaTheme.indigo)
                    }

                    Button {
                        Task { _ = await appState.toggleWatchlist(for: title) }
                    } label: {
                        Label(
                            inWatchlist ? "Saved" : "Watchlist",
                            systemImage: inWatchlist ? "bookmark.fill" : "bookmark"
                        )
                        .font(.caption.weight(.bold))
                        .foregroundStyle(inWatchlist ? CinemaTheme.goldText : CinemaTheme.textPrimary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 3)
                    }
                    .buttonStyle(.bordered)
                }

                if !title.isUpcomingRelease {
                    HStack(spacing: 10) {
                        Menu {
                            Button {
                                Task { _ = await appState.logDiary(titleId: title.id, venue: .imax) }
                            } label: {
                                Label("IMAX / Dolby", systemImage: "sparkles.tv.fill")
                            }
                            Button {
                                Task { _ = await appState.logDiary(titleId: title.id, venue: .theater) }
                            } label: {
                                Label("Watched in Theater", systemImage: "ticket.fill")
                            }
                            Button {
                                Task { _ = await appState.logDiary(titleId: title.id, venue: .couch) }
                            } label: {
                                Label("Watched on Couch / Home", systemImage: "tv.fill")
                            }
                            if diaryEntry != nil {
                                Divider()
                                Button(role: .destructive) {
                                    Task { await appState.removeDiary(titleId: title.id) }
                                } label: {
                                    Label("Remove from Diary", systemImage: "trash")
                                }
                            }
                        } label: {
                            Label(
                                diaryEntry.map { "Logged (\($0.venue.shortLabel))" } ?? "Log Watch",
                                systemImage: diaryEntry != nil ? "checkmark.circle.fill" : "book.pages"
                            )
                            .font(.caption.weight(.bold))
                            .foregroundStyle(diaryEntry != nil ? CinemaTheme.emeraldText : CinemaTheme.textPrimary)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 3)
                        }
                        .buttonStyle(.bordered)

                        Button {
                            openHeroShareCard()
                        } label: {
                            Label("Verdict Card", systemImage: "photo.on.rectangle.angled")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 3)
                        }
                        .buttonStyle(.bordered)
                    }
                }
            }

            // Compact Where to Watch Strip
            if !title.watchProvidersList.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("WHERE TO WATCH")
                        .font(.system(size: 10, weight: .heavy))
                        .foregroundStyle(CinemaTheme.textMuted)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(title.watchProvidersList.prefix(6)) { provider in
                                HStack(spacing: 6) {
                                    if provider.isTheater {
                                        Image(systemName: "ticket.fill")
                                            .font(.caption2)
                                            .foregroundStyle(CinemaTheme.goldText)
                                    } else if let logo = provider.logoUrl {
                                        CachedAsyncImage(urlString: logo, maxPixelSize: 80) {
                                            RoundedRectangle(cornerRadius: 4).fill(CinemaTheme.elevated)
                                        }
                                        .frame(width: 18, height: 18)
                                        .clipShape(RoundedRectangle(cornerRadius: 4))
                                    }
                                    Text(provider.name)
                                        .font(.caption2.weight(.bold))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 10))
                            }
                        }
                    }
                    if let digitalDate = title.formattedDigitalReleaseDate {
                        Label("Digital / OTT: \(digitalDate)", systemImage: "sparkles.tv")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(CinemaTheme.skyBadge)
                    }
                }
                .padding(14)
                .cinemaCard(cornerRadius: 16)
            }
        }
    }

    private var threePillarAnchoredScoreboard: some View {
        let fcTier = title.foundersCutVerdict.tier
        return VStack(spacing: 10) {
            HStack(spacing: 10) {
                scoreTile(
                    label: "FOUNDER",
                    icon: "rosette",
                    score: CineScoring.format(title.foundersCutScore),
                    showOutOfFive: true,
                    sub: isMultiSeasonTV ? "Overall" : "Official",
                    fill: fcTier.scoreBadgeFill,
                    text: fcTier.scoreBadgeText,
                    accent: CinemaTheme.goldText
                ) {
                    withAnimation { activeStage = .review }
                }

                scoreTile(
                    label: "CRITICS",
                    icon: "star.fill",
                    score: title.criticScore.map(CineScoring.format) ?? "—",
                    showOutOfFive: title.criticScore != nil,
                    sub: title.criticCount > 0 ? "\(title.criticCount) ★" : "None yet",
                    fill: title.criticVerdict?.tier.scoreBadgeFill ?? CinemaTheme.purpleAccent.opacity(0.22),
                    text: title.criticVerdict?.tier.scoreBadgeText ?? CinemaTheme.textPrimary,
                    accent: CinemaTheme.purpleAccent
                ) {
                    withAnimation { activeStage = .community }
                }

                scoreTile(
                    label: "THE ROOM",
                    icon: "person.2.fill",
                    score: title.roomScore.map(CineScoring.format) ?? "—",
                    showOutOfFive: title.roomScore != nil,
                    sub: title.roomReviewCount > 0 ? "\(title.roomReviewCount) \(title.roomReviewCount == 1 ? "vote" : "votes")" : "Be first",
                    fill: title.roomVerdict?.tier.scoreBadgeFill ?? CinemaTheme.indigo.opacity(0.22),
                    text: title.roomVerdict?.tier.scoreBadgeText ?? CinemaTheme.textPrimary,
                    accent: CinemaTheme.indigo
                ) {
                    withAnimation { activeStage = .community }
                }
            }
            .offset(z: 14)

            Text(title.foundersCutVerdict.message)
                .font(.caption.weight(.bold))
                .foregroundStyle(fcTier.badgeForeground)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(fcTier.badgeBackground, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(fcTier.badgeBorder, lineWidth: 1)
                )
        }
        .padding(14)
        .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.gold.opacity(0.45))
    }

    private func scoreTile(
        label: String,
        icon: String,
        score: String,
        showOutOfFive: Bool,
        sub: String,
        fill: Color,
        text: Color,
        accent: Color,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            VStack(spacing: 6) {
                HStack(spacing: 4) {
                    Image(systemName: icon)
                        .font(.system(size: 9.5, weight: .bold))
                        .foregroundStyle(accent)
                    Text(label)
                        .font(.system(size: 9.5, weight: .black))
                        .foregroundStyle(accent)
                }
                HStack(alignment: .firstTextBaseline, spacing: 1.5) {
                    Text(score)
                        .font(.title3.weight(.black).monospacedDigit())
                    if showOutOfFive {
                        Text("/5")
                            .font(.caption2.weight(.bold))
                            .opacity(0.78)
                    }
                }
                .foregroundStyle(text)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 7)
                .background(fill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                Text(sub)
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(CinemaTheme.textMuted)
                    .lineLimit(1)
            }
            .padding(8)
            .frame(maxWidth: .infinity)
            .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 13, style: .continuous))
        }
        .buttonStyle(.plain)
        .hoverEffect(.highlight)
    }

    private var upcomingAnchoredCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label(title.countdownBadge, systemImage: "clock.badge.exclamationmark.fill")
                    .font(.subheadline.weight(.black))
                    .foregroundStyle(CinemaTheme.goldText)
                Spacer()
                if title.criticCount > 0, let cs = title.criticScore {
                    Label("\(CineScoring.format(cs)) Early Critics", systemImage: "star.fill")
                        .font(.caption2.weight(.black))
                        .foregroundStyle(CinemaTheme.purpleAccent)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(CinemaTheme.purpleAccent.opacity(0.20), in: Capsule())
                }
            }
            Text("The Founder's Cut & The Room unlock on release day. Tap Notify Me for an instant alert.")
                .font(.caption)
                .foregroundStyle(CinemaTheme.textSecondary)

            Button {
                Task {
                    if let res = await appState.toggleNotify(for: title) {
                        _ = res
                    }
                }
            } label: {
                Label(
                    isNotifying ? "Notification Set ✓" : "Notify Me on Release",
                    systemImage: isNotifying ? "bell.badge.fill" : "bell"
                )
                .font(.subheadline.weight(.black))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 4)
            }
            .buttonStyle(.borderedProminent)
            .tint(CinemaTheme.gold)
            .foregroundStyle(.black)
        }
        .padding(14)
        .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.gold)
    }

    // MARK: - RIGHT STAGE SWITCHER
    private var spatialStageSwitcher: some View {
        HStack(spacing: 8) {
            stageTabButton(.overview, label: "Overview & Cast", icon: "sparkles.tv")
            stageTabButton(.review, label: reviewTabTitle, icon: "rosette")
            stageTabButton(
                .community,
                label: "Critics & Room (\(criticReviews.count + audienceReviews.count))",
                icon: "person.2.fill"
            )
            if !similarTitles.isEmpty {
                stageTabButton(.similar, label: "More Like This", icon: "square.grid.2x2.fill")
            }
            Spacer()
        }
        .padding(6)
        .background(.ultraThinMaterial, in: Capsule())
        .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1))
    }

    private func stageTabButton(_ tab: StageTab, label: String, icon: String) -> some View {
        let active = activeStage == tab
        return Button {
            withAnimation(.easeInOut(duration: 0.22)) {
                activeStage = tab
            }
        } label: {
            Label(label, systemImage: icon)
                .font(.caption.weight(active ? .black : .semibold))
                .foregroundStyle(active ? .black : CinemaTheme.textPrimary)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(active ? CinemaTheme.gold : Color.clear, in: Capsule())
        }
        .buttonStyle(.plain)
        .hoverEffect(.highlight)
    }

    // MARK: - STAGE 1: OVERVIEW & CAST
    private var overviewAndCastStage: some View {
        VStack(alignment: .leading, spacing: 20) {
            // Synopsis + Facts
            VStack(alignment: .leading, spacing: 12) {
                Text("Synopsis")
                    .font(.headline.weight(.heavy))
                    .foregroundStyle(CinemaTheme.textPrimary)
                Text(title.intro)
                    .font(.body)
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .lineSpacing(4)

                if !title.genres.isEmpty {
                    HStack(spacing: 8) {
                        ForEach(title.genres, id: \.self) { genre in
                            Text(genre)
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(CinemaTheme.subtleFill, in: Capsule())
                        }
                    }
                }

                // Compact Horizontal Facts Grid
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 10)], spacing: 10) {
                    factPill("Release", title.formattedFullReleaseDate)
                    if let net = title.networkOrStudio, !net.isEmpty {
                        factPill(title.type == .tvSeries ? "Network" : "Studio", net)
                    }
                    if let status = title.status, !status.isEmpty {
                        factPill("Status", status)
                    }
                    if let b = title.budget, b > 0 {
                        factPill("Budget", formatUSD(b))
                    }
                    if let r = title.revenue, r > 0 {
                        factPill("Box Office", formatUSD(r))
                    }
                }
            }
            .padding(20)
            .cinemaCard(cornerRadius: 22)

            // Official Trailer Preview Card (Opens 16:9 Cinema Screen!)
            if let trailerKey = title.cleanTrailerKey {
                TrailerPlayerView(
                    trailerKey: trailerKey,
                    title: title.title,
                    backdropUrl: title.backdropUrl,
                    cinemaPayload: cinemaTrailerPayload
                )
                .padding(20)
                .cinemaCard(cornerRadius: 22)
            }

            // Interactive 3-Column Top Billed Cast Grid
            if !title.castDetails.isEmpty {
                VStack(alignment: .leading, spacing: 14) {
                    HStack {
                        Text("Top Billed Cast")
                            .font(.headline.weight(.heavy))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        Spacer()
                        Text("Tap any actor for age, bio & filmography")
                            .font(.caption)
                            .foregroundStyle(CinemaTheme.textMuted)
                    }

                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 220), spacing: 12)], spacing: 12) {
                        ForEach(title.castDetails.prefix(12)) { actor in
                            Button {
                                selectedCastActor = actor
                            } label: {
                                HStack(spacing: 12) {
                                    CachedAsyncImage(urlString: actor.profileUrl, maxPixelSize: 200) {
                                        Circle()
                                            .fill(CinemaTheme.elevated)
                                            .overlay(
                                                Text(actor.initials)
                                                    .font(.caption.weight(.bold))
                                                    .foregroundStyle(CinemaTheme.goldText)
                                            )
                                    }
                                    .frame(width: 52, height: 52)
                                    .clipShape(Circle())

                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(actor.name)
                                            .font(.subheadline.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                            .lineLimit(1)
                                        if let role = actor.character, !role.isEmpty {
                                            Text(role)
                                                .font(.caption)
                                                .foregroundStyle(CinemaTheme.textMuted)
                                                .lineLimit(1)
                                        }
                                    }
                                    Spacer(minLength: 0)
                                }
                                .padding(10)
                                .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.9)
                                )
                            }
                            .buttonStyle(.plain)
                            .hoverEffect(.lift)
                        }
                    }
                }
                .padding(20)
                .cinemaCard(cornerRadius: 22)
            }
        }
    }

    private func factPill(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(label.uppercased())
                .font(.system(size: 9.5, weight: .heavy))
                .foregroundStyle(CinemaTheme.textMuted)
            Text(value)
                .font(.caption.weight(.bold))
                .foregroundStyle(CinemaTheme.textPrimary)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }

    // MARK: - STAGE 2: FULL FOUNDER'S CUT ESSAY & PER-SEASON GUIDE
    private var foundersAndSeasonsStage: some View {
        VStack(alignment: .leading, spacing: 20) {
            if title.isUpcomingRelease {
                VStack(spacing: 10) {
                    Image(systemName: "clock.badge.checkmark")
                        .font(.largeTitle)
                        .foregroundStyle(CinemaTheme.goldText)
                    Text("The Founder's Cut drops on release day")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("Tap Notify Me on the left column and we'll alert you the moment our verdict is live.")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textSecondary)
                }
                .frame(maxWidth: .infinity)
                .padding(36)
                .cinemaCard(cornerRadius: 22)
            } else if let raw = title.foundersCutReview?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty {
                let parsed = ParsedEditorialReview.parse(raw)
                let fcTier = title.foundersCutVerdict.tier

                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 12) {
                        CachedAsyncImage(
                            urlString: "https://thecinemontage.com/images/founders-sarvan-brothers.jpg",
                            maxPixelSize: 200
                        ) {
                            Text("SB")
                                .font(.caption.weight(.black))
                                .foregroundStyle(.black)
                                .frame(width: 40, height: 40)
                                .background(CinemaTheme.gold, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                        }
                        .frame(width: 40, height: 40)
                        .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 11, style: .continuous)
                                .strokeBorder(CinemaTheme.gold.opacity(0.55), lineWidth: 1)
                        )

                        VStack(alignment: .leading, spacing: 2) {
                            Label(
                                isMultiSeasonTV ? "THE FOUNDER'S CUT · OVERALL SERIES VERDICT" : "THE FOUNDER'S CUT · OFFICIAL REVIEW",
                                systemImage: "rosette"
                            )
                            .font(.caption.weight(.black))
                            .foregroundStyle(CinemaTheme.goldText)
                            Text("The Sarvan Brothers")
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(CinemaTheme.textMuted)
                        }
                        Spacer()
                        Button {
                            openHeroShareCard()
                        } label: {
                            Label("Share Verdict Card", systemImage: "square.and.arrow.up")
                                .font(.caption.weight(.bold))
                        }
                        .buttonStyle(.bordered)
                    }

                    if let headline = parsed.headline, !headline.isEmpty {
                        Text(headline)
                            .font(.title2.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    if let deck = parsed.deck, !deck.isEmpty {
                        Text(deck)
                            .font(.callout.weight(.medium))
                            .foregroundStyle(CinemaTheme.textSecondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    Divider().overlay(CinemaTheme.subtleBorder)

                    ForEach(Array(parsed.bodyParagraphs.enumerated()), id: \.offset) { _, para in
                        Text(para)
                            .font(.body)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .lineSpacing(5)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    if parsed.whatWorks != nil || parsed.whatDoesnt != nil {
                        HStack(alignment: .top, spacing: 14) {
                            if let works = parsed.whatWorks, !works.isEmpty {
                                VStack(alignment: .leading, spacing: 6) {
                                    Label("WHAT WORKS", systemImage: "checkmark.circle.fill")
                                        .font(.caption2.weight(.black))
                                        .foregroundStyle(CinemaTheme.emeraldText)
                                    Text(works)
                                        .font(.caption)
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                        .lineSpacing(3)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(14)
                                .background(CinemaTheme.emeraldText.opacity(0.12), in: RoundedRectangle(cornerRadius: 16))
                                .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(CinemaTheme.emeraldText.opacity(0.35), lineWidth: 1))
                            }

                            if let doesnt = parsed.whatDoesnt, !doesnt.isEmpty {
                                VStack(alignment: .leading, spacing: 6) {
                                    Label("WHAT DOESN'T", systemImage: "exclamationmark.triangle.fill")
                                        .font(.caption2.weight(.black))
                                        .foregroundStyle(CinemaTheme.dangerText)
                                    Text(doesnt)
                                        .font(.caption)
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                        .lineSpacing(3)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(14)
                                .background(CinemaTheme.dangerFill, in: RoundedRectangle(cornerRadius: 16))
                                .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(CinemaTheme.dangerBorder, lineWidth: 1))
                            }
                        }
                    }

                    // Final Verdict Strip
                    let call = ParsedEditorialReview.safeFinalCall(
                        rawFinalCall: parsed.finalCall,
                        liveVerdictMessage: title.foundersCutVerdict.message
                    )
                    HStack(spacing: 12) {
                        Text("\(CineScoring.format(title.foundersCutScore)) / 5")
                            .font(.headline.weight(.black).monospacedDigit())
                            .foregroundStyle(fcTier.scoreBadgeText)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(fcTier.scoreBadgeFill, in: RoundedRectangle(cornerRadius: 10))
                        Text(call)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(14)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(fcTier.badgeBackground, in: RoundedRectangle(cornerRadius: 16))
                    .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(fcTier.badgeBorder, lineWidth: 1))
                }
                .padding(24)
                .cinemaCard(cornerRadius: 24, accentBorder: CinemaTheme.gold.opacity(0.45))
            }

            // Per-Season Guide Grid (TV Series)
            if title.type == .tvSeries && !title.seasonsList.isEmpty {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Season-by-Season Verdicts (\(title.seasonsList.count))")
                        .font(.headline.weight(.heavy))
                        .foregroundStyle(CinemaTheme.textPrimary)

                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 270), spacing: 14)], spacing: 14) {
                        ForEach(Array(title.seasonsList.enumerated()), id: \.element.id) { idx, season in
                            Button {
                                selectedSeasonSheet = SeasonSheetState(index: idx)
                            } label: {
                                HStack(spacing: 14) {
                                    CachedAsyncImage(urlString: season.posterUrl ?? title.posterUrl, maxPixelSize: 300) {
                                        RoundedRectangle(cornerRadius: 10).fill(CinemaTheme.elevated)
                                    }
                                    .frame(width: 66, height: 98)
                                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

                                    VStack(alignment: .leading, spacing: 6) {
                                        Text(season.name.isEmpty ? "Season \(season.seasonNumber)" : season.name)
                                            .font(.subheadline.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                            .lineLimit(1)

                                        Text([
                                            season.episodeCount.map { "\($0) eps" },
                                            season.formattedMonthYear
                                        ].compactMap { $0 }.joined(separator: " • "))
                                        .font(.caption2)
                                        .foregroundStyle(CinemaTheme.textMuted)

                                        if season.isUpcomingSeason {
                                            Text("Coming Soon")
                                                .font(.caption2.weight(.bold))
                                                .foregroundStyle(CinemaTheme.goldText)
                                                .padding(.horizontal, 8)
                                                .padding(.vertical, 3)
                                                .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
                                        } else {
                                            HStack(spacing: 6) {
                                                if let s = season.score {
                                                    seasonMiniScore("rosette", CineScoring.format(s), CinemaTheme.goldText)
                                                }
                                                seasonMiniScore("star.fill", season.calibratedCriticScore.map(CineScoring.format) ?? "—", CinemaTheme.purpleAccent)
                                                seasonMiniScore("person.2.fill", season.calibratedRoomScore.map(CineScoring.format) ?? "—", CinemaTheme.indigo)
                                            }
                                        }

                                        Text("Read Season Review →")
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(CinemaTheme.goldText)
                                    }
                                    Spacer(minLength: 0)
                                }
                                .padding(12)
                                .cinemaCard(cornerRadius: 18)
                            }
                            .buttonStyle(.plain)
                            .hoverEffect(.lift)
                        }
                    }
                }
            }
        }
    }

    private func seasonMiniScore(_ icon: String, _ text: String, _ accent: Color) -> some View {
        HStack(spacing: 3) {
            Image(systemName: icon)
                .font(.system(size: 9, weight: .bold))
                .foregroundStyle(accent)
            Text(text)
                .font(.caption2.weight(.black).monospacedDigit())
                .foregroundStyle(CinemaTheme.textPrimary)
        }
        .padding(.horizontal, 7)
        .padding(.vertical, 3.5)
        .background(accent.opacity(0.16), in: Capsule())
    }

    // MARK: - STAGE 3: SIDE-BY-SIDE CRITICS & ROOM (ZERO WASTED SPACE!)
    private var criticsAndRoomSplitStage: some View {
        VStack(alignment: .leading, spacing: 16) {
            if isMultiSeasonTV && (!criticReviews.isEmpty || !audienceReviews.isEmpty) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        seasonFilterChip("All Seasons", active: activeSeasonFilter == nil) {
                            activeSeasonFilter = nil
                        }
                        seasonFilterChip("Overall Series", active: activeSeasonFilter == 0) {
                            activeSeasonFilter = 0
                        }
                        ForEach(releasedSeasonNumbers, id: \.self) { sNum in
                            seasonFilterChip("Season \(sNum)", active: activeSeasonFilter == sNum) {
                                activeSeasonFilter = sNum
                            }
                        }
                    }
                }
            }

            // True Side-by-Side 2-Column Community Split!
            HStack(alignment: .top, spacing: 18) {
                // LEFT: Approved Critics (★)
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        Label("Approved Critics (\(displayedCriticReviews.count))", systemImage: "star.fill")
                            .font(.headline.weight(.heavy))
                            .foregroundStyle(CinemaTheme.purpleAccent)
                        Spacer()
                        if appState.user?.isApprovedCritic == true {
                            Button("+ Critic Review") { openRateSheet() }
                                .buttonStyle(.borderedProminent)
                                .tint(CinemaTheme.purpleAccent)
                                .controlSize(.small)
                        }
                    }

                    if displayedCriticReviews.isEmpty {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("No Approved Critic reviews yet")
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                            Text("Independent critics stay completely isolated from audience scores and unlock early for press screenings.")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textSecondary)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(18)
                        .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.purpleAccent.opacity(0.45))
                    } else {
                        ForEach(displayedCriticReviews) { review in
                            reviewCard(review, isCritic: true)
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .topLeading)

                // RIGHT: The Room (Verified Community)
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        Label("The Room (\(displayedAudienceReviews.count))", systemImage: "person.2.fill")
                            .font(.headline.weight(.heavy))
                            .foregroundStyle(CinemaTheme.indigo)
                        Spacer()
                        if !title.isUpcomingRelease {
                            Button(myReview == nil ? "+ Rate in The Room" : "Edit My Rating") {
                                openRateSheet()
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(CinemaTheme.gold)
                            .foregroundStyle(.black)
                            .controlSize(.small)
                        }
                    }

                    if title.isUpcomingRelease {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("The Room opens on release day")
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                            Text("Community ratings unlock once \(title.title) premieres so scores reflect real viewings.")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textSecondary)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(18)
                        .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.indigo.opacity(0.4))
                    } else if displayedAudienceReviews.isEmpty {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Be the first to rate in The Room")
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                            Text("Share your 0–5 watch verdict with the community.")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textSecondary)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(18)
                        .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.indigo.opacity(0.4))
                    } else {
                        ForEach(displayedAudienceReviews) { review in
                            reviewCard(review, isCritic: false)
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .topLeading)
            }
        }
    }

    private func seasonFilterChip(_ text: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(text)
                .font(.caption.weight(active ? .black : .semibold))
                .foregroundStyle(active ? .black : CinemaTheme.textPrimary)
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(active ? CinemaTheme.gold : CinemaTheme.subtleFill, in: Capsule())
        }
        .buttonStyle(.plain)
        .hoverEffect(.highlight)
    }

    private func reviewCard(_ review: RoomReviewDTO, isCritic: Bool) -> some View {
        let verdict = CineScoring.verdict(for: review.score, type: title.type)
        let accent = isCritic ? CinemaTheme.purpleAccent : CinemaTheme.indigo
        let isOwn = review.userId == appState.user?.userId

        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Button {
                    selectedMemberId = review.userId
                } label: {
                    HStack(spacing: 10) {
                        UserAvatarView(
                            name: review.userName,
                            avatarURL: review.resolvedAvatarURL,
                            size: 36,
                            isCritic: isCritic
                        )
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 5) {
                                Text(review.userName)
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                                    .lineLimit(1)
                                if isCritic {
                                    CriticBadgeView(size: 11)
                                } else if review.isVerifiedMember {
                                    VerifiedBadgeView(size: 11)
                                }
                            }
                            if isCritic, let pub = review.userCriticPublication, !pub.isEmpty {
                                Text(pub)
                                    .font(.caption2.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.goldText)
                                    .lineLimit(1)
                            } else {
                                Text(review.relativeTime)
                                    .font(.caption2)
                                    .foregroundStyle(CinemaTheme.textMuted)
                            }
                        }
                    }
                }
                .buttonStyle(.plain)

                Spacer()

                Text("\(CineScoring.format(review.score)) / 5")
                    .font(.caption.weight(.black).monospacedDigit())
                    .foregroundStyle(verdict.tier.scoreBadgeText)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(verdict.tier.scoreBadgeFill, in: Capsule())

                if !isOwn {
                    Menu {
                        Button {
                            selectedMemberId = review.userId
                        } label: {
                            Label("View Profile", systemImage: "person.crop.circle")
                        }
                        Button(role: .destructive) {
                            reportedReviewIDs.insert(review.id)
                            showReportConfirmation = true
                        } label: {
                            Label(
                                reportedReviewIDs.contains(review.id) ? "Reported" : "Report Review",
                                systemImage: "flag"
                            )
                        }
                        if appState.user != nil {
                            Button(role: .destructive) {
                                Task { _ = await appState.blockUser(memberId: review.userId) }
                            } label: {
                                Label("Block \(review.userName)", systemImage: "hand.raised.slash")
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

            if isMultiSeasonTV && review.seasonNum > 0 {
                Text(seasonBadgeLabel(review.seasonNum))
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(CinemaTheme.goldText)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
            }

            if let comment = review.comment?.trimmingCharacters(in: .whitespacesAndNewlines), !comment.isEmpty {
                Text(comment)
                    .font(.callout)
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .lineLimit(4)
                    .lineSpacing(3)
            }

            if isCritic, let extURL = review.resolvedExternalReviewURL {
                let outletLabel = (review.userCriticPublication?.isEmpty == false ? review.userCriticPublication! : nil)
                    ?? review.externalHostLabel
                    ?? "Critic Website"
                Button {
                    Haptics.light()
                    openURL(extURL)
                } label: {
                    HStack(spacing: 6) {
                        Text("Read Full Review at \(outletLabel)")
                            .font(.caption.weight(.bold))
                            .lineLimit(1)
                        Image(systemName: "arrow.up.right.square")
                            .font(.caption.weight(.bold))
                    }
                    .foregroundStyle(CinemaTheme.purpleAccent)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                    .background(CinemaTheme.purpleAccent.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .strokeBorder(CinemaTheme.purpleAccent.opacity(0.4), lineWidth: 0.9)
                    )
                }
                .buttonStyle(.plain)
                .hoverEffect(.highlight)
            }

            HStack(spacing: 12) {
                if isOwn {
                    Button {
                        openPersonalReviewCard(review)
                    } label: {
                        Label("Share My Card", systemImage: "photo.on.rectangle.angled")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(CinemaTheme.goldText)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .hoverEffect(.highlight)
                }

                if let comment = review.comment, comment.count > 140 {
                    Button("Read Full Review →") {
                        expandedRoomReview = review
                    }
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(CinemaTheme.goldText)
                    .buttonStyle(.plain)
                }
                Spacer()
                Button("View Profile ↗") {
                    selectedMemberId = review.userId
                }
                .font(.caption2.weight(.semibold))
                .foregroundStyle(CinemaTheme.textMuted)
                .buttonStyle(.plain)
            }
        }
        .padding(16)
        .cinemaCard(cornerRadius: 18, accentBorder: accent.opacity(0.38))
    }

    // MARK: - STAGE 4: MORE LIKE THIS SPATIAL WALL
    private var moreLikeThisStage: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 186), spacing: 18)], spacing: 20) {
            ForEach(similarTitles) { item in
                Button {
                    Haptics.light()
                    nextSelectedTitle = item
                } label: {
                    PosterCardView(title: item)
                }
                .buttonStyle(.plain)
            }
        }
    }

    // MARK: - RATE SHEET & REVIEW READER
    private var rateSheetView: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text(title.title)
                        .font(.title2.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)

                    if isMultiSeasonTV && !reviewableSeasonNumbers.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("WHICH SEASON ARE YOU RATING?")
                                .font(.caption2.weight(.black))
                                .foregroundStyle(CinemaTheme.textMuted)
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    seasonFilterChip("Overall Series", active: selectedReviewSeason == 0) {
                                        switchDraftSeason(0)
                                    }
                                    ForEach(reviewableSeasonNumbers, id: \.self) { sNum in
                                        seasonFilterChip("Season \(sNum)", active: selectedReviewSeason == sNum) {
                                            switchDraftSeason(sNum)
                                        }
                                    }
                                }
                            }
                        }
                    }

                    SteppedScorePickerView(selectedScore: $draftScore, mediaType: title.type)

                    VStack(alignment: .leading, spacing: 8) {
                        Text("YOUR TAKE (OPTIONAL)")
                            .font(.caption2.weight(.black))
                            .foregroundStyle(CinemaTheme.textMuted)
                        TextEditor(text: $draftComment)
                            .frame(minHeight: 110)
                            .padding(10)
                            .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 14))
                    }

                    if appState.user?.isApprovedCritic == true {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("LINK TO FULL REVIEW ON YOUR SITE (OPTIONAL)")
                                .font(.caption2.weight(.black))
                                .foregroundStyle(CinemaTheme.purpleAccent)
                            TextField("https://yourpublication.com/review-url", text: $draftExternalUrl)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .padding(12)
                                .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
                        }
                    }

                    if let reviewError {
                        Text(reviewError)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(CinemaTheme.dangerText)
                    }

                    HStack(spacing: 12) {
                        Button {
                            showConfirmReviewAlert = true
                        } label: {
                            Label(
                                isSavingReview ? "Saving…" : (activeDraftReview == nil ? "Publish Rating" : "Update Rating"),
                                systemImage: "checkmark.circle.fill"
                            )
                            .font(.subheadline.weight(.black))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 6)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(CinemaTheme.gold)
                        .foregroundStyle(.black)
                        .disabled(isSavingReview)

                        if activeDraftReview != nil {
                            Button(role: .destructive) {
                                Task { await deleteMyReview() }
                            } label: {
                                Label("Remove", systemImage: "trash")
                                    .font(.subheadline.weight(.bold))
                            }
                            .buttonStyle(.bordered)
                            .disabled(isSavingReview)
                        }
                    }
                }
                .padding(24)
            }
            .spatialNavTitle(appState.user?.isApprovedCritic == true ? "Publish Critic Verdict" : "Rate in The Room")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { showRateSheet = false }
                }
            }
            .alert("Publish your verdict?", isPresented: $showConfirmReviewAlert) {
                Button("Publish") {
                    Task { await saveReview() }
                }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("Score: \(CineScoring.format(draftScore)) / 5\(isMultiSeasonTV ? " (\(seasonBadgeLabel(selectedReviewSeason)))" : "")")
            }
        }
    }

    private func expandedReviewSheet(_ review: RoomReviewDTO) -> some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 10) {
                        UserAvatarView(name: review.userName, avatarURL: review.resolvedAvatarURL, size: 42, isCritic: review.isApprovedCritic)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(review.userName).font(.headline.weight(.bold))
                            if let pub = review.userCriticPublication, !pub.isEmpty {
                                Text(pub).font(.caption.weight(.semibold)).foregroundStyle(CinemaTheme.goldText)
                            }
                        }
                        Spacer()
                        Text("\(CineScoring.format(review.score)) / 5")
                            .font(.headline.weight(.black).monospacedDigit())
                            .foregroundStyle(CinemaTheme.goldText)
                    }
                    Divider()
                    Text(review.comment ?? "")
                        .font(.body)
                        .lineSpacing(5)
                    if review.isApprovedCritic, let extURL = review.resolvedExternalReviewURL {
                        let outletLabel = (review.userCriticPublication?.isEmpty == false ? review.userCriticPublication! : nil)
                            ?? review.externalHostLabel
                            ?? "Critic Website"
                        Button {
                            Haptics.light()
                            openURL(extURL)
                        } label: {
                            HStack(spacing: 6) {
                                Text("Read Full Review at \(outletLabel)")
                                    .font(.subheadline.weight(.bold))
                                Image(systemName: "arrow.up.right.square")
                                    .font(.subheadline.weight(.bold))
                            }
                            .foregroundStyle(CinemaTheme.purpleAccent)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                            .background(CinemaTheme.purpleAccent.opacity(0.14), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(CinemaTheme.purpleAccent.opacity(0.45), lineWidth: 1)
                            )
                        }
                        .buttonStyle(.plain)
                        .padding(.top, 6)
                    }
                }
                .padding(24)
            }
            .spatialNavTitle(title.title)
            .toolbar {
                if review.userId == appState.user?.userId {
                    ToolbarItem(placement: .topBarLeading) {
                        Button {
                            expandedRoomReview = nil
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                                openPersonalReviewCard(review)
                            }
                        } label: {
                            Label("Share My Card", systemImage: "photo.on.rectangle.angled")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.goldText)
                        }
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { expandedRoomReview = nil }
                }
            }
        }
    }

    private func switchDraftSeason(_ target: Int) {
        selectedReviewSeason = target
        if let existing = myReview(forSeason: target) {
            draftScore = existing.score
            draftComment = existing.comment ?? ""
            draftExternalUrl = existing.externalReviewUrl ?? ""
        } else {
            draftScore = 3.5
            draftComment = ""
            draftExternalUrl = ""
        }
    }

    // MARK: - NETWORKING & SHARE CARD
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
            isCriticCard: false,
            criticScore: title.criticScore,
            criticCount: title.criticCount,
            roomScore: title.roomScore,
            roomCount: title.roomReviewCount
        )
        shareCardPayload = ShareCardSheetState(primary: founderCard, alternate: nil)
    }

    private func openPersonalReviewCard(_ rev: RoomReviewDTO) {
        let seasonTag = (isMultiSeasonTV && rev.seasonNum > 0) ? " • SEASON \(rev.seasonNum)" : ""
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
                ? "★ Approved Critic • \(rev.userCriticPublication ?? rev.userName)\(seasonTag)"
                : "My Verdict\(seasonTag)",
            reviewerName: rev.userName,
            quote: rev.comment,
            isCriticCard: rev.isApprovedCritic,
            publicationName: rev.userCriticPublication,
            externalReviewUrl: rev.externalReviewUrl,
            externalHostLabel: rev.externalHostLabel
        )
        shareCardPayload = ShareCardSheetState(primary: card, alternate: nil)
    }

    private func loadFullDetails() async {
        isLoadingDetails = true
        defer { isLoadingDetails = false }
        do {
            let detail = try await APIClient.shared.fetchTitleDetail(slug: initialTitle.slug)
            self.title = detail.title
            self.reviews = detail.reviews
            self.similarTitles = detail.similarTitles
            self.myReview = detail.myReview ?? detail.reviews.first(where: { $0.userId == appState.user?.userId })
            appState.broadcastUpdatedTitle(detail.title)
        } catch {
            // Keep initial title
        }
    }

    private func saveReview() async {
        isSavingReview = true
        reviewError = nil
        defer { isSavingReview = false }
        do {
            let trimmedExt = draftExternalUrl.trimmingCharacters(in: .whitespacesAndNewlines)
            let res = try await APIClient.shared.submitReview(
                slug: title.slug,
                score: draftScore,
                comment: draftComment.trimmingCharacters(in: .whitespacesAndNewlines),
                seasonNumber: isMultiSeasonTV ? selectedReviewSeason : 0,
                externalReviewUrl: appState.user?.isApprovedCritic == true ? trimmedExt : nil
            )
            self.title = res.title
            appState.broadcastUpdatedTitle(res.title)
            if let idx = self.reviews.firstIndex(where: { $0.id == res.review.id }) {
                self.reviews[idx] = res.review
            } else {
                self.reviews.insert(res.review, at: 0)
            }
            self.myReview = res.review
            self.showRateSheet = false
            self.activeStage = .community
        } catch {
            self.reviewError = error.localizedDescription
        }
    }

    private func deleteMyReview() async {
        isSavingReview = true
        reviewError = nil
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
            }
            self.myReview = myReviewsList.first
            self.showRateSheet = false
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
