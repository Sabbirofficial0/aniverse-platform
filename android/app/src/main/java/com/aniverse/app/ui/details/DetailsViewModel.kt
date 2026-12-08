package com.aniverse.app.ui.details

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.aniverse.app.data.local.ProgressEntry
import com.aniverse.app.data.local.ProgressStore
import com.aniverse.app.data.remote.ApiResult
import com.aniverse.app.data.repository.CatalogRepository
import com.aniverse.app.domain.model.Episode
import com.aniverse.app.domain.model.Media
import com.aniverse.app.domain.model.PlaybackSource
import com.aniverse.app.domain.model.Season
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class DetailsUiState(
    val media: Media? = null,
    val seasons: List<Season> = emptyList(),
    val selectedSeason: Season? = null,
    val episodes: List<Episode> = emptyList(),
    val sources: List<PlaybackSource> = emptyList(),
    val loading: Boolean = true,
    val episodesLoading: Boolean = false,
    val error: String? = null
)

class DetailsViewModel(
    private val mediaId: String,
    private val repository: CatalogRepository,
    private val progressStore: ProgressStore
) : ViewModel() {

    private val _state = MutableStateFlow(DetailsUiState())
    val state: StateFlow<DetailsUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }

            when (val mediaResult = repository.media(mediaId)) {
                is ApiResult.Failure ->
                    _state.update { it.copy(loading = false, error = mediaResult.message) }

                is ApiResult.Success -> {
                    _state.update { it.copy(media = mediaResult.value) }

                    val seasons = when (val seasonsResult = repository.seasons(mediaId)) {
                        is ApiResult.Success -> seasonsResult.value
                        is ApiResult.Failure -> emptyList()
                    }
                    _state.update { it.copy(seasons = seasons, selectedSeason = seasons.firstOrNull()) }

                    progressStore.save(
                        ProgressEntry(
                            mediaId = mediaResult.value.id,
                            title = mediaResult.value.title,
                            poster = mediaResult.value.poster,
                            episodeLabel = seasons.firstOrNull()?.title.orEmpty()
                        )
                    )

                    seasons.firstOrNull()?.let { loadEpisodes(mediaId, it.number) }

                    when (val sourcesResult = repository.sources(mediaId)) {
                        is ApiResult.Success -> _state.update { it.copy(sources = sourcesResult.value) }
                        is ApiResult.Failure -> Unit
                    }

                    _state.update { it.copy(loading = false) }
                }
            }
        }
    }

    fun selectSeason(season: Season) {
        if (season.id == _state.value.selectedSeason?.id) return
        _state.update { it.copy(selectedSeason = season, episodes = emptyList()) }
        viewModelScope.launch { loadEpisodes(mediaId, season.number) }
    }

    private suspend fun loadEpisodes(mediaId: String, seasonNumber: Int) {
        _state.update { it.copy(episodesLoading = true) }
        when (val result = repository.episodes(mediaId, seasonNumber)) {
            is ApiResult.Success ->
                _state.update { it.copy(episodes = result.value, episodesLoading = false) }
            is ApiResult.Failure ->
                _state.update { it.copy(episodes = emptyList(), episodesLoading = false) }
        }
    }
}
