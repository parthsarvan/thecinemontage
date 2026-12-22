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
    let isFeatured: Bool
    let foundersCutScore: Double
    let foundersCutVerdict: VerdictInfo
    let foundersCutReview: String?
    let roomScore: Double?
    let roomVerdict: VerdictInfo?
    let roomReviewCount: Int
    let createdAt: String

    var formattedReleaseBadge: String {
        if let releaseDate {
            let parser = DateFormatter()
            parser.dateFormat = "yyyy-MM-dd"
            parser.timeZone = TimeZone(secondsFromGMT: 0)
            if let date = parser.date(from: releaseDate) {
                let display = DateFormatter()
                display.dateFormat = "MMM yyyy"
                display.timeZone = TimeZone(secondsFromGMT: 0)
                return display.string(from: date)
            }
        }
        return String(releaseYear)
    }

    var releaseTimestamp: TimeInterval {
        if let releaseDate {
            let parser = DateFormatter()
            parser.dateFormat = "yyyy-MM-dd"
            parser.timeZone = TimeZone(secondsFromGMT: 0)
            if let d = parser.date(from: releaseDate) {
                return d.timeIntervalSince1970
            }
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
        "Check out the review for \"\(title)\" on theCineMontage — see The Founder's Cut & The Room verdict!"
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
