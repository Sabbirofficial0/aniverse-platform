package com.aniverse.app.di

import android.content.Context
import com.aniverse.app.data.local.ProgressStore
import com.aniverse.app.data.remote.ApiClient
import com.aniverse.app.data.repository.CatalogRepository

class AppContainer(context: Context) {
    private val api = ApiClient.create()

    val catalog: CatalogRepository = CatalogRepository(api)
    val progress: ProgressStore = ProgressStore(context.applicationContext)
}
