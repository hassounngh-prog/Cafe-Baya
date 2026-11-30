package com.coffe.worker

import android.app.Activity
import android.os.Bundle
import android.text.InputType
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter

class MainActivity : Activity() {
    private val api = ApiClient()
    private lateinit var store: SaleEntryStore
    private var token: String? = null
    private var worker: String = ""
    private var products: List<ApiClient.ProductQuantity> = emptyList()
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = SaleEntryStore(this)

        val title = TextView(this).apply {
            text = "Café Worker"
            textSize = 20f
            setPadding(0, 0, 0, 16)
        }
        val username = EditText(this).apply { hint = "Worker username" }
        val password = EditText(this).apply {
            hint = "Password"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        val signIn = Button(this).apply { text = "Sign in" }
        status = TextView(this).apply { text = "Not signed in" }
        val productList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val syncNow = Button(this).apply { text = "Sync now" }
        val undoLast = Button(this).apply { text = "Undo last SaleEntry" }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(32, 32, 32, 32)
            addView(title)
            addView(username)
            addView(password)
            addView(signIn)
            addView(status)
            addView(productList)
            addView(undoLast)
            addView(syncNow)
        }
        setContentView(
            ScrollView(this).apply {
                addView(content, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            },
        )

        signIn.setOnClickListener {
            val enteredUser = username.text.toString()
            val enteredPassword = password.text.toString()
            Thread {
                try {
                    val issued = api.signIn(enteredUser, enteredPassword)
                    if (!api.isWorker(issued)) throw IllegalStateException("Owner cannot record SaleEntries")
                    val items = api.workerProducts(issued)
                    runOnUiThread {
                        token = issued
                        worker = api.workerId(issued)
                        status.text = "Signed in as $enteredUser — tap a Product to record one unit"
                        products = items
                        render(productList)
                    }
                } catch (error: Exception) {
                    runOnUiThread { status.text = "Sign-in failed: ${error.message}" }
                }
            }.start()
        }
        syncNow.setOnClickListener { sync() }
        undoLast.setOnClickListener { undoLast(productList) }
    }

    private fun render(list: LinearLayout) {
        list.removeAllViews()
        val recordedLocally = store.unsynced().groupingBy { it.product }.eachCount()
        products.forEach { item ->
            list.addView(
                Button(this).apply {
                    text = "${item.name} (${item.quantity + (recordedLocally[item.name] ?: 0)}) ${item.unitLabel}"
                    setOnClickListener { tap(item.name) }
                },
            )
        }
    }

    private fun tap(product: String) {
        val currentToken = token
        if (currentToken == null) {
            Toast.makeText(this, "Sign in first", Toast.LENGTH_SHORT).show()
            return
        }
        val shift = Shifts.current()
        if (shift == null) {
            Toast.makeText(this, "Outside your Shift", Toast.LENGTH_SHORT).show()
            return
        }
        val now = ZonedDateTime.now(ZoneId.of("Africa/Tunis"))
        // Store first: the tap is recorded even with no connection, then sync when possible.
        store.append(SaleEntry.new(product, worker, DateTimeFormatter.ISO_INSTANT.format(now.toInstant()), shift))
        Toast.makeText(this, "Recorded one $product", Toast.LENGTH_SHORT).show()
        sync()
    }

    private fun undoLast(list: LinearLayout) {
        val currentToken = token
        if (currentToken == null) {
            Toast.makeText(this, "Sign in first", Toast.LENGTH_SHORT).show()
            return
        }
        val entry = store.active().lastOrNull()
        if (entry == null) {
            Toast.makeText(this, "No SaleEntry to undo", Toast.LENGTH_SHORT).show()
            return
        }
        Thread {
            try {
                // An unsynced entry never reached the Core, which would refuse to undo it.
                if (store.unsynced().any { it.id == entry.id }) {
                    store.markUndone(entry.id)
                } else {
                    // The Core owns the 2-minute, Shift and ownership rules; it refuses with the reason.
                    api.undo(currentToken, entry)
                    store.markUndone(entry.id)
                }
                runOnUiThread {
                    render(list)
                    Toast.makeText(this, "Undone one ${entry.product}", Toast.LENGTH_SHORT).show()
                }
            } catch (error: UnauthorizedException) {
                runOnUiThread { sessionExpired() }
            } catch (error: Exception) {
                runOnUiThread { Toast.makeText(this, "Undo refused: ${error.message}", Toast.LENGTH_SHORT).show() }
            }
        }.start()
    }

    private fun sync() {
        val currentToken = token ?: return
        Thread {
            val entries = store.unsynced()
            try {
                val recorded = api.sync(currentToken, entries)
                store.markSynced(entries)
                runOnUiThread { Toast.makeText(this, "Synced $recorded new SaleEntries", Toast.LENGTH_SHORT).show() }
            } catch (error: UnauthorizedException) {
                runOnUiThread { sessionExpired() }
            } catch (error: Exception) {
                runOnUiThread { Toast.makeText(this, "Offline — entries stay queued locally", Toast.LENGTH_SHORT).show() }
            }
        }.start()
    }

    private fun sessionExpired() {
        token = null
        status.text = "Session expired — sign in again"
    }
}
