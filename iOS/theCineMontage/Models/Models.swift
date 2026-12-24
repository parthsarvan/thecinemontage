import Foundation

/// Cached, thread-safe date parsing/formatting utilities to avoid allocating
/// DateFormatter instances inside SwiftUI scroll cells (critical for 120Hz ProMotion).
enum CineDateFormatters {
    private static let lock = NSLock()

    private static let ymdParser: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        f.timeZone = TimeZone(secondsFromGMT: 0)
        return f
    }()

    private static let shortMonthDay: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "MMM d"
        f.timeZone = TimeZone(secondsFromGMT: 0)
        return f
    }()

    private static let monthYear: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "MMM yyyy"
        f.timeZone = TimeZone(secondsFromGMT: 0)
        return f
    }()

    private static let fullDate: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "MMMM d, yyyy"
        f.timeZone = TimeZone(secondsFromGMT: 0)
        return f
    }()

    private static let mediumDate: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "MMM d, yyyy"
        return f
    }()

    private nonisolated(unsafe) static let isoFractional: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    private nonisolated(unsafe) static let isoStandard: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()

    static func parseYMD(_ value: String) -> Date? {
        lock.withLock { ymdParser.date(from: value) }
    }

    static func parseISO(_ value: String) -> Date? {
        lock.withLock {
            isoFractional.date(from: value) ?? isoStandard.date(from: value)
        }
    }

    static func formatShortMonthDay(_ date: Date) -> String {
        lock.withLock { shortMonthDay.string(from: date) }
    }

    static func formatMonthYear(_ date: Date) -> String {
        lock.withLock { monthYear.string(from: date) }
    }

    static func formatFullDate(_ date: Date) -> String {
        lock.withLock { fullDate.string(from: date) }
    }

    static func formatMediumDate(_ date: Date) -> String {
        lock.withLock { mediumDate.string(from: date) }
    }
}

struct CastDetailDTO: Codable, Hashable, Identifiable {
    var id: String { "\(name)-\(character ?? "")" }
    let name: String
    let character: String?
    let profileUrl: String?

    var initials: String {
        let parts = name.split(separator: " ").prefix(2)
        return parts.compactMap { $0.first }.map(String.init).joined().uppercased()
    }
}

struct WatchProviderDTO: Codable, Hashable, Identifiable {
    var id: String { "\(name)-\(type)" }
    let name: String
    let logoUrl: String?
    let type: String // "THEATER" | "STREAM" | "RENT"

    var isTheater: Bool { type == "THEATER" }
    var isRent: Bool { type == "RENT" }
}

struct PublicTitleDTO: Codable, Hashable, Identifiable {
    let id: String
    let slug: String
    let title: String
    let type: MediaType
    let releaseYear: Int
    let releaseDate: String?
    let runtime: String?
    let status: String?
    let language: String
    let budget: Double?
    let revenue: Double?
    let genres: [String]
    let castMembers: [String]
    let castDetails: [CastDetailDTO]
    let intro: String
    let posterUrl: String
    let backdropUrl: String?
    let trailerKey: String?
    let watchProviders: [WatchProviderDTO]?
    let isFeatured: Bool
    let isUpcoming: Bool?
    let notifyCount: Int?
    let foundersCutScore: Double
    let foundersCutVerdict: VerdictInfo
    let foundersCutReview: String?
    let roomScore: Double?
    let roomVerdict: VerdictInfo?
    let roomReviewCount: Int
    let createdAt: String

    var isUpcomingRelease: Bool {
        isUpcoming ?? false
    }

    var waitingCount: Int {
        notifyCount ?? 0
    }

    var watchProvidersList: [WatchProviderDTO] {
        watchProviders ?? []
    }

    var cleanTrailerKey: String? {
        guard let key = trailerKey?.trimmingCharacters(in: .whitespacesAndNewlines),
              key.count == 11 else { return nil }
        return key
    }

    private var parsedReleaseDate: Date? {
        guard let releaseDate else { return nil }
        return CineDateFormatters.parseYMD(releaseDate)
    }

    var formattedReleaseBadge: String {
        if let date = parsedReleaseDate {
            return isUpcomingRelease
                ? CineDateFormatters.formatShortMonthDay(date)
                : CineDateFormatters.formatMonthYear(date)
        }
        return String(releaseYear)
    }

