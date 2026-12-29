package com.thecinemontage.android.models

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.ceil

@Serializable
data class CastDetailDTO(
    val name: String,
    val character: String? = null,
    val profileUrl: String? = null,
    val tmdbPersonId: Int? = null,
) {
    val initials: String
        get() = name.split(" ")
            .filter { it.isNotBlank() }
            .take(2)
            .mapNotNull { it.firstOrNull()?.uppercaseChar() }
            .joinToString("")
            .ifEmpty { "?" }
}

@Serializable
data class WatchProviderDTO(
    val name: String,
    val logoUrl: String? = null,
    val type: String = "STREAM",
) {
    val isTheater: Boolean get() = type == "THEATER"
    val isRent: Boolean get() = type == "RENT"
}

@Serializable
data class SeasonGuideDTO(
    val seasonNumber: Int,
    val name: String = "",
    val episodeCount: Int = 0,
    val airDate: String? = null,
    val posterUrl: String? = null,
    val overview: String? = null,
    val score: Double? = null,
    val review: String? = null,
    val criticScore: Double? = null,
    val criticReviewCount: Int? = null,
    val roomScore: Double? = null,
    val roomReviewCount: Int? = null,
) {
    val displayName: String get() = name.ifBlank { "Season $seasonNumber" }
    val criticCount: Int get() = criticReviewCount ?: 0
    val roomCount: Int get() = roomReviewCount ?: 0

    val calibratedCriticScore: Double?
        get() = criticScore?.takeIf { criticCount > 0 }?.let { CineScoring.snap(it) }

    val calibratedRoomScore: Double?
        get() = roomScore?.takeIf { !isUpcomingSeason && roomCount > 0 }?.let { CineScoring.snap(it) }

    val isUpcomingSeason: Boolean
        get() {
            val raw = airDate?.trim()
            if (raw.isNullOrEmpty()) return true
            return try {
                LocalDate.parse(raw).isAfter(LocalDate.now())
            } catch (_: Exception) {
                false
            }
        }

    val isRecentSeason: Boolean
        get() {
            if (isUpcomingSeason) return false
            val raw = airDate?.trim() ?: return false
            return try {
                val aired = LocalDate.parse(raw)
                !aired.isBefore(LocalDate.now().minusDays(45))
            } catch (_: Exception) {
                false
            }
        }

    val formattedAirDate: String?
        get() {
            val raw = airDate?.trim() ?: return null
            return try {
                LocalDate.parse(raw).format(DateTimeFormatter.ofPattern("MMM yyyy", Locale.US))
            } catch (_: Exception) {
                raw
            }
        }

    val liveVerdict: VerdictInfo?
        get() {
            if (isUpcomingSeason) return null
            val s = score ?: return null
            return CineScoring.verdict(s, MediaType.TV_SERIES)
        }
}

@Serializable
data class CastPersonProfileDTO(
    val id: Int? = null,
    val name: String = "",
    val birthday: String? = null,
    val deathday: String? = null,
    val age: Int? = null,
    val ageAtRelease: Int? = null,
    val placeOfBirth: String? = null,
    val knownForDepartment: String? = null,
    val biography: String? = null,
    val profileUrl: String? = null,
)

@Serializable
data class CastProfileResponse(
    val person: CastPersonProfileDTO? = null,
    val alsoOnCineMontage: List<PublicTitleDTO> = emptyList(),
)

