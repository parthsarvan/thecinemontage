import SwiftUI

struct MemberProfileView: View {
    let memberId: String

    @Environment(AppState.self) private var appState
    @Environment(\.openURL) private var openURL

    @State private var profile: MemberPublicProfileDTO?
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var isTogglingFollow = false
    @State private var isTogglingBlock = false
    @State private var connectionsTab: ConnectionsTab?
    @State private var selectedTitle: PublicTitleDTO?
    @State private var isOpeningTitle = false
    @State private var showBlockConfirm = false
    @State private var currentPage = 1
    @State private var mediaTab: ProfileMediaTab = .all
    @State private var searchQuery = ""
    @State private var tierFilter: VerdictTier? = nil
    @State private var sortOption: ProfileSortOption = .releaseNewest
    @State private var writtenOnly = false
    @State private var readerReview: MemberPublicReviewDTO?
    @State private var cachedFilteredReviews: [MemberPublicReviewDTO] = []

    private let reviewsPerPage = 24

    private enum PaginationToken: Hashable, Identifiable {
        case page(Int)
        case ellipsis(Int)

        var id: String {
            switch self {
            case .page(let p): return "p-\(p)"
            case .ellipsis(let idx): return "e-\(idx)"
            }
        }
    }

    private func paginationTokens(current: Int, total: Int) -> [PaginationToken] {
        guard total > 1 else { return [] }
        let pages = (1...total).filter { p in
            p == 1 || p == total || abs(p - current) <= 1
        }
        var tokens: [PaginationToken] = []
        for (idx, p) in pages.enumerated() {
            if idx > 0 && p - pages[idx - 1] > 1 {
                tokens.append(.ellipsis(idx))
            }
            tokens.append(.page(p))
        }
        return tokens
    }

    private func isLongReview(_ text: String) -> Bool {
        let normalized = text.replacingOccurrences(of: "\r\n", with: "\n")
        let lineCount = normalized.components(separatedBy: "\n").count
        return normalized.count > 320 || lineCount > 4
    }

    enum ProfileMediaTab: String, CaseIterable, Identifiable {
        case all = "All"
        case movie = "Movies"
        case series = "TV Series"
        var id: String { rawValue }
    }

    enum ProfileSortOption: String, CaseIterable, Identifiable {
        case releaseNewest = "Release Date (Newest)"
        case releaseOldest = "Release Date (Oldest)"
        case newest = "Newest Reviewed"
        case highest = "Highest Score"
        case lowest = "Lowest Score"
        case az = "Title (A–Z)"
        var id: String { rawValue }
    }

    private func recomputeFilteredReviews() {
        guard let profile else {
            cachedFilteredReviews = []
            return
        }
        let q = searchQuery.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        var list = profile.reviews.filter { rev in
            switch mediaTab {
            case .all: break
            case .movie: if rev.title.type != .movie { return false }
            case .series: if rev.title.type != .tvSeries { return false }
            }
            if !q.isEmpty && !rev.title.title.lowercased().contains(q) {
                return false
            }
            if writtenOnly {
                let hasComment = !(rev.comment?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true)
                let hasLink = rev.resolvedExternalReviewURL != nil
                if !hasComment && !hasLink { return false }
            }
            if let tier = tierFilter {
                let s = rev.score
                switch tier {
                case .premium: if s < 4.0 { return false }
                case .theater: if s < 3.5 || s >= 4.0 { return false }
                case .flex: if s < 3.0 || s >= 3.5 { return false }
                case .home: if s < 2.0 || s >= 3.0 { return false }
                case .skip: if s >= 2.0 { return false }
                }
            }
            return true
        }

        switch sortOption {
        case .releaseNewest:
            list.sort {
                let k0 = $0.title.releaseSortKey
                let k1 = $1.title.releaseSortKey
                if k0 != k1 { return k0 > k1 }
                return $0.updatedAt > $1.updatedAt
            }
        case .releaseOldest:
            list.sort {
                let k0 = $0.title.releaseSortKey
                let k1 = $1.title.releaseSortKey
                if k0 != k1 { return k0 < k1 }
                return $0.updatedAt > $1.updatedAt
            }
        case .newest:
            list.sort { $0.updatedAt > $1.updatedAt }
        case .highest:
            list.sort {
                if $0.score != $1.score { return $0.score > $1.score }
                return $0.title.releaseSortKey > $1.title.releaseSortKey
            }
        case .lowest:
            list.sort {
                if $0.score != $1.score { return $0.score < $1.score }
                return $0.title.releaseSortKey > $1.title.releaseSortKey
            }
        case .az:
            list.sort { $0.title.title.localizedCaseInsensitiveCompare($1.title.title) == .orderedAscending }
        }
        cachedFilteredReviews = list
    }

    enum ConnectionsTab: String, Identifiable {
        case followers
        case following
        var id: String { rawValue }
    }

