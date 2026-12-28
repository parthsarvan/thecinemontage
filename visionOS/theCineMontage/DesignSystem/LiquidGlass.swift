import SwiftUI
import UIKit

enum CinemaTheme {
    /// Dynamic visionOS adaptive color responding cleanly to the user's Dark / Light Mode toggle.
    static func adaptive(dark: UIColor, light: UIColor) -> Color {
        Color(uiColor: UIColor { traits in
            traits.userInterfaceStyle == .dark ? dark : light
        })
    }

    /// Dark Mode: pure Vision Pro native translucent glass (Color.clear).
    /// Light Mode: bright luminous frosted porcelain glass so switching themes visibly transforms the window!
    static let background = adaptive(
        dark: UIColor.clear,
        light: UIColor(red: 0.945, green: 0.955, blue: 0.976, alpha: 0.88)
    )
    static let surface = adaptive(
        dark: UIColor.black.withAlphaComponent(0.28),
        light: UIColor.white.withAlphaComponent(0.78)
    )
    static let elevated = adaptive(
        dark: UIColor.white.withAlphaComponent(0.10),
        light: UIColor(red: 0.910, green: 0.925, blue: 0.957, alpha: 0.90)
    )
    static let inputFill = adaptive(
        dark: UIColor.white.withAlphaComponent(0.11),
        light: UIColor(red: 0.895, green: 0.912, blue: 0.948, alpha: 0.86)
    )

    // Always-Dark Cinematic Surfaces (for Hero backdrops & Cinema Screen trailers)
    static let heroBackground = Color(red: 0.031, green: 0.035, blue: 0.051)
    static let heroSurface = Color(red: 0.067, green: 0.078, blue: 0.118)

    // High-Legibility Adaptive Typography Ink
    static let textPrimary = adaptive(
        dark: UIColor.white,
        light: UIColor(red: 0.067, green: 0.078, blue: 0.118, alpha: 1.0)
    )
    static let textSecondary = adaptive(
        dark: UIColor.white.withAlphaComponent(0.84),
        light: UIColor(red: 0.220, green: 0.255, blue: 0.322, alpha: 1.0)
    )
    static let textMuted = adaptive(
        dark: UIColor.white.withAlphaComponent(0.62),
        light: UIColor(red: 0.392, green: 0.443, blue: 0.525, alpha: 1.0)
    )

    // Specular Borders & Subtle Fills
    static let subtleBorder = adaptive(
        dark: UIColor.white.withAlphaComponent(0.18),
        light: UIColor(red: 0.067, green: 0.094, blue: 0.153, alpha: 0.14)
    )
    static let subtleFill = adaptive(
        dark: UIColor.white.withAlphaComponent(0.10),
        light: UIColor(red: 0.067, green: 0.094, blue: 0.153, alpha: 0.07)
    )
    static let cardShadow = adaptive(
        dark: UIColor.black.withAlphaComponent(0.32),
        light: UIColor(red: 0.067, green: 0.094, blue: 0.153, alpha: 0.09)
    )

