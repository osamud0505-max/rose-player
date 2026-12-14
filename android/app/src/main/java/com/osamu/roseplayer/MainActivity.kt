package com.osamu.roseplayer

import android.annotation.SuppressLint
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
    private lateinit var web: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val pickImage = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCallback?.onReceiveValue(uri?.let { arrayOf(it) })
        fileCallback = null
    }

    private val onChange: () -> Unit = { push() }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        NowPlaying.init(this)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val root = FrameLayout(this)
        root.setBackgroundColor(getColor(R.color.desk))
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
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

        web = WebView(this)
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

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("window.__roseBack ? window.__roseBack() : false") { handled ->
                    if (handled != "true") moveTaskToBack(true)
                }
            }
        })

        web.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
        NowPlaying.start(this)
        NowPlaying.addListener(onChange)
        push()
    }

    override fun onPause() {
        NowPlaying.removeListener(onChange)
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    private fun push() {
        if (!::web.isInitialized) return
        val json = NowPlaying.stateJson()
        web.post { web.evaluateJavascript("window.__roseNative && window.__roseNative($json)", null) }
    }

    /** What the web UI can call. Methods run on a background thread. */
    inner class Bridge {
        @JavascriptInterface fun state(): String = NowPlaying.stateJson()

        @JavascriptInterface fun command(name: String, arg: String): String = NowPlaying.command(name, arg)

        @JavascriptInterface fun hasAccess(): Boolean = NowPlaying.hasAccess(this@MainActivity)

        @JavascriptInterface fun sources(): String = NowPlaying.sourcesJson()

        @JavascriptInterface fun pickSource(pkg: String) = NowPlaying.pickSource(pkg)

        @JavascriptInterface fun openPlayer() = NowPlaying.openPlayer(this@MainActivity)

        @JavascriptInterface fun openAccessSettings() {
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
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        }

        /** The chosen disc as a PNG (data URL), its id, the disc lighting overlay, and theme colors, for the widget. */
        @JavascriptInterface fun setDisc(id: String, discPng: String, lightPng: String, colorsJson: String) {
            WidgetArt.save(this@MainActivity, id, discPng, lightPng, colorsJson)
            RoseWidget.updateAll(this@MainActivity)
        }

        @JavascriptInterface fun version(): String = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: ""
        } catch (e: Exception) { "" }
    }
}
