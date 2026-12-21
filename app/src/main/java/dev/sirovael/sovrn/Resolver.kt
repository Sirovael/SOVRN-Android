package dev.sirovael.sovrn

import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import org.schabi.newpipe.extractor.MediaFormat
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.stream.AudioStream
import org.schabi.newpipe.extractor.stream.DeliveryMethod
import org.schabi.newpipe.extractor.stream.StreamInfo
import java.net.HttpURLConnection
import java.net.URL

object Resolver {
    private const val UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0"

    /** A resolved stream: its URL, length in seconds, and whether it is an HLS playlist. */
    data class Stream(val url: String, val duration: Long, val hls: Boolean = false, val at: Long = System.currentTimeMillis())

    /** Stream links expire after about six hours; re-resolve well before that. */
    private fun fresh(s: Stream?) = s != null && System.currentTimeMillis() - s.at < 3 * 3600_000L

    private val cache = HashMap<String, Stream>()
    private val vcache = HashMap<String, Stream>()

    /** The page adds `fresh=<number>` when a song failed: each new number forgets the saved link once. */
    private val freshSeen = HashMap<String, String>()

    init { NewPipe.init(NpDownloader) }

    private fun forget(u: String) { synchronized(cache) { cache.remove(u) } }

    fun ready() {}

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

    fun resolve(u: String): Stream? {
        synchronized(cache) { cache[u]?.takeIf(::fresh)?.let { return it } }
        val known = u.contains("youtube.com/") || u.contains("youtu.be/") || u.contains("soundcloud.com/")
        if (!known) return if (u.startsWith("http")) Stream(u, 0L) else null
        val info = StreamInfo.getInfo(service(u), u)
        val audio = info.audioStreams.filter { it.isUrl && it.content.isNotEmpty() }
        // Prefer a plain file over HLS, then m4a (plays everywhere), then the highest bitrate.
        val best = audio.maxWithOrNull(compareBy<AudioStream>(
            { it.deliveryMethod == DeliveryMethod.PROGRESSIVE_HTTP }, { it.format == MediaFormat.M4A }, { it.averageBitrate })) ?: return null
        val r = Stream(best.content, info.duration, best.deliveryMethod == DeliveryMethod.HLS)
        synchronized(cache) { cache[u] = r }
        return r
    }

    fun intercept(req: WebResourceRequest): WebResourceResponse? {
        val uri = req.url
        if (uri.host != "127.0.0.1" || uri.port != 47822) return null
        val cors = mutableMapOf("Access-Control-Allow-Origin" to "*")
        if (uri.path == "/sc") return try { WebResourceResponse("application/json", "utf-8", 200, "OK", cors, SC.search(uri.getQueryParameter("q") ?: "").byteInputStream()) } catch (e: Exception) { WebResourceResponse("application/json", "utf-8", 200, "OK", cors, "[]".byteInputStream()) }
        val u = uri.getQueryParameter("u") ?: return null
        if (uri.path == "/vi") return WebResourceResponse("text/plain", "utf-8", 200, "OK", cors, "".byteInputStream())
        if (uri.path == "/v") return try { proxy(video(u) ?: throw Exception("no video"), req, cors, "video/mp4") } catch (e: Exception) { WebResourceResponse("text/plain", "utf-8", 500, "Error", cors, "".byteInputStream()) }
        return try {
            uri.getQueryParameter("fresh")?.let { n -> synchronized(freshSeen) { if (freshSeen.put(u, n) != n) forget(u) } }
            val r = resolve(u) ?: return WebResourceResponse("text/plain", "utf-8", 500, "Error", cors, "".byteInputStream())
            if (uri.path == "/i") {
                val js = """{"duration":${r.duration},"direct":true}"""
                return WebResourceResponse("application/json", "utf-8", 200, "OK", cors, js.byteInputStream())
            }
            proxy(r, req, cors, "audio/mp4") { forget(u); resolve(u) }
        } catch (e: Exception) { WebResourceResponse("text/plain", "utf-8", 500, "Error", cors, "".byteInputStream()) }
    }

    private fun open(url: String): HttpURLConnection = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = 15000; readTimeout = 30000
        setRequestProperty("User-Agent", UA)
    }

    /** Passes a stream on to the page. When the site says the link has expired, `again` gets a new one and it is tried once more. */
    private fun proxy(st: Stream, req: WebResourceRequest, cors: MutableMap<String, String>, type: String, again: (() -> Stream?)? = null): WebResourceResponse {
        val c = open(st.url)
        if (st.hls) {
            // Hand the playlist to the media player as-is; its segment links are absolute.
            val body = c.inputStream.use { it.readBytes() }
            return WebResourceResponse("application/vnd.apple.mpegurl", "utf-8", 200, "OK", cors, body.inputStream())
        }
        req.requestHeaders["Range"]?.let { c.setRequestProperty("Range", it) }
        val code = c.responseCode
        if (again != null && (code == 403 || code == 404 || code == 410)) {
            c.disconnect()
            again()?.let { return proxy(it, req, cors, type) }
        }
        for (k in listOf("Content-Length", "Content-Range", "Accept-Ranges")) c.getHeaderField(k)?.let { cors[k] = it }
        return WebResourceResponse(c.contentType ?: type, null, code, if (code == 206) "Partial Content" else "OK", cors, c.inputStream)
    }
}