@Serializable
data class PublicTitleDTO(
    val id: String,
    val slug: String,
    val title: String,
    val type: MediaType = MediaType.MOVIE,
    val releaseYear: Int,
    val releaseDate: String? = null,
    val runtime: String? = null,
    val status: String? = null,
    val language: String = "English",
    val budget: Double? = null,
    val revenue: Double? = null,
    val genres: List<String> = emptyList(),
    val castMembers: List<String> = emptyList(),
    val castDetails: List<CastDetailDTO> = emptyList(),
    val intro: String = "",
    val tagline: String? = null,
    val certification: String? = null,
    val directorOrCreator: String? = null,
    val networkOrStudio: String? = null,
    val digitalReleaseDate: String? = null,
    val seasons: List<SeasonGuideDTO>? = null,
    val posterUrl: String = "",
    val backdropUrl: String? = null,
    val trailerKey: String? = null,
    val watchProviders: List<WatchProviderDTO>? = null,
    val isFeatured: Boolean = false,
    val isUpcoming: Boolean? = null,
    val notifyCount: Int? = null,
    val foundersCutScore: Double = 0.0,
    val foundersCutVerdict: VerdictInfo = VerdictInfo(),
    val foundersCutReview: String? = null,
    val criticScore: Double? = null,
    val criticVerdict: VerdictInfo? = null,
    val criticReviewCount: Int? = null,
    val roomScore: Double? = null,
    val roomVerdict: VerdictInfo? = null,
    val roomReviewCount: Int = 0,
    val createdAt: String = "",
) {
    val isUpcomingRelease: Boolean get() = isUpcoming ?: false
    val waitingCount: Int get() = notifyCount ?: 0
    val watchProvidersList: List<WatchProviderDTO> get() = watchProviders.orEmpty()
    val seasonsList: List<SeasonGuideDTO> get() = seasons.orEmpty()
    val criticCount: Int get() = criticReviewCount ?: 0

    val cleanTrailerKey: String?
        get() = trailerKey?.trim()?.takeIf { it.length == 11 }

    val formattedDigitalDate: String?
        get() = CineDateUtils.formatYmd(digitalReleaseDate)

    val isMultiSeasonSeries: Boolean
        get() = type == MediaType.TV_SERIES && seasonsList.count { !it.isUpcomingSeason } > 1

    private fun parsedLocalDate(): LocalDate? = try {
        releaseDate?.let { LocalDate.parse(it) }
    } catch (_: Exception) {
        null
    }

    val formattedReleaseBadge: String
        get() {
            val d = parsedLocalDate() ?: return releaseYear.toString()
            val fmt = DateTimeFormatter.ofPattern(
                if (isUpcomingRelease) "MMM d" else "MMM yyyy",
                Locale.US
            )
            return d.format(fmt)
        }

    val formattedFullReleaseDate: String
        get() {
            val d = parsedLocalDate() ?: return releaseYear.toString()
            return d.format(DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.US))
        }

    val daysUntilRelease: Int?
        get() {
            val d = parsedLocalDate() ?: return null
            val targetMs = d.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
            val diffSec = (targetMs - System.currentTimeMillis()) / 1000.0
            return ceil(diffSec / 86_400.0).toInt()
        }

    val countdownBadge: String
        get() {
            val days = daysUntilRelease ?: return "Coming Soon"
            return when {
                days <= 0 -> "Releasing Now"
                days == 1 -> "Tomorrow"
                days <= 30 -> "In $days Days"
                else -> formattedReleaseBadge
            }
        }

    val releaseTimestamp: Long
        get() {
            val d = parsedLocalDate()
            if (d != null) return d.atStartOfDay(ZoneOffset.UTC).toEpochSecond()
            return LocalDate.of(releaseYear.coerceIn(1900, 2100), 1, 1)
                .atStartOfDay(ZoneOffset.UTC)
                .toEpochSecond()
        }

    val webShareUrl: String get() = "https://thecinemontage.com/title/$slug"

    val noSpoilerShareMessage: String
        get() = if (isUpcomingRelease) {
            "\"$title\" is Coming Soon on theCineMontage — tap Notify Me to get alerted when The Founder's Cut verdict drops! $webShareUrl"
        } else {
            "Check out the review for \"$title\" on theCineMontage — see The Founder's Cut, Approved Critics & The Room verdict! $webShareUrl"
        }
}

@Serializable
data class RoomReviewDTO(
    val id: String,
    val titleId: String,
    val userId: String,
    val userName: String,
    val userAvatarUrl: String? = null,
    val userVerified: Boolean? = null,
    val userIsCritic: Boolean? = null,
    val userCriticPublication: String? = null,
    val seasonNumber: Int? = null,
    val score: Double,
    val comment: String? = null,
    val externalReviewUrl: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
) {
    val isVerifiedMember: Boolean get() = userVerified ?: false
    val isApprovedCritic: Boolean get() = userIsCritic ?: false
    val seasonNum: Int get() = seasonNumber ?: 0
    val resolvedAvatarUrl: String? get() = CineUrlResolver.absoluteAvatarUrl(userAvatarUrl)
    val safeExternalReviewUrl: String?
        get() = externalReviewUrl?.trim()?.takeIf { it.startsWith("https://") || it.startsWith("http://") }
    val externalHostLabel: String?
        get() = safeExternalReviewUrl?.let { raw ->
            runCatching {
                java.net.URI(raw).host?.lowercase(Locale.US)?.removePrefix("www.")
            }.getOrNull()
        }

    val relativeTime: String
        get() = CineDateUtils.relativeTime(updatedAt.ifBlank { createdAt })
}

