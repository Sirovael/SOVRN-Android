package dev.sirovael.sovrn

import java.io.File
import java.time.LocalDate

/** Small texts on the phone: lyrics that were found once (they open at once, also without internet) and the daily copies of the library. */
object Kept {
    private var lyrics = File("build/lyrics")
    private var copies = File("build/copies")

    fun start(lyrics: File, copies: File) { this.lyrics = lyrics; this.copies = copies }

    private fun place(method: String, url: String) = if (method == "GET" && url.startsWith("https://lrclib.net/")) File(lyrics, Songs.key(url)) else null

    fun get(method: String, url: String): ByteArray? = try { place(method, url)?.takeIf { it.exists() }?.let { it.setLastModified(System.currentTimeMillis()); it.readBytes() } } catch (_: Exception) { null }

    fun put(method: String, url: String, b: ByteArray) {
        val f = place(method, url) ?: return
        if (b.size < 10) return // nothing found: maybe somebody adds it later
        try {
            lyrics.mkdirs()
            val t = File(f.path + ".tmp"); t.writeBytes(b); t.renameTo(f)
            lyrics.listFiles()?.takeIf { it.size > 1500 }?.sortedBy { it.lastModified() }?.take(300)?.forEach { it.delete() }
        } catch (_: Exception) {}
    }

    // ---------- one copy of the library a day, the last ten ----------
    fun names(): List<String> = copies.list()?.filter { it.matches(NAME) }?.sortedDescending() ?: emptyList()

    fun daily(text: String) {
        val f = File(copies, "sovrn-" + LocalDate.now() + ".json")
        if (f.exists() || text.length < 20) return
        try { copies.mkdirs(); val t = File(f.path + ".tmp"); t.writeText(text); t.renameTo(f); names().drop(10).forEach { File(copies, it).delete() } } catch (_: Exception) {}
    }

    fun read(name: String): String = if (name.matches(NAME)) try { File(copies, name).readText() } catch (_: Exception) { "" } else ""

    private val NAME = Regex("sovrn-\\d{4}-\\d\\d-\\d\\d\\.json")
}
