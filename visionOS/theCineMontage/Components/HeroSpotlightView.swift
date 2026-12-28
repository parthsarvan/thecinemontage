import SwiftUI

/// visionOS Apple TV–Style Spatial Hero Spotlight:
/// Full-bleed widescreen cinema canvas with layered 3D Z-depth verdict plaques and a floating
/// vertical glass thumbnail picker on the right edge (instead of mobile dots!).
struct HeroSpotlightView: View {
    let titles: [PublicTitleDTO]
    let onSelect: (PublicTitleDTO) -> Void

    @Environment(AppState.self) private var appState
    @Environment(\.openWindow) private var openWindow
    @State private var activeIndex: Int = 0

    private var activeTitle: PublicTitleDTO? {
        guard !titles.isEmpty else { return nil }
        let safeIdx = min(max(0, activeIndex), titles.count - 1)
        return titles[safeIdx]
    }

    var body: some View {
        if let item = activeTitle {
            let inWatchlist = appState.watchlistIDs.contains(item.id)

            ZStack {
                // Full-bleed widescreen backdrop strictly constrained via Color.clear.overlay
                // so scaledToFill() never inflates the ZStack height/width beyond the hero card!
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
                                Color.black.opacity(0.14),
                                Color.black.opacity(0.38),
                                Color.black.opacity(0.84)
                            ],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    }
                    .overlay {
                        LinearGradient(
                            colors: [
                                Color.black.opacity(0.74),
                                Color.black.opacity(0.24),
                                Color.black.opacity(0.42)
                            ],
                            startPoint: .leading,
                            endPoint: .trailing
                        )
                    }
                    .id(item.id)
                    .transition(.opacity)

                // Foreground Spatial Stage: Left Cinema Info + Right Vertical Slide Picker
                HStack(alignment: .bottom, spacing: 28) {
                    VStack(alignment: .leading, spacing: 12) {
                        Spacer(minLength: 0)

                        HStack(spacing: 10) {
                            Label("Featured \(item.type.displayName)", systemImage: "sparkles")
                                .font(.caption2.weight(.heavy))
                                .textCase(.uppercase)
                                .foregroundStyle(CinemaTheme.gold)
                                .padding(.horizontal, 11)
                                .padding(.vertical, 5)
                                .background(.ultraThinMaterial, in: Capsule())
                                .overlay(Capsule().strokeBorder(CinemaTheme.gold.opacity(0.45), lineWidth: 1))

                            Text("\(item.formattedReleaseBadge) • \(item.language)")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.white.opacity(0.88))
                                .lineLimit(1)
                        }

                        Text(item.title)
                            .font(.system(size: 40, weight: .black))
                            .foregroundStyle(.white)
                            .lineLimit(2)
                            .shadow(color: .black.opacity(0.65), radius: 10, y: 3)

                        Text(item.intro)
                            .font(.subheadline)
                            .foregroundStyle(.white.opacity(0.86))
                            .lineLimit(2)
                            .frame(maxWidth: 620, alignment: .leading)

                        // Layered 3D Z-Depth 3-Pillar Verdict Plaques
                        HStack(spacing: 12) {
                            foundersScoreCard(item)
                            criticsScoreCard(item)
                            roomScoreCard(item)
                        }
                        .offset(z: 22)

                        // Crisp Native Spatial Action Bar
                        HStack(spacing: 10) {
                            Button {
                                onSelect(item)
                            } label: {
                                Label("Open Review", systemImage: "arrow.right")
                                    .font(.subheadline.weight(.bold))
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(.white)
                            .foregroundStyle(.black)

                            if let trailerKey = item.cleanTrailerKey {
                                Button {
                                    openWindow(
                                        id: "cinema-trailer",
                                        value: SpatialTrailerPayload(
                                            trailerKey: trailerKey,
                                            title: item.title,
                                            slug: item.slug,
                                            foundersCutScore: item.foundersCutScore,
                                            foundersCutTag: item.foundersCutVerdict.shortTag,
                                            criticScore: item.criticScore,
                                            roomScore: item.roomScore,
                                            isUpcoming: item.isUpcomingRelease
                                        )
                                    )
                                } label: {
                                    Label("Cinema Screen", systemImage: "play.rectangle.fill")
                                        .font(.subheadline.weight(.bold))
                                }
                                .buttonStyle(.borderedProminent)
                                .tint(CinemaTheme.gold)
                                .foregroundStyle(.black)
                            }

                            Button {
                                openWindow(
                                    id: "wall-poster",
                                    value: SpatialPosterPayload(
                                        slug: item.slug,
                                        title: item.title,
                                        posterUrl: item.posterUrl,
                                        releaseYear: item.releaseYear,
                                        foundersCutScore: item.foundersCutScore,
                                        foundersCutTag: item.foundersCutVerdict.shortTag,
                                        criticScore: item.criticScore,
                                        roomScore: item.roomScore,
                                        isUpcoming: item.isUpcomingRelease
                                    )
                                )
                            } label: {
                                Label("Hang Poster", systemImage: "photo.artframe")
                                    .font(.subheadline.weight(.semibold))
                            }
                            .buttonStyle(.bordered)

                            Button {
                                Task { _ = await appState.toggleWatchlist(for: item) }
                            } label: {
                                Label(
                                    inWatchlist ? "Saved" : "Watchlist",
                                    systemImage: inWatchlist ? "bookmark.fill" : "bookmark"
                                )
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(inWatchlist ? CinemaTheme.gold : .white)
                            }
                            .buttonStyle(.bordered)
                        }
                        .offset(z: 28)
                    }
                    .frame(maxWidth: .infinity, alignment: .bottomLeading)

                    // Apple TV–Style Vertical Glass Featured Slide Switcher
                    if titles.count > 1 {
                        slidePicker
                    }
                }
                .padding(.horizontal, 32)
                .padding(.vertical, 26)
            }
            .frame(maxWidth: .infinity)
            .frame(height: 510)
            .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 28, style: .continuous)
                    .strokeBorder(Color.white.opacity(0.18), lineWidth: 1)
            )
            .environment(\.colorScheme, .dark)
            .padding(.horizontal, 28)
            .padding(.top, 10)
        }
    }

    private var slidePicker: some View {
        VStack(spacing: 8) {
            ForEach(Array(titles.prefix(4).enumerated()), id: \.element.id) { idx, slide in
                slidePickerRow(idx: idx, slide: slide)
            }
        }
        .padding(10)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .strokeBorder(Color.white.opacity(0.18), lineWidth: 1)
        )
        .offset(z: 24)
    }

    private func slidePickerRow(idx: Int, slide: PublicTitleDTO) -> some View {
        let isSelected = idx == activeIndex
        let fillStyle: Color = isSelected ? Color.white.opacity(0.22) : Color.black.opacity(0.32)
        let borderColor: Color = isSelected ? CinemaTheme.gold.opacity(0.85) : Color.white.opacity(0.14)
        let borderWidth: CGFloat = isSelected ? 1.4 : 0.8

        return Button {
            withAnimation(.easeInOut(duration: 0.35)) {
                activeIndex = idx
            }
        } label: {
            HStack(spacing: 10) {
                CachedAsyncImage(urlString: slide.posterUrl, maxPixelSize: 160) {
                    RoundedRectangle(cornerRadius: 7).fill(CinemaTheme.heroSurface)
                }
                .frame(width: 34, height: 50)
                .clipShape(RoundedRectangle(cornerRadius: 7, style: .continuous))

                VStack(alignment: .leading, spacing: 2) {
                    Text(slide.title)
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    HStack(spacing: 5) {
                        Text(CineScoring.format(slide.foundersCutScore))
                            .font(.caption2.weight(.black).monospacedDigit())
                            .foregroundStyle(CinemaTheme.gold)
                        Text("• \(slide.type.displayName)")
                            .font(.caption2.weight(.medium))
                            .foregroundStyle(.white.opacity(0.68))
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(7)
            .frame(width: 224)
            .background(fillStyle, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(borderColor, lineWidth: borderWidth)
            )
        }
        .buttonStyle(.plain)
        .hoverEffect(.lift)
    }

    private func foundersScoreCard(_ item: PublicTitleDTO) -> some View {
        let tier = item.foundersCutVerdict.tier
        return HStack(spacing: 10) {
            Text(CineScoring.format(item.foundersCutScore))
                .font(.title3.weight(.black).monospacedDigit())
                .foregroundStyle(tier.scoreBadgeText)
                .frame(width: 42, height: 42)
                .background(tier.scoreBadgeFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

            VStack(alignment: .leading, spacing: 2) {
                Label("The Founder's Cut", systemImage: "rosette")
                    .font(.caption2.weight(.heavy))
                    .textCase(.uppercase)
                    .foregroundStyle(CinemaTheme.gold)
                Text(item.foundersCutVerdict.shortTag)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(tier.accentColor)
                    .lineLimit(1)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .background(Color.black.opacity(0.62), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 15, style: .continuous)
                .strokeBorder(CinemaTheme.gold.opacity(0.55), lineWidth: 1)
        )
    }

    private func criticsScoreCard(_ item: PublicTitleDTO) -> some View {
        let criticTier = item.criticVerdict?.tier
        let purple = Color(red: 0.753, green: 0.518, blue: 0.988)
        return HStack(spacing: 10) {
            Text(item.criticScore.map(CineScoring.format) ?? "—")
                .font(.title3.weight(.black).monospacedDigit())
                .foregroundStyle(criticTier?.scoreBadgeText ?? .white)
                .frame(width: 42, height: 42)
                .background(
                    criticTier?.scoreBadgeFill ?? purple.opacity(0.28),
                    in: RoundedRectangle(cornerRadius: 10, style: .continuous)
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
                .foregroundStyle(.white.opacity(0.88))
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .background(Color.black.opacity(0.62), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 15, style: .continuous)
                .strokeBorder(purple.opacity(0.55), lineWidth: 1)
        )
    }

    private func roomScoreCard(_ item: PublicTitleDTO) -> some View {
        let roomTier = item.roomVerdict?.tier
        let indigo = Color(red: 0.506, green: 0.549, blue: 0.973)
        return HStack(spacing: 10) {
            Text(item.roomScore.map(CineScoring.format) ?? "—")
                .font(.title3.weight(.black).monospacedDigit())
                .foregroundStyle(roomTier?.scoreBadgeText ?? .white)
                .frame(width: 42, height: 42)
                .background(
                    roomTier?.scoreBadgeFill ?? indigo.opacity(0.28),
                    in: RoundedRectangle(cornerRadius: 10, style: .continuous)
                )

            VStack(alignment: .leading, spacing: 2) {
                Label("The Room", systemImage: "person.2.fill")
                    .font(.caption2.weight(.heavy))
                    .textCase(.uppercase)
                    .foregroundStyle(indigo)
                Text(
                    item.roomReviewCount > 0
                        ? "\(item.roomReviewCount) audience \(item.roomReviewCount == 1 ? "review" : "reviews")"
                        : "Be first to rate"
                )
                .font(.caption.weight(.medium))
                .foregroundStyle(.white.opacity(0.88))
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .background(Color.black.opacity(0.62), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 15, style: .continuous)
                .strokeBorder(indigo.opacity(0.55), lineWidth: 1)
        )
    }
}
