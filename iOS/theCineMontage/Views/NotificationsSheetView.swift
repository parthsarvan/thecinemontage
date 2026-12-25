import SwiftUI

struct NotificationBellToolbarButton: View {
    @Environment(AppState.self) private var appState

    var body: some View {
        if appState.user != nil {
            Button {
                Haptics.light()
                appState.showNotificationsSheet = true
                Task { await appState.refreshNotifications() }
            } label: {
                ZStack(alignment: .topTrailing) {
                    Image(systemName: appState.unreadNotificationCount > 0 ? "bell.badge.fill" : "bell.fill")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(appState.unreadNotificationCount > 0 ? CinemaTheme.goldText : CinemaTheme.textPrimary)

                    if appState.unreadNotificationCount > 0 {
                        Text(appState.unreadNotificationCount > 9 ? "9+" : "\(appState.unreadNotificationCount)")
                            .font(.system(size: 9, weight: .black))
                            .foregroundStyle(.black)
                            .padding(.horizontal, 4)
                            .padding(.vertical, 1)
                            .background(CinemaTheme.gold, in: Capsule())
                            .offset(x: 7, y: -6)
                    }
                }
            }
            .accessibilityLabel("Review Alerts")
        }
    }
}

struct NotificationsSheetView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ZStack {
                CinemaTheme.background.ignoresSafeArea()

                if appState.notifications.isEmpty {
                    VStack(spacing: 14) {
                        Image(systemName: "bell.slash")
                            .font(.system(size: 40))
                            .foregroundStyle(CinemaTheme.textMuted.opacity(0.5))
                        Text("No Alerts Yet")
                            .font(.headline.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        Text("Tap Notify Me on any Coming Soon movie or TV series and we'll alert you the moment The Founder's Cut verdict drops.")
                            .font(.subheadline)
                            .foregroundStyle(CinemaTheme.textSecondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 28)
                    }
                } else {
                    List {
                        ForEach(appState.notifications) { item in
                            Button {
                                Haptics.light()
                                Task { await appState.markNotificationRead(item) }
                                if let slug = item.linkSlug, !slug.isEmpty {
                                    appState.pendingDeepLinkSlug = slug
                                }
                                dismiss()
                            } label: {
                                HStack(alignment: .top, spacing: 12) {
                                    if let posterUrl = item.posterUrl {
                                        CachedAsyncImage(urlString: posterUrl) {
                                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                                .fill(CinemaTheme.elevated)
                                        }
                                        .frame(width: 42, height: 62)
                                        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                                    } else {
                                        ZStack {
                                            RoundedRectangle(cornerRadius: 10, style: .continuous)
                                                .fill(CinemaTheme.gold.opacity(0.16))
                                            Image(systemName: "bell.badge.fill")
                                                .foregroundStyle(CinemaTheme.goldText)
                                        }
                                        .frame(width: 42, height: 42)
                                    }

                                    VStack(alignment: .leading, spacing: 4) {
                                        HStack {
                                            Text(item.heading)
                                                .font(.subheadline.weight(.bold))
                                                .foregroundStyle(CinemaTheme.textPrimary)
                                                .lineLimit(1)
                                            Spacer()
                                            if !item.read {
                                                Circle()
                                                    .fill(CinemaTheme.gold)
                                                    .frame(width: 8, height: 8)
                                            }
                                        }

                                        Text(item.message)
                                            .font(.caption)
                                            .foregroundStyle(CinemaTheme.textSecondary)
                                            .lineLimit(3)

                                        Text(item.relativeTime)
                                            .font(.caption2.weight(.medium))
                                            .foregroundStyle(CinemaTheme.textMuted)
                                    }
                                }
                                .padding(.vertical, 4)
                                .opacity(item.read ? 0.72 : 1.0)
                            }
                            .listRowBackground(
                                item.read
                                    ? CinemaTheme.surface
                                    : CinemaTheme.gold.opacity(0.10)
                            )
                        }
                    }
                    .scrollContentBackground(.hidden)
                    .refreshable {
                        await appState.refreshNotifications()
                    }
                }
            }
            .navigationTitle("Review Alerts")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    if appState.unreadNotificationCount > 0 {
                        Button("Mark All Read") {
                            Haptics.light()
                            Task { await appState.markAllNotificationsRead() }
                        }
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(CinemaTheme.goldText)
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") {
                        dismiss()
                    }
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
        .task {
            await appState.refreshNotifications()
        }
    }
}
