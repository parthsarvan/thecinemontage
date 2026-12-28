import SwiftUI
import WebKit

/// visionOS-native Trailer Preview Card: tapping Play opens the dedicated exact-16:9
/// floating Cinema Screen window (avoiding competing inline WebViews or stuck playback).
struct TrailerPlayerView: View {
    let trailerKey: String
    let title: String
    let backdropUrl: String?
    var cinemaPayload: SpatialTrailerPayload? = nil

    @Environment(\.openWindow) private var openWindow

    private var watchURL: URL {
        let encoded = trailerKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
        return URL(string: "https://www.youtube.com/watch?v=\(encoded)")
            ?? URL(string: "https://www.youtube.com")!
    }

    private var thumbnailURL: String {
        backdropUrl ?? "https://i.ytimg.com/vi/\(trailerKey)/hqdefault.jpg"
    }

    private var resolvedPayload: SpatialTrailerPayload {
        cinemaPayload ?? SpatialTrailerPayload(
            trailerKey: trailerKey,
            title: title,
            slug: "",
            foundersCutScore: 0,
            foundersCutTag: "",
            criticScore: nil,
            roomScore: nil,
            isUpcoming: true
        )
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 10) {
                Label("Official Trailer", systemImage: "film.fill")
                    .font(.headline.weight(.heavy))
                    .foregroundStyle(CinemaTheme.textPrimary)

                Spacer()

                Link(destination: watchURL) {
                    Label("YouTube", systemImage: "arrow.up.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
                .buttonStyle(.bordered)
                .controlSize(.small)
            }

            Button {
                openWindow(id: "cinema-trailer", value: resolvedPayload)
            } label: {
                ZStack {
                    Color.clear
                        .overlay {
                            CachedAsyncImage(urlString: thumbnailURL, maxPixelSize: 1280) {
                                Rectangle().fill(CinemaTheme.heroSurface)
                            }
                            .scaledToFill()
                        }
                        .clipped()

                    LinearGradient(
                        colors: [
                            Color.black.opacity(0.18),
                            Color.black.opacity(0.38),
                            Color.black.opacity(0.72)
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )

                    VStack(spacing: 12) {
                        ZStack {
                            Circle()
                                .fill(CinemaTheme.gold)
                                .frame(width: 68, height: 68)
                                .shadow(color: CinemaTheme.gold.opacity(0.45), radius: 18, y: 4)
                            Image(systemName: "play.fill")
                                .font(.title2.weight(.black))
                                .foregroundStyle(.black)
                                .offset(x: 2)
                        }

                        Label("Open in Cinema Screen (16:9)", systemImage: "rectangle.inset.filled.and.person.filled")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 6)
                            .background(.ultraThinMaterial, in: Capsule())
                            .overlay(Capsule().strokeBorder(Color.white.opacity(0.24), lineWidth: 0.9))
                    }
                }
                .aspectRatio(16.0 / 9.0, contentMode: .fit)
                .frame(maxWidth: .infinity)
                .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .strokeBorder(Color.white.opacity(0.20), lineWidth: 1)
                )
            }
            .buttonStyle(.plain)
            .spatialPosterHover(cornerRadius: 20)
        }
    }
}

/// Clean edge-to-edge 16:9 YouTube player with deterministic WKWebView teardown so closing
/// or dismissing Cinema Screen immediately halts audio/video and never freezes playback.
struct SpatialYouTubeEmbedWebView: UIViewRepresentable {
    let trailerKey: String

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsPictureInPictureMediaPlayback = true

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = true
        webView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.backgroundColor = .black
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        guard context.coordinator.loadedKey != trailerKey else { return }
        context.coordinator.loadedKey = trailerKey

        let embedURL = "https://www.youtube-nocookie.com/embed/\(trailerKey)?autoplay=1&controls=1&rel=0&iv_load_policy=3&playsinline=1&modestbranding=1&origin=https://thecinemontage.com"
        let html = """
        <!DOCTYPE html>
        <html>
        <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <style>
          html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
          iframe { position: fixed; inset: 0; width: 100vw; height: 100vh; border: 0; }
        </style>
        </head>
        <body>
          <iframe
            src="\(embedURL)"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowfullscreen
            referrerpolicy="strict-origin-when-cross-origin">
          </iframe>
        </body>
        </html>
        """
        webView.loadHTMLString(html, baseURL: URL(string: "https://thecinemontage.com"))
    }

    static func dismantleUIView(_ webView: WKWebView, coordinator: Coordinator) {
        coordinator.loadedKey = nil
        webView.stopLoading()
        webView.loadHTMLString("<html><body style='background:#000'></body></html>", baseURL: nil)
    }

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    final class Coordinator {
        var loadedKey: String?
    }
}
