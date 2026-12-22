import SwiftUI

struct HeroSpotlightView: View {
    let titles: [PublicTitleDTO]
    let onSelect: (PublicTitleDTO) -> Void

    @Environment(AppState.self) private var appState
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var activeIndex = 0

    private var heroHeight: CGFloat {
        sizeClass == .regular ? 520 : 480
    }

    var body: some View {
        if titles.isEmpty {
            EmptyView()
        } else {
            ZStack(alignment: .bottom) {
                TabView(selection: $activeIndex) {
                    ForEach(Array(titles.enumerated()), id: \.element.id) { index, title in
                        heroSlide(title)
                            .tag(index)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                .frame(height: heroHeight)

                if titles.count > 1 {
                    HStack(spacing: 7) {
                        ForEach(0..<titles.count, id: \.self) { idx in
                            Capsule()
                                .fill(idx == activeIndex ? CinemaTheme.gold : Color.white.opacity(0.32))
                                .frame(width: idx == activeIndex ? 22 : 7, height: 6)
                                .animation(.spring(response: 0.3, dampingFraction: 0.75), value: activeIndex)
                                .onTapGesture {
                                    Haptics.selection()
                                    activeIndex = idx
                                }
                        }
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .liquidGlassPill(interactive: false)
                    .padding(.bottom, 12)
                }
            }
            .frame(maxWidth: .infinity)
            .clipped()
        }
    }

    @ViewBuilder
    private func heroSlide(_ item: PublicTitleDTO) -> some View {
        let isWide = sizeClass == .regular
        let inWatchlist = appState.watchlistIDs.contains(item.id)

        // Content lays out strictly within screen bounds; backdrop sits in .background so it NEVER pushes width!
        VStack(alignment: .leading, spacing: 11) {
            Spacer(minLength: 0)

            // Metadata row
            HStack(spacing: 8) {
                Label("Featured \(item.type.displayName)", systemImage: "sparkles")
                    .font(.caption2.weight(.heavy))
                    .textCase(.uppercase)
                    .foregroundStyle(CinemaTheme.gold)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(CinemaTheme.surface.opacity(0.85), in: Capsule())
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

            // Refined Dark Obsidian Score Badges (high contrast, zero glare)
            if isWide {
                HStack(spacing: 12) {
                    foundersScoreCard(item)
                    roomScoreCard(item)
                }
            } else {
                foundersScoreCard(item)
            }

            // Action Buttons (Clean Liquid Glass + crisp white CTA)
            LiquidGlassGroup(spacing: 10) {
                HStack(spacing: 10) {
                    Button {
                        Haptics.light()
                        onSelect(item)
                    } label: {
                        HStack(spacing: 6) {
                            Text("Open Review")
                                .font(.subheadline.weight(.bold))
                            Image(systemName: "arrow.right")
                                .font(.caption.weight(.bold))
                        }
                        .foregroundStyle(.black)
                        .padding(.horizontal, 18)
                        .padding(.vertical, 11)
                        .background(Color.white, in: Capsule())
                    }
                    .buttonStyle(.plain)

                    Button {
                        Haptics.light()
                        Task { _ = await appState.toggleWatchlist(for: item) }
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: inWatchlist ? "bookmark.fill" : "bookmark")
                                .foregroundStyle(inWatchlist ? CinemaTheme.gold : .white)
                            Text(inWatchlist ? "Saved" : "Watchlist")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(.white)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 11)
                        .liquidGlassPill(
                            borderTint: inWatchlist ? CinemaTheme.gold : nil,
                            interactive: true
                        )
                    }
                    .buttonStyle(.plain)

                    if !isWide, let room = item.roomScore {
                        HStack(spacing: 4) {
                            Image(systemName: "person.2.fill")
                                .font(.caption2)
                                .foregroundStyle(CinemaTheme.indigo)
                            Text(CineScoring.format(room))
                                .font(.caption.weight(.black).monospacedDigit())
                                .foregroundStyle(.white)
                        }
                        .padding(.horizontal, 11)
                        .padding(.vertical, 11)
                        .liquidGlassPill(borderTint: CinemaTheme.indigo, interactive: false)
                    }
                }
            }
        }
        .padding(.horizontal, isWide ? 28 : 18)
        .padding(.bottom, 48)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
        .background {
            // Color.clear constrains backdrop strictly to the container width/height
            Color.clear
                .overlay {
                    CachedAsyncImage(urlString: item.backdropUrl ?? item.posterUrl) {
                        Rectangle().fill(CinemaTheme.elevated)
                    }
                    .scaledToFill()
                }
                .clipped()
                .overlay {
                    LinearGradient(
                        colors: [
                            CinemaTheme.background.opacity(0.22),
                            CinemaTheme.background.opacity(0.5),
                            CinemaTheme.background.opacity(0.92),
                            CinemaTheme.background
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                }
                .overlay {
                    LinearGradient(
                        colors: [
                            CinemaTheme.background.opacity(0.72),
                            CinemaTheme.background.opacity(0.2),
                            Color.clear
                        ],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                }
        }
        .clipped()
        .contentShape(Rectangle())
        .onTapGesture {
            onSelect(item)
        }
    }

    private func foundersScoreCard(_ item: PublicTitleDTO) -> some View {
        HStack(spacing: 10) {
            Text(CineScoring.format(item.foundersCutScore))
                .font(.title3.weight(.black).monospacedDigit())
                .foregroundStyle(.black)
                .frame(width: 40, height: 40)
                .background(CinemaTheme.gold, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

            VStack(alignment: .leading, spacing: 2) {
                Label("The Founder's Cut", systemImage: "rosette")
                    .font(.caption2.weight(.heavy))
                    .textCase(.uppercase)
                    .foregroundStyle(CinemaTheme.gold)
                Text(item.foundersCutVerdict.message)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.95))
                    .lineLimit(2)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .cinemaCard(cornerRadius: 15, accentBorder: CinemaTheme.gold)
    }

    private func roomScoreCard(_ item: PublicTitleDTO) -> some View {
        HStack(spacing: 10) {
            Text(item.roomScore.map(CineScoring.format) ?? "—")
                .font(.title3.weight(.black).monospacedDigit())
                .foregroundStyle(.white)
                .frame(width: 40, height: 40)
                .background(CinemaTheme.indigo.opacity(0.25), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(CinemaTheme.indigo.opacity(0.45), lineWidth: 1)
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
