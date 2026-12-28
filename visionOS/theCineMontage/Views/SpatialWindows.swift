import SwiftUI

/// Dedicated exact-16:9 Floating Cinema Screen Trailer Window (.windowStyle(.plain)).
/// Pure distraction-free edge-to-edge theater video with automatic clean WKWebView teardown
/// when closed via visionOS's native window close control.
struct CinemaTrailerWindowView: View {
    let payload: SpatialTrailerPayload
    @State private var isClosing = false

    var body: some View {
        ZStack {
            Color.black
            if !isClosing {
                SpatialYouTubeEmbedWebView(trailerKey: payload.trailerKey)
            }
        }
        .aspectRatio(16.0 / 9.0, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 28, style: .continuous)
                .strokeBorder(Color.white.opacity(0.16), lineWidth: 1)
        )
        .shadow(color: .black.opacity(0.65), radius: 28, y: 12)
        .onDisappear {
            isClosing = true
        }
    }
}

/// Pure-visionOS "Wall Poster Mode" — Borderless Floating 3D Cinema Lightbox Poster
/// that users can drag and hang anywhere in their living room or workspace!
struct WallPosterWindowView: View {
    let payload: SpatialPosterPayload
    @Environment(\.openWindow) private var openWindow
    @Environment(\.dismissWindow) private var dismissWindow

    var body: some View {
        Color.clear
            .overlay {
                CachedAsyncImage(urlString: payload.posterUrl, maxPixelSize: 1000) {
                    Rectangle().fill(CinemaTheme.heroSurface)
                }
                .scaledToFill()
            }
            .clipped()
            .aspectRatio(2.0 / 3.0, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 28, style: .continuous)
                .strokeBorder(
                    LinearGradient(
                        colors: [
                            CinemaTheme.gold.opacity(0.60),
                            Color.white.opacity(0.22),
                            CinemaTheme.gold.opacity(0.25)
                        ],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    ),
                    lineWidth: 1.5
                )
        )
        .shadow(color: .black.opacity(0.65), radius: 26, y: 12)
        .ornament(
            visibility: .visible,
            attachmentAnchor: .scene(.bottom),
            contentAlignment: .center
        ) {
            HStack(spacing: 10) {
                if !payload.isUpcoming && payload.foundersCutScore > 0 {
                    HStack(spacing: 4) {
                        Image(systemName: "rosette")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(CinemaTheme.gold)
                        Text(CineScoring.format(payload.foundersCutScore))
                            .font(.caption.weight(.black).monospacedDigit())
                            .foregroundStyle(.white)
                    }
                    .padding(.horizontal, 9)
                    .padding(.vertical, 5)
                    .background(CinemaTheme.gold.opacity(0.22), in: Capsule())

                    if !payload.foundersCutTag.isEmpty {
                        Text(payload.foundersCutTag)
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(.white.opacity(0.92))
                            .lineLimit(1)
                    }
                } else {
                    Text(payload.title)
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                }

                Divider().frame(height: 16)

                Button {
                    openWindow(id: "title-window", value: payload.slug)
                } label: {
                    Image(systemName: "doc.text.magnifyingglass")
                        .font(.caption.weight(.bold))
                }
                .buttonStyle(.bordered)
                .controlSize(.small)
                .accessibilityLabel("Open Review")

                Button {
                    dismissWindow(id: "wall-poster", value: payload)
                } label: {
                    Image(systemName: "xmark")
                        .font(.caption.weight(.bold))
                }
                .buttonStyle(.bordered)
                .controlSize(.small)
                .accessibilityLabel("Close Wall Poster")
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .glassBackgroundEffect(in: Capsule())
        }
    }
}

/// Standalone Pop-Out Title Window so users can place two full Spatial Screening Stages side-by-side!
struct PopOutTitleWindowView: View {
    let slug: String
    @Environment(AppState.self) private var appState
    @State private var loadedTitle: PublicTitleDTO?
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            ZStack {
                if let loadedTitle {
                    TitleDetailView(initialTitle: loadedTitle)
                } else if let errorMessage {
                    VStack(spacing: 12) {
                        Image(systemName: "wifi.exclamationmark")
                            .font(.largeTitle)
                            .foregroundStyle(CinemaTheme.gold)
                        Text("Couldn't open review")
                            .font(.headline.weight(.bold))
                        Text(errorMessage)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        Button("Retry") {
                            Task { await load() }
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(CinemaTheme.gold)
                    }
                } else {
                    VStack(spacing: 12) {
                        ProgressView().tint(CinemaTheme.gold)
                        Text("Opening spatial review…")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(CinemaTheme.textSecondary)
                    }
                }
            }
        }
        .task(id: slug) {
            await load()
        }
    }

    private func load() async {
        errorMessage = nil
        do {
            let detail = try await APIClient.shared.fetchTitleDetail(slug: slug)
            appState.broadcastUpdatedTitle(detail.title)
            self.loadedTitle = detail.title
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }
}
