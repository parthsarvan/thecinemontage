import SwiftUI
import PhotosUI

struct AccountView: View {
    var onDismiss: (() -> Void)? = nil

    @Environment(AppState.self) private var appState
    @Environment(\.openURL) private var openURL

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

    // Email Verification OTP (v1.5)
    @State private var verifyCodeSent = false
    @State private var verifyCodeInput = ""
    @State private var isSendingCode = false
    @State private var isConfirmingCode = false
    @State private var verifyCooldown = 0
    @State private var verifyFeedback: String?
    @State private var verifyError: String?
    @State private var cooldownTask: Task<Void, Never>?

    // Approved Critics Application (v1.5)
    @State private var criticApp: CriticApplicationDTO?
    @State private var criticPubName = ""
    @State private var criticPlatforms = ""
    @State private var criticLinks = ""
    @State private var criticBio = ""
    @State private var isSubmittingCritic = false
    @State private var showCriticForm = false
    @State private var criticFeedback: String?
    @State private var criticError: String?
    @State private var showCodeOfConduct = false
    @State private var showLocalAuthSheet = false

    // Approved Critic Public Bio & Official Profile Links
    @State private var publicCriticBioDraft = ""
    @State private var isSavingCriticBio = false
    @State private var criticBioFeedback: String?
    @State private var criticBioError: String?
    @State private var pendingLinksInput = ""
    @State private var isSubmittingLinks = false
    @State private var isCancellingLinks = false
    @State private var criticLinksFeedback: String?
    @State private var criticLinksError: String?

    // Profile Photo Upload (v1.6)
    @State private var selectedPhotoItem: PhotosPickerItem?
    @State private var isUploadingAvatar = false
    @State private var avatarFeedback: String?
    @State private var avatarError: String?

    private var currentAvatarURL: String? {
        account?.resolvedAvatarURL ?? appState.user?.resolvedAvatarURL
    }

    private var isVerifiedMember: Bool {
        account?.isVerifiedMember ?? appState.user?.isVerifiedMember ?? false
    }

    private var isApprovedCritic: Bool {
        account?.isApprovedCritic ?? appState.user?.isApprovedCritic ?? false
    }

