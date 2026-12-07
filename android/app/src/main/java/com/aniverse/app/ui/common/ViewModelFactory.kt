package com.aniverse.app.ui.common

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider

/**
 * Tiny manual-DI factory. Keeps the project free of annotation processors while
 * the dependency graph is still small; swap for Hilt if it grows.
 */
fun <VM : ViewModel> simpleViewModelFactory(create: () -> VM): ViewModelProvider.Factory =
    object : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = create() as T
    }
