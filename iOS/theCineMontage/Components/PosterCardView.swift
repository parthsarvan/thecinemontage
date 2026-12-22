import SwiftUI

struct PosterCardView: View {
    let title: PublicTitleDTO
    var fixedWidth: CGFloat? = nil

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
                    Text("\(title.type.displayName.uppercased()) • \(title.formattedReleaseBadge)")
                        .font(.system(size: 9.5, weight: .bold))
                        .foregroundStyle(.white.opacity(0.55))
                        .lineLimit(1)
                    Spacer(minLength: 2)
                    Text(title.language)
                        .font(.system(size: 9.5, weight: .medium))
                        .foregroundStyle(.white.opacity(0.4))
                        .lineLimit(1)
                }

                Text(title.title)
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(.white)
                    .lineLimit(1)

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
            .padding(10)
        }
        .frame(width: fixedWidth)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
        )
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .shadow(color: .black.opacity(0.38), radius: 10, y: 5)
    }
}
