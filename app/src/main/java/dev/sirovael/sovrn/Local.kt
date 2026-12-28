package dev.sirovael.sovrn

import android.content.ContentResolver
import android.content.ContentUris
import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Size
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.FileInputStream
import java.io.FilterInputStream
import java.io.IOException
import java.io.InputStream

/**
 * Music files that are already on the phone. In the page they are songs with an address that begins with "file:", like the
 * Local songs of the desktop app, so an account never sends them to other devices.
 */
object Local {
    private const val HEAD = "file:///phone/"
    private var app: Context? = null
    private val cr: ContentResolver? get() = app?.contentResolver

    fun start(c: Context) { app = c.applicationContext }
    fun dir(): java.io.File = app!!.filesDir

    private fun id(u: String): Long? = u.removePrefix(HEAD).takeIf { u.startsWith(HEAD) }?.substringBefore('/')?.toLongOrNull()
    private fun uri(id: Long): Uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id)

    /** Every song on the phone, by name. Needs the permission to read audio files. */
    fun list(): JSONArray {
        val out = JSONArray()
        val m = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        val cols = arrayOf(MediaStore.Audio.Media._ID, MediaStore.Audio.Media.TITLE, MediaStore.Audio.Media.ARTIST, MediaStore.Audio.Media.ALBUM, MediaStore.Audio.Media.DURATION)
        cr?.query(m, cols, "${MediaStore.Audio.Media.IS_MUSIC} != 0", null, "${MediaStore.Audio.Media.TITLE} COLLATE NOCASE")?.use { c ->
            fun s(i: Int) = (c.getString(i) ?: "").let { if (it == MediaStore.UNKNOWN_STRING) "" else it }
            while (c.moveToNext()) {
                val id = c.getLong(0)
                out.put(JSONObject().put("title", s(1)).put("artist", s(2)).put("album", s(3)).put("duration", c.getLong(4) / 1000)
                    .put("url", HEAD + id + "/" + Uri.encode(s(1))).put("thumb", "http://127.0.0.1:47822/art?id=$id").put("source", "Local"))
            }
        }
        return out
    }

    /** Size and type of a file, or null when it is gone. */
    fun about(u: String): Pair<Long, String>? = try {
        val x = uri(id(u)!!)
        cr!!.openAssetFileDescriptor(x, "r")!!.use { it.length } to (cr!!.getType(x) ?: "audio/mpeg")
    } catch (_: Exception) { null }

    fun seconds(u: String): Long = try {
        cr!!.query(uri(id(u)!!), arrayOf(MediaStore.Audio.Media.DURATION), null, null, null)!!.use { if (it.moveToFirst()) it.getLong(0) / 1000 else 0L }
    } catch (_: Exception) { 0L }

    fun open(u: String, from: Long, to: Long): InputStream {
        val fd = cr!!.openAssetFileDescriptor(uri(id(u)!!), "r") ?: throw IOException("gone")
        val s = FileInputStream(fd.fileDescriptor)
        s.channel.position(fd.startOffset + from)
        return object : FilterInputStream(s) {
            private var left = to - from + 1
            override fun read(): Int { if (left <= 0) return -1; val b = super.read(); if (b >= 0) left--; return b }
            override fun read(b: ByteArray, o: Int, len: Int): Int { if (left <= 0) return -1; val n = super.read(b, o, minOf(len.toLong(), left).toInt()); if (n > 0) left -= n; return n }
            override fun close() { super.close(); fd.close() }
        }
    }

    /** The cover inside a music file, as JPEG. */
    fun art(id: String): ByteArray? = try {
        val x = uri(id.toLong())
        if (Build.VERSION.SDK_INT >= 29) ByteArrayOutputStream().also { cr!!.loadThumbnail(x, Size(512, 512), null).compress(Bitmap.CompressFormat.JPEG, 88, it) }.toByteArray()
        else MediaMetadataRetriever().let { r -> try { r.setDataSource(app, x); r.embeddedPicture } finally { r.release() } }
    } catch (_: Exception) { null }
}
