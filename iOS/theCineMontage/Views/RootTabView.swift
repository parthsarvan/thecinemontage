import SwiftUI

struct RootTabView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.scenePhase) private var scenePhase
    private let pushManager = PushNotificationManager.shared

    struct DeepLinkMember: Identifiable {
        let id: String
    }

    @State private var selectedTab: AppTab = .home
    @State private var deepLinkedTitle: PublicTitleDTO?
    @State private var deepLinkedMember: DeepLinkMember?
    @State private var showFounderSheet = false
    @State private var showWhySheet = false
    @State private var isOpeningDeepLink = false
    @State private var activeDeepLinkSlug: String?

    enum AppTab: Hashable {
        case home
        case theaters
        case critics
        case news
        case more
    }

    @ViewBuilder
    private var tabViewWithCoreSheets: some View {
        @Bindable var state = appState

        baseTabView
            .tint(appState.theme == .light ? CinemaTheme.goldText : CinemaTheme.gold)
            .sheet(isPresented: $state.showAuthSheet) {
                AuthSheetView()
            }
            .background {
                Color.clear
                    .sheet(isPresented: $state.showAccountSheet) {
                        AccountView(onDismiss: { state.showAccountSheet = false })
                            .preferredColorScheme(appState.theme.colorScheme)
                    }
            }
            .background {
                Color.clear
                    .sheet(isPresented: $state.showExploreSheet) {
                        ExploreView(onDismiss: { state.showExploreSheet = false })
                            .preferredColorScheme(appState.theme.colorScheme)
                    }
            }
            .background {
                Color.clear
                    .sheet(isPresented: $state.showNotificationsSheet) {
                        NotificationsSheetView()
                    }
            }
    }

    @ViewBuilder
    private var tabViewWithAllSheets: some View {
        @Bindable var state = appState

        tabViewWithCoreSheets
            .background {
                Color.clear
                    .sheet(isPresented: $showFounderSheet) {
                        NavigationStack {
                            FounderView()
                                .toolbar {
                                    ToolbarItem(placement: .topBarTrailing) {
                                        Button("Done") { showFounderSheet = false }
                                            .font(.subheadline.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                    }
                                }
                        }
                        .preferredColorScheme(appState.theme.colorScheme)
                    }
            }
            .background {
                Color.clear
                    .sheet(isPresented: $showWhySheet) {
                        NavigationStack {
                            WhyCineMontageView()
                                .toolbar {
                                    ToolbarItem(placement: .topBarTrailing) {
                                        Button("Done") { showWhySheet = false }
                                            .font(.subheadline.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                    }
                                }
                        }
                        .preferredColorScheme(appState.theme.colorScheme)
                    }
            }
            .background {
                Color.clear
                    .sheet(isPresented: $state.showWrappedSheet) {
                        NavigationStack {
                            WrappedView()
                                .toolbar {
                                    ToolbarItem(placement: .topBarTrailing) {
                                        Button("Done") { state.showWrappedSheet = false }
                                            .font(.subheadline.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                    }
                                }
                        }
                        .preferredColorScheme(appState.theme.colorScheme)
                    }
            }
            .background {
                Color.clear
                    .sheet(item: $deepLinkedMember) { member in
                        NavigationStack {
                            MemberProfileView(memberId: member.id)
                                .toolbar {
                                    ToolbarItem(placement: .topBarTrailing) {
                                        Button("Done") { deepLinkedMember = nil }
                                            .font(.subheadline.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                    }
                                }
                        }
                        .preferredColorScheme(appState.theme.colorScheme)
                    }
            }
            .background {
                Color.clear
                    .sheet(item: $deepLinkedTitle) { title in
                        NavigationStack {
                            TitleDetailView(initialTitle: title)
                                .toolbar {
                                    ToolbarItem(placement: .topBarTrailing) {
                                        Button("Done") {
                                            deepLinkedTitle = nil
                                        }
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                    }
                                }
                        }
                        .preferredColorScheme(appState.theme.colorScheme)
                    }
            }
    }

    var body: some View {
        ZStack {
            // Keep each .sheet on its own view layer so SwiftUI never drops a deep-link
            // presentation due to stacked .sheet modifiers on TabView.
            tabViewWithAllSheets

            if isOpeningDeepLink {
                ZStack {
                    Color.black.opacity(0.45).ignoresSafeArea()
                    HStack(spacing: 12) {
                        ProgressView()
                            .tint(CinemaTheme.goldText)
                        Text("Opening review…")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                    }
                    .padding(.horizontal, 18)
                    .padding(.vertical, 12)
                    .background(CinemaTheme.elevated, in: Capsule())
                    .overlay(Capsule().stroke(CinemaTheme.subtleBorder, lineWidth: 1))
                }
                .transition(.opacity)
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
        .task {
            await appState.bootstrap()
            drainPendingPushDeepLinkIfNeeded()
        }
        .onAppear {
            drainPendingPushDeepLinkIfNeeded()
        }
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .active {
                drainPendingPushDeepLinkIfNeeded()
            }
        }
        .onChange(of: appState.pendingExplorePreset) { _, preset in
            if preset != nil {
                appState.showExploreSheet = true
            }
        }
        .onChange(of: appState.pendingOpenTheaters) { _, shouldOpen in
            if shouldOpen {
                appState.pendingOpenTheaters = false
                selectedTab = .theaters
            }
        }
        .onChange(of: deepLinkedTitle) { _, newValue in
            if newValue == nil {
                activeDeepLinkSlug = nil
            }
        }
        .onChange(of: pushManager.pendingSlug) { _, newSlug in
            guard let newSlug, !newSlug.isEmpty else { return }
            drainPendingPushDeepLinkIfNeeded()
        }
        .onOpenURL { url in
            handleUniversalLink(url)
        }
        .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
            if let url = activity.webpageURL {
                handleUniversalLink(url)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .cineMontageRefreshAlerts)) { _ in
            Task { await appState.refreshNotifications() }
        }
        .onReceive(NotificationCenter.default.publisher(for: .cineMontageOpenSlug)) { note in
            let slug = (note.userInfo?["slug"] as? String)
                ?? pushManager.consumePendingSlug()
            if let slug, !slug.isEmpty {
                _ = pushManager.consumePendingSlug()
                Task { await openTitleBySlug(slug) }
            }
        }
        .onChange(of: appState.pendingDeepLinkSlug) { _, slug in
            guard let slug, !slug.isEmpty else { return }
            appState.pendingDeepLinkSlug = nil
            Task { await openTitleBySlug(slug) }
        }
    }

    private func drainPendingPushDeepLinkIfNeeded() {
        guard let slug = pushManager.consumePendingSlug(), !slug.isEmpty else { return }
        Task {
            // Brief settle on cold launch so the root window & TabView are ready to present a sheet
            try? await Task.sleep(for: .milliseconds(180))
            await openTitleBySlug(slug)
        }
    }

    private func handleUniversalLink(_ url: URL) {
        guard let host = url.host?.lowercased(),
              host == "thecinemontage.com" || host == "www.thecinemontage.com" else {
            return
        }

        let parts = url.pathComponents.filter { $0 != "/" }
        guard let first = parts.first?.lowercased() else {
            selectedTab = .home
            return
        }

        switch first {
        case "title":
            if parts.count >= 2 {
                let slug = parts[1]
                Task { await openTitleBySlug(slug) }
            }
        case "movies":
            appState.selectedHomeMode = .movies
            selectedTab = .home
        case "series":
            appState.selectedHomeMode = .series
            selectedTab = .home
        case "book-tickets":
            selectedTab = .theaters
        case "critics", "for-critics", "publication":
            selectedTab = .critics
        case "news":
            selectedTab = .news
        case "explore":
            appState.showExploreSheet = true
        case "account":
            appState.showAccountSheet = true
        case "founder":
            showFounderSheet = true
        case "why-cinemontage", "methodology":
            showWhySheet = true
        case "wrapped":
            appState.showWrappedSheet = true
        case "member":
            if parts.count >= 2 {
                deepLinkedMember = DeepLinkMember(id: parts[1])
            }
        default:
            selectedTab = .home
        }
    }

    private func openTitleBySlug(_ slug: String) async {
        let cleanSlug = slug.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanSlug.isEmpty else { return }
        // Deduplicate if both cold-launch launchOptions and didReceive fire for the same tap
        if activeDeepLinkSlug == cleanSlug && (isOpeningDeepLink || deepLinkedTitle?.slug == cleanSlug) {
            return
        }
        activeDeepLinkSlug = cleanSlug
        isOpeningDeepLink = true
        defer {
            isOpeningDeepLink = false
        }

        // Dismiss any active sheet cleanly before presenting the target review
        var dismissedOther = false
        if appState.showNotificationsSheet {
            appState.showNotificationsSheet = false
            dismissedOther = true
        }
        if appState.showAuthSheet {
            appState.showAuthSheet = false
            dismissedOther = true
        }
        if showFounderSheet {
            showFounderSheet = false
            dismissedOther = true
        }
        if deepLinkedTitle != nil && deepLinkedTitle?.slug != cleanSlug {
            deepLinkedTitle = nil
            dismissedOther = true
        }
        if dismissedOther {
            try? await Task.sleep(for: .milliseconds(260))
        }

        // Retry once if the network interface is still waking up after lock-screen cold launch
        var detail = try? await APIClient.shared.fetchTitleDetail(slug: cleanSlug)
        if detail == nil {
            try? await Task.sleep(for: .milliseconds(450))
            detail = try? await APIClient.shared.fetchTitleDetail(slug: cleanSlug)
        }

        if let detail {
            appState.broadcastUpdatedTitle(detail.title)
            deepLinkedTitle = detail.title
        }
    }

    @ViewBuilder
    private var baseTabView: some View {
        let tabs = TabView(selection: $selectedTab) {
            Tab("Home", systemImage: "house.fill", value: AppTab.home) {
                ShowcaseFeedView()
            }
            Tab("Theaters", systemImage: "ticket.fill", value: AppTab.theaters) {
                FindTheaterView()
            }
            Tab("Critics", systemImage: "star.fill", value: AppTab.critics) {
                CriticsDirectoryView()
            }
            Tab("News", systemImage: "newspaper.fill", value: AppTab.news) {
                NewsView()
            }
            Tab("More", systemImage: "ellipsis", value: AppTab.more) {
                MoreMenuView()
            }
            .badge(appState.user != nil ? appState.unreadNotificationCount : 0)
        }
        .tabViewStyle(.sidebarAdaptable)

        if #available(iOS 26.0, *) {
            tabs.tabBarMinimizeBehavior(.onScrollDown)
        } else {
            tabs
        }
    }
}

/// Clean full-page More tab containing Account, Review Alerts, Diary & Wrapped, Appearance toggle, and About/Legal links.
private struct MoreMenuView: View {
    @Environment(AppState.self) private var appState
    @State private var showCodeOfConduct = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("MENU")
                            .font(.caption2.weight(.heavy))
                            .tracking(1.4)
                            .foregroundStyle(CinemaTheme.goldText)
                        Text(appState.user?.name ?? "Account & Settings")
                            .font(.title2.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                    }
                    .padding(.horizontal, 4)
                    .padding(.bottom, 4)

                    // 1. Account / Sign In
                    menuRowCard(
                        icon: "person.crop.circle.fill",
                        iconColor: CinemaTheme.goldText,
                        title: appState.user?.name ?? "Sign In / Account",
                        subtitle: appState.user != nil
                            ? "Profile, Watchlist, Reviews & Settings"
                            : "Sign in or create a free account"
                    ) {
                        Haptics.light()
                        if appState.user != nil {
                            appState.showAccountSheet = true
                        } else {
                            appState.authSheetInitialMode = .login
                            appState.showAuthSheet = true
                        }
                    }

                    // 2. Review Alerts (when signed in)
                    if appState.user != nil {
                        let count = appState.unreadNotificationCount
                        menuRowCard(
                            icon: count > 0 ? "bell.badge.fill" : "bell.fill",
                            iconColor: CinemaTheme.goldText,
                            title: "Review Alerts",
                            subtitle: count > 0
                                ? "\(count) unread alert\(count == 1 ? "" : "s")"
                                : "Upcoming release & verdict notifications",
                            badgeCount: count
                        ) {
                            Haptics.light()
                            appState.showNotificationsSheet = true
                            Task { await appState.refreshNotifications() }
                        }

                        // 3. Diary & Wrapped
                        menuRowCard(
                            icon: "book.pages.fill",
                            iconColor: CinemaTheme.goldText,
                            title: "Diary & Wrapped",
                            subtitle: "Your watch log, venues & yearly stats"
                        ) {
                            Haptics.light()
                            appState.showWrappedSheet = true
                        }
                    }

                    // 4. Switch Dark / Light Mode
                    menuRowCard(
                        icon: appState.theme.toggleSymbol,
                        iconColor: CinemaTheme.goldText,
                        title: appState.theme == .dark ? "Switch to Light Mode" : "Switch to Dark Mode",
                        subtitle: appState.theme == .dark ? "Currently using Dark appearance" : "Currently using Light appearance",
                        showChevron: false
                    ) {
                        Haptics.light()
                        withAnimation(.easeInOut(duration: 0.2)) {
                            appState.toggleTheme()
                        }
                    }

                    // 5. Why CineMontage, About, Critics Code of Conduct, Privacy Policy & Socials
                    VStack(spacing: 0) {
                        NavigationLink {
                            WhyCineMontageView()
                        } label: {
                            HStack {
                                Label("Why CineMontage", systemImage: "crown.fill")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.goldText)
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textMuted)
                            }
                            .padding(16)
                            .contentShape(Rectangle())
                        }

                        Divider().overlay(CinemaTheme.subtleBorder)

                        NavigationLink {
                            FounderView()
                        } label: {
                            HStack {
                                Label("About the Founders — The Sarvan Brothers", systemImage: "film.stack")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                                    .multilineTextAlignment(.leading)
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textMuted)
                            }
                            .padding(16)
                            .contentShape(Rectangle())
                        }

                        Divider().overlay(CinemaTheme.subtleBorder)

                        Button {
                            Haptics.light()
                            showCodeOfConduct = true
                        } label: {
                            HStack {
                                Label("Critics Code of Conduct", systemImage: "scale.3d")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.purpleAccent)
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textMuted)
                            }
                            .padding(16)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)

                        Divider().overlay(CinemaTheme.subtleBorder)

                        NavigationLink {
                            PrivacyPolicyView()
                        } label: {
                            HStack {
                                Label("Privacy Policy", systemImage: "hand.raised.fill")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textMuted)
                            }
                            .padding(16)
                            .contentShape(Rectangle())
                        }

                        Divider().overlay(CinemaTheme.subtleBorder)

                        VStack(alignment: .leading, spacing: 10) {
                            Label("Follow theCineMontage", systemImage: "megaphone.fill")
                                .font(.caption.weight(.black))
                                .foregroundStyle(CinemaTheme.goldText)

                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    socialPill("X", url: "https://x.com/thecinemontage")
                                    socialPill("Bluesky", url: "https://bsky.app/profile/thecinemontage.com")
                                    socialPill("Instagram", url: "https://www.instagram.com/thecinemontage")
                                    socialPill("Threads", url: "https://www.threads.com/@thecinemontage")
                                    socialPill("Facebook", url: "https://www.facebook.com/theCineMontage")
                                }
                            }
                        }
                        .padding(16)
                    }
                    .cinemaCard(cornerRadius: 18)
                    .padding(.top, 4)
                }
                .padding(.horizontal, 16)
                .padding(.top, 14)
                .padding(.bottom, 32)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    SearchToolbarButton()
                }
            }
            .sheet(isPresented: $showCodeOfConduct) {
                CriticsCodeOfConductSheet()
            }
        }
    }

    private func socialPill(_ label: String, url: String) -> some View {
        Group {
            if let dest = URL(string: url) {
                Link(destination: dest) {
                    HStack(spacing: 4) {
                        Text(label)
                            .font(.caption.weight(.bold))
                        Image(systemName: "arrow.up.right")
                            .font(.system(size: 9, weight: .bold))
                    }
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .padding(.horizontal, 11)
                    .padding(.vertical, 7)
                    .background(CinemaTheme.subtleFill, in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8))
                }
            }
        }
    }

    @ViewBuilder
    private func menuRowCard(
        icon: String,
        iconColor: Color,
        title: String,
        subtitle: String,
        badgeCount: Int = 0,
        showChevron: Bool = true,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            HStack(spacing: 14) {
                Image(systemName: icon)
                    .font(.title3.weight(.semibold))
                    .foregroundStyle(iconColor)
                    .frame(width: 42, height: 42)
                    .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                    )

                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text(subtitle)
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .lineLimit(1)
                }

                Spacer(minLength: 8)

                if badgeCount > 0 {
                    Text(badgeCount > 9 ? "9+" : "\(badgeCount)")
                        .font(.caption2.weight(.black).monospacedDigit())
                        .foregroundStyle(.black)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(CinemaTheme.gold, in: Capsule())
                }

                if showChevron {
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.textMuted)
                }
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .cinemaCard(cornerRadius: 18)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
