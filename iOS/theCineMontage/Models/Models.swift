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

    static func formatYMD(_ date: Date) -> String {
        lock.withLock { ymdParser.string(from: date) }
    }

    static func parseISO(_ value: String) -> Date? {
        lock.withLock {
            isoFractional.date(from: value) ?? isoStandard.date(from: value)
        }
    }

    static func formatISO(_ date: Date) -> String {
        lock.withLock {
            isoStandard.string(from: date)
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
    var id: String { "\(tmdbPersonId ?? 0)-\(name)-\(character ?? "")" }
    let tmdbPersonId: Int?
    let name: String
    let character: String?
    let profileUrl: String?

    var initials: String {
        let parts = name.split(separator: " ").prefix(2)
        return parts.compactMap { $0.first }.map(String.init).joined().uppercased()
    }
}

struct SeasonGuideDTO: Codable, Hashable, Identifiable {
    var id: Int { seasonNumber }
    let seasonNumber: Int
    let name: String
    let episodeCount: Int?
    let airDate: String?
    let posterUrl: String?
    let overview: String?
    let score: Double?
    let review: String?
    let criticScore: Double?
    let criticReviewCount: Int?
    let roomScore: Double?
    let roomReviewCount: Int?

    var criticCount: Int { criticReviewCount ?? 0 }
    var roomCount: Int { roomReviewCount ?? 0 }

    var calibratedCriticScore: Double? {
        guard let s = criticScore, s > 0 else { return nil }
        return s
    }

    var calibratedRoomScore: Double? {
        guard !isUpcomingSeason, let s = roomScore, s > 0 else { return nil }
        return s
    }

    var isUpcomingSeason: Bool {
        guard let airDate, airDate.count == 10 else { return true }
        let today = CineDateFormatters.formatYMD(Date())
        return airDate > today
    }

    var isBrandNewSeason: Bool {
        guard !isUpcomingSeason, let airDate,
              let d = CineDateFormatters.parseYMD(airDate) else { return false }
        let days = Date().timeIntervalSince(d) / 86_400.0
        return days >= 0 && days <= 21
    }

    var formattedMonthYear: String? {
        guard let airDate, let d = CineDateFormatters.parseYMD(airDate) else { return nil }
        return CineDateFormatters.formatMonthYear(d)
    }

    var formattedFullAirDate: String? {
        guard let airDate, let d = CineDateFormatters.parseYMD(airDate) else { return nil }
        return CineDateFormatters.formatMediumDate(d)
    }

    var hasWrittenReview: Bool {
        guard !isUpcomingSeason, let r = review?.trimmingCharacters(in: .whitespacesAndNewlines) else {
            return false
        }
        return !r.isEmpty
    }

    var calibratedScore: Double? {
        guard !isUpcomingSeason, let s = score, s > 0 else { return nil }
        return s
    }
}

struct CastPersonProfileDTO: Codable, Hashable {
    let tmdbPersonId: Int
    let name: String
    let birthday: String?
    let deathday: String?
    let age: Int?
    let isDeceased: Bool
    let ageAtRelease: Int?
    let placeOfBirth: String?
    let biography: String?
    let profileUrl: String?

    var formattedBirthday: String? {
        guard let birthday, let d = CineDateFormatters.parseYMD(birthday) else { return nil }
        return CineDateFormatters.formatMediumDate(d)
    }
}

struct CastProfileResponse: Codable {
    let person: CastPersonProfileDTO?
    let titles: [PublicTitleDTO]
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
    let tagline: String?
    let certification: String?
    let directorOrCreator: String?
    let networkOrStudio: String?
    let digitalReleaseDate: String?
    let seasons: [SeasonGuideDTO]?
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
    let inTheaters: Bool?
    let nowPlayingRegions: [String]?
    let isFeatured: Bool
    let isUpcoming: Bool?
    let notifyCount: Int?
    let hasFoundersCut: Bool?
    let foundersCutScore: Double
    let foundersCutVerdict: VerdictInfo
    let foundersCutReview: String?
    let criticScore: Double?
    let criticVerdict: VerdictInfo?
    let criticReviewCount: Int?
    let roomScore: Double?
    let roomVerdict: VerdictInfo?
    let roomReviewCount: Int
    let createdAt: String
    let updatedAt: String?

    var formattedUpdatedDate: String? {
        let raw = updatedAt ?? createdAt
        guard let d = CineDateFormatters.parseISO(raw) else { return nil }
        return CineDateFormatters.formatMediumDate(d)
    }

    var seasonsList: [SeasonGuideDTO] {
        seasons ?? []
    }

    var isMultiSeasonSeries: Bool {
        type == .tvSeries && seasonsList.filter { !$0.isUpcomingSeason }.count > 1
    }

    var criticCount: Int {
        criticReviewCount ?? 0
    }

    var formattedDigitalReleaseDate: String? {
        guard let digitalReleaseDate,
              let d = CineDateFormatters.parseYMD(digitalReleaseDate) else { return nil }
        return CineDateFormatters.formatFullDate(d)
    }

    var isUpcomingRelease: Bool {
        isUpcoming ?? false
    }

    var hasFoundersCutScore: Bool {
        hasFoundersCut ?? true
    }

    var waitingCount: Int {
        notifyCount ?? 0
    }

    var watchProvidersList: [WatchProviderDTO] {
        watchProviders ?? []
    }

    var isInTheatersFlag: Bool {
        inTheaters ?? false
    }

    var nowPlayingRegionsList: [String] {
        nowPlayingRegions ?? []
    }

    /// Mirrors web `shouldUseHomeMovieVerdict`:
    /// Theatrical labels (IMAX / Dolby, Big Screen) ONLY when actively in theaters or Upcoming;
    /// released out-of-theater movies switch to timeless home/streaming labels (Must-Watch, Big-TV Pick).
    var isClassicMovie: Bool {
        type == .movie && !isUpcomingRelease && !isInTheatersNow
    }

    private static let indianTheatricalLanguages: Set<String> = [
        "hindi", "telugu", "tamil", "malayalam", "kannada",
        "marathi", "punjabi", "bengali", "gujarati", "odia", "assamese"
    ]

    /// Mirrors web `isMovieInTheatersNow`: 60-day cap, excludes STREAM and RENT-only VOD,
    /// honors TMDB `inTheaters`, and requires box-office revenue > 0 (or opening-10-day studio
    /// budget >= $1M with no digital release) for Option A fallback.
    var isInTheatersNow: Bool {
        guard type == .movie, !isUpcomingRelease else { return false }
        let now = Date()
        let ageDays = (now.timeIntervalSince1970 - releaseTimestamp) / 86_400.0
        if ageDays > 60 { return false }

        let providers = watchProvidersList
        let hasStream = providers.contains { $0.type == "STREAM" }
        if hasStream { return false }

        let hasTheater = providers.contains { $0.isTheater }
        let hasRent = providers.contains { $0.isRent }
        if hasRent && !hasTheater { return false }

        if isInTheatersFlag { return true }

        if ageDays < -7 { return false }
        if !hasTheater || hasRent { return false }

        if let rev = revenue, rev > 0 {
            return true
        }

        let todayISO = CineDateFormatters.formatYMD(now)
        let digitalAlreadyOut = (digitalReleaseDate != nil) && (digitalReleaseDate! <= todayISO)
        let bud = budget ?? 0
        return ageDays <= 10 && !digitalAlreadyOut && bud >= 1_000_000
    }

    /// Mirrors web `isMovieInTheatersForRegion` across all 20 global cinema markets + GLOBAL:
    /// - Wide / domestic releases: up to 60 days
    /// - Non-English diaspora releases in English-core markets: 14-day window
    /// - Opening-week fallback when TMDB `nowPlayingRegions` is empty:
    ///   Indian languages -> IN only; English -> English-core markets.
    func isInTheaters(for region: TicketRegionCode) -> Bool {
        guard isInTheatersNow else { return false }
        if region == .global { return true }

        let lang = language.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let regions = nowPlayingRegionsList

        if regions.isEmpty {
            if Self.indianTheatricalLanguages.contains(lang) {
                return region == .india
            }
            if lang == "english" {
                return region.isEnglishCoreMarket
            }
            return false
        }

        guard regions.contains(region.rawValue) else { return false }
        if region.isEnglishCoreMarket {
            if lang != "english" {
                let ageDays = (Date().timeIntervalSince1970 - releaseTimestamp) / 86_400.0
                if ageDays > 14 { return false }
            }
        }
        return true
    }

    /// Strips stale "In Theaters" pills once a movie leaves cinemas, matching web `getDisplayWatchProviders`.
    var displayWatchProviders: [WatchProviderDTO] {
        let providers = watchProvidersList
        if isUpcomingRelease || type != .movie { return providers }
        if isInTheatersNow { return providers }
        return providers.filter { !$0.isTheater }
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
        return "Check out the review for \"\(title)\" on theCineMontage — see The Founder's Cut, Approved Critics & The Room verdict!"
    }
}

enum CineURLResolver {
    static func absoluteAvatarURL(_ raw: String?) -> String? {
        guard let trimmed = raw?.trimmingCharacters(in: .whitespacesAndNewlines),
              !trimmed.isEmpty else { return nil }
        if trimmed.hasPrefix("http://") || trimmed.hasPrefix("https://") {
            return trimmed
        }
        if trimmed.hasPrefix("/") {
            return "https://thecinemontage.com\(trimmed)"
        }
        return nil
    }
}

struct RoomReviewDTO: Codable, Hashable, Identifiable {
    let id: String
    let titleId: String
    let userId: String
    let seasonNumber: Int?
    let userName: String
    let userAvatarUrl: String?
    let userVerified: Bool?
    let userIsCritic: Bool?
    let userCriticPublication: String?
    let score: Double
    let comment: String?
    let externalReviewUrl: String?
    let createdAt: String
    let updatedAt: String

    var seasonNum: Int { seasonNumber ?? 0 }
    var isVerifiedMember: Bool { userVerified ?? false }
    var isApprovedCritic: Bool { userIsCritic ?? false }
    var resolvedAvatarURL: String? { CineURLResolver.absoluteAvatarURL(userAvatarUrl) }
    var resolvedExternalReviewURL: URL? {
        guard let raw = externalReviewUrl?.trimmingCharacters(in: .whitespacesAndNewlines),
              !raw.isEmpty,
              let url = URL(string: raw),
              let scheme = url.scheme?.lowercased(),
              scheme == "https" || scheme == "http" else { return nil }
        return CineReferralUTM.append(to: url)
    }
    var externalHostLabel: String? {
        guard let host = resolvedExternalReviewURL?.host?.lowercased() else { return nil }
        return host.hasPrefix("www.") ? String(host.dropFirst(4)) : host
    }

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
    let inTheatersTitles: [PublicTitleDTO]?
    let inTheatersTotalCount: Int?
    let upcomingTitles: [PublicTitleDTO]?
    let upcoming60DayCount: Int?
    let latestTitles: [PublicTitleDTO]
    let latest30DayCount: Int
    let criticMustWatchPicks: [PublicTitleDTO]?
    let criticBigScreenPicks: [PublicTitleDTO]?
    let criticWeekendPicks: [PublicTitleDTO]?
    let premiumRecentTitles: [PublicTitleDTO]
    let premium60DayCount: Int
    let topRatedTitles: [PublicTitleDTO]
    let bigScreenPicks: [PublicTitleDTO]
    let flexPicks: [PublicTitleDTO]
    let homeOnlyPicks: [PublicTitleDTO]
    let skipPicks: [PublicTitleDTO]?
    let movies: [PublicTitleDTO]
    let tvSeries: [PublicTitleDTO]
    let couchAndWeekend: [PublicTitleDTO]

    var inTheatersList: [PublicTitleDTO] {
        (inTheatersTitles ?? []).filter { $0.isInTheatersNow }
    }

    var upcomingList: [PublicTitleDTO] {
        upcomingTitles ?? []
    }

    var upcoming60Count: Int {
        upcoming60DayCount ?? upcomingList.count
    }

    var criticMustWatchList: [PublicTitleDTO] {
        criticMustWatchPicks ?? []
    }

    var criticBigScreenList: [PublicTitleDTO] {
        criticBigScreenPicks ?? []
    }

    var criticWeekendList: [PublicTitleDTO] {
        criticWeekendPicks ?? []
    }

    var skipList: [PublicTitleDTO] {
        skipPicks ?? []
    }

    func replacing(_ updated: PublicTitleDTO) -> HomeFeedDTO {
        func swap(_ list: [PublicTitleDTO]) -> [PublicTitleDTO] {
            list.map { $0.id == updated.id ? updated : $0 }
        }
        return HomeFeedDTO(
            heroTitles: swap(heroTitles),
            inTheatersTitles: inTheatersTitles.map(swap),
            inTheatersTotalCount: inTheatersTotalCount,
            upcomingTitles: upcomingTitles.map(swap),
            upcoming60DayCount: upcoming60DayCount,
            latestTitles: swap(latestTitles),
            latest30DayCount: latest30DayCount,
            criticMustWatchPicks: criticMustWatchPicks.map(swap),
            criticBigScreenPicks: criticBigScreenPicks.map(swap),
            criticWeekendPicks: criticWeekendPicks.map(swap),
            premiumRecentTitles: swap(premiumRecentTitles),
            premium60DayCount: premium60DayCount,
            topRatedTitles: swap(topRatedTitles),
            bigScreenPicks: swap(bigScreenPicks),
            flexPicks: swap(flexPicks),
            homeOnlyPicks: swap(homeOnlyPicks),
            skipPicks: skipPicks.map(swap),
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
    let avatarUrl: String?
    let role: String
    let emailVerified: Bool?
    let isCritic: Bool?
    let criticPublication: String?

    var isAdmin: Bool { role == "ADMIN" }
    var isVerifiedMember: Bool { emailVerified ?? false }
    var isApprovedCritic: Bool { isCritic ?? false }
    var resolvedAvatarURL: String? { CineURLResolver.absoluteAvatarURL(avatarUrl) }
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

struct CriticPortfolioLinkDTO: Codable, Hashable, Identifiable {
    var id: String { url }
    let url: String
    let label: String

    var resolvedURL: URL? {
        guard let parsed = URL(string: url),
              let scheme = parsed.scheme?.lowercased(),
              scheme == "https" || scheme == "http" else { return nil }
        return CineReferralUTM.append(to: parsed)
    }
}

struct AccountDetailsDTO: Codable {
    let userId: String
    let email: String
    let name: String
    let avatarUrl: String?
    let role: String
    let emailVerified: Bool?
    let emailVerifiedAt: String?
    let isCritic: Bool?
    let criticPublication: String?
    let criticApprovedAt: String?
    let criticBio: String?
    let approvedCriticLinks: [CriticPortfolioLinkDTO]?
    let hasPendingCriticLinks: Bool?
    let pendingCriticLinks: [CriticPortfolioLinkDTO]?
    let pendingCriticLinksAt: String?
    let hasOAuthProvider: Bool?
    let createdAt: String
    let reviewCount: Int
    let reviews: [AccountReviewDTO]

    var isOAuthUser: Bool { hasOAuthProvider ?? false }
    var isVerifiedMember: Bool { emailVerified ?? false }
    var isApprovedCritic: Bool { isCritic ?? false }
    var resolvedAvatarURL: String? { CineURLResolver.absoluteAvatarURL(avatarUrl) }
    var publicApprovedLinks: [CriticPortfolioLinkDTO] { approvedCriticLinks ?? [] }
    var pendingLinksList: [CriticPortfolioLinkDTO] { pendingCriticLinks ?? [] }
}

struct CriticBioSaveResponse: Codable {
    let ok: Bool?
    let criticBio: String?
}

struct CriticLinksSubmitResponse: Codable {
    let ok: Bool?
    let message: String?
    let blockedCount: Int?
    let pendingCriticLinks: [CriticPortfolioLinkDTO]?
}

struct AvatarUploadResponse: Codable {
    let avatarUrl: String?
}

struct PublicCriticDTO: Codable, Hashable, Identifiable {
    let id: String
    let joinOrder: Int
    let name: String
    let avatarUrl: String?
    let publication: String
    let existingPlatforms: String?
    let portfolioUrls: [String]
    let reviewCount: Int
    let avgScore: Double?
    let approvedAt: String

    var resolvedAvatarURL: String? { CineURLResolver.absoluteAvatarURL(avatarUrl) }

    var platformList: [String] {
        (existingPlatforms ?? "")
            .components(separatedBy: CharacterSet(charactersIn: ",•|/\n"))
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty && $0.count <= 42 }
            .prefix(3)
            .map { $0 }
    }

    var formattedApprovedMonth: String {
        guard let d = CineDateFormatters.parseISO(approvedAt) else { return "" }
        return CineDateFormatters.formatMonthYear(d)
    }
}

struct CriticsDirectoryResponse: Codable {
    let critics: [PublicCriticDTO]
    let total: Int
}

struct EmailVerifySendResponse: Codable {
    let ok: Bool?
    let alreadyVerified: Bool?
    let email: String?
    let cooldownSeconds: Int?
    let message: String?
}

struct EmailVerifyConfirmResponse: Codable {
    let ok: Bool?
    let user: AuthUser?
    let message: String?
}

struct CriticApplicationDTO: Codable, Hashable {
    let id: String
    let publicationName: String
    let existingPlatforms: String?
    let portfolioLinks: String
    let bio: String
    let status: String // "PENDING" | "APPROVED" | "DECLINED" | "REVOKED"
    let adminNotes: String?
    let reviewedAt: String?
    let createdAt: String
}

struct CriticApplicationResponse: Codable {
    let application: CriticApplicationDTO?
    let message: String?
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
    let releaseDate: String?
    let posterUrl: String
    let language: String
    let isUpcoming: Bool?
    let hasFoundersCut: Bool?
    let foundersCutScore: Double
    let foundersCutVerdict: VerdictInfo

    var isUpcomingRelease: Bool { isUpcoming ?? false }
    var hasFoundersCutScore: Bool { !isUpcomingRelease && (hasFoundersCut ?? true) }

    /// Zero-allocation integer sort key (`YYYYMMDD`, falling back to `YYYY0101`) so sorting
    /// thousands of critic reviews never allocates DateFormatter or Calendar on the main thread.
    var releaseSortKey: Int {
        if let releaseDate, releaseDate.count >= 10 {
            let bytes = Array(releaseDate.utf8)
            if bytes[4] == 45 && bytes[7] == 45 { // '-'
                let y = Int(bytes[0] - 48) * 1000 + Int(bytes[1] - 48) * 100 + Int(bytes[2] - 48) * 10 + Int(bytes[3] - 48)
                let m = Int(bytes[5] - 48) * 10 + Int(bytes[6] - 48)
                let d = Int(bytes[8] - 48) * 10 + Int(bytes[9] - 48)
                if y >= 1800 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31 {
                    return y * 10000 + m * 100 + d
                }
            }
        }
        return releaseYear * 10000 + 101
    }
}

struct MemberPublicReviewDTO: Codable, Hashable, Identifiable {
    let id: String
    let score: Double
    let verdict: VerdictInfo
    let comment: String?
    let externalReviewUrl: String?
    let createdAt: String
    let updatedAt: String
    let title: MemberReviewTitleDTO

    var resolvedExternalReviewURL: URL? {
        guard let raw = externalReviewUrl?.trimmingCharacters(in: .whitespacesAndNewlines),
              !raw.isEmpty,
              let url = URL(string: raw),
              let scheme = url.scheme?.lowercased(),
              scheme == "https" || scheme == "http" else { return nil }
        return CineReferralUTM.append(to: url)
    }
}

struct MemberPublicProfileDTO: Codable, Hashable, Identifiable {
    let id: String
    let name: String
    let avatarUrl: String?
    let emailVerified: Bool?
    let isCritic: Bool?
    let criticPublication: String?
    let criticBio: String?
    let criticLinks: [CriticPortfolioLinkDTO]?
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

    var isVerifiedMember: Bool { emailVerified ?? false }
    var isApprovedCritic: Bool { isCritic ?? false }
    var resolvedAvatarURL: String? { CineURLResolver.absoluteAvatarURL(avatarUrl) }
    var publicCriticLinks: [CriticPortfolioLinkDTO] { criticLinks ?? [] }
}

struct MemberProfileResponse: Codable {
    let member: MemberPublicProfileDTO
}

struct MemberConnectionDTO: Codable, Hashable, Identifiable {
    let id: String
    let name: String
    let emailVerified: Bool?
    let isCritic: Bool?
    let criticPublication: String?
    let reviewCount: Int
    let since: String
    let isFollowing: Bool
    let isSelf: Bool

    var isVerifiedMember: Bool { emailVerified ?? false }
    var isApprovedCritic: Bool { isCritic ?? false }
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
struct TitlesResponse: Codable {
    let titles: [PublicTitleDTO]
    let totalCount: Int?
    let upcomingCount: Int?
}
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

/// Pre-normalized per-title search index entry built once on catalog load so
/// live typing across 1,200+ titles stays < 1ms on MainActor.
struct CineSearchIndexEntry {
    let normTitle: String
    let compactTitle: String
    let titleWords: [String]
    let castNorm: String
    let primaryHay: String
    let fullHay: String
    let fullCompact: String

    init(item: PublicTitleDTO) {
        let nt = CineSearchMatcher.normalize(item.title)
        let ct = CineSearchMatcher.compact(nt)
        let cn = item.castMembers.map(CineSearchMatcher.normalize).joined(separator: " ")
        let dn = item.directorOrCreator.map(CineSearchMatcher.normalize) ?? ""
        let gn = item.genres.map(CineSearchMatcher.normalize).joined(separator: " ")
        let ln = CineSearchMatcher.normalize(item.language)
        let yr = String(item.releaseYear)
        let introNorm = CineSearchMatcher.normalize(item.intro)

        self.normTitle = nt
        self.compactTitle = ct
        self.titleWords = nt.split(separator: " ").map(String.init)
        self.castNorm = cn
        self.primaryHay = "\(nt) \(cn) \(dn) \(gn) \(ln) \(yr)"
        self.fullHay = "\(self.primaryHay) \(introNorm)"
        self.fullCompact = CineSearchMatcher.compact("\(nt) \(cn)")
    }
}

/// Punctuation-insensitive, token-aware search scorer + closest-match recommender
/// (1:1 parity with Web `src/lib/search.ts`: handles "Dune Part Two" -> "Dune: Part Two",
/// "Spiderman" -> "Spider-Man", typos via Dice bigrams, etc.).
enum CineSearchMatcher {
    static func buildIndex(for items: [PublicTitleDTO]) -> [String: CineSearchIndexEntry] {
        var dict: [String: CineSearchIndexEntry] = [:]
        dict.reserveCapacity(items.count)
        for item in items {
            dict[item.id] = CineSearchIndexEntry(item: item)
        }
        return dict
    }

    static func normalize(_ input: String) -> String {
        let folded = input
            .folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX"))
            .replacingOccurrences(of: "&", with: " and ")
            .replacingOccurrences(of: "'", with: "")
            .replacingOccurrences(of: "’", with: "")
            .replacingOccurrences(of: "`", with: "")
            .replacingOccurrences(of: "´", with: "")

        var out = ""
        out.reserveCapacity(folded.count)
        var lastWasSpace = true
        for scalar in folded.unicodeScalars {
            if CharacterSet.alphanumerics.contains(scalar) {
                out.unicodeScalars.append(scalar)
                lastWasSpace = false
            } else if !lastWasSpace {
                out.append(" ")
                lastWasSpace = true
            }
        }
        if out.hasSuffix(" ") { out.removeLast() }
        return out
    }

    static func compact(_ normalized: String) -> String {
        normalized.replacingOccurrences(of: " ", with: "")
    }

    private static func diceBigrams(_ str: String) -> Set<String> {
        let chars = Array(compact(str))
        if chars.isEmpty { return [] }
        if chars.count == 1 { return [String(chars[0])] }
        var set = Set<String>()
        set.reserveCapacity(chars.count - 1)
        for i in 0..<(chars.count - 1) {
            set.insert(String([chars[i], chars[i + 1]]))
        }
        return set
    }

    private static func diceSimilarity(_ a: String, _ b: String) -> Double {
        let setA = diceBigrams(a)
        let setB = diceBigrams(b)
        if setA.isEmpty || setB.isEmpty { return 0 }
        let overlap = setA.intersection(setB).count
        return Double(2 * overlap) / Double(setA.count + setB.count)
    }

    static func scoreMatch(
        item: PublicTitleDTO,
        entry: CineSearchIndexEntry?,
        normQuery: String,
        compactQuery: String,
        tokens: [String]
    ) -> Int {
        if normQuery.isEmpty || tokens.isEmpty { return 1 }
        let idx = entry ?? CineSearchIndexEntry(item: item)

        // 1. Strongest title-only matches
        if idx.normTitle == normQuery || (compactQuery.count >= 3 && idx.compactTitle == compactQuery) {
            return 1000
        }
        if idx.normTitle.hasPrefix(normQuery) || (compactQuery.count >= 4 && idx.compactTitle.hasPrefix(compactQuery)) {
            return 750
        }
        if idx.normTitle.contains(normQuery) || (compactQuery.count >= 4 && idx.compactTitle.contains(compactQuery)) {
            return 550
        }

        // 2. All tokens present in title (any order, ignoring colons/hyphens/punctuation)
        let allTokensInTitle = tokens.allSatisfy { tok in
            idx.normTitle.contains(tok) || (tok.count >= 4 && idx.compactTitle.contains(tok))
        }
        if allTokensInTitle {
            let prefixHits = tokens.filter { tok in
                idx.titleWords.contains(where: { $0.hasPrefix(tok) })
            }.count
            return 380 + prefixHits * 20
        }

        // 3. All tokens present across full metadata
        let allTokensInMeta = tokens.allSatisfy { tok in
            idx.fullHay.contains(tok) || (tok.count >= 4 && idx.fullCompact.contains(tok))
        }
        if allTokensInMeta {
            let inPrimary = tokens.allSatisfy { tok in
                idx.primaryHay.contains(tok) || (tok.count >= 4 && idx.fullCompact.contains(tok))
            }
            return inPrimary ? 220 : 120
        }

        return 0
    }

    static func findClosestMatches(
        items: [PublicTitleDTO],
        index: [String: CineSearchIndexEntry],
        query rawQuery: String,
        limit: Int = 8
    ) -> [PublicTitleDTO] {
        let normQuery = normalize(rawQuery)
        guard normQuery.count >= 2 else { return [] }
        let tokens = normQuery.split(separator: " ").map(String.init).filter { $0.count >= 2 }

        var scored: [(item: PublicTitleDTO, score: Double)] = []
        for item in items {
            let idx = index[item.id] ?? CineSearchIndexEntry(item: item)
            var score = 0.0

            if !tokens.isEmpty {
                var titleHits = 0
                var castHits = 0
                for tok in tokens {
                    if idx.normTitle.contains(tok) { titleHits += 1 }
                    else if idx.castNorm.contains(tok) { castHits += 1 }
                }
                if titleHits > 0 {
                    score += (Double(titleHits) / Double(tokens.count)) * 0.65
                }
                if castHits > 0 {
                    score += (Double(castHits) / Double(tokens.count)) * 0.35
                }
            }

            score += diceSimilarity(normQuery, idx.normTitle) * 0.85

            if score >= 0.36 {
                scored.append((item, score))
            }
        }

        scored.sort {
            if abs($0.score - $1.score) > 1e-6 { return $0.score > $1.score }
            return $0.item.foundersCutScore > $1.item.foundersCutScore
        }
        return Array(scored.prefix(limit).map(\.item))
    }
}

// MARK: - Outbound Critic & News Referral UTM Helper (v1.12 Parity)

enum CineReferralUTM {
    static func append(to url: URL) -> URL {
        guard var components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let scheme = components.scheme?.lowercased(),
              scheme == "https" || scheme == "http" else {
            return url
        }
        var items = components.queryItems ?? []
        if !items.contains(where: { $0.name.lowercased() == "utm_source" }) {
            items.append(URLQueryItem(name: "utm_source", value: "thecinemontage"))
        }
        if !items.contains(where: { $0.name.lowercased() == "utm_medium" }) {
            items.append(URLQueryItem(name: "utm_medium", value: "referral"))
        }
        components.queryItems = items
        return components.url ?? url
    }
}

// MARK: - Cinema & TV News DTOs (v1.12)

struct NewsCategoryDTO: Codable, Hashable, Identifiable {
    var id: String { key }
    let key: String
    let label: String
    let shortLabel: String?
    let description: String?
}

struct NewsMatchedTitleDTO: Codable, Hashable, Identifiable {
    let id: String
    let slug: String
    let title: String
    let type: MediaType
    let releaseYear: Int
    let posterUrl: String
    let backdropUrl: String?
    let genres: [String]?
    let isUpcoming: Bool
    let hasFoundersCut: Bool
    let foundersCutScore: Double
    let criticScore: Double?
    let criticReviewCount: Int?
    let roomScore: Double?
    let roomReviewCount: Int?
    let verdictLabel: String?

    var criticCount: Int { criticReviewCount ?? 0 }
    var roomCount: Int { roomReviewCount ?? 0 }
    var genresList: [String] { genres ?? [] }

    var showCriticScore: Bool {
        guard let s = criticScore else { return false }
        return criticCount > 0 && s >= 0
    }

    var showRoomScore: Bool {
        guard !isUpcoming, let s = roomScore else { return false }
        return roomCount > 0 && s >= 0
    }
}

struct NewsItemDTO: Codable, Hashable, Identifiable {
    let id: String
    let url: String
    let outboundUrl: String
    let headline: String
    let teaser: String?
    let sourceName: String
    let sourceHost: String
    let category: String
    let topicTag: String?
    let publishedAt: String
    let matchedTitle: NewsMatchedTitleDTO?

    var destinationURL: URL? {
        if let direct = URL(string: outboundUrl) { return direct }
        if let fallback = URL(string: url) { return CineReferralUTM.append(to: fallback) }
        return nil
    }

    var relativeTime: String {
        guard let date = CineDateFormatters.parseISO(publishedAt) else { return "" }
        let diff = max(0, Date().timeIntervalSince(date))
        let mins = Int(diff / 60)
        if mins < 1 { return "Just now" }
        if mins < 60 { return "\(mins)m ago" }
        let hrs = mins / 60
        if hrs < 24 { return "\(hrs)h ago" }
        let days = hrs / 24
        if days < 7 { return "\(days)d ago" }
        return CineDateFormatters.formatShortMonthDay(date)
    }

    var sourceInitials: String {
        let stripped = sourceName.replacingOccurrences(
            of: "^the\\s+",
            with: "",
            options: [.regularExpression, .caseInsensitive]
        )
        let words = stripped.split(separator: " ").filter { !$0.isEmpty }
        if words.isEmpty { return "N" }
        if words.count == 1 { return String(words[0].prefix(2)).uppercased() }
        let first = words[0].first.map(String.init) ?? ""
        let second = words[1].first.map(String.init) ?? ""
        return (first + second).uppercased()
    }
}

struct NewsSpotlightClusterDTO: Codable, Hashable, Identifiable {
    var id: String { title.id }
    let title: NewsMatchedTitleDTO
    let leadStory: NewsItemDTO
    let relatedStories: [NewsItemDTO]
    let totalStories: Int
}

struct NewsSectionBriefingDTO: Codable, Hashable, Identifiable {
    var id: String { category }
    let category: String
    let label: String
    let totalCount: Int
    let stories: [NewsItemDTO]
}

struct NewsFeedResponse: Codable {
    let items: [NewsItemDTO]
    let spotlightClusters: [NewsSpotlightClusterDTO]?
    let partnerDispatches: [NewsItemDTO]?
    let sectionBriefings: [NewsSectionBriefingDTO]?
    let categories: [NewsCategoryDTO]?
    let categoryCounts: [String: Int]?
    let total: Int
    let page: Int
    let pageSize: Int
    let hasMore: Bool
    let lastSyncedAt: String?
}
