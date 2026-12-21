package dev.sirovael.sovrn

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : Activity() {
    lateinit var web: WebView

    companion object {
        /** The open activity, so the playback notification can reach the player. */
        @Volatile var current: MainActivity? = null
    }

    /** Runs a player command ("toggle", "next", "prev") inside the page. */
    fun command(cmd: String) {
        runOnUiThread { web.evaluateJavascript("window.__sovrnCmd&&window.__sovrnCmd('$cmd')", null) }
    }

    private fun js(code: String) = runOnUiThread { web.evaluateJavascript(code, null) }

    fun updateFailed(msg: String) = js("window.__sovrnEmit&&window.__sovrnEmit('upd-fail'," + JSONObject.quote(msg) + ")")

    inner class Bridge {
        /** Downloads and installs a new version from the SOVRN-Android GitHub releases. */
        @JavascriptInterface
        fun update(url: String) {
            Updater.start(this@MainActivity, url,
                { p -> js("window.__sovrnEmit&&window.__sovrnEmit('upd-prog','p',$p)") },
                { err -> if (err == null) js("window.__sovrnEmit&&window.__sovrnEmit('upd-prog','done')") else updateFailed(err) })
        }

        /** Tints the system bars to match the page background. */
        @JavascriptInterface
        fun bars(color: String) {
            val c = try { Color.parseColor(color) } catch (_: Exception) { return }
            runOnUiThread { window.statusBarColor = c; window.navigationBarColor = c }
        }

        @JavascriptInterface
        fun http(id: Int, method: String, url: String, headers: String, body: String) {
            Thread {
                var status = 0
                var out = ByteArray(0)
                var type = ""
                try {
                    val c = URL(url).openConnection() as HttpURLConnection
                    c.requestMethod = method
                    c.connectTimeout = 10000
                    c.readTimeout = 15000
                    c.instanceFollowRedirects = true
                    val h = JSONObject(headers)
                    for (k in h.keys()) c.setRequestProperty(k, h.getString(k))
                    if (body.isNotEmpty()) {
                        c.doOutput = true
                        c.outputStream.use { it.write(body.toByteArray()) }
                    }
                    status = c.responseCode
                    type = c.contentType ?: ""
                    val s = if (status >= 400) c.errorStream else c.inputStream
                    out = s?.readBytes() ?: ByteArray(0)
                } catch (e: Exception) { status = 0 }
                val b64 = Base64.encodeToString(out, Base64.NO_WRAP)
                val t = JSONObject.quote(type)
                runOnUiThread { web.evaluateJavascript("window.__nat($id,$status,'$b64',$t)", null) }
            }.start()
        }

        @JavascriptInterface
        fun version(): String = packageManager.getPackageInfo(packageName, 0).versionName ?: "0"

        @JavascriptInterface
        fun open(url: String) {
            if (!url.startsWith("https://") && !url.startsWith("http://")) return
            runOnUiThread { try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (_: Exception) {} }
        }

        /** Called by the page whenever the song or play state changes. */
        @JavascriptInterface
        fun media(title: String, artist: String, thumb: String, playing: Boolean) {
            PlaybackService.instance?.let { svc -> Handler(Looper.getMainLooper()).post { svc.set(title, artist, thumb, playing) }; return }
            if (!playing) return
            val i = Intent(this@MainActivity, PlaybackService::class.java)
                .putExtra("title", title).putExtra("artist", artist).putExtra("thumb", thumb).putExtra("playing", playing)
            try {
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(i) else startService(i)
            } catch (_: Exception) {}
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        current = this
        window.statusBarColor = Color.parseColor("#0d0d12")
        window.navigationBarColor = Color.parseColor("#0d0d12")
        if (Build.VERSION.SDK_INT >= 28) window.attributes.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)

        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#0d0d12"))
        web.overScrollMode = View.OVER_SCROLL_NEVER
        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.mediaPlaybackRequiresUserGesture = false
        s.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        s.allowFileAccess = true
        s.useWideViewPort = true
        s.loadWithOverviewMode = true
        s.textZoom = 100
        web.addJavascriptInterface(Bridge(), "Native")
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = Resolver.intercept(r) ?: super.shouldInterceptRequest(v, r)
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                val u = r.url.toString()
                if (u.startsWith("file:///android_asset/")) return false
                try { startActivity(Intent(Intent.ACTION_VIEW, r.url)) } catch (_: Exception) {}
                return true
            }
        }
        setContentView(web)
        if (b != null) web.restoreState(b) else web.loadUrl("file:///android_asset/index.html")
    }

    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); web.saveState(out) }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        // Let the page close its own pop-ups and pages first; if it has nothing to close, go to the background.
        web.evaluateJavascript("window.__sovrnBack?window.__sovrnBack():false") { r ->
            if (r != "true") moveTaskToBack(true)
        }
    }

    override fun onDestroy() {
        if (current === this) current = null
        stopService(Intent(this, PlaybackService::class.java))
        web.destroy()
        super.onDestroy()
    }
}
