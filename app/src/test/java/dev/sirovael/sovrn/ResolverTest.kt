package dev.sirovael.sovrn

import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.HttpURLConnection
import java.net.URL

/** Live network test: checks YouTube and SoundCloud links still resolve to playable streams. */
class ResolverTest {
    private fun fetchable(u: String) {
        val c = URL(u).openConnection() as HttpURLConnection
        c.setRequestProperty("Range", "bytes=0-65535")
        val code = c.responseCode
        assertTrue("stream answered $code", code == 200 || code == 206)
        assertTrue(c.inputStream.use { it.readBytes() }.size > 1000)
    }

    @Test fun youtubeAudio() {
        val r = Resolver.resolve("https://www.youtube.com/watch?v=Jb6gcoR266U")
        assertNotNull(r)
        assertTrue("duration ${r!!.duration}", r.duration > 60)
        assertTrue("plain file expected", !r.hls)
        fetchable(r.url)
    }

    @Test fun youtubeVideo() {
        val v = Resolver.video("https://www.youtube.com/watch?v=K0HSD_i2DvA")
        assertNotNull(v)
        fetchable(v!!.url)
    }

    @Test fun soundcloudSearchAndStream() {
        val j = org.json.JSONArray(SC.search("odesza"))
        assertTrue(j.length() > 0)
        val r = Resolver.resolve(j.getJSONObject(0).getString("url"))
        assertNotNull(r)
        fetchable(r!!.url)
    }

    /** SoundCloud gives playlists: joined, they must be one whole file that can be read from any place. */
    @Test fun soundcloudPlaylistAsOneFile() {
        val u = org.json.JSONArray(SC.search("daft punk get lucky")).let { a -> (0 until a.length()).map { a.getJSONObject(it).getString("url") } }
        val r = u.firstNotNullOf { x -> try { Resolver.resolve(x)?.takeIf { it.joined != null } } catch (_: Exception) { null } }
        val j = r.joined!!
        assertTrue("${j.seconds} is not ${r.duration}", Math.abs(j.seconds - r.duration) < 3)
        val all = j.open(0, j.size - 1).use { it.readBytes() }
        assertTrue("${all.size} is not ${j.size}", all.size.toLong() == j.size)
        val from = j.size / 2 - 777
        val part = j.open(from, from + 99_999).use { it.readBytes() }
        assertTrue(part.contentEquals(all.copyOfRange(from.toInt(), from.toInt() + 100_000)))
        java.io.File("build/joined-sample").writeBytes(all)
    }

    /** WebView skips to the start of a part once more; nothing may get lost by that. */
    @Test fun partsAreNotSkippedTwice() {
        val b = ByteArray(100) { it.toByte() }
        val s = Resolver.Placed(b.inputStream(), 5000)
        var left = 5000L; while (left > 0) left -= s.skip(left)
        assertTrue(s.readBytes().contentEquals(b))
        val plain = Resolver.Placed(b.inputStream(), 5000)
        assertTrue(plain.readBytes().contentEquals(b))
        val whole = Resolver.Placed(b.inputStream(), 0); whole.skip(10)
        assertTrue(whole.read() == 10)
    }
}
