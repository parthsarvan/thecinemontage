import SwiftUI

enum ExploreSortOption: String, CaseIterable, Identifiable {
    case newest = "Newest Release"
    case foundersCut = "Highest Founder's Cut"
    case critics = "Highest Approved Critics"
    case room = "Highest The Room"

    var id: String { rawValue }
}

enum ExploreReleaseStatus: String, CaseIterable, Identifiable {
    case released = "Reviewed"
    case upcoming = "Coming Soon"
    case all = "All Status"

    var id: String { rawValue }
}

struct ExploreView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.horizontalSizeClass) private var sizeClass

    @State private var allTitles: [PublicTitleDTO] = []
    @State private var cachedFilteredTitles: [PublicTitleDTO] = []
    @State private var availableGenres: [String] = []
    @State private var availableLanguages: [String] = []
    @State private var availableYears: [Int] = []
    @State private var upcomingCount: Int = 0
    @State private var isLoading = true
    @State private var errorMessage: String?

    @State private var searchText = ""
    @State private var releaseStatus: ExploreReleaseStatus = .released
    @State private var scoreSource: ExploreScoreSource = .founders
    @State private var windowDays: Int? = nil
    @State private var selectedType: MediaType? = nil
    @State private var selectedTier: VerdictTier? = nil
    @State private var selectedGenre: String = "ALL"
    @State private var selectedLanguage: String = "ALL"
    @State private var selectedYear: String = "ALL"
    @State private var sortOption: ExploreSortOption = .newest
    @State private var hasFullCatalogLoaded = false

    @State private var selectedTitle: PublicTitleDTO?

    private var hasActiveFilters: Bool {
        releaseStatus != .released ||
        scoreSource != .founders ||
        windowDays != nil ||
        selectedType != nil ||
        selectedTier != nil ||
        selectedGenre != "ALL" ||
        selectedLanguage != "ALL" ||
        selectedYear != "ALL" ||
        !searchText.trimmingCharacters(in: .whitespaces).isEmpty
    }

    private var filterSignature: String {
        "\(allTitles.count)|\(releaseStatus.rawValue)|\(scoreSource.rawValue)|\(windowDays ?? 0)|\(selectedType?.rawValue ?? "ALL")|\(selectedTier?.rawValue ?? "ALL")|\(selectedGenre)|\(selectedLanguage)|\(selectedYear)|\(sortOption.rawValue)|\(searchText)"
    }

    private func rebuildFilterMetadata() {
        availableGenres = Array(Set(allTitles.flatMap { $0.genres })).sorted()
        availableLanguages = Array(Set(allTitles.map { $0.language })).sorted()
        availableYears = Array(Set(allTitles.map { $0.releaseYear })).sorted(by: >)
        upcomingCount = allTitles.filter { $0.isUpcomingRelease }.count
    }

    /// Runs ONLY when filter criteria or catalog actually change (never during scrolling!),
    /// and pre-computes each item's releaseTimestamp once (O(N) instead of O(N log N) DateFormatter calls).
    private func recomputeFilteredTitles() {
        let q = searchText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let nowTs = Date().timeIntervalSince1970
        let maxFutureTs = nowTs + 7 * 86_400
        let minWindowTs: TimeInterval? = windowDays.map { nowTs - Double($0) * 86_400 }

        var keyed: [(item: PublicTitleDTO, ts: TimeInterval)] = []
        keyed.reserveCapacity(allTitles.count)

        for item in allTitles {
            if releaseStatus == .released && item.isUpcomingRelease { continue }
            if releaseStatus == .upcoming && !item.isUpcomingRelease { continue }
            if let selectedType, item.type != selectedType { continue }
            if scoreSource == .critics {
                guard let cv = item.criticVerdict, item.criticScore != nil else { continue }
                if releaseStatus != .upcoming, let selectedTier, cv.tier != selectedTier { continue }
            } else if releaseStatus != .upcoming, let selectedTier {
                if item.isUpcomingRelease || item.foundersCutVerdict.tier != selectedTier { continue }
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
            if !q.isEmpty {
                let matches = item.title.lowercased().contains(q)
                    || item.language.lowercased().contains(q)
                    || String(item.releaseYear).contains(q)
                    || item.genres.contains(where: { $0.lowercased().contains(q) })
                    || item.castMembers.contains(where: { $0.lowercased().contains(q) })
                if !matches { continue }
            }
            let ts = item.releaseTimestamp
            if let minWindowTs, releaseStatus != .upcoming {
                if item.isUpcomingRelease || ts < minWindowTs || ts > maxFutureTs {
                    continue
                }
            }
            keyed.append((item, ts))
        }

        if releaseStatus == .upcoming {
            keyed.sort {
                if $0.ts != $1.ts { return $0.ts < $1.ts }
                return $0.item.waitingCount > $1.item.waitingCount
            }
        } else {
            switch sortOption {
            case .newest:
                keyed.sort {
                    if $0.ts != $1.ts { return $0.ts > $1.ts }
                    return $0.item.foundersCutScore > $1.item.foundersCutScore
                }
            case .foundersCut:
                keyed.sort {
                    if abs($0.item.foundersCutScore - $1.item.foundersCutScore) > 1e-6 {
                        return $0.item.foundersCutScore > $1.item.foundersCutScore
                    }
                    return $0.ts > $1.ts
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
                            filterToolbar
                            resultCountBar

                            if cachedFilteredTitles.isEmpty {
                                VStack(spacing: 12) {
                                    Image(systemName: "film.stack")
                                        .font(.largeTitle)
                                        .foregroundStyle(CinemaTheme.textMuted)
                                    Text("No matching titles")
                                        .font(.headline.weight(.bold))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                    Text("Try clearing a filter or broadening your search.")
                                        .font(.caption)
                                        .foregroundStyle(CinemaTheme.textSecondary)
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
                                .padding(.vertical, 52)
                            } else {
                                LazyVGrid(columns: gridColumns, spacing: 16) {
                                    ForEach(cachedFilteredTitles) { item in
                                        Button {
                                            Haptics.light()
                                            selectedTitle = item
                                        } label: {
                                            PosterCardView(
                                                title: item,
                                                highlightCritics: scoreSource == .critics
                                            )
                                        }
                                        .buttonStyle(.plain)
                                    }
                                }
                            }
                        }
                        .padding(.horizontal, sizeClass == .regular ? 28 : 16)
                        .padding(.top, 8)
                        .padding(.bottom, 32)
                    }
                    .refreshable {
                        await loadTitles()
                    }
                }
            }
            .spatialNavTitle("Explore")
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    ScreeningDimToggleButton(compact: true)
                    QuickActionsToolbarMenu()
                }
            }
            .searchable(text: $searchText, prompt: "Title, actor, genre, language…")
            .navigationDestination(item: $selectedTitle) { title in
                TitleDetailView(initialTitle: title)
            }
        }
        // Top Floating Spatial Filter Ornament above the poster wall (auto-hides on Title Detail)
        .ornament(
            visibility: selectedTitle == nil ? .visible : .hidden,
            attachmentAnchor: .scene(.top),
            contentAlignment: .center
        ) {
            HStack(spacing: 8) {
                ornamentChip("Reviewed", active: releaseStatus == .released) {
                    releaseStatus = .released
                }
                ornamentChip(
                    upcomingCount > 0 ? "Coming Soon (\(upcomingCount))" : "Coming Soon",
                    active: releaseStatus == .upcoming
                ) {
                    releaseStatus = .upcoming
                    selectedTier = nil
                    windowDays = nil
                }
                ornamentChip("All Status", active: releaseStatus == .all) {
                    releaseStatus = .all
                }
                if releaseStatus != .upcoming {
                    Button {
                        Haptics.selection()
                        if scoreSource == .critics {
                            scoreSource = .founders
                            if sortOption == .critics { sortOption = .newest }
                        } else {
                            scoreSource = .critics
                            sortOption = .critics
                        }
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "star.fill")
                                .font(.system(size: 9.5, weight: .bold))
                            Text("Critics' Choice")
                                .font(.caption.weight(scoreSource == .critics ? .black : .semibold))
                        }
                        .foregroundStyle(scoreSource == .critics ? .white : CinemaTheme.purpleAccent)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(
                            scoreSource == .critics ? CinemaTheme.purpleAccent : CinemaTheme.purpleAccent.opacity(0.14),
                            in: Capsule()
                        )
                    }
                    .buttonStyle(.plain)
                    .hoverEffect(.highlight)

                    ornamentChip(
                        windowDays == 30 ? "Last 30 Days ×" : "Last 30 Days",
                        active: windowDays == 30
                    ) {
                        windowDays = (windowDays == 30) ? nil : 30
                    }
                    if windowDays == 60 {
                        ornamentChip("Last 60 Days ×", active: true) {
                            windowDays = nil
                        }
                    }
                }
                Divider().frame(height: 18)
                ornamentChip("All", active: selectedType == nil) { selectedType = nil }
                ornamentChip("Movies", active: selectedType == .movie) { selectedType = .movie }
                ornamentChip("TV Series", active: selectedType == .tvSeries) { selectedType = .tvSeries }
                if hasActiveFilters {
                    Divider().frame(height: 18)
                    Button("Reset") { resetFilters() }
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.goldText)
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .glassBackgroundEffect(in: Capsule())
        }
        .task {
            let appliedPreset = consumePendingPresetIfNeeded()
            if !appliedPreset && allTitles.isEmpty {
                await loadTitles(forceFull: true)
            }
        }
        .onAppear {
            _ = consumePendingPresetIfNeeded()
        }
        .onChange(of: appState.pendingExplorePreset) { _, _ in
            _ = consumePendingPresetIfNeeded()
        }
        .onChange(of: filterSignature) { _, _ in
            recomputeFilteredTitles()
            if !hasFullCatalogLoaded && !isLoading && allTitles.isEmpty == false && (
                !searchText.trimmingCharacters(in: .whitespaces).isEmpty ||
                selectedGenre != "ALL" ||
                selectedLanguage != "ALL" ||
                selectedYear != "ALL"
            ) {
                Task { await loadTitles(forceFull: true) }
            }
        }
        .onChange(of: appState.lastUpdatedTimestamp) { _, _ in
            if let updated = appState.lastUpdatedTitle,
               let idx = allTitles.firstIndex(where: { $0.id == updated.id }) {
                allTitles[idx] = updated
                recomputeFilteredTitles()
            }
        }
    }

    private var filterToolbar: some View {
        VStack(alignment: .leading, spacing: 10) {
            // Row 1: Verdict Tier pills (Status / Window / Type live in the top floating spatial ornament)
            if releaseStatus != .upcoming {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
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
            Text("Showing \(cachedFilteredTitles.count) of \(allTitles.count) titles")
                .font(.caption.weight(.medium))
                .foregroundStyle(CinemaTheme.textMuted)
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

    private func ornamentChip(_ title: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.caption.weight(active ? .black : .semibold))
                .foregroundStyle(active ? .black : CinemaTheme.textPrimary)
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(active ? CinemaTheme.gold : CinemaTheme.subtleFill, in: Capsule())
        }
        .buttonStyle(.plain)
        .hoverEffect(.highlight)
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
        releaseStatus = preset.status
        scoreSource = preset.source
        selectedType = preset.type
        selectedTier = preset.tier
        windowDays = preset.windowDays
        selectedGenre = "ALL"
        selectedLanguage = "ALL"
        selectedYear = "ALL"
        sortOption = preset.sort
        appState.pendingExplorePreset = nil
        if !hasFullCatalogLoaded {
            Task { await loadFilteredSlice(for: preset) }
            return true
        }
        recomputeFilteredTitles()
        return false
    }

    private func resetFilters() {
        searchText = ""
        releaseStatus = .released
        scoreSource = .founders
        windowDays = nil
        selectedType = nil
        selectedTier = nil
        selectedGenre = "ALL"
        selectedLanguage = "ALL"
        selectedYear = "ALL"
        sortOption = .newest
        if !hasFullCatalogLoaded {
            Task { await loadTitles(forceFull: true) }
        }
    }

    private func loadFilteredSlice(for preset: ExploreFilterPreset) async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let slice = try await APIClient.shared.fetchFilteredTitles(
                type: preset.type,
                status: preset.status,
                tier: preset.tier,
                windowDays: preset.windowDays,
                source: preset.source,
                sort: preset.sort
            )
            allTitles = slice
            hasFullCatalogLoaded = false
            rebuildFilterMetadata()
            recomputeFilteredTitles()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func loadTitles(forceFull: Bool = false) async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            allTitles = try await APIClient.shared.fetchAllTitles()
            hasFullCatalogLoaded = true
            rebuildFilterMetadata()
            recomputeFilteredTitles()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
