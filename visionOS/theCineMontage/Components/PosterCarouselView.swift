import SwiftUI

struct PosterCarouselView: View {
    let heading: String
    let subtitle: String?
    let titles: [PublicTitleDTO]
    let onSelect: (PublicTitleDTO) -> Void
    var onSeeAll: (() -> Void)? = nil

    @Environment(\.horizontalSizeClass) private var sizeClass

    private var cardWidth: CGFloat {
        sizeClass == .regular ? 186 : 158
    }

    var body: some View {
        if !titles.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    VStack(alignment: .leading, spacing: 2) {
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
                            .foregroundStyle(CinemaTheme.goldText)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(CinemaTheme.gold.opacity(0.14), in: Capsule())
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, sizeClass == .regular ? 28 : 16)

                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 14) {
                        ForEach(titles) { item in
                            PosterCardView(title: item, fixedWidth: cardWidth)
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
