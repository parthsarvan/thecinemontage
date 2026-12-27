import SwiftUI
import UIKit

enum CinemaTheme {
    /// Helper for dynamic Dark / Cool Slate Light colors matching thecinemontage.com
    static func adaptive(dark: UIColor, light: UIColor) -> Color {
        Color(uiColor: UIColor { traits in
            traits.userInterfaceStyle == .light ? light : dark
        })
    }

    // Core Surfaces (Dark Cinema vs. Cool Slate Light #E2E5EC / #F1F3F7)
    static let background = adaptive(
        dark: UIColor(red: 0.031, green: 0.035, blue: 0.051, alpha: 1),   // #08090D
        light: UIColor(red: 0.886, green: 0.898, blue: 0.925, alpha: 1)   // #E2E5EC
    )
    static let surface = adaptive(
        dark: UIColor(red: 0.067, green: 0.078, blue: 0.118, alpha: 1),   // #11141E
        light: UIColor(red: 0.945, green: 0.953, blue: 0.969, alpha: 1)   // #F1F3F7
    )
    static let elevated = adaptive(
        dark: UIColor(red: 0.098, green: 0.114, blue: 0.169, alpha: 1),   // #191D2B
        light: UIColor(red: 0.906, green: 0.922, blue: 0.949, alpha: 1)   // #E7EBF2
    )
    static let inputFill = adaptive(
        dark: UIColor(white: 1.0, alpha: 0.06),
        light: UIColor(red: 0.890, green: 0.906, blue: 0.941, alpha: 1)   // #E3E7F0
    )

    // Always-Dark Cinematic Surfaces (for full-bleed Hero banners & Trailer overlays)
    static let heroBackground = Color(red: 0.031, green: 0.035, blue: 0.051) // #08090D
    static let heroSurface = Color(red: 0.067, green: 0.078, blue: 0.118)    // #11141E

    // Typography Ink
    static let textPrimary = adaptive(
        dark: .white,
        light: UIColor(red: 0.059, green: 0.090, blue: 0.165, alpha: 1)   // #0F172A
    )
    static let textSecondary = adaptive(
        dark: UIColor(white: 1.0, alpha: 0.74),
        light: UIColor(red: 0.200, green: 0.255, blue: 0.333, alpha: 1)   // #334155
    )
    static let textMuted = adaptive(
        dark: UIColor(white: 1.0, alpha: 0.52),
        light: UIColor(red: 0.278, green: 0.333, blue: 0.412, alpha: 1)   // #475569
    )

    // Borders & Subtle Fills
    static let subtleBorder = adaptive(
        dark: UIColor(white: 1.0, alpha: 0.11),
        light: UIColor(red: 0.059, green: 0.090, blue: 0.165, alpha: 0.12)
    )
    static let subtleFill = adaptive(
        dark: UIColor(white: 1.0, alpha: 0.06),
        light: UIColor(red: 0.059, green: 0.090, blue: 0.165, alpha: 0.055)
    )
    static let cardShadow = adaptive(
        dark: UIColor.black.withAlphaComponent(0.32),
        light: UIColor(red: 0.059, green: 0.090, blue: 0.165, alpha: 0.08)
    )

    // Brand & Semantic Accents
    static let gold = Color(red: 0.961, green: 0.773, blue: 0.094)            // #F5C518 (buttons & hero icons)
    static let goldText = adaptive(
        dark: UIColor(red: 0.961, green: 0.773, blue: 0.094, alpha: 1),   // #F5C518
        light: UIColor(red: 0.631, green: 0.384, blue: 0.027, alpha: 1)   // #A16207 (WCAG-AA amber-700)
    )
    static let indigo = adaptive(
        dark: UIColor(red: 0.506, green: 0.549, blue: 0.973, alpha: 1),   // #818CF8
        light: UIColor(red: 0.310, green: 0.275, blue: 0.898, alpha: 1)   // #4F46E5
    )
    static let emeraldText = adaptive(
        dark: UIColor(red: 0.204, green: 0.827, blue: 0.600, alpha: 1),   // #34D399
        light: UIColor(red: 0.020, green: 0.471, blue: 0.341, alpha: 1)   // #057857
    )
    static let skyBadge = adaptive(
        dark: UIColor(red: 0.220, green: 0.741, blue: 0.973, alpha: 1),   // #38BDF8
        light: UIColor(red: 0.008, green: 0.518, blue: 0.780, alpha: 1)   // #0284C7
    )
    static let purpleAccent = adaptive(
        dark: UIColor(red: 0.753, green: 0.518, blue: 0.988, alpha: 1),   // #C084FC
        light: UIColor(red: 0.494, green: 0.133, blue: 0.808, alpha: 1)   // #7E22CE
    )
    static let dangerRed = adaptive(
        dark: UIColor(red: 0.973, green: 0.443, blue: 0.443, alpha: 1),   // #F87171
        light: UIColor(red: 0.863, green: 0.149, blue: 0.149, alpha: 1)   // #DC2626 true crimson
    )
    static let dangerText = adaptive(
        dark: UIColor(red: 0.988, green: 0.647, blue: 0.647, alpha: 1),   // #FCA5A5
        light: UIColor(red: 0.725, green: 0.110, blue: 0.110, alpha: 1)   // #B91C1C deep crimson
    )
    static let dangerFill = adaptive(
        dark: UIColor(red: 0.937, green: 0.267, blue: 0.267, alpha: 0.14),
        light: UIColor(red: 0.863, green: 0.149, blue: 0.149, alpha: 0.09)
    )
    static let dangerBorder = adaptive(
        dark: UIColor(red: 0.937, green: 0.267, blue: 0.267, alpha: 0.38),
        light: UIColor(red: 0.863, green: 0.149, blue: 0.149, alpha: 0.36)
    )
}

