package com.diestille.game

import android.Manifest
import android.app.ActivityManager
import android.app.AlertDialog
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.opengl.GLSurfaceView
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.hypot

/**
 * Natives Kotlin-Einstiegsspiel (KEIN WebView).
 * Rendert direkt ueber C++/NDK OpenGL ES 3.0 in einer Vollbild-GLSurfaceView.
 */
class MainActivity : AppCompatActivity() {

    private var glView: GLSurfaceView? = null
    private lateinit var saveManager: SaveStorageManager
    private lateinit var profile: DeviceProfile
    private val autoSaveHandler = Handler(Looper.getMainLooper())
    private var lastTouchX = 0f
    private var lastTouchY = 0f
    private var movePointerId = MotionEvent.INVALID_POINTER_ID
    private var lookPointerId = MotionEvent.INVALID_POINTER_ID
    private var joyOriginX = 0f
    private var joyOriginY = 0f
    private var isPlaying = false
    private var flashlightOn = true

    private val autoSaveRunnable = object : Runnable {
        override fun run() {
            performAutoSave()
            autoSaveHandler.postDelayed(this, 15_000L)
        }
    }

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

        // Natives C++/NDK Modul sicher laden
        val nativeError = NativeBridge.ensureLoaded()
        if (nativeError != null) {
            showFatalDialog(
                "Startfehler (Native Engine)",
                "Die native Grafik-Engine konnte auf diesem Geraet nicht geladen werden:\n$nativeError"
            )
            return
        }

        val am = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val glesVersion = am?.deviceConfigurationInfo?.reqGlEsVersion ?: 0x20000
        if (glesVersion < 0x30000) {
            showFatalDialog(
                "OpenGL ES 3.0 fehlt",
                "Dieses Geraet unterstuetzt OpenGL ES 3.0 nicht (gefunden: 0x${glesVersion.toString(16)})."
            )
            return
        }

        requestLegacyStoragePermissionIfNeeded()

        NativeBridge.setQualityProfile(
            profile.renderScale,
            profile.targetFps,
            profile.enableShadows,
            profile.maxParticles,
            profile.isZteBladeA73
        )

        val existingSave = saveManager.readAutoSave()
        if (!existingSave.isNullOrEmpty()) {
            NativeBridge.loadSaveJson(existingSave)
        }

