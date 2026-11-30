package com.coffe.worker

import android.content.Context
import net.zetetic.database.sqlcipher.SQLiteDatabase
import java.util.UUID

// Append-only local log. SQLCipher encrypts the file with a Keystore-wrapped passphrase.
class SaleEntryStore(context: Context) {
    private val db: SQLiteDatabase

    init {
        System.loadLibrary("sqlcipher")
        val file = context.getDatabasePath("sale_entries.db")
        file.parentFile?.mkdirs()
        val passphrase = String(KeystorePassphrase.get(context))
        db = SQLiteDatabase.openOrCreateDatabase(file, passphrase, null, null)
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS sale_entries (" +
                "id TEXT PRIMARY KEY, idempotency_key TEXT NOT NULL UNIQUE, " +
                "product TEXT NOT NULL, worker TEXT NOT NULL, shift TEXT NOT NULL, " +
                "recorded_at TEXT NOT NULL, quantity INTEGER NOT NULL)",
        )
        // Undo is its own recorded action; the reversed SaleEntry stays in the log.
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS undos (id TEXT PRIMARY KEY, target_id TEXT NOT NULL UNIQUE)",
        )
        db.execSQL("CREATE TABLE IF NOT EXISTS synced (id TEXT PRIMARY KEY)")
    }

    // INSERT OR IGNORE makes a repeated idempotency key a no-op locally too.
    fun append(entry: SaleEntry) = db.execSQL(
        "INSERT OR IGNORE INTO sale_entries " +
            "(id, idempotency_key, product, worker, shift, recorded_at, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)",
        arrayOf<Any>(
            entry.id,
            entry.idempotencyKey,
            entry.product,
            entry.worker,
            entry.shift,
            entry.recordedAt,
            entry.quantity,
        ),
    )

    fun markUndone(entryId: String) = db.execSQL(
        "INSERT OR IGNORE INTO undos (id, target_id) VALUES (?, ?)",
        arrayOf<Any>(UUID.randomUUID().toString(), entryId),
    )

    fun all(): List<SaleEntry> = read(
        "SELECT id, idempotency_key, product, worker, shift, recorded_at FROM sale_entries ORDER BY recorded_at",
    )

    // Undone entries stay in the log but no longer add to the displayed quantity.
    fun active(): List<SaleEntry> = read(
        "SELECT id, idempotency_key, product, worker, shift, recorded_at FROM sale_entries " +
            "WHERE id NOT IN (SELECT target_id FROM undos) ORDER BY recorded_at",
    )

    fun unsynced(): List<SaleEntry> = read(
        "SELECT id, idempotency_key, product, worker, shift, recorded_at FROM sale_entries " +
            "WHERE id NOT IN (SELECT target_id FROM undos) " +
            "AND id NOT IN (SELECT id FROM synced) ORDER BY recorded_at",
    )

    fun markSynced(entries: List<SaleEntry>) = entries.forEach {
        db.execSQL("INSERT OR IGNORE INTO synced (id) VALUES (?)", arrayOf<Any>(it.id))
    }

    private fun read(sql: String): List<SaleEntry> {
        val entries = mutableListOf<SaleEntry>()
        val cursor = db.rawQuery(sql, null)
        cursor.use {
            while (it.moveToNext()) {
                entries += SaleEntry(
                    id = it.getString(0),
                    idempotencyKey = it.getString(1),
                    product = it.getString(2),
                    worker = it.getString(3),
                    shift = it.getString(4),
                    recordedAt = it.getString(5),
                )
            }
        }
        return entries
    }
}
