import SwiftUI

struct RootTabView: View {
    @Environment(AppState.self) private var appState
    @State private var selectedTab: AppTab = .home
    @State private var deepLinkedTitle: PublicTitleDTO?
    @State private var showFounderSheet = false

    enum AppTab: Hashable {
        case home
        case movies
        case series
        case explore
        case account
    }

    var body: some View {
        @Bindable var state = appState

        baseTabView
            .tint(CinemaTheme.gold)
            .preferredColorScheme(.dark)
            .sheet(isPresented: $state.showAuthSheet) {
                AuthSheetView()
            }
            .sheet(isPresented: $state.showNotificationsSheet) {
                NotificationsSheetView()
            }
            .sheet(isPresented: $showFounderSheet) {
                NavigationStack {
                    FounderView()
                        .toolbar {
                            ToolbarItem(placement: .topBarTrailing) {
                                Button("Done") { showFounderSheet = false }
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(.white)
                            }
                        }
                }
                .preferredColorScheme(.dark)
            }
            .sheet(item: $deepLinkedTitle) { title in
                NavigationStack {
                    TitleDetailView(initialTitle: title)
                        .toolbar {
                            ToolbarItem(placement: .topBarTrailing) {
                                Button("Done") {
                                    deepLinkedTitle = nil
                                }
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(.white)
                            }
                        }
                }
                .preferredColorScheme(.dark)
            }
            .task {
                await appState.bootstrap()
                // Drain any push notification slug that arrived during cold launch
                if let coldSlug = PushNotificationManager.shared.consumePendingSlug() {
                    await openTitleBySlug(coldSlug)
                }
            }
            .onAppear {
                if let coldSlug = PushNotificationManager.shared.consumePendingSlug() {
                    Task { await openTitleBySlug(coldSlug) }
                }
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
                    ?? PushNotificationManager.shared.consumePendingSlug()
                if let slug, !slug.isEmpty {
                    _ = PushNotificationManager.shared.consumePendingSlug()
                    Task { await openTitleBySlug(slug) }
                }
            }
            .onChange(of: appState.pendingDeepLinkSlug) { _, slug in
                guard let slug, !slug.isEmpty else { return }
                appState.pendingDeepLinkSlug = nil
                Task { await openTitleBySlug(slug) }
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
        case "explore":
            selectedTab = .explore
        case "founder":
            showFounderSheet = true
        default:
            selectedTab = .home
        }
    }

    private func openTitleBySlug(_ slug: String) async {
        // Dismiss any active sheet cleanly before opening the target review
        if appState.showNotificationsSheet {
            appState.showNotificationsSheet = false
            try? await Task.sleep(for: .milliseconds(220))
        }
        if let detail = try? await APIClient.shared.fetchTitleDetail(slug: slug) {
            appState.broadcastUpdatedTitle(detail.title)
            deepLinkedTitle = detail.title
        }
    }

    @ViewBuilder
    private var baseTabView: some View {
        let tabs = TabView(selection: $selectedTab) {
            Tab("Home", systemImage: "house.fill", value: AppTab.home) {
                ShowcaseFeedView(mode: .all)
            }
            Tab("Movies", systemImage: "film.fill", value: AppTab.movies) {
                ShowcaseFeedView(mode: .movies)
            }
            Tab("TV Series", systemImage: "tv.fill", value: AppTab.series) {
                ShowcaseFeedView(mode: .series)
            }
            Tab("Explore", systemImage: "magnifyingglass", value: AppTab.explore, role: .search) {
                ExploreView()
            }
            Tab("Account", systemImage: "person.crop.circle.fill", value: AppTab.account) {
                AccountView()
            }
        }
        .tabViewStyle(.sidebarAdaptable)

        if #available(iOS 26.0, *) {
            tabs.tabBarMinimizeBehavior(.onScrollDown)
        } else {
            tabs
        }
    }
}