    var formattedFullReleaseDate: String {
        if let date = parsedReleaseDate {
            return CineDateFormatters.formatFullDate(date)
        }
        return String(releaseYear)
    }

    var daysUntilRelease: Int? {
        guard let date = parsedReleaseDate else { return nil }
        let seconds = date.timeIntervalSinceNow
        return Int(ceil(seconds / 86_400.0))
    }

    var countdownBadge: String {
        guard let days = daysUntilRelease else { return "Coming Soon" }
        if days <= 0 { return "Releasing Now" }
        if days == 1 { return "Tomorrow" }
        if days <= 30 { return "In \(days) Days" }
        return formattedReleaseBadge
    }

    var releaseTimestamp: TimeInterval {
        if let d = parsedReleaseDate {
            return d.timeIntervalSince1970
        }
        var comps = DateComponents()
        comps.year = releaseYear
        comps.month = 1
        comps.day = 1
        return Calendar(identifier: .gregorian).date(from: comps)?.timeIntervalSince1970 ?? 0
    }

    var webShareURL: URL {
        URL(string: "https://thecinemontage.com/title/\(slug)") ?? URL(string: "https://thecinemontage.com")!
    }

    var noSpoilerShareMessage: String {
        if isUpcomingRelease {
            return "\"\(title)\" is Coming Soon on theCineMontage — tap Notify Me to get alerted when The Founder's Cut verdict drops!"
        }
        return "Check out the review for \"\(title)\" on theCineMontage — see The Founder's Cut & The Room verdict!"
    }
}

struct RoomReviewDTO: Codable, Hashable, Identifiable {
    let id: String
    let titleId: String
    let userId: String
    let userName: String
    let score: Double
    let comment: String?
    let createdAt: String
    let updatedAt: String

    var relativeTime: String {
        let date = CineDateFormatters.parseISO(updatedAt) ?? CineDateFormatters.parseISO(createdAt)
        guard let date else { return "" }
        let mins = max(1, Int(Date().timeIntervalSince(date) / 60))
        if mins < 60 { return "\(mins)m ago" }
        let hrs = mins / 60
        if hrs < 24 { return "\(hrs)h ago" }
        let days = hrs / 24
        if days < 30 { return "\(days)d ago" }
        return CineDateFormatters.formatMediumDate(date)
    }
}

struct HomeFeedDTO: Codable {
    let heroTitles: [PublicTitleDTO]
    let upcomingTitles: [PublicTitleDTO]?
    let latestTitles: [PublicTitleDTO]
    let latest30DayCount: Int
    let premiumRecentTitles: [PublicTitleDTO]
    let premium60DayCount: Int
    let topRatedTitles: [PublicTitleDTO]
    let bigScreenPicks: [PublicTitleDTO]
    let flexPicks: [PublicTitleDTO]
    let homeOnlyPicks: [PublicTitleDTO]
    let movies: [PublicTitleDTO]
    let tvSeries: [PublicTitleDTO]
    let couchAndWeekend: [PublicTitleDTO]

    var upcomingList: [PublicTitleDTO] {
        upcomingTitles ?? []
    }

    func replacing(_ updated: PublicTitleDTO) -> HomeFeedDTO {
        func swap(_ list: [PublicTitleDTO]) -> [PublicTitleDTO] {
            list.map { $0.id == updated.id ? updated : $0 }
        }
        return HomeFeedDTO(
            heroTitles: swap(heroTitles),
            upcomingTitles: upcomingTitles.map(swap),
            latestTitles: swap(latestTitles),
            latest30DayCount: latest30DayCount,
            premiumRecentTitles: swap(premiumRecentTitles),
            premium60DayCount: premium60DayCount,
            topRatedTitles: swap(topRatedTitles),
            bigScreenPicks: swap(bigScreenPicks),
            flexPicks: swap(flexPicks),
            homeOnlyPicks: swap(homeOnlyPicks),
            movies: swap(movies),
            tvSeries: swap(tvSeries),
            couchAndWeekend: swap(couchAndWeekend)
        )
    }
}

struct AppNotificationDTO: Codable, Hashable, Identifiable {
    let id: String
    let type: String
    let heading: String
    let message: String
    let linkSlug: String?
    let posterUrl: String?
    let read: Bool
    let createdAt: String

