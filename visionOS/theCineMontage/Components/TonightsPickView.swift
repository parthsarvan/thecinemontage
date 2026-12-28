import SwiftUI

struct TonightsPickView: View {
    let defaultType: MediaType?
    let onSelect: (PublicTitleDTO) -> Void

    @State private var selectedPlatform = "all"
    @State private var selectedLang = "all"
    @State private var selectedGenre = "all"
    @State private var minScore = "3.5"
    @State private var isExpanded = false

    @State private var picks: [PublicTitleDTO] = []
    @State private var totalMatches = 0
    @State private var isLoading = false
    @State private var hasLoadedOnce = false
    @State private var shuffleOffset = 0

    private let platforms: [(id: String, label: String)] = [
        ("all", "Any Platform"),
        ("theater", "In Theaters"),
        ("netflix", "Netflix"),
        ("prime", "Prime Video"),
        ("apple", "Apple TV+"),
        ("disney", "Disney+ / Hotstar"),
        ("max", "Max"),
    ]

    private let languages: [(id: String, label: String)] = [
        ("all", "All Cinema"),
        ("english", "Hollywood"),
        ("hindi", "Bollywood"),
        ("south", "South Indian"),
        ("asian", "Korean / Japanese"),
    ]

    private let genres: [(id: String, label: String)] = [
        ("all", "Any Mood"),
        ("action", "Action"),
        ("thriller", "Thriller"),
        ("drama", "Drama"),
        ("sci-fi", "Sci-Fi"),
        ("comedy", "Comedy"),
        ("crime", "Crime"),
        ("horror", "Horror"),
    ]

    private let minScores: [(id: String, label: String)] = [
        ("3", "3.0+ Good"),
        ("3.5", "3.5+ Big Screen"),
        ("4", "4.0+ Must-Watch"),
    ]

    private var displayedPicks: [PublicTitleDTO] {
        guard !picks.isEmpty else { return [] }
        let start = shuffleOffset % picks.count
        var rotated = Array(picks[start...]) + Array(picks[..<start])
        if rotated.count > 10 {
            rotated = Array(rotated.prefix(10))
        }
        return rotated
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            // Header
            HStack(alignment: .center, spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    Label("10-SECOND FINDER", systemImage: "sparkles")
                        .font(.caption2.weight(.black))
                        .foregroundStyle(CinemaTheme.goldText)
                    Text("Tonight's Pick")
                        .font(.title3.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                }

                Spacer()

                Button {
                    Haptics.light()
                    withAnimation(.spring(duration: 0.25)) {
                        isExpanded.toggle()
                    }
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "slider.horizontal.3")
                            .font(.caption.weight(.bold))
                        Text(isExpanded ? "Hide Filters" : "Filters")
                            .font(.caption.weight(.bold))
                    }
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                    .liquidGlassPill(interactive: true)
                }
                .buttonStyle(.plain)

