package com.aniverse.app.data.repository

import com.aniverse.app.data.remote.AniVerseApi
import com.aniverse.app.data.remote.ApiResult
import com.aniverse.app.data.remote.apiCall
import com.aniverse.app.data.remote.map
import com.aniverse.app.data.remote.dto.RenimeCategoryData
import com.aniverse.app.data.remote.dto.RenimeDetailsData
import com.aniverse.app.data.remote.dto.RenimeEpisodesData
import com.aniverse.app.data.remote.dto.RenimeSearchData
import com.aniverse.app.data.remote.dto.toDomain
import com.aniverse.app.data.remote.dto.toEpisodes
import com.aniverse.app.data.remote.dto.toMedia
import com.aniverse.app.data.remote.dto.toSeasons
import com.aniverse.app.data.remote.dto.toSources
import com.aniverse.app.domain.model.Episode
import com.aniverse.app.domain.model.Media
import com.aniverse.app.domain.model.MediaKind
import com.aniverse.app.domain.model.PlaybackSource
import com.aniverse.app.domain.model.Season

/**
 * One page of the anime catalog as rendered by the existing UI (hero + rails).
 */
data class MediaPage(
    val items: List<Media>,
    val page: Int,
    val totalPages: Int,
    val hasMore: Boolean,
)

class CatalogRepository(private val api: AniVerseApi) {

    suspend fun trending(kind: MediaKind, page: Int = 1): ApiResult<MediaPage> {
        val type = categoryTypeFor(kind) ?: return ApiResult.Success(MediaPage(emptyList(), page, 1, false))
        return apiCall { api.category(type, page) }.map { data ->
            MediaPage(
                items = data.items.map { it.toDomain(kind) },
                page = data.currentPage,
                totalPages = data.totalPages,
                hasMore = data.currentPage <= data.totalPages,
            )
        }
    }

    suspend fun search(query: String, kind: MediaKind, page: Int = 1): ApiResult<List<Media>> =
        apiCall { api.search(query, null) }.map { data ->
            val items = (data as? RenimeSearchData)?.items.orEmpty()
            items.map { it.toDomain(kind) }
        }

    suspend fun media(id: String): ApiResult<Media> {
        val result = apiCall { api.info(id, null) }
        return when (result) {
            is ApiResult.Success -> {
                val data = result.value as? RenimeDetailsData
                if (data == null) ApiResult.Failure("EMPTY_RESPONSE", "The server returned no data")
                else ApiResult.Success(data.toMedia())
            }
            is ApiResult.Failure -> result
        }
    }

    suspend fun seasons(mediaId: String): ApiResult<List<Season>> {
        val result = apiCall { api.info(mediaId, null) }
        return when (result) {
            is ApiResult.Success -> {
                val data = result.value as? RenimeDetailsData
                if (data == null) ApiResult.Failure("EMPTY_RESPONSE", "The server returned no data")
                else ApiResult.Success(data.toSeasons())
            }
            is ApiResult.Failure -> result
        }
    }

    suspend fun episodes(mediaId: String, seasonNumber: Int): ApiResult<List<Episode>> {
        val result = apiCall { api.episodes(mediaId, seasonNumber) }
        return when (result) {
            is ApiResult.Success -> ApiResult.Success(result.value.toEpisodes())
            is ApiResult.Failure -> result
        }
    }

    suspend fun sources(mediaId: String): ApiResult<List<PlaybackSource>> {
        val result = apiCall { api.embed(mediaId) }
        return when (result) {
            is ApiResult.Success -> ApiResult.Success(result.value.toSources())
            is ApiResult.Failure -> result
        }
    }

    private fun categoryTypeFor(kind: MediaKind): String? = when (kind) {
        MediaKind.MOVIE -> "movies"
        MediaKind.ANIME, MediaKind.TV -> "series"
        MediaKind.KDRAMA -> null
    }
}