@Serializable
data class HomeFeedDTO(
    val heroTitles: List<PublicTitleDTO> = emptyList(),
    val upcomingTitles: List<PublicTitleDTO>? = null,
    val upcoming60DayCount: Int? = null,
    val latestTitles: List<PublicTitleDTO> = emptyList(),
    val latest30DayCount: Int = 0,
    val criticMustWatchPicks: List<PublicTitleDTO>? = null,
    val criticBigScreenPicks: List<PublicTitleDTO>? = null,
    val criticWeekendPicks: List<PublicTitleDTO>? = null,
    val premiumRecentTitles: List<PublicTitleDTO> = emptyList(),
    val premium60DayCount: Int = 0,
    val topRatedTitles: List<PublicTitleDTO> = emptyList(),
    val bigScreenPicks: List<PublicTitleDTO> = emptyList(),
    val flexPicks: List<PublicTitleDTO> = emptyList(),
    val homeOnlyPicks: List<PublicTitleDTO> = emptyList(),
    val skipPicks: List<PublicTitleDTO>? = null,
    val movies: List<PublicTitleDTO> = emptyList(),
    val tvSeries: List<PublicTitleDTO> = emptyList(),
    val couchAndWeekend: List<PublicTitleDTO> = emptyList(),
) {
    val upcomingList: List<PublicTitleDTO> get() = upcomingTitles.orEmpty()
    val upcoming60Count: Int get() = upcoming60DayCount ?: upcomingList.size
    val criticMustWatchList: List<PublicTitleDTO> get() = criticMustWatchPicks.orEmpty()
    val criticBigScreenList: List<PublicTitleDTO> get() = criticBigScreenPicks.orEmpty()
    val criticWeekendList: List<PublicTitleDTO> get() = criticWeekendPicks.orEmpty()
    val skipList: List<PublicTitleDTO> get() = skipPicks.orEmpty()

    fun replacing(updated: PublicTitleDTO): HomeFeedDTO {
        fun swap(list: List<PublicTitleDTO>) = list.map { if (it.id == updated.id) updated else it }
        return copy(
            heroTitles = swap(heroTitles),
            upcomingTitles = upcomingTitles?.let(::swap),
            latestTitles = swap(latestTitles),
            criticMustWatchPicks = criticMustWatchPicks?.let(::swap),
            criticBigScreenPicks = criticBigScreenPicks?.let(::swap),
            criticWeekendPicks = criticWeekendPicks?.let(::swap),
            premiumRecentTitles = swap(premiumRecentTitles),
            topRatedTitles = swap(topRatedTitles),
            bigScreenPicks = swap(bigScreenPicks),
            flexPicks = swap(flexPicks),
            homeOnlyPicks = swap(homeOnlyPicks),
            skipPicks = skipPicks?.let(::swap),
            movies = swap(movies),
            tvSeries = swap(tvSeries),
            couchAndWeekend = swap(couchAndWeekend),
        )
    }
}

@Serializable
data class AppNotificationDTO(
    val id: String,
    val type: String = "REVIEW_LIVE",
    val heading: String = "",
    val message: String = "",
    val linkSlug: String? = null,
    val posterUrl: String? = null,
    val read: Boolean = false,
    val createdAt: String = "",
) {
    val relativeTime: String get() = CineDateUtils.relativeTime(createdAt)
}

@Serializable
data class AuthUser(
    val userId: String,
    val email: String,
    val name: String,
    val avatarUrl: String? = null,
    val role: String = "MEMBER",
    val emailVerified: Boolean? = null,
    val isCritic: Boolean? = null,
    val criticPublication: String? = null,
) {
    val isAdmin: Boolean get() = role == "ADMIN"
    val isVerifiedMember: Boolean get() = emailVerified ?: false
    val isApprovedCritic: Boolean get() = isCritic ?: false
    val resolvedAvatarUrl: String? get() = CineUrlResolver.absoluteAvatarUrl(avatarUrl)
}

@Serializable
data class AccountReviewTitleRef(
    val id: String,
    val slug: String,
    val title: String,
    val type: MediaType = MediaType.MOVIE,
    val posterUrl: String = "",
    val releaseYear: Int = 2026,
)

@Serializable
data class AccountReviewDTO(
    val id: String,
    val score: Double,
    val comment: String? = null,
    val updatedAt: String = "",
    val title: AccountReviewTitleRef,
)

