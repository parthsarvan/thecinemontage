import Foundation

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
        let parser = DateFormatter()
        parser.dateFormat = "yyyy-MM-dd"
        parser.timeZone = TimeZone(secondsFromGMT: 0)
        return parser.date(from: releaseDate)
    }

    var formattedReleaseBadge: String {
        if let date = parsedReleaseDate {
            let display = DateFormatter()
            display.dateFormat = isUpcomingRelease ? "MMM d" : "MMM yyyy"
            display.timeZone = TimeZone(secondsFromGMT: 0)
            return display.string(from: date)
        }
        return String(releaseYear)
    }

    var formattedFullReleaseDate: String {
        if let date = parsedReleaseDate {
            let display = DateFormatter()
            display.dateFormat = "MMMM d, yyyy"
            display.timeZone = TimeZone(secondsFromGMT: 0)
            return display.string(from: date)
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
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let date = iso.date(from: createdAt) ?? ISO8601DateFormatter().date(from: createdAt)
        guard let date else { return "" }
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
    let createdAt: String
    let reviewCount: Int
    let reviews: [AccountReviewDTO]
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