    private var criticPublicationName: String? {
        account?.criticPublication ?? appState.user?.criticPublication
    }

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
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if let onDismiss {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Done") { onDismiss() }
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                    }
                } else {
                    ToolbarItem(placement: .topBarTrailing) {
                        QuickActionsToolbarMenu()
                    }
                }
            }
            .sheet(isPresented: $showCodeOfConduct) {
                CriticsCodeOfConductSheet()
            }
            .sheet(isPresented: $showLocalAuthSheet) {
                AuthSheetView()
            }
            .onChange(of: selectedPhotoItem) { _, newItem in
                guard let newItem else { return }
                Task { await handlePhotoSelection(newItem) }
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
                            Haptics.light()
                            appState.authSheetInitialMode = .register
                            showLocalAuthSheet = true
                        }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.black)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 13)
                        .background(CinemaTheme.gold, in: Capsule())

                        Button("Sign In") {
                            Haptics.light()
                            appState.authSheetInitialMode = .login
                            showLocalAuthSheet = true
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
                let avatarDisplayName = appState.user?.name ?? "CM"
                let avatarImageURL = currentAvatarURL
                let avatarIsCritic = isApprovedCritic
                let avatarUploading = isUploadingAvatar

                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 14) {
                        PhotosPicker(selection: $selectedPhotoItem, matching: .images) {
                            ZStack(alignment: .bottomTrailing) {
                                UserAvatarView(
                                    name: avatarDisplayName,
                                    avatarURL: avatarImageURL,
                                    size: 56,
                                    isCritic: avatarIsCritic,
                                    ringColor: avatarIsCritic ? CinemaTheme.purpleAccent.opacity(0.6) : CinemaTheme.gold.opacity(0.5)
                                )
                                if avatarUploading {
                                    Circle()
                                        .fill(Color.black.opacity(0.55))
                                        .frame(width: 56, height: 56)
                                        .overlay(ProgressView().tint(.white).scaleEffect(0.8))
                                } else {
                                    Image(systemName: "camera.fill")
                                        .font(.system(size: 10, weight: .bold))
                                        .foregroundStyle(.black)
                                        .padding(5)
                                        .background(CinemaTheme.gold, in: Circle())
                                        .overlay(Circle().stroke(CinemaTheme.surface, lineWidth: 1.5))
                                }
                            }
                        }
                        .disabled(avatarUploading)
                        .buttonStyle(.plain)

                        VStack(alignment: .leading, spacing: 4) {
                            HStack(spacing: 5) {
                                Text(appState.user?.name ?? "")
                                    .font(.headline.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                                    .lineLimit(1)
                                if isApprovedCritic {
                                    CriticBadgeView(size: 13)
                                } else if isVerifiedMember {
                                    VerifiedBadgeView(size: 13)
                                }
                            }
                            Text(appState.user?.email ?? "")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textMuted)
                                .lineLimit(1)

                            if isApprovedCritic {
                                HStack(spacing: 6) {
                                    CriticBadgeView(pill: true)
                                    if let pub = criticPublicationName, !pub.isEmpty {
                                        Text(pub)
                                            .font(.caption2.weight(.semibold))
                                            .foregroundStyle(CinemaTheme.purpleAccent)
                                            .lineLimit(1)
                                    }
                                }
                                .padding(.top, 2)
                            } else if isVerifiedMember {
                                VerifiedBadgeView(pill: true)
                                    .padding(.top, 2)
                            } else {
                                Text("STANDARD MEMBER")
                                    .font(.system(size: 9.5, weight: .heavy))
                                    .foregroundStyle(CinemaTheme.textMuted)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 3.5)
                                    .background(CinemaTheme.subtleFill, in: Capsule())
                                    .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8))
                                    .padding(.top, 2)
                            }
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

                    // Profile Photo Actions
                    HStack(spacing: 10) {
                        PhotosPicker(selection: $selectedPhotoItem, matching: .images) {
                            HStack(spacing: 5) {
                                Image(systemName: "photo.badge.plus")
                                    .font(.caption2.weight(.bold))
                                Text(avatarImageURL != nil ? "Change Photo" : "Upload Photo")
                                    .font(.caption.weight(.bold))
                            }
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 7)
                            .background(CinemaTheme.subtleFill, in: Capsule())
                            .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.9))
                        }
                        .disabled(avatarUploading)
                        .buttonStyle(.plain)

                        if currentAvatarURL != nil {
                            Button {
                                Haptics.light()
                                Task { await removeProfilePhoto() }
                            } label: {
                                Text("Remove Photo")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.dangerText)
                                    .padding(.horizontal, 11)
                                    .padding(.vertical, 7)
                                    .background(CinemaTheme.dangerFill, in: Capsule())
                            }
                            .disabled(isUploadingAvatar)
                            .buttonStyle(.plain)
                        }
                        Spacer()
                    }
                    if let avatarFeedback {
                        Text(avatarFeedback).font(.caption).foregroundStyle(CinemaTheme.emeraldText)
                    }
                    if let avatarError {
                        Text(avatarError).font(.caption).foregroundStyle(CinemaTheme.dangerRed)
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

                // Email Verification (Standard -> Verified Member)
                emailVerificationCard

                // Approved Critics Program Application
                approvedCriticsCard

                // Bulk Ratings & Reviews Importer (Routes to Safari on theCineMontage Web)
                bulkImportCard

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
                                    } else if item.hasFoundersCutScore {
                                        Text("\(CineScoring.format(item.foundersCutScore)) / 5 • \(item.foundersCutVerdict.shortTag)")
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(item.foundersCutVerdict.tier.accentColor)
                                    } else if let cScore = item.criticScore, let cVerdict = item.criticVerdict {
                                        Text("★ \(CineScoring.format(cScore)) / 5 • \(cVerdict.shortTag)")
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(CinemaTheme.purpleAccent)
                                    } else {
                                        Text("Not Yet Scored")
                                            .font(.caption2.weight(.semibold))
                                            .foregroundStyle(CinemaTheme.textMuted)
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
        .onDisappear {
            cooldownTask?.cancel()
        }
    }

    // MARK: - Email Verification Card (Standard -> Verified Member)
    private var emailVerificationCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Email Verification", systemImage: isVerifiedMember ? "checkmark.seal.fill" : "envelope.badge.shield.half.filled")
                    .font(.headline.weight(.bold))
                    .foregroundStyle(isVerifiedMember ? CinemaTheme.skyBadge : CinemaTheme.textPrimary)
                Spacer()
                if isVerifiedMember {
                    VerifiedBadgeView(pill: true)
                } else {
                    Text("STANDARD")
                        .font(.system(size: 9.5, weight: .heavy))
                        .foregroundStyle(CinemaTheme.textMuted)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3.5)
                        .background(CinemaTheme.subtleFill, in: Capsule())
                }
            }

            if isVerifiedMember {
                Text("Your email is verified. Your Verified Member badge appears on all your Room reviews and unlocks Approved Critic applications.")
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .lineSpacing(3)
            } else {
                Text("Verify \(appState.user?.email ?? "your email") with a 6-digit code to upgrade to Verified Member (✓) and unlock Approved Critic applications.")
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .lineSpacing(3)

                HStack(spacing: 10) {
                    Button {
                        Haptics.light()
                        Task { await sendVerificationCode() }
                    } label: {
                        HStack(spacing: 6) {
                            if isSendingCode {
                                ProgressView().tint(.white).scaleEffect(0.8)
                            } else {
                                Image(systemName: "paperplane.fill")
                                    .font(.caption.weight(.bold))
                            }
                            Text(
                                verifyCooldown > 0
                                    ? "Resend in \(verifyCooldown)s"
                                    : (verifyCodeSent ? "Resend Code" : "Send 6-Digit Code")
                            )
                            .font(.caption.weight(.black))
                        }
                        .foregroundStyle(.white)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(
                            CinemaTheme.skyBadge.opacity(verifyCooldown > 0 || isSendingCode ? 0.5 : 1),
                            in: Capsule()
                        )
                    }
                    .disabled(isSendingCode || verifyCooldown > 0)
                    .buttonStyle(.plain)

                    if verifyCodeSent {
                        Text("Check inbox & spam")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(CinemaTheme.textMuted)
                    }
                }

                if verifyCodeSent {
                    HStack(spacing: 10) {
                        TextField("6-digit code", text: $verifyCodeInput)
                            .keyboardType(.numberPad)
                            .textContentType(.oneTimeCode)
                            .font(.headline.weight(.bold).monospacedDigit())
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(11)
                            .background(CinemaTheme.inputFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .onChange(of: verifyCodeInput) { _, newVal in
                                let digits = newVal.filter(\.isNumber)
                                let clipped = String(digits.prefix(6))
                                if clipped != newVal { verifyCodeInput = clipped }
                            }

                        Button {
                            Haptics.light()
                            Task { await confirmVerificationCode() }
                        } label: {
                            HStack(spacing: 5) {
                                if isConfirmingCode {
                                    ProgressView().tint(.black).scaleEffect(0.8)
                                }
                                Text("Verify")
                                    .font(.caption.weight(.black))
                            }
                            .foregroundStyle(.black)
                            .padding(.horizontal, 18)
                            .padding(.vertical, 12)
                            .background(
                                CinemaTheme.gold.opacity(verifyCodeInput.count == 6 && !isConfirmingCode ? 1 : 0.45),
                                in: RoundedRectangle(cornerRadius: 10, style: .continuous)
                            )
                        }
                        .disabled(verifyCodeInput.count != 6 || isConfirmingCode)
                        .buttonStyle(.plain)
                    }
                }

                if let verifyFeedback {
                    Label(verifyFeedback, systemImage: "checkmark.circle.fill")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(CinemaTheme.emeraldText)
                }
                if let verifyError {
                    Text(verifyError)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(CinemaTheme.dangerRed)
                }
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .strokeBorder(
                    isVerifiedMember ? CinemaTheme.skyBadge.opacity(0.4) : CinemaTheme.subtleBorder,
                    lineWidth: 1
                )
        )
    }

    // MARK: - Universal Bulk Importer Card (Routes to Safari)
    private var bulkImportCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Import Your Ratings & Reviews", systemImage: "tablecells.badge.ellipsis")
                    .font(.headline.weight(.bold))
                    .foregroundStyle(CinemaTheme.textPrimary)
                Spacer()
                Text("Letterboxd · IMDb · CSV")
                    .font(.system(size: 9.5, weight: .black))
                    .foregroundStyle(CinemaTheme.goldText)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(CinemaTheme.gold.opacity(0.14), in: Capsule())
            }

            Text("Transfer your existing ratings & reviews in bulk from Letterboxd (.zip / CSV), IMDb (ratings.csv), or our Excel/CSV template on theCineMontage Web. Imported scores sync straight back to this app automatically.")
                .font(.caption)
                .foregroundStyle(CinemaTheme.textSecondary)
                .lineSpacing(3)

            if let importURL = URL(string: "https://thecinemontage.com/account#import-ratings") {
                Link(destination: importURL) {
                    HStack(spacing: 8) {
                        Image(systemName: "safari.fill")
                            .font(.subheadline.weight(.bold))
                        Text("Open Bulk Importer in Safari")
                            .font(.subheadline.weight(.black))
                        Spacer()
                        Image(systemName: "arrow.up.right")
                            .font(.caption.weight(.black))
                    }
                    .foregroundStyle(.black)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 11)
                    .background(CinemaTheme.gold, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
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

    // MARK: - Approved Critics Program Card
    private var approvedCriticsCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Approved Critics Program", systemImage: "star.fill")
                    .font(.headline.weight(.bold))
                    .foregroundStyle(CinemaTheme.purpleAccent)
                Spacer()
                if isApprovedCritic {
                    CriticBadgeView(pill: true)
                } else if let app = criticApp {
                    criticStatusPill(app.status)
                }
            }

            if isApprovedCritic {
                VStack(alignment: .leading, spacing: 14) {
                    if let pub = criticPublicationName, !pub.isEmpty {
                        Text("Publication / Outlet: \(pub)")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                    }
                    Text("You're an Approved Critic on theCineMontage. Your scores automatically contribute to the Approved Critics consensus and unlock co-branded Critic Verdict Cards.")
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .lineSpacing(3)

                    // 1. Public Critic Bio (Instant Save)
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text("PUBLIC CRITIC BIO")
                                .font(.caption2.weight(.black))
                                .foregroundStyle(CinemaTheme.purpleAccent)
                            Spacer()
                            Text("\(publicCriticBioDraft.count)/500")
                                .font(.caption2.weight(.semibold).monospacedDigit())
                                .foregroundStyle(publicCriticBioDraft.count > 500 ? CinemaTheme.dangerRed : CinemaTheme.textMuted)
                        }

                        TextField("Write a short public bio shown on your Critic profile…", text: $publicCriticBioDraft, axis: .vertical)
                            .lineLimit(3...6)
                            .font(.subheadline)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(10)
                            .background(CinemaTheme.elevated, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                            )

                        if let err = criticBioError {
                            Text(err)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(CinemaTheme.dangerRed)
                        }
                        if let ok = criticBioFeedback {
                            Text(ok)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(CinemaTheme.emeraldText)
                        }

                        Button {
                            Haptics.light()
                            Task { await savePublicCriticBio() }
                        } label: {
                            HStack(spacing: 6) {
                                if isSavingCriticBio {
                                    ProgressView().controlSize(.small).tint(.black)
                                }
                                Text(isSavingCriticBio ? "Saving Bio…" : "Save Public Bio")
                                    .font(.caption.weight(.black))
                            }
                            .foregroundStyle(.black)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                            .background(CinemaTheme.gold, in: Capsule())
                        }
                        .disabled(isSavingCriticBio || publicCriticBioDraft.count > 500)
                        .buttonStyle(.plain)
                    }
                    .padding(12)
                    .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                            .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                    )

                    // 2. Official Profile Links (Founder Verified)
                    VStack(alignment: .leading, spacing: 8) {
                        Text("OFFICIAL PROFILE LINKS")
                            .font(.caption2.weight(.black))
                            .foregroundStyle(CinemaTheme.purpleAccent)

                        Text("We spotlight your own independent publications, website, YouTube channel, podcast, and social profiles — sending readers straight to your home rather than third-party aggregators. Submitted links appear publicly once verified by the Founder.")
                            .font(.caption2)
                            .foregroundStyle(CinemaTheme.textMuted)
                            .lineSpacing(2)

                        if let approved = account?.publicApprovedLinks, !approved.isEmpty {
                            VStack(alignment: .leading, spacing: 5) {
                                Text("Live on your profile:")
                                    .font(.caption2.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textSecondary)
                                ScrollView(.horizontal, showsIndicators: false) {
                                    HStack(spacing: 6) {
                                        ForEach(approved) { item in
                                            if let url = item.resolvedURL {
                                                Button {
                                                    Haptics.light()
                                                    openURL(url)
                                                } label: {
                                                    HStack(spacing: 4) {
                                                        Text(item.label)
                                                        Image(systemName: "arrow.up.right")
                                                            .font(.system(size: 8.5, weight: .bold))
                                                    }
                                                    .font(.caption2.weight(.bold))
                                                    .foregroundStyle(CinemaTheme.emeraldText)
                                                    .padding(.horizontal, 9)
                                                    .padding(.vertical, 4.5)
                                                    .background(CinemaTheme.emeraldText.opacity(0.14), in: Capsule())
                                                    .overlay(Capsule().strokeBorder(CinemaTheme.emeraldText.opacity(0.35), lineWidth: 0.8))
                                                }
                                                .buttonStyle(.plain)
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        if account?.hasPendingCriticLinks == true,
                           let pending = account?.pendingLinksList,
                           !pending.isEmpty {
                            VStack(alignment: .leading, spacing: 6) {
                                HStack {
                                    Label("Pending Verification", systemImage: "clock.fill")
                                        .font(.caption2.weight(.black))
                                        .foregroundStyle(CinemaTheme.goldText)
                                    Spacer()
                                    Button {
                                        Haptics.light()
                                        Task { await cancelPendingCriticLinks() }
                                    } label: {
                                        Text(isCancellingLinks ? "Withdrawing…" : "Withdraw")
                                            .font(.caption2.weight(.bold))
                                            .foregroundStyle(CinemaTheme.dangerRed)
                                    }
                                    .disabled(isCancellingLinks)
                                    .buttonStyle(.plain)
                                }
                                ForEach(pending) { item in
                                    Text("• \(item.url)")
                                        .font(.caption2)
                                        .foregroundStyle(CinemaTheme.textSecondary)
                                        .lineLimit(1)
                                }
                            }
                            .padding(10)
                            .background(CinemaTheme.gold.opacity(0.1), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 10, style: .continuous)
                                    .strokeBorder(CinemaTheme.goldText.opacity(0.3), lineWidth: 0.8)
                            )
                        }

                        TextField("https://yoursite.com\nhttps://youtube.com/@yourchannel", text: $pendingLinksInput, axis: .vertical)
                            .lineLimit(2...5)
                            .font(.caption)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .keyboardType(.URL)
                            .padding(10)
                            .background(CinemaTheme.elevated, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                            )

                        if let err = criticLinksError {
                            Text(err)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(CinemaTheme.dangerRed)
                        }
                        if let ok = criticLinksFeedback {
                            Text(ok)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(CinemaTheme.emeraldText)
                        }

                        Button {
                            Haptics.light()
                            Task { await submitOfficialCriticLinks() }
                        } label: {
                            HStack(spacing: 6) {
                                if isSubmittingLinks {
                                    ProgressView().controlSize(.small).tint(.white)
                                }
                                Text(isSubmittingLinks ? "Submitting…" : "Submit Links for Verification")
                                    .font(.caption.weight(.black))
                            }
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                            .background(CinemaTheme.purpleAccent, in: Capsule())
                        }
                        .disabled(isSubmittingLinks || pendingLinksInput.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                        .buttonStyle(.plain)
                    }
                    .padding(12)
                    .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                            .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                    )

                    if let criticImportURL = URL(string: "https://thecinemontage.com/account#critic-import") {
                        Link(destination: criticImportURL) {
                            HStack(spacing: 6) {
                                Image(systemName: "dot.radiowaves.left.and.right")
                                    .font(.caption.weight(.bold))
                                Text("Import Reviews from Your Website")
                                    .font(.caption.weight(.black))
                                Spacer()
                                Image(systemName: "arrow.up.right.square")
                                    .font(.caption.weight(.bold))
                            }
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                            .background(CinemaTheme.purpleAccent, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        }
                    }
                }
            } else if !isVerifiedMember {
                Text("Publish film & TV critiques on YouTube, Rotten Tomatoes, IGN, Letterboxd, Substack, or your own outlet? Apply for free to power the Approved Critics score.")
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .lineSpacing(3)

                HStack(spacing: 8) {
                    Image(systemName: "lock.fill")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.textMuted)
                    Text("Verify your email above first to unlock the Critic application.")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(CinemaTheme.textMuted)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(CinemaTheme.elevated, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            } else if let app = criticApp, app.status == "PENDING" || (app.status != "PENDING" && !showCriticForm) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Outlet: \(app.publicationName)")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)

                    if app.status == "PENDING" {
                        Text("Your application is under review by The Sarvan Brothers. Once approved, your Critic badge activates automatically.")
                            .font(.caption)
                            .foregroundStyle(CinemaTheme.textSecondary)
                            .lineSpacing(3)
                    } else if app.status == "DECLINED" || app.status == "REVOKED" {
                        if let notes = app.adminNotes, !notes.isEmpty {
                            Text("Reviewer note: \(notes)")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textSecondary)
                        } else {
                            Text(app.status == "REVOKED"
                                ? "Your Critic status was revoked. You may submit an updated application below."
                                : "Your previous application wasn't approved at this time. You're welcome to reapply with updated links.")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textSecondary)
                        }

                        Button {
                            Haptics.light()
                            criticPubName = app.publicationName
                            criticPlatforms = app.existingPlatforms ?? ""
                            criticLinks = app.portfolioLinks
                            criticBio = app.bio
                            withAnimation { showCriticForm = true }
                        } label: {
                            Text("Update & Reapply")
                                .font(.caption.weight(.black))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 14)
                                .padding(.vertical, 9)
                                .background(CinemaTheme.purpleAccent, in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .padding(.top, 2)
                    }
                }
            } else {
                Text("Verified Members who publish film & TV criticism can apply for free to join our Approved Critics panel.")
                    .font(.caption)
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .lineSpacing(3)

                if !showCriticForm {
                    Button {
                        Haptics.light()
                        withAnimation(.easeInOut(duration: 0.2)) {
                            showCriticForm = true
                        }
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: "star.fill")
                                .font(.caption.weight(.bold))
                            Text("Apply to Become a Critic")
                                .font(.caption.weight(.black))
                        }
                        .foregroundStyle(.white)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 10)
                        .background(CinemaTheme.purpleAccent, in: Capsule())
                    }
                    .buttonStyle(.plain)
                } else {
                    VStack(alignment: .leading, spacing: 10) {
                        TextField("Publication, Channel, or Critic Handle *", text: $criticPubName)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(11)
                            .background(CinemaTheme.inputFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                        VStack(alignment: .leading, spacing: 4) {
                            TextField("Existing Platforms (e.g. RT, IGN, IMDb, YouTube)", text: $criticPlatforms)
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .padding(11)
                                .background(CinemaTheme.inputFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            Text("Used privately for accreditation verification only — not displayed publicly.")
                                .font(.caption2)
                                .foregroundStyle(CinemaTheme.textMuted)
                                .padding(.horizontal, 4)
                        }

                        TextField("Links to Past Reviews / Portfolio *", text: $criticLinks, axis: .vertical)
                            .lineLimit(2...4)
                            .autocorrectionDisabled()
                            .textInputAutocapitalization(.never)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(11)
                            .background(CinemaTheme.inputFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                        TextField("Short Critic Bio (min 20 chars) *", text: $criticBio, axis: .vertical)
                            .lineLimit(3...5)
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(11)
                            .background(CinemaTheme.inputFill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                        if let criticFeedback {
                            Label(criticFeedback, systemImage: "checkmark.circle.fill")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(CinemaTheme.emeraldText)
                        }
                        if let criticError {
                            Text(criticError)
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(CinemaTheme.dangerRed)
                        }

                        Button {
                            Haptics.light()
                            showCodeOfConduct = true
                        } label: {
                            HStack(spacing: 5) {
                                Image(systemName: "scale.3d")
                                    .font(.caption2.weight(.bold))
                                Text("Read Critics Code of Conduct")
                                    .font(.caption2.weight(.bold))
                            }
                            .foregroundStyle(CinemaTheme.purpleAccent)
                        }
                        .buttonStyle(.plain)

                        HStack(spacing: 10) {
                            Button {
                                Haptics.light()
                                Task { await submitCriticApp() }
                            } label: {
                                HStack(spacing: 6) {
                                    if isSubmittingCritic {
                                        ProgressView().tint(.white).scaleEffect(0.8)
                                    }
                                    Text("Submit Application")
                                        .font(.caption.weight(.black))
                                }
                                .foregroundStyle(.white)
                                .padding(.horizontal, 16)
                                .padding(.vertical, 10)
                                .background(CinemaTheme.purpleAccent, in: Capsule())
                            }
                            .disabled(isSubmittingCritic)
                            .buttonStyle(.plain)

                            Button("Cancel") {
                                withAnimation { showCriticForm = false }
                                criticError = nil
                            }
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.textMuted)
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .strokeBorder(
                    isApprovedCritic ? CinemaTheme.purpleAccent.opacity(0.45) : CinemaTheme.subtleBorder,
                    lineWidth: 1
                )
        )
    }

    private func criticStatusPill(_ status: String) -> some View {
        let (label, color): (String, Color) = {
            switch status.uppercased() {
            case "APPROVED": return ("APPROVED", CinemaTheme.purpleAccent)
            case "PENDING": return ("PENDING REVIEW", CinemaTheme.goldText)
            case "DECLINED": return ("DECLINED", CinemaTheme.dangerRed)
            case "REVOKED": return ("REVOKED", .orange)
            default: return (status.uppercased(), CinemaTheme.textMuted)
            }
        }()
        return Text(label)
            .font(.system(size: 9.5, weight: .heavy))
            .foregroundStyle(color)
            .padding(.horizontal, 8)
            .padding(.vertical, 3.5)
            .background(color.opacity(0.15), in: Capsule())
            .overlay(Capsule().strokeBorder(color.opacity(0.4), lineWidth: 0.8))
    }

    private var appearanceCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Appearance", systemImage: "circle.lefthalf.filled")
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
                            Image(systemName: option == .dark ? "circle.lefthalf.filled" : "sun.max.fill")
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

            Button {
                Haptics.light()
                showCodeOfConduct = true
            } label: {
                HStack {
                    Label("Critics Code of Conduct", systemImage: "scale.3d")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(CinemaTheme.purpleAccent)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(CinemaTheme.textMuted)
                }
                .padding(16)
            }
            .buttonStyle(.plain)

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

            Divider().overlay(CinemaTheme.subtleBorder)

            VStack(alignment: .leading, spacing: 10) {
                Label("Follow theCineMontage", systemImage: "megaphone.fill")
                    .font(.caption.weight(.black))
                    .foregroundStyle(CinemaTheme.goldText)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        socialPill("X", url: "https://x.com/thecinemontage")
                        socialPill("Bluesky", url: "https://bsky.app/profile/thecinemontage.com")
                        socialPill("Instagram", url: "https://www.instagram.com/thecinemontage")
                        socialPill("Threads", url: "https://www.threads.com/@thecinemontage")
                        socialPill("Facebook", url: "https://www.facebook.com/theCineMontage")
                    }
                }
            }
            .padding(16)
        }
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }

    private func socialPill(_ label: String, url: String) -> some View {
        Group {
            if let dest = URL(string: url) {
                Link(destination: dest) {
                    HStack(spacing: 4) {
                        Text(label)
                            .font(.caption.weight(.bold))
                        Image(systemName: "arrow.up.right")
                            .font(.system(size: 9, weight: .bold))
                    }
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .padding(.horizontal, 11)
                    .padding(.vertical, 7)
                    .background(CinemaTheme.subtleFill, in: Capsule())
                    .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8))
                }
            }
        }
    }

    private func loadAccount() async {
        isLoading = true
        defer { isLoading = false }
        async let accTask = APIClient.shared.fetchAccount()
        async let criticTask = APIClient.shared.fetchCriticApplication()
        if let acc = try? await accTask {
            self.account = acc
            self.displayName = acc.name
            if acc.isApprovedCritic {
                self.publicCriticBioDraft = acc.criticBio ?? ""
            }
            // Keep appState.user fresh with latest verification, critic & avatar status
            appState.user = AuthUser(
                userId: acc.userId,
                email: acc.email,
                name: acc.name,
                avatarUrl: acc.avatarUrl,
                role: acc.role,
                emailVerified: acc.emailVerified,
                isCritic: acc.isCritic,
                criticPublication: acc.criticPublication
            )
        }
        self.criticApp = try? await criticTask
    }

    private func handlePhotoSelection(_ item: PhotosPickerItem) async {
        isUploadingAvatar = true
        avatarError = nil
        avatarFeedback = nil
        defer {
            isUploadingAvatar = false
            selectedPhotoItem = nil
        }

        do {
            guard let rawData = try await item.loadTransferable(type: Data.self),
                  let uiImage = UIImage(data: rawData) else {
                avatarError = "Could not load the selected photo."
                return
            }

            let targetSize = CGSize(width: 256, height: 256)
            let renderer = UIGraphicsImageRenderer(size: targetSize)
            let cropped = renderer.image { _ in
                let srcSize = uiImage.size
                let scale = max(targetSize.width / max(1, srcSize.width), targetSize.height / max(1, srcSize.height))
                let drawWidth = srcSize.width * scale
                let drawHeight = srcSize.height * scale
                let origin = CGPoint(
                    x: (targetSize.width - drawWidth) / 2.0,
                    y: (targetSize.height - drawHeight) / 2.0
                )
                uiImage.draw(in: CGRect(origin: origin, size: CGSize(width: drawWidth, height: drawHeight)))
            }

            guard let jpegData = cropped.jpegData(compressionQuality: 0.84) else {
                avatarError = "Could not process photo for upload."
                return
            }

            _ = try await APIClient.shared.uploadAvatar(jpegData: jpegData)
            await loadAccount()
            avatarFeedback = "Profile photo updated!"
            Haptics.success()
        } catch {
            avatarError = error.localizedDescription
        }
    }

    private func removeProfilePhoto() async {
        isUploadingAvatar = true
        avatarError = nil
        avatarFeedback = nil
        defer { isUploadingAvatar = false }
        do {
            _ = try await APIClient.shared.removeAvatar()
            await loadAccount()
            avatarFeedback = "Profile photo removed."
            Haptics.light()
        } catch {
            avatarError = error.localizedDescription
        }
    }

    private func sendVerificationCode() async {
        isSendingCode = true
        verifyError = nil
        verifyFeedback = nil
        defer { isSendingCode = false }
        do {
            let res = try await APIClient.shared.sendEmailVerificationCode()
            if res.alreadyVerified == true {
                verifyFeedback = "Your email is already verified!"
                await loadAccount()
                return
            }
            verifyCodeSent = true
            verifyFeedback = res.message ?? "6-digit code sent to your email."
            startCooldown(seconds: res.cooldownSeconds ?? 60)
            Haptics.success()
        } catch {
            verifyError = error.localizedDescription
        }
    }

    private func confirmVerificationCode() async {
        isConfirmingCode = true
        verifyError = nil
        verifyFeedback = nil
        defer { isConfirmingCode = false }
        do {
            let res = try await APIClient.shared.confirmEmailVerificationCode(verifyCodeInput)
            if let updatedUser = res.user {
                appState.user = updatedUser
            }
            verifyCodeInput = ""
            verifyCodeSent = false
            verifyFeedback = res.message ?? "Email verified! Welcome to Verified Member status."
            Haptics.success()
            await loadAccount()
        } catch {
            verifyError = error.localizedDescription
        }
    }

    private func startCooldown(seconds: Int) {
        cooldownTask?.cancel()
        verifyCooldown = max(1, seconds)
        cooldownTask = Task { @MainActor in
            while verifyCooldown > 0 && !Task.isCancelled {
                try? await Task.sleep(for: .seconds(1))
                if !Task.isCancelled {
                    verifyCooldown -= 1
                }
            }
        }
    }

    private func savePublicCriticBio() async {
        criticBioError = nil
        criticBioFeedback = nil
        let trimmed = publicCriticBioDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count <= 500 else {
            criticBioError = "Critic bio must be 500 characters or fewer."
            return
        }
        isSavingCriticBio = true
        defer { isSavingCriticBio = false }
        do {
            _ = try await APIClient.shared.updateCriticBio(trimmed)
            await loadAccount()
            criticBioFeedback = trimmed.isEmpty ? "Public bio cleared." : "Public bio saved!"
            Haptics.success()
        } catch {
            criticBioError = error.localizedDescription
        }
    }

    private func submitOfficialCriticLinks() async {
        criticLinksError = nil
        criticLinksFeedback = nil
        let raw = pendingLinksInput.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty else {
            criticLinksError = "Paste at least one website, YouTube, podcast, or social link."
            return
        }
        isSubmittingLinks = true
        defer { isSubmittingLinks = false }
        do {
            let res = try await APIClient.shared.submitPendingCriticLinks(raw)
            pendingLinksInput = ""
            await loadAccount()
            criticLinksFeedback = res.message ?? "Links submitted for Founder verification!"
            Haptics.success()
        } catch {
            criticLinksError = error.localizedDescription
        }
    }

    private func cancelPendingCriticLinks() async {
        criticLinksError = nil
        criticLinksFeedback = nil
        isCancellingLinks = true
        defer { isCancellingLinks = false }
        do {
            try await APIClient.shared.cancelPendingCriticLinks()
            await loadAccount()
            criticLinksFeedback = "Pending link request withdrawn."
            Haptics.light()
        } catch {
            criticLinksError = error.localizedDescription
        }
    }

    private func submitCriticApp() async {
        criticError = nil
        criticFeedback = nil
        let pub = criticPubName.trimmingCharacters(in: .whitespacesAndNewlines)
        let links = criticLinks.trimmingCharacters(in: .whitespacesAndNewlines)
        let bio = criticBio.trimmingCharacters(in: .whitespacesAndNewlines)
        guard pub.count >= 2 else {
            criticError = "Please enter your publication, channel, or critic handle."
            return
        }
        guard links.count >= 5 else {
            criticError = "Please provide at least one link to your past reviews or portfolio."
            return
        }
        guard bio.count >= 20 else {
            criticError = "Please write a short critic bio (at least 20 characters)."
            return
        }

        isSubmittingCritic = true
        defer { isSubmittingCritic = false }
        do {
            let res = try await APIClient.shared.submitCriticApplication(
                publicationName: pub,
                existingPlatforms: criticPlatforms.trimmingCharacters(in: .whitespacesAndNewlines),
                portfolioLinks: links,
                bio: bio
            )
            criticApp = res.application
            criticFeedback = res.message ?? "Application submitted! We'll review it shortly."
            showCriticForm = false
            Haptics.success()
        } catch {
            criticError = error.localizedDescription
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
