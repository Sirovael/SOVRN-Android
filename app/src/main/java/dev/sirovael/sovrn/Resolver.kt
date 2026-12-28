package dev.sirovael.sovrn

import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import org.json.JSONObject
import org.schabi.newpipe.extractor.MediaFormat
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.services.youtube.YoutubeJavaScriptPlayerManager
import org.schabi.newpipe.extractor.stream.AudioStream
import org.schabi.newpipe.extractor.stream.DeliveryMethod
import org.schabi.newpipe.extractor.stream.StreamInfo
import java.io.File
import java.io.FilterInputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.FutureTask
import java.util.concurrent.LinkedBlockingDeque
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit

/** Finds the audio behind a song's page and hands songs to the player. Each song is looked up once, however many ask for it. */
object Resolver {
    private const val UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0"

    /** A resolved stream: its URL, length in seconds, whether it is an HLS playlist, and for a song that playlist as one file. */
    data class Stream(val url: String, val duration: Long, val hls: Boolean = false, val at: Long = System.currentTimeMillis(), val joined: Joined? = null, val type: String = "audio/mp4")

    /** Links say themselves until when they work (YouTube: about six hours). Others are looked up again after three hours. */
    private fun fresh(s: Stream?): Boolean {
        if (s == null) return false
        val end = Regex("[?&]expire=(\\d+)").find(s.url)?.groupValues?.get(1)?.toLongOrNull()
        val now = System.currentTimeMillis()
        return if (end != null) now < end * 1000 - 15 * 60_000L else now - s.at < 3 * 3600_000L
    }

    private val cache = HashMap<String, Stream>()
    private val vcache = HashMap<String, Stream>()

    /** The page adds `fresh=<number>` when a song failed: each new number forgets the saved link once. */
    private val freshSeen = HashMap<String, String>()

    init { NewPipe.init(NpDownloader) }

    fun ready() {}

    fun warmUp() { YoutubeJavaScriptPlayerManager.getSignatureTimestamp("") }

    // ---------- links are kept between starts ----------
    private var links: File? = null
    private val writer = Executors.newSingleThreadScheduledExecutor { Thread(it, "links").apply { isDaemon = true; priority = Thread.MIN_PRIORITY } }
    private var writing = false

    fun start(file: File) {
        links = file
        try {
            val j = JSONObject(file.readText())
            synchronized(cache) { for (u in j.keys()) j.getJSONObject(u).let { o -> Stream(o.getString("url"), o.getLong("s"), at = o.getLong("at"), type = o.getString("type")).takeIf(::fresh)?.let { cache.putIfAbsent(u, it) } } }
        } catch (_: Exception) {}
    }

    private fun keepLinks() {
        val f = links ?: return
        synchronized(cache) { if (writing) return; writing = true }
        writer.schedule({
            val j = JSONObject()
            synchronized(cache) {
                writing = false
                // playlists (HLS) are left out: their pieces would have to be read again anyway
                cache.entries.filter { fresh(it.value) && !it.value.hls }.sortedByDescending { it.value.at }.take(400).forEach { (u, s) -> j.put(u, JSONObject().put("url", s.url).put("s", s.duration).put("at", s.at).put("type", s.type)) }
            }
            try { val t = File(f.path + ".tmp"); t.writeText(j.toString()); t.renameTo(f) } catch (_: Exception) {}
        }, 2, TimeUnit.SECONDS)
    }

    private fun forget(u: String) { synchronized(cache) { cache.remove(u) }; keepLinks() }
    fun forgetAll(): Int = synchronized(cache) { cache.size.also { cache.clear() } }.also { keepLinks() }
    fun known() = synchronized(cache) { cache.values.count(::fresh) }

    private fun service(u: String) = if (u.contains("soundcloud.com")) ServiceList.SoundCloud else ServiceList.YouTube

