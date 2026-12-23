import UIKit
import UserNotifications

extension Notification.Name {
    static let cineMontageOpenSlug = Notification.Name("com.thecinemontage.openSlug")
    static let cineMontageRefreshAlerts = Notification.Name("com.thecinemontage.refreshAlerts")
}

@MainActor
final class PushNotificationManager {
    static let shared = PushNotificationManager()

    private let tokenDefaultsKey = "com.thecinemontage.apnsDeviceToken"
    private(set) var cachedDeviceToken: String?
    /// Persists deep-link slugs received during cold-launch before SwiftUI subscribes to NotificationCenter.
    private(set) var pendingSlug: String?

    private init() {
        self.cachedDeviceToken = UserDefaults.standard.string(forKey: tokenDefaultsKey)
    }

    func queueDeepLink(slug: String) {
        let trimmed = slug.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        pendingSlug = trimmed
        NotificationCenter.default.post(
            name: .cineMontageOpenSlug,
            object: nil,
            userInfo: ["slug": trimmed]
        )
    }

    func consumePendingSlug() -> String? {
        defer { pendingSlug = nil }
        return pendingSlug
    }

    func requestPermissionIfNeeded() async {
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()

        switch settings.authorizationStatus {
        case .notDetermined:
            let granted = (try? await center.requestAuthorization(options: [.alert, .badge, .sound])) ?? false
            if granted {
                UIApplication.shared.registerForRemoteNotifications()
            }
        case .authorized, .provisional, .ephemeral:
            UIApplication.shared.registerForRemoteNotifications()
        case .denied:
            break
        @unknown default:
            break
        }
    }

    func handleRegisteredTokenData(_ deviceToken: Data) {
        let hexToken = deviceToken.map { String(format: "%02x", $0) }.joined()
        cachedDeviceToken = hexToken
        UserDefaults.standard.set(hexToken, forKey: tokenDefaultsKey)

        Task {
            await syncCachedTokenIfSignedIn()
        }
    }

    func syncCachedTokenIfSignedIn() async {
        guard let token = cachedDeviceToken, !token.isEmpty else { return }
        guard KeychainHelper.loadToken() != nil else { return }

        #if DEBUG
        let isSandbox = true
        #else
        let isSandbox = false
        #endif

        try? await APIClient.shared.registerPushDeviceToken(token, sandbox: isSandbox)
    }

    func unregisterOnSignOut() async {
        guard let token = cachedDeviceToken, !token.isEmpty else { return }
        guard KeychainHelper.loadToken() != nil else { return }
        try? await APIClient.shared.unregisterPushDeviceToken(token)
    }
}

final class PushAppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate, @unchecked Sendable {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self

        // Handle cold-launch directly from an APNs notification payload
        if let remotePayload = launchOptions?[.remoteNotification] as? [AnyHashable: Any],
           let slug = remotePayload["slug"] as? String,
           !slug.isEmpty {
            Task { @MainActor in
                PushNotificationManager.shared.queueDeepLink(slug: slug)
            }
        }
        return true
    }

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
    ) {
        Task { @MainActor in
            PushNotificationManager.shared.handleRegisteredTokenData(deviceToken)
        }
    }

    func application(
        _ application: UIApplication,
        didFailToRegisterForRemoteNotificationsWithError error: Error
    ) {
        // Simulator or denied push — in-app Notification Bell continues working seamlessly
    }

    // Show notification banner & sound even while app is open in foreground
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        await MainActor.run {
            NotificationCenter.default.post(name: .cineMontageRefreshAlerts, object: nil)
        }
        return [.banner, .sound, .badge]
    }

    // Deep-link straight to the movie/series review when user taps a push notification
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        let userInfo = response.notification.request.content.userInfo
        let slug = (userInfo["slug"] as? String)
            ?? ((userInfo["data"] as? [AnyHashable: Any])?["slug"] as? String)
        await MainActor.run {
            NotificationCenter.default.post(name: .cineMontageRefreshAlerts, object: nil)
            if let slug, !slug.isEmpty {
                PushNotificationManager.shared.queueDeepLink(slug: slug)
            }
        }
    }
}
