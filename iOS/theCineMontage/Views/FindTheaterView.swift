import SwiftUI

struct FindTheaterView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.openURL) private var openURL

    private struct VerdictBandGroup: Identifiable {
        let tier: VerdictTier
        let title: String
        let subtitle: String
        let badgeText: String
        let match: (Double) -> Bool

        var id: String { tier.rawValue }
    }

    private let verdictGroups: [VerdictBandGroup] = [
        VerdictBandGroup(
            tier: .premium,
            title: "IMAX, Dolby & 4DX Must-Watches (4.0+)",
            subtitle: "Go All Out — IMAX, Dolby, 3D or 4DX Only",
            badgeText: "IMAX / Dolby",
            match: { $0 >= 4.0 }
        ),
        VerdictBandGroup(
            tier: .theater,
            title: "Big Screen Picks (3.5+)",
            subtitle: "Grab Your Popcorn — Built for the Big Screen",
            badgeText: "Big Screen",
            match: { $0 >= 3.5 && $0 < 4.0 }
        ),
        VerdictBandGroup(
            tier: .flex,
            title: "Theater or Couch (3.0+)",
            subtitle: "Theater or Couch — Works Great Either Way",
            badgeText: "Theater / Home",
            match: { $0 >= 3.0 && $0 < 3.5 }
        ),
        VerdictBandGroup(
            tier: .home,
            title: "Skip the Ticket — Couch Watch (2.0+)",
            subtitle: "Skip the Ticket — Save It for Couch Night",
            badgeText: "Couch Watch",
            match: { $0 >= 2.0 && $0 < 3.0 }
        ),
        VerdictBandGroup(
            tier: .skip,
            title: "Hard Pass (Below 2.0)",
            subtitle: "Hard Pass — Protect Your Two Hours",
            badgeText: "Hard Pass",
            match: { $0 < 2.0 }
        ),
    ]

    @State private var allMovies: [PublicTitleDTO] = []
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var selectedTier: VerdictTier? = nil
    @State private var selectedLanguage: String = "ALL"
    @State private var searchText: String = ""
    @State private var selectedTitle: PublicTitleDTO?
    @State private var showWrapped = false

    private var activeRegion: TicketRegionCode {
        appState.selectedTicketRegion
    }

    private var regionMovies: [PublicTitleDTO] {
        if activeRegion == .global { return allMovies }
        let matched = allMovies.filter { $0.isInTheaters(for: activeRegion) }
        return matched.isEmpty ? allMovies : matched
    }

    private func count(for region: TicketRegionCode) -> Int {
        if region == .global { return allMovies.count }
        return allMovies.filter { $0.isInTheaters(for: region) }.count
    }

    private var availableLanguages: [String] {
        var counts: [String: Int] = [:]
        for movie in regionMovies {
            counts[movie.language, default: 0] += 1
        }
        return counts
            .sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }
            .map(\.key)
    }

    private var filteredMovies: [PublicTitleDTO] {
        let q = searchText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return regionMovies.filter { movie in
            if selectedLanguage != "ALL" && movie.language != selectedLanguage {
                return false
            }
            if let tier = selectedTier,
               let group = verdictGroups.first(where: { $0.tier == tier }),
               !group.match(movie.foundersCutScore) {
                return false
            }
            if !q.isEmpty {
                let hay = "\(movie.title) \(movie.language) \(movie.genres.joined(separator: " ")) \(movie.castMembers.joined(separator: " "))".lowercased()
                if !hay.contains(q) { return false }
            }
            return true
        }
    }

    private var groupedSections: [(group: VerdictBandGroup, items: [PublicTitleDTO])] {
        verdictGroups.compactMap { group in
            let items = filteredMovies.filter { group.match($0.foundersCutScore) }
            return items.isEmpty ? nil : (group, items)
        }
    }

    private var bigScreenWorthyCount: Int {
        regionMovies.filter { $0.foundersCutScore >= 3.5 }.count
    }

    var body: some View {
        NavigationStack {
            ZStack {
                CinemaTheme.background.ignoresSafeArea()

                if isLoading && allMovies.isEmpty {
                    VStack(spacing: 12) {
                        ProgressView().controlSize(.large).tint(CinemaTheme.gold)
                        Text("Loading movies in theaters…")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(CinemaTheme.textMuted)
                    }
                } else if let errorMessage, allMovies.isEmpty {
                    VStack(spacing: 12) {
                        Image(systemName: "ticket")
                            .font(.largeTitle)
                            .foregroundStyle(CinemaTheme.goldText)
                        Text("Couldn't load theatrical listings")
                            .font(.headline.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        Text(errorMessage)
                            .font(.caption)
                            .foregroundStyle(CinemaTheme.textSecondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 28)
                        Button("Try Again") {
                            Task { await loadMovies() }
                        }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.black)
                        .padding(.horizontal, 20)
                        .padding(.vertical, 10)
                        .background(CinemaTheme.gold, in: Capsule())
                    }
                } else {
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 20) {
                            heroHeader
                            filterBar

                            if groupedSections.isEmpty {
                                emptyState
                            } else {
                                ForEach(groupedSections, id: \.group.id) { section in
                                    sectionView(group: section.group, items: section.items)
                                }
                            }

                            transparencyFooter
                        }
                        .padding(.horizontal, 16)
                        .padding(.top, 12)
                        .padding(.bottom, 36)
                    }
                    .refreshable {
                        await loadMovies()
                    }
                }
            }
            .navigationTitle("Find Theater")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    QuickActionsToolbarMenu(onOpenWrapped: { showWrapped = true })
                }
            }
            .navigationDestination(isPresented: $showWrapped) {
                WrappedView()
            }
            .navigationDestination(item: $selectedTitle) { title in
                TitleDetailView(initialTitle: title)
            }
        }
        .task {
            if allMovies.isEmpty {
                await loadMovies()
            }
        }
    }

    private var heroHeader: some View {
        VStack(alignment: .leading, spacing: 14) {
            FlowBadgeWrap {
                HStack(spacing: 6) {
                    Image(systemName: "ticket.fill")
                        .font(.system(size: 10, weight: .bold))
                    Text("NOW PLAYING IN \(activeRegion.label.uppercased()) · \(regionMovies.count)")
                        .font(.system(size: 10, weight: .black))
                }
                .foregroundStyle(CinemaTheme.emeraldText)
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(CinemaTheme.emeraldText.opacity(0.14), in: Capsule())
                .overlay(Capsule().strokeBorder(CinemaTheme.emeraldText.opacity(0.35), lineWidth: 0.8))

                if bigScreenWorthyCount > 0 {
                    HStack(spacing: 4) {
                        Image(systemName: "sparkles")
                            .font(.system(size: 9.5, weight: .bold))
                        Text("\(bigScreenWorthyCount) Big-Screen Worthy (3.5+)")
                            .font(.system(size: 10, weight: .bold))
                    }
                    .foregroundStyle(CinemaTheme.goldText)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(CinemaTheme.gold.opacity(0.12), in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.goldText.opacity(0.32), lineWidth: 0.8))
                }

                Text("100% Independent · $0 Ticket Commission")
                    .font(.system(size: 10, weight: .bold))
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(CinemaTheme.subtleFill, in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8))
            }

            VStack(alignment: .leading, spacing: 6) {
                (Text("Movies in Theaters. ").foregroundColor(CinemaTheme.textPrimary)
                 + Text("Book Smarter.").foregroundColor(CinemaTheme.goldText))
                    .font(.title.weight(.black))

                Text("Every movie playing in cinemas right now — ranked by whether it deserves IMAX / Dolby, a regular theater, or waiting for OTT — with quick links to local showtimes and popular theaters.")
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .lineSpacing(3)
            }

            // Region Switcher
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 7) {
                    Image(systemName: "mappin.and.ellipse")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.goldText)

                    ForEach(TicketRegionCode.allCases) { opt in
                        let active = activeRegion == opt
                        let c = count(for: opt)
                        Button {
                            Haptics.light()
                            appState.selectedTicketRegion = opt
                            selectedLanguage = "ALL"
                        } label: {
                            Text(c > 0 ? "\(opt.shortLabel) (\(c))" : opt.shortLabel)
                                .font(.caption.weight(.heavy).monospacedDigit())
                                .foregroundStyle(active ? .black : CinemaTheme.textSecondary)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                                .background(
                                    active ? CinemaTheme.gold : CinemaTheme.subtleFill,
                                    in: Capsule()
                                )
                                .overlay(
                                    Capsule().strokeBorder(
                                        active ? CinemaTheme.gold : CinemaTheme.subtleBorder,
                                        lineWidth: 0.8
                                    )
                                )
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            // Inline Search Box
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(CinemaTheme.textMuted)
                TextField("Filter theater movies…", text: $searchText)
                    .font(.subheadline)
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .autocorrectionDisabled()
                if !searchText.isEmpty {
                    Button {
                        searchText = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(CinemaTheme.textMuted)
                    }
                }
            }
            .padding(.horizontal, 13)
            .padding(.vertical, 9)
            .background(CinemaTheme.background.opacity(0.65), in: Capsule())
            .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1))
        }
        .padding(18)
        .cinemaCard(cornerRadius: 22, accentBorder: CinemaTheme.emeraldText.opacity(0.4))
    }

    private var filterBar: some View {
        VStack(alignment: .leading, spacing: 10) {
            // 5 Official Verdict Band Pills
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 7) {
                    Button {
                        Haptics.light()
                        selectedTier = nil
                    } label: {
                        Text("All Verdicts (\(regionMovies.count))")
                            .font(.caption.weight(.heavy).monospacedDigit())
                            .foregroundStyle(selectedTier == nil ? CinemaTheme.background : CinemaTheme.textSecondary)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 7)
                            .background(
                                selectedTier == nil ? CinemaTheme.textPrimary : CinemaTheme.subtleFill,
                                in: Capsule()
                            )
                            .overlay(
                                Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                            )
                    }
                    .buttonStyle(.plain)

                    ForEach(verdictGroups) { g in
                        let c = regionMovies.filter { g.match($0.foundersCutScore) }.count
                        if c > 0 {
                            let active = selectedTier == g.tier
                            Button {
                                Haptics.light()
                                selectedTier = active ? nil : g.tier
                            } label: {
                                Text("\(g.badgeText) (\(c))")
                                    .font(.caption.weight(.heavy).monospacedDigit())
                                    .foregroundStyle(active ? .black : g.tier.badgeForeground)
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 7)
                                    .background(
                                        active ? CinemaTheme.gold : g.tier.badgeBackground,
                                        in: Capsule()
                                    )
                                    .overlay(
                                        Capsule().strokeBorder(
                                            active ? CinemaTheme.gold : g.tier.badgeBorder,
                                            lineWidth: 0.8
                                        )
                                    )
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }

            if availableLanguages.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        languageChip(label: "All Languages", value: "ALL")
                        ForEach(availableLanguages, id: \.self) { lang in
                            languageChip(label: lang, value: lang)
                        }
                    }
                }
            }
        }
    }

    private func languageChip(label: String, value: String) -> some View {
        let active = selectedLanguage == value
        return Button {
            Haptics.light()
            selectedLanguage = active && value != "ALL" ? "ALL" : value
        } label: {
            Text(label)
                .font(.caption2.weight(.bold))
                .foregroundStyle(active ? CinemaTheme.goldText : CinemaTheme.textMuted)
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(
                    active ? CinemaTheme.gold.opacity(0.16) : CinemaTheme.subtleFill,
                    in: Capsule()
                )
                .overlay(
                    Capsule().strokeBorder(
                        active ? CinemaTheme.goldText.opacity(0.45) : CinemaTheme.subtleBorder,
                        lineWidth: 0.8
                    )
                )
        }
        .buttonStyle(.plain)
    }

    private func sectionView(group: VerdictBandGroup, items: [PublicTitleDTO]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 8) {
                    Text(group.badgeText.uppercased())
                        .font(.system(size: 9.5, weight: .black))
                        .foregroundStyle(group.tier.badgeForeground)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(group.tier.badgeBackground, in: Capsule())
                        .overlay(Capsule().strokeBorder(group.tier.badgeBorder, lineWidth: 0.8))

                    Text(group.title)
                        .font(.headline.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .lineLimit(2)
                }

                Text(group.subtitle)
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textSecondary)
            }

            ForEach(items) { movie in
                theaterMovieCard(movie: movie, accentTier: group.tier)
            }
        }
    }

    private func theaterMovieCard(movie: PublicTitleDTO, accentTier: VerdictTier) -> some View {
        let links = CineTheaterLinks.buildLinks(title: movie.title, region: activeRegion)
        let primaryLink = links.first
        let secondaryLinks = Array(links.dropFirst())

        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 12) {
                Button {
                    Haptics.light()
                    selectedTitle = movie
                } label: {
                    CachedAsyncImage(urlString: movie.posterUrl, maxPixelSize: 280) {
                        CinemaTheme.elevated
                    }
                    .frame(width: 82, height: 123)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                    )
                }
                .buttonStyle(.plain)

                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 5) {
                        Text(movie.formattedFullReleaseDate)
                        Text("•")
                        Text(movie.language)
                        if let rt = movie.runtime, !rt.isEmpty {
                            Text("•")
                            Text(rt)
                        }
                    }
                    .font(.system(size: 10.5, weight: .semibold))
                    .foregroundStyle(CinemaTheme.textMuted)
                    .lineLimit(1)

                    Button {
                        Haptics.light()
                        selectedTitle = movie
                    } label: {
                        Text(movie.title)
                            .font(.headline.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .lineLimit(2)
                            .multilineTextAlignment(.leading)
                    }
                    .buttonStyle(.plain)

                    // 3-Pillar Score Row
                    HStack(spacing: 6) {
                        HStack(spacing: 3) {
                            Image(systemName: "rosette")
                                .font(.system(size: 9.5, weight: .bold))
                            Text("\(CineScoring.format(movie.foundersCutScore))/5")
                                .font(.caption.weight(.black).monospacedDigit())
                        }
                        .foregroundStyle(movie.foundersCutVerdict.tier.scoreBadgeText)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(
                            movie.foundersCutVerdict.tier.scoreBadgeFill,
                            in: RoundedRectangle(cornerRadius: 7, style: .continuous)
                        )

                        if let cScore = movie.criticScore, let cVerdict = movie.criticVerdict {
                            HStack(spacing: 3) {
                                Image(systemName: "star.fill")
                                    .font(.system(size: 9, weight: .bold))
                                Text(
                                    movie.criticCount > 0
                                        ? "\(CineScoring.format(cScore)) (\(movie.criticCount))"
                                        : CineScoring.format(cScore)
                                )
                                .font(.caption2.weight(.heavy).monospacedDigit())
                            }
                            .foregroundStyle(cVerdict.tier.badgeForeground)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 4)
                            .background(cVerdict.tier.badgeBackground, in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 7, style: .continuous)
                                    .strokeBorder(cVerdict.tier.badgeBorder, lineWidth: 0.8)
                            )
                        }

                        if let rScore = movie.roomScore, let rVerdict = movie.roomVerdict, movie.roomReviewCount > 0 {
                            HStack(spacing: 3) {
                                Image(systemName: "person.2.fill")
                                    .font(.system(size: 9))
                                Text("\(CineScoring.format(rScore)) (\(movie.roomReviewCount))")
                                    .font(.caption2.weight(.heavy).monospacedDigit())
                            }
                            .foregroundStyle(rVerdict.tier.badgeForeground)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 4)
                            .background(rVerdict.tier.badgeBackground, in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 7, style: .continuous)
                                    .strokeBorder(rVerdict.tier.badgeBorder, lineWidth: 0.8)
                            )
                        }
                    }

                    Text(movie.foundersCutVerdict.message)
                        .font(.caption.weight(.bold))
                        .foregroundStyle(movie.foundersCutVerdict.tier.accentColor)
                        .lineLimit(2)
                }
            }

            // Row 1: Google Showtimes + Read Verdict
            HStack(spacing: 8) {
                if let primaryLink {
                    Button {
                        Haptics.light()
                        openURL(primaryLink.url)
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "ticket.fill")
                                .font(.system(size: 11, weight: .bold))
                            Text(primaryLink.label)
                                .font(.caption.weight(.black))
                                .lineLimit(1)
                            Image(systemName: "arrow.up.right")
                                .font(.system(size: 10, weight: .bold))
                        }
                        .foregroundStyle(.black)
                        .padding(.horizontal, 13)
                        .padding(.vertical, 8)
                        .background(CinemaTheme.gold, in: Capsule())
                    }
                    .buttonStyle(.plain)
                }

                Button {
                    Haptics.light()
                    selectedTitle = movie
                } label: {
                    HStack(spacing: 4) {
                        Text("Read Verdict")
                        Image(systemName: "arrow.right")
                            .font(.system(size: 10, weight: .bold))
                    }
                    .font(.caption.weight(.bold))
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(CinemaTheme.subtleFill, in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.9))
                }
                .buttonStyle(.plain)
            }

            // Row 2: Direct Official Theater Links
            if !secondaryLinks.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        Text("Book directly:")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(CinemaTheme.textMuted)

                        ForEach(secondaryLinks) { partner in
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
                                .foregroundStyle(CinemaTheme.textSecondary)
                                .padding(.horizontal, 9)
                                .padding(.vertical, 4.5)
                                .background(CinemaTheme.subtleFill, in: Capsule())
                                .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
        }
        .padding(14)
        .cinemaCard(cornerRadius: 18, accentBorder: accentTier.badgeBorder)
    }

    private var emptyState: some View {
        VStack(spacing: 10) {
            Image(systemName: "ticket")
                .font(.title)
                .foregroundStyle(CinemaTheme.textMuted)
            Text("No matching theater movies right now")
                .font(.headline.weight(.bold))
                .foregroundStyle(CinemaTheme.textPrimary)
            Button("Reset Filters") {
                selectedTier = nil
                selectedLanguage = "ALL"
                searchText = ""
            }
            .font(.caption.weight(.black))
            .foregroundStyle(.black)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .background(CinemaTheme.gold, in: Capsule())
        }
        .frame(maxWidth: .infinity)
        .padding(28)
        .cinemaCard(cornerRadius: 18)
    }

    private var transparencyFooter: some View {
        Text("100% Independent · $0 Commission: theCineMontage is not affiliated or partnered with any cinema chain or ticketing site and earns $0 in box-office commissions. Links to local showtimes and popular theaters are provided strictly for convenience — availability varies by city and independent cinemas.")
            .font(.caption2)
            .foregroundStyle(CinemaTheme.textMuted)
            .lineSpacing(3)
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
            )
    }

    private func loadMovies() async {
        isLoading = true
        errorMessage = nil
        do {
            let feed = try await APIClient.shared.fetchFeed(type: .movie)
            let list = feed.inTheatersList.sorted { a, b in
                if abs(a.foundersCutScore - b.foundersCutScore) > 1e-6 {
                    return a.foundersCutScore > b.foundersCutScore
                }
                if a.releaseTimestamp != b.releaseTimestamp {
                    return a.releaseTimestamp > b.releaseTimestamp
                }
                return a.title.localizedCaseInsensitiveCompare(b.title) == .orderedAscending
            }
            allMovies = list
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }
}

/// Lightweight wrapping HStack for hero chips on narrow phones.
private struct FlowBadgeWrap<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 6) { content }
            VStack(alignment: .leading, spacing: 6) { content }
        }
    }
}
