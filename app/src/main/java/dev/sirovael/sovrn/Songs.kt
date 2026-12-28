package dev.sirovael.sovrn

import org.json.JSONObject
import java.io.EOFException
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.RandomAccessFile
import java.security.MessageDigest
import java.util.BitSet

/**
 * The audio of one song on the phone, as far as it is here. It is kept in blocks, so every part that was loaded once
 * (by playing, jumping, a crossfade or a download) is never loaded again, in whatever order the parts came.
 */
class SongFile internal constructor(private var data: File, private var info: File) {
    var size = 0L; private set
    var type = "audio/mp4"; private set
    var seconds = 0L; private set
    private val have = BitSet()
    private var raf: RandomAccessFile? = null
    private var users = 0
    private var unsaved = 0

    init {
        try {
            if (info.exists() && data.exists()) JSONObject(info.readText()).let { j ->
                size = j.getLong("size"); type = j.getString("type"); seconds = j.optLong("seconds")
                val h = j.getString("have")
                for (i in h.indices) if (h[i] == '1') have.set(i)
                if (data.length() < minOf(size, have.length() * BLOCK)) have.clear() // Android may empty the cache at any time
            }
        } catch (_: Exception) { size = 0; have.clear() }
    }

    private fun blocks() = ((size + BLOCK - 1) / BLOCK).toInt()

    val complete: Boolean @Synchronized get() = size > 0 && have.cardinality() == blocks()
    val busy: Boolean @Synchronized get() = users > 0
    /** How many bytes of the song are here. */
    val here: Long @Synchronized get() = if (complete) size else minOf(size, have.cardinality().toLong() * BLOCK)
    val used: Long @Synchronized get() = maxOf(info.lastModified(), data.lastModified())

    /** Says what the song is. Another size means another recording: what was here does not fit it and goes. */
    @Synchronized fun about(size: Long, type: String, seconds: Long) {
        if (size != this.size) { have.clear(); this.size = size }
        this.type = type
        if (seconds > 0) this.seconds = seconds
    }

    @Synchronized fun save() {
        if (size <= 0) return
        info.parentFile?.mkdirs()
        val h = StringBuilder(blocks())
        for (i in 0 until blocks()) h.append(if (have[i]) '1' else '0')
        val t = File(info.path + ".tmp")
        t.writeText(JSONObject().put("size", size).put("type", type).put("seconds", seconds).put("have", h.toString()).toString())
        t.renameTo(info)
        unsaved = 0
    }

    @Synchronized private fun file(): RandomAccessFile = raf ?: run { data.parentFile?.mkdirs(); RandomAccessFile(data, "rw").also { raf = it } }

    @Synchronized private fun hold() { users++ }
    @Synchronized private fun release() { if (--users == 0) { try { raf?.close() } catch (_: IOException) {}; raf = null; if (unsaved > 0) try { save() } catch (_: IOException) {} } }

    @Synchronized fun delete() { try { raf?.close() } catch (_: IOException) {}; raf = null; have.clear(); size = 0; unsaved = 0; data.delete(); info.delete() }

    /** Puts the song into another folder, also while it plays. */
    @Synchronized internal fun move(d: File, i: File) {
        d.parentFile?.mkdirs()
        if (unsaved > 0) save()
        if (data.exists() && !data.renameTo(d)) throw IOException("could not move the song")
        info.renameTo(i)
        data = d; info = i
    }

    @Synchronized private fun has(pos: Long) = have[(pos / BLOCK).toInt()]
    /** The end of the part around [pos] that is here without a hole. */
    @Synchronized private fun until(pos: Long): Long = minOf(size, have.nextClearBit((pos / BLOCK).toInt()).toLong() * BLOCK)
    @Synchronized private fun read(pos: Long, b: ByteArray, o: Int, n: Int): Int { val f = file(); f.seek(pos); return f.read(b, o, n) }

    /** Keeps [n] bytes that came from the net without a gap since [run]; blocks that are whole now count as here. */
    @Synchronized private fun write(run: Long, pos: Long, b: ByteArray, o: Int, n: Int) {
        if (size <= 0) return // deleted meanwhile
        try { val f = file(); f.seek(pos); f.write(b, o, n) } catch (_: IOException) { return } // no room left: it still plays
        var k = pos / BLOCK
        val end = pos + n
        while (k * BLOCK < end) {
            val z = minOf(size, (k + 1) * BLOCK)
            if (run <= k * BLOCK && end >= z && !have[k.toInt()]) { have.set(k.toInt()); if (++unsaved >= 16 || have.cardinality() == blocks()) try { save() } catch (_: IOException) {} }
            k++
        }
    }

