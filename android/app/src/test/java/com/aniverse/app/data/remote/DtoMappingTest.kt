package com.aniverse.app.data.remote

import com.aniverse.app.data.local.ProgressEntry
import com.aniverse.app.data.remote.dto.Envelope
import com.aniverse.app.data.remote.dto.RenimeCategoryData
import com.aniverse.app.data.remote.dto.RenimeDetailsData
import com.aniverse.app.data.remote.dto.RenimeEmbedData
import com.aniverse.app.data.remote.dto.RenimeEpisodesData
import com.aniverse.app.data.remote.dto.RenimeHomeData
import com.aniverse.app.data.remote.dto.RenimeSearchData
import com.aniverse.app.data.remote.dto.toDomain
import com.aniverse.app.data.remote.dto.toEpisodes
import com.aniverse.app.data.remote.dto.toMedia
import com.aniverse.app.data.remote.dto.toSeasons
import com.aniverse.app.data.remote.dto.toSources
import com.aniverse.app.domain.model.MediaKind
import com.aniverse.app.domain.model.SourceType
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Contract tests against literal JSON captured from the deployed AniVerse anime
 * API. They fail if a field is renamed on the server without updating the client,
 * which is the one class of bug unit tests can catch without an emulator.
 */
class DtoMappingTest {

    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        coerceInputValues = true
    }

    @Test
    fun `decodes a successful search envelope and maps items to the domain`() {
        val payload = """
            {
              "success": true,
              "data": {
                "items": [
                  {
                    "id": "overgeared",
                    "type": "series",
                    "title": "Overgeared",
                    "image": "https://img.watchanimeworld.net/overgeared.jpg"
                  }
                ]
              },
              "timestamp": "2026-12-07T13:00:00.000Z"
            }
        """.trimIndent()

        val envelope = json.decodeFromString<Envelope<RenimeSearchData>>(payload)
        assertTrue(envelope.success)
        assertNull(envelope.error)
        assertEquals(1, envelope.data?.items?.size)

        val media = envelope.data!!.items.first().toDomain(MediaKind.ANIME)
        assertEquals("overgeared", media.id)
        assertEquals(MediaKind.ANIME, media.kind)
        assertEquals("Overgeared", media.title)
        assertEquals("https://img.watchanimeworld.net/overgeared.jpg", media.poster)
    }

    @Test
    fun `decodes a failed envelope into a typed failure`() {
        val payload = """
            {
              "success": false,
              "error": "Failed to perform search",
              "timestamp": "2026-12-07T13:00:00.000Z"
            }
        """.trimIndent()

        val envelope = json.decodeFromString<Envelope<RenimeSearchData>>(payload)
        assertTrue(!envelope.success)
        assertEquals("Failed to perform search", envelope.error)
        assertNull(envelope.data)
    }

    @Test
    fun `decodes home shelves and category pages`() {
        val home = json.decodeFromString<Envelope<RenimeHomeData>>(
            """
            {
              "success": true,
              "data": {
                "newestDrops": [
                  {
                    "id": "overgeared",
                    "type": "series",
                    "title": "Overgeared",
                    "image": "https://img.watchanimeworld.net/overgeared.jpg",
                    "season": "Season 1",
                    "episodes": "EP:11"
                  }
                ],
                "newAnimeArrivals": [],
                "cartoonSeries": [],
                "animeMovies": [],
                "cartoonFilms": [],
                "mostWatchedShows": [],
                "mostWatchedFilms": []
              },
              "timestamp": "2026-12-07T13:00:00.000Z"
            }
            """.trimIndent()
        )
        assertTrue(home.success)
        assertEquals(1, home.data?.newestDrops?.size)

        val category = json.decodeFromString<Envelope<RenimeCategoryData>>(
            """
            {
              "success": true,
              "data": {
                "currentPage": 2,
                "totalPages": 15,
                "items": [
                  {
                    "id": "firefly-wedding",
                    "type": "series",
                    "title": "Firefly Wedding",
                    "image": "https://img.watchanimeworld.net/firefly.jpg"
                  }
                ]
              },
              "timestamp": "2026-12-07T13:00:00.000Z"
            }
            """.trimIndent()
        )
        assertEquals(2, category.data?.currentPage)
        assertEquals(15, category.data?.totalPages)
        assertEquals("firefly-wedding", category.data!!.items[0].toDomain(MediaKind.ANIME).id)
    }

    @Test
    fun `decodes details and maps seasons and episodes`() {
        val payload = """
            {
              "success": true,
              "data": {
                "id": "overgeared",
                "type": "series",
                "postId": "1101",
                "title": "Overgeared",
                "image": "https://img.watchanimeworld.net/overgeared.jpg",
                "background": "https://img.watchanimeworld.net/overgeared-bg.jpg",
                "description": "A retired player returns to the game.",
                "genres": ["Action", "Fantasy"],
                "languages": ["Hindi"],
                "duration": "24",
                "year": "2024",
                "recommended": [],
                "seasonsList": [1, 2],
                "episodesList": [
                  {
                    "id": "overgeared-3x1",
                    "season": 1,
                    "episode": 1,
                    "title": "The Return",
                    "image": "https://img.watchanimeworld.net/overgeared-3x1.jpg"
                  }
                ]
              },
              "timestamp": "2026-12-07T13:00:00.000Z"
            }
        """.trimIndent()

        val details = json.decodeFromString<Envelope<RenimeDetailsData>>(payload).data!!
        val media = details.toMedia()
        assertEquals("overgeared", media.id)
        assertEquals(MediaKind.ANIME, media.kind)
        assertEquals("A retired player returns to the game.", media.synopsis)
        assertEquals(2024, media.year ?: 0)
        assertEquals(listOf("Action", "Fantasy"), media.genres)
        assertEquals(2, media.seasonCount ?: 0)

        val seasons = details.toSeasons()
        assertEquals(2, seasons.size)
        assertEquals(1, seasons[0].number)
        assertEquals("Season 1", seasons[0].title)

        val episodesPayload = """
            {
              "success": true,
              "data": {
                "id": "overgeared",
                "postId": "1101",
                "season": 1,
                "episodes": [
                  {
                    "id": "overgeared-3x1",
                    "season": 1,
                    "episode": 1,
                    "title": "The Return",
                    "image": "https://img.watchanimeworld.net/overgeared-3x1.jpg"
                  }
                ]
              },
              "timestamp": "2026-12-07T13:00:00.000Z"
            }
        """.trimIndent()
        val episodes = json.decodeFromString<Envelope<RenimeEpisodesData>>(episodesPayload).data!!.toEpisodes()
        assertEquals(1, episodes.size)
        assertEquals("overgeared-3x1", episodes.first().id)
        assertEquals("The Return", episodes.first().title)
    }

    @Test
    fun `decodes embed servers and maps them to playback sources`() {
        val payload = """
            {
              "success": true,
              "data": {
                "id": "overgeared",
                "servers": [
                  {
                    "server": 1,
                    "name": "Server 1",
                    "url": "https://embed.example.com/episode/1"
                  }
                ]
              },
              "timestamp": "2026-12-07T13:00:00.000Z"
            }
        """.trimIndent()

        val embed = json.decodeFromString<Envelope<RenimeEmbedData>>(payload).data!!
        val sources = embed.toSources()
        assertEquals(1, sources.size)
        assertEquals("https://embed.example.com/episode/1", sources.first().url)
    }

    @Test
    fun `progress fraction is clamped`() {
        assertEquals(
            0.5f,
            ProgressEntry(mediaId = "m", title = "t", positionMs = 600_000, durationMs = 1_200_000).fraction,
            0.0001f
        )
        assertEquals(0f, ProgressEntry(mediaId = "m", title = "t", positionMs = 5, durationMs = 0).fraction, 0.0001f)
        assertEquals(1f, ProgressEntry(mediaId = "m", title = "t", positionMs = 9, durationMs = 5).fraction, 0.0001f)
    }

    @Test
    fun `unknown source type degrades instead of crashing`() {
        assertEquals(SourceType.UNKNOWN, SourceType.fromWire("SOMETHING_NEW"))
    }
}