    // Brand & Semantic Accents (adaptive ink for 100% WCAG contrast in Light & Dark Mode)
    static let gold = Color(red: 0.961, green: 0.773, blue: 0.094)
    static let goldText = adaptive(
        dark: UIColor(red: 0.961, green: 0.773, blue: 0.094, alpha: 1.0),
        light: UIColor(red: 0.560, green: 0.345, blue: 0.000, alpha: 1.0)
    )
    static let indigo = adaptive(
        dark: UIColor(red: 0.506, green: 0.549, blue: 0.973, alpha: 1.0),
        light: UIColor(red: 0.310, green: 0.275, blue: 0.898, alpha: 1.0)
    )
    static let emeraldText = adaptive(
        dark: UIColor(red: 0.204, green: 0.827, blue: 0.600, alpha: 1.0),
        light: UIColor(red: 0.016, green: 0.471, blue: 0.341, alpha: 1.0)
    )
    static let skyBadge = adaptive(
        dark: UIColor(red: 0.220, green: 0.741, blue: 0.973, alpha: 1.0),
        light: UIColor(red: 0.008, green: 0.518, blue: 0.780, alpha: 1.0)
    )
    static let purpleAccent = adaptive(
        dark: UIColor(red: 0.753, green: 0.518, blue: 0.988, alpha: 1.0),
        light: UIColor(red: 0.486, green: 0.227, blue: 0.929, alpha: 1.0)
    )
    static let dangerRed = Color(red: 0.973, green: 0.443, blue: 0.443)
    static let dangerText = adaptive(
        dark: UIColor(red: 0.988, green: 0.647, blue: 0.647, alpha: 1.0),
        light: UIColor(red: 0.725, green: 0.110, blue: 0.110, alpha: 1.0)
    )
    static let dangerFill = Color(red: 0.937, green: 0.267, blue: 0.267).opacity(0.16)
    static let dangerBorder = Color(red: 0.937, green: 0.267, blue: 0.267).opacity(0.42)
}

// MARK: - visionOS Spatial Glass Surfaces & Eye-Gaze Modifiers
extension View {
    @ViewBuilder
    func liquidGlassSurface<S: InsettableShape>(
        in shape: S,
        borderTint: Color? = nil,
        interactive: Bool = false
    ) -> some View {
        self
            .background {
                shape
                    .fill(.regularMaterial)
                    .overlay {
                        shape.strokeBorder(
                            borderTint?.opacity(0.55) ?? CinemaTheme.subtleBorder,
                            lineWidth: 1
                        )
                    }
            }
            .clipShape(shape)
            .hoverEffect(interactive ? .highlight : .automatic)
    }