@Serializable
data class AccountDetailsDTO(
    val userId: String,
    val email: String,
    val name: String,
    val avatarUrl: String? = null,
    val role: String = "MEMBER",
    val emailVerified: Boolean? = null,
    val emailVerifiedAt: String? = null,
    val isCritic: Boolean? = null,
    val criticPublication: String? = null,
    val criticApprovedAt: String? = null,
    val hasOAuthProvider: Boolean? = null,
    val createdAt: String = "",
    val reviewCount: Int = 0,
    val reviews: List<AccountReviewDTO> = emptyList(),
) {
    val isOAuthUser: Boolean get() = hasOAuthProvider ?: false
    val isVerifiedMember: Boolean get() = emailVerified ?: false
    val isApprovedCritic: Boolean get() = isCritic ?: false
    val resolvedAvatarUrl: String? get() = CineUrlResolver.absoluteAvatarUrl(avatarUrl)
}

@Serializable
data class AvatarUploadResponse(
    val avatarUrl: String? = null,
)

@Serializable
data class PublicCriticDTO(
    val id: String,
    val joinOrder: Int = 1,
    val name: String,
    val avatarUrl: String? = null,
    val publication: String = "",
    val existingPlatforms: String? = null,
    val portfolioUrls: List<String> = emptyList(),
    val reviewCount: Int = 0,
    val avgScore: Double? = null,
    val approvedAt: String = "",
) {
    val resolvedAvatarUrl: String? get() = CineUrlResolver.absoluteAvatarUrl(avatarUrl)

    val platformList: List<String>
        get() = (existingPlatforms ?: "")
            .split(',', '•', '|', '/', '\n')
            .map { it.trim() }
            .filter { it.isNotEmpty() && it.length <= 42 }
            .take(3)

    val formattedApprovedMonth: String
        get() = if (approvedAt.isBlank()) "" else CineDateUtils.formatMonthYear(approvedAt)
}

@Serializable
data class CriticsDirectoryResponse(
    val critics: List<PublicCriticDTO> = emptyList(),
    val total: Int = 0,
)

// Email Verification OTP & Approved Critics (v1.5)
@Serializable
data class EmailVerifySendResponse(
    val ok: Boolean? = null,
    val alreadyVerified: Boolean? = null,
    val email: String? = null,
    val cooldownSeconds: Int? = null,
    val message: String? = null,
)

@Serializable
data class EmailVerifyConfirmResponse(
    val ok: Boolean? = null,
    val user: AuthUser? = null,
    val message: String? = null,
)

@Serializable
data class CriticApplicationDTO(
    val id: String,
    val publicationName: String,
    val existingPlatforms: String? = null,
    val portfolioLinks: String = "",
    val bio: String = "",
    val status: String = "PENDING", // PENDING | APPROVED | DECLINED | REVOKED
    val adminNotes: String? = null,
    val reviewedAt: String? = null,
    val createdAt: String = "",
)

@Serializable
data class CriticApplicationResponse(
    val application: CriticApplicationDTO? = null,
    val message: String? = null,
)

// Watch Diary, Wrapped, Picks, Member Profiles, Follow & Block (v1.3–1.5)
@Serializable
enum class WatchVenue {
    @SerialName("IMAX")
    IMAX,

    @SerialName("THEATER")
    THEATER,

    @SerialName("COUCH")
    COUCH;

    val label: String
        get() = when (this) {
            IMAX -> "IMAX / Dolby"
            THEATER -> "Theater"
            COUCH -> "Couch / Home"
        }

    val shortLabel: String
        get() = when (this) {
            IMAX -> "IMAX"
            THEATER -> "Theater"
            COUCH -> "Couch"
        }

    val apiValue: String
        get() = name
}

@Serializable
data class DiaryEntrySummaryDTO(
    val venue: WatchVenue = WatchVenue.COUCH,
    val watchedOn: String = "",
)

@Serializable
data class DiaryEntryRecordDTO(
    val id: String = "",
    val titleId: String = "",
    val venue: WatchVenue = WatchVenue.COUCH,
    val watchedOn: String = "",
)

@Serializable data class DiaryListResponse(val byTitleId: Map<String, DiaryEntrySummaryDTO> = emptyMap())
@Serializable data class DiarySaveResponse(val entry: DiaryEntryRecordDTO)

@Serializable
data class PicksResponse(
    val totalMatches: Int = 0,
    val picks: List<PublicTitleDTO> = emptyList(),
)

@Serializable
data class TasteMatchDTO(
    val percentage: Int = 0,
    val sharedCount: Int = 0,
)