    var body: some View {
        ZStack {
            CinemaTheme.background.ignoresSafeArea()

            if isLoading && profile == nil {
                VStack(spacing: 12) {
                    ProgressView().tint(CinemaTheme.goldText)
                    Text("Loading member profile…")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textMuted)
                }
            } else if let errorMessage, profile == nil {
                VStack(spacing: 12) {
                    Image(systemName: "person.crop.circle.badge.exclamationmark")
                        .font(.largeTitle)
                        .foregroundStyle(CinemaTheme.goldText)
                    Text(errorMessage)
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textSecondary)
                    Button("Retry") {
                        Task { await loadProfile() }
                    }
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.black)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 9)
                    .background(CinemaTheme.gold, in: Capsule())
                    .buttonStyle(.plain)
                }
            } else if let profile {
                ScrollViewReader { scrollProxy in
                    ScrollView {
                        VStack(alignment: .leading, spacing: 20) {
                            headerCard(profile)

                            if profile.isBlockedByViewer {
                                blockedBanner(profile)
                            } else if profile.reviews.isEmpty {
                                VStack(spacing: 10) {
                                    Image(systemName: profile.isApprovedCritic ? "star.fill" : "film")
                                        .font(.title2)
                                        .foregroundStyle(profile.isApprovedCritic ? CinemaTheme.purpleAccent : CinemaTheme.textMuted)
                                    Text(profile.isApprovedCritic ? "No approved critic reviews yet" : "No reviews in The Room yet")
                                        .font(.headline.weight(.bold))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                    Text("Ratings posted by \(profile.name) will appear here.")
                                        .font(.caption)
                                        .foregroundStyle(CinemaTheme.textMuted)
                                }
                                .frame(maxWidth: .infinity)
                                .padding(28)
                                .cinemaCard(cornerRadius: 20)
                            } else {
                                let filtered = cachedFilteredReviews
                                let totalPages = max(1, Int(ceil(Double(filtered.count) / Double(reviewsPerPage))))
                                let safePage = min(max(1, currentPage), totalPages)
                                let startIdx = (safePage - 1) * reviewsPerPage
                                let endIdx = min(filtered.count, startIdx + reviewsPerPage)
                                let pageReviews = startIdx < endIdx ? Array(filtered[startIdx..<endIdx]) : []

                                VStack(alignment: .leading, spacing: 4) {
                                    HStack(spacing: 6) {
                                        if profile.isApprovedCritic {
                                            Image(systemName: "star.fill")
                                                .font(.subheadline.weight(.bold))
                                                .foregroundStyle(CinemaTheme.purpleAccent)
                                        }
                                        Text(
                                            profile.isApprovedCritic
                                                ? "Approved Critic Verdicts (\(filtered.count))"
                                                : "Reviews in The Room (\(filtered.count))"
                                        )
                                            .font(.title3.weight(.black))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                    }
                                    if !filtered.isEmpty {
                                        Text(
                                            totalPages > 1
                                                ? "Showing \(startIdx + 1)–\(endIdx) of \(filtered.count) · Page \(safePage) of \(totalPages)"
                                                : "Showing \(filtered.count) \(filtered.count == 1 ? "verdict" : "verdicts")"
                                        )
                                        .font(.caption2.weight(.semibold).monospacedDigit())
                                        .foregroundStyle(CinemaTheme.textMuted)
                                    }
                                }
                                .id("profile-reviews-top")

                                // Search & Filter Controls
                                VStack(alignment: .leading, spacing: 10) {
                                    // Media Tabs
                                    HStack(spacing: 6) {
                                        ForEach(ProfileMediaTab.allCases) { tab in
                                            let active = mediaTab == tab
                                            Button {
                                                Haptics.light()
                                                mediaTab = tab
                                                currentPage = 1
                                            } label: {
                                                Text(tab.rawValue)
                                                    .font(.caption.weight(.heavy))
                                                    .foregroundStyle(active ? .black : CinemaTheme.textSecondary)
                                                    .padding(.horizontal, 12)
                                                    .padding(.vertical, 6.5)
                                                    .background(
                                                        active ? CinemaTheme.gold : CinemaTheme.surface,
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
                                        Spacer()
                                    }

                                    // Title Search
                                    HStack(spacing: 8) {
                                        Image(systemName: "magnifyingglass")
                                            .font(.footnote.weight(.semibold))
                                            .foregroundStyle(CinemaTheme.textMuted)
                                        TextField("Search \(profile.name)'s verdicts…", text: $searchQuery)
                                            .font(.subheadline)
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                            .autocorrectionDisabled()
                                            .onChange(of: searchQuery) { _, _ in currentPage = 1 }
                                        if !searchQuery.isEmpty {
                                            Button {
                                                searchQuery = ""
                                                currentPage = 1
                                            } label: {
                                                Image(systemName: "xmark.circle.fill")
                                                    .foregroundStyle(CinemaTheme.textMuted)
                                            }
                                        }
                                    }
                                    .padding(.horizontal, 13)
                                    .padding(.vertical, 8.5)
                                    .background(CinemaTheme.surface, in: Capsule())
                                    .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.9))

                                    // Tier Filter + Sort + Written/Linked Only
                                    ScrollView(.horizontal, showsIndicators: false) {
                                        HStack(spacing: 7) {
                                            Menu {
                                                Button {
                                                    tierFilter = nil
                                                    currentPage = 1
                                                } label: {
                                                    if tierFilter == nil {
                                                        Label("All Verdict Tiers", systemImage: "checkmark")
                                                    } else {
                                                        Text("All Verdict Tiers")
                                                    }
                                                }
                                                ForEach(VerdictTier.allCases) { t in
                                                    Button {
                                                        tierFilter = t
                                                        currentPage = 1
                                                    } label: {
                                                        if tierFilter == t {
                                                            Label(t.filterLabel, systemImage: "checkmark")
                                                        } else {
                                                            Text(t.filterLabel)
                                                        }
                                                    }
                                                }
                                            } label: {
                                                HStack(spacing: 4) {
                                                    Image(systemName: "line.3.horizontal.decrease.circle")
                                                    Text(tierFilter?.filterLabel ?? "All Tiers")
                                                }
                                                .font(.caption2.weight(.bold))
                                                .foregroundStyle(tierFilter != nil ? CinemaTheme.goldText : CinemaTheme.textSecondary)
                                                .padding(.horizontal, 10)
                                                .padding(.vertical, 6)
                                                .background(CinemaTheme.surface, in: Capsule())
                                                .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8))
                                            }

                                            Menu {
                                                ForEach(ProfileSortOption.allCases) { opt in
                                                    Button {
                                                        sortOption = opt
                                                        currentPage = 1
                                                    } label: {
                                                        if sortOption == opt {
                                                            Label(opt.rawValue, systemImage: "checkmark")
                                                        } else {
                                                            Text(opt.rawValue)
                                                        }
                                                    }
                                                }
                                            } label: {
                                                HStack(spacing: 4) {
                                                    Image(systemName: "arrow.up.arrow.down")
                                                    Text(sortOption.rawValue)
                                                }
                                                .font(.caption2.weight(.bold))
                                                .foregroundStyle(CinemaTheme.textSecondary)
                                                .padding(.horizontal, 10)
                                                .padding(.vertical, 6)
                                                .background(CinemaTheme.surface, in: Capsule())
                                                .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8))
                                            }

                                            Button {
                                                Haptics.light()
                                                writtenOnly.toggle()
                                                currentPage = 1
                                            } label: {
                                                HStack(spacing: 4) {
                                                    Image(systemName: "doc.text")
                                                    Text("Written / Linked Only")
                                                }
                                                .font(.caption2.weight(.bold))
                                                .foregroundStyle(writtenOnly ? CinemaTheme.purpleAccent : CinemaTheme.textSecondary)
                                                .padding(.horizontal, 10)
                                                .padding(.vertical, 6)
                                                .background(
                                                    writtenOnly ? CinemaTheme.purpleAccent.opacity(0.16) : CinemaTheme.surface,
                                                    in: Capsule()
                                                )
                                                .overlay(
                                                    Capsule().strokeBorder(
                                                        writtenOnly ? CinemaTheme.purpleAccent.opacity(0.5) : CinemaTheme.subtleBorder,
                                                        lineWidth: 0.8
                                                    )
                                                )
                                            }
                                            .buttonStyle(.plain)
                                        }
                                    }
                                }

                                if filtered.isEmpty {
                                    VStack(spacing: 8) {
                                        Text("No matching verdicts found")
                                            .font(.subheadline.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                        Text("Try clearing your search or tier filters.")
                                            .font(.caption)
                                            .foregroundStyle(CinemaTheme.textMuted)
                                    }
                                    .frame(maxWidth: .infinity)
                                    .padding(24)
                                    .cinemaCard(cornerRadius: 16)
                                } else {
                                    if totalPages > 1 {
                                        paginationBar(
                                            currentPage: safePage,
                                            totalPages: totalPages,
                                            onSelectPage: { page in
                                                Haptics.light()
                                                currentPage = page
                                                withAnimation(.easeInOut(duration: 0.2)) {
                                                    scrollProxy.scrollTo("profile-reviews-top", anchor: .top)
                                                }
                                            }
                                        )
                                    }

                                    VStack(alignment: .leading, spacing: 12) {
                                        ForEach(pageReviews) { review in
                                            reviewRow(review, profile: profile)
                                        }
                                    }

                                    if totalPages > 1 {
                                        paginationBar(
                                            currentPage: safePage,
                                            totalPages: totalPages,
                                            onSelectPage: { page in
                                                Haptics.light()
                                                currentPage = page
                                                withAnimation(.easeInOut(duration: 0.2)) {
                                                    scrollProxy.scrollTo("profile-reviews-top", anchor: .top)
                                                }
                                            }
                                        )
                                    }
                                }
                            }
                        }
                        .padding(16)
                        .padding(.bottom, 28)
                    }
                    .refreshable {
                        await loadProfile()
                    }
                }
            }

            if isOpeningTitle {
                Color.black.opacity(0.4).ignoresSafeArea()
                ProgressView()
                    .controlSize(.large)
                    .tint(CinemaTheme.gold)
            }
        }
        .navigationTitle(profile?.name ?? "Member")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(item: $selectedTitle) { title in
            TitleDetailView(initialTitle: title)
        }
        .sheet(item: $connectionsTab) { tab in
            if let profile {
                MemberConnectionsSheet(
                    memberId: profile.id,
                    memberName: profile.name,
                    isSelf: profile.isSelf,
                    initialTab: tab,
                    onCountChanged: {
                        Task { await loadProfile() }
                    }
                )
            }
        }
        .sheet(item: $readerReview) { rev in
            if let profile {
                memberReviewReaderSheet(rev, profile: profile)
            }
        }
        .alert("Block \(profile?.name ?? "Member")?", isPresented: $showBlockConfirm) {
            Button("Cancel", role: .cancel) {}
            Button("Block User", role: .destructive) {
                Task { await performBlock() }
            }
        } message: {
            Text("Blocking removes any follow connection in both directions, prevents them from following you, and hides their reviews from your Room carousel.")
        }
        .task(id: memberId) {
            await loadProfile()
        }
        .onChange(of: mediaTab) { _, _ in recomputeFilteredReviews() }
        .onChange(of: searchQuery) { _, _ in recomputeFilteredReviews() }
        .onChange(of: tierFilter) { _, _ in recomputeFilteredReviews() }
        .onChange(of: writtenOnly) { _, _ in recomputeFilteredReviews() }
        .onChange(of: sortOption) { _, _ in recomputeFilteredReviews() }
    }

    private func headerCard(_ profile: MemberPublicProfileDTO) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .top, spacing: 14) {
                UserAvatarView(
                    name: profile.name,
                    avatarURL: profile.resolvedAvatarURL,
                    size: 58,
                    isCritic: profile.isApprovedCritic,
                    ringColor: profile.isApprovedCritic ? CinemaTheme.purpleAccent.opacity(0.6) : CinemaTheme.gold.opacity(0.5)
                )

                VStack(alignment: .leading, spacing: 5) {
                    HStack(spacing: 6) {
                        Text(profile.name)
                            .font(.title3.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        if profile.isApprovedCritic {
                            CriticBadgeView(size: 15)
                        } else if profile.isVerifiedMember {
                            VerifiedBadgeView(size: 15)
                        }
                    }

                    if profile.isApprovedCritic {
                        HStack(spacing: 6) {
                            CriticBadgeView(pill: true)
                            if let pub = profile.criticPublication, !pub.isEmpty {
                                Text(pub)
                                    .font(.caption2.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.purpleAccent)
                                    .lineLimit(1)
                            }
                        }
                    } else if profile.isVerifiedMember {
                        VerifiedBadgeView(pill: true)
                    } else {
                        Text("STANDARD MEMBER")
                            .font(.system(size: 9.5, weight: .heavy))
                            .foregroundStyle(CinemaTheme.textMuted)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(CinemaTheme.subtleFill, in: Capsule())
                            .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8))
                    }

                    Text("Member since \(formattedMonthYear(profile.memberSince))")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textMuted)

                    if let match = profile.tasteMatch {
                        HStack(spacing: 5) {
                            Image(systemName: "sparkles")
                                .font(.caption2.weight(.bold))
                            Text("\(match.percentage)% Taste Match")
                                .font(.caption.weight(.black))
                            Text("(\(match.sharedCount) shared)")
                                .font(.caption2)
                                .foregroundStyle(CinemaTheme.textSecondary)
                        }
                        .foregroundStyle(CinemaTheme.emeraldText)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(CinemaTheme.emeraldText.opacity(0.14), in: Capsule())
                        .overlay(Capsule().strokeBorder(CinemaTheme.emeraldText.opacity(0.35), lineWidth: 0.8))
                        .padding(.top, 2)
                    }
                }

                Spacer()

                if !profile.isSelf && appState.user != nil {
                    Menu {
                        if profile.isBlockedByViewer {
                            Button("Unblock \(profile.name)") {
                                Task { await performUnblock() }
                            }
                        } else {
                            Button("Block \(profile.name)", role: .destructive) {
                                showBlockConfirm = true
                            }
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                            .font(.title3)
                            .foregroundStyle(CinemaTheme.textSecondary)
                    }
                }
            }

            // Approved Critic Bio & Official Links (Matches Website)
            if profile.isApprovedCritic {
                let bio = profile.criticBio?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                if !bio.isEmpty {
                    Text(bio)
                        .font(.footnote)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .lineSpacing(3)
                        .fixedSize(horizontal: false, vertical: true)
                }

                if !profile.publicCriticLinks.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 7) {
                            ForEach(profile.publicCriticLinks) { item in
                                if let url = item.resolvedURL {
                                    Button {
                                        Haptics.light()
                                        openURL(url)
                                    } label: {
                                        HStack(spacing: 4) {
                                            Image(systemName: "globe")
                                                .font(.system(size: 10, weight: .bold))
                                            Text(item.label)
                                                .lineLimit(1)
                                            Image(systemName: "arrow.up.right")
                                                .font(.system(size: 9, weight: .bold))
                                        }
                                        .font(.caption2.weight(.bold))
                                        .foregroundStyle(CinemaTheme.purpleAccent)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 5.5)
                                        .background(CinemaTheme.purpleAccent.opacity(0.14), in: Capsule())
                                        .overlay(
                                            Capsule().strokeBorder(CinemaTheme.purpleAccent.opacity(0.35), lineWidth: 0.8)
                                        )
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    }
                }
            }

            // Follow / Unblock Action Bar
            if !profile.isSelf && !profile.isBlockedByViewer && !profile.viewerIsBlocked {
                let following = profile.isFollowing || appState.followingIDs.contains(profile.id)
                Button {
                    Haptics.light()
                    Task { await performToggleFollow(profile) }
                } label: {
                    HStack(spacing: 6) {
                        if isTogglingFollow {
                            ProgressView().tint(following ? CinemaTheme.textPrimary : .black)
                        } else {
                            Image(systemName: following ? "checkmark" : "person.badge.plus")
                        }
                        Text(following ? "Following" : "Follow Reviewer")
                            .font(.subheadline.weight(.black))
                    }
                    .foregroundStyle(following ? CinemaTheme.textPrimary : .black)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 11)
                    .background(
                        following ? CinemaTheme.subtleFill : CinemaTheme.gold,
                        in: Capsule()
                    )
                    .overlay(
                        Capsule().strokeBorder(
                            following ? CinemaTheme.subtleBorder : Color.clear,
                            lineWidth: 1
                        )
                    )
                }
                .disabled(isTogglingFollow)
                .buttonStyle(.plain)
            }

            // Stats Grid (Followers & Following tappable!)
            LazyVGrid(
                columns: [
                    GridItem(.flexible()),
                    GridItem(.flexible()),
                    GridItem(.flexible()),
                    GridItem(.flexible()),
                ],
                spacing: 8
            ) {
                statTile(value: "\(profile.reviewCount)", label: "Reviews")
                statTile(
                    value: profile.averageScore.map { CineScoring.format($0) } ?? "—",
                    label: "Avg Score"
                )
                Button {
                    Haptics.light()
                    connectionsTab = .followers
                } label: {
                    statTile(value: "\(profile.followerCount)", label: "Followers", tappable: true)
                }
                .buttonStyle(.plain)

                Button {
                    Haptics.light()
                    connectionsTab = .following
                } label: {
                    statTile(value: "\(profile.followingCount)", label: "Following", tappable: true)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(18)
        .cinemaCard(cornerRadius: 22, accentBorder: CinemaTheme.gold.opacity(0.4))
    }

    private func statTile(value: String, label: String, tappable: Bool = false) -> some View {
        VStack(spacing: 3) {
            Text(value)
                .font(.headline.weight(.black).monospacedDigit())
                .foregroundStyle(CinemaTheme.textPrimary)
            Text(label)
                .font(.system(size: 10, weight: .bold))
                .foregroundStyle(tappable ? CinemaTheme.goldText : CinemaTheme.textMuted)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 10)
        .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .strokeBorder(tappable ? CinemaTheme.goldText.opacity(0.32) : CinemaTheme.subtleBorder, lineWidth: 0.8)
        )
    }

    private func blockedBanner(_ profile: MemberPublicProfileDTO) -> some View {
        VStack(spacing: 12) {
            Image(systemName: "hand.raised.slash.fill")
                .font(.title2)
                .foregroundStyle(CinemaTheme.dangerRed)
            Text("You blocked \(profile.name)")
                .font(.headline.weight(.bold))
                .foregroundStyle(CinemaTheme.textPrimary)
            Text("Their reviews are hidden from your Room feed and they cannot follow you.")
                .font(.caption)
                .foregroundStyle(CinemaTheme.textSecondary)
                .multilineTextAlignment(.center)
            Button {
                Task { await performUnblock() }
            } label: {
                Text(isTogglingBlock ? "Unblocking…" : "Unblock User")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 9)
                    .background(CinemaTheme.subtleFill, in: Capsule())
            }
            .buttonStyle(.plain)
        }
        .frame(maxWidth: .infinity)
        .padding(22)
        .cinemaCard(cornerRadius: 20)
    }

    private func reviewRow(_ review: MemberPublicReviewDTO, profile: MemberPublicProfileDTO) -> some View {
        let outletLabel = profile.criticPublication?.trimmingCharacters(in: .whitespacesAndNewlines)
        let siteLabel = (outletLabel?.isEmpty == false ? outletLabel! : profile.name)
        let trimmedComment = review.comment?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let longReview = !trimmedComment.isEmpty && isLongReview(trimmedComment)

        return VStack(alignment: .leading, spacing: 10) {
            Button {
                Haptics.light()
                Task { await openTitle(slug: review.title.slug) }
            } label: {
                HStack(alignment: .top, spacing: 12) {
                    CachedAsyncImage(urlString: review.title.posterUrl, maxPixelSize: 220) {
                        RoundedRectangle(cornerRadius: 10).fill(CinemaTheme.elevated)
                    }
                    .frame(width: 54, height: 80)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

                    VStack(alignment: .leading, spacing: 5) {
                        Text(review.title.title)
                            .font(.subheadline.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .multilineTextAlignment(.leading)

                        HStack(spacing: 6) {
                            Text("\(review.title.type.displayName) • \(String(review.title.releaseYear)) • \(review.title.language)")
                                .font(.caption2)
                                .foregroundStyle(CinemaTheme.textMuted)
                            if review.title.isUpcomingRelease {
                                Text("Coming Soon")
                                    .font(.system(size: 9.5, weight: .heavy))
                                    .foregroundStyle(CinemaTheme.goldText)
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(CinemaTheme.gold.opacity(0.16), in: RoundedRectangle(cornerRadius: 5, style: .continuous))
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 5, style: .continuous)
                                            .strokeBorder(CinemaTheme.goldText.opacity(0.4), lineWidth: 0.7)
                                    )
                            }
                        }

                        HStack(spacing: 6) {
                            Text("\(CineScoring.format(review.score)) / 5")
                                .font(.caption.weight(.black).monospacedDigit())
                                .foregroundStyle(review.verdict.tier.scoreBadgeText)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(
                                    review.verdict.tier.scoreBadgeFill,
                                    in: RoundedRectangle(cornerRadius: 7, style: .continuous)
                                )

                            // Hide theCineMontage watch-scale tagline on Approved Critic cards
                            if !profile.isApprovedCritic {
                                Text(review.verdict.shortTag)
                                    .font(.caption2.weight(.bold))
                                    .foregroundStyle(review.verdict.tier.accentColor)
                            }
                        }
                    }

                    Spacer()

                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.textMuted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if !trimmedComment.isEmpty {
                Text(trimmedComment)
                    .font(.subheadline)
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .multilineTextAlignment(.leading)
                    .lineSpacing(3)
                    .lineLimit(longReview ? 4 : nil)
                    .fixedSize(horizontal: false, vertical: !longReview)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                    .onTapGesture {
                        if longReview {
                            Haptics.light()
                            readerReview = review
                        } else {
                            Haptics.light()
                            Task { await openTitle(slug: review.title.slug) }
                        }
                    }
            }

            if longReview || (profile.isApprovedCritic && review.resolvedExternalReviewURL != nil) {
                HStack(spacing: 8) {
                    if longReview {
                        Button {
                            Haptics.light()
                            readerReview = review
                        } label: {
                            HStack(spacing: 5) {
                                Image(systemName: "book.pages")
                                    .font(.caption.weight(.bold))
                                Text("Read Full Review")
                                    .font(.caption.weight(.black))
                            }
                            .foregroundStyle(CinemaTheme.goldText)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 7)
                            .background(CinemaTheme.gold.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 10, style: .continuous)
                                    .strokeBorder(CinemaTheme.gold.opacity(0.42), lineWidth: 0.9)
                            )
                        }
                        .buttonStyle(.plain)
                    }

                    if profile.isApprovedCritic, let externalURL = review.resolvedExternalReviewURL {
                        Link(destination: externalURL) {
                            HStack(spacing: 5) {
                                Text(longReview ? "Original at \(siteLabel)" : "Read Full Review at \(siteLabel)")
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
                                    .strokeBorder(CinemaTheme.purpleAccent.opacity(0.42), lineWidth: 0.9)
                            )
                        }
                    }
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cinemaCard(cornerRadius: 16)
    }

    private func memberReviewReaderSheet(_ rev: MemberPublicReviewDTO, profile: MemberPublicProfileDTO) -> some View {
        let outletLabel = profile.criticPublication?.trimmingCharacters(in: .whitespacesAndNewlines)
        let siteLabel = (outletLabel?.isEmpty == false ? outletLabel! : profile.name)
        let trimmedComment = rev.comment?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""

        return NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // Title + Score Header Card
                    VStack(alignment: .leading, spacing: 14) {
                        HStack(alignment: .top, spacing: 12) {
                            CachedAsyncImage(urlString: rev.title.posterUrl, maxPixelSize: 240) {
                                RoundedRectangle(cornerRadius: 10).fill(CinemaTheme.elevated)
                            }
                            .frame(width: 60, height: 90)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

                            VStack(alignment: .leading, spacing: 6) {
                                Text("\(rev.title.type.displayName.uppercased()) • \(String(rev.title.releaseYear)) • \(rev.title.language)")
                                    .font(.caption2.weight(.bold))
                                    .foregroundStyle(CinemaTheme.goldText)

                                Text(rev.title.title)
                                    .font(.headline.weight(.black))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                                    .fixedSize(horizontal: false, vertical: true)

                                HStack(spacing: 6) {
                                    Text("\(CineScoring.format(rev.score)) / 5")
                                        .font(.caption.weight(.black).monospacedDigit())
                                        .foregroundStyle(rev.verdict.tier.scoreBadgeText)
                                        .padding(.horizontal, 9)
                                        .padding(.vertical, 4)
                                        .background(
                                            rev.verdict.tier.scoreBadgeFill,
                                            in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                                        )

                                    if !profile.isApprovedCritic {
                                        Text(rev.verdict.message)
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(rev.verdict.tier.accentColor)
                                            .lineLimit(2)
                                    }
                                }
                            }

                            Spacer(minLength: 0)
                        }

                        Divider().overlay(CinemaTheme.subtleBorder)

                        HStack(spacing: 10) {
                            UserAvatarView(
                                name: profile.name,
                                avatarURL: profile.resolvedAvatarURL,
                                size: 34,
                                isCritic: profile.isApprovedCritic
                            )
                            VStack(alignment: .leading, spacing: 2) {
                                HStack(spacing: 5) {
                                    Text(profile.name)
                                        .font(.subheadline.weight(.heavy))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                    if profile.isApprovedCritic {
                                        CriticBadgeView(size: 13)
                                    } else if profile.isVerifiedMember {
                                        VerifiedBadgeView(size: 13)
                                    }
                                }
                                if profile.isApprovedCritic, let outlet = outletLabel, !outlet.isEmpty {
                                    Text(outlet)
                                        .font(.caption2.weight(.semibold))
                                        .foregroundStyle(CinemaTheme.purpleAccent)
                                }
                            }
                            Spacer()
                        }

                        HStack(spacing: 10) {
                            Button {
                                Haptics.light()
                                let slug = rev.title.slug
                                readerReview = nil
                                Task { await openTitle(slug: slug) }
                            } label: {
                                HStack(spacing: 6) {
                                    Text("View Full Title Page")
                                        .font(.caption.weight(.black))
                                    Image(systemName: "arrow.right")
                                        .font(.caption2.weight(.black))
                                }
                                .foregroundStyle(.black)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .background(CinemaTheme.gold, in: Capsule())
                            }
                            .buttonStyle(.plain)

                            if profile.isApprovedCritic, let externalURL = rev.resolvedExternalReviewURL {
                                Link(destination: externalURL) {
                                    HStack(spacing: 5) {
                                        Text("Original at \(siteLabel)")
                                            .font(.caption.weight(.bold))
                                            .lineLimit(1)
                                        Image(systemName: "arrow.up.right.square")
                                            .font(.caption.weight(.bold))
                                    }
                                    .foregroundStyle(CinemaTheme.purpleAccent)
                                    .padding(.horizontal, 14)
                                    .padding(.vertical, 10)
                                    .background(CinemaTheme.purpleAccent.opacity(0.15), in: Capsule())
                                    .overlay(
                                        Capsule().strokeBorder(CinemaTheme.purpleAccent.opacity(0.45), lineWidth: 1)
                                    )
                                }
                            }
                        }
                    }
                    .padding(16)
                    .cinemaCard(
                        cornerRadius: 18,
                        accentBorder: profile.isApprovedCritic ? CinemaTheme.purpleAccent : CinemaTheme.gold
                    )

                    // Full Uncut Review Essay
                    if !trimmedComment.isEmpty {
                        Text(trimmedComment)
                            .font(.body)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .lineSpacing(5)
                            .textSelection(.enabled)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, 2)
                    }
                }
                .padding(16)
                .padding(.bottom, 28)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle(profile.isApprovedCritic ? "Critic Review" : "Member Review")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") {
                        readerReview = nil
                    }
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(CinemaTheme.goldText)
                }
            }
        }
        .presentationDetents([.large])
        .presentationDragIndicator(.visible)
    }

    private func paginationBar(
        currentPage: Int,
        totalPages: Int,
        onSelectPage: @escaping (Int) -> Void
    ) -> some View {
        let tokens = paginationTokens(current: currentPage, total: totalPages)

        return HStack(spacing: 6) {
            Button {
                onSelectPage(max(1, currentPage - 1))
            } label: {
                HStack(spacing: 3) {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 10, weight: .bold))
                    Text("Prev")
                        .font(.caption2.weight(.heavy))
                }
                .foregroundStyle(currentPage > 1 ? CinemaTheme.textPrimary : CinemaTheme.textMuted.opacity(0.45))
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .background(CinemaTheme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8))
            }
            .disabled(currentPage <= 1)
            .buttonStyle(.plain)

            Spacer(minLength: 2)

            HStack(spacing: 4) {
                ForEach(tokens) { token in
                    switch token {
                    case .ellipsis:
                        Text("…")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(CinemaTheme.textMuted)
                            .padding(.horizontal, 2)
                    case .page(let p):
                        let active = p == currentPage
                        Button {
                            if !active { onSelectPage(p) }
                        } label: {
                            Text("\(p)")
                                .font(.caption2.weight(.black).monospacedDigit())
                                .foregroundStyle(active ? .black : CinemaTheme.textSecondary)
                                .frame(minWidth: 28, minHeight: 28)
                                .padding(.horizontal, 4)
                                .background(
                                    active ? CinemaTheme.gold : CinemaTheme.surface,
                                    in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                                )
                                .overlay(
                                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                                        .strokeBorder(
                                            active ? CinemaTheme.gold : CinemaTheme.subtleBorder,
                                            lineWidth: 0.8
                                        )
                                )
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            Spacer(minLength: 2)

            Button {
                onSelectPage(min(totalPages, currentPage + 1))
            } label: {
                HStack(spacing: 3) {
                    Text("Next")
                        .font(.caption2.weight(.heavy))
                    Image(systemName: "chevron.right")
                        .font(.system(size: 10, weight: .bold))
                }
                .foregroundStyle(currentPage < totalPages ? CinemaTheme.textPrimary : CinemaTheme.textMuted.opacity(0.45))
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .background(CinemaTheme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8))
            }
            .disabled(currentPage >= totalPages)
            .buttonStyle(.plain)
        }
        .padding(.vertical, 4)
    }

    private func loadProfile() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let loaded = try await APIClient.shared.fetchMemberProfile(id: memberId)
            self.profile = loaded
            recomputeFilteredReviews()
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }

    private func performToggleFollow(_ current: MemberPublicProfileDTO) async {
        isTogglingFollow = true
        defer { isTogglingFollow = false }
        if await appState.toggleFollow(memberId: current.id) != nil {
            await loadProfile()
        }
    }

    private func performBlock() async {
        guard let current = profile else { return }
        isTogglingBlock = true
        defer { isTogglingBlock = false }
        if await appState.blockUser(memberId: current.id) {
            Haptics.success()
            await loadProfile()
        }
    }

    private func performUnblock() async {
        guard let current = profile else { return }
        isTogglingBlock = true
        defer { isTogglingBlock = false }
        if await appState.unblockUser(memberId: current.id) {
            Haptics.success()
            await loadProfile()
        }
    }

    private func openTitle(slug: String) async {
        isOpeningTitle = true
        defer { isOpeningTitle = false }
        if let detail = try? await APIClient.shared.fetchTitleDetail(slug: slug) {
            selectedTitle = detail.title
        }
    }

    private func initials(for name: String) -> String {
        let parts = name.split(separator: " ").prefix(2)
        let joined = parts.compactMap { $0.first }.map(String.init).joined().uppercased()
        return joined.isEmpty ? "CM" : joined
    }

    private func formattedMonthYear(_ isoString: String) -> String {
        guard let date = CineDateFormatters.parseISO(isoString) else { return "2026" }
        return CineDateFormatters.formatMonthYear(date)
    }
}