    /**
     * The bytes from [from] up to and including [to]: from the phone where they are here, else from [net], which opens
     * the song in the net at a place. A connection that breaks is opened again at the same place.
     */
    fun open(from: Long, to: Long, net: ((Long) -> InputStream)?): InputStream = object : InputStream() {
        private var at = from
        private var web: InputStream? = null
        private var run = 0L // where the open connection began
        private var broke = 0
        private var open = true
        init { hold(); try { if (net != null && at <= to && !has(at)) connect() } catch (e: Throwable) { close(); throw e } }

        private fun connect() { web = net!!(at); run = at }
        override fun read(): Int { val b = ByteArray(1); return if (read(b, 0, 1) < 0) -1 else b[0].toInt() and 255 }
        override fun read(b: ByteArray, o: Int, len: Int): Int {
            if (at > to) return -1
            if (len == 0) return 0
            if (has(at)) {
                web?.let { hangUp(it); web = null }
                val n = this@SongFile.read(at, b, o, minOf(len.toLong(), until(at) - at, to + 1 - at).toInt())
                if (n <= 0) throw EOFException("the file is shorter than it should be")
                at += n
                return n
            }
            if (net == null) throw IOException("this part is not on the phone")
            while (true) {
                try {
                    val s = web ?: run { connect(); web!! }
                    val n = s.read(b, o, minOf(len.toLong(), to + 1 - at).toInt())
                    if (n < 0) throw EOFException("the song ended too early")
                    write(run, at, b, o, n)
                    at += n; broke = 0
                    return n
                } catch (e: IOException) {
                    web?.let { hangUp(it) }; web = null
                    if (!open || ++broke > 2) throw e
                }
            }
        }
        override fun close() { if (!open) return; open = false; web?.let { hangUp(it) }; web = null; release() }
    }

    /** The first part that is missing before [end], or null. */
    @Synchronized private fun hole(end: Long): Pair<Long, Long>? {
        val a = have.nextClearBit(0)
        if (size <= 0 || a * BLOCK >= end) return null
        val z = have.nextSetBit(a).let { if (it < 0) Int.MAX_VALUE.toLong() else it.toLong() }
        return a * BLOCK to minOf(size, z * BLOCK, (end + BLOCK - 1) / BLOCK * BLOCK)
    }

    /** Loads what is missing, at most the first [max] bytes. [go] is told how much is here and stops it with false. */
    fun fill(net: (Long) -> InputStream, max: Long = Long.MAX_VALUE, go: (Long) -> Boolean = { true }): Boolean {
        val b = ByteArray(32 * 1024)
        var last = -1L
        while (true) {
            val (a, z) = hole(minOf(size, max)) ?: return size > 0
            if (a == last) throw IOException("nothing could be saved") // the phone is full
            last = a
            open(a, z - 1, net).use { s -> while (s.read(b, 0, b.size) >= 0) if (!go(here) || size <= 0) return false }
        }
    }

    companion object {
        const val BLOCK = 64L * 1024
        /** Closing a stream that is not at its end can wait for the rest; that must not hold up the player. */
        private fun hangUp(s: InputStream) { try { s.close() } catch (_: IOException) {} }
    }
}

/** All songs on the phone: those that were played lately (they make room by themselves) and those the user downloaded. */
object Songs {
    private var cache = File("build/songs")
    private var kept = File("build/downloads")
    private val open = HashMap<String, SongFile>()
    /** What the songs that were not downloaded may take up together. */
    @Volatile var limit = 400L shl 20

    fun start(cache: File, kept: File) { this.cache = cache; this.kept = kept }

    fun key(u: String): String = MessageDigest.getInstance("SHA-1").digest(u.toByteArray()).joinToString("") { "%02x".format(it) }

    private fun pair(d: File, k: String) = File(d, "$k.bin") to File(d, "$k.json")

    fun of(u: String): SongFile = synchronized(open) {
        val k = key(u)
        open.getOrPut(k) { val (d, i) = pair(if (File(kept, "$k.json").exists()) kept else cache, k); SongFile(d, i) }
    }

    /** Is the whole song here, so that it plays without internet? */
    fun ready(u: String) = of(u).complete

    /** Moves a song to the downloads, with everything that is already here. */
    fun keep(u: String): SongFile = synchronized(open) { of(u).also { val (d, i) = pair(kept, key(u)); it.move(d, i) } }

    fun remove(u: String) = synchronized(open) { of(u).delete(); open.remove(key(u)); Unit }

    private fun size(d: File) = d.listFiles()?.sumOf { it.length() } ?: 0L
    fun cached() = size(cache)
    fun downloaded() = size(kept)

    /** Deletes the songs that were not played for the longest time until the rest fits into [max]. */
    fun trim(max: Long = limit) = synchronized(open) {
        var sum = cached()
        if (sum <= max) return@synchronized
        for (i in (cache.listFiles { f -> f.name.endsWith(".json") } ?: return@synchronized).sortedBy { it.lastModified() }) {
            if (sum <= max) break
            val k = i.name.removeSuffix(".json")
            if (open[k]?.busy == true) continue
            val (d, _) = pair(cache, k)
            sum -= d.length() + i.length()
            open.remove(k); d.delete(); i.delete()
        }
        // leftovers of songs that never got a description
        cache.listFiles { f -> f.name.endsWith(".bin") && !File(cache, f.name.removeSuffix(".bin") + ".json").exists() }?.forEach { if (open[it.name.removeSuffix(".bin")]?.busy != true) it.delete() }
        Unit
    }
}
