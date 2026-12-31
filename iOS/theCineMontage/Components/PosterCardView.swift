import SwiftUI

struct PosterCardView: View {
    let title: PublicTitleDTO
    var fixedWidth: CGFloat? = nil
    var highlightCritics: Bool = false
    var onTap: (() -> Void)? = nil

    @Environment(AppState.self) private var appState

    private var isCriticHighlight: Bool {
        highlightCritics && title.criticScore != nil && title.criticVerdict != nil
    }

    private var inWatchlist: Bool {
        appState.watchlistIDs.contains(title.id)
    }

    private var isNotifying: Bool {
        appState.notifyingIDs.contains(title.id)
    }

    private var primaryProvider: WatchProviderDTO? {
        title.displayWatchProviders.first
    }

    private var extraProviderCount: Int {
        max(0, title.displayWatchProviders.count - 1)
    }

    /// Parses returning-season Coming Soon titles ("S24 · Super Wings") so we display
    /// a crisp gold S24 badge in the metadata bar alongside the clean series name.
    private var parsedReturningSeason: (seasonNum: String, cleanTitle: String)? {
        guard title.isUpcomingRelease else { return nil }
        let raw = title.title
        if raw.hasPrefix("S"), let sepRange = raw.range(of: " · ") {
            let num = String(raw[raw.index(after: raw.startIndex)..<sepRange.lowerBound])
            let rest = String(raw[sepRange.upperBound...])
            if !num.isEmpty, num.allSatisfy(\.isNumber), !rest.isEmpty {
                return (num, rest)
            }
        }
        return nil
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Unobstructed 2:3 HD Poster Artwork (strictly fixed 2:3 container prevents any layout shift on image load)
            Button {
                Haptics.light()
                onTap?()
            } label: {
                Color.clear
                    .aspectRatio(2.0 / 3.0, contentMode: .fit)
                    .overlay {
                        CachedAsyncImage(urlString: title.posterUrl) {
                            ZStack {
                                CinemaTheme.elevated
                                Image(systemName: title.type == .tvSeries ? "tv" : "film")
                                    .font(.title2)
                                    .foregroundStyle(CinemaTheme.textMuted.opacity(0.4))
                            }
                        }
                    }
                    .clipped()
            }
            .buttonStyle(.plain)

            // Structured Metadata Footer — Zero overlap with artwork
            VStack(alignment: .leading, spacing: 7) {
                HStack(spacing: 4) {
                    if let rs = parsedReturningSeason {
                        HStack(spacing: 3) {
                            Text("TV •")
                                .font(.system(size: 9.5, weight: .bold))
                                .foregroundStyle(CinemaTheme.textMuted)
                            Text("S\(rs.seasonNum)")
                                .font(.system(size: 9.5, weight: .black))
                                .foregroundStyle(CinemaTheme.goldText)
                            Text("• \(title.formattedReleaseBadge.uppercased())")
                                .font(.system(size: 9.5, weight: .bold))
                                .foregroundStyle(CinemaTheme.textMuted)
                                .lineLimit(1)
                        }
                    } else {
                        Text("\(title.type == .tvSeries ? "TV" : "MOVIE") • \(title.formattedReleaseBadge.uppercased())")
                            .font(.system(size: 9.5, weight: .bold))
                            .foregroundStyle(CinemaTheme.textMuted)
                            .lineLimit(1)
                    }
                    Spacer(minLength: 2)
                    Text(title.language)
                        .font(.system(size: 9.5, weight: .medium))
                        .foregroundStyle(CinemaTheme.textMuted.opacity(0.85))
                        .lineLimit(1)
                }

                // Title + Direct Red Heart Watchlist Button
                HStack(spacing: 6) {
                    Button {
                        Haptics.light()
                        onTap?()
                    } label: {
                        Text(parsedReturningSeason?.cleanTitle ?? title.title)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .lineLimit(1)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .buttonStyle(.plain)

                    Button {
                        Haptics.light()
                        Task { _ = await appState.toggleWatchlist(for: title) }
                    } label: {
                        Image(systemName: inWatchlist ? "heart.fill" : "heart")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(inWatchlist ? Color.red : CinemaTheme.textMuted)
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
                                    .foregroundStyle(CinemaTheme.goldText)
                            } else if let logo = provider.logoUrl {
                                CachedAsyncImage(urlString: logo, contentMode: .fit, maxPixelSize: 64) {
                                    RoundedRectangle(cornerRadius: 3).fill(CinemaTheme.elevated)
                                }
                                .frame(width: 14, height: 14)
                                .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
                            } else {
                                Image(systemName: "tv")
                                    .font(.system(size: 9, weight: .semibold))
                                    .foregroundStyle(CinemaTheme.textSecondary)
                            }
                            Text(provider.name)
                                .font(.system(size: 9.5, weight: .semibold))
                                .foregroundStyle(provider.isTheater ? CinemaTheme.goldText : CinemaTheme.textSecondary)
                                .lineLimit(1)
                        }
                        .padding(.horizontal, 6)
                        .padding(.vertical, 3)
                        .background(
                            provider.isTheater ? CinemaTheme.gold.opacity(0.14) : CinemaTheme.subtleFill,
                            in: RoundedRectangle(cornerRadius: 6, style: .continuous)
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 6, style: .continuous)
                                .strokeBorder(
                                    provider.isTheater ? CinemaTheme.goldText.opacity(0.35) : CinemaTheme.subtleBorder,
                                    lineWidth: 0.7
                                )
                        )

                        if extraProviderCount > 0 {
                            Text("+\(extraProviderCount)")
                                .font(.system(size: 9, weight: .bold).monospacedDigit())
                                .foregroundStyle(CinemaTheme.textMuted)
                                .padding(.horizontal, 5)
                                .padding(.vertical, 3)
                                .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 6, style: .continuous)
                                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.7)
                                )
                        }
                        Spacer(minLength: 0)
                    }
                }

                if title.isUpcomingRelease {
                    // Coming Soon Countdown (+ Early Approved Critics badge if already reviewed)
                    HStack(spacing: 5) {
                        HStack(spacing: 4) {
                            Image(systemName: "calendar.badge.clock")
                                .font(.system(size: 9.5, weight: .bold))
                            Text(title.countdownBadge)
                                .font(.system(size: 10, weight: .bold))
                                .lineLimit(1)
                        }
                        .foregroundStyle(CinemaTheme.goldText)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 3.5)
                        .background(CinemaTheme.gold.opacity(0.14), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 6, style: .continuous)
                                .strokeBorder(CinemaTheme.goldText.opacity(0.32), lineWidth: 0.8)
                        )

                        if let earlyCritic = title.criticScore, title.criticCount > 0 {
                            HStack(spacing: 2.5) {
                                Image(systemName: "star.fill")
                                    .font(.system(size: 8.5, weight: .bold))
                                Text(CineScoring.format(earlyCritic))
                                    .font(.system(size: 10, weight: .black).monospacedDigit())
                            }
                            .foregroundStyle(CinemaTheme.purpleAccent)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 3.5)
                            .background(CinemaTheme.purpleAccent.opacity(0.16), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 6, style: .continuous)
                                    .strokeBorder(CinemaTheme.purpleAccent.opacity(0.4), lineWidth: 0.8)
                            )
                        }
                    }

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
                        .foregroundStyle(isNotifying ? .black : CinemaTheme.goldText)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 5.5)
                        .padding(.horizontal, 6)
                        .background(
                            isNotifying ? CinemaTheme.gold : CinemaTheme.gold.opacity(0.14),
                            in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .strokeBorder(CinemaTheme.goldText.opacity(isNotifying ? 0.9 : 0.38), lineWidth: 0.8)
                        )
                    }
                    .buttonStyle(.plain)
                } else {
                    // Clean Active-Pillar Scores Row (hides empty "—" pills & omits Founder's Cut on Critics-Only titles!)
                    let hasFounder = title.hasFoundersCutScore
                    let fcTier = title.foundersCutVerdict.tier
                    let hasCritics = title.criticScore != nil && title.criticVerdict != nil
                    let hasRoom = title.roomScore != nil && title.roomVerdict != nil
                    let activeCount = (hasFounder ? 1 : 0) + (hasCritics ? 1 : 0) + (hasRoom ? 1 : 0)
                    let isThreePills = activeCount == 3
                    let highlightCriticsCard = isCriticHighlight || (!hasFounder && hasCritics)

                    HStack(spacing: isThreePills ? 3 : 4) {
                        // Pillar 1: Founder's Cut (omitted cleanly on Critics-Only festival/indie titles)
                        if hasFounder {
                            HStack(spacing: 2) {
                                Image(systemName: "rosette")
                                    .font(.system(size: isThreePills ? 8.5 : 9, weight: .bold))
                                Text(
                                    activeCount == 1
                                        ? "\(CineScoring.format(title.foundersCutScore)) / 5"
                                        : CineScoring.format(title.foundersCutScore)
                                )
                                .font(.system(size: isThreePills ? 10 : 11, weight: isCriticHighlight ? .bold : .black).monospacedDigit())
                                .lineLimit(1)
                                .minimumScaleFactor(0.75)
                            }
                            .foregroundStyle(isCriticHighlight ? fcTier.badgeForeground : fcTier.scoreBadgeText)
                            .frame(maxWidth: isThreePills ? nil : .infinity)
                            .padding(.vertical, 3.5)
                            .padding(.horizontal, isThreePills ? 5 : 3)
                            .background(
                                isCriticHighlight ? fcTier.badgeBackground : fcTier.scoreBadgeFill,
                                in: RoundedRectangle(cornerRadius: 6, style: .continuous)
                            )
                            .overlay(
                                RoundedRectangle(cornerRadius: 6, style: .continuous)
                                    .strokeBorder(
                                        isCriticHighlight ? fcTier.badgeBorder : fcTier.badgeBorder.opacity(fcTier == .premium ? 0.9 : 0),
                                        lineWidth: 0.8
                                    )
                            )
                        }

                        // Pillar 2: Approved Critics (always shows (n) count)
                        if hasCritics, let cScore = title.criticScore, let cVerdict = title.criticVerdict {
                            HStack(spacing: 1.5) {
                                Image(systemName: "star.fill")
                                    .font(.system(size: isThreePills ? 8 : 8.5, weight: .bold))
                                Text(
                                    title.criticCount > 0
                                        ? "\(CineScoring.format(cScore)) (\(title.criticCount))"
                                        : CineScoring.format(cScore)
                                )
                                .font(.system(size: isThreePills ? 10 : 11, weight: highlightCriticsCard ? .black : .bold).monospacedDigit())
                                .lineLimit(1)
                                .minimumScaleFactor(0.68)
                            }
                            .foregroundStyle(
                                highlightCriticsCard
                                    ? Color.white
                                    : cVerdict.tier.badgeForeground
                            )
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 3.5)
                            .padding(.horizontal, 3)
                            .background(
                                highlightCriticsCard
                                    ? CinemaTheme.purpleAccent
                                    : cVerdict.tier.badgeBackground,
                                in: RoundedRectangle(cornerRadius: 6, style: .continuous)
                            )
                            .overlay(
                                RoundedRectangle(cornerRadius: 6, style: .continuous)
                                    .strokeBorder(
                                        highlightCriticsCard
                                            ? CinemaTheme.purpleAccent
                                            : cVerdict.tier.badgeBorder,
                                        lineWidth: 0.8
                                    )
                            )
                        }

                        // Pillar 3: The Room (always shows (n) count)
                        if hasRoom, let rScore = title.roomScore, let rVerdict = title.roomVerdict {
                            HStack(spacing: 1.5) {
                                Image(systemName: "person.2.fill")
                                    .font(.system(size: isThreePills ? 8 : 8.5))
                                Text(
                                    title.roomReviewCount > 0
                                        ? "\(CineScoring.format(rScore)) (\(title.roomReviewCount))"
                                        : CineScoring.format(rScore)
                                )
                                .font(.system(size: isThreePills ? 10 : 11, weight: .bold).monospacedDigit())
                                .lineLimit(1)
                                .minimumScaleFactor(0.68)
                            }
                            .foregroundStyle(rVerdict.tier.badgeForeground)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 3.5)
                            .padding(.horizontal, 3)
                            .background(
                                rVerdict.tier.badgeBackground,
                                in: RoundedRectangle(cornerRadius: 6, style: .continuous)
                            )
                            .overlay(
                                RoundedRectangle(cornerRadius: 6, style: .continuous)
                                    .strokeBorder(
                                        rVerdict.tier.badgeBorder,
                                        lineWidth: 0.8
                                    )
                            )
                        }
                    }

                    // Centered Verdict Tag
                    if highlightCriticsCard, let cv = title.criticVerdict {
                        Text("★ \(cv.shortTag)")
                            .font(.system(size: 10.5, weight: .bold))
                            .foregroundStyle(CinemaTheme.purpleAccent)
                            .lineLimit(1)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 4.5)
                            .padding(.horizontal, 6)
                            .background(
                                CinemaTheme.purpleAccent.opacity(0.16),
                                in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                            )
                            .overlay(
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .strokeBorder(CinemaTheme.purpleAccent.opacity(0.45), lineWidth: 0.9)
                            )
                    } else if hasFounder {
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
                    } else if let rv = title.roomVerdict {
                        Text(rv.shortTag)
                            .font(.system(size: 10.5, weight: .bold))
                            .foregroundStyle(rv.tier.badgeForeground)
                            .lineLimit(1)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 4.5)
                            .padding(.horizontal, 6)
                            .background(
                                rv.tier.badgeBackground,
                                in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                            )
                            .overlay(
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .strokeBorder(rv.tier.badgeBorder, lineWidth: 0.9)
                            )
                    } else {
                        Text("Not Yet Scored")
                            .font(.system(size: 10.5, weight: .bold))
                            .foregroundStyle(CinemaTheme.textMuted)
                            .lineLimit(1)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 4.5)
                            .padding(.horizontal, 6)
                            .background(
                                CinemaTheme.subtleFill,
                                in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                            )
                            .overlay(
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.9)
                            )
                    }
                }
            }
            .padding(10)
        }
        .frame(width: fixedWidth)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(
                    title.isUpcomingRelease
                        ? CinemaTheme.goldText.opacity(0.32)
                        : isCriticHighlight
                            ? CinemaTheme.purpleAccent.opacity(0.45)
                            : CinemaTheme.subtleBorder,
                    lineWidth: 0.8
                )
        )
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .shadow(color: CinemaTheme.cardShadow, radius: 10, y: 5)
    }
}
