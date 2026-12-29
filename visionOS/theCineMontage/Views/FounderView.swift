import SwiftUI

struct FounderView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 14) {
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
                        .frame(maxWidth: 420)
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
                    .frame(maxWidth: 420)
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

                Text("Movie & TV metadata and posters provided by TMDB.")
                    .font(.caption2)
                    .foregroundStyle(CinemaTheme.textMuted)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.top, 8)
            }
            .padding(18)
        }
        .background(CinemaTheme.background.ignoresSafeArea())
        .spatialNavTitle("The Founders")
        .navigationBarTitleDisplayMode(.inline)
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
