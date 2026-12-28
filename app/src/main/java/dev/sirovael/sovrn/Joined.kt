package dev.sirovael.sovrn

import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Callable
import java.util.concurrent.Executors

/**
 * An HLS playlist (many short pieces) as one plain audio file.
 * A web page on Android cannot use a playlist: the system player opens it on its own and never reaches the app.
 * The pieces are put one after the other, and for MP4 an index ("sidx" box) is added, so the length is known and jumping works.
 */
class Joined private constructor(val type: String, private val head: ByteArray, private val pieces: List<Piece>) {
    /** [own]: where in the piece the name of its own small index stands, or -1. It would overrule the index of the whole file. */
    class Piece(val url: String, val seconds: Double, val size: Long, val own: Int = -1)

    val size = head.size + pieces.sumOf { it.size }
    val seconds = pieces.sumOf { it.seconds }

    /** The bytes from [from] up to and including [to]. Pieces are opened when reading gets to them. */
    fun open(from: Long, to: Long): InputStream = object : InputStream() {
        private var at = from
        private var cur: InputStream? = null
        private var end = 0L // where the open piece ends
        private var own = -1L // where the name of its own index is in the whole file

        override fun read(): Int { val b = ByteArray(1); return if (read(b, 0, 1) < 0) -1 else b[0].toInt() and 255 }

        override fun read(b: ByteArray, o: Int, len: Int): Int {
            if (at > to) return -1
            if (len == 0) return 0
            if (at < head.size) {
                val n = minOf(len.toLong(), head.size - at, to + 1 - at).toInt()
                System.arraycopy(head, at.toInt(), b, o, n)
                at += n
                return n
            }
            if (cur == null || at >= end) next()
            val n = cur!!.read(b, o, minOf(len.toLong(), end - at, to + 1 - at).toInt())
            if (n < 0) throw java.io.EOFException("a piece ended too early")
            if (own >= 0) for (k in 0..3) { val i = own + k - at; if (i in 0 until n) b[o + i.toInt()] = SKIP[k] }
            at += n
            return n
        }

        private fun next() {
            cur?.close()
            var start = head.size.toLong()
            for (p in pieces) {
                if (at < start + p.size) { cur = get(p.url, at - start).inputStream; end = start + p.size; own = if (p.own < 0) -1 else start + p.own; return }
                start += p.size
            }
            throw java.io.EOFException()
        }

        override fun close() { cur?.close(); cur = null }
    }

    companion object {
        private fun get(url: String, from: Long = 0, to: Long? = null): HttpURLConnection = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15000; readTimeout = 30000
            if (from > 0 || to != null) setRequestProperty("Range", "bytes=$from-${to ?: ""}")
            if (responseCode >= 400) { val c = responseCode; disconnect(); throw java.io.IOException("HTTP $c") }
            if (from > 0 && responseCode != 206) { disconnect(); throw java.io.IOException("cannot start in the middle") }
        }

        /** Asks for the first bytes only: they say how big the piece is and whether it has an index of its own. */
        private fun look(url: String, seconds: Double): Piece {
            val c = get(url, 0, 255)
            val n = c.getHeaderField("Content-Range")?.substringAfter('/')?.toLongOrNull() ?: if (c.responseCode == 200) c.contentLengthLong else -1
            val b = ByteArray(256)
            var got = 0
            c.inputStream.use { s -> while (got < b.size) { val k = s.read(b, got, b.size - got); if (k < 0) break; got += k } }
            if (n <= 0) throw java.io.IOException("size not known")
            var i = 0
            while (i + 8 <= got) { // box after box: length, name
                val len = (0..3).fold(0) { v, k -> (v shl 8) or (b[i + k].toInt() and 255) }
                if (String(b, i + 4, 4, Charsets.ISO_8859_1) == "sidx") return Piece(url, seconds, n, i + 4)
                if (len < 8) break
                i += len
            }
            return Piece(url, seconds, n)
        }

        fun load(playlist: String): Joined {
            var url = playlist
            var lines = get(url).inputStream.use { String(it.readBytes()) }.lines()
            val best = lines.indices.filter { lines[it].startsWith("#EXT-X-STREAM-INF") }.maxByOrNull { Regex("BANDWIDTH=(\\d+)").find(lines[it])?.groupValues?.get(1)?.toLong() ?: 0 }
            if (best != null) { url = URL(URL(url), lines[best + 1].trim()).toString(); lines = get(url).inputStream.use { String(it.readBytes()) }.lines() }
            if (lines.any { it.startsWith("#EXT-X-KEY") && !it.contains("METHOD=NONE") }) throw java.io.IOException("locked")

            val init = lines.firstOrNull { it.startsWith("#EXT-X-MAP") }?.let { Regex("URI=\"([^\"]+)\"").find(it)?.groupValues?.get(1) }
            val parts = ArrayList<Pair<String, Double>>()
            var sec = 0.0
            for (l in lines) {
                if (l.startsWith("#EXTINF:")) sec = l.substring(8).substringBefore(',').trim().toDoubleOrNull() ?: 0.0
                else if (l.isNotBlank() && !l.startsWith("#")) parts.add(URL(URL(url), l.trim()).toString() to sec)
            }
            if (parts.isEmpty()) throw java.io.IOException("empty playlist")
            val pool = Executors.newFixedThreadPool(12)
            val pieces = try {
                pool.invokeAll(parts.map { p -> Callable { look(p.first, p.second) } }).map { try { it.get() } catch (e: java.util.concurrent.ExecutionException) { throw e.cause ?: e } }
            } finally { pool.shutdown() }
            if (init == null) return Joined("audio/mpeg", ByteArray(0), pieces)
            val b = get(URL(URL(url), init).toString()).inputStream.use { it.readBytes() }
            return Joined("audio/mp4", b + index(number(b, "tkhd", 1), number(b, "mdhd", 44100), pieces), pieces)
        }

        /** A number from a box in the header: the track number is in "tkhd", its clock (ticks in a second) in "mdhd". Both stand after two dates. */
        internal fun number(b: ByteArray, box: String, other: Int): Int {
            val n = box.toByteArray()
            val i = (0..b.size - 32).firstOrNull { i -> n.indices.all { b[i + it] == n[it] } } ?: return other
            val at = i + 8 + if (b[i + 4].toInt() == 1) 16 else 8
            return (0..3).fold(0) { v, k -> (v shl 8) or (b[at + k].toInt() and 255) }
        }

        /** The index: how long and how big every piece is. */
        internal fun index(track: Int, clock: Int, pieces: List<Piece>): ByteArray {
            val o = ByteArrayOutputStream()
            DataOutputStream(o).apply {
                writeInt(32 + 12 * pieces.size); writeBytes("sidx"); writeInt(0)
                writeInt(track); writeInt(clock); writeInt(0); writeInt(0)
                writeShort(0); writeShort(pieces.size)
                var t = 0.0; var ticks = 0L
                for (p in pieces) { t += p.seconds; val e = Math.round(t * clock); writeInt(p.size.toInt()); writeInt((e - ticks).toInt()); writeInt(0x90000000.toInt()); ticks = e }
            }
            return o.toByteArray()
        }
        private val SKIP = "free".toByteArray()
    }
}
