package com.aniverse.app.data.local

import kotlinx.serialization.Serializable

/**
 * One row of on-device watch state. The backend has no accounts in v1, so
 * progress never leaves the device.
 */
@Serializable
data class ProgressEntry(
    val mediaId: String,
    val title: String,
    val poster: String? = null,
    val episodeId: String = "",
    val episodeLabel: String = "",
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val updatedAt: Long = System.currentTimeMillis()
) {
    val fraction: Float
        get() = if (durationMs > 0L) (positionMs.toFloat() / durationMs).coerceIn(0f, 1f) else 0f
}
