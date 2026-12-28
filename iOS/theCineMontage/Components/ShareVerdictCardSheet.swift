import SwiftUI

struct VerdictCardPayload: Identifiable, Hashable {
    var id: String { "\(slug)-\(sourceLabel)-\(score)" }
    let title: String
    let slug: String
    let releaseYear: Int
    let mediaType: MediaType
    let language: String
    let posterUrl: String
    let score: Double
    let verdict: VerdictInfo
    let sourceLabel: String
    let reviewerName: String?
    let quote: String?
    var isCriticCard: Bool = false
    var criticPublication: String? = nil
    var externalReviewHost: String? = nil
    var criticScore: Double? = nil
    var criticCount: Int = 0
    var roomScore: Double? = nil
    var roomCount: Int = 0
}

enum VerdictCardAspect: String, CaseIterable, Identifiable {
    case story = "9:16 Story"
    case square = "1:1 Square"

    var id: String { rawValue }

    var renderSize: CGSize {
        switch self {
        case .story: return CGSize(width: 540, height: 960)
        case .square: return CGSize(width: 540, height: 540)
        }
    }
}

struct ShareVerdictCardSheet: View {
    let primary: VerdictCardPayload
    let alternate: VerdictCardPayload?

    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    @State private var useAlternate = false
    @State private var aspect: VerdictCardAspect = .story
    @State private var hideScore = false
    @State private var posterUIImage: UIImage?
    @State private var renderedUIImage: UIImage?
    @State private var isRendering = false

    private var activeCard: VerdictCardPayload {
        if useAlternate, let alternate {
            return alternate
        }
        return primary
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    // Optional toggle between Founder's Cut and My Verdict
                    if let alternate {
                        Picker("Source", selection: $useAlternate) {
                            Text(primary.sourceLabel).tag(false)
                            Text(alternate.sourceLabel).tag(true)
                        }
                        .pickerStyle(.segmented)
                    }

                    // Format toggle: 9:16 Story vs 1:1 Square
                    Picker("Aspect Ratio", selection: $aspect) {
                        ForEach(VerdictCardAspect.allCases) { item in
                            Text(item.rawValue).tag(item)
                        }
                    }
                    .pickerStyle(.segmented)

                    // Optional Hide Score teaser toggle (defaults to score shown)
                    Toggle(isOn: $hideScore) {
                        HStack(spacing: 6) {
                            Image(systemName: hideScore ? "eye.slash.fill" : "eye.fill")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.goldText)
                            Text("Hide Score (Teaser Card)")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                        }
                    }
                    .tint(CinemaTheme.gold)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                    )

                    // Live Card Preview
                    ZStack {
                        if let renderedUIImage {
                            Image(uiImage: renderedUIImage)
                                .resizable()
                                .scaledToFit()
                                .frame(maxHeight: aspect == .story ? 430 : 340)
                                .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                                )
                                .shadow(color: CinemaTheme.cardShadow, radius: 18, y: 10)
                        } else {
                            RoundedRectangle(cornerRadius: 20, style: .continuous)
                                .fill(CinemaTheme.surface)
                                .frame(height: 360)
                                .overlay {
                                    VStack(spacing: 10) {
                                        ProgressView().tint(CinemaTheme.goldText)
                                        Text("Rendering HD Verdict Card…")
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(CinemaTheme.textMuted)
                                    }
                                }
                        }
                    }

                    // Native iOS ShareLink (Instagram Stories, WhatsApp, iMessage, Save Image)
                    if let renderedUIImage {
                        let transferableImage = Image(uiImage: renderedUIImage)
                        ShareLink(
                            item: transferableImage,
                            preview: SharePreview(
                                hideScore
                                    ? "Check out the review for \(activeCard.title) on theCineMontage"
                                    : "\(activeCard.title) — \(CineScoring.format(activeCard.score))/5 on theCineMontage",
                                image: transferableImage
                            )
                        ) {
                            HStack(spacing: 8) {
                                Image(systemName: "square.and.arrow.up")
                                    .font(.headline.weight(.bold))
                                Text("Share or Save HD Card")
                                    .font(.headline.weight(.black))
                            }
                            .foregroundStyle(.black)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 14)
                            .background(CinemaTheme.gold, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        }
                        .buttonStyle(.plain)

                        Text("Tap above to post to Instagram Stories, WhatsApp, Messages, or choose Save Image.")
                            .font(.caption2)
                            .foregroundStyle(CinemaTheme.textMuted)
                            .multilineTextAlignment(.center)
                    }
                }
                .padding(20)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle("Share Verdict Card")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
        .task(id: activeCard.posterUrl) {
            await loadPosterImage()
            renderCard()
        }
        .onChange(of: aspect) { _, _ in
            renderCard()
        }
        .onChange(of: useAlternate) { _, _ in
            renderCard()
        }
        .onChange(of: hideScore) { _, _ in
            renderCard()
        }
    }

    private func loadPosterImage() async {
        guard let url = URL(string: activeCard.posterUrl) else { return }
        if let cached = ImageMemoryCache.shared.image(for: url) {
            self.posterUIImage = cached
            return
        }
        var req = URLRequest(url: url)
        req.cachePolicy = .returnCacheDataElseLoad
        if let (data, _) = try? await URLSession.shared.data(for: req),
           let img = UIImage(data: data) {
            ImageMemoryCache.shared.store(img, for: url)
            self.posterUIImage = img
        }
    }

    @MainActor
    private func renderCard() {
        isRendering = true
        defer { isRendering = false }
        let canvas = VerdictCardCanvasView(
            card: activeCard,
            aspect: aspect,
            poster: posterUIImage,
            hideScore: hideScore
        )
        .environment(\.colorScheme, .dark)
        let renderer = ImageRenderer(content: canvas)
        renderer.scale = 2.0 // 1080x1920 or 1080x1080 crisp retina PNG
        self.renderedUIImage = renderer.uiImage
    }
}

