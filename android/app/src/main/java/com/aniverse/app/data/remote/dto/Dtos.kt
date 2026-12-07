package com.aniverse.app.data.remote.dto

import com.aniverse.app.domain.model.Episode
import com.aniverse.app.domain.model.Media
import com.aniverse.app.domain.model.MediaKind
import com.aniverse.app.domain.model.PlaybackSource
import com.aniverse.app.domain.model.Season
import com.aniverse.app.domain.model.SourceType
import kotlinx.serialization.Serializable

@Serializable
data class TitlesDto(
    val display: String = "",
    val english: String? = null,
    val romaji: String? = null,
    val native: String? = null
)

@Serializable
data class ScoreDto(
    val value: Double = 0.0,
    val source: String? = null,
    val votes: Int? = null
)

@Serializable
data class ArtworkDto(
    val poster: String? = null,
    val backdrop: String? = null,
    val logo: String? = null,
    val color: String? = null
)

@Serializable
data class MediaDto(
    val id: String = "",
    val kind: String = "ANIME",
    val title: TitlesDto = TitlesDto(),
    val year: Int? = null,
    val status: String? = null,
    val format: String? = null,
    val synopsis: String? = null,
    val genres: List<String> = emptyList(),
    val score: ScoreDto? = null,
    val artwork: ArtworkDto = ArtworkDto(),
    val seasonCount: Int? = null,
    val episodeCount: Int? = null,
    val runtimeMinutes: Int? = null,
    val confidence: Double? = null
)

@Serializable
data class SeasonDto(
    val id: String = "",
    val mediaId: String = "",
    val number: Int = 1,
    val title: String = "",
    val year: Int? = null,
    val episodeCount: Int = 0,
    val overview: String? = null,
    val poster: String? = null
)

@Serializable
data class EpisodeDto(
    val id: String = "",
    val seasonId: String = "",
    val number: Int = 0,
    val absoluteNumber: Int? = null,
    val title: String? = null,
    val synopsis: String? = null,
    val airDate: String? = null,
    val runtimeMinutes: Int? = null,
    val still: String? = null
)

@Serializable
data class SourceDto(
    val id: String = "",
    val type: String = "UNKNOWN",
    val provider: String = "",
    val label: String = "",
    val url: String = "",
    val audio: String? = null,
    val quality: String? = null,
    val requiresAuth: Boolean = false,
    val license: String? = null
)

@Serializable
data class SourcesDto(
    val mediaId: String? = null,
    val episodeId: String? = null,
    val season: Int? = null,
    val episode: Int? = null,
    val sources: List<SourceDto> = emptyList()
)

@Serializable
data class ApiErrorDto(
    val code: String? = null,
    val message: String? = null
)

@Serializable
data class ApiMeta(
    val page: Int? = null,
    val perPage: Int? = null,
    val total: Int? = null,
    val sources: List<String> = emptyList(),
    val degraded: Boolean = false,
    val requestId: String? = null
)

@Serializable
data class Envelope<T>(
    val data: T? = null,
    val meta: ApiMeta? = null,
    val error: ApiErrorDto? = null
)

fun MediaDto.toDomain(): Media {
    val displayTitle = title.display.ifBlank { title.romaji ?: title.english ?: title.native ?: "Untitled" }
    val original = listOf(title.romaji, title.native, title.english)
        .firstOrNull { !it.isNullOrBlank() && it != displayTitle }
    return Media(
        id = id,
        kind = MediaKind.fromApi(kind),
        title = displayTitle,
        originalTitle = original,
        synopsis = synopsis?.takeIf { it.isNotBlank() },
        year = year,
        poster = artwork.poster,
        backdrop = artwork.backdrop,
        score = score?.value?.takeIf { it > 0 },
        genres = genres,
        episodeCount = episodeCount,
        seasonCount = seasonCount,
        status = status,
        format = format,
        runtimeMinutes = runtimeMinutes
    )
}

fun SeasonDto.toDomain(): Season = Season(
    id = id,
    mediaId = mediaId,
    number = number,
    title = title.ifBlank { "Season $number" },
    episodeCount = episodeCount,
    poster = poster
)

fun EpisodeDto.toDomain(): Episode = Episode(
    id = id,
    seasonId = seasonId,
    number = number,
    title = title?.takeIf { it.isNotBlank() } ?: "Episode $number",
    synopsis = synopsis?.takeIf { it.isNotBlank() },
    airDate = airDate,
    runtimeMinutes = runtimeMinutes,
    still = still
)

fun SourceDto.toDomain(): PlaybackSource = PlaybackSource(
    id = id,
    type = SourceType.fromWire(type),
    provider = provider,
    label = label.ifBlank { provider },
    url = url,
    requiresAuth = requiresAuth
)