                Button {
                    Haptics.selection()
                    if picks.count > 1 {
                        withAnimation(.easeInOut(duration: 0.2)) {
                            shuffleOffset = (shuffleOffset + 3) % picks.count
                        }
                    } else {
                        Task { await loadPicks() }
                    }
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "shuffle")
                            .font(.caption.weight(.bold))
                        Text("Shuffle")
                            .font(.caption.weight(.black))
                    }
                    .foregroundStyle(.black)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                    .background(CinemaTheme.gold, in: Capsule())
                }
                .buttonStyle(.plain)
            }

            // Always-visible Platform Quick Bar
            pillRow(title: nil, items: platforms, selection: $selectedPlatform)

            // Expandable Cinema / Mood / Min Score Filters
            if isExpanded {
                VStack(alignment: .leading, spacing: 10) {
                    pillRow(title: "CINEMA", items: languages, selection: $selectedLang)
                    pillRow(title: "MOOD / GENRE", items: genres, selection: $selectedGenre)
                    pillRow(title: "MINIMUM VERDICT", items: minScores, selection: $minScore)
                }
                .transition(.opacity.combined(with: .move(edge: .top)))
            }

            // Results strip
            if isLoading && !hasLoadedOnce {
                HStack(spacing: 10) {
                    ProgressView().tint(CinemaTheme.goldText)
                    Text("Finding tonight's best watches…")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(CinemaTheme.textMuted)
                }
                .frame(maxWidth: .infinity, minHeight: 120)
            } else if displayedPicks.isEmpty {
                VStack(spacing: 8) {
                    Text("No exact matches for that combo")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("Try loosening the platform or minimum verdict filter.")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textSecondary)
                    Button("Reset Filters") {
                        Haptics.light()
                        selectedPlatform = "all"
                        selectedLang = "all"
                        selectedGenre = "all"
                        minScore = "3"
                    }
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.black)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 7)
                    .background(CinemaTheme.gold, in: Capsule())
                    .buttonStyle(.plain)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 18)
            } else {
                HStack {
                    Text("\(totalMatches) curated \(totalMatches == 1 ? "match" : "matches")")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(CinemaTheme.textMuted)
                    Spacer()
                    if isLoading {
                        ProgressView().scaleEffect(0.7).tint(CinemaTheme.goldText)
                    }
                }

                // Feature #5: Curved 3D Spatial Cinema Arc — cards gently rotate & lift forward in Z-depth!
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 18) {
                        ForEach(displayedPicks) { item in
                            Button {
                                onSelect(item)
                            } label: {
                                PosterCardView(title: item, fixedWidth: 180)
                            }
                            .buttonStyle(.plain)
                            .scrollTransition(.interactive, axis: .horizontal) { content, phase in
                                content
                                    .rotation3DEffect(
                                        .degrees(phase.value * -16),
                                        axis: (x: 0, y: 1, z: 0)
                                    )
                                    .scaleEffect(1.0 - abs(phase.value) * 0.08)
                                    .opacity(1.0 - abs(phase.value) * 0.18)
                                    .offset(z: (1.0 - min(1.0, abs(phase.value))) * 30)
                            }
                        }
                    }
                    .padding(.horizontal, 18)
                    .padding(.vertical, 16)
                }
            }
        }
        .padding(16)
        .cinemaCard(cornerRadius: 22, accentBorder: CinemaTheme.gold.opacity(0.45))
        .task(id: "\(selectedPlatform)-\(selectedLang)-\(selectedGenre)-\(minScore)-\(defaultType?.rawValue ?? "ALL")") {
            await loadPicks()
        }
    }

    private func pillRow(
        title: String?,
        items: [(id: String, label: String)],
        selection: Binding<String>
    ) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            if let title {
                Text(title)
                    .font(.system(size: 10, weight: .heavy))
                    .foregroundStyle(CinemaTheme.textMuted)
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 7) {
                    ForEach(items, id: \.id) { option in
                        let active = selection.wrappedValue == option.id
                        Button {
                            Haptics.selection()
                            selection.wrappedValue = option.id
                        } label: {
                            Text(option.label)
                                .font(.caption.weight(active ? .black : .semibold))
                                .foregroundStyle(active ? .black : CinemaTheme.textPrimary)
                                .padding(.horizontal, 11)
                                .padding(.vertical, 6)
                                .background(
                                    active ? CinemaTheme.gold : CinemaTheme.subtleFill,
                                    in: Capsule()
                                )
                                .overlay(
                                    Capsule()
                                        .strokeBorder(
                                            active ? Color.clear : CinemaTheme.subtleBorder,
                                            lineWidth: 0.8
                                        )
                                )
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private func loadPicks() async {
        isLoading = true
        defer {
            isLoading = false
            hasLoadedOnce = true
        }
        do {
            let res = try await APIClient.shared.fetchPicks(
                platform: selectedPlatform,
                type: defaultType?.rawValue ?? "ALL",
                lang: selectedLang,
                genre: selectedGenre,
                minScore: minScore
            )
            self.picks = res.picks
            self.totalMatches = res.totalMatches
            self.shuffleOffset = 0
        } catch {
            // Keep existing picks on transient error
        }
    }
}
