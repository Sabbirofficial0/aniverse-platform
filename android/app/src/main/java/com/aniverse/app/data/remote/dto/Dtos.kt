package com.aniverse.app.data.remote.dto

import com.aniverse.app.domain.model.Episode
import com.aniverse.app.domain.model.Media
import com.aniverse.app.domain.model.MediaKind
import com.aniverse.app.domain.model.PlaybackSource
import com.aniverse.app.domain.model.Season
import com.aniverse.app.domain.model.SourceType
import kotlinx.serialization.Serializable

/**
 * Wire envelope of the deployed AniVerse anime API (Renime).
 *
 * Success: `{ "success": true, "data": …, "message": …, "timestamp": … }`
 * Failure: `{ "success": false, "error": "…", "message": …, "timestamp": … }`
 */
@Serializable
data class Envelope<T>(
    val success: Boolean = true,
    val data: T? = null,
    val error: String? = null,
    val message: String? = null,
    val timestamp: String? = null,
)

@Serializable
data class ProviderDto(
    val id: String = "",
    val name: String = "",
    val baseUrl: String? = null,
)

@Serializable
data class ProvidersData(
    val default: String? = null,
    val providers: List<ProviderDto> = emptyList(),
)

@Serializable
data class HealthData(
    val status: String? = null,
    val uptime: Double? = null,
    val defaultProvider: String? = null,
    val providers: List<ProviderDto> = emptyList(),
)

/** A single title coming from the catalog / search endpoints. */
@Serializable
data class RenimeMediaRef(
    val id: String = "",
    val type: String = "series",
    val title: String = "",
    val image: String? = null,
)

@Serializable
data class RenimeSearchData(
    val items: List<RenimeMediaRef> = emptyList(),
)

@Serializable
data class RenimeHomeItem(
    val id: String = "",
    val type: String = "series",
    val title: String = "",
    val image: String? = null,
    val season: String? = null,
    val episodes: String? = null,
)

@Serializable
data class RenimeHomeData(
    val newestDrops: List<RenimeHomeItem> = emptyList(),
    val newAnimeArrivals: List<RenimeHomeItem> = emptyList(),
    val cartoonSeries: List<RenimeHomeItem> = emptyList(),
    val animeMovies: List<RenimeHomeItem> = emptyList(),
    val cartoonFilms: List<RenimeHomeItem> = emptyList(),
    val mostWatchedShows: List<RenimeHomeItem> = emptyList(),
    val mostWatchedFilms: List<RenimeHomeItem> = emptyList(),
)

@Serializable
data class RenimeEpisodeRef(
    val id: String = "",
    val season: Int? = null,
    val episode: Int? = null,
    val title: String? = null,
    val image: String? = null,
)

@Serializable
data class RenimeDetailsData(
    val id: String = "",
    val type: String = "series",
    val postId: String? = null,
    val title: String = "",
    val image: String? = null,
    val background: String? = null,
    val description: String? = null,
    val genres: List<String> = emptyList(),
    val languages: List<String> = emptyList(),
    val duration: String? = null,
    val year: String? = null,
    val recommended: List<RenimeMediaRef> = emptyList(),
    val seasonsList: List<Int>? = null,
    val seasons: List<Int>? = null,
    val episodesList: List<RenimeEpisodeRef> = emptyList(),
) {
    /** The scrape returns the season numbers under both keys for series. */
    val resolvedSeasons: List<Int> get() = seasonsList ?: seasons ?: emptyList()
}

@Serializable
data class RenimeEpisodesData(
    val id: String? = null,
    val postId: String? = null,
    val season: Int? = null,
    val episodes: List<RenimeEpisodeRef> = emptyList(),
)

@Serializable
data class RenimeEmbedServer(
    val server: Int? = null,
    val name: String? = null,
    val url: String? = null,
)

@Serializable
data class RenimeEmbedData(
    val id: String? = null,
    val servers: List<RenimeEmbedServer> = emptyList(),
)

@Serializable
data class RenimeCategoryData(
    val currentPage: Int = 1,
    val totalPages: Int = 1,
    val items: List<RenimeMediaRef> = emptyList(),
)

fun RenimeMediaRef.toDomain(kind: MediaKind): Media = Media(
    id = id,
    kind = kind,
    title = title.ifBlank { "Untitled" },
    originalTitle = null,
    synopsis = null,
    year = null,
    poster = image,
    backdrop = image,
    score = null,
    genres = emptyList(),
    episodeCount = null,
    seasonCount = null,
    status = null,
    format = null,
    runtimeMinutes = null,
)

fun RenimeDetailsData.toMedia(): Media = Media(
    id = id.ifBlank { postId.orEmpty() },
    kind = MediaKind.fromRenimeType(type),
    title = title.ifBlank { "Untitled" },
    originalTitle = null,
    synopsis = description?.takeIf { it.isNotBlank() },
    year = year?.toIntOrNull(),
    poster = image,
    backdrop = background?.takeIf { it.isNotBlank() } ?: image,
    score = null,
    genres = genres,
    episodeCount = if (episodesList.isEmpty()) null else episodesList.size,
    seasonCount = resolvedSeasons.size.takeIf { it > 0 },
    status = null,
    format = if (type.equals("movie", ignoreCase = true)) "Movie" else "TV",
    runtimeMinutes = duration?.toIntOrNull(),
)

fun RenimeDetailsData.toSeasons(): List<Season> = resolvedSeasons.map { number ->
    Season(
        id = "${id.ifBlank { postId.orEmpty() }}#season=$number",
        mediaId = id.ifBlank { postId.orEmpty() },
        number = number,
        title = "Season $number",
        episodeCount = episodesList.count { it.season == number },
        poster = null,
    )
}

fun RenimeEpisodesData.toEpisodes(): List<Episode> = episodes.map { episode ->
    Episode(
        id = episode.id,
        seasonId = episode.season?.toString().orEmpty(),
        number = episode.episode ?: 0,
        title = episode.title?.takeIf { it.isNotBlank() } ?: "Episode ${episode.episode ?: 0}",
        synopsis = null,
        airDate = null,
        runtimeMinutes = null,
        still = episode.image,
    )
}

fun RenimeEmbedData.toSources(): List<PlaybackSource> = servers.mapNotNull { server ->
    val url = server.url?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
    PlaybackSource(
        id = "embed-${server.server ?: 0}",
        type = SourceType.OFFICIAL_DEEPLINK,
        provider = server.name?.takeIf { it.isNotBlank() } ?: "Provider",
        label = server.name?.takeIf { it.isNotBlank() } ?: "Watch now",
        url = url,
        requiresAuth = false,
    )
}
