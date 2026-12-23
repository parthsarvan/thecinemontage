import SwiftUI

@main
struct theCineMontageApp: App {
    @UIApplicationDelegateAdaptor(PushAppDelegate.self) private var pushDelegate
    @State private var appState = AppState()

    init() {
        // Configure global URLCache for smooth 120Hz poster & cast headshot scrolling
        URLCache.shared = URLCache(
            memoryCapacity: 100 * 1024 * 1024,
            diskCapacity: 400 * 1024 * 1024
        )
    }

    var body: some Scene {
        WindowGroup {
            RootTabView()
                .environment(appState)
        }
    }
}