// MARK: - Refined Liquid Glass + Adaptive Cinema Card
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
                                borderTint?.opacity(0.45) ?? CinemaTheme.subtleBorder,
                                lineWidth: 1
                            )
                        }
                }
                .clipShape(shape)
        }
    }

    /// Adaptive cinema card: sleek dark obsidian in Dark Mode, crisp elevated slate in Light Mode.
    @ViewBuilder
    func cinemaCard(cornerRadius: CGFloat = 20, accentBorder: Color? = nil) -> some View {
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        self
            .background {
                shape
                    .fill(CinemaTheme.surface.opacity(0.96))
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
            .shadow(color: CinemaTheme.cardShadow, radius: 12, y: 6)
    }

    /// Pure neutral Liquid Glass capsule pill.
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

/// Unified 1-tap Liquid Glass toolbar menu (Account + Alerts + Diary & Wrapped + Dark/Light Mode)
/// Mirrors Web's sleek user dropdown and frees up a main tab slot for Approved Critics.
struct QuickActionsToolbarMenu: View {
    @Environment(AppState.self) private var appState
    var onOpenWrapped: (() -> Void)? = nil

    var body: some View {
        Menu {
            Button {
                Haptics.light()
                appState.showAccountSheet = true
            } label: {
                if let user = appState.user {
                    Label(user.name, systemImage: "person.crop.circle.fill")
                } else {
                    Label("Sign In / Account", systemImage: "person.crop.circle")
                }
            }

            if appState.user != nil {
                Button {
                    Haptics.light()
                    appState.showNotificationsSheet = true
                    Task { await appState.refreshNotifications() }
                } label: {
                    let count = appState.unreadNotificationCount
                    Label(
                        count > 0 ? "Review Alerts (\(count > 9 ? "9+" : "\(count)"))" : "Review Alerts",
                        systemImage: count > 0 ? "bell.badge.fill" : "bell"
                    )
                }

                Button {
                    Haptics.light()
                    if let onOpenWrapped {
                        onOpenWrapped()
                    } else {
                        appState.showWrappedSheet = true
                    }
                } label: {
                    Label("Diary & Wrapped", systemImage: "book.pages.fill")
                }
            }

            Divider()

            Button {
                Haptics.light()
                withAnimation(.easeInOut(duration: 0.2)) {
                    appState.toggleTheme()
                }
            } label: {
                Label(
                    appState.theme == .dark ? "Switch to Light Mode" : "Switch to Dark Mode",
                    systemImage: appState.theme.toggleSymbol
                )
            }
        } label: {
            ZStack(alignment: .topTrailing) {
                Image(systemName: "ellipsis")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(CinemaTheme.textPrimary)

                if appState.user != nil && appState.unreadNotificationCount > 0 {
                    Circle()
                        .fill(CinemaTheme.gold)
                        .frame(width: 8, height: 8)
                        .overlay(Circle().stroke(CinemaTheme.background, lineWidth: 1.2))
                        .offset(x: 4, y: -4)
                }
            }
        }
        .accessibilityLabel("Account & Quick Menu")
    }
}

/// Reusable 1-tap contrast-circle / sun toolbar toggle (kept for optional standalone use)
struct ThemeToggleToolbarButton: View {
    @Environment(AppState.self) private var appState

    var body: some View {
        Button {
            Haptics.light()
            withAnimation(.easeInOut(duration: 0.2)) {
                appState.toggleTheme()
            }
        } label: {
            Image(systemName: appState.theme.toggleSymbol)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(appState.theme == .light ? CinemaTheme.textPrimary : CinemaTheme.gold)
        }
        .accessibilityLabel(appState.theme.toggleAccessibilityLabel)
    }
}

/// Reusable Verified Member checkmark / pill (matches website sky-blue Verified badge)
struct VerifiedBadgeView: View {
    var pill: Bool = false
    var size: CGFloat = 13

    var body: some View {
        if pill {
            HStack(spacing: 4) {
                Image(systemName: "checkmark.seal.fill")
                    .font(.system(size: 10, weight: .bold))
                Text("VERIFIED MEMBER")
                    .font(.system(size: 9.5, weight: .heavy))
            }
            .foregroundStyle(CinemaTheme.skyBadge)
            .padding(.horizontal, 8)
            .padding(.vertical, 3.5)
            .background(CinemaTheme.skyBadge.opacity(0.15), in: Capsule())
            .overlay(Capsule().strokeBorder(CinemaTheme.skyBadge.opacity(0.4), lineWidth: 0.8))
        } else {
            Image(systemName: "checkmark.seal.fill")
                .font(.system(size: size, weight: .semibold))
                .foregroundStyle(CinemaTheme.skyBadge)
                .accessibilityLabel("Verified Member")
        }
    }
}

/// Reusable Approved Critic star / pill (matches website purple Approved Critic badge)
struct CriticBadgeView: View {
    var pill: Bool = false
    var size: CGFloat = 13

    var body: some View {
        if pill {
            HStack(spacing: 4) {
                Image(systemName: "star.fill")
                    .font(.system(size: 9.5, weight: .bold))
                Text("APPROVED CRITIC")
                    .font(.system(size: 9.5, weight: .heavy))
            }
            .foregroundStyle(CinemaTheme.purpleAccent)
            .padding(.horizontal, 8)
            .padding(.vertical, 3.5)
            .background(CinemaTheme.purpleAccent.opacity(0.16), in: Capsule())
            .overlay(Capsule().strokeBorder(CinemaTheme.purpleAccent.opacity(0.45), lineWidth: 0.8))
        } else {
            Image(systemName: "star.fill")
                .font(.system(size: size, weight: .semibold))
                .foregroundStyle(CinemaTheme.purpleAccent)
                .accessibilityLabel("Approved Critic")
        }
    }
}

/// Smoothly hides floating navigation & tab bars while scrolling down and reveals them on scroll up.
/// Uses a non-observable tracker box + 12pt bucketed metrics so scrolling NEVER triggers SwiftUI view body re-renders.
private struct ScrollDirectionToolbarHider: ViewModifier {
    @Binding var isHidden: Bool

    private final class Tracker {
        var anchorOffset: CGFloat = 0
        var isUserDragging = false
        var lastToggleTime: TimeInterval = 0
    }

    @State private var tracker = Tracker()

    private struct ScrollMetrics: Equatable {
        let bucketedOffset: Int
        let nearTop: Bool
        let nearBottom: Bool
        let isScrollable: Bool
        let insetsHeight: Int
    }

    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) {
            content
                .onScrollPhaseChange { _, newPhase in
                    tracker.isUserDragging = (newPhase == .interacting)
                }
                .onScrollGeometryChange(for: ScrollMetrics.self) { geo in
                    let topInset = geo.contentInsets.top
                    let bottomInset = geo.contentInsets.bottom
                    let offset = geo.contentOffset.y + topInset
                    let maxScrollable = max(0, geo.contentSize.height + topInset + bottomInset - geo.containerSize.height)
                    let distanceFromBottom = maxScrollable - offset
                    let isScrollable = maxScrollable > 140
                    return ScrollMetrics(
                        bucketedOffset: Int((offset / 12.0).rounded()) * 12,
                        nearTop: offset <= 24,
                        nearBottom: distanceFromBottom < 80,
                        isScrollable: isScrollable,
                        insetsHeight: Int((topInset + bottomInset).rounded())
                    )
                } action: { oldMetrics, newMetrics in
                    let offset = CGFloat(newMetrics.bucketedOffset)
                    let now = ProcessInfo.processInfo.systemUptime

                    // Always restore chrome at the very top (including status-bar tap-to-top)
                    if newMetrics.nearTop || !newMetrics.isScrollable {
                        if isHidden {
                            isHidden = false
                            tracker.lastToggleTime = now
                        }
                        tracker.anchorOffset = max(0, offset)
                        return
                    }

                    // Absorb safe-area inset changes caused by the nav/tab bar animating in or out
                    if oldMetrics.insetsHeight != newMetrics.insetsHeight {
                        tracker.anchorOffset = offset
                        return
                    }

                    // Ignore bottom overscroll & rubber-band bounce zone so the page never jitters at the end
                    if newMetrics.nearBottom {
                        return
                    }

                    // Only flip visibility while the user is actively dragging (never on momentum bounce)
                    guard tracker.isUserDragging else {
                        return
                    }

                    // Cooldown prevents feedback loops while SwiftUI animates the toolbar frame
                    if now - tracker.lastToggleTime < 0.4 {
                        return
                    }

                    let delta = offset - tracker.anchorOffset
                    if delta >= 36 && !isHidden {
                        isHidden = true
                        tracker.anchorOffset = offset
                        tracker.lastToggleTime = now
                    } else if delta <= -28 && isHidden {
                        isHidden = false
                        tracker.anchorOffset = offset
                        tracker.lastToggleTime = now
                    } else if (delta > 0 && isHidden) || (delta < 0 && !isHidden) {
                        tracker.anchorOffset = offset
                    }
                }
        } else {
            content
        }
    }
}

extension View {
    func trackScrollForToolbarHiding(_ isHidden: Binding<Bool>) -> some View {
        modifier(ScrollDirectionToolbarHider(isHidden: isHidden))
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
