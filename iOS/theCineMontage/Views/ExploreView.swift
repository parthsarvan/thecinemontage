import SwiftUI

enum ExploreSortOption: String, CaseIterable, Identifiable {
    case newest = "Newest Release"
    case critics = "Highest Approved Critics"
    case foundersCut = "Highest Founder's Cut"
    case room = "Highest The Room"

    var id: String { rawValue }
}

enum ExploreScoreSource: String, CaseIterable, Identifiable {
    case founders = "Founder's Cut"
    case critics = "Approved Critics"

    var id: String { rawValue }
}

enum ExploreReleaseStatus: String, CaseIterable, Identifiable {
    case released = "Reviewed"
    case upcoming = "Coming Soon"
    case all = "All Status"

    var id: String { rawValue }
}

struct ExploreView: View {
    var onDismiss: (() -> Void)? = nil

    @Environment(AppState.self) private var appState
    @Environment(\.horizontalSizeClass) private var sizeClass

    @State private var allTitles: [PublicTitleDTO] = []
    @State private var searchIndex: [String: CineSearchIndexEntry] = [:]
    @State private var cachedFilteredTitles: [PublicTitleDTO] = []
    @State private var closestMatches: [PublicTitleDTO] = []
    @FocusState private var isSearchFocused: Bool
    @State private var availableGenres: [String] = []
    @State private var availableLanguages: [String] = []
    @State private var availableYears: [Int] = []
    @State private var upcomingCount: Int = 0
    @State private var totalCatalogCount: Int = 0
    @State private var hasFullCatalog: Bool = false
    @State private var isLoadingFullCatalog: Bool = false
    @State private var loadedSliceSignature: String? = nil
    @State private var isLoading = true
    @State private var errorMessage: String?

    @State private var searchText = ""
    @State private var scoreSource: ExploreScoreSource = .founders
    @State private var releaseStatus: ExploreReleaseStatus = .released
    @State private var windowDays: Int? = nil
    @State private var selectedType: MediaType? = nil
    @State private var selectedTier: VerdictTier? = nil
    @State private var selectedGenre: String = "ALL"
    @State private var selectedLanguage: String = "ALL"
    @State private var selectedYear: String = "ALL"
    @State private var sortOption: ExploreSortOption = .newest

    @State private var selectedTitle: PublicTitleDTO?

    private var hasActiveFilters: Bool {
        scoreSource != .founders ||
        releaseStatus != .released ||
        windowDays != nil ||
        selectedType != nil ||
        selectedTier != nil ||
        selectedGenre != "ALL" ||
        selectedLanguage != "ALL" ||
        selectedYear != "ALL" ||
        !searchText.trimmingCharacters(in: .whitespaces).isEmpty
    }

    private var currentServerSliceSignature: String {
        "\(scoreSource.rawValue)|\(releaseStatus.rawValue)|\(windowDays ?? 0)|\(selectedType?.rawValue ?? "ALL")|\(selectedTier?.rawValue ?? "ALL")"
    }

    private var filterSignature: String {
        "\(allTitles.count)|\(currentServerSliceSignature)|\(selectedGenre)|\(selectedLanguage)|\(selectedYear)|\(sortOption.rawValue)|\(searchText)"
    }

    private func rebuildFilterMetadata(serverTotal: Int? = nil, serverUpcoming: Int? = nil) {
        searchIndex = CineSearchMatcher.buildIndex(for: allTitles)
        availableGenres = Array(Set(allTitles.flatMap { $0.genres })).sorted()
        availableLanguages = Array(Set(allTitles.map { $0.language })).sorted()
        availableYears = Array(Set(allTitles.map { $0.releaseYear })).sorted(by: >)
        if let serverTotal {
            totalCatalogCount = max(serverTotal, allTitles.count)
        } else if hasFullCatalog {
            totalCatalogCount = allTitles.count
        }
        if let serverUpcoming {
            upcomingCount = serverUpcoming
        } else if hasFullCatalog {
            upcomingCount = allTitles.filter { $0.isUpcomingRelease }.count
        }
    }

