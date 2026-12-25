import SwiftUI

struct SteppedScorePickerView: View {
    @Binding var selectedScore: Double
    let mediaType: MediaType

    @Environment(\.horizontalSizeClass) private var sizeClass

    private var currentIndex: Int {
        CineScoring.steppedScale.firstIndex(where: { abs($0 - selectedScore) < 1e-6 }) ?? 14
    }

    private var columns: [GridItem] {
        let count = sizeClass == .regular ? 7 : 5
        return Array(repeating: GridItem(.flexible(), spacing: 6), count: count)
    }

    var body: some View {
        let verdict = CineScoring.verdict(for: selectedScore, type: mediaType)

        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("YOUR ROOM SCORE")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(CinemaTheme.textMuted)
                Spacer()
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text(CineScoring.format(selectedScore))
                        .font(.title.weight(.black).monospacedDigit())
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("/ 5")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textMuted)
                }
            }

            // Smooth tactile stepped slider
            Slider(
                value: Binding(
                    get: { Double(currentIndex) },
                    set: { newIdx in
                        let idx = max(0, min(CineScoring.steppedScale.count - 1, Int(newIdx.rounded())))
                        let nextScore = CineScoring.steppedScale[idx]
                        if abs(nextScore - selectedScore) > 1e-6 {
                            Haptics.selection()
                            selectedScore = nextScore
                        }
                    }
                ),
                in: 0...Double(CineScoring.steppedScale.count - 1),
                step: 1
            )
            .tint(CinemaTheme.gold)

            // 21 Exact Stepped Scale Pills (5-Tier Color Scale)
            LazyVGrid(columns: columns, spacing: 6) {
                ForEach(CineScoring.steppedScale, id: \.self) { step in
                    let isSelected = abs(step - selectedScore) < 1e-6
                    let stepTier = CineScoring.verdict(for: step, type: mediaType).tier
                    Button {
                        Haptics.selection()
                        selectedScore = step
                    } label: {
                        Text(CineScoring.format(step))
                            .font(.caption.weight(.bold).monospacedDigit())
                            .foregroundStyle(isSelected ? stepTier.scoreBadgeText : CinemaTheme.textPrimary)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 8)
                            .background(
                                isSelected ? stepTier.scoreBadgeFill : CinemaTheme.subtleFill,
                                in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                            )
                            .overlay(
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .strokeBorder(isSelected && stepTier == .premium ? stepTier.badgeBorder : Color.clear, lineWidth: 1)
                            )
                    }
                    .buttonStyle(.plain)
                }
            }

            // Live Verdict Preview
            HStack {
                Text(verdict.message)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(verdict.tier.badgeForeground)
                Spacer(minLength: 8)
                Text(verdict.shortTag.uppercased())
                    .font(.system(size: 9.5, weight: .black))
                    .foregroundStyle(verdict.tier.badgeForeground)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(CinemaTheme.subtleFill, in: Capsule())
            }
            .padding(11)
            .background(verdict.tier.badgeBackground, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(verdict.tier.badgeBorder, lineWidth: 1)
            )
        }
        .padding(14)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }
}
