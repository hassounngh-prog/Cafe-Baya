package com.coffe.worker

import android.app.Activity
import android.graphics.Typeface
import android.os.Bundle
import android.text.InputType
import android.util.TypedValue
import android.view.View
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
    private lateinit var formCard: LinearLayout
    private lateinit var productCard: LinearLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = SaleEntryStore(this)

        val title = TextView(this).apply {
            text = "Café Worker"
            setTextColor(themeColor(R.color.text_primary))
            setTextSize(TypedValue.COMPLEX_UNIT_PX, resources.getDimension(R.dimen.text_size_heading_1))
            setTypeface(null, Typeface.BOLD)
            layoutParams = matchWidth(space(R.dimen.spacing_4))
        }
        val username = EditText(this).apply { hint = "Worker username" }
        val password = EditText(this).apply {
            hint = "Password"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        styleInput(username)
        styleInput(password)

        val signIn = Button(this).apply { text = "Sign in" }
        stylePrimary(signIn)

        status = TextView(this).apply {
            text = "Ready to sign in"
            setTextColor(themeColor(R.color.text_secondary))
            setTextSize(TypedValue.COMPLEX_UNIT_PX, resources.getDimension(R.dimen.text_size_supporting))
            layoutParams = matchWidth(space(R.dimen.spacing_3))
        }

        formCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = resources.getDrawable(R.drawable.bg_card, theme)
            setPadding(space(R.dimen.spacing_4), space(R.dimen.spacing_4), space(R.dimen.spacing_4), space(R.dimen.spacing_4))
            layoutParams = matchWidth(space(R.dimen.spacing_4))
            addView(username)
            addView(password)
            addView(signIn)
        }

        val productList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        productCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = resources.getDrawable(R.drawable.bg_card, theme)
            setPadding(space(R.dimen.spacing_4), space(R.dimen.spacing_4), space(R.dimen.spacing_4), space(R.dimen.spacing_4))
            layoutParams = matchWidth(space(R.dimen.spacing_4))
            addView(productList)
        }

        val syncNow = Button(this).apply { text = "Sync now" }
        val undoLast = Button(this).apply { text = "Undo last SaleEntry" }
        styleSecondary(syncNow)
        styleSecondary(undoLast)

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(themeColor(R.color.canvas))
            setPadding(space(R.dimen.spacing_6), space(R.dimen.spacing_6), space(R.dimen.spacing_6), space(R.dimen.spacing_6))
            addView(title)
            addView(formCard)
            addView(status)
            addView(productCard)
            addView(undoLast)
            addView(syncNow)
        }
        setContentView(
            ScrollView(this).apply {
                addView(content, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            },
        )

        signIn.setOnClickListener {
            status.text = "Signing in…"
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
                        status.text = if (items.isEmpty()) {
                            "Signed in as $enteredUser — no Product available to record"
                        } else {
                            "Signed in as $enteredUser — tap a Product to record one unit"
                        }
                        productCard.visibility = if (items.isEmpty()) View.GONE else View.VISIBLE
                        formCard.visibility = View.GONE
                        username.text.clear()
                        password.text.clear()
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

    private fun themeColor(id: Int) = resources.getColor(id, theme)

    private fun space(id: Int) = resources.getDimensionPixelSize(id)

    private fun matchWidth(bottomMargin: Int) = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT,
    ).apply { setMargins(0, 0, 0, bottomMargin) }

    private fun styleInput(input: EditText) {
        input.background = resources.getDrawable(R.drawable.bg_input, theme)
        input.setTextColor(themeColor(R.color.text_primary))
        input.setHintTextColor(themeColor(R.color.text_secondary))
        input.setTextSize(TypedValue.COMPLEX_UNIT_PX, resources.getDimension(R.dimen.text_size_body))
        input.minimumHeight = space(R.dimen.touch_target)
        input.setPadding(space(R.dimen.spacing_3), space(R.dimen.spacing_2), space(R.dimen.spacing_3), space(R.dimen.spacing_2))
        input.layoutParams = matchWidth(space(R.dimen.spacing_2))
    }

    private fun stylePrimary(button: Button) {
        button.background = resources.getDrawable(R.drawable.bg_primary_button, theme)
        button.setTextColor(themeColor(R.color.on_accent))
        button.setTextSize(TypedValue.COMPLEX_UNIT_PX, resources.getDimension(R.dimen.text_size_body))
        button.minimumHeight = space(R.dimen.touch_target)
        button.isAllCaps = false
        button.layoutParams = matchWidth(0)
    }

    private fun styleSecondary(button: Button) {
        button.background = resources.getDrawable(R.drawable.bg_secondary_button, theme)
        button.setTextColor(themeColor(R.color.accent))
        button.setTextSize(TypedValue.COMPLEX_UNIT_PX, resources.getDimension(R.dimen.text_size_body))
        button.minimumHeight = space(R.dimen.touch_target)
        button.isAllCaps = false
        button.layoutParams = matchWidth(space(R.dimen.spacing_2))
    }

    private fun styleTile(button: Button) {
        button.background = resources.getDrawable(R.drawable.bg_product_tile, theme)
        button.setTextColor(themeColor(R.color.text_primary))
        button.setTextSize(TypedValue.COMPLEX_UNIT_PX, resources.getDimension(R.dimen.text_size_body))
        button.minimumHeight = space(R.dimen.touch_target)
        button.isAllCaps = false
        button.layoutParams = matchWidth(space(R.dimen.spacing_2))
    }

    private fun render(list: LinearLayout) {
        list.removeAllViews()
        val recordedLocally = store.unsynced().groupingBy { it.product }.eachCount()
        products.forEach { item ->
            val tile = Button(this).apply {
                text = "${item.name} (${item.quantity + (recordedLocally[item.name] ?: 0)}) ${item.unitLabel}"
                setOnClickListener { tap(item.name) }
            }
            styleTile(tile)
            list.addView(tile)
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
        status.text = "Recorded one $product locally — syncing…"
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
                    status.text = "Undone one ${entry.product}"
                    Toast.makeText(this, "Undone one ${entry.product}", Toast.LENGTH_SHORT).show()
                }
            } catch (error: UnauthorizedException) {
                runOnUiThread { sessionExpired() }
            } catch (error: Exception) {
                runOnUiThread {
                    status.text = "Undo refused: ${error.message}"
                    Toast.makeText(this, "Undo refused: ${error.message}", Toast.LENGTH_SHORT).show()
                }
            }
        }.start()
    }

    private fun sync() {
        val currentToken = token ?: return
        status.text = "Syncing…"
        Thread {
            val entries = store.unsynced()
            try {
                val recorded = api.sync(currentToken, entries)
                store.markSynced(entries)
                runOnUiThread {
                    status.text = "Synced $recorded new SaleEntries"
                    Toast.makeText(this, "Synced $recorded new SaleEntries", Toast.LENGTH_SHORT).show()
                }
            } catch (error: UnauthorizedException) {
                runOnUiThread { sessionExpired() }
            } catch (error: Exception) {
                runOnUiThread {
                    status.text = "Offline — entries stay queued locally"
                    Toast.makeText(this, "Offline — entries stay queued locally", Toast.LENGTH_SHORT).show()
                }
            }
        }.start()
    }

    private fun sessionExpired() {
        token = null
        formCard.visibility = View.VISIBLE
        productCard.visibility = View.GONE
        status.text = "Session expired — sign in again"
    }
}
