import SwiftUI

struct FounderView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 16) {
                    Label("BEHIND THECINEMONTAGE", systemImage: "film.stack")
                        .font(.caption2.weight(.heavy))
                        .foregroundStyle(CinemaTheme.goldText)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .liquidGlassPill(borderTint: CinemaTheme.goldText, interactive: false)

                    // Large Cinema-Framed Founders Portrait (synced live from thecinemontage.com)
                    ZStack(alignment: .bottomLeading) {
                        CachedAsyncImage(
                            urlString: "https://thecinemontage.com/images/founders-sarvan-brothers.jpg",
                            maxPixelSize: 1200
                        ) {
                            Rectangle()
                                .fill(CinemaTheme.heroSurface)
                                .overlay(
                                    Text("SB")
                                        .font(.largeTitle.weight(.black))
                                        .foregroundStyle(CinemaTheme.gold)
                                )
                        }
                        .aspectRatio(3.0 / 4.0, contentMode: .fill)
                        .frame(maxWidth: .infinity)
                        .clipped()

                        LinearGradient(
                            colors: [.clear, Color.black.opacity(0.45), Color.black.opacity(0.86)],
                            startPoint: .center,
                            endPoint: .bottom
                        )

                        VStack(alignment: .leading, spacing: 2) {
                            Text("The Sarvan Brothers")
                                .font(.title2.weight(.black))
                                .foregroundStyle(.white)
                            Text("Parth & Raj Sarvan · Founders & Creators")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(CinemaTheme.gold)
                        }
                        .padding(16)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 18, style: .continuous)
                            .strokeBorder(CinemaTheme.gold.opacity(0.35), lineWidth: 1)
                    )

                    Text("theCineMontage was born from a simple frustration: deciding what to watch shouldn't mean dodging pop-ups, auto-playing video ads, or bouncing between multiple review apps. We built it to feel like cinema itself — calm, fast, and brutally honest about where a movie or series deserves to be watched.")
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .lineSpacing(4)
                }
                .padding(20)
                .cinemaCard(cornerRadius: 22, accentBorder: CinemaTheme.goldText)

                pillarCard(
                    icon: "rosette",
                    color: CinemaTheme.goldText,
                    title: "The Founder's Cut",
                    body: "Every score is distilled onto our signature 21-point stepped scale (0 to 5) and translated into a clear watch verdict—from IMAX & Dolby must-sees to couch-night watches and hard passes."
                )

                pillarCard(
                    icon: "star.fill",
                    color: CinemaTheme.purpleAccent,
                    title: "Approved Critics",
                    body: "Independent film and TV critics vetted by merit power a dedicated Critics Score on every movie and TV season — completely isolated from audience review-bombing and unlocked early for press screenings."
                )

                pillarCard(
                    icon: "person.2.fill",
                    color: CinemaTheme.indigo,
                    title: "The Room",
                    body: "Members rate every movie and TV season on the exact same stepped scale inside The Room, standing alongside The Founder's Cut and Approved Critics."
                )

                pillarCard(
                    icon: "eye.slash.fill",
                    color: CinemaTheme.emeraldText,
                    title: "Zero Ads. Forever Clean.",
                    body: "No ad banners, no cross-app trackers, no clutter—just real posters, cast headshots, box office facts, and honest verdicts."
                )

                // Follow Us — 5 Official Social Accounts
                VStack(alignment: .leading, spacing: 10) {
                    Label("FOLLOW THECINEMONTAGE", systemImage: "megaphone.fill")
                        .font(.caption2.weight(.black))
                        .foregroundStyle(CinemaTheme.goldText)

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            socialLinkChip(label: "X", url: "https://x.com/thecinemontage")
                            socialLinkChip(label: "Bluesky", url: "https://bsky.app/profile/thecinemontage.com")
                            socialLinkChip(label: "Instagram", url: "https://www.instagram.com/thecinemontage")
                            socialLinkChip(label: "Threads", url: "https://www.threads.com/@thecinemontage")
                            socialLinkChip(label: "Facebook", url: "https://www.facebook.com/theCineMontage")
                        }
                    }
                }
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                )

                Text("Catalog metadata, posters & streaming availability sourced via TMDB, JustWatch, OMDb & MDBList. This product uses the TMDB API but is not endorsed or certified by TMDB.")
                    .font(.caption2)
                    .foregroundStyle(CinemaTheme.textMuted)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.top, 8)
            }
            .padding(18)
        }
        .background(CinemaTheme.background.ignoresSafeArea())
        .navigationTitle("The Founders")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func socialLinkChip(label: String, url: String) -> some View {
        Group {
            if let dest = URL(string: url) {
                Link(destination: dest) {
                    HStack(spacing: 5) {
                        Text(label)
                            .font(.caption.weight(.bold))
                        Image(systemName: "arrow.up.right")
                            .font(.system(size: 9.5, weight: .bold))
                    }
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(CinemaTheme.subtleFill, in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.9))
                }
            }
        }
    }

    private func pillarCard(icon: String, color: Color, title: String, body: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Image(systemName: icon)
                .font(.title3)
                .foregroundStyle(color)
            Text(title)
                .font(.headline.weight(.bold))
                .foregroundStyle(CinemaTheme.textPrimary)
            Text(body)
                .font(.footnote)
                .foregroundStyle(CinemaTheme.textSecondary)
                .lineSpacing(3)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }
}
