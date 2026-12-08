package com.aniverse.app.ui.home

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.aniverse.app.di.AppContainer
import com.aniverse.app.ui.common.simpleViewModelFactory
import com.aniverse.app.ui.components.EmptyState
import com.aniverse.app.ui.components.ErrorState
import com.aniverse.app.ui.components.HeroBanner
import com.aniverse.app.ui.components.KindChips
import com.aniverse.app.ui.components.LoadingState
import com.aniverse.app.ui.components.MediaRail
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator

@Composable
fun HomeScreen(
    container: AppContainer,
    onOpenMedia: (String) -> Unit
) {
    val viewModel: HomeViewModel = viewModel(
        factory = simpleViewModelFactory { HomeViewModel(container.catalog) }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(bottom = 24.dp)
    ) {
        item {
            Text(
                text = "AniVerse",
                style = MaterialTheme.typography.headlineMedium,
                modifier = Modifier.padding(start = 20.dp, top = 20.dp, bottom = 12.dp)
            )
        }
        item {
            KindChips(
                selected = state.kind,
                onSelect = viewModel::selectKind,
                modifier = Modifier.padding(bottom = 16.dp)
            )
        }

        when {
            state.loading && state.items.isEmpty() -> item { LoadingState() }

            state.error != null && state.items.isEmpty() -> item {
                ErrorState(
                    message = state.error ?: "Something went wrong",
                    onRetry = viewModel::refresh
                )
            }

            state.items.isEmpty() -> item {
                EmptyState("Nothing to show right now")
            }

            else -> {
                val featured = state.items.first()
                item {
                    HeroBanner(
                        media = featured,
                        onDetails = { onOpenMedia(featured.id) }
                    )
                }
                item { Spacer(Modifier.height(8.dp)) }
                item {
                    MediaRail(
                        title = "${state.kind.label} · Trending now",
                        media = state.items,
                        onItemClick = { onOpenMedia(it.id) }
                    )
                }

                if (state.hasMore) {
                    item {
                        if (state.loadingMore) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 16.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                CircularProgressIndicator()
                            }
                        } else {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 20.dp, vertical = 16.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Button(onClick = viewModel::loadMore) {
                                    Text("Load more")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
