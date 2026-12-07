# AniVerse Android

Native Kotlin app: Jetpack Compose, Material 3, MVVM with `StateFlow`,
Retrofit + kotlinx.serialization, Coil, Media3 ExoPlayer, DataStore.
minSdk 26 · targetSdk 35 · JDK 17.

## Screens

- **Home** — kind tabs (Anime / Movies / TV / K-Drama), ambient hero, trending rail.
- **Search** — 300 ms debounce, kind filter, list results with year/format/genres.
- **Details** — backdrop header, score/year/episode chips, genres, synopsis,
  "Where to watch" (authorized sources only), season selector, episode list
  with stills and air dates.
- **Library** — recently opened titles with local progress (DataStore).
- **Player** — Media3 for direct media only (a user's own Jellyfin/Plex file or a
  licensed embed). Trailers and provider links open in the provider's own app.

## Configure the backend

The base URL is read at build time, in this order:

1. `ANIVERSE_API_BASE_URL` environment variable
2. `aniverse.api.base.url` in `local.properties`
3. `-Paniverse.api.base.url=…`
4. default `https://api.aniverse.app/`

```bash
echo "aniverse.api.base.url=https://aniverse-api.example.workers.dev/" >> local.properties
```

No secret is compiled into the APK — the app only needs the public API URL.

## Build

```bash
# with an Android SDK available
gradle assembleDebug            # or ./gradlew once a wrapper is generated

# no SDK on this machine: push and let CI build
# .github/workflows/android.yml uploads app-debug.apk as an artifact
```

Generate a wrapper once, if you want one committed:

```bash
gradle wrapper --gradle-version 8.11.1
```

## Structure

```
app/src/main/java/com/aniverse/app/
├── AniVerseApp.kt, MainActivity.kt
├── di/AppContainer.kt                 manual DI (no annotation processors)
├── data/remote/                       Retrofit API, envelope, DTOs
├── data/repository/CatalogRepository.kt
├── data/local/ProgressStore.kt        DataStore-backed watch state
├── domain/model/Models.kt             Media, Season, Episode, PlaybackSource
├── ui/theme, ui/components
├── ui/home, ui/search, ui/details, ui/library, ui/player
└── ui/navigation/AniVerseRoot.kt
```

Single Gradle module on purpose: the package boundaries already mirror the
planned module graph, and splitting can happen without touching call sites.