    /** Video for the video player: a muxed file if YouTube offers one, otherwise its HLS playlist. */
    fun video(u: String): Stream? {
        synchronized(vcache) { vcache[u]?.takeIf(::fresh)?.let { return it } }
        val info = StreamInfo.getInfo(ServiceList.YouTube, u)
        val muxed = info.videoStreams.filter { it.isUrl && it.content.isNotEmpty() && it.deliveryMethod == DeliveryMethod.PROGRESSIVE_HTTP }
            .maxByOrNull { it.resolution.substringBefore("p").toIntOrNull() ?: 0 }
        val r = when {
            muxed != null -> Stream(muxed.content, info.duration)
            info.hlsUrl.isNotEmpty() -> Stream(info.hlsUrl, info.duration, true)
            else -> return null
        }
        synchronized(vcache) { vcache[u] = r }
        return r
    }

    // ---------- looking up a song ----------
    private val running = HashMap<String, FutureTask<Stream?>>()

    /** The stream of a song. Who asks while it is being looked up waits for the same answer. */
    fun resolve(u: String): Stream? {
        var mine = false
        val task = synchronized(running) {
            synchronized(cache) { cache[u]?.takeIf(::fresh) }?.let { return it }
            running[u] ?: FutureTask { look(u) }.also { running[u] = it; mine = true }
        }
        if (mine) try { task.run() } finally { synchronized(running) { running.remove(u) } }
        return try { task.get() } catch (e: ExecutionException) { throw e.cause ?: e }
    }

    private fun look(u: String): Stream? {
        val known = u.contains("youtube.com/") || u.contains("youtu.be/") || u.contains("soundcloud.com/")
        if (!known) return if (u.startsWith("http")) Stream(u, 0L) else null
        // Only what a song needs: the full lookup also works out every video format, comments and similar videos.
        val page = service(u).getStreamExtractor(u)
        NpDownloader.songOnly.set(true)
        try { page.fetchPage() } finally { NpDownloader.songOnly.remove() }
        val audio = page.audioStreams.filter { it.isUrl && it.content.isNotEmpty() }
        // Prefer a plain file over HLS, then m4a (plays everywhere), then the highest bitrate.
        val best = audio.maxWithOrNull(compareBy<AudioStream>(
            { it.deliveryMethod == DeliveryMethod.PROGRESSIVE_HTTP }, { it.format == MediaFormat.M4A }, { it.averageBitrate })) ?: return null
        val hls = best.deliveryMethod == DeliveryMethod.HLS
        val r = Stream(best.content, page.length, hls, joined = if (hls) Joined.load(best.content) else null, type = best.format?.mimeType ?: "audio/mp4")
        synchronized(cache) { cache[u] = r }
        keepLinks()
        return r
    }

    // ---------- songs that may be played soon ----------
    /**
     * Two at a time and with low priority, so they never slow down the song somebody waits for. The newest wish goes first,
     * and old ones (results of an earlier search) fall out: asking too often makes sites block the listener.
     */
    private val soon = ThreadPoolExecutor(2, 2, 20, TimeUnit.SECONDS, object : LinkedBlockingDeque<Runnable>() {
        override fun offer(e: Runnable): Boolean { val ok = super.offerFirst(e); while (size > 12) (pollLast() as? FutureTask<*>)?.cancel(false); return ok }
    }) { r -> Thread(r, "soon").apply { isDaemon = true; priority = Thread.MIN_PRIORITY } }.apply { allowCoreThreadTimeOut(true) }

    private fun later(u: String): Stream? {
        synchronized(running) { synchronized(cache) { cache[u]?.takeIf(::fresh) }?.let { return it }; running[u] }?.let { t -> return try { t.get() } catch (e: ExecutionException) { throw e.cause ?: e } }
        val task = FutureTask { resolve(u) }
        soon.execute(task)
        return task.get()
    }

    /** Gets the start of the next song onto the phone, so that it plays at once. */
    fun ahead(u: String) {
        if (u.startsWith("file:") || Songs.ready(u)) return
        soon.execute { try { val f = Songs.of(u); val n = Net(u); if (n.known(f)) f.fill(n::open, 256 * 1024) } catch (_: Exception) {} }
    }

