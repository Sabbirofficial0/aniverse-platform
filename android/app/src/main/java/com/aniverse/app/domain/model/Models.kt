package com.aniverse.app.domain.model

enum class MediaKind(val apiValue: String, val label: String) {
    ANIME("ANIME", "Anime"),
    MOVIE("MOVIE", "Movies"),
    TV("TV", "TV"),
    KDRAMA("KDRAMA", "K-Drama");

    companion object {
        fun fromApi(value: String?): MediaKind =
            entries.firstOrNull { it.apiValue.equals(value, ignoreCase = true) } ?: ANIME

        /**
         * Maps the upstream media type of the deployed AniVerse anime API onto the
         * app's kind tabs: `movie` feeds the Movies catalog, `series` feeds the anime
         * series catalog.
         */
        fun fromRenimeType(value: String?): MediaKind = when (value?.lowercase()) {
            "movie" -> MediaKind.MOVIE
            else -> MediaKind.ANIME
        }
    }
}

data class Media(
    val id: String,
    val kind: MediaKind,
    val title: String,
    val originalTitle: String?,
    val synopsis: String?,
    val year: Int?,
    val poster: String?,
    val backdrop: String?,
    val score: Double?,
    val genres: List<String>,
    val episodeCount: Int?,
    val seasonCount: Int?,
    val status: String?,
    val format: String?,
    val runtimeMinutes: Int?
) {
    val scoreLabel: String? = score?.let { "%.1f".format(it) }
}

data class Season(
    val id: String,
    val mediaId: String,
    val number: Int,
    val title: String,
    val episodeCount: Int,
    val poster: String?
)

data class Episode(
    val id: String,
    val seasonId: String,
    val number: Int,
    val title: String,
    val synopsis: String?,
    val airDate: String?,
    val runtimeMinutes: Int?,
    val still: String?
)

enum class SourceType(val wire: String) {
    TRAILER("TRAILER"),
    OFFICIAL_EMBED("OFFICIAL_EMBED"),
    OFFICIAL_DEEPLINK("OFFICIAL_DEEPLINK"),
    UNKNOWN("UNKNOWN");

    val isPlayableInApp: Boolean
        get() = this == OFFICIAL_EMBED

    /** Trailers are free; provider destinations need the viewer's own account. */
    val requiresAccount: Boolean
        get() = this == OFFICIAL_EMBED || this == OFFICIAL_DEEPLINK

    companion object {
        fun fromWire(value: String?): SourceType =
            entries.firstOrNull { it.wire.equals(value, ignoreCase = true) } ?: UNKNOWN
    }
}

data class PlaybackSource(
    val id: String,
    val type: SourceType,
    val provider: String,
    val label: String,
    val url: String,
    val requiresAuth: Boolean
)
