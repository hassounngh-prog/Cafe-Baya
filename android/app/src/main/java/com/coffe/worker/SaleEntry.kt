package com.coffe.worker

import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.UUID

// One immutable SaleEntry per tap: no quantity picker, Order, Ticket or basket.
data class SaleEntry(
    val id: String,
    val idempotencyKey: String,
    val product: String,
    val worker: String,
    val shift: String,
    val recordedAt: String,
) {
    val quantity: Int = 1

    companion object {
        fun new(product: String, worker: String, recordedAt: String, shift: String) = SaleEntry(
            id = UUID.randomUUID().toString(),
            idempotencyKey = UUID.randomUUID().toString(),
            product = product,
            worker = worker,
            recordedAt = recordedAt,
            shift = shift,
        )
    }
}

// The two fixed Shift windows in Tunisia time; a tap outside both is rejected.
object Shifts {
    fun current(): String? = when (ZonedDateTime.now(ZoneId.of("Africa/Tunis")).hour) {
        in 6 until 14 -> "morning"
        in 14 until 22 -> "afternoon"
        else -> null
    }
}
