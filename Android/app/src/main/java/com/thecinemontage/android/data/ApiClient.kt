package com.thecinemontage.android.data

import com.thecinemontage.android.models.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.CacheControl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class ApiException(message: String) : Exception(message)

object ApiClient {
    const val BASE_URL = "https://thecinemontage.com"

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
    }

    private val mediaTypeJson = "application/json; charset=utf-8".toMediaType()

    val okHttp: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    private suspend inline fun <reified T> send(
        path: String,
        method: String = "GET",
        bodyFields: Map<String, JsonPrimitive>? = null,
        requiresAuth: Boolean = false,
    ): T = withContext(Dispatchers.IO) {
        val builder = Request.Builder()
            .url("$BASE_URL$path")
            .cacheControl(CacheControl.FORCE_NETWORK)
            .header("Accept", "application/json")
            .header("Cache-Control", "no-cache")

        val token = TokenStore.loadToken()
        if (!token.isNullOrEmpty()) {
            builder.header("Authorization", "Bearer $token")
        } else if (requiresAuth) {
            throw ApiException("Please sign in to continue.")
        }

        val reqBody = bodyFields?.let {
            JsonObject(it).toString().toRequestBody(mediaTypeJson)
        }

        when (method) {
            "GET" -> builder.get()
            "POST" -> builder.post(reqBody ?: "{}".toRequestBody(mediaTypeJson))
            "PATCH" -> builder.patch(reqBody ?: "{}".toRequestBody(mediaTypeJson))
            "DELETE" -> if (reqBody != null) builder.delete(reqBody) else builder.delete()
            else -> builder.method(method, reqBody)
        }

        val response = try {
            okHttp.newCall(builder.build()).execute()
        } catch (e: Exception) {
            throw ApiException(e.localizedMessage ?: "Network error. Check your connection.")
        }

        response.use { res ->
            val raw = res.body?.string().orEmpty()
            if (res.code == 401) {
                val errMsg = runCatching { json.decodeFromString<ApiErrorBody>(raw).error }.getOrNull()
                throw ApiException(errMsg ?: "Please sign in to continue.")
            }
            if (!res.isSuccessful) {
                val errMsg = runCatching { json.decodeFromString<ApiErrorBody>(raw).error }.getOrNull()
                throw ApiException(errMsg ?: "Request failed (HTTP ${res.code}).")
            }
            try {
                json.decodeFromString<T>(raw)
            } catch (_: Exception) {
                throw ApiException("Unexpected response from server.")
            }
        }
    }

    private fun enc(value: String): String = URLEncoder.encode(value, "UTF-8").replace("+", "%20")

    // MARK: - Feeds & Catalog
    suspend fun fetchFeed(type: MediaType? = null): HomeFeedDTO {
        val path = type?.let { "/api/feed?type=${it.apiValue}" } ?: "/api/feed"
        return send<FeedResponse>(path).feed
    }

    suspend fun fetchAllTitles(includeUpcoming: Boolean = true): List<PublicTitleDTO> {
        val path = if (includeUpcoming) "/api/titles?includeUpcoming=true" else "/api/titles"
        return send<TitlesResponse>(path).titles
    }

    /** Smart server-filtered catalog fetch for instant "See All ->" navigation (pulls only matching rows). */
    suspend fun fetchFilteredTitles(
        type: MediaType? = null,
        status: ExploreReleaseStatus = ExploreReleaseStatus.RELEASED,
        source: ExploreScoreSource = ExploreScoreSource.FOUNDERS,
        tier: VerdictTier? = null,
        windowDays: Int? = null,
    ): TitlesResponse {
        val params = mutableListOf<String>()
        if (type != null) {
            params.add("type=${type.apiValue}")
        }
        when (status) {
            ExploreReleaseStatus.UPCOMING -> params.add("upcoming=true")
            ExploreReleaseStatus.ALL -> params.add("includeUpcoming=true")
            ExploreReleaseStatus.RELEASED -> Unit
        }
        if (status != ExploreReleaseStatus.UPCOMING && source == ExploreScoreSource.CRITICS) {
            params.add("source=critics")
        }
        if (status != ExploreReleaseStatus.UPCOMING && (windowDays == 30 || windowDays == 60)) {
            params.add("window=${windowDays}d")
        }
        if (status != ExploreReleaseStatus.UPCOMING && tier != null) {
            params.add("tier=${tier.apiValue}")
        }
        val suffix = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        return send("/api/titles$suffix")
    }

    suspend fun fetchTitleDetail(slug: String): TitleDetailResponse {
        return send("/api/titles/${enc(slug)}")
    }

    // MARK: - Auth & OAuth
    suspend fun fetchMe(): AuthUser? = send<MeResponse>("/api/auth/me").user

    suspend fun fetchOAuthStatus(): OAuthStatusResponse = send("/api/auth/oauth/status")

    suspend fun login(email: String, password: String): AuthResponse = send(
        path = "/api/auth/login",
        method = "POST",
        bodyFields = mapOf("email" to JsonPrimitive(email), "password" to JsonPrimitive(password))
    )

    suspend fun register(name: String, email: String, password: String): AuthResponse = send(
        path = "/api/auth/register",
        method = "POST",
        bodyFields = mapOf(
            "name" to JsonPrimitive(name),
            "email" to JsonPrimitive(email),
            "password" to JsonPrimitive(password)
        )
    )

    // MARK: - The Room & Approved Critics Reviews (Per-Season TV Support v1.6)
    suspend fun submitReview(
        slug: String,
        score: Double,
        comment: String,
        seasonNumber: Int = 0,
        externalReviewUrl: String? = null,
    ): ReviewSaveResponse {
        val fields = mutableMapOf<String, JsonPrimitive>(
            "score" to JsonPrimitive(score),
            "comment" to JsonPrimitive(comment),
            "seasonNumber" to JsonPrimitive(seasonNumber),
        )
        if (externalReviewUrl != null) {
            fields["externalReviewUrl"] = JsonPrimitive(externalReviewUrl)
        }
        return send(
            path = "/api/titles/${enc(slug)}/reviews",
            method = "POST",
            bodyFields = fields,
            requiresAuth = true
        )
    }

    suspend fun deleteMyReview(slug: String, reviewId: String? = null): ReviewDeleteResponse {
        val qs = if (!reviewId.isNullOrBlank()) "?reviewId=${enc(reviewId)}" else ""
        return send(
            path = "/api/titles/${enc(slug)}/reviews$qs",
            method = "DELETE",
            requiresAuth = true
        )
    }

    // MARK: - Approved Critics Directory & Profile Photo Upload (v1.6)
    suspend fun fetchCriticsDirectory(): CriticsDirectoryResponse = send("/api/critics")

    suspend fun uploadAvatar(jpegBytes: ByteArray): AvatarUploadResponse = withContext(Dispatchers.IO) {
        val token = TokenStore.loadToken()
        if (token.isNullOrEmpty()) {
            throw ApiException("Please sign in to upload a profile photo.")
        }
        val body = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart(
                "file",
                "avatar.jpg",
                jpegBytes.toRequestBody("image/jpeg".toMediaType())
            )
            .build()

        val request = Request.Builder()
            .url("$BASE_URL/api/account/avatar")
            .cacheControl(CacheControl.FORCE_NETWORK)
            .header("Accept", "application/json")
            .header("Authorization", "Bearer $token")
            .post(body)
            .build()

        val response = try {
            okHttp.newCall(request).execute()
        } catch (e: Exception) {
            throw ApiException(e.localizedMessage ?: "Network error uploading photo.")
        }

        response.use { res ->
            val raw = res.body?.string().orEmpty()
            if (!res.isSuccessful) {
                val errMsg = runCatching { json.decodeFromString<ApiErrorBody>(raw).error }.getOrNull()
                throw ApiException(errMsg ?: "Could not upload photo (HTTP ${res.code}).")
            }
            runCatching { json.decodeFromString<AvatarUploadResponse>(raw) }
                .getOrElse { throw ApiException("Unexpected response from server.") }
        }
    }

    suspend fun removeAvatar(): AvatarUploadResponse = send(
        path = "/api/account/avatar",
        method = "DELETE",
        requiresAuth = true
    )

    // MARK: - Watchlist
    suspend fun fetchWatchlist(): WatchlistResponse = send("/api/watchlist")

    suspend fun toggleWatchlist(titleId: String): Boolean = send<WatchlistToggleResponse>(
        path = "/api/watchlist",
        method = "POST",
        bodyFields = mapOf("titleId" to JsonPrimitive(titleId)),
        requiresAuth = true
    ).inWatchlist

    // MARK: - Upcoming Notify Me & Alerts
    suspend fun fetchNotifying(): NotifyListResponse = send("/api/upcoming/notify")

    suspend fun toggleNotify(titleId: String): NotifyToggleResponse = send(
        path = "/api/upcoming/notify",
        method = "POST",
        bodyFields = mapOf("titleId" to JsonPrimitive(titleId)),
        requiresAuth = true
    )

    suspend fun fetchNotifications(): NotificationsResponse = send("/api/notifications")

    suspend fun markNotificationRead(id: String): Int = send<NotificationReadResponse>(
        path = "/api/notifications",
        method = "PATCH",
        bodyFields = mapOf("id" to JsonPrimitive(id)),
        requiresAuth = true
    ).unreadCount

    suspend fun markAllNotificationsRead(): Int = send<NotificationReadResponse>(
        path = "/api/notifications",
        method = "PATCH",
        bodyFields = mapOf("markAll" to JsonPrimitive(true)),
        requiresAuth = true
    ).unreadCount

    // MARK: - Native Android FCM Push Device Registration
    suspend fun registerPushDeviceToken(token: String) {
        send<BasicOkResponse>(
            path = "/api/devices",
            method = "POST",
            bodyFields = mapOf(
                "token" to JsonPrimitive(token),
                "platform" to JsonPrimitive("ANDROID"),
                "sandbox" to JsonPrimitive(false)
            ),
            requiresAuth = true
        )
    }

    suspend fun unregisterPushDeviceToken(token: String) {
        send<BasicOkResponse>(
            path = "/api/devices",
            method = "DELETE",
            bodyFields = mapOf("token" to JsonPrimitive(token)),
            requiresAuth = true
        )
    }

    // MARK: - Account & Permanent Deletion
    suspend fun fetchAccount(): AccountDetailsDTO =
        send<AccountResponse>("/api/account", requiresAuth = true).account

    suspend fun updateDisplayName(name: String): AuthUser = send<AccountUpdateResponse>(
        path = "/api/account",
        method = "PATCH",
        bodyFields = mapOf("name" to JsonPrimitive(name)),
        requiresAuth = true
    ).user

    suspend fun changePassword(currentPassword: String, newPassword: String) {
        send<BasicOkResponse>(
            path = "/api/account/password",
            method = "POST",
            bodyFields = mapOf(
                "currentPassword" to JsonPrimitive(currentPassword),
                "newPassword" to JsonPrimitive(newPassword)
            ),
            requiresAuth = true
        )
    }

    suspend fun deleteAccount(password: String, confirmation: String) {
        send<BasicOkResponse>(
            path = "/api/account",
            method = "DELETE",
            bodyFields = mapOf(
                "password" to JsonPrimitive(password),
                "confirmation" to JsonPrimitive(confirmation)
            ),
            requiresAuth = true
        )
    }

    // MARK: - Tonight's Pick (10-Second Finder)
    suspend fun fetchPicks(
        platform: String,
        type: String,
        lang: String,
        genre: String,
        minScore: String,
    ): PicksResponse {
        val qs = buildString {
            append("/api/picks?platform=").append(enc(platform))
            append("&type=").append(enc(type))
            append("&lang=").append(enc(lang))
            append("&genre=").append(enc(genre))
            append("&minScore=").append(enc(minScore))
        }
        return send(qs)
    }

    // MARK: - Member Profiles, Follow, Remove Follower & Block
    suspend fun fetchMemberProfile(id: String): MemberPublicProfileDTO =
        send<MemberProfileResponse>("/api/members/${enc(id)}").member

    suspend fun fetchMemberConnections(id: String, tab: String): List<MemberConnectionDTO> =
        send<MemberConnectionsResponse>("/api/members/${enc(id)}/connections?tab=${enc(tab)}").users

    suspend fun toggleFollow(memberId: String): FollowToggleResponse = send(
        path = "/api/members/${enc(memberId)}/follow",
        method = "POST",
        requiresAuth = true
    )

    suspend fun fetchFollowingIds(): List<String> =
        send<FollowingIdsResponse>("/api/members/following").followingIds

    suspend fun removeFollower(followerId: String): RemoveFollowerResponse = send(
        path = "/api/members/followers/${enc(followerId)}",
        method = "DELETE",
        requiresAuth = true
    )

    suspend fun fetchBlockedUsers(): BlockedUsersResponse = send("/api/members/blocked")

    suspend fun blockUser(memberId: String): Boolean = send<BlockToggleResponse>(
        path = "/api/members/${enc(memberId)}/block",
        method = "POST",
        requiresAuth = true
    ).blocked

    suspend fun unblockUser(memberId: String): Boolean = send<BlockToggleResponse>(
        path = "/api/members/${enc(memberId)}/block",
        method = "DELETE",
        requiresAuth = true
    ).blocked

    // MARK: - Watch Diary & CineMontage Wrapped
    suspend fun fetchDiary(): Map<String, DiaryEntrySummaryDTO> =
        send<DiaryListResponse>("/api/diary").byTitleId

    suspend fun logDiary(titleId: String, venue: WatchVenue): DiaryEntrySummaryDTO {
        val entry = send<DiarySaveResponse>(
            path = "/api/diary",
            method = "POST",
            bodyFields = mapOf(
                "titleId" to JsonPrimitive(titleId),
                "venue" to JsonPrimitive(venue.apiValue)
            ),
            requiresAuth = true
        ).entry
        return DiaryEntrySummaryDTO(venue = entry.venue, watchedOn = entry.watchedOn)
    }

    suspend fun removeDiary(titleId: String) {
        send<BasicOkResponse>(
            path = "/api/diary?titleId=${enc(titleId)}",
            method = "DELETE",
            requiresAuth = true
        )
    }

    suspend fun fetchWrapped(year: Int): WrappedDTO =
        send<WrappedResponse>("/api/wrapped?year=$year", requiresAuth = true).wrapped

    // MARK: - Cast Actor Profile & Filmography (v1.5)
    suspend fun fetchCastProfile(
        personId: Int?,
        name: String,
        releaseDate: String?,
        releaseYear: Int,
        excludeSlug: String,
    ): CastProfileResponse {
        val qs = buildString {
            append("/api/cast?")
            if (personId != null) append("personId=$personId&")
            append("name=").append(enc(name))
            append("&releaseYear=").append(releaseYear)
            append("&excludeSlug=").append(enc(excludeSlug))
            append("&filmography=1")
            if (!releaseDate.isNullOrBlank()) {
                append("&releaseDate=").append(enc(releaseDate))
            }
        }
        return send(qs)
    }

    // MARK: - Email Verification OTP & Approved Critics (v1.5)
    suspend fun sendEmailVerificationCode(): EmailVerifySendResponse = send(
        path = "/api/account/verify-email/send",
        method = "POST",
        requiresAuth = true
    )

    suspend fun confirmEmailVerificationCode(code: String): EmailVerifyConfirmResponse = send(
        path = "/api/account/verify-email/confirm",
        method = "POST",
        bodyFields = mapOf("code" to JsonPrimitive(code)),
        requiresAuth = true
    )

    suspend fun fetchCriticApplication(): CriticApplicationDTO? =
        send<CriticApplicationResponse>("/api/account/critic-application", requiresAuth = true).application

    suspend fun submitCriticApplication(
        publicationName: String,
        existingPlatforms: String,
        portfolioLinks: String,
        bio: String,
    ): CriticApplicationResponse = send(
        path = "/api/account/critic-application",
        method = "POST",
        bodyFields = mapOf(
            "publicationName" to JsonPrimitive(publicationName),
            "existingPlatforms" to JsonPrimitive(existingPlatforms),
            "portfolioLinks" to JsonPrimitive(portfolioLinks),
            "bio" to JsonPrimitive(bio),
        ),
        requiresAuth = true
    )
}
