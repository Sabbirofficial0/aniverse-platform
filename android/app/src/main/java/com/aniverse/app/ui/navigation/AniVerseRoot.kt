package com.aniverse.app.ui.navigation

import android.net.Uri
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.aniverse.app.di.AppContainer
import com.aniverse.app.ui.details.DetailsScreen
import com.aniverse.app.ui.home.HomeScreen
import com.aniverse.app.ui.library.LibraryScreen
import com.aniverse.app.ui.player.PlayerScreen
import com.aniverse.app.ui.search.SearchScreen

object Routes {
    const val HOME = "home"
    const val SEARCH = "search"
    const val LIBRARY = "library"

    const val DETAILS_PATTERN = "details/{mediaId}"
    const val PLAYER_PATTERN = "player?url={url}&title={title}"

    fun details(mediaId: String): String = "details/${Uri.encode(mediaId)}"

    fun player(url: String, title: String): String =
        "player?url=${Uri.encode(url)}&title=${Uri.encode(title)}"
}

private data class TabItem(
    val route: String,
    val label: String,
    val icon: androidx.compose.ui.graphics.vector.ImageVector
)

private val tabs = listOf(
    TabItem(Routes.HOME, "Home", Icons.Filled.Home),
    TabItem(Routes.SEARCH, "Search", Icons.Filled.Search),
    TabItem(Routes.LIBRARY, "Library", Icons.Filled.VideoLibrary)
)

@Composable
fun AniVerseRoot(container: AppContainer) {
    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route
    val showTabs = currentRoute == Routes.HOME || currentRoute == Routes.SEARCH || currentRoute == Routes.LIBRARY

    Scaffold(
        bottomBar = {
            if (showTabs) {
                NavigationBar {
                    tabs.forEach { tab ->
                        NavigationBarItem(
                            selected = currentRoute == tab.route,
                            onClick = {
                                navController.navigate(tab.route) {
                                    popUpTo(navController.graph.findStartDestination().id) {
                                        saveState = true
                                    }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                            label = { Text(tab.label) }
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = Routes.HOME,
            modifier = Modifier.padding(innerPadding)
        ) {
            composable(Routes.HOME) {
                HomeScreen(
                    container = container,
                    onOpenMedia = { mediaId -> navController.navigate(Routes.details(mediaId)) }
                )
            }

            composable(Routes.SEARCH) {
                SearchScreen(
                    container = container,
                    onOpenMedia = { mediaId -> navController.navigate(Routes.details(mediaId)) }
                )
            }

            composable(Routes.LIBRARY) {
                LibraryScreen(
                    container = container,
                    onOpenMedia = { mediaId -> navController.navigate(Routes.details(mediaId)) }
                )
            }

            composable(
                route = Routes.DETAILS_PATTERN,
                arguments = listOf(navArgument("mediaId") { type = NavType.StringType })
            ) { entry ->
                val mediaId = entry.arguments?.getString("mediaId").orEmpty()
                DetailsScreen(
                    container = container,
                    mediaId = mediaId,
                    onBack = { navController.popBackStack() },
                    onPlayInApp = { url, title -> navController.navigate(Routes.player(url, title)) }
                )
            }

            composable(
                route = Routes.PLAYER_PATTERN,
                arguments = listOf(
                    navArgument("url") { type = NavType.StringType },
                    navArgument("title") { type = NavType.StringType }
                )
            ) { entry ->
                PlayerScreen(
                    url = entry.arguments?.getString("url").orEmpty(),
                    title = entry.arguments?.getString("title").orEmpty(),
                    onBack = { navController.popBackStack() }
                )
            }
        }
    }
}
