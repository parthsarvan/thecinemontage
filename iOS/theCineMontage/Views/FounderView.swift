import SwiftUI

struct FounderView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 14) {
                    Label("BEHIND THECINEMONTAGE", systemImage: "film.stack")
                        .font(.caption2.weight(.heavy))
                        .foregroundStyle(CinemaTheme.gold)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .liquidGlassPill(borderTint: CinemaTheme.gold, interactive: false)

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
                                .foregroundStyle(.white)
                            Text("Founders & Creators of theCineMontage")
                                .font(.subheadline.weight(.medium))
                                .foregroundStyle(CinemaTheme.gold)
                        }
                    }

                    Text("theCineMontage was created out of a simple frustration: checking whether a movie or series is worth your evening shouldn't mean fighting pop-ups, auto-playing video ads, or juggling multiple review apps. It was built to feel like cinema itself—dark, calm, fast, and brutally honest about where a title deserves to be watched.")
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.84))
                        .lineSpacing(4)
                }
                .padding(20)
                .cinemaCard(cornerRadius: 22, accentBorder: CinemaTheme.gold)

                pillarCard(
                    icon: "rosette",
                    color: CinemaTheme.gold,
                    title: "The Founder's Cut",
                    body: "Every score is distilled onto our signature 21-point stepped scale (0 to 5) and translated into a clear watch verdict—from IMAX & Dolby must-sees to couch-night watches and hard passes."
                )

                pillarCard(
                    icon: "person.2.fill",
                    color: CinemaTheme.indigo,
                    title: "The Room",
                    body: "Members rate every movie and TV series on the exact same stepped scale inside The Room, standing right alongside The Founder's Cut."
                )

                pillarCard(
                    icon: "eye.slash.fill",
                    color: .green,
                    title: "Zero Ads. Forever Clean.",
                    body: "No ad banners, no cross-app trackers, no clutter—just real posters, cast headshots, box office facts, and honest verdicts."
                )

                Text("Movie & TV metadata and posters provided by TMDB.")
                    .font(.caption2)
                    .foregroundStyle(.white.opacity(0.45))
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
                .foregroundStyle(.white)
            Text(body)
                .font(.footnote)
                .foregroundStyle(.white.opacity(0.75))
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