    /// Luminous spatial glass card with subtle dark depth and optional verdict-tier specular rim.
    @ViewBuilder
    func cinemaCard(cornerRadius: CGFloat = 22, accentBorder: Color? = nil) -> some View {
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        self
            .background {
                shape
                    .fill(.thinMaterial)
                    .overlay(shape.fill(CinemaTheme.surface))
                    .overlay {
                        if let accentBorder {
                            shape.fill(
                                LinearGradient(
                                    colors: [
                                        accentBorder.opacity(0.14),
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
                    accentBorder?.opacity(0.48) ?? CinemaTheme.subtleBorder,
                    lineWidth: 1.0
                )
            }
            .clipShape(shape)
    }

    /// Pure spatial glass capsule pill with native eye-gaze feedback.
    @ViewBuilder
    func liquidGlassPill(borderTint: Color? = nil, interactive: Bool = true) -> some View {
        liquidGlassSurface(in: Capsule(), borderTint: borderTint, interactive: interactive)
    }

    /// Native visionOS eye-gaze 3D lift + crisp clipping for poster cards.
    @ViewBuilder
    func spatialPosterHover(cornerRadius: CGFloat = 18) -> some View {
        self
            .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
            .contentShape(.hoverEffect, RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
            .hoverEffect(.lift)
    }

    /// Sizes visionOS modal sheets generously so popups open full-sized with zero cramped scrolling.
    func spatialSheetSize(width: CGFloat = 780, height: CGFloat = 760) -> some View {
        self.frame(minWidth: width, idealWidth: width, minHeight: height, idealHeight: height)
    }

    /// Adaptive visionOS navigation bar title: native .navigationTitle() stays white in Light Mode,
    /// so placing an explicit CinemaTheme.textPrimary title in .principal guarantees crisp contrast in both modes.
    func spatialNavTitle(_ title: String) -> some View {
        self
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    Text(title)
                        .font(.headline.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .lineLimit(1)
                }
            }
    }
}

/// High-contrast adaptive segmented pill switcher for visionOS (replaces native .pickerStyle(.segmented),
/// which renders invisible white-on-white active labels when Light Mode is selected on visionOS).
struct SpatialSegmentedPicker<Option: Hashable>: View {
    let options: [(value: Option, label: String)]
    @Binding var selection: Option

    var body: some View {
        HStack(spacing: 4) {
            ForEach(Array(options.enumerated()), id: \.offset) { _, item in
                let isSelected = item.value == selection
                Button {
                    withAnimation(.easeInOut(duration: 0.2)) {
                        selection = item.value
                    }
                } label: {
                    Text(item.label)
                        .font(.subheadline.weight(isSelected ? .black : .semibold))
                        .foregroundStyle(isSelected ? .black : CinemaTheme.textPrimary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 9)
                        .padding(.horizontal, 12)
                        .background(isSelected ? CinemaTheme.gold : Color.clear, in: Capsule())
                }
                .buttonStyle(.plain)
                .contentShape(Capsule())
                .hoverEffect(.highlight)
            }
        }
        .padding(4)
        .background(CinemaTheme.subtleFill, in: Capsule())
        .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1))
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
        content()
    }
}

/// 1-Tap Dark / Light Mode toolbar toggle using native visionOS glass styling.
struct ScreeningDimToggleButton: View {
    @Environment(AppState.self) private var appState
    var compact: Bool = false

    private var isLight: Bool { appState.theme == .light }

    var body: some View {
        Button {
            withAnimation(.easeInOut(duration: 0.28)) {
                appState.toggleTheme()
            }
        } label: {
            if compact {
                Image(systemName: isLight ? "moon.fill" : "sun.max.fill")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(isLight ? CinemaTheme.textPrimary : CinemaTheme.gold)
            } else {
                Label(
                    isLight ? "Dark Mode" : "Light Mode",
                    systemImage: isLight ? "moon.fill" : "sun.max.fill"
                )
                .font(.caption.weight(.bold))
                .foregroundStyle(isLight ? CinemaTheme.textPrimary : CinemaTheme.gold)
            }
        }
        .accessibilityLabel(isLight ? "Switch to Dark Mode" : "Switch to Light Mode")
    }
}

/// Unified 1-tap Spatial Toolbar Menu (Account + Alerts + Diary & Wrapped + Theater Room Dim)
struct QuickActionsToolbarMenu: View {
    @Environment(AppState.self) private var appState
    var onOpenWrapped: (() -> Void)? = nil

    var body: some View {
        Menu {
            Button {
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
                withAnimation(.easeInOut(duration: 0.28)) {
                    appState.toggleTheme()
                }
            } label: {
                Label(
                    appState.theme == .light ? "Dark Mode" : "Light Mode",
                    systemImage: appState.theme == .light ? "moon.fill" : "sun.max.fill"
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
                        .offset(x: 4, y: -4)
                }
            }
        }
        .accessibilityLabel("Account & Quick Menu")
    }
}

/// Reusable Verified Member checkmark / pill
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
            .background(CinemaTheme.skyBadge.opacity(0.18), in: Capsule())
            .overlay(Capsule().strokeBorder(CinemaTheme.skyBadge.opacity(0.45), lineWidth: 0.8))
        } else {
            Image(systemName: "checkmark.seal.fill")
                .font(.system(size: size, weight: .semibold))
                .foregroundStyle(CinemaTheme.skyBadge)
                .accessibilityLabel("Verified Member")
        }
    }
}

/// Reusable Approved Critic star / pill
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
            .background(CinemaTheme.purpleAccent.opacity(0.18), in: Capsule())
            .overlay(Capsule().strokeBorder(CinemaTheme.purpleAccent.opacity(0.48), lineWidth: 0.8))
        } else {
            Image(systemName: "star.fill")
                .font(.system(size: size, weight: .semibold))
                .foregroundStyle(CinemaTheme.purpleAccent)
                .accessibilityLabel("Approved Critic")
        }
    }
}

@MainActor
enum Haptics {
    static func light() {}
    static func selection() {}
    static func success() {}
}
