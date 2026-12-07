package com.aniverse.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.aniverse.app.ui.navigation.AniVerseRoot
import com.aniverse.app.ui.theme.AniVerseTheme

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val container = (application as AniVerseApp).container

        setContent {
            AniVerseTheme {
                AniVerseRoot(container = container)
            }
        }
    }
}
