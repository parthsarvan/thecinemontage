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

    @State private var draftScore: Double = 3.5
    @State private var draftComment = ""
    @State private var isSavingReview = false
    @State private var reviewMessage: String?
    @State private var reviewError: String?
    @State private var showConfirmReviewAlert = false
    @State private var reportedReviewIDs: Set<String> = []
    @State private var showReportConfirmation = false

    @State private var nextSelectedTitle: PublicTitleDTO?
    @State private var liveNotifyCount: Int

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

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                heroHeaderSection
                if title.isUpcomingRelease {
                    upcomingCountdownSection
                        .padding(.horizontal, horizontalPadding)
                } else {
                    dualScoreCardsSection
                        .padding(.horizontal, horizontalPadding)
                }

                if let note = title.foundersCutReview, !note.isEmpty {
                    foundersNoteSection(note)
                        .padding(.horizontal, horizontalPadding)
                }

                // Official Trailer (Above Top Billed Cast)
                if let trailerKey = title.cleanTrailerKey {
                    TrailerPlayerView(
                        trailerKey: trailerKey,
                        title: title.title,
                        backdropUrl: title.backdropUrl
                    )
                    .padding(.horizontal, horizontalPadding)
                }

                // Top Billed Cast + Facts (side-by-side on iPad/wide, stacked on iPhone)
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

                // The Room Section
                theRoomSection
                    .padding(.horizontal, horizontalPadding)

                // More Like This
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
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(item: $nextSelectedTitle) { next in
            TitleDetailView(initialTitle: next)
        }
        .alert("Review Reported", isPresented: $showReportConfirmation) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Thanks for keeping The Room respectful. Our moderation team has been notified and will review this post.")
        }
        .alert(
            myReview != nil ? "Update Your Room Score?" : "Post Your Room Score?",
            isPresented: $showConfirmReviewAlert
        ) {
            Button("Cancel", role: .cancel) {}
            Button(myReview != nil ? "Confirm & Update" : "Confirm & Post") {
                Task { await submitReview() }
            }
        } message: {
            let chosen = CineScoring.verdict(for: draftScore, type: title.type)
            Text("Are you sure you want to rate \"\(title.title)\" \(CineScoring.format(draftScore)) / 5 — \(chosen.message)?")
        }
        .task(id: initialTitle.slug) {
            await loadFullDetails()
        }
        .onChange(of: appState.user?.userId) { _, _ in
            Task { await loadFullDetails() }
        }
    }

    private var horizontalPadding: CGFloat {
        sizeClass == .regular ? 28 : 16
    }

    // MARK: - Hero Header (Backdrop constrained inside .background so text NEVER clips off left edge)
    private var heroHeaderSection: some View {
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

            Text(title.intro)
                .font(.subheadline)
                .foregroundStyle(.white.opacity(0.86))
                .lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)

            // Quick Actions: Notify Me (if upcoming) + Watchlist (Heart) + No-Spoiler ShareLink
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
                                    Text("In My Watchlist")
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(.white)
                                }
                                .padding(.horizontal, 16)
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
                                .padding(.horizontal, 16)
                                .padding(.vertical, 10)
                                .liquidGlassPill(borderTint: Color.red.opacity(0.45), interactive: true)
                            }
                        }
                        .buttonStyle(.plain)

                        // No-Spoiler Native iOS Share Sheet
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
                            .padding(.horizontal, 16)
                            .padding(.vertical, 10)
                            .liquidGlassPill(interactive: true)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            // Where to Watch (Platform-Only — Clean Pills)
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
                                        : CinemaTheme.surface.opacity(0.95),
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
                .padding(12)
                .background(Color.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .strokeBorder(Color.white.opacity(0.1), lineWidth: 0.8)
                )
            }
        }
        .padding(.horizontal, horizontalPadding)
        .padding(.top, 104)
        .padding(.bottom, 14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            Color.clear
                .overlay {
                    CachedAsyncImage(urlString: title.backdropUrl ?? title.posterUrl) {
                        Rectangle().fill(CinemaTheme.elevated)
                    }
                    .scaledToFill()
                }
                .clipped()
                .overlay {
                    LinearGradient(
                        colors: [
                            CinemaTheme.background.opacity(0.35),
                            CinemaTheme.background.opacity(0.78),
                            CinemaTheme.background
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                }
        }
        .clipped()
    }

    // MARK: - Coming Soon Countdown Card
    private var upcomingCountdownSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label("COMING SOON — VERDICT PENDING", systemImage: "calendar.badge.clock")
                    .font(.caption2.weight(.heavy))
                    .foregroundStyle(CinemaTheme.gold)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(CinemaTheme.gold.opacity(0.14), in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.gold.opacity(0.35), lineWidth: 0.8))

                Spacer()

                Text(
                    liveNotifyCount > 0
                        ? "\(liveNotifyCount) \(liveNotifyCount == 1 ? "member" : "members") waiting"
                        : "Be first to get alerted"
                )
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.white.opacity(0.58))
            }

            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(title.formattedFullReleaseDate)
                    .font(.title2.weight(.black))
                    .foregroundStyle(.white)

                Text(title.countdownBadge)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(CinemaTheme.gold)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 4)
                    .background(CinemaTheme.gold.opacity(0.14), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .strokeBorder(CinemaTheme.gold.opacity(0.35), lineWidth: 0.8)
                    )
            }

            Text("Tap Notify Me When Reviewed above and we'll send you an instant push alert the moment The Founder's Cut verdict drops — zero spoilers, zero ads.")
                .font(.caption)
                .foregroundStyle(.white.opacity(0.76))
                .lineSpacing(3)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cinemaCard(cornerRadius: 20, accentBorder: CinemaTheme.gold.opacity(0.4))
    }

    // MARK: - Dual Verdict Cards
    private var dualScoreCardsSection: some View {
        let layout = sizeClass == .regular
            ? AnyLayout(HStackLayout(alignment: .top, spacing: 14))
            : AnyLayout(VStackLayout(spacing: 12))

        return layout {
            // The Founder's Cut
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Label("THE FOUNDER'S CUT", systemImage: "rosette")
                        .font(.caption.weight(.heavy))
                        .foregroundStyle(CinemaTheme.gold)
                    Spacer()
                    Text("Out of 5")
                        .font(.caption2.weight(.medium))
                        .foregroundStyle(.white.opacity(0.5))
                }

                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text(CineScoring.format(title.foundersCutScore))
                        .font(.system(size: 38, weight: .black).monospacedDigit())
                        .foregroundStyle(.white)
                    Text("/ 5")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.white.opacity(0.45))
                }

                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color.white.opacity(0.1))
                        Capsule()
                            .fill(title.foundersCutVerdict.tier.barFill)
                            .frame(width: geo.size.width * CGFloat(title.foundersCutScore / 5.0))
                    }
                }
                .frame(height: 7)

                Text(title.foundersCutVerdict.message)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(title.foundersCutVerdict.tier.badgeForeground)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(10)
                    .background(
                        title.foundersCutVerdict.tier.badgeBackground,
                        in: RoundedRectangle(cornerRadius: 11, style: .continuous)
                    )
                    .overlay(
                        RoundedRectangle(cornerRadius: 11, style: .continuous)
                            .strokeBorder(title.foundersCutVerdict.tier.badgeBorder, lineWidth: 1)
                    )
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .cinemaCard(cornerRadius: 20, accentBorder: CinemaTheme.gold)

            // The Room
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Label("THE ROOM", systemImage: "person.2.fill")
                        .font(.caption.weight(.heavy))
                        .foregroundStyle(CinemaTheme.indigo)
                    Spacer()
                    Text("\(title.roomReviewCount) \(title.roomReviewCount == 1 ? "review" : "reviews")")
                        .font(.caption2.weight(.medium))
                        .foregroundStyle(.white.opacity(0.5))
                }

                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text(title.roomScore.map(CineScoring.format) ?? "—")
                        .font(.system(size: 38, weight: .black).monospacedDigit())
                        .foregroundStyle(.white)
                    if title.roomScore != nil {
                        Text("/ 5")
                            .font(.headline.weight(.bold))
                            .foregroundStyle(.white.opacity(0.45))
                    }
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
                .frame(height: 7)

                let roomTier = title.roomVerdict?.tier
                Text(title.roomVerdict?.message ?? "No audience reviews yet — enter The Room below!")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(roomTier?.badgeForeground ?? Color.white.opacity(0.6))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(10)
                    .background(
                        roomTier?.badgeBackground ?? Color.white.opacity(0.06),
                        in: RoundedRectangle(cornerRadius: 11, style: .continuous)
                    )
                    .overlay(
                        RoundedRectangle(cornerRadius: 11, style: .continuous)
                            .strokeBorder(roomTier?.badgeBorder ?? Color.white.opacity(0.1), lineWidth: 1)
                    )
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .cinemaCard(cornerRadius: 20, accentBorder: CinemaTheme.indigo)
        }
    }

    private func foundersNoteSection(_ note: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Label("THE FOUNDER'S CUT — WRITTEN NOTE", systemImage: "quote.opening")
                .font(.caption2.weight(.heavy))
                .foregroundStyle(CinemaTheme.gold)
            Text(note)
                .font(.subheadline)
                .foregroundStyle(.white.opacity(0.9))
                .lineSpacing(4)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.gold)
    }

    // MARK: - Top Billed Cast
    private var topBilledCastSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Top Billed Cast")
                    .font(.title3.weight(.heavy))
                    .foregroundStyle(.white)
                Spacer()
                if !title.castDetails.isEmpty {
                    Text("\(title.castDetails.count) cast")
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.5))
                }
            }
            .padding(.horizontal, sizeClass == .regular ? 0 : horizontalPadding)

            if title.castDetails.isEmpty {
                Text("No cast listed.")
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.5))
                    .padding(.horizontal, sizeClass == .regular ? 0 : horizontalPadding)
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 12) {
                        ForEach(title.castDetails) { actor in
                            VStack(alignment: .leading, spacing: 0) {
                                CachedAsyncImage(urlString: actor.profileUrl) {
                                    ZStack {
                                        CinemaTheme.elevated
                                        Text(actor.initials)
                                            .font(.title3.weight(.black))
                                            .foregroundStyle(.white.opacity(0.4))
                                    }
                                }
                                .frame(width: 122, height: 158)
                                .clipped()

                                VStack(alignment: .leading, spacing: 2) {
                                    Text(actor.name)
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(.white)
                                        .lineLimit(2)
                                    if let char = actor.character, !char.isEmpty {
                                        Text(char)
                                            .font(.caption2)
                                            .foregroundStyle(.white.opacity(0.55))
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
                    }
                    .padding(.horizontal, sizeClass == .regular ? 0 : horizontalPadding)
                }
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
            .foregroundStyle(CinemaTheme.gold)

            LazyVGrid(
                columns: sizeClass == .regular
                    ? [GridItem(.flexible())]
                    : [GridItem(.flexible()), GridItem(.flexible())],
                alignment: .leading,
                spacing: 14
            ) {
                factRow(label: "Status", value: title.status ?? "Released", icon: "checkmark.seal")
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
                .foregroundStyle(.white.opacity(0.48))
            Text(value)
                .font(.subheadline.weight(.bold).monospacedDigit())
                .foregroundStyle(.white)
        }
    }

    // MARK: - The Room Composer & Feed
    private var theRoomSection: some View {
        Group {
            if title.isUpcomingRelease {
                VStack(spacing: 10) {
                    Image(systemName: "person.2.fill")
                        .font(.title2)
                        .foregroundStyle(CinemaTheme.indigo)
                    Text("The Room Opens on Release Day")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.white)
                    Text("To keep scores honest, member reviews unlock once \(title.title) releases. Tap Notify Me above to be first in The Room!")
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.64))
                        .multilineTextAlignment(.center)
                }
                .padding(22)
                .frame(maxWidth: .infinity)
                .cinemaCard(cornerRadius: 20)
            } else {
                theRoomActiveContent
            }
        }
    }

    private var theRoomActiveContent: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Label("The Room", systemImage: "person.2.fill")
                    .font(.title3.weight(.heavy))
                    .foregroundStyle(.white)
                Spacer()
                Text("\(reviews.count) \(reviews.count == 1 ? "review" : "reviews")")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.5))
            }

            // Review composer or guest CTA
            if appState.user == nil {
                VStack(spacing: 12) {
                    Image(systemName: "lock.fill")
                        .font(.title2)
                        .foregroundStyle(CinemaTheme.indigo)
                    Text("Account required to rate in The Room")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.white)
                    Text("Guests can browse and read every review freely. Create a free account to post your stepped score.")
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.62))
                        .multilineTextAlignment(.center)
                    HStack(spacing: 10) {
                        Button("Create Account") {
                            appState.presentAuth(.register)
                        }
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.black)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 10)
                        .background(CinemaTheme.gold, in: Capsule())

                        Button("Sign In") {
                            appState.presentAuth(.login)
                        }
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 10)
                        .liquidGlassPill(interactive: true)
                    }
                    .buttonStyle(.plain)
                }
                .frame(maxWidth: .infinity)
                .padding(20)
                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                )
            } else {
                VStack(alignment: .leading, spacing: 14) {
                    SteppedScorePickerView(selectedScore: $draftScore, mediaType: title.type)

                    VStack(alignment: .leading, spacing: 6) {
                        Text("Your Review (optional)")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.white.opacity(0.7))
                        TextField(
                            "Worth IMAX, big TV, or skip?",
                            text: $draftComment,
                            axis: .vertical
                        )
                        .lineLimit(3...6)
                        .foregroundStyle(.white)
                        .padding(12)
                        .background(CinemaTheme.background, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                        )
                    }

                    if let reviewError {
                        Text(reviewError)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.red)
                    }
                    if let reviewMessage {
                        Label(reviewMessage, systemImage: "checkmark.circle.fill")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.green)
                    }

                    HStack(spacing: 10) {
                        Button {
                            Haptics.light()
                            showConfirmReviewAlert = true
                        } label: {
                            HStack(spacing: 6) {
                                if isSavingReview {
                                    ProgressView().tint(.black)
                                }
                                Text(myReview != nil ? "Update My Review" : "Post to The Room")
                                    .font(.subheadline.weight(.bold))
                            }
                            .foregroundStyle(.black)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                            .background(CinemaTheme.gold, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        }
                        .disabled(isSavingReview)
                        .buttonStyle(.plain)

                        if myReview != nil {
                            Button {
                                Task { await deleteMyReview() }
                            } label: {
                                Image(systemName: "trash")
                                    .foregroundStyle(.red)
                                    .padding(12)
                                    .background(Color.red.opacity(0.15), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(16)
                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                )
            }

            // Reviews list
            if isLoadingDetails && reviews.isEmpty {
                ProgressView()
                    .tint(CinemaTheme.gold)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 20)
            } else if reviews.isEmpty {
                Text("The Room is quiet so far — be the first member to rate \(title.title).")
                    .font(.footnote)
                    .foregroundStyle(.white.opacity(0.55))
                    .frame(maxWidth: .infinity)
                    .padding(24)
                    .background(CinemaTheme.surface.opacity(0.7), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            } else {
                LazyVStack(spacing: 12) {
                    ForEach(reviews) { rev in
                        let v = CineScoring.verdict(for: rev.score, type: title.type)
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Text(String(rev.userName.prefix(2)).uppercased())
                                    .font(.caption2.weight(.black))
                                    .foregroundStyle(.white)
                                    .frame(width: 34, height: 34)
                                    .background(
                                        LinearGradient(colors: [CinemaTheme.indigo, .purple], startPoint: .topLeading, endPoint: .bottomTrailing),
                                        in: Circle()
                                    )
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(rev.userName)
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(.white)
                                    Text(v.shortTag)
                                        .font(.caption2.weight(.semibold))
                                        .foregroundStyle(v.tier.accentColor)
                                }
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

                                if rev.userId != appState.user?.userId {
                                    Menu {
                                        Button(role: .destructive) {
                                            reportedReviewIDs.insert(rev.id)
                                            showReportConfirmation = true
                                        } label: {
                                            Label(
                                                reportedReviewIDs.contains(rev.id) ? "Reported" : "Report Review",
                                                systemImage: "flag"
                                            )
                                        }
                                    } label: {
                                        Image(systemName: "ellipsis")
                                            .font(.caption.weight(.bold))
                                            .foregroundStyle(.white.opacity(0.45))
                                            .padding(6)
                                    }
                                }
                            }

                            if let comment = rev.comment, !comment.isEmpty {
                                Text(comment)
                                    .font(.subheadline)
                                    .foregroundStyle(.white.opacity(0.86))
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        .padding(14)
                        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 16, style: .continuous)
                                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                        )
                    }
                }
            }
        }
    }

    // MARK: - Actions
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
            self.reviewMessage = "Your score is now live in The Room."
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
