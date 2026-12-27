import SwiftUI

/// High-performance cached image loader using URLSession + URLCache + NSCache
/// for silky 120Hz scrolling across poster carousels, grids, and cast strips.
final class ImageMemoryCache: @unchecked Sendable {
    static let shared = ImageMemoryCache()
    private let cache = NSCache<NSString, UIImage>()

    private init() {
        cache.countLimit = 400
        cache.totalCostLimit = 120 * 1024 * 1024
    }

    func image(for url: URL) -> UIImage? {
        cache.object(forKey: url.absoluteString as NSString)
    }

    func store(_ image: UIImage, for url: URL) {
        let cost = Int(image.size.width * image.size.height * image.scale * image.scale * 4)
        cache.setObject(image, forKey: url.absoluteString as NSString, cost: cost)
    }
}

struct CachedAsyncImage<Placeholder: View>: View {
    let urlString: String?
    var contentMode: ContentMode = .fill
    @ViewBuilder let placeholder: () -> Placeholder

    @State private var loadedImage: UIImage?
    @State private var isLoading = false

    private var resolvedURL: URL? {
        guard let urlString, !urlString.isEmpty else { return nil }
        if urlString.hasPrefix("/") {
            return URL(string: "https://thecinemontage.com\(urlString)")
        }
        return URL(string: urlString)
    }

    var body: some View {
        let displayImage = loadedImage ?? resolvedURL.flatMap { ImageMemoryCache.shared.image(for: $0) }
        Group {
            if let image = displayImage {
                Image(uiImage: image)
                    .resizable()
                    .aspectRatio(contentMode: contentMode)
                    .transition(.opacity.animation(.easeOut(duration: 0.18)))
            } else {
                placeholder()
            }
        }
        .task(id: urlString) {
            await load()
        }
    }

    @MainActor
    private func load() async {
        guard let url = resolvedURL else {
            loadedImage = nil
            return
        }

        if let cached = ImageMemoryCache.shared.image(for: url) {
            self.loadedImage = cached
            return
        }

        isLoading = true
        defer { isLoading = false }

        do {
            var req = URLRequest(url: url)
            req.cachePolicy = .returnCacheDataElseLoad
            let (data, _) = try await URLSession.shared.data(for: req)
            // Decode & prepare bitmap OFF the main thread to eliminate scroll-frame decode hitches
            let prepared: UIImage? = await Task.detached(priority: .userInitiated) {
                guard let raw = UIImage(data: data) else { return nil }
                return await raw.byPreparingForDisplay() ?? raw
            }.value
            if let img = prepared {
                ImageMemoryCache.shared.store(img, for: url)
                self.loadedImage = img
            }
        } catch {
            // Keep placeholder silently on cancellation or offline
        }
    }
}