private struct VerdictCardCanvasView: View {
    let card: VerdictCardPayload
    let aspect: VerdictCardAspect
    let poster: UIImage?
    let hideScore: Bool

    var body: some View {
        let size = aspect.renderSize
        let isStory = aspect == .story
        let tier = card.verdict.tier
        let criticPurple = Color(red: 0.753, green: 0.518, blue: 0.988)
        let auraColor: Color = hideScore
            ? (card.isCriticCard ? criticPurple.opacity(0.28) : Color.white.opacity(0.14))
            : tier.scoreBadgeFill.opacity(0.32)

        ZStack {
            // Deep obsidian gradient background
            LinearGradient(
                colors: [
                    Color(red: 0.05, green: 0.06, blue: 0.11),
                    Color(red: 0.03, green: 0.035, blue: 0.055),
                    Color(red: 0.07, green: 0.08, blue: 0.13),
                ],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )

            // Subtle colored ambient aura matching verdict tier (neutral when hidden)
            RadialGradient(
                colors: [auraColor, Color.clear],
                center: .top,
                startRadius: 20,
                endRadius: 360
            )

            VStack(spacing: isStory ? 26 : 16) {
                // Brand Header
                HStack {
                    HStack(spacing: 8) {
                        Image("BrandLogo")
                            .resizable()
                            .scaledToFill()
                            .frame(width: 30, height: 30)
                            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                        HStack(spacing: 0) {
                            Text("the").foregroundStyle(.white)
                            Text("Cine").foregroundStyle(CinemaTheme.gold)
                            Text("Montage").foregroundStyle(.white)
                        }
                        .font(.system(size: 18, weight: .black))
                    }
                    Spacer()
                    Text("100% AD-FREE")
                        .font(.system(size: 10, weight: .black))
                        .foregroundStyle(CinemaTheme.gold)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(CinemaTheme.gold.opacity(0.14), in: Capsule())
                        .overlay(Capsule().strokeBorder(CinemaTheme.gold.opacity(0.4), lineWidth: 1))
                }

                if isStory {
                    // Portrait Story Layout
                    if let poster {
                        Image(uiImage: poster)
                            .resizable()
                            .scaledToFill()
                            .frame(width: 245, height: 366)
                            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 22, style: .continuous)
                                    .strokeBorder(Color.white.opacity(0.22), lineWidth: 1.5)
                            )
                            .shadow(color: .black.opacity(0.65), radius: 22, y: 12)
                    }

                    VStack(spacing: 8) {
                        Text("\(card.mediaType.displayName.uppercased()) • \(String(card.releaseYear)) • \(card.language.uppercased())")
                            .font(.system(size: 11, weight: .heavy))
                            .foregroundStyle(.white.opacity(0.62))

                        Text(card.title)
                            .font(.system(size: 30, weight: .black))
                            .foregroundStyle(.white)
                            .multilineTextAlignment(.center)
                            .lineLimit(2)
                    }

                    scoreBanner(tier: tier, compact: false)

                    if let quote = card.quote?.trimmingCharacters(in: .whitespacesAndNewlines), !quote.isEmpty {
                        Text("“\(quote)”")
                            .font(.system(size: 14, weight: .medium))
                            .foregroundStyle(.white.opacity(0.84))
                            .multilineTextAlignment(.center)
                            .lineLimit(3)
                            .padding(.horizontal, 14)
                    }

                    Spacer(minLength: 0)
                } else {
                    // 1:1 Square Layout
                    HStack(alignment: .center, spacing: 20) {
                        if let poster {
                            Image(uiImage: poster)
                                .resizable()
                                .scaledToFill()
                                .frame(width: 175, height: 262)
                                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                                        .strokeBorder(Color.white.opacity(0.22), lineWidth: 1.5)
                                )
                                .shadow(color: .black.opacity(0.6), radius: 16, y: 8)
                        }

                        VStack(alignment: .leading, spacing: 12) {
                            Text("\(card.mediaType.displayName.uppercased()) • \(String(card.releaseYear))")
                                .font(.system(size: 11, weight: .heavy))
                                .foregroundStyle(.white.opacity(0.62))

                            Text(card.title)
                                .font(.system(size: 24, weight: .black))
                                .foregroundStyle(.white)
                                .lineLimit(3)

                            scoreBanner(tier: tier, compact: true)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }

                    if let quote = card.quote?.trimmingCharacters(in: .whitespacesAndNewlines), !quote.isEmpty {
                        Text("“\(quote)”")
                            .font(.system(size: 13, weight: .medium))
                            .foregroundStyle(.white.opacity(0.82))
                            .lineLimit(2)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }

                    Spacer(minLength: 0)
                }

                // Footer (Co-Branded for Approved Critics!)
                if card.isCriticCard {
                    VStack(spacing: 4) {
                        Text("CHECK OUT THE REVIEW")
                            .font(.system(size: 10, weight: .black))
                            .tracking(1.1)
                            .foregroundStyle(.white.opacity(0.6))
                        if let host = card.externalReviewHost, !host.isEmpty {
                            HStack(spacing: 4) {
                                Text("Full review at")
                                    .foregroundStyle(.white.opacity(0.82))
                                Text(host)
                                    .foregroundStyle(criticPurple)
                                    .fontWeight(.black)
                            }
                            .font(.system(size: 12, weight: .semibold))
                        }
                        HStack(spacing: 4) {
                            Text("Quick scores & 2–3 line verdicts on")
                                .foregroundStyle(.white.opacity(0.68))
                            Text("thecinemontage.com")
                                .foregroundStyle(CinemaTheme.gold)
                                .fontWeight(.black)
                        }
                        .font(.system(size: 11, weight: .semibold))
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.top, 10)
                    .overlay(alignment: .top) {
                        Rectangle().fill(Color.white.opacity(0.12)).frame(height: 1)
                    }
                } else {
                    HStack {
                        Text(card.reviewerName.map { "Rated by \($0)" } ?? card.sourceLabel)
                            .font(.system(size: 12, weight: .bold))
                            .foregroundStyle(.white.opacity(0.7))
                        Spacer()
                        Text("thecinemontage.com")
                            .font(.system(size: 12, weight: .heavy))
                            .foregroundStyle(CinemaTheme.gold)
                    }
                    .padding(.top, 8)
                    .overlay(alignment: .top) {
                        Rectangle().fill(Color.white.opacity(0.12)).frame(height: 1)
                    }
                }
            }
            .padding(isStory ? 34 : 28)
        }
        .frame(width: size.width, height: size.height)
    }

    private func scoreBanner(tier: VerdictTier, compact: Bool) -> some View {
        let criticPurple = Color(red: 0.753, green: 0.518, blue: 0.988)
        let hasExtra = !hideScore && (card.quote?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true) && (card.criticScore != nil || card.roomScore != nil)
        let outletTitle = card.criticPublication?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty == false
            ? card.criticPublication!
            : (card.reviewerName ?? "Approved Critic")

        return VStack(alignment: compact ? .leading : .center, spacing: 10) {
            Text(card.sourceLabel.uppercased())
                .font(.system(size: 11, weight: .black))
                .foregroundStyle(card.isCriticCard ? criticPurple : CinemaTheme.gold)

            HStack(spacing: 12) {
                Text(hideScore ? "?" : "\(CineScoring.format(card.score))")
                    .font(.system(size: compact ? 34 : 44, weight: .black).monospacedDigit())
                    .foregroundStyle(hideScore ? Color.white : tier.scoreBadgeText)
                    .padding(.horizontal, compact ? 16 : 20)
                    .padding(.vertical, compact ? 8 : 10)
                    .background(
                        hideScore ? Color.white.opacity(0.14) : tier.scoreBadgeFill,
                        in: RoundedRectangle(cornerRadius: 14, style: .continuous)
                    )
                    .overlay(
                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                            .strokeBorder(
                                hideScore ? (card.isCriticCard ? criticPurple.opacity(0.6) : CinemaTheme.gold.opacity(0.5)) : Color.clear,
                                lineWidth: 1.2
                            )
                    )

                VStack(alignment: .leading, spacing: 3) {
                    if card.isCriticCard {
                        Text(outletTitle)
                            .font(.system(size: compact ? 14 : 16, weight: .black))
                            .foregroundStyle(.white)
                            .lineLimit(1)
                        Text(hideScore ? "Tap link to see full verdict" : "★ Approved Critic Review")
                            .font(.system(size: compact ? 11 : 12, weight: .bold))
                            .foregroundStyle(criticPurple)
                    } else {
                        Text("OUT OF 5")
                            .font(.system(size: 10, weight: .heavy))
                            .foregroundStyle(.white.opacity(0.55))
                        Text(hideScore ? "See full verdict on theCineMontage" : card.verdict.message)
                            .font(.system(size: compact ? 13 : 15, weight: .bold))
                            .foregroundStyle(hideScore ? .white.opacity(0.85) : tier.badgeForeground)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }

            if hasExtra {
                HStack(spacing: 8) {
                    if let cs = card.criticScore {
                        Text("★ CRITICS \(CineScoring.format(cs))/5\(card.criticCount > 0 ? " (\(card.criticCount))" : "")")
                            .font(.system(size: 10, weight: .heavy).monospacedDigit())
                            .foregroundStyle(Color(red: 0.91, green: 0.84, blue: 1.0))
                            .padding(.horizontal, 9)
                            .padding(.vertical, 5)
                            .background(criticPurple.opacity(0.22), in: Capsule())
                            .overlay(Capsule().strokeBorder(criticPurple.opacity(0.45), lineWidth: 0.8))
                    }
                    if let rs = card.roomScore {
                        Text("THE ROOM \(CineScoring.format(rs))/5\(card.roomCount > 0 ? " (\(card.roomCount))" : "")")
                            .font(.system(size: 10, weight: .heavy).monospacedDigit())
                            .foregroundStyle(Color(red: 0.78, green: 0.82, blue: 1.0))
                            .padding(.horizontal, 9)
                            .padding(.vertical, 5)
                            .background(CinemaTheme.indigo.opacity(0.22), in: Capsule())
                            .overlay(Capsule().strokeBorder(CinemaTheme.indigo.opacity(0.45), lineWidth: 0.8))
                    }
                }
            }
        }
        .padding(compact ? 14 : 18)
        .frame(maxWidth: .infinity, alignment: compact ? .leading : .center)
        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(card.isCriticCard ? criticPurple.opacity(0.6) : tier.badgeBorder, lineWidth: 1.2)
        )
    }
}
