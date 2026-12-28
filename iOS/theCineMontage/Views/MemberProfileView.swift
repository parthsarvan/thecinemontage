import SwiftUI

struct MemberProfileView: View {
    let memberId: String

    @Environment(AppState.self) private var appState

    @State private var profile: MemberPublicProfileDTO?
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var isTogglingFollow = false
    @State private var isTogglingBlock = false
    @State private var connectionsTab: ConnectionsTab?
    @State private var selectedTitle: PublicTitleDTO?
    @State private var isOpeningTitle = false
    @State private var showBlockConfirm = false
    @State private var visibleReviewLimit = 30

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
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 20) {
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
                            let displayedReviews = Array(profile.reviews.prefix(visibleReviewLimit))
                            let remaining = max(0, profile.reviews.count - displayedReviews.count)

                            HStack(spacing: 6) {
                                if profile.isApprovedCritic {
                                    Image(systemName: "star.fill")
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(CinemaTheme.purpleAccent)
                                }
                                Text(
                                    profile.isApprovedCritic
                                        ? "Approved Critic Reviews (\(profile.reviewCount))"
                                        : "Reviews in The Room (\(profile.reviewCount))"
                                )
                                    .font(.title3.weight(.black))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                            }

                            LazyVStack(alignment: .leading, spacing: 12) {
                                ForEach(displayedReviews) { review in
                                    reviewRow(review, profile: profile)
                                        .onAppear {
                                            if review.id == displayedReviews.last?.id && remaining > 0 {
                                                visibleReviewLimit += 30
                                            }
                                        }
                                }

                                if remaining > 0 {
                                    Button {
                                        visibleReviewLimit += 40
                                    } label: {
                                        Text("Load More Reviews (\(remaining) remaining)")
                                            .font(.caption.weight(.black))
                                            .foregroundStyle(CinemaTheme.goldText)
                                            .frame(maxWidth: .infinity)
                                            .padding(.vertical, 12)
                                            .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                            .overlay(
                                                RoundedRectangle(cornerRadius: 14, style: .continuous)
                                                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                                            )
                                    }
                                    .buttonStyle(.plain)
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

        return VStack(alignment: .leading, spacing: 10) {
            Button {
                Haptics.light()
                Task { await openTitle(slug: review.title.slug) }
            } label: {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(alignment: .top, spacing: 12) {
                        CachedAsyncImage(urlString: review.title.posterUrl) {
                            RoundedRectangle(cornerRadius: 10).fill(CinemaTheme.elevated)
                        }
                        .frame(width: 54, height: 80)
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

                        VStack(alignment: .leading, spacing: 5) {
                            Text(review.title.title)
                                .font(.subheadline.weight(.black))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .multilineTextAlignment(.leading)

                            Text("\(review.title.type.displayName) • \(String(review.title.releaseYear)) • \(review.title.language)")
                                .font(.caption2)
                                .foregroundStyle(CinemaTheme.textMuted)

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

                    if let comment = review.comment?.trimmingCharacters(in: .whitespacesAndNewlines), !comment.isEmpty {
                        Text(comment)
                            .font(.subheadline)
                            .foregroundStyle(CinemaTheme.textSecondary)
                            .multilineTextAlignment(.leading)
                            .lineSpacing(3)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if profile.isApprovedCritic, let externalURL = review.resolvedExternalReviewURL {
                Link(destination: externalURL) {
                    HStack(spacing: 6) {
                        Text("Read Full Review at \(siteLabel)")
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
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cinemaCard(cornerRadius: 16)
    }

    private func loadProfile() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            self.profile = try await APIClient.shared.fetchMemberProfile(id: memberId)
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
