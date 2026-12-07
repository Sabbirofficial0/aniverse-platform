package com.aniverse.app.ui.search

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.aniverse.app.data.remote.ApiResult
import com.aniverse.app.data.repository.CatalogRepository
import com.aniverse.app.domain.model.Media
import com.aniverse.app.domain.model.MediaKind
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SearchUiState(
    val query: String = "",
    val kind: MediaKind = MediaKind.ANIME,
    val items: List<Media> = emptyList(),
    val loading: Boolean = false,
    val searched: Boolean = false,
    val error: String? = null
)

class SearchViewModel(private val repository: CatalogRepository) : ViewModel() {

    private val _state = MutableStateFlow(SearchUiState())
    val state: StateFlow<SearchUiState> = _state.asStateFlow()

    private var job: Job? = null

    fun onQueryChange(value: String) {
        _state.update { it.copy(query = value) }
        job?.cancel()

        val trimmed = value.trim()
        if (trimmed.length < 2) {
            _state.update { it.copy(items = emptyList(), loading = false, searched = false, error = null) }
            return
        }

        job = viewModelScope.launch {
            delay(300)
            runSearch(trimmed, _state.value.kind)
        }
    }

    fun selectKind(kind: MediaKind) {
        if (kind == _state.value.kind) return
        _state.update { it.copy(kind = kind) }
        val trimmed = _state.value.query.trim()
        if (trimmed.length >= 2) {
            job?.cancel()
            job = viewModelScope.launch { runSearch(trimmed, kind) }
        }
    }

    fun retry() {
        val trimmed = _state.value.query.trim()
        if (trimmed.length >= 2) {
            job?.cancel()
            job = viewModelScope.launch { runSearch(trimmed, _state.value.kind) }
        }
    }

    private suspend fun runSearch(query: String, kind: MediaKind) {
        _state.update { it.copy(loading = true, error = null, searched = true) }
        when (val result = repository.search(query, kind)) {
            is ApiResult.Success ->
                _state.update { it.copy(loading = false, items = result.value) }
            is ApiResult.Failure ->
                _state.update { it.copy(loading = false, error = result.message) }
        }
    }
}
