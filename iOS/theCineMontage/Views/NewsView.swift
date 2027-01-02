import SwiftUI

struct NewsView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.openURL) private var openURL

    @State private var activeCategory: String = "ALL"
    @State private var searchText: String = ""
    @State private var debouncedQuery: String = ""
    @State private var searchDebounceTask: Task<Void, Never>?

    @State private var categories: [NewsCategoryDTO] = NewsView.defaultCategories
    @State private var categoryCounts: [String: Int] = [:]
    @State private var spotlightClusters: [NewsSpotlightClusterDTO] = []
    @State private var partnerDispatches: [NewsItemDTO] = []
    @State private var sectionBriefings: [NewsSectionBriefingDTO] = []
    @State private var items: [NewsItemDTO] = []
    @State private var total: Int = 0
    @State private var page: Int = 1
    @State private var hasMore: Bool = false
    @State private var lastSyncedAt: String?

    @State private var isLoading = true
    @State private var isLoadingMore = false
    @State private var errorMessage: String?

    private static let defaultCategories: [NewsCategoryDTO] = [
        NewsCategoryDTO(key: "ALL", label: "Top Stories", shortLabel: "Top Stories", description: nil),
        NewsCategoryDTO(key: "TV_STREAMING", label: "TV & Streaming", shortLabel: "TV & Streaming", description: nil),
        NewsCategoryDTO(key: "HOLLYWOOD", label: "Hollywood", shortLabel: "Hollywood", description: nil),
        NewsCategoryDTO(key: "BOLLYWOOD", label: "Bollywood", shortLabel: "Bollywood", description: nil),
        NewsCategoryDTO(key: "ASIAN", label: "Asian", shortLabel: "Asian", description: nil),
        NewsCategoryDTO(key: "WORLDWIDE", label: "World Wide", shortLabel: "World Wide", description: nil),
        NewsCategoryDTO(key: "PARTNER_OUTLETS", label: "Partner Outlets", shortLabel: "Partner Outlets", description: nil),
    ]

    private static let todayFormatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "EEEE, MMMM d"
        return f
    }()

    private var todayLabel: String {
        Self.todayFormatter.string(from: Date())
    }

    private var showSpotlight: Bool {
        debouncedQuery.isEmpty && !spotlightClusters.isEmpty
    }

    private var leadCluster: NewsSpotlightClusterDTO? {
        showSpotlight ? spotlightClusters.first : nil
    }

    private var secondaryClusters: [NewsSpotlightClusterDTO] {
        guard showSpotlight, spotlightClusters.count > 1 else { return [] }
        return Array(spotlightClusters.dropFirst().prefix(4))
    }

    private var showcasedStoryIDs: Set<String> {
        guard showSpotlight else { return [] }
        var ids = Set<String>()
        for cluster in spotlightClusters.prefix(5) {
            ids.insert(cluster.leadStory.id)
            for rel in cluster.relatedStories {
                ids.insert(rel.id)
            }
        }
        return ids
    }

    private var wireItems: [NewsItemDTO] {
        let excluded = showcasedStoryIDs
        return items.filter { !excluded.contains($0.id) }
    }

    private var personalMatchCount: Int {
        guard !appState.watchlistIDs.isEmpty || !appState.notifyingIDs.isEmpty else { return 0 }
        var matched = Set<String>()
        for c in spotlightClusters {
            if appState.watchlistIDs.contains(c.title.id) || appState.notifyingIDs.contains(c.title.id) {
                matched.insert(c.title.id)
            }
        }
        for item in items {
            if let mt = item.matchedTitle,
               appState.watchlistIDs.contains(mt.id) || appState.notifyingIDs.contains(mt.id) {
                matched.insert(mt.id)
            }
        }
        return matched.count
    }

    private var showPartnerStrip: Bool {
        debouncedQuery.isEmpty && activeCategory == "ALL" && !partnerDispatches.isEmpty
    }

    private var showSectionBriefings: Bool {
        debouncedQuery.isEmpty && activeCategory == "ALL" && !sectionBriefings.isEmpty
    }

    var body: some View {
        NavigationStack {
            ScrollViewReader { scrollProxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 18) {
                        Color.clear
                            .frame(height: 0)
                            .id("news-top")

                        mastheadHeader
                        categoryPillsStrip
                            .zIndex(2)

                        if isLoading && items.isEmpty && spotlightClusters.isEmpty {
                            loadingSkeleton
                        } else if let errorMessage, items.isEmpty && spotlightClusters.isEmpty {
                            errorBanner(errorMessage)
                        } else {
                            if let lead = leadCluster {
                                spotlightSection(lead: lead, secondary: secondaryClusters)
                            }

                            if showPartnerStrip {
                                partnerDispatchesSection(scrollProxy: scrollProxy)
                            }

                            if showSectionBriefings {
                                sectionBriefingsSection(scrollProxy: scrollProxy)
                            }

                            latestWireSection
                            attributionFooter
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .padding(.bottom, 36)
                }
                .background(CinemaTheme.background.ignoresSafeArea())
                .navigationTitle("")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        SearchToolbarButton()
                    }
                }
                .refreshable {
                    await loadNews(reset: true)
                }
                .task {
                    if items.isEmpty && spotlightClusters.isEmpty {
                        await loadNews(reset: true)
                    }
                }
                .onChange(of: activeCategory) { _, _ in
                    Task { await loadNews(reset: true) }
                }
                .onChange(of: searchText) { _, newValue in
                    searchDebounceTask?.cancel()
                    let trimmed = newValue.trimmingCharacters(in: .whitespacesAndNewlines)
                    searchDebounceTask = Task {
                        try? await Task.sleep(for: .milliseconds(300))
                        guard !Task.isCancelled else { return }
                        if debouncedQuery != trimmed {
                            debouncedQuery = trimmed
                            await loadNews(reset: true)
                        }
                    }
                }
            }
        }
    }

    // MARK: - Compact Daily Masthead

    private var mastheadHeader: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center, spacing: 12) {
                Image(systemName: "newspaper.fill")
                    .font(.headline.weight(.bold))
                    .foregroundStyle(CinemaTheme.goldText)
                    .frame(width: 40, height: 40)
                    .background(CinemaTheme.gold.opacity(0.16), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .strokeBorder(CinemaTheme.goldText.opacity(0.35), lineWidth: 1)
                    )

                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 7) {
                        Text("Cinema & TV News")
                            .font(.title3.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        Text("Ad-Free")
                            .font(.system(size: 10, weight: .heavy))
                            .foregroundStyle(CinemaTheme.emeraldText)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 2.5)
                            .background(CinemaTheme.emeraldText.opacity(0.14), in: Capsule())
                            .overlay(Capsule().strokeBorder(CinemaTheme.emeraldText.opacity(0.3), lineWidth: 0.8))
                    }

                    HStack(spacing: 6) {
                        Text(todayLabel)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.textSecondary)
                        if let synced = relativeSyncedLabel {
                            Text("·")
                                .foregroundStyle(CinemaTheme.textMuted)
                            Text("Updated \(synced)")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textMuted)
                        }
                    }
                }
                Spacer(minLength: 0)
            }

            // Inline News Filter Search Bar
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(CinemaTheme.textMuted)
                TextField("Search movies, shows, outlets…", text: $searchText)
                    .font(.subheadline)
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .autocorrectionDisabled()
                if !searchText.isEmpty {
                    Button {
                        Haptics.light()
                        searchText = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(CinemaTheme.textMuted)
                    }
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 9)
            .background(CinemaTheme.surface, in: Capsule())
            .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1))
        }
    }

    private var relativeSyncedLabel: String? {
        guard let lastSyncedAt, let date = CineDateFormatters.parseISO(lastSyncedAt) else { return nil }
        let mins = max(0, Int(Date().timeIntervalSince(date) / 60))
        if mins < 1 { return "just now" }
        if mins < 60 { return "\(mins)m ago" }
        let hrs = mins / 60
        return "\(hrs)h ago"
    }

    // MARK: - 7 Category Pills

    private var categoryPillsStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(categories) { cat in
                    let isSelected = activeCategory == cat.key
                    let count = categoryCounts[cat.key] ?? 0
                    Button {
                        Haptics.light()
                        if activeCategory != cat.key {
                            activeCategory = cat.key
                        }
                    } label: {
                        HStack(spacing: 5) {
                            Text(cat.label)
                                .font(.caption.weight(.bold))
                            if count > 0 {
                                Text("\(count)")
                                    .font(.system(size: 10, weight: .heavy).monospacedDigit())
                                    .padding(.horizontal, 5.5)
                                    .padding(.vertical, 1.5)
                                    .background(
                                        isSelected ? Color.black.opacity(0.16) : CinemaTheme.subtleFill,
                                        in: Capsule()
                                    )
                            }
                        }
                        .foregroundStyle(isSelected ? .black : CinemaTheme.textSecondary)
                        .padding(.horizontal, 13)
                        .padding(.vertical, 8)
                        .background(
                            isSelected ? CinemaTheme.gold : CinemaTheme.surface,
                            in: Capsule()
                        )
                        .overlay(
                            Capsule().strokeBorder(
                                isSelected ? CinemaTheme.gold : CinemaTheme.subtleBorder,
                                lineWidth: 1
                            )
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.vertical, 2)
        }
    }

    // MARK: - Tier 1: In The Spotlight

    private func spotlightSection(
        lead: NewsSpotlightClusterDTO,
        secondary: [NewsSpotlightClusterDTO]
    ) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center) {
                sectionHeaderBar(title: "In The Spotlight", color: CinemaTheme.gold)
                Spacer(minLength: 8)
                if personalMatchCount > 0 {
                    Label(
                        "\(personalMatchCount) on your list",
                        systemImage: "bookmark.fill"
                    )
                    .font(.system(size: 10.5, weight: .heavy))
                    .foregroundStyle(CinemaTheme.goldText)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 4)
                    .background(CinemaTheme.gold.opacity(0.14), in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.goldText.opacity(0.35), lineWidth: 0.8))
                }
            }

            // Lead Spotlight Cluster Card
            VStack(alignment: .leading, spacing: 0) {
                titleVisualFrame(
                    title: lead.title,
                    storyCount: lead.totalStories,
                    height: 184,
                    large: true
                )

                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 6) {
                        sourceChip(name: lead.leadStory.sourceName, compact: false)
                        if let tag = lead.leadStory.topicTag {
                            topicTagBadge(tag)
                        }
                        Spacer(minLength: 4)
                        Text(lead.leadStory.relativeTime)
                            .font(.caption2)
                            .foregroundStyle(CinemaTheme.textMuted)
                    }

                    Button {
                        openNewsItem(lead.leadStory)
                    } label: {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(lead.leadStory.headline)
                                .font(.headline.weight(.heavy))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .multilineTextAlignment(.leading)
                                .lineLimit(3)

                            if let teaser = lead.leadStory.teaser, !teaser.isEmpty {
                                Text(teaser)
                                    .font(.caption)
                                    .foregroundStyle(CinemaTheme.textSecondary)
                                    .multilineTextAlignment(.leading)
                                    .lineLimit(2)
                            }

                            HStack(spacing: 4) {
                                Text("Read full story on \(lead.leadStory.sourceName)")
                                Image(systemName: "arrow.up.right")
                                    .font(.system(size: 10, weight: .bold))
                            }
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.goldText)
                            .padding(.top, 2)
                        }
                    }
                    .buttonStyle(.plain)

                    if !lead.relatedStories.isEmpty {
                        Divider().overlay(CinemaTheme.subtleBorder).padding(.vertical, 2)

                        Text("MORE COVERAGE ON \(lead.title.title.uppercased())")
                            .font(.system(size: 9.5, weight: .black))
                            .tracking(0.8)
                            .foregroundStyle(CinemaTheme.textMuted)

                        VStack(spacing: 8) {
                            ForEach(lead.relatedStories) { story in
                                Button {
                                    openNewsItem(story)
                                } label: {
                                    VStack(alignment: .leading, spacing: 4) {
                                        HStack(spacing: 6) {
                                            sourceChip(name: story.sourceName, compact: true)
                                            if let tag = story.topicTag {
                                                topicTagBadge(tag)
                                            }
                                            Spacer(minLength: 4)
                                            Text(story.relativeTime)
                                                .font(.system(size: 10))
                                                .foregroundStyle(CinemaTheme.textMuted)
                                        }
                                        Text(story.headline)
                                            .font(.caption.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                            .multilineTextAlignment(.leading)
                                            .lineLimit(2)
                                    }
                                    .padding(10)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                                            .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.7)
                                    )
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
                .padding(14)
            }
            .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
            )
            .shadow(color: CinemaTheme.cardShadow, radius: 10, y: 4)

            // Secondary Spotlight Horizontal Snap Carousel (resets to card #1 whenever tab changes!)
            if !secondary.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(alignment: .top, spacing: 12) {
                        ForEach(secondary) { cluster in
                            secondarySpotlightCard(cluster)
                                .frame(width: 292)
                        }
                    }
                    .scrollTargetLayout()
                    .padding(.vertical, 2)
                }
                .scrollTargetBehavior(.viewAligned)
                .id("spotlight-carousel-\(activeCategory)")
            }
        }
    }

    private func secondarySpotlightCard(_ cluster: NewsSpotlightClusterDTO) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            titleVisualFrame(
                title: cluster.title,
                storyCount: cluster.totalStories,
                height: 144,
                large: false
            )

            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 6) {
                    sourceChip(name: cluster.leadStory.sourceName, compact: true)
                    if let tag = cluster.leadStory.topicTag {
                        topicTagBadge(tag)
                    }
                    Spacer(minLength: 4)
                    Text(cluster.leadStory.relativeTime)
                        .font(.system(size: 10))
                        .foregroundStyle(CinemaTheme.textMuted)
                }

                Button {
                    openNewsItem(cluster.leadStory)
                } label: {
                    Text(cluster.leadStory.headline)
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .multilineTextAlignment(.leading)
                        .lineLimit(2)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.plain)

                if !cluster.relatedStories.isEmpty {
                    Divider().overlay(CinemaTheme.subtleBorder)
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(cluster.relatedStories.prefix(2)) { rel in
                            Button {
                                openNewsItem(rel)
                            } label: {
                                HStack(alignment: .top, spacing: 6) {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text("\(rel.sourceName) · \(rel.relativeTime)")
                                            .font(.system(size: 10, weight: .bold))
                                            .foregroundStyle(CinemaTheme.textMuted)
                                        Text(rel.headline)
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(CinemaTheme.textSecondary)
                                            .lineLimit(1)
                                    }
                                    Spacer(minLength: 4)
                                    Image(systemName: "arrow.up.right")
                                        .font(.system(size: 9.5, weight: .bold))
                                        .foregroundStyle(CinemaTheme.textMuted)
                                        .padding(.top, 2)
                                }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .padding(12)
        }
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }

    // MARK: - TMDB Visual Backdrop Frame (Zero Publisher Images!)

    private func titleVisualFrame(
        title: NewsMatchedTitleDTO,
        storyCount: Int,
        height: CGFloat,
        large: Bool
    ) -> some View {
        let imageURL = title.backdropUrl ?? title.posterUrl
        let isPosterFallback = (title.backdropUrl == nil)

        return Button {
            Haptics.light()
            appState.pendingDeepLinkSlug = title.slug
        } label: {
            Color.clear
                .frame(maxWidth: .infinity)
                .frame(height: height)
                .overlay {
                    ZStack {
                        CinemaTheme.heroBackground

                        if isPosterFallback {
                            CachedAsyncImage(urlString: imageURL, contentMode: .fill, maxPixelSize: 400) {
                                CinemaTheme.heroSurface
                            }
                            .blur(radius: 18)
                            .opacity(0.45)

                            CachedAsyncImage(urlString: imageURL, contentMode: .fit, maxPixelSize: 480) {
                                CinemaTheme.heroSurface
                            }
                            .padding(.vertical, 8)
                        } else {
                            CachedAsyncImage(urlString: imageURL, contentMode: .fill, maxPixelSize: 800) {
                                CinemaTheme.heroSurface
                            }
                        }
                    }
                }
                .clipped()
                .overlay {
                    LinearGradient(
                        colors: [
                            Color.black.opacity(0.28),
                            Color.black.opacity(0.35),
                            Color.black.opacity(0.92),
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                }
                .overlay {
                    VStack(alignment: .leading) {
                        // Top overlays: Story count + Watchlist/Tracking + All Available Score Pillars
                        HStack(alignment: .top, spacing: 6) {
                            HStack(spacing: 4) {
                                Image(systemName: "flame.fill")
                                    .font(.system(size: 9.5, weight: .bold))
                                    .foregroundStyle(CinemaTheme.gold)
                                Text(storyCount > 1 ? "\(storyCount) STORIES" : "IN THE NEWS")
                                    .font(.system(size: 9.5, weight: .black))
                                    .foregroundStyle(CinemaTheme.gold)
                            }
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(Color.black.opacity(0.68), in: Capsule())
                            .overlay(Capsule().strokeBorder(Color.white.opacity(0.2), lineWidth: 0.7))

                            personalBadge(titleId: title.id, overHero: true)

                            Spacer(minLength: 4)

                            titleScorePills(title: title, overHero: true)
                        }

                        Spacer(minLength: 8)

                        // Bottom overlays: Media type/year + Title + Verdict chip
                        HStack(alignment: .bottom, spacing: 8) {
                            VStack(alignment: .leading, spacing: 2) {
                                HStack(spacing: 4) {
                                    Image(systemName: title.type == .tvSeries ? "tv" : "film")
                                        .font(.system(size: 9.5, weight: .bold))
                                        .foregroundStyle(title.type == .tvSeries ? Color(red: 0.22, green: 0.74, blue: 0.97) : CinemaTheme.gold)
                                    Text("\(title.type.displayName) · \(String(title.releaseYear))")
                                        .font(.system(size: 10.5, weight: .semibold))
                                        .foregroundStyle(Color.white.opacity(0.8))
                                }
                                Text(title.title)
                                    .font(large ? .title3.weight(.black) : .subheadline.weight(.black))
                                    .foregroundStyle(.white)
                                    .lineLimit(1)
                            }

                            Spacer(minLength: 4)

                            HStack(spacing: 3) {
                                Text("Verdict")
                                Image(systemName: "chevron.right")
                                    .font(.system(size: 9, weight: .bold))
                            }
                            .font(.system(size: 10.5, weight: .bold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 5)
                            .background(Color.white.opacity(0.16), in: Capsule())
                            .overlay(Capsule().strokeBorder(Color.white.opacity(0.25), lineWidth: 0.8))
                        }
                    }
                    .padding(12)
                }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    // MARK: - Tier 2: Approved Critics Dispatches

    private func partnerDispatchesSection(scrollProxy: ScrollViewProxy) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                sectionHeaderBar(title: "From Our Approved Critics", color: CinemaTheme.emeraldText)
                Spacer()
                Button {
                    Haptics.light()
                    activeCategory = "PARTNER_OUTLETS"
                    withAnimation { scrollProxy.scrollTo("news-top", anchor: .top) }
                } label: {
                    HStack(spacing: 3) {
                        Text("View all")
                        Image(systemName: "chevron.right")
                            .font(.system(size: 10, weight: .bold))
                    }
                    .font(.caption.weight(.bold))
                    .foregroundStyle(CinemaTheme.goldText)
                }
            }

            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: 12) {
                    ForEach(partnerDispatches) { story in
                        partnerDispatchCard(story)
                            .frame(width: 256)
                    }
                }
                .scrollTargetLayout()
                .padding(.vertical, 2)
            }
            .scrollTargetBehavior(.viewAligned)
        }
    }

    private func partnerDispatchCard(_ story: NewsItemDTO) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if let mt = story.matchedTitle {
                Button {
                    Haptics.light()
                    appState.pendingDeepLinkSlug = mt.slug
                } label: {
                    Color.clear
                        .frame(maxWidth: .infinity)
                        .frame(height: 126)
                        .overlay {
                            CachedAsyncImage(
                                urlString: mt.backdropUrl ?? mt.posterUrl,
                                contentMode: .fill,
                                maxPixelSize: 600
                            ) {
                                CinemaTheme.heroSurface
                            }
                        }
                        .clipped()
                        .overlay {
                            LinearGradient(
                                colors: [.clear, Color.black.opacity(0.88)],
                                startPoint: .top,
                                endPoint: .bottom
                            )
                        }
                        .overlay(alignment: .bottomLeading) {
                            HStack(alignment: .bottom, spacing: 6) {
                                Text(mt.title)
                                    .font(.caption.weight(.heavy))
                                    .foregroundStyle(.white)
                                    .lineLimit(1)
                                Spacer(minLength: 4)
                                titleScorePills(title: mt, overHero: true)
                            }
                            .padding(9)
                        }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            } else {
                LinearGradient(
                    colors: [CinemaTheme.emeraldText, CinemaTheme.purpleAccent, CinemaTheme.gold],
                    startPoint: .leading,
                    endPoint: .trailing
                )
                .frame(height: 4)
            }

            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 5) {
                    sourceChip(name: story.sourceName, compact: true)
                    if let tag = story.topicTag {
                        topicTagBadge(tag)
                    }
                    Spacer(minLength: 2)
                    Text(story.relativeTime)
                        .font(.system(size: 10))
                        .foregroundStyle(CinemaTheme.textMuted)
                }

                Button {
                    openNewsItem(story)
                } label: {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(story.headline)
                            .font(.caption.weight(.heavy))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .multilineTextAlignment(.leading)
                            .lineLimit(3)
                            .frame(maxWidth: .infinity, alignment: .leading)

                        HStack(spacing: 4) {
                            Text("Read on \(story.sourceName)")
                            Image(systemName: "arrow.up.right")
                                .font(.system(size: 9, weight: .bold))
                        }
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(CinemaTheme.emeraldText)
                    }
                }
                .buttonStyle(.plain)
            }
            .padding(12)
        }
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }

    // MARK: - Tier 2.5: Section Briefings

    private func sectionBriefingsSection(scrollProxy: ScrollViewProxy) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            sectionHeaderBar(title: "Section Briefings", color: CinemaTheme.purpleAccent)

            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: 12) {
                    ForEach(sectionBriefings) { briefing in
                        briefingCard(briefing, scrollProxy: scrollProxy)
                            .frame(width: 286)
                    }
                }
                .scrollTargetLayout()
                .padding(.vertical, 2)
            }
            .scrollTargetBehavior(.viewAligned)
        }
    }

    private func briefingCard(
        _ briefing: NewsSectionBriefingDTO,
        scrollProxy: ScrollViewProxy
    ) -> some View {
        let accent = categoryAccentColor(briefing.category)
        return VStack(alignment: .leading, spacing: 0) {
            Rectangle()
                .fill(accent)
                .frame(height: 3.5)

            HStack {
                HStack(spacing: 6) {
                    Circle().fill(accent).frame(width: 7, height: 7)
                    Text(briefing.label)
                        .font(.subheadline.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("\(briefing.totalCount)")
                        .font(.caption2.weight(.bold).monospacedDigit())
                        .foregroundStyle(CinemaTheme.textMuted)
                }
                Spacer()
                Button {
                    Haptics.light()
                    activeCategory = briefing.category
                    withAnimation { scrollProxy.scrollTo("news-top", anchor: .top) }
                } label: {
                    HStack(spacing: 2) {
                        Text("See all")
                        Image(systemName: "chevron.right")
                            .font(.system(size: 9.5, weight: .bold))
                    }
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(CinemaTheme.goldText)
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 10)

            Divider().overlay(CinemaTheme.subtleBorder)

            VStack(spacing: 0) {
                ForEach(Array(briefing.stories.enumerated()), id: \.element.id) { idx, story in
                    if idx > 0 {
                        Divider().overlay(CinemaTheme.subtleBorder)
                    }
                    Button {
                        openNewsItem(story)
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(spacing: 5) {
                                Text(story.sourceName)
                                    .font(.system(size: 10, weight: .bold))
                                    .foregroundStyle(CinemaTheme.textMuted)
                                    .lineLimit(1)
                                if let tag = story.topicTag {
                                    topicTagBadge(tag)
                                }
                                Spacer(minLength: 4)
                                Text(story.relativeTime)
                                    .font(.system(size: 10))
                                    .foregroundStyle(CinemaTheme.textMuted)
                            }
                            Text(story.headline)
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .multilineTextAlignment(.leading)
                                .lineLimit(2)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 10)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }

    // MARK: - Tier 3: Latest Industry Wire

    private var latestWireSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                sectionHeaderBar(
                    title: debouncedQuery.isEmpty ? "Latest Industry Wire" : "Results for \"\(debouncedQuery)\"",
                    color: CinemaTheme.skyBadge
                )
                Spacer()
                Text("\(total) \(total == 1 ? "story" : "stories")")
                    .font(.caption2.weight(.semibold).monospacedDigit())
                    .foregroundStyle(CinemaTheme.textMuted)
            }

            if wireItems.isEmpty && leadCluster == nil {
                VStack(spacing: 8) {
                    Image(systemName: "newspaper")
                        .font(.title2)
                        .foregroundStyle(CinemaTheme.textMuted)
                    Text("No stories matched")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text(
                        debouncedQuery.isEmpty
                            ? "Pull down to refresh the latest headlines."
                            : "Try another movie, show, or outlet name."
                    )
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textMuted)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 32)
                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1))
            } else if !wireItems.isEmpty {
                VStack(spacing: 0) {
                    ForEach(Array(wireItems.enumerated()), id: \.element.id) { idx, item in
                        if idx > 0 {
                            Divider().overlay(CinemaTheme.subtleBorder)
                        }
                        wireRow(item)
                    }
                }
                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                )
            }

            if hasMore {
                Button {
                    Haptics.light()
                    Task { await loadMore() }
                } label: {
                    HStack(spacing: 8) {
                        if isLoadingMore {
                            ProgressView().controlSize(.small)
                        }
                        Text(isLoadingMore ? "Loading more stories…" : "Load More Stories")
                            .font(.subheadline.weight(.bold))
                    }
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 12)
                    .background(CinemaTheme.surface, in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1))
                }
                .disabled(isLoadingMore)
                .padding(.top, 4)
            }
        }
    }

    private func wireRow(_ item: NewsItemDTO) -> some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 5) {
                    sourceChip(name: item.sourceName, compact: true)
                    if let tag = item.topicTag {
                        topicTagBadge(tag)
                    }
                    Text("·")
                        .font(.caption2)
                        .foregroundStyle(CinemaTheme.textMuted)
                    Text(item.relativeTime)
                        .font(.system(size: 10.5))
                        .foregroundStyle(CinemaTheme.textMuted)
                    if activeCategory == "ALL" {
                        Text("·")
                            .font(.caption2)
                            .foregroundStyle(CinemaTheme.textMuted)
                        Text(categoryShortLabel(item.category))
                            .font(.system(size: 10, weight: .bold))
                            .foregroundStyle(categoryAccentColor(item.category))
                            .lineLimit(1)
                    }
                }

                Button {
                    openNewsItem(item)
                } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(item.headline)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .multilineTextAlignment(.leading)
                            .lineLimit(3)
                            .frame(maxWidth: .infinity, alignment: .leading)

                        if let teaser = item.teaser, !teaser.isEmpty {
                            Text(teaser)
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textSecondary)
                                .multilineTextAlignment(.leading)
                                .lineLimit(2)
                        }
                    }
                }
                .buttonStyle(.plain)

                // Source host link
                Button {
                    openNewsItem(item)
                } label: {
                    HStack(spacing: 3) {
                        Text(item.sourceHost)
                        Image(systemName: "arrow.up.right")
                            .font(.system(size: 9, weight: .bold))
                    }
                    .font(.system(size: 10.5, weight: .semibold))
                    .foregroundStyle(CinemaTheme.textMuted)
                }
                .buttonStyle(.plain)

                // Dedicated clean row for matched title + all available score pillars (never squishes!)
                if let mt = item.matchedTitle {
                    Button {
                        Haptics.light()
                        appState.pendingDeepLinkSlug = mt.slug
                    } label: {
                        HStack(spacing: 6) {
                            Text(mt.title)
                                .font(.system(size: 11.5, weight: .heavy))
                                .foregroundStyle(CinemaTheme.goldText)
                                .lineLimit(1)
                                .truncationMode(.tail)
                            titleScorePills(title: mt, overHero: false)
                                .layoutPriority(1)
                        }
                    }
                    .buttonStyle(.plain)

                    personalBadge(titleId: mt.id, overHero: false)
                }
            }

            // ONLY render our own TMDB poster if matched (zero publisher images!)
            if let mt = item.matchedTitle {
                Button {
                    Haptics.light()
                    appState.pendingDeepLinkSlug = mt.slug
                } label: {
                    Color.clear
                        .frame(width: 46, height: 68)
                        .overlay {
                            CachedAsyncImage(urlString: mt.posterUrl, contentMode: .fill, maxPixelSize: 180) {
                                CinemaTheme.elevated
                            }
                        }
                        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                        )
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(14)
    }

    // MARK: - Attribution Footer

    private var attributionFooter: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Publisher Attribution & Copyright")
                .font(.caption.weight(.black))
                .foregroundStyle(CinemaTheme.textPrimary)
            Text("Headlines and brief single-sentence RSS excerpts remain the property of their respective publishers. theCineMontage is 100% ad-free, never republishes full articles or publisher photography, uses TMDB catalog artwork only for matched titles, and links directly to each original publisher.")
                .font(.caption2)
                .foregroundStyle(CinemaTheme.textSecondary)
                .lineSpacing(2.5)
            if let mailURL = URL(string: "mailto:parth.sarvan@icloud.com?subject=theCineMontage%20News%20Feed%20Request") {
                Button {
                    Haptics.light()
                    openURL(mailURL)
                } label: {
                    Text("Publisher opt-in / opt-out →")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.goldText)
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }

    // MARK: - Reusable Badges & Pills

    private func sectionHeaderBar(title: String, color: Color) -> some View {
        HStack(spacing: 7) {
            Capsule()
                .fill(color)
                .frame(width: 4, height: 18)
            Text(title)
                .font(.headline.weight(.black))
                .foregroundStyle(CinemaTheme.textPrimary)
        }
    }

    private func sourceChip(name: String, compact: Bool) -> some View {
        let color = sourceAccentColor(name)
        let initials = sourceInitials(name)
        return HStack(spacing: 5) {
            Text(initials)
                .font(.system(size: compact ? 8 : 9, weight: .black))
                .foregroundStyle(color)
                .frame(width: compact ? 17 : 20, height: compact ? 17 : 20)
                .background(color.opacity(0.14), in: RoundedRectangle(cornerRadius: 4.5, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 4.5, style: .continuous)
                        .strokeBorder(color.opacity(0.32), lineWidth: 0.7)
                )
            Text(name)
                .font(.system(size: compact ? 11 : 12, weight: .bold))
                .foregroundStyle(CinemaTheme.textPrimary)
                .lineLimit(1)
        }
    }

    private func topicTagBadge(_ tag: String) -> some View {
        let color: Color = {
            switch tag {
            case "Trailer": return CinemaTheme.dangerRed
            case "Box Office": return CinemaTheme.emeraldText
            case "Review": return CinemaTheme.purpleAccent
            case "Awards": return CinemaTheme.goldText
            case "Renewal": return CinemaTheme.skyBadge
            case "Casting": return CinemaTheme.indigo
            default: return CinemaTheme.goldText
            }
        }()
        return Text(tag.uppercased())
            .font(.system(size: 8.5, weight: .black))
            .lineLimit(1)
            .foregroundStyle(color)
            .padding(.horizontal, 5.5)
            .padding(.vertical, 2)
            .background(color.opacity(0.14), in: RoundedRectangle(cornerRadius: 4, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 4, style: .continuous)
                    .strokeBorder(color.opacity(0.3), lineWidth: 0.6)
            )
            .fixedSize(horizontal: true, vertical: false)
    }

    @ViewBuilder
    private func personalBadge(titleId: String, overHero: Bool) -> some View {
        if appState.watchlistIDs.contains(titleId) {
            Label("Watchlist", systemImage: "bookmark.fill")
                .font(.system(size: 9.5, weight: .heavy))
                .foregroundStyle(overHero ? CinemaTheme.gold : CinemaTheme.goldText)
                .padding(.horizontal, 7)
                .padding(.vertical, 3)
                .background(
                    overHero ? Color.black.opacity(0.72) : CinemaTheme.gold.opacity(0.15),
                    in: Capsule()
                )
                .overlay(
                    Capsule().strokeBorder(
                        (overHero ? CinemaTheme.gold : CinemaTheme.goldText).opacity(0.45),
                        lineWidth: 0.8
                    )
                )
        } else if appState.notifyingIDs.contains(titleId) {
            Label("Tracking", systemImage: "bell.fill")
                .font(.system(size: 9.5, weight: .heavy))
                .foregroundStyle(overHero ? CinemaTheme.gold : CinemaTheme.goldText)
                .padding(.horizontal, 7)
                .padding(.vertical, 3)
                .background(
                    overHero ? Color.black.opacity(0.72) : CinemaTheme.gold.opacity(0.15),
                    in: Capsule()
                )
                .overlay(
                    Capsule().strokeBorder(
                        (overHero ? CinemaTheme.gold : CinemaTheme.goldText).opacity(0.45),
                        lineWidth: 0.8
                    )
                )
        }
    }

    @ViewBuilder
    private func titleScorePills(title: NewsMatchedTitleDTO, overHero: Bool) -> some View {
        if title.isUpcoming {
            HStack(spacing: 4) {
                Text("Soon")
                    .font(.system(size: 9.5, weight: .black))
                    .lineLimit(1)
                    .foregroundStyle(overHero ? Color(red: 0.99, green: 0.90, blue: 0.54) : CinemaTheme.goldText)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(
                        overHero ? Color.black.opacity(0.7) : CinemaTheme.gold.opacity(0.16),
                        in: Capsule()
                    )
                    .overlay(
                        Capsule().strokeBorder(CinemaTheme.gold.opacity(0.45), lineWidth: 0.8)
                    )
                    .fixedSize(horizontal: true, vertical: false)

                if title.showCriticScore, let cs = title.criticScore {
                    criticPill(score: cs, count: title.criticCount, overHero: overHero)
                }
            }
            .fixedSize(horizontal: true, vertical: false)
        } else {
            HStack(spacing: 4) {
                if title.hasFoundersCut {
                    let tier = CineScoring.verdict(for: title.foundersCutScore, type: title.type).tier
                    Text("\(CineScoring.format(title.foundersCutScore))/5")
                        .font(.system(size: 9.5, weight: .black).monospacedDigit())
                        .lineLimit(1)
                        .foregroundStyle(tier.scoreBadgeText)
                        .padding(.horizontal, 6.5)
                        .padding(.vertical, 3)
                        .background(tier.scoreBadgeFill, in: Capsule())
                        .fixedSize(horizontal: true, vertical: false)
                }

                if title.showCriticScore, let cs = title.criticScore {
                    criticPill(score: cs, count: title.criticCount, overHero: overHero)
                }

                if title.showRoomScore, let rs = title.roomScore {
                    roomPill(score: rs, count: title.roomCount, type: title.type, overHero: overHero)
                }
            }
            .fixedSize(horizontal: true, vertical: false)
        }
    }

    private func criticPill(score: Double, count: Int, overHero: Bool) -> some View {
        HStack(spacing: 2.5) {
            Image(systemName: "star.fill")
                .font(.system(size: 8))
            Text(CineScoring.format(score))
                .lineLimit(1)
            if count > 0 {
                Text("(\(count))")
                    .font(.system(size: 8.5, weight: .bold))
                    .lineLimit(1)
                    .opacity(0.85)
            }
        }
        .font(.system(size: 9.5, weight: .heavy).monospacedDigit())
        .foregroundStyle(overHero ? Color(red: 0.91, green: 0.83, blue: 1.0) : CinemaTheme.purpleAccent)
        .padding(.horizontal, 6.5)
        .padding(.vertical, 3)
        .background(
            overHero ? Color(red: 0.55, green: 0.25, blue: 0.85).opacity(0.55) : CinemaTheme.purpleAccent.opacity(0.14),
            in: Capsule()
        )
        .overlay(
            Capsule().strokeBorder(
                (overHero ? Color.purple.opacity(0.65) : CinemaTheme.purpleAccent.opacity(0.35)),
                lineWidth: 0.7
            )
        )
        .fixedSize(horizontal: true, vertical: false)
    }

    private func roomPill(score: Double, count: Int, type: MediaType, overHero: Bool) -> some View {
        let tier = CineScoring.verdict(for: score, type: type).tier
        return HStack(spacing: 2.5) {
            Image(systemName: "person.2.fill")
                .font(.system(size: 8))
            Text(CineScoring.format(score))
                .lineLimit(1)
            if count > 0 {
                Text("(\(count))")
                    .font(.system(size: 8.5, weight: .bold))
                    .lineLimit(1)
                    .opacity(0.85)
            }
        }
        .font(.system(size: 9.5, weight: .heavy).monospacedDigit())
        .foregroundStyle(overHero ? tier.heroBadgeForeground : tier.accentColor)
        .padding(.horizontal, 6.5)
        .padding(.vertical, 3)
        .background(
            overHero ? Color.black.opacity(0.68) : tier.accentColor.opacity(0.14),
            in: Capsule()
        )
        .overlay(
            Capsule().strokeBorder(
                (overHero ? tier.accentColor.opacity(0.55) : tier.badgeBorder),
                lineWidth: 0.7
            )
        )
        .fixedSize(horizontal: true, vertical: false)
    }

    // MARK: - Loading & Error

    private var loadingSkeleton: some View {
        VStack(spacing: 14) {
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .fill(CinemaTheme.surface)
                .frame(height: 280)
            HStack(spacing: 12) {
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(CinemaTheme.surface)
                    .frame(height: 180)
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(CinemaTheme.surface)
                    .frame(height: 180)
            }
        }
        .redacted(reason: .placeholder)
    }

    private func errorBanner(_ message: String) -> some View {
        VStack(spacing: 10) {
            Text(message)
                .font(.footnote)
                .foregroundStyle(CinemaTheme.dangerRed)
                .multilineTextAlignment(.center)
            Button("Retry") {
                Haptics.light()
                Task { await loadNews(reset: true) }
            }
            .font(.caption.weight(.bold))
            .foregroundStyle(CinemaTheme.goldText)
        }
        .frame(maxWidth: .infinity)
        .padding(24)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    // MARK: - Helpers & Networking

    private func openNewsItem(_ item: NewsItemDTO) {
        Haptics.light()
        if let url = item.destinationURL {
            openURL(url)
        }
    }

    private func sourceInitials(_ name: String) -> String {
        let stripped = name.replacingOccurrences(
            of: "^the\\s+",
            with: "",
            options: [.regularExpression, .caseInsensitive]
        )
        let words = stripped.split(separator: " ").filter { !$0.isEmpty }
        if words.isEmpty { return "N" }
        if words.count == 1 { return String(words[0].prefix(2)).uppercased() }
        let first = words[0].first.map(String.init) ?? ""
        let second = words[1].first.map(String.init) ?? ""
        return (first + second).uppercased()
    }

    private func sourceAccentColor(_ name: String) -> Color {
        switch name {
        case "Variety", "Variety Global", "IGN", "Times of India", "BBC", "/Film", "NME", "Filmfare":
            return CinemaTheme.dangerRed
        case "Deadline", "The Hollywood Reporter", "TheWrap", "Bollywood Hungama", "Koimoi", "Screen Rant", "SCMP":
            return CinemaTheme.goldText
        case "IndieWire", "TVLine", "Vulture", "The Film Stage", "Loud and Clear Reviews", "MyAnimeList":
            return CinemaTheme.purpleAccent
        case "The Indian Express", "Collider", "The Guardian", "Digital Spy", "Anime News Network", "MUBI Notebook":
            return CinemaTheme.skyBadge
        case "The Cosmic Circus", "Film Obsessive", "Brent Marchant", "Movies With Tarek", "JoBlo", "ScreenHub", "Cinema Escapist", "EasternKicks", "Hindustan Times":
            return CinemaTheme.emeraldText
        case "Soompi", "Zapzee", "Dramabeans", "Pinkvilla", "Asian Movie Pulse":
            return CinemaTheme.adaptive(
                dark: UIColor(red: 0.96, green: 0.45, blue: 0.71, alpha: 1),
                light: UIColor(red: 0.75, green: 0.09, blue: 0.36, alpha: 1)
            )
        default:
            return CinemaTheme.indigo
        }
    }

    private func categoryShortLabel(_ key: String) -> String {
        switch key {
        case "TV_STREAMING": return "TV & Streaming"
        case "HOLLYWOOD": return "Hollywood"
        case "BOLLYWOOD": return "Bollywood"
        case "ASIAN": return "Asian"
        case "WORLDWIDE": return "World Wide"
        case "PARTNER_OUTLETS": return "Partner"
        default: return "News"
        }
    }

    private func categoryAccentColor(_ key: String) -> Color {
        switch key {
        case "TV_STREAMING": return CinemaTheme.skyBadge
        case "HOLLYWOOD": return CinemaTheme.goldText
        case "BOLLYWOOD": return CinemaTheme.adaptive(
            dark: UIColor(red: 0.98, green: 0.62, blue: 0.24, alpha: 1),
            light: UIColor(red: 0.76, green: 0.25, blue: 0.05, alpha: 1)
        )
        case "ASIAN": return CinemaTheme.adaptive(
            dark: UIColor(red: 0.96, green: 0.45, blue: 0.71, alpha: 1),
            light: UIColor(red: 0.75, green: 0.09, blue: 0.36, alpha: 1)
        )
        case "WORLDWIDE": return CinemaTheme.indigo
        case "PARTNER_OUTLETS": return CinemaTheme.emeraldText
        default: return CinemaTheme.goldText
        }
    }

    private func loadNews(reset: Bool) async {
        if reset {
            isLoading = true
            errorMessage = nil
        }
        do {
            let res = try await APIClient.shared.fetchNews(
                category: activeCategory,
                query: debouncedQuery,
                page: 1,
                limit: 28
            )
            if let cats = res.categories, !cats.isEmpty {
                categories = cats
            }
            categoryCounts = res.categoryCounts ?? [:]
            spotlightClusters = res.spotlightClusters ?? []
            partnerDispatches = res.partnerDispatches ?? []
            sectionBriefings = res.sectionBriefings ?? []
            items = res.items
            total = res.total
            page = res.page
            hasMore = res.hasMore
            lastSyncedAt = res.lastSyncedAt
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }

    private func loadMore() async {
        guard !isLoadingMore, hasMore else { return }
        isLoadingMore = true
        defer { isLoadingMore = false }
        let nextPage = page + 1
        do {
            let res = try await APIClient.shared.fetchNews(
                category: activeCategory,
                query: debouncedQuery,
                page: nextPage,
                limit: 28
            )
            let existingIDs = Set(items.map(\.id))
            let appended = res.items.filter { !existingIDs.contains($0.id) }
            items.append(contentsOf: appended)
            page = res.page
            hasMore = res.hasMore
            total = res.total
        } catch {
            // Silently preserve existing items
        }
    }
}
