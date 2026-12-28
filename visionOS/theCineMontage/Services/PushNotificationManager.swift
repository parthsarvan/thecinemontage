import Observation
import UIKit
import UserNotifications

extension Notification.Name {
    static let cineMontageOpenSlug = Notification.Name("com.thecinemontage.openSlug")
    static let cineMontageRefreshAlerts = Notification.Name("com.thecinemontage.refreshAlerts")
}

@MainActor
@Observable
final class PushNotificationManager {
    static let shared = PushNotificationManager()

    private let tokenDefaultsKey = "com.thecinemontage.apnsDeviceToken"
    private(set) var cachedDeviceToken: String?
    /// Persists deep-link slugs received during cold-launch or background tap until RootTabView consumes them.
    var pendingSlug: String?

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
    override init() {
        super.init()
        // Register delegate as early as possible so iOS never drops cold-launch notification taps
        UNUserNotificationCenter.current().delegate = self
    }

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self

        // Handle cold-launch directly from an APNs notification payload synchronously before SwiftUI mounts
        if let remotePayload = launchOptions?[.remoteNotification] as? [AnyHashable: Any],
           let slug = Self.extractSlug(from: remotePayload) {
            PushNotificationManager.shared.queueDeepLink(slug: slug)
        }
        return true
    }

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
    ) {
        DispatchQueue.main.async {
            MainActor.assumeIsolated {
                PushNotificationManager.shared.handleRegisteredTokenData(deviceToken)
            }
        }
    }

    func application(
        _ application: UIApplication,
        didFailToRegisterForRemoteNotificationsWithError error: Error
    ) {
        // Simulator or denied push — in-app Notification Bell continues working seamlessly
    }

    /// IMPORTANT: Use completion-handler UNUserNotificationCenterDelegate methods (not Swift `async`
    /// overloads) under Swift 6 to avoid the iOS 18+ `_dispatch_assert_queue_fail` / SIGTRAP crash
    /// when tapping a notification on lock screen or banner.
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        DispatchQueue.main.async {
            NotificationCenter.default.post(name: .cineMontageRefreshAlerts, object: nil)
        }
        completionHandler([.banner, .sound, .badge])
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let slug = Self.extractSlug(from: response.notification.request.content.userInfo)

        DispatchQueue.main.async {
            NotificationCenter.default.post(name: .cineMontageRefreshAlerts, object: nil)
            if let slug, !slug.isEmpty {
                MainActor.assumeIsolated {
                    PushNotificationManager.shared.queueDeepLink(slug: slug)
                }
            }
        }
        completionHandler()
    }

    nonisolated private static func extractSlug(from userInfo: [AnyHashable: Any]) -> String? {
        if let direct = userInfo["slug"] as? String {
            let trimmed = direct.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty { return trimmed }
        }
        if let nested = (userInfo["data"] as? [AnyHashable: Any])?["slug"] as? String {
            let trimmed = nested.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty { return trimmed }
        }
        if let apsCustom = (userInfo["aps"] as? [AnyHashable: Any])?["slug"] as? String {
            let trimmed = apsCustom.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty { return trimmed }
        }
        return nil
    }
}
