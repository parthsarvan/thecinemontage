import SwiftUI

enum CinemaTheme {
    static let background = Color(red: 0.031, green: 0.035, blue: 0.051)      // #08090D
    static let surface = Color(red: 0.067, green: 0.078, blue: 0.118)         // #11141E
    static let elevated = Color(red: 0.098, green: 0.114, blue: 0.169)        // #191D2B
    static let gold = Color(red: 0.961, green: 0.773, blue: 0.094)            // #F5C518
    static let indigo = Color(red: 0.506, green: 0.549, blue: 0.973)          // #818CF8
    static let subtleBorder = Color.white.opacity(0.11)
}

// MARK: - Refined Dark Cinema Liquid Glass (Neutral clear glass + subtle accent rims — zero harsh solid tints)
extension View {
    @ViewBuilder
    func liquidGlassSurface<S: InsettableShape>(
        in shape: S,
        borderTint: Color? = nil,
        interactive: Bool = false
    ) -> some View {
        if #available(iOS 26.0, *) {
            self
                .glassEffect(
                    interactive ? .regular.interactive() : .regular,
                    in: shape
                )
                .overlay {
                    if let borderTint {
                        shape.strokeBorder(borderTint.opacity(0.45), lineWidth: 1)
                    }
                }
        } else {
            self
                .background {
                    shape
                        .fill(.ultraThinMaterial)
                        .overlay {
                            shape.strokeBorder(
                                borderTint?.opacity(0.45) ?? Color.white.opacity(0.18),
                                lineWidth: 1
                            )
                        }
                }
                .clipShape(shape)
        }
    }

    /// Sleek dark obsidian cinema card with optional refined 1pt colored accent border.
    /// Guarantees high contrast and zero eye strain on OLED screens.
    @ViewBuilder
    func cinemaCard(cornerRadius: CGFloat = 20, accentBorder: Color? = nil) -> some View {
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        self
            .background {
                shape
                    .fill(CinemaTheme.surface.opacity(0.92))
                    .overlay {
                        if let accentBorder {
                            shape.fill(
                                LinearGradient(
                                    colors: [
                                        accentBorder.opacity(0.08),
                                        Color.clear
                                    ],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                )
                            )
                        }
                    }
            }
            .overlay {
                shape.strokeBorder(
                    accentBorder?.opacity(0.38) ?? CinemaTheme.subtleBorder,
                    lineWidth: 1
                )
            }
            .clipShape(shape)
            .shadow(color: .black.opacity(0.32), radius: 12, y: 6)
    }

    /// Pure neutral Liquid Glass capsule pill (clean smoked glass, optional subtle border accent).
    @ViewBuilder
    func liquidGlassPill(borderTint: Color? = nil, interactive: Bool = true) -> some View {
        liquidGlassSurface(in: Capsule(), borderTint: borderTint, interactive: interactive)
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

@MainActor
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
