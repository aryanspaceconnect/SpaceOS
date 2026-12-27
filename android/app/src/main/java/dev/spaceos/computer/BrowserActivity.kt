package dev.spaceos.computer

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.inputmethod.EditorInfo
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import dev.spaceos.computer.browser.LoopbackFirewall
import java.io.ByteArrayInputStream

/**
 * Runs inside android:process=":browser" with its own separate WebView data directory
 * so untrusted web browsing is completely isolated from the Desktop Shell and Android Chrome.
 */
class BrowserActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var urlBar: EditText
    private lateinit var firewall: LoopbackFirewall

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Isolate cookies, cache, IndexedDB & localStorage from MainActivity's WebView
        runCatching {
            WebView.setDataDirectorySuffix("spaceos_browser")
        }

        val daemonPort = intent.getIntExtra(EXTRA_DAEMON_PORT, -1)
        val allowedPorts = intent.getIntArrayExtra(EXTRA_ALLOWED_PORTS)?.toSet() ?: setOf(3000, 5173, 8080)
        val blocked = mutableSetOf(5432)
        if (daemonPort > 0) blocked += daemonPort
        firewall = LoopbackFirewall(blockedPorts = blocked, allowedPreviewPorts = allowedPorts)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#0f172a"))
        }

        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(16, 10, 16, 10)
            setBackgroundColor(Color.parseColor("#1e293b"))
        }

        val backBtn = Button(this).apply {
            text = "◀"
            setOnClickListener { if (webView.canGoBack()) webView.goBack() }
        }
        val fwdBtn = Button(this).apply {
            text = "▶"
            setOnClickListener { if (webView.canGoForward()) webView.goForward() }
        }
        val reloadBtn = Button(this).apply {
            text = "⟳"
            setOnClickListener { webView.reload() }
        }
        urlBar = EditText(this).apply {
            setSingleLine(true)
            imeOptions = EditorInfo.IME_ACTION_GO
            setTextColor(Color.WHITE)
            setHintTextColor(Color.GRAY)
            hint = "Enter URL or http://127.0.0.1:3000"
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO) {
                    navigate(text.toString())
                    true
                } else false
            }
        }
        val desktopBtn = Button(this).apply {
            text = "Desktop"
            setOnClickListener { finish() }
        }

        bar.addView(backBtn)
        bar.addView(fwdBtn)
        bar.addView(reloadBtn)
        bar.addView(urlBar, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        bar.addView(desktopBtn)

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            @Suppress("DEPRECATION")
            settings.allowUniversalAccessFromFileURLs = false

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest
                ): Boolean {
                    val target = request.url.toString()
                    if (!firewall.isAllowed(target)) {
                        Toast.makeText(this@BrowserActivity, "Blocked by SpaceOS firewall", Toast.LENGTH_SHORT).show()
                        return true
                    }
                    urlBar.setText(target)
                    return false
                }

                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    val target = request.url.toString()
                    if (!firewall.isAllowed(target)) {
                        return WebResourceResponse(
                            "text/plain",
                            "UTF-8",
                            403,
                            "Forbidden",
                            emptyMap(),
                            ByteArrayInputStream("Blocked by SpaceOS LoopbackFirewall".toByteArray())
                        )
                    }
                    return null
                }
            }
        }

        root.addView(bar, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        root.addView(webView, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(root)

        val initial = intent.getStringExtra(EXTRA_URL) ?: "https://duckduckgo.com"
        navigate(initial)
    }

    private fun navigate(raw: String) {
        val candidate = raw.trim()
        val url = if (candidate.startsWith("http://") || candidate.startsWith("https://")) {
            candidate
        } else {
            "https://$candidate"
        }
        if (!firewall.isAllowed(url)) {
            Toast.makeText(this, "Blocked by SpaceOS firewall: $url", Toast.LENGTH_SHORT).show()
            return
        }
        urlBar.setText(url)
        webView.loadUrl(url)
    }

    companion object {
        const val EXTRA_URL = "url"
        const val EXTRA_DAEMON_PORT = "daemon_port"
        const val EXTRA_ALLOWED_PORTS = "allowed_ports"
    }
}
