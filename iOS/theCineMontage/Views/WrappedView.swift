import SwiftUI

struct WrappedView: View {
    @Environment(AppState.self) private var appState

    @State private var selectedYear: Int = Calendar.current.component(.year, from: Date())
    @State private var wrapped: WrappedDTO?
    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var selectedTitle: PublicTitleDTO?
    @State private var isOpeningTitle = false
    @State private var storyImage: UIImage?
    @State private var showStoryShareSheet = false

    private var availableYears: [Int] {
        let current = Calendar.current.component(.year, from: Date())
        return [current, current - 1]
    }

    var body: some View {
        ZStack {
            CinemaTheme.background.ignoresSafeArea()

            if appState.user == nil {
                guestPrompt
            } else if isLoading && wrapped == nil {
                VStack(spacing: 12) {
                    ProgressView().tint(CinemaTheme.goldText)
                    Text("Building your CineMontage Wrapped…")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textMuted)
                }
            } else if let errorMessage, wrapped == nil {
                VStack(spacing: 12) {
                    Text(errorMessage)
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textSecondary)
                    Button("Try Again") {
                        Task { await loadWrapped() }
                    }
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.black)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 9)
                    .background(CinemaTheme.gold, in: Capsule())
                    .buttonStyle(.plain)
                }
            } else if let wrapped {
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        // Year Switcher
                        Picker("Year", selection: $selectedYear) {
                            ForEach(availableYears, id: \.self) { yr in
                                Text(String(yr)).tag(yr)
                            }
                        }
                        .pickerStyle(.segmented)

                        // Persona Hero + Share Story Card CTA
                        personaHero(wrapped)

                        // Core Stats 2x2 Grid
                        LazyVGrid(
                            columns: [GridItem(.flexible()), GridItem(.flexible())],
                            spacing: 12
                        ) {
                            statCard(value: "\(wrapped.totalTitles)", label: "Titles Watched", icon: "film.fill", accent: CinemaTheme.gold)
                            statCard(value: "\(wrapped.totalHours)h", label: "Hours in Cinema", icon: "clock.fill", accent: CinemaTheme.indigo)
                            statCard(value: "\(wrapped.reviewCount)", label: "Room Reviews", icon: "star.fill", accent: .green)
                            statCard(
                                value: wrapped.averageScore.map { "\(CineScoring.format($0))/5" } ?? "—",
                                label: "Average Rating",
                                icon: "chart.bar.fill",
                                accent: .orange
                            )
                        }

                        // Where You Watched Breakdown
                        venueBreakdownCard(wrapped)

                        // Top Genres & Languages
                        if !wrapped.topGenres.isEmpty || !wrapped.topLanguages.isEmpty {
                            tasteTagsCard(wrapped)
                        }

                        // #1 Highest Rated Title
                        if let top = wrapped.highestRatedTitle {
                            highestRatedCard(top)
                        }

                        // Watch Diary Timeline
                        diaryTimelineSection(wrapped)
                    }
                    .padding(16)
                    .padding(.bottom, 30)
                }
                .refreshable {
                    await loadWrapped()
                }
            }

            if isOpeningTitle {
                Color.black.opacity(0.4).ignoresSafeArea()
                ProgressView().controlSize(.large).tint(CinemaTheme.gold)
            }
        }
        .navigationTitle("Diary & Wrapped")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(item: $selectedTitle) { title in
            TitleDetailView(initialTitle: title)
        }
        .sheet(isPresented: $showStoryShareSheet) {
            if let storyImage, let wrapped {
                WrappedStoryPreviewSheet(image: storyImage, year: wrapped.year)
            }
        }
        .task(id: "\(appState.user?.userId ?? "guest")-\(selectedYear)") {
            if appState.user != nil {
                await loadWrapped()
            }
        }
    }

    private var guestPrompt: some View {
        VStack(spacing: 14) {
            Image(systemName: "sparkles.tv.fill")
                .font(.system(size: 48))
                .foregroundStyle(CinemaTheme.goldText)
            Text("Watch Diary & Wrapped")
                .font(.title2.weight(.black))
                .foregroundStyle(CinemaTheme.textPrimary)
            Text("Log every movie and series you watch by venue — IMAX, Theater, or Couch — and export your yearly CineMontage Wrapped card for free.")
                .font(.subheadline)
                .foregroundStyle(CinemaTheme.textSecondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 12)
            Button("Sign In or Join Free") {
                appState.presentAuth(.register)
            }
            .font(.subheadline.weight(.black))
            .foregroundStyle(.black)
            .padding(.horizontal, 24)
            .padding(.vertical, 12)
            .background(CinemaTheme.gold, in: Capsule())
            .buttonStyle(.plain)
        }
        .padding(24)
    }

    private func personaHero(_ w: WrappedDTO) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label("CINEMONTAGE WRAPPED \(String(w.year))", systemImage: "sparkles")
                    .font(.caption2.weight(.black))
                    .foregroundStyle(CinemaTheme.goldText)
                Spacer()
                Text("\(w.movieCount)M • \(w.seriesCount)TV")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(CinemaTheme.textMuted)
            }

            Text(w.persona)
                .font(.title.weight(.black))
                .foregroundStyle(CinemaTheme.textPrimary)

            Text("\(w.memberName) • \(w.totalTitles) titles logged in \(String(w.year))")
                .font(.caption.weight(.semibold))
                .foregroundStyle(CinemaTheme.textSecondary)

            Button {
                Haptics.light()
                renderWrappedStory(w)
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: "square.and.arrow.up")
                    Text("Share 9:16 Wrapped Story Card")
                        .font(.subheadline.weight(.black))
                }
                .foregroundStyle(.black)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 12)
                .background(CinemaTheme.gold, in: Capsule())
            }
            .buttonStyle(.plain)
        }
        .padding(18)
        .cinemaCard(cornerRadius: 22, accentBorder: CinemaTheme.indigo)
    }

    private func statCard(value: String, label: String, icon: String, accent: Color) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Image(systemName: icon)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(accent)
            Text(value)
                .font(.title2.weight(.black).monospacedDigit())
                .foregroundStyle(CinemaTheme.textPrimary)
            Text(label)
                .font(.caption2.weight(.semibold))
                .foregroundStyle(CinemaTheme.textMuted)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cinemaCard(cornerRadius: 16)
    }

    private func venueBreakdownCard(_ w: WrappedDTO) -> some View {
        let total = max(1, w.venueCounts.IMAX + w.venueCounts.THEATER + w.venueCounts.COUCH)
        let rows: [(WatchVenue, Int, Color)] = [
            (.imax, w.venueCounts.IMAX, CinemaTheme.emeraldText),
            (.theater, w.venueCounts.THEATER, CinemaTheme.goldText),
            (.couch, w.venueCounts.COUCH, CinemaTheme.indigo),
        ]

        return VStack(alignment: .leading, spacing: 12) {
            Text("Where You Watched")
                .font(.headline.weight(.black))
                .foregroundStyle(CinemaTheme.textPrimary)

            ForEach(rows, id: \.0) { venue, count, color in
                VStack(alignment: .leading, spacing: 5) {
                    HStack {
                        Label(venue.label, systemImage: venue.sfSymbol)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        Spacer()
                        Text("\(count)")
                            .font(.caption.weight(.black).monospacedDigit())
                            .foregroundStyle(color)
                    }
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Capsule().fill(CinemaTheme.subtleFill)
                            Capsule()
                                .fill(color)
                                .frame(width: max(count > 0 ? 12 : 0, geo.size.width * CGFloat(count) / CGFloat(total)))
                        }
                    }
                    .frame(height: 8)
                }
            }
        }
        .padding(16)
        .cinemaCard(cornerRadius: 18)
    }

    private func tasteTagsCard(_ w: WrappedDTO) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if !w.topGenres.isEmpty {
                Text("TOP GENRES")
                    .font(.caption2.weight(.black))
                    .foregroundStyle(CinemaTheme.textMuted)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(w.topGenres) { g in
                            Text("\(g.name) • \(g.count)")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .padding(.horizontal, 11)
                                .padding(.vertical, 6)
                                .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
                                .overlay(Capsule().strokeBorder(CinemaTheme.goldText.opacity(0.35), lineWidth: 0.8))
                        }
                    }
                }
            }

            if !w.topLanguages.isEmpty {
                Text("CINEMA LANGUAGES")
                    .font(.caption2.weight(.black))
                    .foregroundStyle(CinemaTheme.textMuted)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(w.topLanguages) { lang in
                            Text("\(lang.name) • \(lang.count)")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .padding(.horizontal, 11)
                                .padding(.vertical, 6)
                                .background(CinemaTheme.indigo.opacity(0.14), in: Capsule())
                                .overlay(Capsule().strokeBorder(CinemaTheme.indigo.opacity(0.38), lineWidth: 0.8))
                        }
                    }
                }
            }
        }
        .padding(16)
        .cinemaCard(cornerRadius: 18)
    }

    private func highestRatedCard(_ top: WrappedTopTitleDTO) -> some View {
        Button {
            Haptics.light()
            Task { await openTitle(slug: top.slug) }
        } label: {
            HStack(spacing: 14) {
                CachedAsyncImage(urlString: top.posterUrl) {
                    RoundedRectangle(cornerRadius: 10).fill(CinemaTheme.elevated)
                }
                .frame(width: 62, height: 92)
                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

                VStack(alignment: .leading, spacing: 5) {
                    Label("YOUR #1 TITLE OF THE YEAR", systemImage: "crown.fill")
                        .font(.system(size: 10, weight: .black))
                        .foregroundStyle(CinemaTheme.goldText)
                    Text(top.title)
                        .font(.headline.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("\(CineScoring.format(top.score)) / 5 • \(top.verdict.shortTag)")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(top.verdict.tier.accentColor)
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(CinemaTheme.textMuted)
            }
            .padding(14)
            .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.goldText)
        }
        .buttonStyle(.plain)
    }

    private func diaryTimelineSection(_ w: WrappedDTO) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Watch Diary (\(w.diaryTimeline.count))")
                .font(.title3.weight(.black))
                .foregroundStyle(CinemaTheme.textPrimary)

            if w.diaryTimeline.isEmpty {
                Text("Tap Log Watched (IMAX, Theater, or Couch) on any movie or TV series to start building your Watch Diary.")
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textMuted)
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cinemaCard(cornerRadius: 16)
            } else {
                ForEach(w.diaryTimeline) { entry in
                    HStack(spacing: 12) {
                        CachedAsyncImage(urlString: entry.title.posterUrl) {
                            RoundedRectangle(cornerRadius: 8).fill(CinemaTheme.elevated)
                        }
                        .frame(width: 44, height: 66)
                        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))

                        VStack(alignment: .leading, spacing: 3) {
                            Text(entry.title.title)
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .lineLimit(1)
                            HStack(spacing: 6) {
                                Label(entry.venue.shortLabel, systemImage: entry.venue.sfSymbol)
                                    .font(.caption2.weight(.bold))
                                    .foregroundStyle(CinemaTheme.goldText)
                                Text("• \(formattedDate(entry.watchedOn))")
                                    .font(.caption2)
                                    .foregroundStyle(CinemaTheme.textMuted)
                            }
                            if let myScore = entry.myScore {
                                Text("Your rating: \(CineScoring.format(myScore)) / 5")
                                    .font(.caption2.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.textSecondary)
                            }
                        }
                        .contentShape(Rectangle())
                        .onTapGesture {
                            Task { await openTitle(slug: entry.title.slug) }
                        }

                        Spacer()

                        Button {
                            Haptics.light()
                            Task {
                                await appState.removeDiary(titleId: entry.titleId)
                                await loadWrapped()
                            }
                        } label: {
                            Image(systemName: "trash")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textMuted)
                                .padding(8)
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(12)
                    .cinemaCard(cornerRadius: 14)
                }
            }
        }
    }

    private func loadWrapped() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            self.wrapped = try await APIClient.shared.fetchWrapped(year: selectedYear)
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }

    private func openTitle(slug: String) async {
        isOpeningTitle = true
        defer { isOpeningTitle = false }
        if let detail = try? await APIClient.shared.fetchTitleDetail(slug: slug) {
            selectedTitle = detail.title
        }
    }

    @MainActor
    private func renderWrappedStory(_ w: WrappedDTO) {
        let canvas = WrappedStoryCardCanvas(wrapped: w)
            .environment(\.colorScheme, .dark)
        let renderer = ImageRenderer(content: canvas)
        renderer.scale = 2.0
        if let img = renderer.uiImage {
            self.storyImage = img
            self.showStoryShareSheet = true
        }
    }

    private func formattedDate(_ isoString: String) -> String {
        guard let date = CineDateFormatters.parseISO(isoString) else { return "" }
        return CineDateFormatters.formatShortMonthDay(date)
    }
}