@Serializable
data class MemberReviewTitleDTO(
    val id: String,
    val slug: String,
    val title: String,
    val type: MediaType = MediaType.MOVIE,
    val releaseYear: Int = 2026,
    val posterUrl: String = "",
    val language: String = "English",
    val foundersCutScore: Double = 0.0,
    val foundersCutVerdict: VerdictInfo = VerdictInfo(),
)

@Serializable
data class MemberPublicReviewDTO(
    val id: String,
    val score: Double,
    val verdict: VerdictInfo = VerdictInfo(),
    val comment: String? = null,
    val externalReviewUrl: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
    val title: MemberReviewTitleDTO,
) {
    val safeExternalReviewUrl: String?
        get() = externalReviewUrl?.trim()?.takeIf { it.startsWith("https://") || it.startsWith("http://") }
}

@Serializable
data class MemberPublicProfileDTO(
    val id: String,
    val name: String,
    val avatarUrl: String? = null,
    val emailVerified: Boolean? = null,
    val isCritic: Boolean? = null,
    val criticPublication: String? = null,
    val memberSince: String = "",
    val reviewCount: Int = 0,
    val movieCount: Int = 0,
    val seriesCount: Int = 0,
    val averageScore: Double? = null,
    val followerCount: Int = 0,
    val followingCount: Int = 0,
    val isFollowing: Boolean = false,
    val isSelf: Boolean = false,
    val isBlockedByViewer: Boolean = false,
    val viewerIsBlocked: Boolean = false,
    val tasteMatch: TasteMatchDTO? = null,
    val reviews: List<MemberPublicReviewDTO> = emptyList(),
) {
    val isVerifiedMember: Boolean get() = emailVerified ?: false
    val isApprovedCritic: Boolean get() = isCritic ?: false
    val resolvedAvatarUrl: String? get() = CineUrlResolver.absoluteAvatarUrl(avatarUrl)
}

@Serializable data class MemberProfileResponse(val member: MemberPublicProfileDTO)

@Serializable
data class MemberConnectionDTO(
    val id: String,
    val name: String,
    val emailVerified: Boolean? = null,
    val isCritic: Boolean? = null,
    val criticPublication: String? = null,
    val reviewCount: Int = 0,
    val since: String = "",
    val isFollowing: Boolean = false,
    val isSelf: Boolean = false,
) {
    val isVerifiedMember: Boolean get() = emailVerified ?: false
    val isApprovedCritic: Boolean get() = isCritic ?: false
}

@Serializable
data class MemberConnectionsResponse(
    val tab: String = "followers",
    val users: List<MemberConnectionDTO> = emptyList(),
)

@Serializable data class FollowToggleResponse(val following: Boolean = false, val followerCount: Int = 0)
@Serializable data class FollowingIdsResponse(val followingIds: List<String> = emptyList())
@Serializable data class BlockedUserDTO(val id: String, val name: String, val blockedAt: String = "")
@Serializable data class BlockedUsersResponse(
    val blocked: List<BlockedUserDTO> = emptyList(),
    val blockedIds: List<String> = emptyList(),
)
@Serializable data class BlockToggleResponse(val blocked: Boolean = false)
@Serializable data class RemoveFollowerResponse(val removed: Boolean = false, val followerCount: Int = 0)

@Serializable data class WrappedCountItemDTO(val name: String, val count: Int)
@Serializable data class WrappedVenueCountsDTO(val IMAX: Int = 0, val THEATER: Int = 0, val COUCH: Int = 0)

@Serializable
data class WrappedTopTitleDTO(
    val id: String,
    val slug: String,
    val title: String,
    val type: MediaType = MediaType.MOVIE,
    val releaseYear: Int = 2026,
    val posterUrl: String = "",
    val score: Double = 0.0,
    val verdict: VerdictInfo = VerdictInfo(),
)

@Serializable
data class WrappedTimelineTitleDTO(
    val id: String,
    val slug: String,
    val title: String,
    val type: MediaType = MediaType.MOVIE,
    val releaseYear: Int = 2026,
    val language: String = "English",
    val posterUrl: String = "",
    val foundersCutScore: Double = 0.0,
)

@Serializable
data class WrappedTimelineEntryDTO(
    val id: String,
    val titleId: String,
    val venue: WatchVenue = WatchVenue.COUCH,
    val watchedOn: String = "",
    val myScore: Double? = null,
    val myVerdict: VerdictInfo? = null,
    val title: WrappedTimelineTitleDTO,
)

