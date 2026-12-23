import SwiftUI

struct PosterCardView: View {
    let title: PublicTitleDTO
    var fixedWidth: CGFloat? = nil

    @Environment(AppState.self) private var appState

    private var inWatchlist: Bool {
        appState.watchlistIDs.contains(title.id)
    }

    private var isNotifying: Bool {
        appState.notifyingIDs.contains(title.id)
    }

    private var primaryProvider: WatchProviderDTO? {
        title.watchProvidersList.first
    }

    private var extraProviderCount: Int {
        max(0, title.watchProvidersList.count - 1)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Unobstructed 2:3 HD Poster Artwork
            CachedAsyncImage(urlString: title.posterUrl) {
                ZStack {
                    CinemaTheme.elevated
                    Image(systemName: title.type == .tvSeries ? "tv" : "film")
                        .font(.title2)
                        .foregroundStyle(.white.opacity(0.2))
                }
            }
            .aspectRatio(2.0 / 3.0, contentMode: .fill)
            .frame(maxWidth: .infinity)
            .clipped()

            // Structured Metadata Footer — Zero overlap with artwork
            VStack(alignment: .leading, spacing: 7) {
                HStack(spacing: 4) {
                    Text("\(title.type == .tvSeries ? "TV" : "MOVIE") • \(title.formattedReleaseBadge.uppercased())")
                        .font(.system(size: 9.5, weight: .bold))
                        .foregroundStyle(.white.opacity(0.55))
                        .lineLimit(1)
                    Spacer(minLength: 2)
                    Text(title.language)
                        .font(.system(size: 9.5, weight: .medium))
                        .foregroundStyle(.white.opacity(0.4))
                        .lineLimit(1)
                }

                // Title + Direct Red Heart Watchlist Button
                HStack(spacing: 6) {
                    Text(title.title)
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)

                    Button {
                        Haptics.light()
                        Task { _ = await appState.toggleWatchlist(for: title) }
                    } label: {
                        Image(systemName: inWatchlist ? "heart.fill" : "heart")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(inWatchlist ? Color.red : Color.white.opacity(0.45))
                            .frame(width: 24, height: 24)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(inWatchlist ? "Remove from Watchlist" : "Add to Watchlist")
                }

                // Compact Where to Watch Micro-Strip (Platform-Only)
                if let provider = primaryProvider {
                    HStack(spacing: 4) {
                        HStack(spacing: 4) {
                            if provider.isTheater {
                                Image(systemName: "ticket.fill")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundStyle(CinemaTheme.gold)
                            } else if let logo = provider.logoUrl {
                                CachedAsyncImage(urlString: logo) {
                                    RoundedRectangle(cornerRadius: 3).fill(CinemaTheme.elevated)
                                }
                                .frame(width: 13, height: 13)
                                .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
                            } else {
                                Image(systemName: "tv")
                                    .font(.system(size: 9, weight: .semibold))
                                    .foregroundStyle(.white.opacity(0.65))
                            }
                            Text(provider.name)
                                .font(.system(size: 9.5, weight: .semibold))
                                .foregroundStyle(provider.isTheater ? Color(red: 0.99, green: 0.88, blue: 0.45) : .white.opacity(0.82))
                                .lineLimit(1)
                        }
                        .padding(.horizontal, 6)
                        .padding(.vertical, 3)
                        .background(
                            provider.isTheater ? CinemaTheme.gold.opacity(0.12) : Color.white.opacity(0.05),
                            in: RoundedRectangle(cornerRadius: 6, style: .continuous)
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 6, style: .continuous)
                                .strokeBorder(
                                    provider.isTheater ? CinemaTheme.gold.opacity(0.35) : Color.white.opacity(0.12),
                                    lineWidth: 0.7
                                )
                        )

                        if extraProviderCount > 0 {
                            Text("+\(extraProviderCount)")
                                .font(.system(size: 9, weight: .bold).monospacedDigit())
                                .foregroundStyle(.white.opacity(0.58))
                                .padding(.horizontal, 5)
                                .padding(.vertical, 3)
                                .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 6, style: .continuous)
                                        .strokeBorder(Color.white.opacity(0.1), lineWidth: 0.7)
                                )
                        }
                        Spacer(minLength: 0)
                    }
                }

                if title.isUpcomingRelease {
                    // Coming Soon Countdown + Direct Notify Me Button
                    HStack(spacing: 4) {
                        Image(systemName: "calendar.badge.clock")
                            .font(.system(size: 9.5, weight: .bold))
                        Text(title.countdownBadge)
                            .font(.system(size: 10, weight: .bold))
                            .lineLimit(1)
                    }
                    .foregroundStyle(Color(red: 0.99, green: 0.85, blue: 0.48))
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3.5)
                    .background(CinemaTheme.gold.opacity(0.14), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 6, style: .continuous)
                            .strokeBorder(CinemaTheme.gold.opacity(0.32), lineWidth: 0.8)
                    )

                    Button {
                        Haptics.light()
                        Task { _ = await appState.toggleNotify(for: title) }
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: isNotifying ? "bell.badge.fill" : "bell")
                                .font(.system(size: 10, weight: .bold))
                            Text(isNotifying ? "Notification Set ✓" : "Notify Me")
                                .font(.system(size: 10.5, weight: .heavy))
                                .lineLimit(1)
                        }
                        .foregroundStyle(isNotifying ? .black : CinemaTheme.gold)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 5.5)
                        .padding(.horizontal, 6)
                        .background(
                            isNotifying ? CinemaTheme.gold : CinemaTheme.gold.opacity(0.12),
                            in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .strokeBorder(CinemaTheme.gold.opacity(isNotifying ? 1.0 : 0.38), lineWidth: 0.8)
                        )
                    }
                    .buttonStyle(.plain)
                } else {
                    // Scores Row: Founder's Cut + The Room (5-Tier Color Scale)
                    let fcTier = title.foundersCutVerdict.tier
                    HStack {
                        HStack(spacing: 3) {
                            Image(systemName: "rosette")
                                .font(.system(size: 10, weight: .bold))
                            Text(CineScoring.format(title.foundersCutScore))
                                .font(.caption.weight(.black).monospacedDigit())
                        }
                        .foregroundStyle(fcTier.scoreBadgeText)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 3)
                        .background(fcTier.scoreBadgeFill, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 6, style: .continuous)
                                .strokeBorder(fcTier.badgeBorder.opacity(fcTier == .premium ? 0.9 : 0), lineWidth: 0.8)
                        )

                        Spacer()

                        if let room = title.roomScore, let rv = title.roomVerdict {
                            HStack(spacing: 3) {
                                Image(systemName: "person.2.fill")
                                    .font(.system(size: 9))
                                Text(CineScoring.format(room))
                                    .font(.caption.weight(.bold).monospacedDigit())
                            }
                            .foregroundStyle(rv.tier.badgeForeground)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3)
                            .background(rv.tier.badgeBackground, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 6, style: .continuous)
                                    .strokeBorder(rv.tier.badgeBorder, lineWidth: 0.8)
                            )
                        } else {
                            Text("No Room score")
                                .font(.system(size: 9.5, weight: .medium))
                                .foregroundStyle(.white.opacity(0.38))
                        }
                    }

                    // Centered Verdict Tag
                    Text(title.foundersCutVerdict.shortTag)
                        .font(.system(size: 10.5, weight: .bold))
                        .foregroundStyle(fcTier.badgeForeground)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 4.5)
                        .padding(.horizontal, 6)
                        .background(
                            fcTier.badgeBackground,
                            in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .strokeBorder(fcTier.badgeBorder, lineWidth: 0.9)
                        )
                }
            }
            .padding(10)
        }
        .frame(width: fixedWidth)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(
                    title.isUpcomingRelease ? CinemaTheme.gold.opacity(0.28) : CinemaTheme.subtleBorder,
                    lineWidth: 0.8
                )
        )
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .shadow(color: .black.opacity(0.38), radius: 10, y: 5)
    }
}
