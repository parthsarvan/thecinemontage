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
                    // Scores Row: Founder's Cut + The Room
                    HStack {
                        HStack(spacing: 3) {
                            Image(systemName: "rosette")
                                .font(.system(size: 10, weight: .bold))
                            Text(CineScoring.format(title.foundersCutScore))
                                .font(.caption.weight(.black).monospacedDigit())
                        }
                        .foregroundStyle(.black)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 3)
                        .background(CinemaTheme.gold, in: RoundedRectangle(cornerRadius: 6, style: .continuous))

                        Spacer()

                        if let room = title.roomScore {
                            HStack(spacing: 3) {
                                Image(systemName: "person.2.fill")
                                    .font(.system(size: 9))
                                    .foregroundStyle(CinemaTheme.indigo)
                                Text(CineScoring.format(room))
                                    .font(.caption.weight(.bold).monospacedDigit())
                                    .foregroundStyle(.white)
                            }
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3)
                            .background(CinemaTheme.indigo.opacity(0.2), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                        } else {
                            Text("No Room score")
                                .font(.system(size: 9.5, weight: .medium))
                                .foregroundStyle(.white.opacity(0.38))
                        }
                    }

                    // Centered Verdict Tag
                    Text(title.foundersCutVerdict.shortTag)
                        .font(.system(size: 10.5, weight: .bold))
                        .foregroundStyle(title.foundersCutVerdict.tier.accentColor)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 4.5)
                        .padding(.horizontal, 6)
                        .background(
                            title.foundersCutVerdict.tier.accentColor.opacity(0.14),
                            in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .strokeBorder(title.foundersCutVerdict.tier.accentColor.opacity(0.35), lineWidth: 0.8)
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
