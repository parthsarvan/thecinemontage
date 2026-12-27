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

                    HStack(spacing: 14) {
                        Text("SB")
                            .font(.title2.weight(.black))
                            .foregroundStyle(.black)
                            .frame(width: 58, height: 58)
                            .background(
                                LinearGradient(
                                    colors: [CinemaTheme.gold, Color.orange],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                ),
                                in: RoundedRectangle(cornerRadius: 16, style: .continuous)
                            )

                        VStack(alignment: .leading, spacing: 3) {
                            Text("The Sarvan Brothers")
                                .font(.title2.weight(.black))
                                .foregroundStyle(CinemaTheme.textPrimary)
                            Text("Founders & Creators of theCineMontage")
                                .font(.subheadline.weight(.medium))
                                .foregroundStyle(CinemaTheme.goldText)
                        }
                    }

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
        .navigationTitle("The Founders")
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