private struct WrappedStoryPreviewSheet: View {
    let image: UIImage
    let year: Int
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            VStack(spacing: 18) {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .frame(maxHeight: 460)
                    .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 20, style: .continuous)
                            .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                    )

                let transferable = Image(uiImage: image)
                ShareLink(
                    item: transferable,
                    preview: SharePreview("My \(year) theCineMontage Wrapped", image: transferable)
                ) {
                    HStack(spacing: 8) {
                        Image(systemName: "square.and.arrow.up")
                        Text("Share or Save Wrapped Card")
                            .font(.headline.weight(.black))
                    }
                    .foregroundStyle(.black)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
                    .background(CinemaTheme.gold, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .buttonStyle(.plain)
            }
            .padding(20)
            .frame(maxHeight: .infinity)
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle("\(String(year)) Wrapped Card")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
    }
}

private struct WrappedStoryCardCanvas: View {
    let wrapped: WrappedDTO

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [
                    Color(red: 0.08, green: 0.09, blue: 0.18),
                    Color(red: 0.03, green: 0.035, blue: 0.06),
                    Color(red: 0.09, green: 0.07, blue: 0.14),
                ],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )

            VStack(alignment: .leading, spacing: 26) {
                HStack {
                    HStack(spacing: 8) {
                        Image("BrandLogo")
                            .resizable()
                            .scaledToFill()
                            .frame(width: 34, height: 34)
                            .clipShape(RoundedRectangle(cornerRadius: 9, style: .continuous))
                        HStack(spacing: 0) {
                            Text("the").foregroundStyle(.white)
                            Text("Cine").foregroundStyle(CinemaTheme.gold)
                            Text("Montage").foregroundStyle(.white)
                        }
                        .font(.system(size: 20, weight: .black))
                    }
                    Spacer()
                    Text("WRAPPED \(String(wrapped.year))")
                        .font(.system(size: 12, weight: .black))
                        .foregroundStyle(.black)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(CinemaTheme.gold, in: Capsule())
                }

                VStack(alignment: .leading, spacing: 8) {
                    Text(wrapped.memberName.uppercased())
                        .font(.system(size: 13, weight: .heavy))
                        .foregroundStyle(CinemaTheme.gold)
                    Text(wrapped.persona)
                        .font(.system(size: 40, weight: .black))
                        .foregroundStyle(.white)
                        .fixedSize(horizontal: false, vertical: true)
                }

                HStack(spacing: 14) {
                    storyStat("\(wrapped.totalTitles)", "TITLES")
                    storyStat("\(wrapped.totalHours)h", "HOURS")
                    storyStat(wrapped.averageScore.map { CineScoring.format($0) } ?? "—", "AVG / 5")
                }

                VStack(alignment: .leading, spacing: 12) {
                    Text("WHERE I WATCHED")
                        .font(.system(size: 12, weight: .black))
                        .foregroundStyle(.white.opacity(0.6))
                    HStack(spacing: 12) {
                        venueChip("IMAX", wrapped.venueCounts.IMAX, Color(red: 0.06, green: 0.73, blue: 0.51))
                        venueChip("Theater", wrapped.venueCounts.THEATER, CinemaTheme.gold)
                        venueChip("Couch", wrapped.venueCounts.COUCH, CinemaTheme.indigo)
                    }
                }
                .padding(20)
                .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 20, style: .continuous))

                if let top = wrapped.highestRatedTitle {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("MY #1 TITLE OF \(String(wrapped.year))")
                            .font(.system(size: 12, weight: .black))
                            .foregroundStyle(CinemaTheme.gold)
                        Text(top.title)
                            .font(.system(size: 26, weight: .black))
                            .foregroundStyle(.white)
                        Text("\(CineScoring.format(top.score)) / 5 — \(top.verdict.message)")
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(top.verdict.tier.accentColor)
                    }
                    .padding(20)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(CinemaTheme.gold.opacity(0.1), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 20, style: .continuous)
                            .strokeBorder(CinemaTheme.gold.opacity(0.4), lineWidth: 1.2)
                    )
                }

                Spacer()

                HStack {
                    Text("100% Ad-Free Movie & TV Reviews")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(.white.opacity(0.65))
                    Spacer()
                    Text("thecinemontage.com")
                        .font(.system(size: 14, weight: .black))
                        .foregroundStyle(CinemaTheme.gold)
                }
            }
            .padding(36)
        }
        .frame(width: 540, height: 960)
    }

    private func storyStat(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(value)
                .font(.system(size: 32, weight: .black).monospacedDigit())
                .foregroundStyle(.white)
            Text(label)
                .font(.system(size: 11, weight: .heavy))
                .foregroundStyle(.white.opacity(0.55))
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    private func venueChip(_ label: String, _ count: Int, _ color: Color) -> some View {
        VStack(spacing: 4) {
            Text("\(count)")
                .font(.system(size: 26, weight: .black).monospacedDigit())
                .foregroundStyle(color)
            Text(label)
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(.white.opacity(0.8))
        }
        .frame(maxWidth: .infinity)
    }
}
