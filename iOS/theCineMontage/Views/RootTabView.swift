import SwiftUI

struct RootTabView: View {
    @Environment(AppState.self) private var appState
    @State private var selectedTab: AppTab = .home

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
            .task {
                await appState.bootstrap()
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
