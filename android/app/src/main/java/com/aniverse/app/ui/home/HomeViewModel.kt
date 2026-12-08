package com.aniverse.app.ui.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.aniverse.app.data.remote.ApiResult
import com.aniverse.app.data.repository.CatalogRepository
import com.aniverse.app.domain.model.Media
import com.aniverse.app.domain.model.MediaKind
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class HomeUiState(
    val kind: MediaKind = MediaKind.ANIME,
    val items: List<Media> = emptyList(),
    val page: Int = 1,
    val hasMore: Boolean = false,
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val error: String? = null
)

class HomeViewModel(private val repository: CatalogRepository) : ViewModel() {

    private val _state = MutableStateFlow(HomeUiState())
    val state: StateFlow<HomeUiState> = _state.asStateFlow()

    init {
        refresh()
    }

    fun selectKind(kind: MediaKind) {
        if (kind == _state.value.kind) return
        _state.update { it.copy(kind = kind, items = emptyList(), page = 1, hasMore = false, error = null) }
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            when (val result = repository.trending(_state.value.kind, _state.value.page)) {
                is ApiResult.Success -> _state.update {
                    it.copy(
                        loading = false,
                        items = result.value.items,
                        page = result.value.page,
                        hasMore = result.value.hasMore,
                        error = null,
                    )
                }
                is ApiResult.Failure -> _state.update { it.copy(loading = false, error = result.message) }
            }
        }
    }

    fun loadMore() {
        val state = _state.value
        if (state.loading || state.loadingMore || !state.hasMore) return
        viewModelScope.launch {
            _state.update { it.copy(loadingMore = true) }
            when (val result = repository.trending(state.kind, state.page + 1)) {
                is ApiResult.Success -> _state.update {
                    it.copy(
                        items = it.items + result.value.items,
                        page = result.value.page,
                        hasMore = result.value.hasMore,
                        loadingMore = false,
                    )
                }
                is ApiResult.Failure -> _state.update { it.copy(loadingMore = false, error = result.message) }
            }
        }
    }
}
