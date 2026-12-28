import SwiftUI

@main
struct theCineMontageApp: App {
    @UIApplicationDelegateAdaptor(PushAppDelegate.self) private var pushDelegate
    @State private var appState = AppState()

    init() {
        URLCache.shared = URLCache(
            memoryCapacity: 120 * 1024 * 1024,
            diskCapacity: 400 * 1024 * 1024
        )
    }

    var body: some Scene {
        // 1. Primary Spatial Cinema Window (adaptive Dark / Light Mode frosted glass, 1360x860 widescreen)
        WindowGroup(id: "main") {
            RootTabView()
                .environment(appState)
                .preferredColorScheme(appState.theme.colorScheme)
        }
        .defaultSize(width: 1360, height: 860)

        // 2. Pop-Out "Cinema Screen" Trailer Window — exact 16:9 (1280x720) zero-letterbox floating theater!
        WindowGroup(id: "cinema-trailer", for: SpatialTrailerPayload.self) { $payload in
            Group {
                if let payload {
                    CinemaTrailerWindowView(payload: payload)
                } else {
                    ContentUnavailableView(
                        "No Trailer Selected",
                        systemImage: "film.stack",
                        description: Text("Select Play Cinema Trailer on any movie or TV series.")
                    )
                }
            }
            .environment(appState)
            .preferredSurroundingsEffect(.systemDark)
        }
        .defaultSize(width: 1280, height: 720)
        .windowStyle(.plain)

        // 3. Pop-Out Side-by-Side Movie Comparison Window — compare two movies side-by-side in space!
        WindowGroup(id: "title-window", for: String.self) { $slug in
            Group {
                if let slug, !slug.isEmpty {
                    PopOutTitleWindowView(slug: slug)
                } else {
                    ContentUnavailableView(
                        "No Title Selected",
                        systemImage: "popcorn",
                        description: Text("Use Pop Out on any title to compare movies side-by-side.")
                    )
                }
            }
            .environment(appState)
            .preferredColorScheme(appState.theme.colorScheme)
        }
        .defaultSize(width: 1200, height: 820)

        // 4. "Wall Poster Mode" — Borderless Floating 3D Cinema Lightbox Poster you can hang anywhere in your room!
        WindowGroup(id: "wall-poster", for: SpatialPosterPayload.self) { $payload in
            Group {
                if let payload {
                    WallPosterWindowView(payload: payload)
                } else {
                    EmptyView()
                }
            }
            .environment(appState)
        }
        .defaultSize(width: 440, height: 660)
        .windowStyle(.plain)
    }
}
