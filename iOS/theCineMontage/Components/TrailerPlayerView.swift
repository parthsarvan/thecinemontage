import SwiftUI
import WebKit

struct TrailerPlayerView: View {
    let trailerKey: String
    let title: String
    let backdropUrl: String?

    @State private var isPlaying = false

    private var watchURL: URL {
        URL(string: "https://www.youtube.com/watch?v=\(trailerKey)")!
    }

    private var thumbnailURL: String {
        backdropUrl ?? "https://i.ytimg.com/vi/\(trailerKey)/hqdefault.jpg"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 2) {
                    Label("Official Trailer", systemImage: "film.fill")
                        .font(.title3.weight(.heavy))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("Watch the official preview for \(title) in HD")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textMuted)
                        .lineLimit(1)
                }

                Spacer(minLength: 8)

                Link(destination: watchURL) {
                    HStack(spacing: 4) {
                        Text("YouTube")
                            .font(.caption2.weight(.bold))
                        Image(systemName: "arrow.up.right")
                            .font(.system(size: 9, weight: .bold))
                    }
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .liquidGlassPill(interactive: true)
                }
            }

            ZStack {
                if isPlaying {
                    YouTubeEmbedWebView(trailerKey: trailerKey)
                } else {
                    Button {
                        Haptics.light()
                        isPlaying = true
                    } label: {
                        ZStack {
                            CachedAsyncImage(urlString: thumbnailURL) {
                                Rectangle().fill(CinemaTheme.elevated)
                            }
                            .scaledToFill()

                            LinearGradient(
                                colors: [
                                    Color.black.opacity(0.25),
                                    Color.black.opacity(0.42),
                                    Color.black.opacity(0.75)
                                ],
                                startPoint: .top,
                                endPoint: .bottom
                            )

                            VStack(spacing: 10) {
                                ZStack {
                                    Circle()
                                        .fill(CinemaTheme.gold)
                                        .frame(width: 66, height: 66)
                                        .shadow(color: CinemaTheme.gold.opacity(0.45), radius: 16, y: 4)
                                    Image(systemName: "play.fill")
                                        .font(.title2.weight(.black))
                                        .foregroundStyle(.black)
                                        .offset(x: 2)
                                }

                                Text("Play Official Trailer")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 5)
                                    .background(Color.black.opacity(0.65), in: Capsule())
                                    .overlay(Capsule().strokeBorder(Color.white.opacity(0.18), lineWidth: 0.8))
                            }
                        }
                    }
                    .buttonStyle(.plain)
                }
            }
            .aspectRatio(16.0 / 9.0, contentMode: .fit)
            .frame(maxWidth: .infinity)
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(Color.white.opacity(0.14), lineWidth: 1)
            )
            .shadow(color: .black.opacity(0.55), radius: 16, y: 8)
        }
    }
}

private struct YouTubeEmbedWebView: UIViewRepresentable {
    let trailerKey: String

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsPictureInPictureMediaPlayback = true

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.backgroundColor = .black
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        guard context.coordinator.loadedKey != trailerKey else { return }
        context.coordinator.loadedKey = trailerKey

        let embedURL = "https://www.youtube-nocookie.com/embed/\(trailerKey)?autoplay=1&controls=1&rel=0&iv_load_policy=3&playsinline=1&enablejsapi=1&origin=https://thecinemontage.com"
        let html = """
        <!DOCTYPE html>
        <html>
        <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <style>
          html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
          iframe { position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0; }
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

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    final class Coordinator {
        var loadedKey: String?
    }
}
