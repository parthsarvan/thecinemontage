package com.thecinemontage.android.models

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
    val roomScore: Double? = null,
    val roomVerdict: VerdictInfo? = null,
    val roomReviewCount: Int = 0,
    val createdAt: String = "",
) {
    val isUpcomingRelease: Boolean get() = isUpcoming ?: false
    val waitingCount: Int get() = notifyCount ?: 0
    val watchProvidersList: List<WatchProviderDTO> get() = watchProviders.orEmpty()

    val cleanTrailerKey: String?
        get() = trailerKey?.trim()?.takeIf { it.length == 11 }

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
            "Check out the review for \"$title\" on theCineMontage — see The Founder's Cut & The Room verdict! $webShareUrl"
        }
}

@Serializable
data class RoomReviewDTO(
    val id: String,
    val titleId: String,
    val userId: String,
    val userName: String,
    val score: Double,
    val comment: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
)

@Serializable
data class HomeFeedDTO(
    val heroTitles: List<PublicTitleDTO> = emptyList(),
    val upcomingTitles: List<PublicTitleDTO>? = null,
    val latestTitles: List<PublicTitleDTO> = emptyList(),
    val latest30DayCount: Int = 0,
    val premiumRecentTitles: List<PublicTitleDTO> = emptyList(),
    val premium60DayCount: Int = 0,
    val topRatedTitles: List<PublicTitleDTO> = emptyList(),
    val bigScreenPicks: List<PublicTitleDTO> = emptyList(),
    val flexPicks: List<PublicTitleDTO> = emptyList(),
    val homeOnlyPicks: List<PublicTitleDTO> = emptyList(),
    val movies: List<PublicTitleDTO> = emptyList(),
    val tvSeries: List<PublicTitleDTO> = emptyList(),
    val couchAndWeekend: List<PublicTitleDTO> = emptyList(),
) {
    val upcomingList: List<PublicTitleDTO> get() = upcomingTitles.orEmpty()

    fun replacing(updated: PublicTitleDTO): HomeFeedDTO {
        fun swap(list: List<PublicTitleDTO>) = list.map { if (it.id == updated.id) updated else it }
        return copy(
            heroTitles = swap(heroTitles),
            upcomingTitles = upcomingTitles?.let(::swap),
            latestTitles = swap(latestTitles),
            premiumRecentTitles = swap(premiumRecentTitles),
            topRatedTitles = swap(topRatedTitles),
            bigScreenPicks = swap(bigScreenPicks),
            flexPicks = swap(flexPicks),
            homeOnlyPicks = swap(homeOnlyPicks),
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
    val relativeTime: String
        get() {
            val instant = try {
                Instant.parse(createdAt)
            } catch (_: Exception) {
                return ""
            }
            val mins = ((System.currentTimeMillis() - instant.toEpochMilli()) / 60_000L).coerceAtLeast(1)
            return when {
                mins < 60 -> "${mins}m ago"
                mins < 1440 -> "${mins / 60}h ago"
                else -> "${mins / 1440}d ago"
            }
        }
}

@Serializable
data class AuthUser(
    val userId: String,
    val email: String,
    val name: String,
    val role: String = "MEMBER",
) {
    val isAdmin: Boolean get() = role == "ADMIN"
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
    val role: String = "MEMBER",
    val createdAt: String = "",
    val reviewCount: Int = 0,
    val reviews: List<AccountReviewDTO> = emptyList(),
)

// API Response Envelopes
@Serializable data class FeedResponse(val feed: HomeFeedDTO)
@Serializable data class TitlesResponse(val titles: List<PublicTitleDTO>)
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
