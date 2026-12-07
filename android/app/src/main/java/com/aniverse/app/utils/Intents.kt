package com.aniverse.app.utils

import android.content.Context
import android.content.Intent
import android.net.Uri
import com.aniverse.app.domain.model.PlaybackSource
import com.aniverse.app.domain.model.SourceType

fun isDirectVideo(url: String): Boolean {
    val path = url.substringBefore('?').lowercase()
    return path.endsWith(".m3u8") || path.endsWith(".mp4") || path.endsWith(".webm")
}

/**
 * Trailers and licensed destinations open in the provider's own app/browser.
 * Only direct media (a user's own Jellyfin/Plex file, or a licensed embed) is
 * handed to the in-app player.
 */
fun openSource(
    context: Context,
    source: PlaybackSource,
    title: String,
    onPlayInApp: (String, String) -> Unit
) {
    val playableInApp = source.type == SourceType.OFFICIAL_EMBED || isDirectVideo(source.url)
    if (playableInApp) {
        onPlayInApp(source.url, title)
        return
    }
    runCatching {
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(source.url)))
    }
}
