package com.diestille.game

import android.Manifest
import android.app.AlertDialog
import android.content.pm.PackageManager
import android.opengl.GLSurfaceView
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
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

    private lateinit var glView: GLSurfaceView
    private lateinit var saveManager: SaveStorageManager
    private lateinit var profile: DeviceProfile
    private val autoSaveHandler = Handler(Looper.getMainLooper())
    private var lastTouchX = 0f
    private var lastTouchY = 0f
    private var movePointerId = MotionEvent.INVALID_POINTER_ID
    private var lookPointerId = MotionEvent.INVALID_POINTER_ID
    private var joyOriginX = 0f
    private var joyOriginY = 0f

    private val autoSaveRunnable = object : Runnable {
        override fun run() {
            performAutoSave()
            autoSaveHandler.postDelayed(this, 15_000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        enableImmersiveFullscreen()

        saveManager = SaveStorageManager(this)
        profile = DeviceProfile.evaluate(this)

        // 4-GB-RAM-Pruefung mit ausdruecklicher Ausnahme fuer ZTE Blade A73
        if (!profile.isAllowed) {
            AlertDialog.Builder(this)
                .setTitle("Nicht unterstuetztes Geraet")
                .setMessage(
                    "Die Stille benoetigt mindestens 4 GB RAM.\n" +
                        "Erkannt: ${profile.getRamGbFormatted()} (${Build.MODEL}).\n" +
                        "Ausnahme: ZTE Blade A73."
                )
                .setCancelable(false)
                .setPositiveButton("Beenden") { _, _ -> finish() }
                .show()
            return
        }

        requestLegacyStoragePermissionIfNeeded()

        // Natives C++/NDK Render-Setup mit geraetespezifischem Profil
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

        glView = GLSurfaceView(this).apply {
            setEGLContextClientVersion(3)
            preserveEGLContextOnPause = true
            setRenderer(object : GLSurfaceView.Renderer {
                override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
                    NativeBridge.onSurfaceCreated()
                }

                private var surfaceScaled = false

                override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
                    if (!surfaceScaled) {
                        surfaceScaled = true
                        val scaledW = (width * profile.renderScale).toInt().coerceAtLeast(320)
                        val scaledH = (height * profile.renderScale).toInt().coerceAtLeast(180)
                        post { holder.setFixedSize(scaledW, scaledH) }
                        NativeBridge.onSurfaceChanged(scaledW, scaledH)
                    } else {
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

        setContentView(glView)
    }

    private fun handleMultiTouch(event: MotionEvent): Boolean {
        val halfWidth = glView.width * 0.45f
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
        val json = NativeBridge.getSaveJson()
        if (json.isNotEmpty()) {
            saveManager.writeAutoSave(json)
        }
    }

    private fun requestLegacyStoragePermissionIfNeeded() {
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.Q) {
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
        }
    }

    private fun enableImmersiveFullscreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let { controller ->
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
    }

    override fun onResume() {
        super.onResume()
        if (::glView.isInitialized) glView.onResume()
        autoSaveHandler.postDelayed(autoSaveRunnable, 15_000L)
    }

    override fun onPause() {
        performAutoSave()
        autoSaveHandler.removeCallbacks(autoSaveRunnable)
        if (::glView.isInitialized) glView.onPause()
        super.onPause()
    }
}

object NativeBridge {
    init {
        System.loadLibrary("diestille_engine")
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
    external fun getSaveJson(): String
    external fun loadSaveJson(json: String)
}
