package com.osamu.roseplayer

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.widget.TextView
import android.widget.ScrollView
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import java.io.ByteArrayInputStream

/**
 * Shows the same Rose Player web UI as the GitHub Pages site (bundled in the APK), and gives it a
 * small bridge (window.RoseAndroid) to YouTube Music's now-playing info and controls.
 */
class MainActivity : ComponentActivity() {
    companion object {
        private var renderDeaths = 0
    }

    private var webOrNull: WebView? = null
    private val web: WebView get() = webOrNull!!
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val pickImage = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCallback?.onReceiveValue(uri?.let { arrayOf(it) })
        fileCallback = null
    }

    private val onChange: () -> Unit = { push() }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // If the last run crashed, show that error before doing anything that might crash again.
        if (showCrashScreen()) return
        NowPlaying.init(this)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val root = FrameLayout(this)
        root.setBackgroundColor(getColor(R.color.desk))
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/now/") { path ->
                val bytes = NowPlaying.artJpeg
                if (path.startsWith("art") && bytes != null) {
                    WebResourceResponse("image/jpeg", null, ByteArrayInputStream(bytes))
                } else null
            }
            .build()

        val created = try {
            WebView(this)
        } catch (e: Throwable) {
            // Usually "Android System WebView" is missing, disabled or mid-update.
            showProblem(root, "Rose Player couldn't start Android System WebView, which draws its screen. " +
                "Open the Play Store, search for Android System WebView and update or enable it, then open Rose Player again.", e)
            return
        }
        webOrNull = created
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
        }
        web.setBackgroundColor(getColor(R.color.desk))
        web.addJavascriptInterface(Bridge(), "RoseAndroid")
        web.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            // If the WebView's drawing process dies, Android closes the whole app unless this returns true.
            override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                val why = if (detail.didCrash()) "crashed" else "was stopped by Android to free memory"
                safe {
                    RoseApp.crashFile(application).writeText(
                        "Rose Player ${android.os.Build.MANUFACTURER} ${android.os.Build.MODEL}, Android ${android.os.Build.VERSION.RELEASE}\n" +
                            "The WebView screen process $why (renderer priority ${detail.rendererPriorityAtExit()})."
                    )
                }
                (view.parent as? ViewGroup)?.removeView(view)
                view.destroy()
                webOrNull = null
                renderDeaths++
                if (renderDeaths <= 1) recreate() else {
                    val root = FrameLayout(this@MainActivity)
                    showProblem(root, "Rose Player's screen (Android System WebView) keeps closing on this phone. " +
                        "Try updating Android System WebView and Chrome in the Play Store, then open Rose Player again.",
                        IllegalStateException("WebView render process $why"))
                }
                return true
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == "appassets.androidplatform.net") return false
                // Links out (setup guide, etc.) open in the browser, not inside the player.
                try { startActivity(Intent(Intent.ACTION_VIEW, request.url)) } catch (e: Exception) { }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                pickImage.launch("image/*")
                return true
            }
        }
        root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        setContentView(root)
        // Only after setContentView: on Android 17 the window has no decor view before that, and asking
        // for the insets controller earlier crashed the app on launch.
        safe {
            WindowCompat.getInsetsController(window, window.decorView).apply {
                isAppearanceLightStatusBars = true
                isAppearanceLightNavigationBars = true
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("window.__roseBack ? window.__roseBack() : false") { handled ->
                    if (handled != "true") moveTaskToBack(true)
                }
            }
        })

        web.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
    }

    /** A plain screen (no WebView) with the last crash, a Copy button and Try again. Returns false if there was no crash. */
    private fun showCrashScreen(): Boolean {
        val f = RoseApp.crashFile(application)
        val text = try { if (f.exists()) f.readText() else "" } catch (_: Throwable) { "" }
        if (text.isBlank()) return false
        val pad = (16 * resources.displayMetrics.density).toInt()
        val col = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setPadding(pad, pad * 3, pad, pad)
            setBackgroundColor(0xFFF6ECEE.toInt())
        }
        col.addView(TextView(this).apply {
            textSize = 18f
            setTextColor(0xFF4A3439.toInt())
            setText("Rose Player crashed. Tap Copy and paste this to Claude.")
        })
        val row = android.widget.LinearLayout(this).apply { setPadding(0, pad / 2, 0, pad / 2) }
        row.addView(android.widget.Button(this).apply {
            setText("Copy")
            setOnClickListener {
                (getSystemService(CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Rose Player crash", text))
                setText("Copied ✓")
            }
        })
        row.addView(android.widget.Button(this).apply {
            setText("Try again")
            setOnClickListener { f.delete(); recreate() }
        })
        col.addView(row)
        col.addView(ScrollView(this).apply {
            addView(TextView(this@MainActivity).apply {
                setTextIsSelectable(true)
                textSize = 11f
                setTextColor(0xFF222222.toInt())
                setText(text)
            })
        }, android.widget.LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(col)
        return true
    }

    private fun showProblem(root: FrameLayout, message: String, e: Throwable) {
        val text = message + "\n\n" + e.stackTraceToString().take(3000)
        root.addView(ScrollView(this).apply {
            addView(TextView(this@MainActivity).apply {
                setTextIsSelectable(true)
                setPadding(48, 48, 48, 48)
                setText(text)
            })
        })
        setContentView(root)
    }

    override fun onResume() {
        super.onResume()
        webOrNull?.onResume()
        safe { NowPlaying.start(this) }
        NowPlaying.addListener(onChange)
        push()
    }

    override fun onPause() {
        NowPlaying.removeListener(onChange)
        webOrNull?.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        webOrNull?.destroy()
        super.onDestroy()
    }

    private fun push() {
        val w = webOrNull ?: return
        val json = safe { NowPlaying.stateJson() } ?: return
        w.post { w.evaluateJavascript("window.__roseNative && window.__roseNative($json)", null) }
    }

    /** What the web UI can call. Methods run on a background thread. */
    inner class Bridge {
        // An exception thrown here would close the whole app, so every call is guarded.
        @JavascriptInterface fun state(): String = safe { NowPlaying.stateJson() } ?: "{\"access\":false,\"active\":false}"

        @JavascriptInterface fun command(name: String, arg: String): String =
            try { NowPlaying.command(name, arg) } catch (e: Throwable) { "That didn’t work: ${e.message}" }

        @JavascriptInterface fun hasAccess(): Boolean = safe { NowPlaying.hasAccess(this@MainActivity) } ?: false

        @JavascriptInterface fun sources(): String = safe { NowPlaying.sourcesJson() } ?: "[]"

        @JavascriptInterface fun pickSource(pkg: String) { safe { NowPlaying.pickSource(pkg) } }

        @JavascriptInterface fun openPlayer() { safe { NowPlaying.openPlayer(this@MainActivity) } }

        @JavascriptInterface fun openAccessSettings() { safe { openAccess() } }

        private fun openAccess() {
            val i = if (Build.VERSION.SDK_INT >= 30) {
                Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
                    Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                    ComponentName(this@MainActivity, RoseListener::class.java).flattenToString()
                )
            } else Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            try {
                startActivity(i)
            } catch (e: Exception) {
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            }
        }

        /** App info, where "Allow restricted settings" lives on Android 13 and later. */
        @JavascriptInterface fun openAppInfo() {
            safe { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
        }

        /** The chosen disc as a PNG (data URL), its id, the disc lighting overlay, and theme colors, for the widget. */
        @JavascriptInterface fun setDisc(id: String, discPng: String, lightPng: String, colorsJson: String) {
            safe {
                WidgetArt.save(this@MainActivity, id, discPng, lightPng, colorsJson)
                RoseWidget.updateAll(this@MainActivity)
            }
        }

        @JavascriptInterface fun version(): String = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: ""
        } catch (e: Exception) { "" }
    }
}

/** Runs [block]; if it throws, logs it and returns null instead of crashing the app. */
inline fun <T> safe(block: () -> T): T? = try {
    block()
} catch (e: Throwable) {
    android.util.Log.w("RosePlayer", "ignored error", e)
    null
}
