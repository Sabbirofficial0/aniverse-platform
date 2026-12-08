package com.aniverse.app.ui.details

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil.compose.AsyncImage
import com.aniverse.app.di.AppContainer
import com.aniverse.app.domain.model.Episode
import com.aniverse.app.domain.model.Media
import com.aniverse.app.domain.model.PlaybackSource
import com.aniverse.app.domain.model.Season
import com.aniverse.app.ui.common.simpleViewModelFactory
import com.aniverse.app.ui.components.ErrorState
import com.aniverse.app.ui.components.LoadingState
import com.aniverse.app.utils.openSource

@Composable
fun DetailsScreen(
    container: AppContainer,
    mediaId: String,
    onBack: () -> Unit,
    onPlayInApp: (String, String) -> Unit
) {
    val viewModel: DetailsViewModel = viewModel(
        key = mediaId,
        factory = simpleViewModelFactory { DetailsViewModel(mediaId, container.catalog, container.progress) }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current

    when {
        state.loading && state.media == null -> LoadingState(modifier = Modifier.fillMaxSize())
        state.media == null -> ErrorState(
            message = state.error ?: "Could not load this title",
            onRetry = viewModel::load
        )
        else -> {
            val media = state.media ?: return
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 32.dp)
            ) {
                item { DetailHeader(media = media, onBack = onBack) }
                item { MetaRow(media) }

                if (state.sources.isNotEmpty()) {
                    item {
                        SourcesBlock(
                            sources = state.sources,
                            onSelect = { source -> openSource(context, source, media.title, onPlayInApp) }
                        )
                    }
                }

                media.synopsis?.let { synopsis ->
                    item {
                        Text(
                            text = synopsis,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp)
                        )
                    }
                }

                if (state.seasons.isNotEmpty()) {
                    item {
                        SeasonSelector(
                            seasons = state.seasons,
                            selected = state.selectedSeason,
                            onSelect = viewModel::selectSeason
                        )
                    }
                }

                when {
                    state.episodesLoading -> item { LoadingState() }
                    state.episodes.isEmpty() -> item {
                        Text(
                            text = "No episode data available",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp)
                        )
                    }
                    else -> items(state.episodes, key = { it.id }) { episode ->
                        EpisodeRow(episode)
                    }
                }

                item {
                    Text(
                        text = "Metadata provided by the AniVerse anime API. Playback opens only official, licensed destinations.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(20.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun DetailHeader(media: Media, onBack: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(300.dp)
    ) {
        AsyncImage(
            model = media.backdrop ?: media.poster,
            contentDescription = media.title,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize()
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        0f to Color(0x66000000),
                        0.55f to Color(0x22000000),
                        1f to Color(0xFF0F1117)
                    )
                )
        )
        IconButton(
            onClick = onBack,
            modifier = Modifier
                .align(Alignment.TopStart)
                .padding(8.dp)
                .background(Color(0x66000000), RoundedCornerShape(50))
        ) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = Color.White)
        }
        Column(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .padding(20.dp)
        ) {
            Text(
                text = media.title,
                style = MaterialTheme.typography.headlineMedium,
                color = Color.White,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            media.originalTitle?.let { original ->
                Text(
                    text = original,
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFFCBD2E0),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun MetaRow(media: Media) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        media.scoreLabel?.let { AssistChip(onClick = {}, label = { Text("★ $it") }) }
        media.year?.let { AssistChip(onClick = {}, label = { Text(it.toString()) }) }
        media.episodeCount?.let { AssistChip(onClick = {}, label = { Text("$it eps") }) }
        media.status?.takeIf { it.isNotBlank() }?.let {
            AssistChip(onClick = {}, label = { Text(it.lowercase().replaceFirstChar { c -> c.uppercase() }) })
        }
    }

    if (media.genres.isNotEmpty()) {
        Text(
            text = media.genres.joinToString(" · "),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.secondary,
            modifier = Modifier.padding(horizontal = 20.dp)
        )
    }
}

@Composable
private fun SourcesBlock(sources: List<PlaybackSource>, onSelect: (PlaybackSource) -> Unit) {
    Column(modifier = Modifier.padding(top = 16.dp)) {
        Text(
            text = "Where to watch",
            style = MaterialTheme.typography.titleMedium,
            modifier = Modifier.padding(horizontal = 20.dp)
        )
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            sources.forEach { source ->
                Button(onClick = { onSelect(source) }) {
                    Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(source.provider)
                }
            }
        }
    }
}

@Composable
private fun SeasonSelector(
    seasons: List<Season>,
    selected: Season?,
    onSelect: (Season) -> Unit
) {
    Column(modifier = Modifier.padding(top = 16.dp)) {
        Text(
            text = "Seasons",
            style = MaterialTheme.typography.titleMedium,
            modifier = Modifier.padding(horizontal = 20.dp)
        )
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            seasons.forEach { season ->
                FilterChip(
                    selected = season.id == selected?.id,
                    onClick = { onSelect(season) },
                    label = { Text(season.title) }
                )
            }
        }
        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun EpisodeRow(episode: Episode) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Surface(
            shape = RoundedCornerShape(10.dp),
            color = MaterialTheme.colorScheme.surfaceVariant,
            modifier = Modifier.size(40.dp)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Text(
                    text = episode.number.toString(),
                    style = MaterialTheme.typography.labelMedium
                )
            }
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(
                text = episode.title,
                style = MaterialTheme.typography.titleMedium,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            val meta = listOfNotNull(
                episode.airDate,
                episode.runtimeMinutes?.let { "$it min" }
            ).joinToString(" · ")
            if (meta.isNotBlank()) {
                Text(
                    text = meta,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        episode.still?.let { still ->
            Spacer(Modifier.width(12.dp))
            AsyncImage(
                model = still,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .width(96.dp)
                    .height(54.dp)
                    .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(8.dp))
            )
        }
    }
}
