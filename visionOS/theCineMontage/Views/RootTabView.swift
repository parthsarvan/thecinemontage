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
        case movies
        case series
        case critics
        case why
        case explore
    }

    var body: some View {
        @Bindable var state = appState

        ZStack {
            // Keep each .sheet on its own view layer so SwiftUI never drops a deep-link
            // presentation due to stacked .sheet modifiers on TabView.
            // Note: Do NOT apply a global .tint(gold) on visionOS — it turns native frosted
            // glass toolbar circles and .bordered buttons into opaque colored pills.
            baseTabView
                .sheet(isPresented: $state.showAuthSheet) {
                    AuthSheetView()
                }
                .background {
                    Color.clear
                        .sheet(isPresented: $state.showAccountSheet) {
                            AccountView(onDismiss: { state.showAccountSheet = false })
                                .spatialSheetSize(width: 760, height: 780)
                                .preferredColorScheme(appState.theme.colorScheme)
                        }
                }
                .background {
                    Color.clear
                        .sheet(isPresented: $state.showNotificationsSheet) {
                            NotificationsSheetView()
                                .spatialSheetSize(width: 700, height: 740)
                        }
                }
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
                            .spatialSheetSize(width: 860, height: 780)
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
                            .spatialSheetSize(width: 860, height: 780)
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
                            .spatialSheetSize(width: 880, height: 780)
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
                            .spatialSheetSize(width: 840, height: 780)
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
                            .spatialSheetSize(width: 1180, height: 800)
                            .preferredColorScheme(appState.theme.colorScheme)
                        }
                }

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
                selectedTab = .explore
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
            selectedTab = .movies
        case "series":
            selectedTab = .series
        case "critics":
            selectedTab = .critics
        case "explore":
            selectedTab = .explore
        case "account":
            appState.showAccountSheet = true
        case "founder":
            showFounderSheet = true
        case "why-cinemontage":
            selectedTab = .why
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
        // On visionOS, standard TabView automatically renders as Apple's signature floating glass
        // left-side ornament outside the main cinema window.
        TabView(selection: $selectedTab) {
            Tab("Home", systemImage: "house.fill", value: AppTab.home) {
                ShowcaseFeedView(mode: .all)
            }
            Tab("Movies", systemImage: "film.fill", value: AppTab.movies) {
                ShowcaseFeedView(mode: .movies)
            }
            Tab("TV Series", systemImage: "tv.fill", value: AppTab.series) {
                ShowcaseFeedView(mode: .series)
            }
            Tab("Critics", systemImage: "star.fill", value: AppTab.critics) {
                CriticsDirectoryView()
            }
            Tab("Why", systemImage: "crown.fill", value: AppTab.why) {
                NavigationStack {
                    WhyCineMontageView()
                }
            }
            Tab("Explore", systemImage: "magnifyingglass", value: AppTab.explore) {
                ExploreView()
            }
        }
    }
}
