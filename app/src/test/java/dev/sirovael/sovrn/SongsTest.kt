package dev.sirovael.sovrn

import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.Random

/** The song store: parts that came once are never loaded again, and what is played is exactly the song. */
class SongsTest {
    private val song = ByteArray(1_000_003).also { Random(1).nextBytes(it) }
    private var loaded = 0
    private var calls = 0
    private val dir = File("build/test-songs")
    private val net = { from: Long -> calls++; count(song.inputStream().also { it.skip(from) }) }
    private fun count(s: InputStream) = object : InputStream() {
        override fun read(): Int { val b = ByteArray(1); return if (read(b, 0, 1) < 0) -1 else b[0].toInt() and 255 }
        override fun read(b: ByteArray, o: Int, len: Int): Int { val n = s.read(b, o, minOf(len, 7001)); if (n > 0) loaded += n; return n }
    }

    @Before fun clean() { dir.deleteRecursively(); Songs.start(File(dir, "cache"), File(dir, "kept")); loaded = 0; calls = 0 }
    private var n = 0
    private fun fresh(): Pair<String, SongFile> { val u = "https://x.y/${System.nanoTime()}-${n++}"; return u to Songs.of(u).also { it.about(song.size.toLong(), "audio/mp4", 60) } }
    private fun SongFile.all(net: ((Long) -> InputStream)? = this@SongsTest.net) = open(0, size - 1, net).use { it.readBytes() }

    @Test fun playedOnceComesFromThePhone() {
        val (_, f) = fresh()
        assertArrayEquals(song, f.all()); assertTrue(f.complete); assertEquals(song.size, loaded)
        assertArrayEquals(song, f.all(null)); assertEquals(1, calls)
    }

    @Test fun partsInAnyOrderAndAcrossHoles() {
        val (_, f) = fresh()
        fun part(a: Int, z: Int) = assertArrayEquals(song.copyOfRange(a, z + 1), f.open(a.toLong(), z.toLong(), net).use { it.readBytes() })
        part(500_000, 700_000); part(3, 99); part(120_000, 260_000); assertFalse(f.complete)
        val before = loaded
        part(0, song.size - 1); assertTrue(f.complete); assertTrue("loaded ${loaded - before}", loaded - before < song.size)
        assertArrayEquals(song, f.all(null))
    }

    @Test fun brokenConnectionGoesOnAtTheSamePlace() {
        val (_, f) = fresh(); var left = 3
        val bad = { from: Long -> val s = net(from); object : InputStream() { var n = 0
            override fun read() = throw IOException()
            override fun read(b: ByteArray, o: Int, len: Int): Int { if (left > 0 && n > 150_000) { left--; throw IOException("gone") }; return s.read(b, o, len).also { n += it } } } }
        assertArrayEquals(song, f.all(bad)); assertEquals(4, calls)
    }

    @Test(expected = IOException::class) fun deadConnectionIsAnError() { fresh().second.all { throw IOException("dead") } }

    @Test fun downloadUsesWhatWasPlayedAndSurvivesARestart() {
        val (u, f) = fresh()
        f.open(0, 400_000, net).use { it.readBytes() }; val before = loaded
        val k = Songs.keep(u); assertTrue(k.fill(net)); assertTrue(k.complete); assertTrue(loaded - before < song.size - 300_000)
        k.save(); assertEquals(0L, Songs.cached()); assertTrue(Songs.downloaded() > song.size)
        val again = SongFile(File(dir, "kept/${Songs.key(u)}.bin"), File(dir, "kept/${Songs.key(u)}.json"))
        assertTrue(again.complete); assertEquals(60L, again.seconds); assertArrayEquals(song, again.all(null))
        Songs.trim(0); assertTrue(Songs.ready(u)); Songs.remove(u); assertFalse(Songs.ready(u)); assertEquals(0L, Songs.downloaded())
    }

    @Test fun onlyTheStartOfTheNextSong() { val (_, f) = fresh(); assertTrue(f.fill(net, 256 * 1024)); assertEquals(256 * 1024L, f.here); assertTrue(f.fill(net, 256 * 1024)); assertEquals(1, calls) }

    @Test fun stoppedDownloadGoesOnLater() {
        val (_, f) = fresh(); assertFalse(f.fill(net) { it < 300_000 }); val a = f.here; assertTrue(a in 200_000..500_000)
        assertTrue(f.fill(net)); assertArrayEquals(song, f.all(null))
    }

    @Test fun anotherRecordingStartsOver() { val (_, f) = fresh(); f.all(); f.about(500, "audio/webm", 3); assertFalse(f.complete); assertEquals(0L, f.here) }

    @Test fun roomIsMadeByTheOldest() {
        val L = (1..4).map { fresh().also { (_, f) -> f.all(); f.save() } }
        L.forEachIndexed { i, (u, _) -> File(dir, "cache/${Songs.key(u)}.json").setLastModified(1_000_000L * (i + 1)) }
        Songs.trim(2_100_000); assertEquals(listOf(false, false, true, true), L.map { Songs.ready(it.first) })
    }

    @Test fun manyReadersAtOnce() {
        val (_, f) = fresh(); val bad = java.util.concurrent.atomic.AtomicInteger()
        (1..8).map { k -> Thread { val a = k * 90_001; if (!song.copyOfRange(a, song.size).contentEquals(f.open(a.toLong(), f.size - 1) { song.inputStream().also { s -> s.skip(it) } }.use { it.readBytes() })) bad.incrementAndGet() }.apply { start() } }.forEach { it.join() }
        assertEquals(0, bad.get()); assertArrayEquals(song, f.all())
    }
}
