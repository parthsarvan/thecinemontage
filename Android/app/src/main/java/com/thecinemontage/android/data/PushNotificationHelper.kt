package com.thecinemontage.android.data

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.thecinemontage.android.MainActivity
import com.thecinemontage.android.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

object PushNotificationHelper {
    const val CHANNEL_ID = "review_alerts"
    const val EXTRA_SLUG = "extra_review_slug"
    private const val PREFS_NAME = "cinemontage_push_prefs"
    private const val KEY_FCM_TOKEN = "fcm_device_token"

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var appContext: Context

    fun init(context: Context) {
        appContext = context.applicationContext
        createNotificationChannel(appContext)
    }

    private fun createNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Review Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Alerts when The Founder's Cut drops for movies and TV series you follow."
                enableVibration(true)
            }
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    fun cacheToken(token: String) {
        if (!::appContext.isInitialized || token.isBlank()) return
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_FCM_TOKEN, token)
            .apply()
    }

    fun loadCachedToken(): String? {
        if (!::appContext.isInitialized) return null
        return appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_FCM_TOKEN, null)
    }

    fun syncTokenIfSignedIn() {
        if (TokenStore.loadToken() == null) return
        val cached = loadCachedToken()
        if (!cached.isNullOrBlank()) {
            scope.launch {
                runCatching { ApiClient.registerPushDeviceToken(cached) }
            }
        }
        runCatching {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { freshToken ->
                if (!freshToken.isNullOrBlank()) {
                    cacheToken(freshToken)
                    scope.launch {
                        runCatching { ApiClient.registerPushDeviceToken(freshToken) }
                    }
                }
            }
        }
    }

    fun unregisterOnSignOut() {
        val token = loadCachedToken() ?: return
        if (TokenStore.loadToken() == null) return
        scope.launch {
            runCatching { ApiClient.unregisterPushDeviceToken(token) }
        }
    }
}

class CineMontageMessagingService : FirebaseMessagingService() {
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        PushNotificationHelper.init(applicationContext)
        PushNotificationHelper.cacheToken(token)
        if (TokenStore.loadToken() != null) {
            serviceScope.launch {
                runCatching { ApiClient.registerPushDeviceToken(token) }
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        PushNotificationHelper.init(applicationContext)

        val title = message.notification?.title
            ?: message.data["title"]
            ?: "theCineMontage"
        val body = message.notification?.body
            ?: message.data["body"]
            ?: "A new Founder's Cut verdict is live!"
        val slug = message.data["slug"]?.trim()

        val tapIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (!slug.isNullOrEmpty()) {
                putExtra(PushNotificationHelper.EXTRA_SLUG, slug)
                putExtra("slug", slug)
            }
        }

        val pendingIntent = PendingIntent.getActivity(
            this,
            slug?.hashCode() ?: System.currentTimeMillis().toInt(),
            tapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(this, PushNotificationHelper.CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(slug?.hashCode() ?: (System.currentTimeMillis() % 100_000).toInt(), notification)
    }
}
