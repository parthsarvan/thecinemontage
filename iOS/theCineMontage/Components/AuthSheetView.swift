import SwiftUI
import AuthenticationServices

struct AuthSheetView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.webAuthenticationSession) private var webAuthenticationSession

    @State private var mode: AppState.AuthSheetMode = .login
    @State private var isForgotFlow = false
    @State private var forgotStepConfirm = false
    @State private var resetCode = ""
    @State private var resetNewPassword = ""
    @State private var resetInfoMessage: String?
    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var errorMessage: String?
    @State private var isSubmitting = false
    @State private var showPrivacy = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    // Header badge
                    VStack(spacing: 10) {
                        Image("BrandLogo")
                            .resizable()
                            .scaledToFill()
                            .frame(width: 72, height: 72)
                            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 18, style: .continuous)
                                    .strokeBorder(CinemaTheme.gold.opacity(0.4), lineWidth: 1)
                            )
                            .shadow(color: CinemaTheme.gold.opacity(0.2), radius: 12, y: 4)

                        Text(
                            isForgotFlow
                                ? "Reset Your Password"
                                : (mode == .login ? "Sign in to theCineMontage" : "Join The Room")
                        )
                        .font(.title2.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)

                        Text(
                            isForgotFlow
                                ? "Enter your account email and we'll send a 6-digit reset code."
                                : (mode == .login
                                    ? "Access your Watchlist, Diary, Wrapped, and rate titles on our stepped scale."
                                    : "Create a free account to rate movies & TV shows in The Room.")
                        )
                        .font(.footnote)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .multilineTextAlignment(.center)
                    }
                    .padding(.top, 6)

                    if isForgotFlow {
                        forgotPasswordSection
                    } else {
                    // 1-Tap Native Sign in with Apple & Google
                    VStack(spacing: 10) {
                        SignInWithAppleButton(.continue) { request in
                            request.requestedScopes = [.fullName, .email]
                        } onCompletion: { result in
                            Task { await handleAppleResult(result) }
                        }
                        .signInWithAppleButtonStyle(appState.theme == .light ? .black : .white)
                        .frame(height: 48)
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .disabled(isSubmitting)

                        Button {
                            Task { await signInWithGoogle() }
                        } label: {
                            HStack(spacing: 10) {
                                Image(systemName: "g.circle.fill")
                                    .font(.title3)
                                    .foregroundStyle(CinemaTheme.textPrimary)
                                Text("Continue with Google")
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                            }
                            .frame(maxWidth: .infinity)
                            .frame(height: 48)
                            .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                            )
                        }
                        .disabled(isSubmitting)
                        .buttonStyle(.plain)
                    }

                    // Divider
                    HStack(spacing: 10) {
                        Rectangle().fill(CinemaTheme.subtleBorder).frame(height: 1)
                        Text("OR WITH EMAIL")
                            .font(.system(size: 10, weight: .heavy))
                            .foregroundStyle(CinemaTheme.textMuted)
                        Rectangle().fill(CinemaTheme.subtleBorder).frame(height: 1)
                    }

                    // Segmented Switch
                    Picker("Mode", selection: $mode) {
                        Text("Sign In").tag(AppState.AuthSheetMode.login)
                        Text("Create Account").tag(AppState.AuthSheetMode.register)
                    }
                    .pickerStyle(.segmented)

                    VStack(spacing: 14) {
                        if mode == .register {
                            inputField(title: "Display Name", icon: "person") {
                                TextField("e.g. Aarav Shah", text: $name)
                                    .textContentType(.name)
                                    .autocorrectionDisabled()
                            }
                        }

                        inputField(title: "Email Address", icon: "envelope") {
                            TextField("you@example.com", text: $email)
                                .textContentType(.emailAddress)
                                .keyboardType(.emailAddress)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                        }

                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text("Password")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.textSecondary)
                                Spacer()
                                if mode == .login {
                                    Button("Forgot password?") {
                                        Haptics.light()
                                        isForgotFlow = true
                                        forgotStepConfirm = false
                                        resetCode = ""
                                        resetNewPassword = ""
                                        resetInfoMessage = nil
                                        errorMessage = nil
                                    }
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(CinemaTheme.goldText)
                                    .buttonStyle(.plain)
                                }
                            }
                            HStack(spacing: 10) {
                                Image(systemName: "lock")
                                    .foregroundStyle(CinemaTheme.textMuted)
                                    .frame(width: 18)
                                SecureField("Minimum 6 characters", text: $password)
                                    .textContentType(mode == .login ? .password : .newPassword)
                                    .foregroundStyle(CinemaTheme.textPrimary)
                            }
                            .padding(13)
                            .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
                            )
                        }
                    }

                    if let errorMessage {
                        Text(errorMessage)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(CinemaTheme.dangerText)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(12)
                            .background(CinemaTheme.dangerFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }

                    Button {
                        Task { await submit() }
                    } label: {
                        HStack(spacing: 8) {
                            if isSubmitting {
                                ProgressView().tint(.black)
                            }
                            Text(mode == .login ? "Sign In" : "Create Free Account")
                                .font(.headline.weight(.bold))
                        }
                        .foregroundStyle(.black)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                        .background(CinemaTheme.gold, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                    .disabled(isSubmitting)
                    .buttonStyle(.plain)

                    VStack(spacing: 6) {
                        Text("100% ad-free. You can permanently delete your account anytime in Account Settings.")
                            .font(.caption2)
                            .foregroundStyle(CinemaTheme.textMuted)
                            .multilineTextAlignment(.center)
                        Button("Read Privacy Policy") {
                            showPrivacy = true
                        }
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(CinemaTheme.goldText)
                    }
                    }
                }
                .padding(22)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
            .sheet(isPresented: $showPrivacy) {
                NavigationStack {
                    PrivacyPolicyView()
                        .toolbar {
                            ToolbarItem(placement: .confirmationAction) {
                                Button("Done") { showPrivacy = false }
                            }
                        }
                }
                .preferredColorScheme(appState.theme.colorScheme)
            }
            .onAppear {
                mode = appState.authSheetInitialMode
                isForgotFlow = false
                forgotStepConfirm = false
                resetCode = ""
                resetNewPassword = ""
                resetInfoMessage = nil
                errorMessage = nil
            }
            .onChange(of: appState.user?.userId) { _, newId in
                if newId != nil {
                    dismiss()
                }
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
    }

    @ViewBuilder
    private var forgotPasswordSection: some View {
        VStack(spacing: 14) {
            if !forgotStepConfirm {
                inputField(title: "Account Email Address", icon: "envelope") {
                    TextField("you@example.com", text: $email)
                        .textContentType(.emailAddress)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }

                if let errorMessage {
                    Text(errorMessage)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(CinemaTheme.dangerText)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .background(CinemaTheme.dangerFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }

                Button {
                    Task { await requestResetCode() }
                } label: {
                    HStack(spacing: 8) {
                        if isSubmitting { ProgressView().tint(.black) }
                        Text("Send 6-Digit Reset Code")
                            .font(.headline.weight(.bold))
                    }
                    .foregroundStyle(.black)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
                    .background(CinemaTheme.gold, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .disabled(isSubmitting || email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                .buttonStyle(.plain)
            } else {
                if let resetInfoMessage {
                    Text(resetInfoMessage)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(CinemaTheme.emeraldText)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .background(CinemaTheme.emeraldText.opacity(0.12), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }

                inputField(title: "6-Digit Reset Code", icon: "number") {
                    TextField("123456", text: $resetCode)
                        .keyboardType(.numberPad)
                        .textContentType(.oneTimeCode)
                        .onChange(of: resetCode) { _, newValue in
                            let digits = newValue.filter(\.isNumber)
                            if digits != newValue || digits.count > 6 {
                                resetCode = String(digits.prefix(6))
                            }
                        }
                }

                inputField(title: "New Password", icon: "lock") {
                    SecureField("Minimum 6 characters", text: $resetNewPassword)
                        .textContentType(.newPassword)
                }

                if let errorMessage {
                    Text(errorMessage)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(CinemaTheme.dangerText)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .background(CinemaTheme.dangerFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }

                Button {
                    Task { await confirmResetPassword() }
                } label: {
                    HStack(spacing: 8) {
                        if isSubmitting { ProgressView().tint(.black) }
                        Text("Reset Password & Sign In")
                            .font(.headline.weight(.bold))
                    }
                    .foregroundStyle(.black)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
                    .background(CinemaTheme.gold, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .disabled(isSubmitting || resetCode.count != 6 || resetNewPassword.count < 6)
                .buttonStyle(.plain)

                HStack {
                    Button("Resend code") {
                        Task { await requestResetCode() }
                    }
                    .font(.caption.weight(.bold))
                    .foregroundStyle(CinemaTheme.goldText)
                    .disabled(isSubmitting)
                    .buttonStyle(.plain)

                    Spacer()

                    Button("Use different email") {
                        forgotStepConfirm = false
                        resetCode = ""
                        resetInfoMessage = nil
                        errorMessage = nil
                    }
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(CinemaTheme.textSecondary)
                    .buttonStyle(.plain)
                }
            }

            Button("← Back to Sign In") {
                isForgotFlow = false
                forgotStepConfirm = false
                resetCode = ""
                resetNewPassword = ""
                resetInfoMessage = nil
                errorMessage = nil
            }
            .font(.caption.weight(.bold))
            .foregroundStyle(CinemaTheme.textSecondary)
            .padding(.top, 4)
            .buttonStyle(.plain)
        }
    }

    private func requestResetCode() async {
        errorMessage = nil
        resetInfoMessage = nil
        isSubmitting = true
        defer { isSubmitting = false }
        do {
            let res = try await APIClient.shared.requestPasswordReset(
                email: email.trimmingCharacters(in: .whitespacesAndNewlines)
            )
            forgotStepConfirm = true
            resetInfoMessage = res.message ?? "We sent a 6-digit password reset code to your email."
            Haptics.success()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func confirmResetPassword() async {
        errorMessage = nil
        isSubmitting = true
        defer { isSubmitting = false }
        do {
            try await appState.resetPassword(
                email: email.trimmingCharacters(in: .whitespacesAndNewlines),
                code: resetCode.trimmingCharacters(in: .whitespacesAndNewlines),
                newPassword: resetNewPassword
            )
            Haptics.success()
            dismiss()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    @ViewBuilder
    private func inputField<Content: View>(
        title: String,
        icon: String,
        @ViewBuilder field: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.caption.weight(.semibold))
                .foregroundStyle(CinemaTheme.textSecondary)
            HStack(spacing: 10) {
                Image(systemName: icon)
                    .foregroundStyle(CinemaTheme.textMuted)
                    .frame(width: 18)
                field()
                    .foregroundStyle(CinemaTheme.textPrimary)
            }
            .padding(13)
            .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
            )
        }
    }

    private func handleAppleResult(_ result: Result<ASAuthorization, Error>) async {
        errorMessage = nil
        switch result {
        case .failure(let error):
            if let authErr = error as? ASAuthorizationError, authErr.code == .canceled {
                return
            }
            errorMessage = error.localizedDescription
        case .success(let auth):
            guard let credential = auth.credential as? ASAuthorizationAppleIDCredential,
                  let tokenData = credential.identityToken,
                  let identityToken = String(data: tokenData, encoding: .utf8) else {
                errorMessage = "Could not read Apple Sign-In credential."
                return
            }
            var fullName: String?
            if let components = credential.fullName {
                let formatted = PersonNameComponentsFormatter().string(from: components).trimmingCharacters(in: .whitespacesAndNewlines)
                if !formatted.isEmpty { fullName = formatted }
            }
            isSubmitting = true
            defer { isSubmitting = false }
            do {
                try await appState.signInWithApple(identityToken: identityToken, name: fullName)
                Haptics.success()
                dismiss()
            } catch {
                errorMessage = error.localizedDescription
            }
        }
    }

    private func signInWithGoogle() async {
        errorMessage = nil
        guard let url = URL(string: "https://thecinemontage.com/api/auth/google?platform=ios") else {
            return
        }
        isSubmitting = true
        defer { isSubmitting = false }
        do {
            let callbackURL = try await webAuthenticationSession.authenticate(
                using: url,
                callbackURLScheme: "thecinemontage"
            )
            let comps = URLComponents(url: callbackURL, resolvingAgainstBaseURL: false)
            if let err = comps?.queryItems?.first(where: { $0.name == "error" })?.value {
                errorMessage = "Google sign-in failed (\(err))."
                return
            }
            guard let token = comps?.queryItems?.first(where: { $0.name == "token" })?.value,
                  !token.isEmpty else {
                errorMessage = "Missing sign-in token from Google."
                return
            }
            try await appState.completeOAuthTokenLogin(token)
            Haptics.success()
            dismiss()
        } catch {
            if let authErr = error as? ASWebAuthenticationSessionError,
               authErr.code == .canceledLogin {
                return
            }
            errorMessage = error.localizedDescription
        }
    }

    private func submit() async {
        errorMessage = nil
        isSubmitting = true
        defer { isSubmitting = false }

        do {
            if mode == .login {
                try await appState.signIn(
                    email: email.trimmingCharacters(in: .whitespacesAndNewlines),
                    password: password
                )
            } else {
                try await appState.register(
                    name: name.trimmingCharacters(in: .whitespacesAndNewlines),
                    email: email.trimmingCharacters(in: .whitespacesAndNewlines),
                    password: password
                )
            }
            Haptics.success()
            dismiss()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