@Serializable
data class WrappedDTO(
    val year: Int,
    val memberName: String = "",
    val memberId: String = "",
    val persona: String = "Cinema Explorer",
    val totalTitles: Int = 0,
    val movieCount: Int = 0,
    val seriesCount: Int = 0,
    val totalHours: Int = 0,
    val reviewCount: Int = 0,
    val averageScore: Double? = null,
    val venueCounts: WrappedVenueCountsDTO = WrappedVenueCountsDTO(),
    val topGenres: List<WrappedCountItemDTO> = emptyList(),
    val topLanguages: List<WrappedCountItemDTO> = emptyList(),
    val highestRatedTitle: WrappedTopTitleDTO? = null,
    val diaryTimeline: List<WrappedTimelineEntryDTO> = emptyList(),
)

@Serializable data class WrappedResponse(val wrapped: WrappedDTO)
@Serializable data class OAuthStatusResponse(val google: Boolean = true, val apple: Boolean = true)

// API Response Envelopes
@Serializable data class FeedResponse(val feed: HomeFeedDTO)
@Serializable data class TitlesResponse(
    val titles: List<PublicTitleDTO>,
    val totalCount: Int? = null,
    val upcomingCount: Int? = null,
)
@Serializable data class TitleDetailResponse(
    val title: PublicTitleDTO,
    val reviews: List<RoomReviewDTO> = emptyList(),
    val myReview: RoomReviewDTO? = null,
    val similarTitles: List<PublicTitleDTO> = emptyList(),
    val inWatchlist: Boolean = false,
    val isNotifying: Boolean? = null,
)
@Serializable data class AuthResponse(val token: String? = null, val user: AuthUser)
@Serializable data class MeResponse(val user: AuthUser? = null)
@Serializable data class WatchlistResponse(
    val titles: List<PublicTitleDTO> = emptyList(),
    val titleIds: List<String> = emptyList(),
)
@Serializable data class WatchlistToggleResponse(val inWatchlist: Boolean = false)
@Serializable data class NotifyListResponse(
    val titles: List<PublicTitleDTO> = emptyList(),
    val titleIds: List<String> = emptyList(),
)
@Serializable data class NotifyToggleResponse(
    val interested: Boolean = false,
    val notifyCount: Int = 0,
)
@Serializable data class NotificationsResponse(
    val unreadCount: Int = 0,
    val notifications: List<AppNotificationDTO> = emptyList(),
)
@Serializable data class NotificationReadResponse(
    val ok: Boolean = true,
    val unreadCount: Int = 0,
)
@Serializable data class ReviewSaveResponse(
    val review: RoomReviewDTO,
    val title: PublicTitleDTO,
)
@Serializable data class ReviewDeleteResponse(
    val ok: Boolean = true,
    val title: PublicTitleDTO,
)
@Serializable data class AccountResponse(val account: AccountDetailsDTO)
@Serializable data class AccountUpdateResponse(val user: AuthUser)
@Serializable data class BasicOkResponse(val ok: Boolean? = null, val message: String? = null)
@Serializable data class ApiErrorBody(val error: String? = null)

object CineUrlResolver {
    fun absoluteAvatarUrl(raw: String?): String? {
        val trimmed = raw?.trim().orEmpty()
        if (trimmed.isEmpty()) return null
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed
        return if (trimmed.startsWith("/")) {
            "https://thecinemontage.com$trimmed"
        } else {
            "https://thecinemontage.com/$trimmed"
        }
    }
}

object CineDateUtils {
    fun formatYmd(raw: String?): String? {
        val clean = raw?.trim()?.take(10) ?: return null
        if (clean.isEmpty()) return null
        return try {
            LocalDate.parse(clean).format(DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US))
        } catch (_: Exception) {
            null
        }
    }

    fun formatMonthYear(isoString: String): String {
        return try {
            val instant = Instant.parse(isoString)
            instant.atZone(ZoneOffset.UTC).format(DateTimeFormatter.ofPattern("MMM yyyy", Locale.US))
        } catch (_: Exception) {
            "2026"
        }
    }

    fun relativeTime(isoString: String): String {
        if (isoString.isBlank()) return ""
        val instant = try {
            Instant.parse(isoString)
        } catch (_: Exception) {
            return ""
        }
        val mins = ((System.currentTimeMillis() - instant.toEpochMilli()) / 60_000L).coerceAtLeast(1)
        return when {
            mins < 60 -> "${mins}m ago"
            mins < 1440 -> "${mins / 60}h ago"
            mins < 43200 -> "${mins / 1440}d ago"
            else -> formatMonthYear(isoString)
        }
    }
}
