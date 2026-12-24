import SwiftUI

struct AccountView: View {
    @Environment(AppState.self) private var appState

    @State private var account: AccountDetailsDTO?
    @State private var isLoading = false

    @State private var displayName = ""
    @State private var nameFeedback: String?
    @State private var nameError: String?

    @State private var currentPassword = ""
    @State private var newPassword = ""
    @State private var passFeedback: String?
    @State private var passError: String?

    @State private var deletePassword = ""
    @State private var deleteConfirm = ""
    @State private var deleteError: String?
    @State private var isDeleting = false
    @State private var showDeletedAlert = false
    @State private var showSignOutConfirmation = false

    @State private var selectedWatchlistTitle: PublicTitleDTO?

    var body: some View {
        NavigationStack {
            ZStack {
                CinemaTheme.background.ignoresSafeArea()

                if appState.user == nil {
                    guestAccountView
                } else {
                    signedInAccountView
                }
            }
            .navigationTitle("Account")
            .navigationDestination(item: $selectedWatchlistTitle) { title in
                TitleDetailView(initialTitle: title)
            }
            .alert("Account Deleted", isPresented: $showDeletedAlert) {
                Button("OK", role: .cancel) {}
            } message: {
                Text("Your account, watchlist, and all reviews in The Room have been permanently removed.")
            }
            .alert("Sign Out?", isPresented: $showSignOutConfirmation) {
                Button("Cancel", role: .cancel) {}
                Button("Sign Out", role: .destructive) {
                    Haptics.light()
                    appState.signOut()
                }
            } message: {
                Text("You'll need to sign back in to manage your Watchlist, Notify Me alerts, or rate titles in The Room.")
            }
        }
        .task(id: appState.user?.userId) {
            if appState.user != nil {
                await loadAccount()
            } else {
                account = nil
            }
        }
    }

