package com.aniverse.app

import android.app.Application
import com.aniverse.app.di.AppContainer

class AniVerseApp : Application() {

    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}
