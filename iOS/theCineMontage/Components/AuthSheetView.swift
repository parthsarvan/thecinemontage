import SwiftUI

struct AuthSheetView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    @State private var mode: AppState.AuthSheetMode = .login
    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var errorMessage: String?
    @State private var isSubmitting = false
    @State private var showPrivacy = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 22) {
                    // Header badge
                    VStack(spacing: 10) {
                        ZStack {
                            RoundedRectangle(cornerRadius: 16, style: .continuous)
                                .fill(
                                    LinearGradient(
                                        colors: [CinemaTheme.gold, Color.orange],
                                        startPoint: .topLeading,
                                        endPoint: .bottomTrailing
                                    )
                                )
                                .frame(width: 56, height: 56)
                            Image(systemName: "film.stack.fill")
                                .font(.title2.weight(.bold))
                                .foregroundStyle(.black)
                        }

                        Text(mode == .login ? "Sign in to theCineMontage" : "Join The Room")
                            .font(.title2.weight(.black))
                            .foregroundStyle(.white)

                        Text(
                            mode == .login
                                ? "Access your Watchlist and rate titles on our stepped scale."
                                : "Create a free account to rate movies & TV shows in The Room."
                        )
                        .font(.footnote)
                        .foregroundStyle(.white.opacity(0.65))
                        .multilineTextAlignment(.center)
                    }
                    .padding(.top, 8)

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

                        inputField(title: "Password", icon: "lock") {
                            SecureField("Minimum 6 characters", text: $password)
                                .textContentType(mode == .login ? .password : .newPassword)
                        }
                    }

                    if let errorMessage {
                        Text(errorMessage)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.red.opacity(0.95))
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(12)
                            .background(Color.red.opacity(0.14), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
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

                    if mode == .register {
                        VStack(spacing: 6) {
                            Text("Zero ads. You can permanently delete your account anytime in Account Settings.")
                                .font(.caption2)
                                .foregroundStyle(.white.opacity(0.5))
                                .multilineTextAlignment(.center)
                            Button("Read Privacy Policy") {
                                showPrivacy = true
                            }
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(CinemaTheme.gold)
                        }
                    }
                }
                .padding(22)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                        .foregroundStyle(.white.opacity(0.8))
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
            }
            .onAppear {
                mode = appState.authSheetInitialMode
            }
        }
        .preferredColorScheme(.dark)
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
                .foregroundStyle(.white.opacity(0.72))
            HStack(spacing: 10) {
                Image(systemName: icon)
                    .foregroundStyle(.white.opacity(0.45))
                    .frame(width: 18)
                field()
                    .foregroundStyle(.white)
            }
            .padding(13)
            .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
            )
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
