package com.aniverse.app.data.repository

import com.aniverse.app.data.remote.AniVerseApi
import com.aniverse.app.data.remote.ApiResult
import com.aniverse.app.data.remote.apiCall
import com.aniverse.app.data.remote.dto.MediaDto
import com.aniverse.app.data.remote.dto.toDomain
import com.aniverse.app.data.remote.map
import com.aniverse.app.domain.model.Episode
import com.aniverse.app.domain.model.Media
import com.aniverse.app.domain.model.MediaKind
import com.aniverse.app.domain.model.PlaybackSource
import com.aniverse.app.domain.model.Season

class CatalogRepository(private val api: AniVerseApi) {

    suspend fun trending(kind: MediaKind, page: Int = 1): ApiResult<List<Media>> =
        apiCall { api.trending(kind.apiValue, page) }.mapToMediaList()

    suspend fun search(query: String, kind: MediaKind, page: Int = 1): ApiResult<List<Media>> =
        apiCall { api.search(query, kind.apiValue, page) }.mapToMediaList()

    suspend fun media(id: String): ApiResult<Media> =
        apiCall { api.media(id) }.map { it.toDomain() }

    suspend fun seasons(mediaId: String): ApiResult<List<Season>> =
        apiCall { api.seasons(mediaId) }.map { list -> list.map { it.toDomain() } }

    suspend fun episodes(seasonId: String): ApiResult<List<Episode>> =
        apiCall { api.episodes(seasonId) }.map { list -> list.map { it.toDomain() } }

    suspend fun sources(mediaId: String): ApiResult<List<PlaybackSource>> =
        apiCall { api.sources(mediaId) }
            .map { envelope -> envelope.sources.map { it.toDomain() } }

    suspend fun episodeSources(episodeId: String): ApiResult<List<PlaybackSource>> =
        apiCall { api.episodeSources(episodeId) }
            .map { envelope -> envelope.sources.map { it.toDomain() } }

    private fun ApiResult<List<MediaDto>>.mapToMediaList(): ApiResult<List<Media>> =
        map { list -> list.map { it.toDomain() } }
}
