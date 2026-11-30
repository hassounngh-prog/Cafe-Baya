package com.coffe.worker

import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.UUID

// A 401 means the token expired; callers must re-sign-in instead of treating it as offline.
class UnauthorizedException : IllegalStateException("Session expired")

// Thin HTTP client: the Core remains the only place that validates entries or prices.
class ApiClient {
    data class ProductQuantity(val name: String, val unitLabel: String, val quantity: Int)

    fun signIn(username: String, password: String): String {
        val body = JSONObject().put("username", username).put("password", password).toString()
        return JSONObject(request("POST", "/auth/sign-in", body, null)).getString("token")
    }

    private fun claims(token: String): JSONObject {
        val payload = token.substringBefore('.')
        val padded = payload.replace('-', '+').replace('_', '/')
            .let { it + "=".repeat((4 - it.length % 4) % 4) }
        return JSONObject(String(Base64.decode(padded, Base64.DEFAULT), Charsets.UTF_8))
    }

    // The token payload is readable; its signature is verified by the server on every request.
    fun workerId(token: String): String = claims(token).getString("sub")

    fun isWorker(token: String): Boolean = claims(token).optString("role") == "worker"

    // Quantities only: no Unit Price or money figures are requested or shown.
    fun workerProducts(token: String): List<ProductQuantity> {
        val products = JSONObject(request("GET", "/worker/products", null, token)).getJSONArray("products")
        return (0 until products.length()).map { index ->
            val item = products.getJSONObject(index)
            ProductQuantity(
                name = item.getString("name"),
                unitLabel = item.getString("unitLabel"),
                quantity = item.getInt("quantity"),
            )
        }
    }

    fun sync(token: String, entries: List<SaleEntry>): Int {
        val batch = JSONArray()
        entries.forEach { entry ->
            batch.put(
                JSONObject()
                    .put("id", entry.id)
                    .put("idempotencyKey", entry.idempotencyKey)
                    .put("product", entry.product)
                    .put("worker", entry.worker)
                    .put("shift", entry.shift)
                    .put("recordedAt", entry.recordedAt),
            )
        }
        val body = JSONObject().put("entries", batch).toString()
        return JSONObject(request("POST", "/sale-entries/sync", body, token)).getInt("recorded")
    }

    // The Core checks ownership from the token; the body only identifies which entry to reverse.
    fun undo(token: String, entry: SaleEntry) {
        val now = ZonedDateTime.now(ZoneId.of("Africa/Tunis"))
        val body = JSONObject()
            .put("id", UUID.randomUUID().toString())
            .put("targetId", entry.id)
            .put("undoneAt", DateTimeFormatter.ISO_INSTANT.format(now.toInstant()))
            .toString()
        request("POST", "/sale-entries/undo", body, token)
    }

    private fun request(method: String, path: String, body: String?, token: String?): String {
        val connection = URL(BuildConfig.API_BASE_URL + path).openConnection() as HttpURLConnection
        connection.requestMethod = method
        connection.connectTimeout = 10_000
        connection.readTimeout = 10_000
        if (token != null) connection.setRequestProperty("Authorization", "Bearer $token")
        if (body != null) {
            connection.setRequestProperty("Content-Type", "application/json")
            connection.doOutput = true
            connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
        }
        return try {
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code == 401) throw UnauthorizedException()
            if (code !in 200..299) throw IllegalStateException("HTTP $code: $text")
            text
        } finally {
            connection.disconnect()
        }
    }
}
