import SwiftUI

enum CinemaTheme {
    static let background = Color(red: 0.031, green: 0.035, blue: 0.051)      // #08090D
    static let surface = Color(red: 0.063, green: 0.075, blue: 0.114)         // #10131D
    static let elevated = Color(red: 0.094, green: 0.110, blue: 0.165)        // #181C2A
    static let gold = Color(red: 0.961, green: 0.773, blue: 0.094)            // #F5C518
    static let indigo = Color(red: 0.506, green: 0.549, blue: 0.973)          // #818CF8
    static let subtleBorder = Color.white.opacity(0.11)
}

// MARK: - Native Apple Liquid Glass (iOS 26+) with Specular Fallback (iOS 18–25)
extension View {
    @ViewBuilder
    func liquidGlassSurface<S: InsettableShape>(
        in shape: S,
        tint: Color? = nil,
        interactive: Bool = false
    ) -> some View {
        if #available(iOS 26.0, *) {
            if let tint {
                if interactive {
                    self.glassEffect(.regular.tint(tint).interactive(), in: shape)
                } else {
                    self.glassEffect(.regular.tint(tint), in: shape)
                }
            } else {
                if interactive {
                    self.glassEffect(.regular.interactive(), in: shape)
                } else {
                    self.glassEffect(.regular, in: shape)
                }
            }
        } else {
            self
                .background {
                    shape
                        .fill(.ultraThinMaterial)
                        .overlay {
                            if let tint {
                                shape.fill(tint.opacity(0.18))
                            }
                        }
                        .overlay {
                            shape.strokeBorder(
                                LinearGradient(
                                    colors: [
                                        Color.white.opacity(0.28),
                                        Color.white.opacity(0.06)
                                    ],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                ),
                                lineWidth: 1
                            )
                        }
                }
                .clipShape(shape)
        }
    }

    @ViewBuilder
    func liquidGlassCard(cornerRadius: CGFloat = 20, tint: Color? = nil) -> some View {
        liquidGlassSurface(
            in: RoundedRectangle(cornerRadius: cornerRadius, style: .continuous),
            tint: tint,
            interactive: false
        )
    }

    @ViewBuilder
    func liquidGlassPill(tint: Color? = nil, interactive: Bool = true) -> some View {
        liquidGlassSurface(in: Capsule(), tint: tint, interactive: interactive)
    }
}

struct LiquidGlassGroup<Content: View>: View {
    let spacing: CGFloat
    @ViewBuilder let content: () -> Content

    init(spacing: CGFloat = 12, @ViewBuilder content: @escaping () -> Content) {
        self.spacing = spacing
        self.content = content
    }

    var body: some View {
        if #available(iOS 26.0, *) {
            GlassEffectContainer(spacing: spacing) {
                content()
            }
        } else {
            content()
        }
    }
}

enum Haptics {
    static func light() {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    static func selection() {
        UISelectionFeedbackGenerator().selectionChanged()
    }

    static func success() {
        UINotificationFeedbackGenerator().notificationOccurred(.success)
    }
}
