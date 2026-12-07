package com.aniverse.app.data.remote

import com.aniverse.app.data.remote.dto.Envelope
import com.aniverse.app.data.remote.dto.EpisodeDto
import com.aniverse.app.data.remote.dto.MediaDto
import com.aniverse.app.data.remote.dto.SeasonDto
import com.aniverse.app.data.remote.dto.SourcesDto
import retrofit2.http.GET
import retrofit2.http.Path
import retrofit2.http.Query

interface AniVerseApi {

    @GET("v1/search")
    suspend fun search(
        @Query("q") query: String,
        @Query("kind") kind: String,
        @Query("page") page: Int = 1,
        @Query("perPage") perPage: Int = 24
    ): Envelope<List<MediaDto>>

    @GET("v1/trending")
    suspend fun trending(
        @Query("kind") kind: String,
        @Query("page") page: Int = 1
    ): Envelope<List<MediaDto>>

    @GET("v1/media/{id}")
    suspend fun media(@Path("id") id: String): Envelope<MediaDto>

    @GET("v1/media/{id}/seasons")
    suspend fun seasons(@Path("id") id: String): Envelope<List<SeasonDto>>

    @GET("v1/seasons/{id}/episodes")
    suspend fun episodes(@Path("id") id: String): Envelope<List<EpisodeDto>>

    @GET("v1/media/{id}/sources")
    suspend fun sources(@Path("id") id: String): Envelope<SourcesDto>

    @GET("v1/episodes/{id}/sources")
    suspend fun episodeSources(@Path("id") id: String): Envelope<SourcesDto>
}
