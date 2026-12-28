import SwiftUI

enum PosterCarouselAccent {
    case standard
    case critic
    case founder
}

struct PosterCarouselView: View {
    let heading: String
    let subtitle: String?
    let titles: [PublicTitleDTO]
    let onSelect: (PublicTitleDTO) -> Void
    var onSeeAll: (() -> Void)? = nil
    var accent: PosterCarouselAccent = .standard

    @Environment(\.horizontalSizeClass) private var sizeClass

    private var cardWidth: CGFloat {
        sizeClass == .regular ? 186 : 158
    }

    var body: some View {
        if !titles.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    VStack(alignment: .leading, spacing: 4) {
                        if accent == .critic {
                            HStack(spacing: 4) {
                                Image(systemName: "star.fill")
                                    .font(.system(size: 8.5, weight: .bold))
                                Text("APPROVED CRITICS")
                                    .font(.system(size: 9.5, weight: .black))
                                    .tracking(0.6)
                            }
                            .foregroundStyle(CinemaTheme.purpleAccent)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 3.5)
                            .background(CinemaTheme.purpleAccent.opacity(0.16), in: Capsule())
                            .overlay(
                                Capsule().strokeBorder(CinemaTheme.purpleAccent.opacity(0.45), lineWidth: 0.8)
                            )
                        } else if accent == .founder {
                            HStack(spacing: 4) {
                                Image(systemName: "rosette")
                                    .font(.system(size: 9, weight: .bold))
                                Text("theCineMontage")
                                    .font(.system(size: 10, weight: .black))
                            }
                            .foregroundStyle(CinemaTheme.goldText)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 3.5)
                            .background(CinemaTheme.gold.opacity(0.15), in: Capsule())
                            .overlay(
                                Capsule().strokeBorder(CinemaTheme.goldText.opacity(0.42), lineWidth: 0.8)
                            )
                        }
                        Text(heading)
                            .font(.title3.weight(.heavy))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        if let subtitle {
                            Text(subtitle)
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textMuted)
                        }
                    }
                    Spacer(minLength: 8)
                    if let onSeeAll {
                        Button {
                            Haptics.light()
                            onSeeAll()
                        } label: {
                            HStack(spacing: 3) {
                                Text("See All")
                                    .font(.caption.weight(.heavy))
                                Image(systemName: "arrow.right")
                                    .font(.system(size: 10, weight: .black))
                            }
                            .foregroundStyle(accent == .critic ? CinemaTheme.purpleAccent : CinemaTheme.goldText)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(
                                (accent == .critic ? CinemaTheme.purpleAccent : CinemaTheme.gold).opacity(0.14),
                                in: Capsule()
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, sizeClass == .regular ? 28 : 16)

                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 14) {
                        ForEach(titles) { item in
                            PosterCardView(
                                title: item,
                                fixedWidth: cardWidth,
                                highlightCritics: accent == .critic
                            )
                                .contentShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                                .onTapGesture {
                                    Haptics.light()
                                    onSelect(item)
                                }
                        }
                    }
                    .padding(.horizontal, sizeClass == .regular ? 28 : 16)
                    .padding(.bottom, 6)
                }
            }
        }
    }
}
