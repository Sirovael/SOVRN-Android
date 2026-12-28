package dev.sirovael.sovrn

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.IBinder
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/**
 * Songs the user downloaded. They are kept inside the app: other apps cannot see them, and they go when SOVRN is uninstalled.
 * Two songs load at a time. What is not finished goes on by itself when the app starts again or the internet comes back.
 */
object Downloads {
    private const val WORKERS = 2
    private var app: Context? = null
    private var file = File("build/downloads.json")
    private val songs = LinkedHashMap<String, JSONObject>() // finished ones have "done"
    private val now = HashMap<String, Int>() // what loads at the moment, in percent
    private val pool = Executors.newCachedThreadPool { Thread(it, "download").apply { isDaemon = true; priority = Thread.MIN_PRIORITY } }
    private var active = 0
    private var told = 0L
    /** Only over Wi-Fi (or another connection that does not cost anything). */
    @Volatile var wifi = true; private set
    /** Tells the page that something changed. */
    @Volatile var changed: (() -> Unit)? = null

    fun start(c: Context) {
        app = c.applicationContext
        file = File(c.noBackupFilesDir, "downloads.json")
        wifi = c.getSharedPreferences("sovrn", Context.MODE_PRIVATE).getBoolean("dlWifi", true)
        synchronized(this) {
            if (songs.isEmpty()) try { val a = JSONArray(file.readText()); for (i in 0 until a.length()) a.getJSONObject(i).let { songs[it.getString("url")] = it } } catch (_: Exception) {}
        }
        Covers.start(File(c.noBackupFilesDir, "covers"))
        go()
    }

    private fun save() = synchronized(this) {
        try { val t = File(file.path + ".tmp"); t.writeText(JSONArray(songs.values).toString()); t.renameTo(file); Unit } catch (_: Exception) {}
    }

    val idle get() = synchronized(this) { active == 0 }

    private fun tell(always: Boolean = true) {
        val t = System.currentTimeMillis()
        if (!always && t - told < 300) return
        told = t
        changed?.invoke()
        DownloadService.instance?.show()
    }

    /** May songs load now? "" means yes, otherwise what they wait for. */
    fun waits(): String {
        val cm = app?.getSystemService(ConnectivityManager::class.java) ?: return ""
        val c = cm.getNetworkCapabilities(cm.activeNetwork) ?: return "net"
        return if (wifi && !c.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)) "wifi" else ""
    }

    fun onlyWifi(on: Boolean) {
        wifi = on
        app?.getSharedPreferences("sovrn", Context.MODE_PRIVATE)?.edit()?.putBoolean("dlWifi", on)?.apply()
        go(); tell()
    }

    /** Adds songs from the page: a list of {url, title, artist, thumb, source, album, duration}. */
    fun add(list: String): Int {
        var n = 0
        val a = JSONArray(list)
        synchronized(this) {
            for (i in 0 until a.length()) {
                val x = a.getJSONObject(i); val u = x.optString("url")
                if (!u.startsWith("http")) continue
                val old = songs[u]
                if (old != null) { if (old.has("bad")) { old.remove("bad"); n++ }; continue }
                val o = JSONObject().put("at", System.currentTimeMillis())
                for (k in listOf("url", "title", "artist", "thumb", "source", "album", "duration")) if (x.has(k)) o.put(k, x.get(k))
                songs[u] = o; n++
            }
        }
        if (n > 0) { save(); go(); tell() }
        return n
    }

    fun remove(list: String) {
        val a = JSONArray(list)
        synchronized(this) { for (i in 0 until a.length()) { val u = a.getString(i); if (songs.remove(u) != null) Songs.remove(u) } }
        save()
        Covers.only(synchronized(this) { songs.values.map { it.optString("thumb") } })
        tell()
    }

    /** Takes everything that is not finished off the list. */
    fun cancel() = remove(JSONArray(synchronized(this) { songs.values.filter { !it.has("done") }.map { it.getString("url") } }).toString())

    /** Tries the ones again that did not work. */
    fun retry() { synchronized(this) { songs.values.forEach { it.remove("bad") } }; save(); go(); tell() }

    /** Everything the page needs: the songs, what loads, what it waits for and the space it takes. */
    fun state(): String = synchronized(this) {
        JSONObject().put("songs", JSONArray(songs.values)).put("now", JSONObject(now as Map<*, *>)).put("waits", if (left() > 0) waits() else "").put("wifi", wifi)
            .put("size", Songs.downloaded()).put("cache", Songs.cached()).put("free", app?.noBackupFilesDir?.usableSpace ?: 0L).toString()
    }

    private fun left() = songs.values.count { !it.has("done") && !it.has("bad") }

    /** How far the list is: finished since the start of this run, all of this run, and the name of a song that loads. */
    fun progress(): Triple<Int, Int, String> = synchronized(this) {
        Triple(left(), now.values.sum() / maxOf(1, now.size), now.keys.firstOrNull()?.let { songs[it]?.optString("title") } ?: "")
    }

    /** Starts loading, if there is something to load and the connection allows it. */
    fun go() {
        val start = synchronized(this) {
            if (left() == 0 || waits() != "") 0
            else (minOf(WORKERS, left()) - active).coerceAtLeast(0).also { active += it }
        }
        if (start > 0) app?.let { DownloadService.start(it) }
        repeat(start) { pool.execute(::work) }
    }

    private fun work() {
        try {
            while (true) {
                if (waits() != "") break
                val x = synchronized(this) { songs.values.firstOrNull { !it.has("done") && !it.has("bad") && it.getString("url") !in now }?.also { now[it.getString("url")] = 0 } } ?: break
                val u = x.getString("url")
                val ok = try { load(u, x) } catch (_: Exception) { false }
                val gone = synchronized(this) { now.remove(u); u !in songs }
                if (gone) { Songs.remove(u); continue }
                if (!ok) {
                    if (waits() != "") break // the connection went away: the song stays on the list
                    val n = synchronized(this) { x.optInt("tries") + 1 }
                    synchronized(this) { x.put("tries", n); if (n >= 3) { x.remove("tries"); x.put("bad", 1) } }
                    if (n < 3) Thread.sleep(1200L * n)
                }
                save(); tell()
            }
        } finally {
            val last = synchronized(this) { --active == 0 }
            if (last) { DownloadService.stop(); tell() }
        }
    }

    private fun load(u: String, x: JSONObject): Boolean {
        val f = Songs.keep(u)
        if (!f.complete) {
            val net = Resolver.Net(u)
            if (!net.known(f)) return false // a site that does not say how big the song is
            val done = f.fill(net::open) { here ->
                val p = (here * 100 / maxOf(1, f.size)).toInt()
                val go = synchronized(this) { if (now[u] != null && now[u] != p) now[u] = p; u in songs }
                tell(false)
                go && waits() != "wifi"
            }
            if (!done || !f.complete) return false
        }
        f.save()
        try { Covers.keep(x.optString("thumb")) } catch (_: Exception) {}
        synchronized(this) { if (u !in songs) return false; x.put("done", 1).put("size", f.size); if (x.optLong("duration") <= 0 && f.seconds > 0) x.put("duration", f.seconds); x.remove("tries") }
        return true
    }
}

