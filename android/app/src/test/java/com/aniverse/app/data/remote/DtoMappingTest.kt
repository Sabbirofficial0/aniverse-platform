package com.aniverse.app.data.remote

import com.aniverse.app.data.local.ProgressEntry
import com.aniverse.app.data.remote.dto.Envelope
import com.aniverse.app.data.remote.dto.EpisodeDto
import com.aniverse.app.data.remote.dto.MediaDto
import com.aniverse.app.data.remote.dto.SourcesDto
import com.aniverse.app.data.remote.dto.toDomain
import com.aniverse.app.domain.model.MediaKind
import com.aniverse.app.domain.model.SourceType
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Contract tests against literal JSON captured from the backend. They fail if a
 * field is renamed on the server without updating the client, which is the one
 * class of bug unit tests can catch without an emulator.
 */
class DtoMappingTest {

    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        coerceInputValues = true
    }

    @Test
    fun `decodes a media envelope and maps it to the domain model`() {
        val payload = """
            {
              "data": {
                "id": "anime:anilist:154587",
                "kind": "ANIME",
                "title": {
                  "display": "Frieren: Beyond Journey's End",
                  "romaji": "Sousou no Frieren",
                  "native": "葬送のフリーレン"
                },
                "year": 2023,
                "status": "FINISHED",
                "format": "TV",
                "synopsis": "A mage and her companions.",
                "genres": ["Adventure", "Drama", "Fantasy"],
                "score": { "value": 8.9, "source": "anilist", "votes": 210344 },
                "artwork": {
                  "poster": "https://image.tmdb.org/t/p/w500/poster.jpg",
                  "backdrop": "https://image.tmdb.org/t/p/w1280/backdrop.jpg",
                  "logo": null,
                  "color": "#2B3A55"
                },
                "seasonCount": 1,
                "episodeCount": 28,
                "runtimeMinutes": 24,
                "adult": false,
                "externalIds": { "anilist": 154587, "tmdb": 209867 }
              },
              "meta": { "requestId": "req_123", "sources": ["anilist", "tmdb"], "degraded": false },
              "error": null
            }
        """.trimIndent()

        val envelope = json.decodeFromString<Envelope<MediaDto>>(payload)
        assertNull(envelope.error)
        assertEquals("req_123", envelope.meta?.requestId)
        assertTrue(envelope.meta?.sources?.contains("tmdb") == true)

        val media = requireNotNull(envelope.data).toDomain()
        assertEquals("anime:anilist:154587", media.id)
        assertEquals(MediaKind.ANIME, media.kind)
        assertEquals("Frieren: Beyond Journey's End", media.title)
        assertEquals("Sousou no Frieren", media.originalTitle)
        assertEquals(2023, media.year ?: 0)
        assertEquals(8.9, media.score ?: 0.0, 0.001)
        assertTrue(media.scoreLabel != null)
        assertEquals(28, media.episodeCount ?: 0)
        assertEquals(listOf("Adventure", "Drama", "Fantasy"), media.genres)
    }

    @Test
    fun `decodes an episode and keeps null fields out of the UI`() {
        val payload = """
            {
              "id": "anime:anilist:154587:s1:e2",
              "seasonId": "anime:anilist:154587:s1",
              "number": 2,
              "absoluteNumber": 2,
              "title": null,
              "synopsis": null,
              "airDate": "2023-10-06",
              "runtimeMinutes": 24,
              "still": "https://image.tmdb.org/t/p/w300/e2.jpg"
            }
        """.trimIndent()

        val episode = json.decodeFromString<EpisodeDto>(payload).toDomain()
        assertEquals("Episode 2", episode.title)
        assertNull(episode.synopsis)
        assertEquals("2023-10-06", episode.airDate)
    }

    @Test
    fun `maps only authorized source types`() {
        val payload = """
            {
              "mediaId": "movie:tmdb:603",
              "sources": [
                {
                  "id": "trailer:youtube:abc",
                  "type": "TRAILER",
                  "provider": "YouTube",
                  "label": "Official trailer",
                  "url": "https://www.youtube.com/watch?v=abc",
                  "audio": "UNKNOWN",
                  "requiresAuth": false,
                  "license": "official-trailer"
                },
                {
                  "id": "deeplink:tmdb:603:0",
                  "type": "OFFICIAL_DEEPLINK",
                  "provider": "Netflix",
                  "label": "Watch on Netflix",
                  "url": "https://www.netflix.com/title/1",
                  "audio": "MULTI",
                  "requiresAuth": true,
                  "license": "official-provider"
                }
              ]
            }
        """.trimIndent()

        val sources = json.decodeFromString<SourcesDto>(payload).sources.map { it.toDomain() }
        assertEquals(2, sources.size)
        assertEquals(SourceType.TRAILER, sources[0].type)
        assertEquals(SourceType.OFFICIAL_DEEPLINK, sources[1].type)
        assertTrue(sources.none { it.type == SourceType.OFFICIAL_EMBED })
        assertTrue(sources[1].type.requiresAccount)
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