        val rootLayout = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0D100F"))
        }

        val surface = GLSurfaceView(this).apply {
            setEGLContextClientVersion(3)
            preserveEGLContextOnPause = true
            setRenderer(object : GLSurfaceView.Renderer {
                private var surfaceScaled = false

                override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
                    NativeBridge.onSurfaceCreated()
                }

                override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
                    if (!surfaceScaled && width > 0 && height > 0) {
                        surfaceScaled = true
                        val scaledW = (width * profile.renderScale).toInt().coerceAtLeast(320)
                        val scaledH = (height * profile.renderScale).toInt().coerceAtLeast(180)
                        if (scaledW != width || scaledH != height) {
                            post {
                                try {
                                    holder.setFixedSize(scaledW, scaledH)
                                } catch (_: Throwable) {
                                }
                            }
                        }
                        NativeBridge.onSurfaceChanged(scaledW, scaledH)
                    } else if (width > 0 && height > 0) {
                        NativeBridge.onSurfaceChanged(width, height)
                    }
                }

                override fun onDrawFrame(gl: GL10?) {
                    NativeBridge.onDrawFrame()
                }
            })
            renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
            setOnTouchListener { _, event -> handleMultiTouch(event) }
        }

        glView = surface
        rootLayout.addView(
            surface,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        // Native Spiel-HUD & Startbildschirm ueber der OpenGL-Welt
        val titleOverlay = buildTitleOverlay {
            isPlaying = true
            it.visibility = View.GONE
            enableImmersiveFullscreen()
        }
        val hudOverlay = buildMinimalHud()
        rootLayout.addView(hudOverlay)
        rootLayout.addView(titleOverlay)

        // WICHTIG: setContentView ZUERST, dann erst Immersive-Mode im decorView.post!
        setContentView(rootLayout)
        window.decorView.post { enableImmersiveFullscreen() }
    }

    private fun buildTitleOverlay(onStart: (View) -> Unit): View {
        val overlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL or Gravity.START
            setBackgroundColor(Color.parseColor("#880A0D0C"))
            setPadding(dp(48), dp(24), dp(48), dp(24))
        }

        val kicker = TextView(this).apply {
            text = "QUARANTAENE-SEKTOR 4 · LETZTES LICHT"
            setTextColor(Color.parseColor("#D6A548"))
            textSize = 12f
            letterSpacing = 0.2f
        }
        overlay.addView(kicker)

        val title = TextView(this).apply {
            text = "DIE STILLE"
            setTextColor(Color.parseColor("#EFECE3"))
            textSize = 46f
            typeface = Typeface.SERIF
            setPadding(0, dp(4), 0, dp(16))
        }
        overlay.addView(title)

        val startBtn = Button(this).apply {
            text = "SPIEL STARTEN"
            setTextColor(Color.parseColor("#111312"))
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(28), dp(12), dp(28), dp(12))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#D6A548"))
                cornerRadius = dp(4).toFloat()
            }
            setOnClickListener { onStart(overlay) }
        }
        overlay.addView(
            startBtn,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        val info = TextView(this).apply {
            val profileLabel = if (profile.isZteBladeA73) {
                "ZTE Blade A73 · Fluss-Profil aktiv"
            } else {
                "${profile.getRamGbFormatted()} RAM · Bereit"
            }
            text = "$profileLabel · Auto-Speicher aktiv"
            setTextColor(Color.parseColor("#B5B3A8"))
            textSize = 11f
            setPadding(0, dp(18), 0, 0)
        }
        overlay.addView(info)

        return overlay
    }

    private fun buildMinimalHud(): View {
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.TOP or Gravity.END
            setPadding(dp(18), dp(14), dp(18), dp(14))
        }

        val hint = TextView(this).apply {
            text = "Links ziehen: Gehen  ·  Rechts ziehen: Umsehen"
            setTextColor(Color.parseColor("#CCECEAE0"))
            textSize = 11f
            setPadding(0, dp(8), dp(16), 0)
        }
        bar.addView(hint)

        val lightBtn = Button(this).apply {
            text = "LICHT AN"
            setTextColor(Color.parseColor("#EFECE3"))
            textSize = 11f
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#991A1E1C"))
                setStroke(dp(1), Color.parseColor("#88D6A548"))
                cornerRadius = dp(4).toFloat()
            }
            setOnClickListener {
                flashlightOn = !flashlightOn
                text = if (flashlightOn) "LICHT AN" else "LICHT AUS"
                NativeBridge.setFlashlight(flashlightOn)
            }
        }
        bar.addView(lightBtn)

        return bar
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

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

    private fun handleMultiTouch(event: MotionEvent): Boolean {
        val view = glView ?: return false
        if (!isPlaying) return false

        val halfWidth = view.width * 0.45f
        val actionIndex = event.actionIndex
        val pointerId = event.getPointerId(actionIndex)

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val x = event.getX(actionIndex)
                val y = event.getY(actionIndex)
                if (x < halfWidth && movePointerId == MotionEvent.INVALID_POINTER_ID) {
                    movePointerId = pointerId
                    joyOriginX = x
                    joyOriginY = y
                } else if (lookPointerId == MotionEvent.INVALID_POINTER_ID) {
                    lookPointerId = pointerId
                    lastTouchX = x
                    lastTouchY = y
                }
            }
            MotionEvent.ACTION_MOVE -> {
                for (i in 0 until event.pointerCount) {
                    val pid = event.getPointerId(i)
                    val x = event.getX(i)
                    val y = event.getY(i)
                    if (pid == movePointerId) {
                        val dx = x - joyOriginX
                        val dy = y - joyOriginY
                        val dist = hypot(dx, dy).coerceAtLeast(1f)
                        val maxR = 120f
                        val mag = (dist / maxR).coerceAtMost(1f)
                        NativeBridge.setTouchMove((dx / dist) * mag, -(dy / dist) * mag)
                    } else if (pid == lookPointerId) {
                        NativeBridge.addLookDelta(x - lastTouchX, y - lastTouchY)
                        lastTouchX = x
                        lastTouchY = y
                    }
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP, MotionEvent.ACTION_CANCEL -> {
                if (pointerId == movePointerId) {
                    movePointerId = MotionEvent.INVALID_POINTER_ID
                    NativeBridge.setTouchMove(0f, 0f)
                }
                if (pointerId == lookPointerId) {
                    lookPointerId = MotionEvent.INVALID_POINTER_ID
                }
            }
        }
        return true
    }

    private fun performAutoSave() {
        if (!NativeBridge.isLoaded()) return
        try {
            val json = NativeBridge.getSaveJson()
            if (json.isNotEmpty()) {
                saveManager.writeAutoSave(json)
            }
        } catch (_: Throwable) {
        }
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
            // Sicher abfangen, falls OEM-ROM Insets-API verweigert
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enableImmersiveFullscreen()
    }

    override fun onResume() {
        super.onResume()
        glView?.onResume()
        autoSaveHandler.postDelayed(autoSaveRunnable, 15_000L)
    }

    override fun onPause() {
        performAutoSave()
        autoSaveHandler.removeCallbacks(autoSaveRunnable)
        glView?.onPause()
        super.onPause()
    }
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

    fun isLoaded(): Boolean = loaded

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