    // ---------- the bytes of a song ----------
    /** A song in the net. A link that no longer works is replaced by a new one, at the same place in the song. */
    class Net(private val u: String) {
        private var st: Stream = resolve(u) ?: throw IOException("nothing to play")
        val seconds get() = st.duration
        private var size = st.joined?.size ?: Regex("[?&]clen=(\\d+)").find(st.url)?.groupValues?.get(1)?.toLongOrNull() ?: 0L
        private var first: HttpURLConnection? = null

        /** Tells [f] what the song is. False when the site does not say how big it is. */
        fun known(f: SongFile): Boolean {
            if (size <= 0) first = get(0).also { c -> size = total(c) }
            if (size <= 0) return false
            f.about(size, st.joined?.type ?: first?.contentType?.substringBefore(';')?.takeIf { it.startsWith("audio/") || it.startsWith("video/") } ?: st.type, st.duration)
            return true
        }

        /** The answer as it came, for a song of unknown size. */
        fun plain(): HttpURLConnection = first?.also { first = null } ?: get(0)

        private fun total(c: HttpURLConnection) = c.getHeaderField("Content-Range")?.substringAfter('/')?.toLongOrNull() ?: if (c.responseCode == 200) c.contentLengthLong else 0L

        private fun get(from: Long): HttpURLConnection {
            var tries = 0
            while (true) {
                val c = connect(st.url)
                c.setRequestProperty("Range", "bytes=$from-")
                val code = c.responseCode
                if (code == 206 || (code == 200 && from == 0L)) return c
                c.disconnect()
                if ((code != 403 && code != 404 && code != 410) || ++tries > 2) throw IOException("HTTP $code")
                forget(u)
                st = resolve(u) ?: throw IOException("nothing to play")
                if (st.joined != null) throw IOException("the song changed")
            }
        }

        fun open(from: Long): InputStream {
            st.joined?.let { return it.open(from, it.size - 1) }
            if (from > 0) { first?.disconnect(); first = null }
            val c = first?.also { first = null } ?: get(from)
            val n = total(c)
            if (n > 0 && size > 0 && n != size) { c.disconnect(); throw IOException("another recording") } // it cannot go on in the middle of this one
            return c.inputStream
        }
    }

    // ---------- answers for the page ----------
    private fun text(code: Int, body: String, cors: Map<String, String>, type: String = "text/plain") =
        WebResourceResponse(type, "utf-8", code, if (code < 400) "OK" else "Error", cors, body.byteInputStream())

    fun intercept(req: WebResourceRequest): WebResourceResponse? {
        val uri = req.url
        if (uri.host != "127.0.0.1" || uri.port != 47822) return if (req.method == "GET" && !req.isForMainFrame) Covers.answer(uri.toString()) else null
        val cors = mutableMapOf("Access-Control-Allow-Origin" to "*")
        if (uri.path == "/sc") return text(200, try { SC.search(uri.getQueryParameter("q") ?: "") } catch (e: Exception) { "[]" }, cors, "application/json")
        if (uri.path == "/art") return Local.art(uri.getQueryParameter("id") ?: "")?.let { WebResourceResponse("image/jpeg", null, 200, "OK", cors, it.inputStream()) } ?: text(404, "", cors)
        if (uri.path == "/backdrop") return try { WebResourceResponse("image/jpeg", null, 200, "OK", cors, File(Local.dir(), "backdrop.jpg").inputStream()) } catch (e: Exception) { text(404, "", cors) }
        val u = uri.getQueryParameter("u") ?: return null
        val range = req.requestHeaders["Range"]
        if (uri.path == "/vi") return text(200, "", cors)
        if (uri.path == "/v") return try { proxy(video(u) ?: throw Exception("no video"), range, cors, "video/mp4") } catch (e: Exception) { text(500, "", cors) }
        return try {
            if (u.startsWith("file:")) return if (uri.path == "/i") text(200, """{"duration":${Local.seconds(u)},"direct":true}""", cors, "application/json") else local(u, range, cors)
            val f = Songs.of(u)
            uri.getQueryParameter("fresh")?.let { n -> synchronized(freshSeen) { if (freshSeen.put(u, n) != n) forget(u) } }
            if (uri.path == "/i") {
                val sec = if (f.complete) f.seconds else (later(u) ?: throw IOException("nothing to play")).duration
                return text(200, """{"duration":$sec,"direct":true}""", cors, "application/json")
            }
            if (f.complete) return part(f.size, f.type, range, cors) { a, z -> f.open(a, z, null) }
            val net = Net(u)
            if (net.known(f)) part(f.size, f.type, range, cors) { a, z -> f.open(a, z, net::open) }
            else net.plain().let { c -> WebResourceResponse(c.contentType ?: "audio/mpeg", null, 200, "OK", cors, c.inputStream) }
        } catch (e: Exception) { text(500, "", cors) }
    }

