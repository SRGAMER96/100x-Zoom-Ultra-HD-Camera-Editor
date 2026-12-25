package com.srgamer96.zoomcamera

import android.Manifest
import android.content.ContentValues
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.video.MediaStoreOutputOptions
import androidx.camera.video.Quality
import androidx.camera.video.QualitySelector
import androidx.camera.video.Recorder
import androidx.camera.video.Recording
import androidx.camera.video.VideoCapture
import androidx.camera.video.VideoRecordEvent
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.exp
import kotlin.math.ln

class MainActivity : AppCompatActivity() {
    private lateinit var previewView: PreviewView
    private lateinit var zoomSlider: SeekBar
    private lateinit var zoomText: TextView
    private lateinit var statusText: TextView
    private lateinit var captureButton: Button
    private lateinit var modeButton: Button
    private lateinit var cameraExecutor: ExecutorService

    private var cameraProvider: ProcessCameraProvider? = null
    private var camera: Camera? = null
    private var imageCapture: ImageCapture? = null
    private var videoCapture: VideoCapture<Recorder>? = null
    private var recording: Recording? = null
    private var frontCamera = false
    private var videoMode = false
    private var maxZoomRatio = 1f
    private var currentZoomRatio = 1f

    private val permissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
            if (result[Manifest.permission.CAMERA] == true) {
                startCamera()
            } else {
                toast("Camera permission is required.")
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(9, 13, 22)
        window.navigationBarColor = Color.rgb(9, 13, 22)
        cameraExecutor = Executors.newSingleThreadExecutor()
        buildInterface()
        requestCameraPermission()
    }

