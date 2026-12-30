import SwiftUI

/// Reusable user/critic avatar that displays an uploaded profile photo (`avatarURL`)
/// or falls back cleanly to a 2-letter gradient initials circle/rounded badge.
struct UserAvatarView: View {
    let name: String
    let avatarURL: String?
    var size: CGFloat = 40
    var cornerRadius: CGFloat? = nil // nil = Circle
    var isCritic: Bool = false
    var ringColor: Color = Color.white.opacity(0.18)

    private var initials: String {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        return String(trimmed.prefix(2)).uppercased().isEmpty ? "M" : String(trimmed.prefix(2)).uppercased()
    }

    private var gradientColors: [Color] {
        isCritic
            ? [Color.purple, CinemaTheme.indigo]
            : [CinemaTheme.indigo, Color.purple]
    }

    var body: some View {
        Group {
            if let avatarURL, !avatarURL.isEmpty {
                CachedAsyncImage(urlString: avatarURL, maxPixelSize: max(120, Int((size * 3).rounded()))) {
                    initialsPlaceholder
                }
            } else {
                initialsPlaceholder
            }
        }
        .frame(width: size, height: size)
        .clipShape(avatarShape)
        .overlay(
            avatarShape.strokeBorder(ringColor, lineWidth: 1.2)
        )
    }

    private var avatarShape: RoundedRectangle {
        RoundedRectangle(cornerRadius: cornerRadius ?? (size / 2), style: .continuous)
    }

    private var initialsPlaceholder: some View {
        LinearGradient(
            colors: gradientColors,
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
        .overlay(
            Text(initials)
                .font(.system(size: max(10, size * 0.34), weight: .black))
                .foregroundStyle(.white)
        )
    }
}
