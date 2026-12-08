package com.aniverse.app.data.remote

import com.aniverse.app.data.remote.dto.Envelope
import com.aniverse.app.data.remote.dto.HealthData
import com.aniverse.app.data.remote.dto.ProvidersData
import com.aniverse.app.data.remote.dto.RenimeCategoryData
import com.aniverse.app.data.remote.dto.RenimeDetailsData
import com.aniverse.app.data.remote.dto.RenimeEmbedData
import com.aniverse.app.data.remote.dto.RenimeEpisodesData
import com.aniverse.app.data.remote.dto.RenimeHomeData
import com.aniverse.app.data.remote.dto.RenimeSearchData
import retrofit2.http.GET
import retrofit2.http.Path
import retrofit2.http.Query

interface AniVerseApi {

    @GET("api/health")
    suspend fun health(): Envelope<HealthData>

    @GET("api/providers")
    suspend fun providers(): Envelope<ProvidersData>

    @GET("api/home")
    suspend fun home(@Query("provider") provider: String? = null): Envelope<RenimeHomeData>

    @GET("api/search")
    suspend fun search(
        @Query("q") query: String,
        @Query("provider") provider: String? = null,
    ): Envelope<RenimeSearchData>

    @GET("api/info/{id}")
    suspend fun info(
        @Path("id") id: String,
        @Query("provider") provider: String? = null,
    ): Envelope<RenimeDetailsData>

    @GET("api/episodes/{id}/{season}")
    suspend fun episodes(
        @Path("id") id: String,
        @Path("season") season: Int,
    ): Envelope<RenimeEpisodesData>

    @GET("api/embed/{id}")
    suspend fun embed(@Path("id") id: String): Envelope<RenimeEmbedData>

    @GET("api/category/{type}")
    suspend fun category(
        @Path("type") type: String,
        @Query("page") page: Int = 1,
    ): Envelope<RenimeCategoryData>
}