    /// Runs ONLY when filter criteria or catalog actually change (never during scrolling!),
    /// and pre-computes each item's releaseTimestamp once (O(N) instead of O(N log N) DateFormatter calls).
    private func recomputeFilteredTitles() {
        let trimmedQuery = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
        let hasQuery = !trimmedQuery.isEmpty
        let normQuery = hasQuery ? CineSearchMatcher.normalize(trimmedQuery) : ""
        let compactQuery = hasQuery ? CineSearchMatcher.compact(normQuery) : ""
        let queryTokens = hasQuery ? normQuery.split(separator: " ").map(String.init) : []
        let nowTs = Date().timeIntervalSince1970
        let maxFutureTs = nowTs + 7 * 86_400
        let minWindowTs: TimeInterval? = windowDays.map { nowTs - Double($0) * 86_400 }

        var keyed: [(item: PublicTitleDTO, ts: TimeInterval, relevance: Int)] = []
        keyed.reserveCapacity(allTitles.count)

        for item in allTitles {
            if releaseStatus == .released && item.isUpcomingRelease { continue }
            if releaseStatus == .upcoming && !item.isUpcomingRelease { continue }
            if let selectedType, item.type != selectedType { continue }
            if scoreSource == .critics && item.criticScore == nil { continue }
            if releaseStatus != .upcoming, let selectedTier {
                if scoreSource == .critics {
                    if item.isUpcomingRelease || item.criticVerdict?.tier != selectedTier { continue }
                } else {
                    if item.isUpcomingRelease || item.foundersCutVerdict.tier != selectedTier { continue }
                }
            }
            if selectedGenre != "ALL", !item.genres.contains(where: { $0.caseInsensitiveCompare(selectedGenre) == .orderedSame }) {
                continue
            }
            if selectedLanguage != "ALL", item.language.caseInsensitiveCompare(selectedLanguage) != .orderedSame {
                continue
            }
            if selectedYear != "ALL", String(item.releaseYear) != selectedYear {
                continue
            }
            var relevance = 0
            if hasQuery {
                relevance = CineSearchMatcher.scoreMatch(
                    item: item,
                    entry: searchIndex[item.id],
                    normQuery: normQuery,
                    compactQuery: compactQuery,
                    tokens: queryTokens
                )
                if relevance == 0 { continue }
            }
            let ts = item.releaseTimestamp
            if let minWindowTs, releaseStatus != .upcoming {
                if item.isUpcomingRelease || ts < minWindowTs || ts > maxFutureTs {
                    continue
                }
            }
            keyed.append((item, ts, relevance))
        }

        if hasQuery {
            keyed.sort {
                if $0.relevance != $1.relevance { return $0.relevance > $1.relevance }
                if $0.ts != $1.ts { return $0.ts > $1.ts }
                return $0.item.foundersCutScore > $1.item.foundersCutScore
            }
        } else if releaseStatus == .upcoming {
            // Float ALL critic-rated Coming Soon titles to the front first (dated before undated, soonest first),
            // matching Web and /api/feed!
            keyed.sort {
                let c0 = $0.item.criticCount > 0
                let c1 = $1.item.criticCount > 0
                if c0 != c1 { return c0 }
                let d0 = ($0.item.releaseDate?.isEmpty == false)
                let d1 = ($1.item.releaseDate?.isEmpty == false)
                if d0 != d1 { return d0 }
                if $0.ts != $1.ts { return $0.ts < $1.ts }
                if $0.item.criticCount != $1.item.criticCount { return $0.item.criticCount > $1.item.criticCount }
                return $0.item.waitingCount > $1.item.waitingCount
            }
        } else if selectedTier == .skip && sortOption == .newest {
            keyed.sort {
                if $0.ts != $1.ts { return $0.ts > $1.ts }
                return $0.item.foundersCutScore < $1.item.foundersCutScore
            }
        } else {
            switch sortOption {
            case .newest:
                keyed.sort {
                    if $0.ts != $1.ts { return $0.ts > $1.ts }
                    return $0.item.foundersCutScore > $1.item.foundersCutScore
                }
            case .critics:
                keyed.sort {
                    let c0 = $0.item.criticScore ?? -1
                    let c1 = $1.item.criticScore ?? -1
                    if abs(c0 - c1) > 1e-6 { return c0 > c1 }
                    if $0.item.criticCount != $1.item.criticCount {
                        return $0.item.criticCount > $1.item.criticCount
                    }
                    return $0.ts > $1.ts
                }
            case .foundersCut:
                keyed.sort {
                    let f0 = $0.item.hasFoundersCutScore ? $0.item.foundersCutScore : -1
                    let f1 = $1.item.hasFoundersCutScore ? $1.item.foundersCutScore : -1
                    if abs(f0 - f1) > 1e-6 {
                        return f0 > f1
                    }
                    return $0.ts > $1.ts
                }
            case .room:
                keyed.sort {
                    let r0 = $0.item.roomScore ?? -1
                    let r1 = $1.item.roomScore ?? -1
                    if abs(r0 - r1) > 1e-6 { return r0 > r1 }
                    return $0.item.foundersCutScore > $1.item.foundersCutScore
                }
            }
        }

        cachedFilteredTitles = keyed.map(\.item)

        if cachedFilteredTitles.isEmpty && hasQuery {
            closestMatches = CineSearchMatcher.findClosestMatches(
                items: allTitles,
                index: searchIndex,
                query: trimmedQuery,
                limit: 8
            )
        } else {
            closestMatches = []
        }
    }

