package com.aniverse.app.ui.search

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.aniverse.app.di.AppContainer
import com.aniverse.app.ui.common.simpleViewModelFactory
import com.aniverse.app.ui.components.EmptyState
import com.aniverse.app.ui.components.ErrorState
import com.aniverse.app.ui.components.KindChips
import com.aniverse.app.ui.components.LoadingState
import com.aniverse.app.ui.components.MediaListItem

@Composable
fun SearchScreen(
    container: AppContainer,
    onOpenMedia: (String) -> Unit
) {
    val viewModel: SearchViewModel = viewModel(
        factory = simpleViewModelFactory { SearchViewModel(container.catalog) }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()

    Column(modifier = Modifier.fillMaxSize()) {
        Text(
            text = "Search",
            style = MaterialTheme.typography.headlineMedium,
            modifier = Modifier.padding(start = 20.dp, top = 20.dp, bottom = 12.dp)
        )

        OutlinedTextField(
            value = state.query,
            onValueChange = viewModel::onQueryChange,
            singleLine = true,
            placeholder = { Text("Anime, movies, TV, K-drama") },
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
        )

        Spacer(Modifier.height(12.dp))
        KindChips(selected = state.kind, onSelect = viewModel::selectKind)
        Spacer(Modifier.height(8.dp))

        when {
            state.loading -> LoadingState()

            state.error != null -> ErrorState(
                message = state.error ?: "Search failed",
                onRetry = viewModel::retry
            )

            !state.searched -> EmptyState("Type at least 2 characters to search")

            state.items.isEmpty() -> EmptyState("No results for \"${state.query}\"")

            else -> LazyColumn(modifier = Modifier.weight(1f)) {
                items(state.items, key = { it.id }) { media ->
                    MediaListItem(
                        media = media,
                        subtitle = listOfNotNull(
                            media.year?.toString(),
                            media.format,
                            media.genres.take(2).joinToString(", ").takeIf { it.isNotBlank() }
                        ).joinToString(" · "),
                        onClick = { onOpenMedia(media.id) }
                    )
                }
            }
        }
    }
}
