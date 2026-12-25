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
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    ThemeToggleToolbarButton()
                }
            }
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
                        .foregroundStyle(CinemaTheme.goldText)
                    Text("Your theCineMontage Account")
                        .font(.title2.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Text("Sign in or create a free account to build your Watchlist, rate titles in The Room, and manage your data.")
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textSecondary)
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
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 13)
                        .liquidGlassPill(interactive: true)
                    }
                    .buttonStyle(.plain)
                    .padding(.top, 4)
                }
                .padding(22)
                .cinemaCard(cornerRadius: 22)

                appearanceCard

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
                                .foregroundStyle(CinemaTheme.textPrimary)
                            Text(appState.user?.email ?? "")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textMuted)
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
                            .foregroundStyle(CinemaTheme.dangerText)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(CinemaTheme.dangerFill, in: Capsule())
                            .overlay(Capsule().strokeBorder(CinemaTheme.dangerBorder, lineWidth: 0.9))
                        }
                        .buttonStyle(.plain)
                    }

                    Divider().overlay(CinemaTheme.subtleBorder)

                    HStack(spacing: 10) {
                        TextField("Display Name", text: $displayName)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(11)
                            .background(CinemaTheme.inputFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        Button("Save") {
                            Task { await updateName() }
                        }
                        .font(.caption.weight(.bold))
                        .foregroundStyle(appState.theme == .light ? .white : .black)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 11)
                        .background(appState.theme == .light ? CinemaTheme.textPrimary : Color.white, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .buttonStyle(.plain)
                    }
                    if let nameFeedback {
                        Text(nameFeedback).font(.caption).foregroundStyle(CinemaTheme.emeraldText)
                    }
                    if let nameError {
                        Text(nameError).font(.caption).foregroundStyle(CinemaTheme.dangerRed)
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
                                        .foregroundStyle(CinemaTheme.goldText)
                                    Text("Profile & Followers")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                }
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .background(CinemaTheme.subtleFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                                        .strokeBorder(CinemaTheme.goldText.opacity(0.32), lineWidth: 0.8)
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
                                    .foregroundStyle(CinemaTheme.goldText)
                                Text("Diary & Wrapped")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(CinemaTheme.indigo.opacity(0.14), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(CinemaTheme.indigo.opacity(0.38), lineWidth: 0.8)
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

                // Appearance (Dark Default / Optional Cool Slate Light)
                appearanceCard

                // My Watchlist
                VStack(alignment: .leading, spacing: 12) {
                    Label("My Watchlist (\(appState.watchlistTitles.count))", systemImage: "bookmark.fill")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)

                    if appState.watchlistTitles.isEmpty {
                        Text("Tap Add to Watchlist on any movie or TV series to save it here.")
                            .font(.caption)
                            .foregroundStyle(CinemaTheme.textMuted)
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
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                        .lineLimit(1)
                                    Text("\(item.type.displayName) • \(item.formattedReleaseBadge)")
                                        .font(.caption2)
                                        .foregroundStyle(CinemaTheme.textMuted)
                                    if item.isUpcomingRelease {
                                        Text("Coming Soon • \(item.countdownBadge)")
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(CinemaTheme.goldText)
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
                                        .foregroundStyle(CinemaTheme.textSecondary)
                                        .padding(8)
                                        .background(CinemaTheme.subtleFill, in: Circle())
                                }
                                .buttonStyle(.plain)
                            }
                            .padding(10)
                            .background(CinemaTheme.elevated, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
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
                        .foregroundStyle(CinemaTheme.textPrimary)

                    SecureField("Current Password", text: $currentPassword)
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .padding(11)
                        .background(CinemaTheme.inputFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                    SecureField("New Password (min 6 chars)", text: $newPassword)
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .padding(11)
                        .background(CinemaTheme.inputFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                    if let passFeedback { Text(passFeedback).font(.caption).foregroundStyle(CinemaTheme.emeraldText) }
                    if let passError { Text(passError).font(.caption).foregroundStyle(CinemaTheme.dangerRed) }

                    Button("Update Password") {
                        Task { await updatePassword() }
                    }
                    .font(.caption.weight(.bold))
                    .foregroundStyle(CinemaTheme.textPrimary)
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
                        .foregroundStyle(CinemaTheme.textPrimary)

                    if appState.blockedUsers.isEmpty {
                        Text("You haven't blocked anyone. You can block a user from their profile or any Room review.")
                            .font(.caption)
                            .foregroundStyle(CinemaTheme.textMuted)
                    } else {
                        ForEach(appState.blockedUsers) { blocked in
                            HStack(spacing: 12) {
                                Text(String(blocked.name.prefix(2)).uppercased())
                                    .font(.caption.weight(.black))
                                    .foregroundStyle(CinemaTheme.dangerText)
                                    .frame(width: 34, height: 34)
                                    .background(CinemaTheme.dangerFill, in: Circle())

                                Text(blocked.name)
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.textPrimary)

                                Spacer()

                                Button("Unblock") {
                                    Haptics.light()
                                    Task { _ = await appState.unblockUser(memberId: blocked.id) }
                                }
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 6)
                                .background(CinemaTheme.subtleFill, in: Capsule())
                                .buttonStyle(.plain)
                            }
                            .padding(10)
                            .background(CinemaTheme.elevated, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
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
                        .foregroundStyle(CinemaTheme.dangerRed)

                    Text("Permanently deletes your profile, credentials, Watchlist, Watch Diary, and all \(account?.reviewCount ?? 0) of your reviews in The Room. This cannot be undone.")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.dangerText)

                    if !(account?.isOAuthUser ?? false) {
                        SecureField("Enter your password", text: $deletePassword)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(11)
                            .background(CinemaTheme.inputFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    } else {
                        Text("Signed in via Apple or Google — just type DELETE below to confirm.")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(CinemaTheme.goldText)
                    }

                    TextField("Type DELETE to confirm", text: $deleteConfirm)
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .padding(11)
                        .background(CinemaTheme.inputFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                    if let deleteError {
                        Text(deleteError).font(.caption.weight(.semibold)).foregroundStyle(CinemaTheme.dangerRed)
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
                        .background(
                            Color(red: 0.863, green: 0.149, blue: 0.149).opacity(deleteConfirm.uppercased() == "DELETE" ? 1.0 : 0.45),
                            in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                        )
                    }
                    .disabled(isDeleting || deleteConfirm.trimmingCharacters(in: .whitespaces).uppercased() != "DELETE")
                    .buttonStyle(.plain)
                }
                .padding(18)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(CinemaTheme.dangerFill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .strokeBorder(CinemaTheme.dangerBorder, lineWidth: 1)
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

    private var appearanceCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Appearance", systemImage: appState.theme == .light ? "sun.max.fill" : "moon.stars.fill")
                    .font(.headline.weight(.bold))
                    .foregroundStyle(CinemaTheme.textPrimary)
                Spacer()
                Text(appState.theme == .dark ? "Dark (Default)" : "Cool Slate Light")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(CinemaTheme.textMuted)
            }

            HStack(spacing: 10) {
                ForEach(AppTheme.allCases) { option in
                    let isSelected = appState.theme == option
                    Button {
                        Haptics.selection()
                        withAnimation(.easeInOut(duration: 0.2)) {
                            appState.setTheme(option)
                        }
                    } label: {
                        HStack(spacing: 7) {
                            Image(systemName: option == .dark ? "moon.fill" : "sun.max.fill")
                                .font(.caption.weight(.bold))
                            Text(option == .dark ? "Dark Mode" : "Light Mode")
                                .font(.subheadline.weight(.bold))
                        }
                        .foregroundStyle(
                            isSelected
                                ? (option == .dark ? Color.black : Color.white)
                                : CinemaTheme.textPrimary
                        )
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(
                            isSelected
                                ? (option == .dark ? CinemaTheme.gold : CinemaTheme.indigo)
                                : CinemaTheme.elevated,
                            in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .strokeBorder(
                                    isSelected ? Color.clear : CinemaTheme.subtleBorder,
                                    lineWidth: 1
                                )
                        )
                    }
                    .buttonStyle(.plain)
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
    }

    private var infoLinksCard: some View {
        VStack(spacing: 0) {
            NavigationLink {
                WhyCineMontageView()
            } label: {
                HStack {
                    Label("Why CineMontage — Compare Platforms", systemImage: "crown.fill")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.goldText)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.goldText.opacity(0.65))
                }
                .padding(16)
            }

            Divider().overlay(CinemaTheme.subtleBorder)

            NavigationLink {
                FounderView()
            } label: {
                HStack {
                    Label("About the Founders — The Sarvan Brothers", systemImage: "film.stack")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.textMuted)
                }
                .padding(16)
            }

            Divider().overlay(CinemaTheme.subtleBorder)

            NavigationLink {
                PrivacyPolicyView()
            } label: {
                HStack {
                    Label("Privacy Policy", systemImage: "hand.raised.fill")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.textMuted)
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
