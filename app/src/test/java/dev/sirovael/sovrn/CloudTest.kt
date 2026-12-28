package dev.sirovael.sovrn

import org.json.JSONObject
import org.junit.AfterClass
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.BeforeClass
import org.junit.Test
import java.io.File
import java.net.URL

/** The account client against tools/test/cloud.mjs, a stand-in for the account server (needs Node). */
class CloudTest {
    companion object {
        private var server: Process? = null
        private val root = generateSequence(File("").absoluteFile) { it.parentFile }.first { File(it, "tools/test/cloud.mjs").exists() }

        @BeforeClass @JvmStatic fun start() {
            server = try { ProcessBuilder("node", File(root, "tools/test/cloud.mjs").path).redirectErrorStream(true).start() } catch (_: Exception) { null }
            assumeTrue("Node is needed", server != null)
            assertEquals("ready", server!!.inputStream.bufferedReader().readLine())
        }
        @AfterClass @JvmStatic fun stop() { server?.destroy() }
    }

    private class Phone { var kept: String? = null; var c = make(); private fun make() = Cloud("test", "demo-sovrn", "127.0.0.1", "Test phone", { kept }, { kept = it }); fun restart() { c = make() } }
    private fun get(path: String) = URL("http://127.0.0.1:9099/test/$path").readText()
    private fun open(mail: String) = Phone().also { it.c.signUp(mail, "password1"); get("verify?email=$mail"); assertTrue(it.c.check().getBoolean("ok")) }
    private fun code(f: () -> Unit): String = try { f(); "none" } catch (e: Cloud.Fail) { e.code }
    private fun parts(vararg p: Pair<String, String>) = JSONObject().apply { p.forEach { put(it.first, it.second) } }

    @Test fun signUpNeedsTheMailFirst() {
        val a = Phone()
        assertEquals("INVALID_EMAIL", code { a.c.signUp("nonsense", "password1") })
        assertEquals("WEAK_PASSWORD", code { a.c.signUp("a@x.org", "short") })
        assertFalse(a.c.signUp("a@x.org", "password1").getBoolean("ok"))
        assertEquals("NOT_ALLOWED", code { a.c.pull(0) })
        assertFalse(a.c.check().getBoolean("ok"))
        get("verify?email=a@x.org")
        assertTrue(a.c.check().getBoolean("ok"))
        assertEquals(0, a.c.pull(0).getInt("rev"))
        assertEquals("EMAIL_EXISTS", code { Phone().c.signUp("a@x.org", "password1") })
        assertEquals("INVALID_LOGIN_CREDENTIALS", code { Phone().c.logIn("a@x.org", "wrong pass") })
        assertTrue(Phone().c.forgot("nobody@x.org"))
    }

    @Test fun libraryTravelsAndConflictsAreSeen() {
        val a = open("b@x.org"); val b = Phone(); b.c.logIn("b@x.org", "password1")
        assertTrue(a.c.push(parts("lib" to "{}")).getBoolean("conflict")) // never without looking first
        a.c.pull(0); b.c.pull(0)
        val song = "{\"t\":\"Ünï 🎵 \\u2028 </script>\"}"
        assertEquals(1, a.c.push(parts("lib" to song, "log" to "[1]")).getInt("rev"))
        assertTrue(b.c.push(parts("lib" to "{\"b\":1}")).getBoolean("conflict"))
        val r = b.c.pull(0)
        assertEquals(song, r.getJSONObject("data").getString("lib")); assertEquals("Test phone", r.getString("device"))
        assertEquals(2, b.c.push(parts("lib" to "{\"b\":2}", "log" to "[1]")).getInt("rev"))
        assertTrue(b.c.pull(2).getBoolean("same"))
        assertEquals("nothing changed, nothing saved", 2, b.c.push(parts("lib" to "{\"b\":2}")).getInt("rev"))
        a.restart()
        assertEquals("{\"b\":2}", a.c.pull(1).getJSONObject("data").getString("lib"))
    }

    @Test fun bigLibraryIsSplitAndShrinksAgain() {
        val a = open("c@x.org"); a.c.pull(0)
        val r = java.util.Random(7); val big = "\"" + (1..2_600_000).map { "abcdefghijklmnopqrstuvwxyz0123456789"[r.nextInt(36)] }.joinToString("") + "\""
        a.c.push(parts("lib" to big))
        assertTrue(get("state").contains("lib_1"))
        assertEquals(big, a.c.pull(0).getJSONObject("data").getString("lib"))
        a.c.push(parts("lib" to "\"small\""))
        assertEquals("\"small\"", a.c.pull(0).getJSONObject("data").getString("lib"))
    }

    @Test fun removingAndLoggingOut() {
        val a = open("d@x.org"); val b = Phone(); b.c.logIn("d@x.org", "password1"); a.c.pull(0); a.c.push(parts("set" to "{}"))
        assertEquals("INVALID_LOGIN_CREDENTIALS", code { a.c.remove("wrong pass") })
        assertTrue(a.c.remove("password1")); assertEquals(null, a.kept); assertEquals("LOGGED_OUT", code { a.c.pull(0) })
        b.restart()
        assertEquals("LOGIN_AGAIN", code { b.c.check() }); assertEquals(null, b.kept)
        val e = open("e@x.org"); assertEquals("", e.c.logOut().getString("email")); assertEquals(null, e.kept)
    }

    @Test fun sameLibraryAsTheDesktopApp() {
        val pc = File(root.parentFile, "or-music"); assumeTrue("the desktop app is not next to this folder", File(pc, "src/account/cloud.js").exists())
        fun pc(vararg s: String) = ProcessBuilder(listOf("node", File(root, "tools/test/pc.mjs").path, pc.path, "f@x.org", "password1") + s).redirectError(ProcessBuilder.Redirect.INHERIT).start().inputStream.bufferedReader().readText()
        val a = open("f@x.org"); a.c.pull(0)
        a.c.push(parts("lib" to "{\"pl\":[\"Ü 🎵\"]}", "set" to "{\"x\":1}"))
        val seen = JSONObject(pc("pull")); assertEquals("Ü 🎵", seen.getJSONObject("data").getJSONObject("lib").getJSONArray("pl").getString(0)); assertEquals("Test phone", seen.getString("device"))
        assertEquals(2, JSONObject(pc("push", "{\"lib\":{\"pl\":[\"from PC\"]}}")).getInt("rev"))
        assertEquals("{\"pl\":[\"from PC\"]}", a.c.pull(1).getJSONObject("data").getString("lib"))
        assertEquals("same data, same fingerprint", 2, a.c.push(parts("lib" to "{\"pl\":[\"from PC\"]}", "set" to "{\"x\":1}")).getInt("rev"))
    }
}