    private fun local(u: String, range: String?, cors: MutableMap<String, String>): WebResourceResponse {
        val (size, type) = Local.about(u) ?: return text(404, "", cors)
        return part(size, type, range, cors) { a, z -> Local.open(u, a, z) }
    }

    /**
     * A stream that already starts at byte [from]. When the page asks for a part of a file, WebView skips that many bytes in
     * our answer by itself, although the answer is the right part already. This lets the skip pass without losing anything.
     */
    internal class Placed(s: InputStream, from: Long) : FilterInputStream(s) {
        private var pass = from
        override fun skip(n: Long): Long { if (pass <= 0) return super.skip(n); val k = minOf(n, pass); pass -= k; return k }
        override fun read(): Int { pass = 0; return super.read() }
        override fun read(b: ByteArray, o: Int, len: Int): Int { pass = 0; return super.read(b, o, len) }
        override fun available() = 0 // anything else is taken for the size of the whole file
    }

    private fun connect(url: String): HttpURLConnection = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = 15000; readTimeout = 30000
        setRequestProperty("User-Agent", UA)
        setRequestProperty("Accept-Encoding", "identity") // a packed answer would hide the size
    }

    /** Answers with a file of [size] bytes, or with the part of it that the player asked for. */
    private fun part(size: Long, type: String, range: String?, cors: MutableMap<String, String>, open: (Long, Long) -> InputStream): WebResourceResponse {
        val m = range?.let { Regex("bytes=(\\d+)-(\\d*)").find(it) }
        val from = m?.groupValues?.get(1)?.toLong() ?: 0
        val to = minOf(m?.groupValues?.get(2)?.toLongOrNull() ?: Long.MAX_VALUE, size - 1)
        cors["Accept-Ranges"] = "bytes"
        if (from > to) { cors["Content-Range"] = "bytes */$size"; return WebResourceResponse(type, null, 416, "Range Not Satisfiable", cors, "".byteInputStream()) }
        cors["Content-Length"] = "${to - from + 1}"
        if (m != null) cors["Content-Range"] = "bytes $from-$to/$size"
        return WebResourceResponse(type, null, if (m != null) 206 else 200, if (m != null) "Partial Content" else "OK", cors, Placed(open(from, to), from))
    }

    /** Passes a video on to the page. */
    private fun proxy(st: Stream, range: String?, cors: MutableMap<String, String>, type: String): WebResourceResponse {
        val c = connect(st.url)
        // Hand a playlist to the media player as-is; its segment links are absolute.
        if (st.hls) return WebResourceResponse("application/vnd.apple.mpegurl", "utf-8", 200, "OK", cors, c.inputStream.use { it.readBytes() }.inputStream())
        range?.let { c.setRequestProperty("Range", it) }
        val code = c.responseCode
        for (k in listOf("Content-Length", "Content-Range", "Accept-Ranges")) c.getHeaderField(k)?.let { cors[k] = it }
        return WebResourceResponse(c.contentType ?: type, null, code, if (code == 206) "Partial Content" else "OK", cors, Placed(c.inputStream, if (code == 206) start(c.getHeaderField("Content-Range")) else 0))
    }

    /** "bytes 1000-1999/5000" starts at 1000. */
    private fun start(range: String?): Long = range?.substringAfter(' ')?.substringBefore('-')?.trim()?.toLongOrNull() ?: 0
}
