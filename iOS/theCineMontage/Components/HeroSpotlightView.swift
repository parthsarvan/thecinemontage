import SwiftUI

struct HeroSpotlightView: View {
    let titles: [PublicTitleDTO]
    let onSelect: (PublicTitleDTO) -> Void

    @Environment(AppState.self) private var appState
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var activeID: String?

    private var heroHeight: CGFloat {
        sizeClass == .regular ? 460 : 440
    }

    private var activeIndex: Int {
        guard let activeID else { return 0 }
        return titles.firstIndex(where: { $0.id == activeID }) ?? 0
    }

    var body: some View {
        if titles.isEmpty {
            EmptyView()
        } else {
            ZStack(alignment: .bottom) {
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 0) {
                        ForEach(titles) { title in
                            heroSlide(title)
                                .containerRelativeFrame(.horizontal)
                                .frame(height: heroHeight)
                                .id(title.id)
                        }
                    }
                    .scrollTargetLayout()
                }
                .scrollTargetBehavior(.paging)
                .scrollPosition(id: $activeID)
                .frame(height: heroHeight)

                if titles.count > 1 {
                    HStack(spacing: 7) {
                        ForEach(Array(titles.enumerated()), id: \.element.id) { idx, item in
                            Capsule()
                                .fill(idx == activeIndex ? CinemaTheme.gold : Color.white.opacity(0.32))
                                .frame(width: idx == activeIndex ? 22 : 7, height: 6)
                                .animation(.spring(response: 0.3, dampingFraction: 0.75), value: activeIndex)
                                .onTapGesture {
                                    Haptics.selection()
                                    withAnimation(.easeInOut(duration: 0.3)) {
                                        activeID = item.id
                                    }
                                }
                        }
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .liquidGlassPill(interactive: false)
                    .padding(.bottom, 12)
                }
            }
            .frame(height: heroHeight)
            .frame(maxWidth: .infinity)
            .clipped()
            .onAppear {
                if activeID == nil {
                    activeID = titles.first?.id
                }
            }
        }
    }

    @ViewBuilder
    private func heroSlide(_ item: PublicTitleDTO) -> some View {
        let isWide = sizeClass == .regular
        let inWatchlist = appState.watchlistIDs.contains(item.id)

        VStack(alignment: .leading, spacing: 11) {
            Spacer(minLength: 0)

            HStack(spacing: 8) {
                Label("Featured \(item.type.displayName)", systemImage: "sparkles")
                    .font(.caption2.weight(.heavy))
                    .textCase(.uppercase)
                    .foregroundStyle(CinemaTheme.gold)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(CinemaTheme.heroSurface.opacity(0.88), in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.gold.opacity(0.45), lineWidth: 1))

                Text("\(item.formattedReleaseBadge) • \(item.language)")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.85))
                    .lineLimit(1)
            }

            Text(item.title)
                .font(isWide ? .system(size: 38, weight: .black) : .system(size: 28, weight: .black))
                .foregroundStyle(.white)
                .lineLimit(2)
                .shadow(color: .black.opacity(0.7), radius: 8, y: 2)

            Text(item.intro)
                .font(.subheadline)
                .foregroundStyle(.white.opacity(0.82))
                .lineLimit(isWide ? 3 : 2)
                .frame(maxWidth: isWide ? 560 : .infinity, alignment: .leading)

            if isWide {
                HStack(spacing: 10) {
                    foundersScoreCard(item)
                    criticsScoreCard(item)
                    roomScoreCard(item)
                }
            } else {
                foundersScoreCard(item)
            }

            ScrollView(.horizontal, showsIndicators: false) {
                LiquidGlassGroup(spacing: 8) {
                    HStack(spacing: 8) {
                        Button {
                            Haptics.light()
                            onSelect(item)
                        } label: {
                            HStack(spacing: 5) {
                                Text("Open Review")
                                    .font(.subheadline.weight(.bold))
                                    .lineLimit(1)
                                Image(systemName: "arrow.right")
                                    .font(.caption.weight(.bold))
                            }
                            .fixedSize(horizontal: true, vertical: false)
                            .foregroundStyle(.black)
                            .padding(.horizontal, 16)
                            .padding(.vertical, 10)
                            .background(Color.white, in: Capsule())
                        }
                        .buttonStyle(.plain)

                        Button {
                            Haptics.light()
                            Task { _ = await appState.toggleWatchlist(for: item) }
                        } label: {
                            HStack(spacing: 5) {
                                Image(systemName: inWatchlist ? "bookmark.fill" : "bookmark")
                                    .foregroundStyle(inWatchlist ? CinemaTheme.gold : .white)
                                Text(inWatchlist ? "Saved" : "Watchlist")
                                    .font(.subheadline.weight(.semibold))
                                    .lineLimit(1)
                                    .foregroundStyle(.white)
                            }
                            .fixedSize(horizontal: true, vertical: false)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                            .liquidGlassPill(
                                borderTint: inWatchlist ? CinemaTheme.gold : nil,
                                interactive: true
                            )
                        }
                        .buttonStyle(.plain)

                        if !isWide, let critic = item.criticScore {
                            HStack(spacing: 4) {
                                Image(systemName: "star.fill")
                                    .font(.caption2)
                                    .foregroundStyle(Color(red: 0.753, green: 0.518, blue: 0.988))
                                Text(CineScoring.format(critic))
                                    .font(.caption.weight(.black).monospacedDigit())
                                    .lineLimit(1)
                                    .foregroundStyle(.white)
                            }
                            .fixedSize(horizontal: true, vertical: false)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 10)
                            .liquidGlassPill(borderTint: Color(red: 0.753, green: 0.518, blue: 0.988), interactive: false)
                        }

                        if !isWide, let room = item.roomScore {
                            HStack(spacing: 4) {
                                Image(systemName: "person.2.fill")
                                    .font(.caption2)
                                    .foregroundStyle(CinemaTheme.indigo)
                                Text(CineScoring.format(room))
                                    .font(.caption.weight(.black).monospacedDigit())
                                    .lineLimit(1)
                                    .foregroundStyle(.white)
                            }
                            .fixedSize(horizontal: true, vertical: false)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 10)
                            .liquidGlassPill(borderTint: CinemaTheme.indigo, interactive: false)
                        }
                    }
                    .padding(.vertical, 2)
                }
            }
        }
        .padding(.horizontal, isWide ? 28 : 18)
        .padding(.bottom, 48)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
        .background {
            Color.clear
                .overlay {
                    CachedAsyncImage(
                        urlString: item.backdropUrl ?? item.posterUrl,
                        maxPixelSize: 1280
                    ) {
                        Rectangle().fill(CinemaTheme.heroSurface)
                    }
                    .scaledToFill()
                }
                .clipped()
                .overlay {
                    LinearGradient(
                        colors: [
                            CinemaTheme.heroBackground.opacity(0.28),
                            CinemaTheme.heroBackground.opacity(0.56),
                            CinemaTheme.heroBackground.opacity(0.92),
                            CinemaTheme.heroBackground
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                }
                .overlay {
                    LinearGradient(
                        colors: [
                            CinemaTheme.heroBackground.opacity(0.72),
                            CinemaTheme.heroBackground.opacity(0.22),
                            Color.clear
                        ],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                }
        }
        .clipped()
        .environment(\.colorScheme, .dark)
    }

    private func foundersScoreCard(_ item: PublicTitleDTO) -> some View {
        let tier = item.foundersCutVerdict.tier
        return HStack(spacing: 10) {
            Text(CineScoring.format(item.foundersCutScore))
                .font(.title3.weight(.black).monospacedDigit())
                .foregroundStyle(tier.scoreBadgeText)
                .frame(width: 40, height: 40)
                .background(tier.scoreBadgeFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(tier.badgeBorder.opacity(tier == .premium ? 0.9 : 0), lineWidth: 1)
                )

            VStack(alignment: .leading, spacing: 2) {
                Label("The Founder's Cut", systemImage: "rosette")
                    .font(.caption2.weight(.heavy))
                    .textCase(.uppercase)
                    .foregroundStyle(CinemaTheme.gold)
                Text(item.foundersCutVerdict.message)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(tier.accentColor)
                    .lineLimit(2)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .cinemaCard(cornerRadius: 15, accentBorder: CinemaTheme.gold)
    }

    private func criticsScoreCard(_ item: PublicTitleDTO) -> some View {
        let criticTier = item.criticVerdict?.tier
        let purple = Color(red: 0.753, green: 0.518, blue: 0.988)
        return HStack(spacing: 10) {
            Text(item.criticScore.map(CineScoring.format) ?? "—")
                .font(.title3.weight(.black).monospacedDigit())
                .foregroundStyle(criticTier?.scoreBadgeText ?? .white)
                .frame(width: 40, height: 40)
                .background(
                    criticTier?.scoreBadgeFill ?? purple.opacity(0.22),
                    in: RoundedRectangle(cornerRadius: 10, style: .continuous)
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(criticTier?.badgeBorder ?? purple.opacity(0.45), lineWidth: 1)
                )

            VStack(alignment: .leading, spacing: 2) {
                Label("Critics", systemImage: "star.fill")
                    .font(.caption2.weight(.heavy))
                    .textCase(.uppercase)
                    .foregroundStyle(purple)
                Text(
                    item.criticCount > 0
                        ? "\(item.criticCount) \(item.criticCount == 1 ? "critic" : "critics")"
                        : "No critic reviews"
                )
                .font(.caption.weight(.medium))
                .foregroundStyle(.white.opacity(0.85))
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .cinemaCard(cornerRadius: 15, accentBorder: purple)
    }

    private func roomScoreCard(_ item: PublicTitleDTO) -> some View {
        let roomTier = item.roomVerdict?.tier
        return HStack(spacing: 10) {
            Text(item.roomScore.map(CineScoring.format) ?? "—")
                .font(.title3.weight(.black).monospacedDigit())
                .foregroundStyle(roomTier?.scoreBadgeText ?? .white)
                .frame(width: 40, height: 40)
                .background(
                    roomTier?.scoreBadgeFill ?? CinemaTheme.indigo.opacity(0.25),
                    in: RoundedRectangle(cornerRadius: 10, style: .continuous)
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(roomTier?.badgeBorder ?? CinemaTheme.indigo.opacity(0.45), lineWidth: 1)
                )

            VStack(alignment: .leading, spacing: 2) {
                Label("The Room", systemImage: "person.2.fill")
                    .font(.caption2.weight(.heavy))
                    .textCase(.uppercase)
                    .foregroundStyle(CinemaTheme.indigo)
                Text(
                    item.roomReviewCount > 0
                        ? "\(item.roomReviewCount) audience \(item.roomReviewCount == 1 ? "review" : "reviews")"
                        : "Be first to rate"
                )
                .font(.caption.weight(.medium))
                .foregroundStyle(.white.opacity(0.85))
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .cinemaCard(cornerRadius: 15, accentBorder: CinemaTheme.indigo)
    }
}
