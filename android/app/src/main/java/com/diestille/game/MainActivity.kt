package com.diestille.game

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader

/**
 * Vollstaendiges Android-Paket fuer "Die Stille — Letztes Licht".
 * Native Kotlin/Java-Schicht:
 * - 4-GB-RAM-Pruefung mit ausdruecklicher Ausnahme fuer ZTE Blade A73 (DeviceProfile.java)
 * - Persistenter Auto-Save im Android-Speicher (SaveStorageManager.java)
 * - Natives C++/NDK-Modul (libdiestille_engine.so)
 * - Vollstaendige Offline-Auslieferung aller 3D-Welten, Autos, Monster, Texturen & Audio
 *   ueber WebViewAssetLoader (kein Server, kein Internet noetig).
 */
class MainActivity : AppCompatActivity() {

    private var webView: WebView? = null
    private lateinit var saveManager: SaveStorageManager
    private lateinit var profile: DeviceProfile

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        try {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } catch (_: Throwable) {
        }

        saveManager = SaveStorageManager(this)
        profile = DeviceProfile.evaluate(this)

        // 4-GB-RAM-Pruefung mit ausdruecklicher Ausnahme fuer ZTE Blade A73
        if (!profile.isAllowed) {
            showFatalDialog(
                "Nicht unterstuetztes Geraet",
                "Die Stille benoetigt mindestens 4 GB RAM.\n" +
                    "Erkannt: ${profile.getRamGbFormatted()} (${Build.MODEL}).\n" +
                    "Ausnahme: ZTE Blade A73."
            )
            return
        }

        // Natives C++/NDK-Qualitaetsprofil sicher anmelden (falls vorhanden)
        try {
            if (NativeBridge.ensureLoaded() == null) {
                NativeBridge.setQualityProfile(
                    profile.renderScale,
                    profile.targetFps,
                    profile.enableShadows,
                    profile.maxParticles,
                    profile.isZteBladeA73
                )
            }
        } catch (_: Throwable) {
        }

        requestLegacyStoragePermissionIfNeeded()

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val wv = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0D100F"))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = View.OVER_SCROLL_NEVER

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = false
                useWideViewPort = true
                loadWithOverviewMode = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            }

            addJavascriptInterface(AndroidGameBridge(saveManager, profile), "AndroidNative")

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri: Uri = request.url
                    return uri.host != "appassets.androidplatform.net"
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    // Injiziere natives Geraeteprofil (ZTE Blade A73 / RAM) vor Spielstart
                    val js = """
                        window.__DIE_STILLE_NATIVE__ = {
                            isZteBladeA73: ${profile.isZteBladeA73},
                            ramGb: "${profile.getRamGbFormatted()}",
                            model: "${Build.MODEL.replace("\"", "")}"
                        };
                    """.trimIndent()
                    view?.evaluateJavascript(js, null)
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean = true
            }
        }

        webView = wv
        setContentView(wv)
        window.decorView.post { enableImmersiveFullscreen() }

        // Lade das vollstaendige, offline eingebettete 3D-Spiel
        wv.loadUrl("https://appassets.androidplatform.net/assets/game/index.html")
    }

    private fun showFatalDialog(title: String, message: String) {
        val fallback = View(this).apply { setBackgroundColor(Color.parseColor("#0D100F")) }
        setContentView(fallback)
        AlertDialog.Builder(this)
            .setTitle(title)
            .setMessage(message)
            .setCancelable(false)
            .setPositiveButton("Beenden") { _, _ -> finish() }
            .show()
    }

    private fun requestLegacyStoragePermissionIfNeeded() {
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.Q) {
            try {
                val granted = ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE
                ) == PackageManager.PERMISSION_GRANTED
                if (!granted) {
                    ActivityCompat.requestPermissions(
                        this,
                        arrayOf(
                            Manifest.permission.READ_EXTERNAL_STORAGE,
                            Manifest.permission.WRITE_EXTERNAL_STORAGE
                        ),
                        1001
                    )
                }
            } catch (_: Throwable) {
            }
        }
    }

    private fun enableImmersiveFullscreen() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                window.setDecorFitsSystemWindows(false)
                val controller = window.insetsController
                if (controller != null) {
                    controller.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                    controller.systemBarsBehavior =
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                }
            } else {
                @Suppress("DEPRECATION")
                window.decorView.systemUiVisibility = (
                    View.SYSTEM_UI_FLAG_FULLSCREEN
                        or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    )
            }
        } catch (_: Throwable) {
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enableImmersiveFullscreen()
    }

    override fun onResume() {
        super.onResume()
        webView?.onResume()
        webView?.resumeTimers()
    }

    override fun onPause() {
        webView?.onPause()
        webView?.pauseTimers()
        super.onPause()
    }

    override fun onDestroy() {
        webView?.destroy()
        webView = null
        super.onDestroy()
    }
}

class AndroidGameBridge(
    private val saveManager: SaveStorageManager,
    private val profile: DeviceProfile
) {
    @JavascriptInterface
    fun saveAutoSave(json: String): Boolean = saveManager.writeAutoSave(json)

    @JavascriptInterface
    fun loadAutoSave(): String = saveManager.readAutoSave() ?: ""

    @JavascriptInterface
    fun clearAutoSave() {
        saveManager.clearSave()
    }

    @JavascriptInterface
    fun isZteBladeA73(): Boolean = profile.isZteBladeA73
}

object NativeBridge {
    private var loaded = false

    fun ensureLoaded(): String? {
        if (loaded) return null
        return try {
            System.loadLibrary("diestille_engine")
            loaded = true
            null
        } catch (t: Throwable) {
            t.message ?: t.javaClass.simpleName
        }
    }

    external fun setQualityProfile(
        renderScale: Float,
        targetFps: Int,
        enableShadows: Boolean,
        maxParticles: Int,
        isZteBladeA73: Boolean
    )

    external fun onSurfaceCreated()
    external fun onSurfaceChanged(width: Int, height: Int)
    external fun onDrawFrame()
    external fun setTouchMove(x: Float, y: Float)
    external fun addLookDelta(dx: Float, dy: Float)
    external fun setFlashlight(on: Boolean)
    external fun getSaveJson(): String
    external fun loadSaveJson(json: String)
}
