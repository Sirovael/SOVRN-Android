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
}