/** Keeps SOVRN alive while songs load with the screen off, and shows how far they are. */
class DownloadService : Service() {
    private var shown = 0L

    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        instance = this
        if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel(CH, "Downloads", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        if (Build.VERSION.SDK_INT >= 29) startForeground(ID, note(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else startForeground(ID, note())
        if (i?.getStringExtra("cmd") == "cancel") Thread { Downloads.cancel() }.start()
        if (Downloads.idle) { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf() } // everything was done before this service was up
        return START_NOT_STICKY
    }

    private fun note(): Notification {
        val (left, percent, title) = Downloads.progress()
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 9, Intent(this, DownloadService::class.java).putExtra("cmd", "cancel"), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CH) else @Suppress("DEPRECATION") Notification.Builder(this)
        return b.setSmallIcon(android.R.drawable.stat_sys_download).setContentTitle(if (left == 1) "Downloading 1 song" else "Downloading $left songs").setContentText(title)
            .setProgress(100, percent, percent == 0).setOnlyAlertOnce(true).setOngoing(true).setContentIntent(open)
            .addAction(Notification.Action.Builder(null as android.graphics.drawable.Icon?, "Cancel", stop).build()).build()
    }

    fun show() {
        val t = System.currentTimeMillis()
        if (t - shown < 900) return
        shown = t
        try { getSystemService(NotificationManager::class.java).notify(ID, note()) } catch (_: Exception) {}
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        try { getSystemService(NotificationManager::class.java).cancel(ID) } catch (_: Exception) {}
        super.onDestroy()
    }

    companion object {
        const val CH = "downloads"
        const val ID = 3
        @Volatile var instance: DownloadService? = null

        /** From the background Android may say no. Then the songs load only as long as the app lives. */
        fun start(c: Context) { if (instance == null) try { val i = Intent(c, DownloadService::class.java); if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i) else c.startService(i) } catch (_: Exception) {} }
        fun stop() { instance?.let { s -> android.os.Handler(android.os.Looper.getMainLooper()).post { s.stopForeground(STOP_FOREGROUND_REMOVE); s.stopSelf() } } }
    }
}