    private var guestAccountView: some View {
        ScrollView {
            VStack(spacing: 22) {
                VStack(spacing: 12) {
                    Image(systemName: "person.crop.circle.badge.plus")
                        .font(.system(size: 52))
                        .foregroundStyle(CinemaTheme.gold)
                    Text("Your theCineMontage Account")
                        .font(.title2.weight(.black))
                        .foregroundStyle(.white)
                    Text("Sign in or create a free account to build your Watchlist, rate titles in The Room, and manage your data.")
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.65))
                        .multilineTextAlignment(.center)

                    HStack(spacing: 12) {
                        Button("Create Account") {
                            appState.presentAuth(.register)
                        }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.black)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 13)
                        .background(CinemaTheme.gold, in: Capsule())

                        Button("Sign In") {
                            appState.presentAuth(.login)
                        }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 13)
                        .liquidGlassPill(interactive: true)
                    }
                    .buttonStyle(.plain)
                    .padding(.top, 4)
                }
                .padding(22)
                .cinemaCard(cornerRadius: 22)

                infoLinksCard
            }
            .padding(20)
        }
    }

    private var signedInAccountView: some View {
        ScrollView {
            VStack(spacing: 20) {
                // Profile Card
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 14) {
                        Text(String((appState.user?.name ?? "CM").prefix(2)).uppercased())
                            .font(.headline.weight(.black))
                            .foregroundStyle(.black)
                            .frame(width: 50, height: 50)
                            .background(CinemaTheme.gold, in: Circle())

                        VStack(alignment: .leading, spacing: 3) {
                            Text(appState.user?.name ?? "")
                                .font(.headline.weight(.bold))
                                .foregroundStyle(.white)
                            Text(appState.user?.email ?? "")
                                .font(.caption)
                                .foregroundStyle(.white.opacity(0.6))
                        }
                        Spacer()
                        Button {
                            Haptics.light()
                            showSignOutConfirmation = true
                        } label: {
                            HStack(spacing: 5) {
                                Image(systemName: "rectangle.portrait.and.arrow.right")
                                    .font(.caption.weight(.bold))
                                Text("Sign Out")
                                    .font(.caption.weight(.bold))
                            }
                            .foregroundStyle(.white.opacity(0.92))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(Color.red.opacity(0.16), in: Capsule())
                            .overlay(Capsule().strokeBorder(Color.red.opacity(0.4), lineWidth: 0.9))
                        }
                        .buttonStyle(.plain)
                    }

                    Divider().overlay(Color.white.opacity(0.1))

                    HStack(spacing: 10) {
                        TextField("Display Name", text: $displayName)
                            .foregroundStyle(.white)
                            .padding(11)
                            .background(CinemaTheme.background, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        Button("Save") {
                            Task { await updateName() }
                        }
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.black)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 11)
                        .background(Color.white, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .buttonStyle(.plain)
                    }
                    if let nameFeedback {
                        Text(nameFeedback).font(.caption).foregroundStyle(.green)
                    }
                    if let nameError {
                        Text(nameError).font(.caption).foregroundStyle(.red)
                    }

                    // Quick Links: My Public Profile + Watch Diary & Wrapped
                    HStack(spacing: 10) {
                        if let uid = appState.user?.userId {
                            NavigationLink {
                                MemberProfileView(memberId: uid)
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: "person.2.fill")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(CinemaTheme.gold)
                                    Text("Profile & Followers")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(.white)
                                }
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                                        .strokeBorder(CinemaTheme.gold.opacity(0.3), lineWidth: 0.8)
                                )
                            }
                            .buttonStyle(.plain)
                        }

                        NavigationLink {
                            WrappedView()
                        } label: {
                            HStack(spacing: 6) {
                                Image(systemName: "book.pages.fill")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(CinemaTheme.gold)
                                Text("Diary & Wrapped")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(.white)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(CinemaTheme.indigo.opacity(0.16), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(CinemaTheme.indigo.opacity(0.4), lineWidth: 0.8)
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(18)
                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                )

                // My Watchlist
                VStack(alignment: .leading, spacing: 12) {
                    Label("My Watchlist (\(appState.watchlistTitles.count))", systemImage: "bookmark.fill")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.white)

                    if appState.watchlistTitles.isEmpty {
                        Text("Tap Add to Watchlist on any movie or TV series to save it here.")
                            .font(.caption)
                            .foregroundStyle(.white.opacity(0.55))
                    } else {
                        ForEach(appState.watchlistTitles) { item in
                            HStack(spacing: 12) {
                                CachedAsyncImage(urlString: item.posterUrl) {
                                    RoundedRectangle(cornerRadius: 8).fill(CinemaTheme.elevated)
                                }
                                .frame(width: 44, height: 66)
                                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))

                                VStack(alignment: .leading, spacing: 3) {
                                    Text(item.title)
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(.white)
                                        .lineLimit(1)
                                    Text("\(item.type.displayName) • \(item.formattedReleaseBadge)")
                                        .font(.caption2)
                                        .foregroundStyle(.white.opacity(0.55))
                                    if item.isUpcomingRelease {
                                        Text("Coming Soon • \(item.countdownBadge)")
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(CinemaTheme.gold)
                                    } else {
                                        Text("\(CineScoring.format(item.foundersCutScore)) / 5 • \(item.foundersCutVerdict.shortTag)")
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(item.foundersCutVerdict.tier.accentColor)
                                    }
                                }
                                .contentShape(Rectangle())
                                .onTapGesture {
                                    selectedWatchlistTitle = item
                                }

                                Spacer()

                                Button {
                                    Task { _ = await appState.toggleWatchlist(for: item) }
                                } label: {
                                    Image(systemName: "xmark")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(.white.opacity(0.6))
                                        .padding(8)
                                        .background(Color.white.opacity(0.08), in: Circle())
                                }
                                .buttonStyle(.plain)
                            }
                            .padding(10)
                            .background(CinemaTheme.background, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        }
                    }
                }
                .padding(18)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                )

                // Change Password
                VStack(alignment: .leading, spacing: 12) {
                    Label("Change Password", systemImage: "key.fill")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.white)

                    SecureField("Current Password", text: $currentPassword)
                        .foregroundStyle(.white)
                        .padding(11)
                        .background(CinemaTheme.background, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                    SecureField("New Password (min 6 chars)", text: $newPassword)
                        .foregroundStyle(.white)
                        .padding(11)
                        .background(CinemaTheme.background, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                    if let passFeedback { Text(passFeedback).font(.caption).foregroundStyle(.green) }
                    if let passError { Text(passError).font(.caption).foregroundStyle(.red) }

                    Button("Update Password") {
                        Task { await updatePassword() }
                    }
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 10)
                    .liquidGlassPill(interactive: true)
                    .buttonStyle(.plain)
                }
                .padding(18)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                )

                // Blocked Users Management
                VStack(alignment: .leading, spacing: 12) {
                    Label("Blocked Users (\(appState.blockedUsers.count))", systemImage: "hand.raised.slash.fill")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.white)

                    if appState.blockedUsers.isEmpty {
                        Text("You haven't blocked anyone. You can block a user from their profile or any Room review.")
                            .font(.caption)
                            .foregroundStyle(.white.opacity(0.55))
                    } else {
                        ForEach(appState.blockedUsers) { blocked in
                            HStack(spacing: 12) {
                                Text(String(blocked.name.prefix(2)).uppercased())
                                    .font(.caption.weight(.black))
                                    .foregroundStyle(.white)
                                    .frame(width: 34, height: 34)
                                    .background(Color.red.opacity(0.28), in: Circle())

                                Text(blocked.name)
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(.white)

                                Spacer()

                                Button("Unblock") {
                                    Haptics.light()
                                    Task { _ = await appState.unblockUser(memberId: blocked.id) }
                                }
                                .font(.caption.weight(.bold))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 6)
                                .background(Color.white.opacity(0.12), in: Capsule())
                                .buttonStyle(.plain)
                            }
                            .padding(10)
                            .background(CinemaTheme.background, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        }
                    }
                }
                .padding(18)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                )

                // About Founder & Privacy Links
                infoLinksCard

                // Danger Zone: Permanent Account Deletion (App Store 5.1.1(v))
                VStack(alignment: .leading, spacing: 12) {
                    Label("Delete Account Permanently", systemImage: "exclamationmark.triangle.fill")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.red)

                    Text("Permanently deletes your profile, credentials, Watchlist, Watch Diary, and all \(account?.reviewCount ?? 0) of your reviews in The Room. This cannot be undone.")
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.72))

                    if !(account?.isOAuthUser ?? false) {
                        SecureField("Enter your password", text: $deletePassword)
                            .foregroundStyle(.white)
                            .padding(11)
                            .background(CinemaTheme.background, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    } else {
                        Text("Signed in via Apple or Google — just type DELETE below to confirm.")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(CinemaTheme.gold)
                    }

                    TextField("Type DELETE to confirm", text: $deleteConfirm)
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                        .foregroundStyle(.white)
                        .padding(11)
                        .background(CinemaTheme.background, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                    if let deleteError {
                        Text(deleteError).font(.caption.weight(.semibold)).foregroundStyle(.red)
                    }

                    Button {
                        Task { await deleteAccount() }
                    } label: {
                        HStack(spacing: 6) {
                            if isDeleting { ProgressView().tint(.white) }
                            Image(systemName: "trash.fill")
                            Text("Permanently Delete My Account")
                                .font(.subheadline.weight(.bold))
                        }
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(Color.red.opacity(deleteConfirm.uppercased() == "DELETE" ? 0.9 : 0.35), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                    .disabled(isDeleting || deleteConfirm.trimmingCharacters(in: .whitespaces).uppercased() != "DELETE")
                    .buttonStyle(.plain)
                }
                .padding(18)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.red.opacity(0.08), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .strokeBorder(Color.red.opacity(0.32), lineWidth: 1)
                )
            }
            .padding(16)
            .padding(.bottom, 30)
        }
        .refreshable {
            await loadAccount()
            await appState.refreshUserLibrary()
        }
    }

    private var infoLinksCard: some View {
        VStack(spacing: 0) {
            NavigationLink {
                WhyCineMontageView()
            } label: {
                HStack {
                    Label("Why CineMontage — Compare Platforms", systemImage: "crown.fill")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.gold)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.gold.opacity(0.65))
                }
                .padding(16)
            }

            Divider().overlay(Color.white.opacity(0.08))

            NavigationLink {
                FounderView()
            } label: {
                HStack {
                    Label("About the Founders — The Sarvan Brothers", systemImage: "film.stack")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.white)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white.opacity(0.4))
                }
                .padding(16)
            }

            Divider().overlay(Color.white.opacity(0.08))

            NavigationLink {
                PrivacyPolicyView()
            } label: {
                HStack {
                    Label("Privacy Policy", systemImage: "hand.raised.fill")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.white)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white.opacity(0.4))
                }
                .padding(16)
            }
        }
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }

    private func loadAccount() async {
        isLoading = true
        defer { isLoading = false }
        do {
            let acc = try await APIClient.shared.fetchAccount()
            self.account = acc
            self.displayName = acc.name
        } catch {
            // ignore transient errors
        }
    }

    private func updateName() async {
        nameError = nil
        nameFeedback = nil
        do {
            let updated = try await APIClient.shared.updateDisplayName(displayName)
            appState.user = updated
            nameFeedback = "Display name updated."
            Haptics.success()
        } catch {
            nameError = error.localizedDescription
        }
    }

    private func updatePassword() async {
        passError = nil
        passFeedback = nil
        do {
            try await APIClient.shared.changePassword(
                currentPassword: currentPassword,
                newPassword: newPassword
            )
            currentPassword = ""
            newPassword = ""
            passFeedback = "Password updated successfully."
            Haptics.success()
        } catch {
            passError = error.localizedDescription
        }
    }

    private func deleteAccount() async {
        isDeleting = true
        deleteError = nil
        defer { isDeleting = false }
        do {
            try await APIClient.shared.deleteAccount(
                password: deletePassword,
                confirmation: deleteConfirm
            )
            deletePassword = ""
            deleteConfirm = ""
            appState.signOut()
            showDeletedAlert = true
        } catch {
            deleteError = error.localizedDescription
        }
    }
}
