package dev.spaceos.computer

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.provider.OpenableColumns
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import kotlin.concurrent.thread

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var engineService: SpaceEngineService? = null
    private var bound = false

    private val importFileLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) handleImport(uri)
    }

    private val exportBackupLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/gzip")
    ) { uri ->
        if (uri != null) handleExportBackup(uri)
    }

    private val restoreBackupLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) handleRestoreBackup(uri)
    }

    private val connection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, service: IBinder?) {
            engineService = (service as SpaceEngineService.LocalBinder).service()
            bound = true
            runOnUiThread { loadDesktop() }
        }

        override fun onServiceDisconnected(name: ComponentName?) {
            engineService = null
            bound = false
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableImmersiveMode()

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            // Hardened WebView: zero raw file:// access
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            @Suppress("DEPRECATION")
            settings.allowUniversalAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            settings.allowFileAccessFromFileURLs = false

            val assetLoader = WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this@MainActivity))
                .build()

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest
                ): Boolean {
                    val host = request.url.host
                    if (host == "appassets.androidplatform.net") return false
                    // External links open inside the isolated :browser process
                    openIsolatedBrowser(request.url.toString())
                    return true
                }
            }

            addJavascriptInterface(Bridge(), "SpaceOsBridge")
        }

        setContentView(webView)

        val svcIntent = Intent(this, SpaceEngineService::class.java)
        startForegroundService(svcIntent)
        bindService(svcIntent, connection, Context.BIND_AUTO_CREATE)
    }

    private fun loadDesktop() {
        webView.loadUrl("https://appassets.androidplatform.net/assets/desktop/index.html")
    }

    private fun enableImmersiveMode() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enableImmersiveMode()
    }

    private fun openIsolatedBrowser(url: String) {
        val svc = engineService ?: return
        val intent = Intent(this, BrowserActivity::class.java).apply {
            putExtra(BrowserActivity.EXTRA_URL, url)
            putExtra(BrowserActivity.EXTRA_DAEMON_PORT, svc.daemon.port)
            putExtra(
                BrowserActivity.EXTRA_ALLOWED_PORTS,
                svc.daemon.serviceSupervisor.registeredPreviewPorts().toIntArray()
            )
        }
        startActivity(intent)
    }

    private fun handleImport(uri: Uri) {
        val svc = engineService ?: return
        val name = contentResolver.query(uri, null, null, null, null)?.use { c ->
            val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (c.moveToFirst() && idx >= 0) c.getString(idx) else null
        } ?: "imported-file"
        thread {
            runCatching {
                contentResolver.openInputStream(uri)?.use { ins ->
                    val dest = svc.daemon.fsService.importStream(name, ins)
                    runOnUiThread {
                        Toast.makeText(this, "Imported to $dest", Toast.LENGTH_SHORT).show()
                    }
                }
            }.onFailure { err ->
                runOnUiThread {
                    Toast.makeText(this, "Import failed: ${err.message}", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    private fun handleExportBackup(uri: Uri) {
        val svc = engineService ?: return
        thread {
            runCatching {
                contentResolver.openOutputStream(uri)?.use { out ->
                    out.write(svc.daemon.exportBackupBytes())
                }
                runOnUiThread {
                    Toast.makeText(this, "SpaceOS backup exported", Toast.LENGTH_SHORT).show()
                }
            }.onFailure { err ->
                runOnUiThread {
                    Toast.makeText(this, "Backup failed: ${err.message}", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    private fun handleRestoreBackup(uri: Uri) {
        val svc = engineService ?: return
        thread {
            runCatching {
                contentResolver.openInputStream(uri)?.use { ins ->
                    svc.daemon.backupService.restoreBackup(ins)
                }
                runOnUiThread {
                    Toast.makeText(this, "SpaceOS backup restored", Toast.LENGTH_SHORT).show()
                }
            }.onFailure { err ->
                runOnUiThread {
                    Toast.makeText(this, "Restore failed: ${err.message}", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun getDaemonBaseUrl(): String {
            val port = engineService?.daemon?.port ?: 0
            return "http://127.0.0.1:$port"
        }

        @JavascriptInterface
        fun getSessionToken(): String = engineService?.daemon?.sessionToken ?: ""

        @JavascriptInterface
        fun openBrowser(url: String) {
            runOnUiThread { openIsolatedBrowser(url) }
        }

        @JavascriptInterface
        fun importFileSaf() {
            runOnUiThread { importFileLauncher.launch(arrayOf("*/*")) }
        }

        @JavascriptInterface
        fun exportBackupSaf() {
            runOnUiThread { exportBackupLauncher.launch("spaceos-backup.tar.gz") }
        }

        @JavascriptInterface
        fun restoreBackupSaf() {
            runOnUiThread { restoreBackupLauncher.launch(arrayOf("application/gzip", "application/x-gzip", "*/*")) }
        }

        @JavascriptInterface
        fun readClipboard(): String {
            val cm = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
            return cm.primaryClip?.getItemAt(0)?.text?.toString() ?: ""
        }

        @JavascriptInterface
        fun writeClipboard(text: String) {
            val cm = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("SpaceOS", text))
        }

        @JavascriptInterface
        fun setWakeLock(enabled: Boolean) {
            engineService?.setWakeLockEnabled(enabled)
        }

        @JavascriptInterface
        fun openBatterySettings() {
            runOnUiThread {
                runCatching {
                    startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                }.onFailure {
                    startActivity(Intent(Settings.ACTION_SETTINGS))
                }
            }
        }

        @JavascriptInterface
        fun openDeveloperOptions() {
            runOnUiThread {
                runCatching {
                    startActivity(Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS))
                }.onFailure {
                    startActivity(Intent(Settings.ACTION_SETTINGS))
                }
            }
        }

        @JavascriptInterface
        fun getDeviceSummary(): String = "${Build.MANUFACTURER} ${Build.MODEL} (Android ${Build.VERSION.RELEASE})"
    }

    override fun onDestroy() {
        if (bound) {
            unbindService(connection)
            bound = false
        }
        super.onDestroy()
    }
}
