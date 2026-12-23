import SwiftUI

struct RootTabView: View {
    @Environment(AppState.self) private var appState
    @State private var selectedTab: AppTab = .home
    @State private var deepLinkedTitle: PublicTitleDTO?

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
            }
            .onReceive(NotificationCenter.default.publisher(for: .cineMontageRefreshAlerts)) { _ in
                Task { await appState.refreshNotifications() }
            }
            .onReceive(NotificationCenter.default.publisher(for: .cineMontageOpenSlug)) { note in
                if let slug = note.userInfo?["slug"] as? String {
                    appState.pendingDeepLinkSlug = slug
                }
            }
            .onChange(of: appState.pendingDeepLinkSlug) { _, slug in
                guard let slug, !slug.isEmpty else { return }
                appState.pendingDeepLinkSlug = nil
                Task {
                    if let detail = try? await APIClient.shared.fetchTitleDetail(slug: slug) {
                        deepLinkedTitle = detail.title
                    }
                }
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
