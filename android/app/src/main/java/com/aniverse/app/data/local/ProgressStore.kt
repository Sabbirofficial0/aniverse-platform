package com.aniverse.app.data.local

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.progressDataStore by preferencesDataStore(name = "aniverse_progress")

/**
 * Local-first watch state. Nothing about a viewer's progress leaves the device;
 * the backend has no accounts in v1.
 */
class ProgressStore(private val context: Context) {

    private val key = stringPreferencesKey("entries")
    private val json = Json { ignoreUnknownKeys = true }

    val entries: Flow<List<ProgressEntry>> = context.progressDataStore.data
        .catch { emit(emptyPreferences()) }
        .map { prefs -> decode(prefs[key]) }

    suspend fun save(entry: ProgressEntry) {
        context.progressDataStore.edit { prefs ->
            val current = decode(prefs[key])
            val updated = (listOf(entry) + current.filterNot { it.mediaId == entry.mediaId }).take(MAX_ENTRIES)
            prefs[key] = json.encodeToString(updated)
        }
    }

    suspend fun clear() {
        context.progressDataStore.edit { it.remove(key) }
    }

    private fun decode(raw: String?): List<ProgressEntry> {
        if (raw.isNullOrBlank()) return emptyList()
        return runCatching { json.decodeFromString<List<ProgressEntry>>(raw) }.getOrDefault(emptyList())
    }

    private companion object {
        const val MAX_ENTRIES = 20
    }
}