    var relativeTime: String {
        guard let date = CineDateFormatters.parseISO(createdAt) else { return "" }
        let mins = max(1, Int(Date().timeIntervalSince(date) / 60))
        if mins < 60 { return "\(mins)m ago" }
        let hrs = mins / 60
        if hrs < 24 { return "\(hrs)h ago" }
        return "\(hrs / 24)d ago"
    }
}

struct AuthUser: Codable, Hashable {
    let userId: String
    let email: String
    let name: String
    let role: String

    var isAdmin: Bool { role == "ADMIN" }
}

struct AccountReviewTitleRef: Codable, Hashable {
    let id: String
    let slug: String
    let title: String
    let type: MediaType
    let posterUrl: String
    let releaseYear: Int
}

struct AccountReviewDTO: Codable, Hashable, Identifiable {
    let id: String
    let score: Double
    let comment: String?
    let updatedAt: String
    let title: AccountReviewTitleRef
}

struct AccountDetailsDTO: Codable {
    let userId: String
    let email: String
    let name: String
    let role: String
    let hasOAuthProvider: Bool?
    let createdAt: String
    let reviewCount: Int
    let reviews: [AccountReviewDTO]

    var isOAuthUser: Bool { hasOAuthProvider ?? false }
}

// MARK: - Watch Diary, Wrapped, Picks, Member Profiles, Follow & Block (v1.3)
enum WatchVenue: String, Codable, CaseIterable, Identifiable, Hashable {
    case imax = "IMAX"
    case theater = "THEATER"
    case couch = "COUCH"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .imax: return "IMAX / Dolby"
        case .theater: return "Theater"
        case .couch: return "Couch / Home"
        }
    }

    var shortLabel: String {
        switch self {
        case .imax: return "IMAX"
        case .theater: return "Theater"
        case .couch: return "Couch"
        }
    }

    var sfSymbol: String {
        switch self {
        case .imax: return "sparkles.tv.fill"
        case .theater: return "ticket.fill"
        case .couch: return "sofa.fill"
        }
    }
}

struct DiaryEntrySummaryDTO: Codable, Hashable {
    let venue: WatchVenue
    let watchedOn: String
}

struct DiaryEntryRecordDTO: Codable, Hashable {
    let id: String
    let titleId: String
    let venue: WatchVenue
    let watchedOn: String
}

struct DiaryListResponse: Codable {
    let byTitleId: [String: DiaryEntrySummaryDTO]
}

struct DiarySaveResponse: Codable {
    let entry: DiaryEntryRecordDTO
}

struct PicksResponse: Codable {
    let totalMatches: Int
    let picks: [PublicTitleDTO]
}

struct TasteMatchDTO: Codable, Hashable {
    let percentage: Int
    let sharedCount: Int
}

struct MemberReviewTitleDTO: Codable, Hashable {
    let id: String
    let slug: String
    let title: String
    let type: MediaType
    let releaseYear: Int
    let posterUrl: String
    let language: String
    let foundersCutScore: Double
    let foundersCutVerdict: VerdictInfo
}

struct MemberPublicReviewDTO: Codable, Hashable, Identifiable {
    let id: String
    let score: Double
    let verdict: VerdictInfo
    let comment: String?
    let createdAt: String
    let updatedAt: String
    let title: MemberReviewTitleDTO
}

struct MemberPublicProfileDTO: Codable, Hashable, Identifiable {
    let id: String
    let name: String
    let memberSince: String
    let reviewCount: Int
    let movieCount: Int
    let seriesCount: Int
    let averageScore: Double?
    let followerCount: Int
    let followingCount: Int
    let isFollowing: Bool
    let isSelf: Bool
    let isBlockedByViewer: Bool
    let viewerIsBlocked: Bool
    let tasteMatch: TasteMatchDTO?
    let reviews: [MemberPublicReviewDTO]
}

struct MemberProfileResponse: Codable {
    let member: MemberPublicProfileDTO
}

struct MemberConnectionDTO: Codable, Hashable, Identifiable {
    let id: String
    let name: String
    let reviewCount: Int
    let since: String
    let isFollowing: Bool
    let isSelf: Bool
}

struct MemberConnectionsResponse: Codable {
    let tab: String
    let users: [MemberConnectionDTO]
}