    private var gridColumns: [GridItem] {
        let minWidth: CGFloat = sizeClass == .regular ? 185 : 156
        return [GridItem(.adaptive(minimum: minWidth, maximum: 230), spacing: 14)]
    }

    var body: some View {
        NavigationStack {
            ZStack {
                CinemaTheme.background.ignoresSafeArea()

                if isLoading && allTitles.isEmpty {
                    ProgressView("Loading catalog…")
                        .tint(CinemaTheme.goldText)
                        .foregroundStyle(CinemaTheme.textSecondary)
                } else {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 16) {
                            inlineSearchBar
                            filterToolbar
                            resultCountBar

                            if cachedFilteredTitles.isEmpty {
                                VStack(spacing: 20) {
                                    VStack(spacing: 12) {
                                        Image(systemName: "film.stack")
                                            .font(.largeTitle)
                                            .foregroundStyle(CinemaTheme.textMuted)
                                        Text(
                                            searchText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                                                ? "No matching titles"
                                                : "No exact match for “\(searchText.trimmingCharacters(in: .whitespacesAndNewlines))”"
                                        )
                                        .font(.headline.weight(.bold))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                        .multilineTextAlignment(.center)
                                        Text(
                                            closestMatches.isEmpty
                                                ? "Try clearing a filter or broadening your search."
                                                : "Check the closest matches below, or reset your filters."
                                        )
                                        .font(.caption)
                                        .foregroundStyle(CinemaTheme.textSecondary)
                                        .multilineTextAlignment(.center)
                                        Button("Reset All Filters") {
                                            resetFilters()
                                        }
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(.black)
                                        .padding(.horizontal, 16)
                                        .padding(.vertical, 8)
                                        .background(CinemaTheme.gold, in: Capsule())
                                    }
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, closestMatches.isEmpty ? 52 : 24)

                                    if !closestMatches.isEmpty {
                                        VStack(alignment: .leading, spacing: 12) {
                                            Label("CLOSEST MATCHES", systemImage: "sparkles")
                                                .font(.caption.weight(.black))
                                                .foregroundStyle(CinemaTheme.goldText)

                                            LazyVGrid(columns: gridColumns, spacing: 16) {
                                                ForEach(closestMatches) { item in
                                                    PosterCardView(
                                                        title: item,
                                                        highlightCritics: scoreSource == .critics,
                                                        onTap: { selectedTitle = item }
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            } else {
                                LazyVGrid(columns: gridColumns, spacing: 16) {
                                    ForEach(cachedFilteredTitles) { item in
                                        PosterCardView(
                                            title: item,
                                            highlightCritics: scoreSource == .critics,
                                            onTap: { selectedTitle = item }
                                        )
                                    }
                                }
                            }
                        }
                        .padding(.horizontal, sizeClass == .regular ? 28 : 16)
                        .padding(.top, 8)
                        .padding(.bottom, 32)
                    }
                    .scrollDismissesKeyboard(.interactively)
                    .refreshable {
                        if hasFullCatalog {
                            await loadFullCatalog()
                        } else {
                            await loadSmartFilteredSlice()
                        }
                    }
                }
            }
            .navigationTitle("Search")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if let onDismiss {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Done") {
                            onDismiss()
                        }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    }
                }
            }
            .navigationDestination(item: $selectedTitle) { title in
                TitleDetailView(initialTitle: title)
            }
        }
        .task {
            let consumedPreset = consumePendingPresetIfNeeded()
            if consumedPreset {
                if !hasFullCatalog {
                    await loadSmartFilteredSlice()
                }
            } else if allTitles.isEmpty {
                await loadFullCatalog()
            }
        }
        .onAppear {
            if consumePendingPresetIfNeeded(), !hasFullCatalog {
                Task { await loadSmartFilteredSlice() }
            }
        }
        .onChange(of: appState.pendingExplorePreset) { _, _ in
            if consumePendingPresetIfNeeded(), !hasFullCatalog {
                Task { await loadSmartFilteredSlice() }
            }
        }
        .onChange(of: currentServerSliceSignature) { _, newSig in
            if !hasFullCatalog, let loaded = loadedSliceSignature, loaded != newSig {
                Task { await loadFullCatalog() }
            }
        }
        .onChange(of: searchText) { _, newValue in
            if !hasFullCatalog && !isLoadingFullCatalog && !newValue.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                Task { await loadFullCatalog() }
            }
        }
        .onChange(of: filterSignature) { _, _ in
            recomputeFilteredTitles()
        }
        .onChange(of: appState.lastUpdatedTimestamp) { _, _ in
            if let updated = appState.lastUpdatedTitle,
               let idx = allTitles.firstIndex(where: { $0.id == updated.id }) {
                allTitles[idx] = updated
                recomputeFilteredTitles()
            }
        }
    }

    private var inlineSearchBar: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(isSearchFocused ? CinemaTheme.goldText : CinemaTheme.textMuted)

            TextField("Title, actor, genre, language…", text: $searchText)
                .font(.subheadline)
                .foregroundStyle(CinemaTheme.textPrimary)
                .focused($isSearchFocused)
                .submitLabel(.search)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)

            if !searchText.isEmpty {
                Button {
                    Haptics.selection()
                    searchText = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textMuted)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Clear search")
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 11)
        .background(CinemaTheme.surface, in: Capsule())
        .overlay(
            Capsule().strokeBorder(
                isSearchFocused ? CinemaTheme.goldText.opacity(0.65) : CinemaTheme.subtleBorder,
                lineWidth: isSearchFocused ? 1.2 : 1
            )
        )
    }

    private var filterToolbar: some View {
        VStack(alignment: .leading, spacing: 10) {
            // Row 1: Release Status + Type + Verdict Pills
            ScrollView(.horizontal, showsIndicators: false) {
                LiquidGlassGroup(spacing: 8) {
                    HStack(spacing: 8) {
                        filterPill("Reviewed", active: releaseStatus == .released, accent: CinemaTheme.indigo) {
                            releaseStatus = .released
                        }
                        filterPill(
                            upcomingCount > 0 ? "Coming Soon (\(upcomingCount))" : "Coming Soon",
                            active: releaseStatus == .upcoming,
                            accent: CinemaTheme.gold
                        ) {
                            releaseStatus = .upcoming
                            selectedTier = nil
                            windowDays = nil
                        }
                        filterPill("All Status", active: releaseStatus == .all, accent: CinemaTheme.indigo) {
                            releaseStatus = .all
                        }

                        if releaseStatus != .upcoming {
                            filterPill(
                                scoreSource == .critics ? "★ Critics' Choice ×" : "★ Critics' Choice",
                                active: scoreSource == .critics,
                                accent: CinemaTheme.purpleAccent
                            ) {
                                if scoreSource == .critics {
                                    scoreSource = .founders
                                    if sortOption == .critics { sortOption = .newest }
                                } else {
                                    scoreSource = .critics
                                    sortOption = .critics
                                }
                            }

                            filterPill(
                                windowDays == 30 ? "Last 30 Days ×" : "Last 30 Days",
                                active: windowDays == 30,
                                accent: CinemaTheme.emeraldText
                            ) {
                                windowDays = (windowDays == 30) ? nil : 30
                            }
                            if windowDays == 60 {
                                filterPill(
                                    "Last 60 Days ×",
                                    active: true,
                                    accent: CinemaTheme.emeraldText
                                ) {
                                    windowDays = nil
                                }
                            }
                        }

                        Divider()
                            .frame(height: 18)
                            .overlay(CinemaTheme.subtleBorder)

                        filterPill("All", active: selectedType == nil, accent: CinemaTheme.gold) {
                            selectedType = nil
                        }
                        filterPill("Movies", active: selectedType == .movie, accent: CinemaTheme.gold) {
                            selectedType = .movie
                        }
                        filterPill("TV Series", active: selectedType == .tvSeries, accent: CinemaTheme.gold) {
                            selectedType = .tvSeries
                        }

                        if releaseStatus != .upcoming {
                            Divider()
                                .frame(height: 18)
                                .overlay(CinemaTheme.subtleBorder)

                            ForEach(VerdictTier.allCases) { tier in
                                filterPill(
                                    tier.filterLabel,
                                    active: selectedTier == tier,
                                    accent: tier.accentColor
                                ) {
                                    selectedTier = (selectedTier == tier) ? nil : tier
                                }
                            }
                        }
                    }
                    .padding(.vertical, 2)
                }
            }

            // Row 2: Genre, Language, Year, Sort Menus
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    Menu {
                        Button("All Genres") { selectedGenre = "ALL" }
                        ForEach(availableGenres, id: \.self) { g in
                            Button(g) { selectedGenre = g }
                        }
                    } label: {
                        menuChip(
                            label: selectedGenre == "ALL" ? "Genre" : selectedGenre,
                            icon: "theatermasks",
                            active: selectedGenre != "ALL"
                        )
                    }

                    Menu {
                        Button("All Languages") { selectedLanguage = "ALL" }
                        ForEach(availableLanguages, id: \.self) { lang in
                            Button(lang) { selectedLanguage = lang }
                        }
                    } label: {
                        menuChip(
                            label: selectedLanguage == "ALL" ? "Language" : selectedLanguage,
                            icon: "globe",
                            active: selectedLanguage != "ALL"
                        )
                    }

                    Menu {
                        Button("All Years") { selectedYear = "ALL" }
                        ForEach(availableYears, id: \.self) { yr in
                            Button(String(yr)) { selectedYear = String(yr) }
                        }
                    } label: {
                        menuChip(
                            label: selectedYear == "ALL" ? "Year" : selectedYear,
                            icon: "calendar",
                            active: selectedYear != "ALL"
                        )
                    }

                    Menu {
                        ForEach(ExploreSortOption.allCases) { opt in
                            Button {
                                sortOption = opt
                            } label: {
                                if sortOption == opt {
                                    Label(opt.rawValue, systemImage: "checkmark")
                                } else {
                                    Text(opt.rawValue)
                                }
                            }
                        }
                    } label: {
                        menuChip(
                            label: sortOption.rawValue,
                            icon: "arrow.up.arrow.down",
                            active: true
                        )
                    }
                }
            }
        }
    }

    private var resultCountBar: some View {
        HStack {
            if isLoadingFullCatalog {
                HStack(spacing: 6) {
                    ProgressView()
                        .scaleEffect(0.75)
                        .tint(CinemaTheme.goldText)
                    Text("Loading full catalog…")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(CinemaTheme.textMuted)
                }
            } else {
                Text("Showing \(cachedFilteredTitles.count) of \(max(totalCatalogCount, allTitles.count)) titles")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(CinemaTheme.textMuted)
            }
            Spacer()
            if hasActiveFilters {
                Button {
                    Haptics.light()
                    resetFilters()
                } label: {
                    Label("Reset", systemImage: "arrow.counterclockwise")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.goldText)
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func filterPill(
        _ label: String,
        active: Bool,
        accent: Color,
        action: @escaping () -> Void
    ) -> some View {
        Button {
            Haptics.selection()
            action()
        } label: {
            Text(label)
                .font(.caption.weight(.bold))
                .foregroundStyle(active ? .black : CinemaTheme.textPrimary)
                .padding(.horizontal, 13)
                .padding(.vertical, 7.5)
                .background {
                    if active {
                        Capsule().fill(accent)
                    } else {
                        Color.clear.liquidGlassPill(interactive: true)
                    }
                }
        }
        .buttonStyle(.plain)
    }

    private func menuChip(label: String, icon: String, active: Bool) -> some View {
        HStack(spacing: 5) {
            Image(systemName: icon)
                .font(.caption2)
            Text(label)
                .font(.caption.weight(.semibold))
                .lineLimit(1)
            Image(systemName: "chevron.down")
                .font(.system(size: 9, weight: .bold))
        }
        .foregroundStyle(active ? CinemaTheme.goldText : CinemaTheme.textPrimary)
        .padding(.horizontal, 11)
        .padding(.vertical, 7)
        .liquidGlassPill(borderTint: active ? CinemaTheme.goldText : nil, interactive: true)
    }

    @discardableResult
    private func consumePendingPresetIfNeeded() -> Bool {
        guard let preset = appState.pendingExplorePreset else { return false }
        searchText = ""
        scoreSource = preset.source
        releaseStatus = preset.status
        selectedType = preset.type
        selectedTier = preset.tier
        windowDays = preset.windowDays
        selectedGenre = "ALL"
        selectedLanguage = "ALL"
        selectedYear = "ALL"
        sortOption = preset.sort
        appState.pendingExplorePreset = nil
        if !hasFullCatalog {
            loadedSliceSignature = nil
        }
        return true
    }

    private func resetFilters() {
        searchText = ""
        scoreSource = .founders
        releaseStatus = .released
        windowDays = nil
        selectedType = nil
        selectedTier = nil
        selectedGenre = "ALL"
        selectedLanguage = "ALL"
        selectedYear = "ALL"
        sortOption = .newest
        if !hasFullCatalog {
            Task { await loadFullCatalog() }
        }
    }

    /// Smart server-filtered fetch when entering Explore via any row's "See All ->" button:
    /// pulls ONLY titles matching that row's type/status/source/tier/window for instant opening.
    private func loadSmartFilteredSlice() async {
        let targetSig = currentServerSliceSignature
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let res = try await APIClient.shared.fetchFilteredTitles(
                type: selectedType,
                status: releaseStatus,
                source: scoreSource,
                tier: selectedTier,
                windowDays: windowDays
            )
            allTitles = res.titles
            loadedSliceSignature = targetSig
            rebuildFilterMetadata(serverTotal: res.totalCount, serverUpcoming: res.upcomingCount)
            recomputeFilteredTitles()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    /// Full catalog load used when opening Explore directly or widening filters beyond a "See All" slice.
    private func loadFullCatalog() async {
        if allTitles.isEmpty {
            isLoading = true
        } else {
            isLoadingFullCatalog = true
        }
        errorMessage = nil
        defer {
            isLoading = false
            isLoadingFullCatalog = false
        }
        do {
            allTitles = try await APIClient.shared.fetchAllTitles(includeUpcoming: true)
            hasFullCatalog = true
            loadedSliceSignature = nil
            rebuildFilterMetadata()
            recomputeFilteredTitles()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
