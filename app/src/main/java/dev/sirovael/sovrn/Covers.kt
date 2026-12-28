package dev.sirovael.sovrn

import android.webkit.WebResourceResponse
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** Pictures of downloaded songs. The page asks for them under their usual address and gets them from here, also without internet. */
object Covers {
    private var dir = File("build/covers")
    @Volatile private var have: Set<String> = emptySet()

    fun start(d: File) { dir = d; have = d.list()?.filter { !it.endsWith(".tmp") }?.toSet() ?: emptySet() }

    fun file(u: String): File? = if (have.isEmpty()) null else Songs.key(u).takeIf { it in have }?.let { File(dir, it) }

    fun answer(u: String): WebResourceResponse? {
        val f = file(u) ?: return null
        return try { WebResourceResponse("image/jpeg", null, 200, "OK", mapOf("Access-Control-Allow-Origin" to "*"), f.inputStream()) } catch (_: Exception) { null }
    }

    /** Loads a picture once. Songs of one album share it. */
    fun keep(u: String) {
        if (!u.startsWith("http") || u.contains("//127.0.0.1") || file(u) != null) return
        val c = URL(u).openConnection() as HttpURLConnection
        c.connectTimeout = 10000; c.readTimeout = 15000
        val b = c.inputStream.use { it.readBytes() }
        if (c.responseCode != 200 || b.isEmpty()) return
        dir.mkdirs()
        val k = Songs.key(u); val t = File(dir, "$k.tmp")
        t.writeBytes(b)
        if (t.renameTo(File(dir, k))) synchronized(this) { have = have + k }
    }

    /** Deletes every picture that is not in [used]. */
    fun only(used: Collection<String>) = synchronized(this) {
        val keep = used.map { Songs.key(it) }.toSet()
        have.filter { it !in keep }.forEach { File(dir, it).delete() }
        have = have.filter { it in keep }.toSet()
    }
}