struct FollowToggleResponse: Codable {
    let following: Bool
    let followerCount: Int
}

struct FollowingIdsResponse: Codable {
    let followingIds: [String]
}

struct BlockedUserDTO: Codable, Hashable, Identifiable {
    let id: String
    let name: String
    let blockedAt: String
}

struct BlockedUsersResponse: Codable {
    let blocked: [BlockedUserDTO]
    let blockedIds: [String]
}

struct BlockToggleResponse: Codable {
    let blocked: Bool
}

struct RemoveFollowerResponse: Codable {
    let removed: Bool
    let followerCount: Int
}

struct WrappedCountItemDTO: Codable, Hashable, Identifiable {
    var id: String { name }
    let name: String
    let count: Int
}

struct WrappedVenueCountsDTO: Codable, Hashable {
    let IMAX: Int
    let THEATER: Int
    let COUCH: Int
}

struct WrappedTopTitleDTO: Codable, Hashable {
    let id: String
    let slug: String
    let title: String
    let type: MediaType
    let releaseYear: Int
    let posterUrl: String
    let score: Double
    let verdict: VerdictInfo
}

struct WrappedTimelineTitleDTO: Codable, Hashable {
    let id: String
    let slug: String
    let title: String
    let type: MediaType
    let releaseYear: Int
    let language: String
    let posterUrl: String
    let foundersCutScore: Double
}

struct WrappedTimelineEntryDTO: Codable, Hashable, Identifiable {
    let id: String
    let titleId: String
    let venue: WatchVenue
    let watchedOn: String
    let myScore: Double?
    let myVerdict: VerdictInfo?
    let title: WrappedTimelineTitleDTO
}

struct WrappedDTO: Codable, Hashable {
    let year: Int
    let memberName: String
    let memberId: String
    let persona: String
    let totalTitles: Int
    let movieCount: Int
    let seriesCount: Int
    let totalHours: Int
    let reviewCount: Int
    let averageScore: Double?
    let venueCounts: WrappedVenueCountsDTO
    let topGenres: [WrappedCountItemDTO]
    let topLanguages: [WrappedCountItemDTO]
    let highestRatedTitle: WrappedTopTitleDTO?
    let diaryTimeline: [WrappedTimelineEntryDTO]
}

struct WrappedResponse: Codable {
    let wrapped: WrappedDTO
}

struct OAuthStatusResponse: Codable {
    let google: Bool
    let apple: Bool
}

// MARK: - API Response Envelopes
struct FeedResponse: Codable { let feed: HomeFeedDTO }
struct TitlesResponse: Codable { let titles: [PublicTitleDTO] }
struct TitleDetailResponse: Codable {
    let title: PublicTitleDTO
    let reviews: [RoomReviewDTO]
    let myReview: RoomReviewDTO?
    let similarTitles: [PublicTitleDTO]
    let inWatchlist: Bool
    let isNotifying: Bool?
}
struct AuthResponse: Codable {
    let token: String?
    let user: AuthUser
}
struct MeResponse: Codable { let user: AuthUser? }
struct WatchlistResponse: Codable {
    let titles: [PublicTitleDTO]
    let titleIds: [String]
}
struct WatchlistToggleResponse: Codable { let inWatchlist: Bool }
struct NotifyListResponse: Codable {
    let titles: [PublicTitleDTO]
    let titleIds: [String]
}
struct NotifyToggleResponse: Codable {
    let interested: Bool
    let notifyCount: Int
}
struct NotificationsResponse: Codable {
    let unreadCount: Int
    let notifications: [AppNotificationDTO]
}
struct NotificationReadResponse: Codable {
    let ok: Bool
    let unreadCount: Int
}
struct DeviceRegisterResponse: Codable {
    let registered: Bool?
    let removed: Bool?
}
struct ReviewSaveResponse: Codable {
    let review: RoomReviewDTO
    let title: PublicTitleDTO
}
struct ReviewDeleteResponse: Codable {
    let ok: Bool
    let title: PublicTitleDTO
}
struct AccountResponse: Codable { let account: AccountDetailsDTO }
struct AccountUpdateResponse: Codable { let user: AuthUser }
struct BasicOkResponse: Codable {
    let ok: Bool?
    let message: String?
}
struct APIErrorBody: Codable { let error: String? }
