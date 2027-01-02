import SwiftUI

struct PrivacyPolicyView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 6) {
                    Label("PRIVACY POLICY", systemImage: "shield.checkered")
                        .font(.caption2.weight(.heavy))
                        .foregroundStyle(CinemaTheme.goldText)
                    Text("Your Privacy on theCineMontage")
                        .font(.title2.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("Applies to theCineMontage Web & iOS App • Zero Ads & Zero Trackers")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textMuted)
                }

                section(
                    "1. Information We Collect",
                    "You can browse theCineMontage, read The Founder's Cut, and read reviews in The Room as a guest without sharing personal data. If you create an account, we store only your display name, email address, securely hashed password, your Watchlist, and the reviews you publish in The Room."
                )

                section(
                    "2. Zero Ads & Zero Tracking",
                    "We never serve third-party ads, never collect advertising identifiers (IDFA), never sell your data, and never track you across other apps or websites."
                )

                section(
                    "3. Permanent Account Deletion",
                    "You can permanently delete your entire account directly inside the Account tab at any time. Deleting your account immediately removes your profile, sign-in credentials, Watchlist, and all reviews from our servers."
                )

                section(
                    "4. Content Ownership & Zero AI Training",
                    "Members and Approved Critics retain 100% copyright and ownership of their reviews. We never republish full external articles, honor instant permanent removal with zero retention, and never use member or critic reviews to train, fine-tune, or feed AI models."
                )

                section(
                    "5. Security & Storage",
                    "Your iOS session token is stored securely in the Apple Keychain, passwords are salted and hashed with bcrypt, and all API communication uses HTTPS."
                )

                section(
                    "6. Contact",
                    "Questions, publisher feed requests, or data requests: parth.sarvan@icloud.com"
                )

                if let url = URL(string: "https://thecinemontage.com/privacy") {
                    Link(destination: url) {
                        Label("View Full Policy on thecinemontage.com", systemImage: "safari")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(CinemaTheme.goldText)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 13)
                            .cinemaCard(cornerRadius: 14, accentBorder: CinemaTheme.goldText)
                    }
                }
            }
            .padding(18)
        }
        .background(CinemaTheme.background.ignoresSafeArea())
        .navigationTitle("Privacy Policy")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func section(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.subheadline.weight(.heavy))
                .foregroundStyle(CinemaTheme.textPrimary)
            Text(text)
                .font(.footnote)
                .foregroundStyle(CinemaTheme.textSecondary)
                .lineSpacing(3)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }
}
