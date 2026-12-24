package com.thecinemontage.android

import android.app.Application
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.disk.DiskCache
import coil3.disk.directory
import coil3.memory.MemoryCache
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.request.crossfade
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.data.PushNotificationHelper
import com.thecinemontage.android.data.TokenStore

class CineMontageApplication : Application(), SingletonImageLoader.Factory {
    override fun onCreate() {
        super.onCreate()
        TokenStore.init(this)
        PushNotificationHelper.init(this)
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader {
        return ImageLoader.Builder(context)
            .components {
                add(OkHttpNetworkFetcherFactory(callFactory = { ApiClient.okHttp }))
            }
            .memoryCache {
                MemoryCache.Builder()
                    .maxSizePercent(context, 0.25)
                    .build()
            }
            .diskCache {
                DiskCache.Builder()
                    .directory(cacheDir.resolve("poster_image_cache"))
                    .maxSizeBytes(300L * 1024L * 1024L)
                    .build()
            }
            .crossfade(200)
            .build()
    }
}
