package com.aniverse.app.data.remote

import com.aniverse.app.data.remote.dto.Envelope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import retrofit2.HttpException
import java.io.IOException

sealed interface ApiResult<out T> {
    data class Success<T>(val value: T) : ApiResult<T>
    data class Failure(val code: String, val message: String) : ApiResult<Nothing>
}

inline fun <T, R> ApiResult<T>.map(transform: (T) -> R): ApiResult<R> = when (this) {
    is ApiResult.Success -> ApiResult.Success(transform(value))
    is ApiResult.Failure -> this
}

/**
 * Single funnel for every backend call: unwraps the envelope, maps typed API
 * errors and transport failures into one shape the UI can render.
 */
suspend fun <T> apiCall(block: suspend () -> Envelope<T>): ApiResult<T> =
    withContext(Dispatchers.IO) {
        try {
            val envelope = block()
            val error = envelope.error
            if (error != null) {
                return@withContext ApiResult.Failure(
                    code = error.code ?: "API_ERROR",
                    message = error.message ?: "Request failed",
                )
            }
            val data = envelope.data
            if (data != null) ApiResult.Success(data)
            else ApiResult.Failure("EMPTY_RESPONSE", "The server returned no data")
        } catch (http: HttpException) {
            // The API puts its error inside the envelope even for 4xx/5xx, so
            // prefer that message over Retrofit's generic "HTTP 404".
            val parsed = http.response()?.errorBody()?.string()?.let { body ->
                runCatching {
                    ApiClient.json.decodeFromString<Envelope<kotlinx.serialization.json.JsonElement>>(body)
                }.getOrNull()
            }
            val error = parsed?.error
            ApiResult.Failure(
                code = error?.code ?: "HTTP_${http.code()}",
                message = error?.message ?: "Request failed (${http.code()})",
            )
        } catch (io: IOException) {
            ApiResult.Failure("OFFLINE", io.message ?: "Network unavailable")
        } catch (t: Throwable) {
            ApiResult.Failure("ERROR", t.message ?: "Unexpected error")
        }
    }