private struct MemberConnectionsSheet: View {
    let memberId: String
    let memberName: String
    let isSelf: Bool
    let initialTab: MemberProfileView.ConnectionsTab
    let onCountChanged: () -> Void

    @Environment(AppState.self) private var appState
    @Environment(\.openURL) private var openURL
    @Environment(\.dismiss) private var dismiss

    @State private var tab: MemberProfileView.ConnectionsTab
    @State private var users: [MemberConnectionDTO] = []
    @State private var isLoading = true
    @State private var selectedMemberId: String?

    init(
        memberId: String,
        memberName: String,
        isSelf: Bool,
        initialTab: MemberProfileView.ConnectionsTab,
        onCountChanged: @escaping () -> Void
    ) {
        self.memberId = memberId
        self.memberName = memberName
        self.isSelf = isSelf
        self.initialTab = initialTab
        self.onCountChanged = onCountChanged
        self._tab = State(initialValue: initialTab)
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                Picker("List", selection: $tab) {
                    Text("Followers").tag(MemberProfileView.ConnectionsTab.followers)
                    Text("Following").tag(MemberProfileView.ConnectionsTab.following)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 16)
                .padding(.top, 8)

                if isLoading {
                    Spacer()
                    ProgressView().tint(CinemaTheme.goldText)
                    Spacer()
                } else if users.isEmpty {
                    Spacer()
                    Text(tab == .followers ? "No followers yet." : "Not following anyone yet.")
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textMuted)
                    Spacer()
                } else {
                    ScrollView {
                        LazyVStack(spacing: 10) {
                            ForEach(users) { u in
                                HStack(spacing: 12) {
                                    Button {
                                        selectedMemberId = u.id
                                    } label: {
                                        HStack(spacing: 10) {
                                            Text(String(u.name.prefix(2)).uppercased())
                                                .font(.caption.weight(.black))
                                                .foregroundStyle(.white)
                                                .frame(width: 38, height: 38)
                                                .background(CinemaTheme.indigo, in: Circle())

                                            VStack(alignment: .leading, spacing: 2) {
                                                HStack(spacing: 4) {
                                                    Text(u.name)
                                                        .font(.subheadline.weight(.bold))
                                                        .foregroundStyle(CinemaTheme.textPrimary)
                                                        .lineLimit(1)
                                                    if u.isApprovedCritic {
                                                        CriticBadgeView(size: 12)
                                                    } else if u.isVerifiedMember {
                                                        VerifiedBadgeView(size: 12)
                                                    }
                                                }
                                                if u.isApprovedCritic, let pub = u.criticPublication, !pub.isEmpty {
                                                    Text("\(pub) • \(u.reviewCount) \(u.reviewCount == 1 ? "review" : "reviews")")
                                                        .font(.caption2)
                                                        .foregroundStyle(CinemaTheme.purpleAccent)
                                                        .lineLimit(1)
                                                } else {
                                                    Text("\(u.reviewCount) \(u.reviewCount == 1 ? "review" : "reviews")")
                                                        .font(.caption2)
                                                        .foregroundStyle(CinemaTheme.textMuted)
                                                }
                                            }
                                        }
                                    }
                                    .buttonStyle(.plain)

                                    Spacer()

                                    if isSelf && tab == .followers {
                                        HStack(spacing: 6) {
                                            Button("Remove") {
                                                Task {
                                                    if await appState.removeFollower(followerId: u.id) != nil {
                                                        users.removeAll { $0.id == u.id }
                                                        onCountChanged()
                                                    }
                                                }
                                            }
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                            .padding(.horizontal, 10)
                                            .padding(.vertical, 6)
                                            .background(CinemaTheme.subtleFill, in: Capsule())

                                            Button("Block") {
                                                Task {
                                                    if await appState.blockUser(memberId: u.id) {
                                                        users.removeAll { $0.id == u.id }
                                                        onCountChanged()
                                                    }
                                                }
                                            }
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(CinemaTheme.dangerRed)
                                            .padding(.horizontal, 10)
                                            .padding(.vertical, 6)
                                            .background(CinemaTheme.dangerFill, in: Capsule())
                                        }
                                        .buttonStyle(.plain)
                                    } else if !u.isSelf && appState.user != nil {
                                        let following = appState.followingIDs.contains(u.id) || u.isFollowing
                                        Button(following ? "Following" : "Follow") {
                                            Task {
                                                _ = await appState.toggleFollow(memberId: u.id)
                                                await loadList()
                                                onCountChanged()
                                            }
                                        }
                                        .font(.caption2.weight(.bold))
                                        .foregroundStyle(following ? CinemaTheme.textPrimary : .black)
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 6)
                                        .background(
                                            following ? CinemaTheme.subtleFill : CinemaTheme.gold,
                                            in: Capsule()
                                        )
                                        .buttonStyle(.plain)
                                    }
                                }
                                .padding(12)
                                .cinemaCard(cornerRadius: 14)
                            }
                        }
                        .padding(16)
                    }
                }
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle(memberName)
            .navigationBarTitleDisplayMode(.inline)
            .navigationDestination(item: $selectedMemberId) { id in
                MemberProfileView(memberId: id)
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
        .task(id: tab) {
            await loadList()
        }
    }

    private func loadList() async {
        isLoading = true
        defer { isLoading = false }
        users = (try? await APIClient.shared.fetchMemberConnections(id: memberId, tab: tab.rawValue)) ?? []
    }
}
