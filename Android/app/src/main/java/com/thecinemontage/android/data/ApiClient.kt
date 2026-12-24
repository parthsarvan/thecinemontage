package com.thecinemontage.android.data

import com.thecinemontage.android.models.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.CacheControl
import okhttp3.MediaType.Companion.toMediaType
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

    suspend fun fetchTitleDetail(slug: String): TitleDetailResponse {
        return send("/api/titles/${enc(slug)}")
    }

    // MARK: - Auth
    suspend fun fetchMe(): AuthUser? = send<MeResponse>("/api/auth/me").user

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

    // MARK: - The Room Reviews
    suspend fun submitReview(slug: String, score: Double, comment: String): ReviewSaveResponse = send(
        path = "/api/titles/${enc(slug)}/reviews",
        method = "POST",
        bodyFields = mapOf("score" to JsonPrimitive(score), "comment" to JsonPrimitive(comment)),
        requiresAuth = true
    )

    suspend fun deleteMyReview(slug: String): ReviewDeleteResponse = send(
        path = "/api/titles/${enc(slug)}/reviews",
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
}