    private fun buildInterface() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(9, 13, 22))
            setPadding(dp(16), dp(12), dp(16), dp(12))
        }

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val title = TextView(this).apply {
            text = "100X ZOOM"
            textSize = 21f
            setTextColor(Color.WHITE)
            letterSpacing = 0.08f
            typeface = android.graphics.Typeface.DEFAULT_BOLD
        }
        header.addView(title, LinearLayout.LayoutParams(0, dp(48), 1f))

        val galleryButton = makeButton("GALLERY")
        galleryButton.setOnClickListener { openGallery() }
        header.addView(galleryButton)

        root.addView(header)

        val previewFrame = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
        }
        previewView = PreviewView(this).apply {
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
            scaleType = PreviewView.ScaleType.FILL_CENTER
        }
        previewFrame.addView(
            previewView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        val liveTag = TextView(this).apply {
            text = "● LIVE CAMERA"
            textSize = 11f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.argb(150, 0, 0, 0))
            setPadding(dp(10), dp(7), dp(10), dp(7))
        }
        val tagParams = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.TOP or Gravity.START
        ).apply { setMargins(dp(12), dp(12), 0, 0) }
        previewFrame.addView(liveTag, tagParams)
        root.addView(
            previewFrame,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            ).apply { topMargin = dp(12) }
        )

        val zoomRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        zoomText = TextView(this).apply {
            text = "1.0X"
            textSize = 17f
            setTextColor(Color.rgb(56, 217, 255))
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            minWidth = dp(70)
        }
        zoomRow.addView(zoomText)
        zoomSlider = SeekBar(this).apply {
            max = 1000
            progress = 0
            progressTintList = android.content.res.ColorStateList.valueOf(Color.rgb(56, 217, 255))
            thumbTintList = android.content.res.ColorStateList.valueOf(Color.WHITE)
        }
        zoomRow.addView(
            zoomSlider,
            LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginStart = dp(10) }
        )
        root.addView(zoomRow)

        statusText = TextView(this).apply {
            text = "Preparing camera..."
            textSize = 11f
            setTextColor(Color.LTGRAY)
            gravity = Gravity.CENTER
        }
        root.addView(statusText, LinearLayout.LayoutParams(-1, dp(24)))

        val controls = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(0, dp(8), 0, dp(4))
        }

        val switchButton = makeButton("FLIP")
        switchButton.setOnClickListener {
            frontCamera = !frontCamera
            startCamera()
        }
        controls.addView(switchButton, LinearLayout.LayoutParams(0, dp(52), 1f))

        captureButton = Button(this).apply {
            text = "●"
            textSize = 27f
            setTextColor(Color.WHITE)
            backgroundTintList = android.content.res.ColorStateList.valueOf(Color.rgb(0, 150, 190))
            contentDescription = "Capture photo or start video"
        }
        controls.addView(
            captureButton,
            LinearLayout.LayoutParams(dp(82), dp(66)).apply {
                marginStart = dp(12)
                marginEnd = dp(12)
            }
        )
        captureButton.setOnClickListener {
            if (videoMode) toggleVideoRecording() else takePhoto()
        }

        modeButton = makeButton("PHOTO")
        modeButton.setOnClickListener {
            if (recording != null) {
                toast("Stop recording before changing mode.")
                return@setOnClickListener
            }
            videoMode = !videoMode
            modeButton.text = if (videoMode) "VIDEO" else "PHOTO"
            captureButton.text = if (videoMode) "▶" else "●"
            statusText.text = if (videoMode) "VIDEO MODE • FHD" else "PHOTO MODE • MAX QUALITY"
        }
        controls.addView(modeButton, LinearLayout.LayoutParams(0, dp(52), 1f))
        root.addView(controls)

        val footer = TextView(this).apply {
            text = "Photos and videos are saved to your device."
            textSize = 10f
            setTextColor(Color.GRAY)
            gravity = Gravity.CENTER
        }
        root.addView(footer, LinearLayout.LayoutParams(-1, dp(22)))

        setContentView(root)

        zoomSlider.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                if (!fromUser || maxZoomRatio <= 1f) return
                val ratio = exp(ln(maxZoomRatio.toDouble()) * progress / 1000.0).toFloat()
                applyZoom(ratio)
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) = Unit
            override fun onStopTrackingTouch(seekBar: SeekBar?) = Unit
        })
    }

    private fun startCamera() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            != PackageManager.PERMISSION_GRANTED
        ) {
            requestCameraPermission()
            return
        }

        val providerFuture = ProcessCameraProvider.getInstance(this)
        providerFuture.addListener({
            try {
                cameraProvider = providerFuture.get()
                bindCameraUseCases()
            } catch (error: Exception) {
                statusText.text = "Camera unavailable"
                toast("Unable to start camera: ${error.localizedMessage ?: "Unknown error"}")
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun bindCameraUseCases() {
        val provider = cameraProvider ?: return
        val selector = if (frontCamera) {
            CameraSelector.DEFAULT_FRONT_CAMERA
        } else {
            CameraSelector.DEFAULT_BACK_CAMERA
        }

        try {
            provider.unbindAll()
            val preview = Preview.Builder().build().also {
                it.surfaceProvider = previewView.surfaceProvider
            }
            imageCapture = ImageCapture.Builder()
                .setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY)
                .build()

            val recorder = Recorder.Builder()
                .setQualitySelector(
                    QualitySelector.from(
                        Quality.FHD,
                        androidx.camera.video.FallbackStrategy.lowerQualityOrHigherThan(Quality.SD)
                    )
                )
                .build()
            videoCapture = VideoCapture.withOutput(recorder)

            camera = provider.bindToLifecycle(
                this,
                selector,
                preview,
                imageCapture,
                videoCapture
            )

            camera?.cameraInfo?.zoomState?.observe(this) { state ->
                maxZoomRatio = state.maxZoomRatio.coerceAtLeast(1f)
                currentZoomRatio = state.zoomRatio
                updateZoomLabel()
                statusText.text = "READY • DEVICE ZOOM UP TO ${String.format(Locale.US, "%.1f", maxZoomRatio)}X"
            }
            applyZoom(1f)
        } catch (error: Exception) {
            statusText.text = "This camera lens is not available"
            toast("Camera setup failed: ${error.localizedMessage ?: "Unsupported camera"}")
        }
    }

    private fun applyZoom(ratio: Float) {
        val safeRatio = ratio.coerceIn(1f, maxZoomRatio.coerceAtLeast(1f))
        currentZoomRatio = safeRatio
        camera?.cameraControl?.setZoomRatio(safeRatio)
        updateZoomLabel()
    }

    private fun updateZoomLabel() {
        zoomText.text = String.format(Locale.US, "%.1fX", currentZoomRatio)
        if (maxZoomRatio > 1f) {
            val progress = (ln(currentZoomRatio.toDouble()) / ln(maxZoomRatio.toDouble()) * 1000.0)
                .toInt().coerceIn(0, 1000)
            if (zoomSlider.progress != progress) zoomSlider.progress = progress
        }
    }

    private fun takePhoto() {
        val capture = imageCapture ?: run {
            toast("Camera is still starting.")
            return
        }
        val name = "IMG_${timestamp()}.jpg"
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/100X Zoom Camera")
            }
        }
        val output = ImageCapture.OutputFileOptions.Builder(
            contentResolver,
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
            values
        ).build()

        captureButton.isEnabled = false
        capture.takePicture(
            output,
            ContextCompat.getMainExecutor(this),
            object : ImageCapture.OnImageSavedCallback {
                override fun onImageSaved(result: ImageCapture.OutputFileResults) {
                    captureButton.isEnabled = true
                    toast("Photo saved to Gallery.")
                }
                override fun onError(exception: ImageCaptureException) {
                    captureButton.isEnabled = true
                    toast("Photo failed: ${exception.message ?: "Unknown error"}")
                }
            }
        )
    }

    private fun toggleVideoRecording() {
        val activeRecording = recording
        if (activeRecording != null) {
            activeRecording.stop()
            recording = null
            captureButton.text = "▶"
            statusText.text = "Saving video..."
            return
        }

        val capture = videoCapture ?: run {
            toast("Video camera is not ready.")
            return
        }
        val name = "VID_${timestamp()}.mp4"
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, "video/mp4")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/100X Zoom Camera")
            }
        }
        val output = MediaStoreOutputOptions.Builder(
            contentResolver,
            MediaStore.Video.Media.EXTERNAL_CONTENT_URI
        ).setContentValues(values).build()

        var pending = capture.output.prepareRecording(this, output)
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
            == PackageManager.PERMISSION_GRANTED
        ) {
            pending = pending.withAudioEnabled()
        }

        recording = pending.start(ContextCompat.getMainExecutor(this)) { event ->
            if (event is VideoRecordEvent.Start) {
                captureButton.text = "■"
                statusText.text = "● RECORDING"
            } else if (event is VideoRecordEvent.Finalize) {
                recording = null
                captureButton.text = "▶"
                if (event.hasError()) {
                    statusText.text = "Recording failed"
                    toast("Video recording failed.")
                } else {
                    statusText.text = "VIDEO SAVED"
                    toast("Video saved to Gallery.")
                }
            }
        }
    }

    private fun openGallery() {
        val intent = android.content.Intent(
            android.content.Intent.ACTION_VIEW,
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        ).apply { type = "image/*" }
        try {
            startActivity(intent)
        } catch (_: Exception) {
            val fallback = android.content.Intent(android.content.Intent.ACTION_VIEW).apply {
                type = "image/*"
            }
            try {
                startActivity(fallback)
            } catch (_: Exception) {
                toast("No gallery app found.")
            }
        }
    }

    private fun requestCameraPermission() {
        val permissions = arrayOf(
            Manifest.permission.CAMERA,
            Manifest.permission.RECORD_AUDIO
        )
        permissionLauncher.launch(permissions)
    }

    private fun makeButton(label: String): Button {
        return Button(this).apply {
            text = label
            textSize = 11f
            isAllCaps = false
            setTextColor(Color.WHITE)
            backgroundTintList =
                android.content.res.ColorStateList.valueOf(Color.rgb(29, 42, 61))
        }
    }

    private fun timestamp(): String =
        SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())

    private fun dp(value: Int): Int =
        (value * resources.displayMetrics.density).toInt()

    private fun toast(message: String) =
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()

    override fun onDestroy() {
        recording?.stop()
        cameraExecutor.shutdown()
        super.onDestroy()
    }
}
