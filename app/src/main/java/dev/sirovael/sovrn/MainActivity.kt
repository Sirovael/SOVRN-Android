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
import android.net.ConnectivityManager
import android.net.Network
import android.provider.MediaStore
import android.view.HapticFeedbackConstants
import android.view.View
import android.webkit.ValueCallback
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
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
    private var screen = "full"
    private var barColor = Color.parseColor("#0d0d12")
    private var insetCss = ""
    private var pickCb: ValueCallback<Array<Uri>>? = null
    private val PICK = 7
    private val SAVE = 8
    private val FILES = 9
    private var saveText: String? = null
    private var startPage = ""
    private var netCb: ConnectivityManager.NetworkCallback? = null
    private var lastCrash = 0L

    /**
     * Fullscreen: the page is drawn behind the status bar, the navigation bar and the camera cutout,
     * and the bars are hidden (a swipe from the edge shows them for a moment).
     * The page gets the space it must keep clear (the cutout, or bars that stay) as --sat and --sab.
     */
    @Suppress("DEPRECATION")
    private fun applyScreen() {
        val hideStatus = screen != "off"
        val hideNav = screen == "full"
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            window.attributes = window.attributes.apply { layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS }
            val c = window.insetsController
            if (c != null) {
                c.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                if (hideStatus) c.hide(WindowInsets.Type.statusBars()) else c.show(WindowInsets.Type.statusBars())
                if (hideNav) c.hide(WindowInsets.Type.navigationBars()) else c.show(WindowInsets.Type.navigationBars())
            }
        } else {
            var f = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            if (hideStatus) f = f or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            if (hideNav) f = f or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            window.decorView.systemUiVisibility = f
        }
        val clear = if (screen == "off") barColor else Color.TRANSPARENT
        window.statusBarColor = clear
        window.navigationBarColor = clear
        if (Build.VERSION.SDK_INT >= 29) { window.isNavigationBarContrastEnforced = false; window.isStatusBarContrastEnforced = false }
        web.requestApplyInsets()
    }

    /** Sends the space to keep clear at the top and bottom to the page, in CSS pixels. */
    @Suppress("DEPRECATION")
    private fun sendInsets(i: WindowInsets) {
        val d = resources.displayMetrics.density
        var top: Int; var bottom: Int
        if (Build.VERSION.SDK_INT >= 30) {
            // bars that are showing for good, plus the camera cutout; bars hidden by fullscreen do not count
            val cut = i.getInsets(WindowInsets.Type.displayCutout())
            val st = if (screen == "off") i.getInsets(WindowInsets.Type.statusBars()).top else 0
            val nb = if (screen == "full") 0 else i.getInsets(WindowInsets.Type.navigationBars()).bottom
            top = maxOf(cut.top, st); bottom = maxOf(cut.bottom, nb)
        } else {
            top = if (screen == "off") i.systemWindowInsetTop else (if (Build.VERSION.SDK_INT >= 28) i.displayCutout?.safeInsetTop ?: 0 else 0)
            bottom = if (screen == "full") 0 else i.systemWindowInsetBottom
        }
        insetCss = "(function(e){if(!e)return;e.style.setProperty('--sat','${(top / d).toInt()}px');e.style.setProperty('--sab','${(bottom / d).toInt()}px')})(document.documentElement)"
        web.evaluateJavascript(insetCss, null)
    }

    companion object {
        /** The open activity, so the playback notification can reach the player. */
        @Volatile var current: MainActivity? = null
        private const val PAGE = "file:///android_asset/index.html"
    }

    /** Runs a player command ("toggle", "play", "pause", "next", "prev", "seek:<ms>") inside the page. */
    fun command(cmd: String) {
        runOnUiThread { web.evaluateJavascript("window.__sovrnCmd&&window.__sovrnCmd('$cmd')", null) }
    }

    private fun js(code: String) = runOnUiThread { web.evaluateJavascript(code, null) }

    fun updateFailed(msg: String) = js("window.__sovrnEmit&&window.__sovrnEmit('upd-fail'," + JSONObject.quote(msg) + ")")

    private fun isOnline() = getSystemService(ConnectivityManager::class.java).activeNetwork != null

    /** Tells the page when the internet connection goes away or comes back. */
    private fun watchNetwork() {
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(n: Network) = net(true)
            override fun onLost(n: Network) = net(false)
        }
        try { getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(cb); netCb = cb } catch (_: Exception) {}
    }

    private fun sendFiles() = Thread {
        val r = try { Local.list().toString() } catch (_: Exception) { "null" }
        js("window.__sovrnFiles&&window.__sovrnFiles($r)")
    }.start()

    override fun onRequestPermissionsResult(req: Int, names: Array<out String>, r: IntArray) {
        super.onRequestPermissionsResult(req, names, r)
        if (req == FILES) { if (r.firstOrNull() == PackageManager.PERMISSION_GRANTED) sendFiles() else js("window.__sovrnFiles&&window.__sovrnFiles(null)") }
    }

    /** Opens what SOVRN keeps on the phone. Nothing here waits for the internet. */
    private fun openStore() {
        val c = applicationContext
        Songs.start(java.io.File(c.cacheDir, "songs"), java.io.File(c.noBackupFilesDir, "downloads"))
        Kept.start(java.io.File(c.noBackupFilesDir, "lyrics"), java.io.File(c.noBackupFilesDir, "copies"))
        Local.start(c)
        Resolver.start(java.io.File(c.cacheDir, "links.json"))
        Downloads.changed = { js("window.__sovrnDl&&window.__sovrnDl()") }
        Thread { Downloads.start(c); Songs.trim() }.start()
        // YouTube's player code is needed for the first song: get it while the page is still being drawn
        Thread { try { Resolver.warmUp() } catch (_: Throwable) {} }.apply { priority = Thread.MIN_PRIORITY }.start()
    }

    private fun net(on: Boolean) = runOnUiThread { web.setNetworkAvailable(on); web.evaluateJavascript("window.__sovrnNet&&window.__sovrnNet($on)", null) }.also { if (on) Thread { Downloads.go() }.start() }

    inner class Bridge {
        /** True when this version was installed over an older one (false on a first install). */
        @JavascriptInterface
        fun updated(): Boolean = packageManager.getPackageInfo(packageName, 0).let { it.lastUpdateTime > it.firstInstallTime }

        @JavascriptInterface
        fun online(): Boolean = isOnline()

        /** The page asked for by an app shortcut ("search" or "library"), once. */
        @JavascriptInterface
        fun startPage(): String = startPage.also { startPage = "" }

        /** A light tap; Android ignores it when the user has touch vibration turned off. */
        @JavascriptInterface
        fun haptic() { runOnUiThread { web.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) } }

        /** Keeps the screen on (used while lyrics are open). */
        @JavascriptInterface
        fun awake(on: Boolean) {
            runOnUiThread { if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
        }

        @JavascriptInterface
        fun share(title: String, url: String) {
            val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, title)
                .putExtra(Intent.EXTRA_TEXT, if (url.startsWith("http")) "$title\n$url" else title)
            runOnUiThread { try { startActivity(Intent.createChooser(i, "Share song")) } catch (_: Exception) {} }
        }

        /** Library backup: asks where to save the file, then writes it. */
        @JavascriptInterface
        fun saveFile(name: String, text: String) = saveAs(name, text, "application/json")

        @JavascriptInterface
        fun saveAs(name: String, text: String, type: String) {
            val i = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name)
            runOnUiThread {
                saveText = text
                @Suppress("DEPRECATION")
                try { startActivityForResult(i, SAVE) } catch (_: Exception) { saveText = null; js("window.__sovrnSavedFile&&window.__sovrnSavedFile(false)") }
            }
        }

        /** Accounts: runs one command (see Account.kt) and hands the answer to window.__acct as text. */
        @JavascriptInterface
        fun acct(id: Int, what: String, args: String) {
            Account.of(this@MainActivity).command(what, args) { r -> js("window.__acct&&window.__acct($id," + JSONObject.quote(r) + ")") }
        }

        /** Keeps the library that is on the phone before another person's account is loaded. */
        @JavascriptInterface
        fun backupPerson(text: String): Boolean = Account.of(this@MainActivity).keepOld(text)

        /** Is there such a library? */
        @JavascriptInterface
        fun hasOld(): Boolean = Account.of(this@MainActivity).newestOld() != null

        // ---------- downloads (Downloads.kt) ----------
        @JavascriptInterface fun downloads(): String = Downloads.state()
        @JavascriptInterface fun download(songs: String): Int = Downloads.add(songs)
        @JavascriptInterface fun undownload(urls: String) = Downloads.remove(urls)
        @JavascriptInterface fun downloadStop() = Downloads.cancel()
        @JavascriptInterface fun downloadRetry() = Downloads.retry()
        @JavascriptInterface fun downloadWifi(on: Boolean) = Downloads.onlyWifi(on)

        /** The song that comes next: its start is loaded now. */
        @JavascriptInterface fun ahead(url: String) = Resolver.ahead(url)

        /** Saved links and the songs that were kept because they were played (not the downloads). */
        @JavascriptInterface fun links(): Int = Resolver.known()
        @JavascriptInterface fun forget() { Resolver.forgetAll(); Thread { Songs.trim(0); Downloads.changed?.invoke() }.start() }

        // ---------- one copy of the library a day ----------
        @JavascriptInterface fun copyDaily(text: String) = Kept.daily(text)
        @JavascriptInterface fun copies(): String = org.json.JSONArray(Kept.names()).toString()
        @JavascriptInterface fun copyRead(name: String): String = Kept.read(name)

        /** The user's own background picture (JPEG as Base64); empty text removes it. */
        @JavascriptInterface
        fun backdrop(b64: String): Boolean = try {
            val f = java.io.File(filesDir, "backdrop.jpg")
            if (b64.isEmpty()) f.delete() else f.writeBytes(Base64.decode(b64, Base64.DEFAULT))
            true
        } catch (_: Exception) { false }

        /** Music files on the phone: the answer goes to window.__sovrnFiles as a list, or null when Android was told not to allow it. */
        @JavascriptInterface
        fun files() {
            val p = if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_AUDIO else Manifest.permission.READ_EXTERNAL_STORAGE
            if (checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) sendFiles() else runOnUiThread { requestPermissions(arrayOf(p), FILES) }
        }

        /** Saves it as a file that "Library backup, Load" can read. */
        @JavascriptInterface
        fun saveOld() { Account.of(this@MainActivity).newestOld()?.let { saveFile(it.first, it.second) } }

        /** The colours Android made from the wallpaper (Android 12 and newer), or "null". */
        @JavascriptInterface
        fun palette(): String {
            if (Build.VERSION.SDK_INT < 31) return "null"
            fun c(id: Int) = String.format("#%06x", getColor(id) and 0xffffff)
            return JSONObject().put("a", c(android.R.color.system_accent1_200)).put("b", c(android.R.color.system_accent2_200)).put("c", c(android.R.color.system_accent3_200))
                .put("n1", c(android.R.color.system_neutral1_100)).put("v2", c(android.R.color.system_neutral2_200)).put("v4", c(android.R.color.system_neutral2_400))
                .put("n8", c(android.R.color.system_neutral1_800)).put("n9", c(android.R.color.system_neutral1_900)).toString()
        }

        /** Where the song is, for the progress bar on the lock screen. */
        @JavascriptInterface
        fun mediaPos(pos: Double, dur: Double, rate: Double) {
            PlaybackService.instance?.let { svc -> Handler(Looper.getMainLooper()).post { svc.position(pos.toLong(), dur.toLong(), rate.toFloat()) } }
        }

        /** Downloads and installs a new version from the SOVRN-Android GitHub releases. */
        @JavascriptInterface
        fun update(url: String) {
            Updater.start(this@MainActivity, url,
                { p -> js("window.__sovrnEmit&&window.__sovrnEmit('upd-prog','p',$p)") },
                { err -> if (err == null) js("window.__sovrnEmit&&window.__sovrnEmit('upd-prog','done')") else updateFailed(err) })
        }

        /** Tints the system bars to match the page background (seen only when they are not hidden). */
        @JavascriptInterface
        fun bars(color: String) {
            val c = try { Color.parseColor(color) } catch (_: Exception) { return }
            barColor = c
            runOnUiThread { if (screen == "off") { window.statusBarColor = c; window.navigationBarColor = c } }
        }

        /** Screen mode from Settings > Customize: "full" (no status or navigation bar), "status" (no status bar) or "off". */
        @JavascriptInterface
        fun fullscreen(mode: String) {
            if (mode != "full" && mode != "status" && mode != "off") return
            getSharedPreferences("sovrn", MODE_PRIVATE).edit().putString("screen", mode).apply()
            runOnUiThread { screen = mode; applyScreen() }
        }

        @JavascriptInterface
        fun http(id: Int, method: String, url: String, headers: String, body: String) {
            Thread {
                var status = 0
                var out = ByteArray(0)
                var type = ""
                Kept.get(method, url)?.let { status = 200; out = it; type = "application/json" }
                if (status == 0) try {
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
                    out = s?.use { it.readBytes() } ?: ByteArray(0)
                    if (status == 200) Kept.put(method, url, out)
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

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        current = this
        screen = getSharedPreferences("sovrn", MODE_PRIVATE).getString("screen", "full") ?: "full"
        if (Build.VERSION.SDK_INT >= 28) window.attributes = window.attributes.apply { layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)

        // First start after an update: drop everything the old version left in the page cache and load the new page from scratch.
        val prefs = getSharedPreferences("sovrn", MODE_PRIVATE)
        val code = packageManager.getPackageInfo(packageName, 0).lastUpdateTime
        val fresh = prefs.getLong("installed", 0L) != code
        if (fresh) prefs.edit().putLong("installed", code).apply()
        getSystemService(android.app.NotificationManager::class.java).cancel(UpdatedReceiver.NOTE)
        takeShortcut(intent)

        openStore()
        makeWeb()
        if (fresh) web.clearCache(true)
        if (b != null && !fresh) web.restoreState(b) else web.loadUrl(PAGE)
        watchNetwork()
    }

    /** Remembers which page an app shortcut asked for. */
    private fun takeShortcut(i: Intent?) { startPage = i?.getStringExtra("go")?.takeIf { it == "search" || it == "library" } ?: "" }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        takeShortcut(i)
        if (startPage.isNotEmpty()) { js("window.__sovrnGo&&window.__sovrnGo('$startPage')"); startPage = "" }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun makeWeb() {
        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#0d0d12"))
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.setOnApplyWindowInsetsListener { v, i -> sendInsets(i); v.onApplyWindowInsets(i) }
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
        web.webChromeClient = object : WebChromeClient() {
            /** <input type="file"> (playlist photo): opens the phone's photo picker and hands the photo to the page. */
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                pickCb?.onReceiveValue(null)
                pickCb = cb
                val images = p.acceptTypes.any { it.startsWith("image") }
                val i = if (images && Build.VERSION.SDK_INT >= 33) Intent(MediaStore.ACTION_PICK_IMAGES)
                        else if (images) Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                        else p.createIntent()
                return try { startActivityForResult(i, PICK); true } catch (_: Exception) {
                    try { startActivityForResult(p.createIntent(), PICK); true } catch (_: Exception) { pickCb = null; cb.onReceiveValue(null); true }
                }
            }
        }
        web.webViewClient = object : WebViewClient() {
            /** The page's process died (Android was short of memory, or it crashed): start a new page instead of closing the app. */
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean {
                val now = System.currentTimeMillis()
                stopService(Intent(this@MainActivity, PlaybackService::class.java))
                (v.parent as? android.view.ViewGroup)?.removeView(v)
                v.destroy()
                makeWeb()
                // twice within ten seconds means a new page does not help: leave it blank and close
                if (now - lastCrash < 10_000) finish() else web.loadUrl(PAGE)
                lastCrash = now
                return true
            }
            override fun onPageFinished(v: WebView, url: String) {
                if (insetCss.isNotEmpty()) v.evaluateJavascript(insetCss, null)
            }
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = Resolver.intercept(r) ?: super.shouldInterceptRequest(v, r)
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                val u = r.url.toString()
                if (u.startsWith("file:///android_asset/")) return false
                try { startActivity(Intent(Intent.ACTION_VIEW, r.url)) } catch (_: Exception) {}
                return true
            }
        }
        setContentView(web)
        applyScreen()
    }

    // the bars come back after dialogs and app switches; hide them again
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) applyScreen()
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(req: Int, res: Int, data: Intent?) {
        if (req == PICK) {
            val uri = if (res == RESULT_OK) data?.data else null
            pickCb?.onReceiveValue(if (uri != null) arrayOf(uri) else null)
            pickCb = null
            return
        }
        if (req == SAVE) {
            val uri = if (res == RESULT_OK) data?.data else null
            val text = saveText; saveText = null
            if (uri == null) return // the user backed out
            Thread {
                val ok = try { contentResolver.openOutputStream(uri, "wt")!!.use { it.write(text!!.toByteArray()) }; true } catch (_: Exception) { false }
                js("window.__sovrnSavedFile&&window.__sovrnSavedFile($ok)")
            }.start()
            return
        }
        super.onActivityResult(req, res, data)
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
        Downloads.changed = null
        netCb?.let { try { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(it) } catch (_: Exception) {} }
        stopService(Intent(this, PlaybackService::class.java))
        web.destroy()
        super.onDestroy()
    }
}
