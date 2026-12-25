import SwiftUI

struct PosterCarouselView: View {
    let heading: String
    let subtitle: String?
    let titles: [PublicTitleDTO]
    let onSelect: (PublicTitleDTO) -> Void

    @Environment(\.horizontalSizeClass) private var sizeClass

    private var cardWidth: CGFloat {
        sizeClass == .regular ? 186 : 158
    }

    var body: some View {
        if !titles.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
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
                    .scrollTargetLayout()
                    .padding(.horizontal, sizeClass == .regular ? 28 : 16)
                    .padding(.bottom, 6)
                }
                .scrollTargetBehavior(.viewAligned)
            }
        }
    }
}
