import Foundation

enum APIError: LocalizedError {
    case invalidURL
    case serverError(String)
    case unauthorized
    case decodingFailed
    case network(String)

    var errorDescription: String? {
        switch self {
        case .invalidURL: return "Invalid server URL."
        case .serverError(let msg): return msg
        case .unauthorized: return "Please sign in to continue."
        case .decodingFailed: return "Unexpected response from server."
        case .network(let msg): return msg
        }
    }
}

actor APIClient {
    static let shared = APIClient()

    /// Production API hosted on AWS EC2 (`https://thecinemontage.com`).
    let baseURL = "https://thecinemontage.com"

    private let session: URLSession
    private let decoder: JSONDecoder

    init() {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 20
        config.timeoutIntervalForResource = 45
        config.urlCache = URLCache(
            memoryCapacity: 80 * 1024 * 1024,
            diskCapacity: 300 * 1024 * 1024
        )
        self.session = URLSession(configuration: config)
        self.decoder = JSONDecoder()
    }

    private func makeRequest(
        path: String,
        method: String = "GET",
        body: [String: Any]? = nil,
        requiresAuth: Bool = false
    ) throws -> URLRequest {
        guard let url = URL(string: "\(baseURL)\(path)") else {
            throw APIError.invalidURL
        }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("no-cache", forHTTPHeaderField: "Cache-Control")

        if let token = KeychainHelper.loadToken(), !token.isEmpty {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        } else if requiresAuth {
            throw APIError.unauthorized
        }

        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        return request
    }

    private func send<T: Decodable>(_ request: URLRequest) async throws -> T {
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw APIError.network(error.localizedDescription)
        }

        guard let http = response as? HTTPURLResponse else {
            throw APIError.network("Invalid HTTP response.")
        }

        if http.statusCode == 401 {
            if let apiErr = try? decoder.decode(APIErrorBody.self, from: data), let msg = apiErr.error {
                throw APIError.serverError(msg)
            }
            throw APIError.unauthorized
        }

        if !(200...299).contains(http.statusCode) {
            if let apiErr = try? decoder.decode(APIErrorBody.self, from: data), let msg = apiErr.error {
                throw APIError.serverError(msg)
            }
            throw APIError.serverError("Request failed (HTTP \(http.statusCode)).")
        }

        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            throw APIError.decodingFailed
        }
    }

    // MARK: - Feeds & Catalog
    func fetchFeed(type: MediaType? = nil) async throws -> HomeFeedDTO {
        let path = type.map { "/api/feed?type=\($0.rawValue)" } ?? "/api/feed"
        let req = try makeRequest(path: path)
        let res: FeedResponse = try await send(req)
        return res.feed
    }

    func fetchAllTitles(includeUpcoming: Bool = true) async throws -> [PublicTitleDTO] {
        let path = includeUpcoming ? "/api/titles?includeUpcoming=true" : "/api/titles"
        let req = try makeRequest(path: path)
        let res: TitlesResponse = try await send(req)
        return res.titles
    }

    /// Smart server-filtered catalog fetch for instant "See All ->" navigation (pulls only matching rows).
    func fetchFilteredTitles(
        type: MediaType? = nil,
        status: ExploreReleaseStatus = .released,
        source: ExploreScoreSource = .founders,
        tier: VerdictTier? = nil,
        windowDays: Int? = nil
    ) async throws -> TitlesResponse {
        var queryItems: [String] = []
        if let type {
            queryItems.append("type=\(type.rawValue)")
        }
        switch status {
        case .upcoming:
            queryItems.append("upcoming=true")
        case .all:
            queryItems.append("includeUpcoming=true")
        case .released:
            break
        }
        if status != .upcoming, source == .critics {
            queryItems.append("source=critics")
        }
        if status != .upcoming, let windowDays, windowDays == 30 || windowDays == 60 {
            queryItems.append("window=\(windowDays)d")
        }
        if status != .upcoming, let tier {
            queryItems.append("tier=\(tier.rawValue)")
        }
        let suffix = queryItems.isEmpty ? "" : "?\(queryItems.joined(separator: "&"))"
        let req = try makeRequest(path: "/api/titles\(suffix)")
        return try await send(req)
    }

    func fetchTitleDetail(slug: String) async throws -> TitleDetailResponse {
        let encoded = slug.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? slug
        let req = try makeRequest(path: "/api/titles/\(encoded)")
        return try await send(req)
    }

    // MARK: - Auth
    func fetchMe() async throws -> AuthUser? {
        let req = try makeRequest(path: "/api/auth/me")
        let res: MeResponse = try await send(req)
        return res.user
    }

    func login(email: String, password: String) async throws -> AuthResponse {
        let req = try makeRequest(
            path: "/api/auth/login",
            method: "POST",
            body: ["email": email, "password": password]
        )
        return try await send(req)
    }

    func register(name: String, email: String, password: String) async throws -> AuthResponse {
        let req = try makeRequest(
            path: "/api/auth/register",
            method: "POST",
            body: ["name": name, "email": email, "password": password]
        )
        return try await send(req)
    }

    struct ForgotPasswordResponse: Codable {
        let ok: Bool?
        let message: String?
        let expiresInMinutes: Int?
        let cooldownSeconds: Int?
    }

    func requestPasswordReset(email: String) async throws -> ForgotPasswordResponse {
        let req = try makeRequest(
            path: "/api/auth/forgot-password",
            method: "POST",
            body: ["email": email]
        )
        return try await send(req)
    }

    func resetPassword(email: String, code: String, newPassword: String) async throws -> AuthResponse {
        let req = try makeRequest(
            path: "/api/auth/reset-password",
            method: "POST",
            body: [
                "email": email,
                "code": code,
                "newPassword": newPassword,
            ]
        )
        return try await send(req)
    }

    // MARK: - The Room & Critic Reviews (Supports Per-Season TV Reviews!)
    func submitReview(
        slug: String,
        score: Double,
        comment: String,
        seasonNumber: Int = 0,
        externalReviewUrl: String? = nil
    ) async throws -> ReviewSaveResponse {
        let encoded = slug.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? slug
        var body: [String: Any] = [
            "score": score,
            "comment": comment,
            "seasonNumber": seasonNumber,
        ]
        if let externalReviewUrl {
            body["externalReviewUrl"] = externalReviewUrl
        }
        let req = try makeRequest(
            path: "/api/titles/\(encoded)/reviews",
            method: "POST",
            body: body,
            requiresAuth: true
        )
        return try await send(req)
    }

    func deleteMyReview(slug: String, reviewId: String? = nil) async throws -> ReviewDeleteResponse {
        let encoded = slug.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? slug
        let suffix: String
        if let reviewId, !reviewId.isEmpty,
           let encodedId = reviewId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) {
            suffix = "?reviewId=\(encodedId)"
        } else {
            suffix = ""
        }
        let req = try makeRequest(
            path: "/api/titles/\(encoded)/reviews\(suffix)",
            method: "DELETE",
            requiresAuth: true
        )
        return try await send(req)
    }

    // MARK: - Founding Approved Critics Directory
    func fetchCriticsDirectory() async throws -> CriticsDirectoryResponse {
        let req = try makeRequest(path: "/api/critics")
        return try await send(req)
    }

    // MARK: - Profile Photo Upload / Remove
    func uploadAvatar(jpegData: Data) async throws -> AvatarUploadResponse {
        guard let url = URL(string: "\(baseURL)/api/account/avatar") else {
            throw APIError.invalidURL
        }
        guard let token = KeychainHelper.loadToken(), !token.isEmpty else {
            throw APIError.unauthorized
        }

        let boundary = "Boundary-\(UUID().uuidString)"
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")

        var body = Data()
        body.append("--\(boundary)\r\n".data(using: .utf8)!)
        body.append("Content-Disposition: form-data; name=\"file\"; filename=\"avatar.jpg\"\r\n".data(using: .utf8)!)
        body.append("Content-Type: image/jpeg\r\n\r\n".data(using: .utf8)!)
        body.append(jpegData)
        body.append("\r\n--\(boundary)--\r\n".data(using: .utf8)!)
        request.httpBody = body

        return try await send(request)
    }

    func removeAvatar() async throws -> AvatarUploadResponse {
        let req = try makeRequest(
            path: "/api/account/avatar",
            method: "DELETE",
            requiresAuth: true
        )
        return try await send(req)
    }

    // MARK: - Watchlist
    func fetchWatchlist() async throws -> WatchlistResponse {
        let req = try makeRequest(path: "/api/watchlist")
        return try await send(req)
    }

    func toggleWatchlist(titleId: String) async throws -> Bool {
        let req = try makeRequest(
            path: "/api/watchlist",
            method: "POST",
            body: ["titleId": titleId],
            requiresAuth: true
        )
        let res: WatchlistToggleResponse = try await send(req)
        return res.inWatchlist
    }

    func removeFromWatchlist(titleId: String) async throws {
        let encoded = titleId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? titleId
        let req = try makeRequest(
            path: "/api/watchlist?titleId=\(encoded)",
            method: "DELETE",
            requiresAuth: true
        )
        let _: WatchlistToggleResponse = try await send(req)
    }

    // MARK: - Upcoming Notify Me & Review Alerts
    func fetchNotifying() async throws -> NotifyListResponse {
        let req = try makeRequest(path: "/api/upcoming/notify")
        return try await send(req)
    }

    func toggleNotify(titleId: String) async throws -> NotifyToggleResponse {
        let req = try makeRequest(
            path: "/api/upcoming/notify",
            method: "POST",
            body: ["titleId": titleId],
            requiresAuth: true
        )
        return try await send(req)
    }

    func fetchNotifications() async throws -> NotificationsResponse {
        let req = try makeRequest(path: "/api/notifications")
        return try await send(req)
    }

    func markNotificationRead(id: String) async throws -> Int {
        let req = try makeRequest(
            path: "/api/notifications",
            method: "PATCH",
            body: ["id": id],
            requiresAuth: true
        )
        let res: NotificationReadResponse = try await send(req)
        return res.unreadCount
    }

    func markAllNotificationsRead() async throws -> Int {
        let req = try makeRequest(
            path: "/api/notifications",
            method: "PATCH",
            body: ["markAll": true],
            requiresAuth: true
        )
        let res: NotificationReadResponse = try await send(req)
        return res.unreadCount
    }

    // MARK: - Native Apple APNs Push Device Registration
    func registerPushDeviceToken(_ token: String, sandbox: Bool) async throws {
        let req = try makeRequest(
            path: "/api/devices",
            method: "POST",
            body: [
                "token": token,
                "platform": "IOS",
                "sandbox": sandbox
            ],
            requiresAuth: true
        )
        let _: DeviceRegisterResponse = try await send(req)
    }

    func unregisterPushDeviceToken(_ token: String) async throws {
        let req = try makeRequest(
            path: "/api/devices",
            method: "DELETE",
            body: ["token": token],
            requiresAuth: true
        )
        let _: DeviceRegisterResponse = try await send(req)
    }

    // MARK: - Account & Permanent Deletion (App Store 5.1.1(v))
    func fetchAccount() async throws -> AccountDetailsDTO {
        let req = try makeRequest(path: "/api/account", requiresAuth: true)
        let res: AccountResponse = try await send(req)
        return res.account
    }

    func updateDisplayName(_ name: String) async throws -> AuthUser {
        let req = try makeRequest(
            path: "/api/account",
            method: "PATCH",
            body: ["name": name],
            requiresAuth: true
        )
        let res: AccountUpdateResponse = try await send(req)
        return res.user
    }

    func updateCriticBio(_ bio: String) async throws -> CriticBioSaveResponse {
        let req = try makeRequest(
            path: "/api/account",
            method: "PATCH",
            body: ["criticBio": bio],
            requiresAuth: true
        )
        return try await send(req)
    }

    func submitPendingCriticLinks(_ linksText: String) async throws -> CriticLinksSubmitResponse {
        let req = try makeRequest(
            path: "/api/account",
            method: "PATCH",
            body: ["pendingCriticLinks": linksText],
            requiresAuth: true
        )
        return try await send(req)
    }

    func cancelPendingCriticLinks() async throws {
        let req = try makeRequest(
            path: "/api/account",
            method: "PATCH",
            body: ["cancelPendingLinks": true],
            requiresAuth: true
        )
        let _: BasicOkResponse = try await send(req)
    }

    func changePassword(currentPassword: String, newPassword: String) async throws {
        let req = try makeRequest(
            path: "/api/account/password",
            method: "POST",
            body: [
                "currentPassword": currentPassword,
                "newPassword": newPassword
            ],
            requiresAuth: true
        )
        let _: BasicOkResponse = try await send(req)
    }

    func deleteAccount(password: String, confirmation: String) async throws {
        let req = try makeRequest(
            path: "/api/account",
            method: "DELETE",
            body: [
                "password": password,
                "confirmation": confirmation
            ],
            requiresAuth: true
        )
        let _: BasicOkResponse = try await send(req)
    }

    // MARK: - 1-Tap Native OAuth (Apple & Google)
    func fetchOAuthStatus() async throws -> OAuthStatusResponse {
        let req = try makeRequest(path: "/api/auth/oauth/status")
        return try await send(req)
    }

    func signInWithAppleNative(identityToken: String, name: String?) async throws -> AuthResponse {
        var payload: [String: Any] = ["identityToken": identityToken]
        if let name, !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            payload["name"] = name
        }
        let req = try makeRequest(
            path: "/api/auth/apple/native",
            method: "POST",
            body: payload
        )
        return try await send(req)
    }

    // MARK: - Tonight's Pick (10-Second Finder)
    func fetchPicks(
        platform: String,
        type: String,
        lang: String,
        genre: String,
        minScore: String
    ) async throws -> PicksResponse {
        var comps = URLComponents()
        comps.path = "/api/picks"
        comps.queryItems = [
            URLQueryItem(name: "platform", value: platform),
            URLQueryItem(name: "type", value: type),
            URLQueryItem(name: "lang", value: lang),
            URLQueryItem(name: "genre", value: genre),
            URLQueryItem(name: "minScore", value: minScore),
        ]
        let path = comps.string ?? "/api/picks"
        let req = try makeRequest(path: path)
        return try await send(req)
    }

    // MARK: - Member Profiles, Follow, Remove Follower & Block
    func fetchMemberProfile(id: String) async throws -> MemberPublicProfileDTO {
        let encoded = id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? id
        let req = try makeRequest(path: "/api/members/\(encoded)")
        let res: MemberProfileResponse = try await send(req)
        return res.member
    }

    func fetchMemberConnections(id: String, tab: String) async throws -> [MemberConnectionDTO] {
        let encoded = id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? id
        let req = try makeRequest(path: "/api/members/\(encoded)/connections?tab=\(tab)")
        let res: MemberConnectionsResponse = try await send(req)
        return res.users
    }

    func toggleFollow(memberId: String) async throws -> FollowToggleResponse {
        let encoded = memberId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? memberId
        let req = try makeRequest(
            path: "/api/members/\(encoded)/follow",
            method: "POST",
            requiresAuth: true
        )
        return try await send(req)
    }

    func fetchFollowingIds() async throws -> [String] {
        let req = try makeRequest(path: "/api/members/following")
        let res: FollowingIdsResponse = try await send(req)
        return res.followingIds
    }

    func removeFollower(followerId: String) async throws -> RemoveFollowerResponse {
        let encoded = followerId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? followerId
        let req = try makeRequest(
            path: "/api/members/followers/\(encoded)",
            method: "DELETE",
            requiresAuth: true
        )
        return try await send(req)
    }

    func fetchBlockedUsers() async throws -> BlockedUsersResponse {
        let req = try makeRequest(path: "/api/members/blocked")
        return try await send(req)
    }

    func blockUser(memberId: String) async throws -> Bool {
        let encoded = memberId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? memberId
        let req = try makeRequest(
            path: "/api/members/\(encoded)/block",
            method: "POST",
            requiresAuth: true
        )
        let res: BlockToggleResponse = try await send(req)
        return res.blocked
    }

    func unblockUser(memberId: String) async throws -> Bool {
        let encoded = memberId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? memberId
        let req = try makeRequest(
            path: "/api/members/\(encoded)/block",
            method: "DELETE",
            requiresAuth: true
        )
        let res: BlockToggleResponse = try await send(req)
        return res.blocked
    }

    // MARK: - Watch Diary & CineMontage Wrapped
    func fetchDiary() async throws -> [String: DiaryEntrySummaryDTO] {
        let req = try makeRequest(path: "/api/diary")
        let res: DiaryListResponse = try await send(req)
        return res.byTitleId
    }

    func logDiary(titleId: String, venue: WatchVenue) async throws -> DiaryEntrySummaryDTO {
        let req = try makeRequest(
            path: "/api/diary",
            method: "POST",
            body: ["titleId": titleId, "venue": venue.rawValue],
            requiresAuth: true
        )
        let res: DiarySaveResponse = try await send(req)
        return DiaryEntrySummaryDTO(venue: res.entry.venue, watchedOn: res.entry.watchedOn)
    }

    func removeDiary(titleId: String) async throws {
        let encoded = titleId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? titleId
        let req = try makeRequest(
            path: "/api/diary?titleId=\(encoded)",
            method: "DELETE",
            requiresAuth: true
        )
        let _: BasicOkResponse = try await send(req)
    }

    func fetchWrapped(year: Int) async throws -> WrappedDTO {
        let req = try makeRequest(path: "/api/wrapped?year=\(year)", requiresAuth: true)
        let res: WrappedResponse = try await send(req)
        return res.wrapped
    }

    // MARK: - Cast Actor Profile & Filmography (v1.5)
    func fetchCastProfile(
        personId: Int?,
        name: String,
        releaseDate: String?,
        releaseYear: Int,
        excludeSlug: String
    ) async throws -> CastProfileResponse {
        var comps = URLComponents()
        comps.path = "/api/cast"
        var items: [URLQueryItem] = [
            URLQueryItem(name: "name", value: name),
            URLQueryItem(name: "releaseYear", value: String(releaseYear)),
            URLQueryItem(name: "excludeSlug", value: excludeSlug),
            URLQueryItem(name: "filmography", value: "1"),
        ]
        if let personId {
            items.insert(URLQueryItem(name: "personId", value: String(personId)), at: 0)
        }
        if let releaseDate {
            items.append(URLQueryItem(name: "releaseDate", value: releaseDate))
        }
        comps.queryItems = items
        let path = comps.string ?? "/api/cast"
        let req = try makeRequest(path: path)
        return try await send(req)
    }

    // MARK: - Email Verification OTP & Approved Critics (v1.5)
    func sendEmailVerificationCode() async throws -> EmailVerifySendResponse {
        let req = try makeRequest(
            path: "/api/account/verify-email/send",
            method: "POST",
            requiresAuth: true
        )
        return try await send(req)
    }

    func confirmEmailVerificationCode(_ code: String) async throws -> EmailVerifyConfirmResponse {
        let req = try makeRequest(
            path: "/api/account/verify-email/confirm",
            method: "POST",
            body: ["code": code],
            requiresAuth: true
        )
        return try await send(req)
    }

    func fetchCriticApplication() async throws -> CriticApplicationDTO? {
        let req = try makeRequest(
            path: "/api/account/critic-application",
            requiresAuth: true
        )
        let res: CriticApplicationResponse = try await send(req)
        return res.application
    }

    func submitCriticApplication(
        publicationName: String,
        existingPlatforms: String,
        portfolioLinks: String,
        bio: String
    ) async throws -> CriticApplicationResponse {
        let req = try makeRequest(
            path: "/api/account/critic-application",
            method: "POST",
            body: [
                "publicationName": publicationName,
                "existingPlatforms": existingPlatforms,
                "portfolioLinks": portfolioLinks,
                "bio": bio,
            ],
            requiresAuth: true
        )
        return try await send(req)
    }

    // MARK: - Cinema & TV News (v1.12)
    func fetchNews(
        category: String = "ALL",
        query: String = "",
        page: Int = 1,
        limit: Int = 28
    ) async throws -> NewsFeedResponse {
        var comps = URLComponents()
        comps.path = "/api/news"
        var items: [URLQueryItem] = [
            URLQueryItem(name: "category", value: category),
            URLQueryItem(name: "page", value: String(page)),
            URLQueryItem(name: "limit", value: String(limit)),
        ]
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty {
            items.append(URLQueryItem(name: "q", value: trimmed))
        }
        comps.queryItems = items
        let path = comps.string ?? "/api/news"
        let req = try makeRequest(path: path)
        return try await send(req)
    }
}
