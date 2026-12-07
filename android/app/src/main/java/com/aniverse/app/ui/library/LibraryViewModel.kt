package com.aniverse.app.ui.library

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.aniverse.app.data.local.ProgressEntry
import com.aniverse.app.data.local.ProgressStore
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class LibraryViewModel(private val store: ProgressStore) : ViewModel() {

    val entries: StateFlow<List<ProgressEntry>> = store.entries.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList()
    )

    fun clear() {
        viewModelScope.launch { store.clear() }
    }
}
