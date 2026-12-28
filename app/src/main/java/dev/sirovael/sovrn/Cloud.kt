package dev.sirovael.sovrn

import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.util.Base64
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

/**
 * Talks to Firebase: accounts (email and password) and one private library per person.
 * The same protocol as src/account/cloud.js in the desktop app, so a phone and a PC share one library.
 * The page never sees a login token: it only gets the email address, the library and an error code.
 *
 * [load] and [keep] store the login. [emu] is the address of a stand-in server for tests ("" in normal use).
 */
class Cloud(
    private val key: String, private val project: String, emu: String, private val name: String,
    load: () -> String?, private val keep: (String?) -> Unit,
) {
    class Fail(val code: String, val http: Int = 0, val status: String = "") : Exception(code)

    private class Head(val rev: Long, val at: Long, val device: String, val parts: JSONObject, val updated: String?)
    private class Login(val uid: String, val email: String, var refresh: String, var ok: Boolean) {
        fun json() = JSONObject().put("uid", uid).put("email", email).put("refresh", refresh).put("ok", ok).toString()
    }

    private val ids = if (emu.isEmpty()) "https://identitytoolkit.googleapis.com" else "http://$emu:9099/identitytoolkit.googleapis.com"
    private val tokens = if (emu.isEmpty()) "https://securetoken.googleapis.com" else "http://$emu:9099/securetoken.googleapis.com"
    private val store = if (emu.isEmpty()) "https://firestore.googleapis.com" else "http://$emu:8088"
    private val db = "projects/$project/databases/(default)/documents"
    private var a: Login? = null
    private var tok = ""
    private var until = 0L
    private var head: Head? = null

    init {
        try { load()?.let { val j = JSONObject(it); a = Login(j.getString("uid"), j.getString("email"), j.getString("refresh"), j.optBoolean("ok")) } } catch (_: Exception) {}
    }

    private fun call(url: String, body: JSONObject?, auth: String = ""): Any {
        val code: Int
        val text: String
        try {
            val c = URL(url).openConnection() as HttpURLConnection
            c.connectTimeout = 15000
            c.readTimeout = 20000
            if (auth.isNotEmpty()) c.setRequestProperty("Authorization", "Bearer $auth")
            if (body != null) {
                c.requestMethod = "POST"
                c.setRequestProperty("Content-Type", "application/json")
                c.doOutput = true
                c.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            code = c.responseCode
            text = (if (code >= 400) c.errorStream else c.inputStream)?.use { String(it.readBytes()) } ?: ""
        } catch (e: java.io.IOException) { throw Fail("OFFLINE") }
        val j = try { JSONTokener(text).nextValue() } catch (e: Exception) { JSONObject() }
        if (code in 200..299) return j
        val e = ((if (j is JSONArray) j.optJSONObject(0) else j as? JSONObject) ?: JSONObject()).optJSONObject("error") ?: JSONObject()
        val status = e.optString("status")
        throw Fail(e.optString("message").ifEmpty { status.ifEmpty { "HTTP $code" } }.split(' ', ':')[0], code, status)
    }

    private fun obj(vararg p: Pair<String, Any>) = JSONObject().apply { p.forEach { put(it.first, it.second) } }
    private fun auth(what: String, vararg p: Pair<String, Any>) = call("$ids/v1/accounts:$what?key=" + URLEncoder.encode(key, "UTF-8"), obj(*p)) as JSONObject
    private fun life(j: JSONObject, k: String) = System.currentTimeMillis() + (j.optString(k).toLongOrNull() ?: 3600L) * 1000

    private fun enter(j: JSONObject, email: String, ok: Boolean) {
        a = Login(j.getString("localId"), email, j.getString("refreshToken"), ok).also { keep(it.json()) }
        tok = j.getString("idToken"); until = life(j, "expiresIn"); head = null
    }

    private fun gone() { a = null; tok = ""; until = 0; head = null; keep(null) }

    private fun token(fresh: Boolean = false): String {
        val me = a ?: throw Fail("LOGGED_OUT")
        if (!fresh && tok.isNotEmpty() && System.currentTimeMillis() < until - 60000) return tok
        try {
            val j = call("$tokens/v1/token?key=" + URLEncoder.encode(key, "UTF-8"), obj("grant_type" to "refresh_token", "refresh_token" to me.refresh)) as JSONObject
            tok = j.getString("id_token"); until = life(j, "expires_in")
            val r = j.optString("refresh_token")
            if (r.isNotEmpty() && r != me.refresh) { me.refresh = r; keep(me.json()) }
            return tok
        } catch (e: Fail) {
            if (e.code in setOf("TOKEN_EXPIRED", "USER_DISABLED", "USER_NOT_FOUND", "INVALID_REFRESH_TOKEN", "INVALID_GRANT")) { gone(); throw Fail("LOGIN_AGAIN") }
            throw e
        }
    }

    fun state(): JSONObject = obj("on" to (key.isNotEmpty() && project.isNotEmpty()), "email" to (a?.email ?: ""), "uid" to (a?.uid ?: ""), "ok" to (a?.ok ?: false))

    private fun good(email: String): String = email.trim().also { if (!Regex("[^\\s@]+@[^\\s@]+\\.[^\\s@]+").matches(it)) throw Fail("INVALID_EMAIL") }
    private fun verified(u: JSONObject) = u.optJSONArray("users")?.optJSONObject(0)?.optBoolean("emailVerified") ?: false

    fun signUp(email: String, pw: String): JSONObject {
        val m = good(email)
        if (pw.length < 8) throw Fail("WEAK_PASSWORD")
        enter(auth("signUp", "email" to m, "password" to pw, "returnSecureToken" to true), m, false)
        mail()
        return state()
    }

    fun logIn(email: String, pw: String): JSONObject {
        val m = good(email)
        if (pw.isEmpty()) throw Fail("MISSING_PASSWORD")
        val j = auth("signInWithPassword", "email" to m, "password" to pw, "returnSecureToken" to true)
        val ok = verified(auth("lookup", "idToken" to j.getString("idToken")))
        enter(j, j.optString("email").ifEmpty { m }, ok)
        if (!ok) try { mail() } catch (_: Fail) {}
        return state()
    }

    fun mail(): Boolean { auth("sendOobCode", "requestType" to "VERIFY_EMAIL", "idToken" to token()); return true }

    /** Did they open the link in the mail yet? */
    fun check(): JSONObject {
        var u: JSONObject? = null
        var again = false
        while (u == null) {
            try { u = auth("lookup", "idToken" to token(again)) } catch (e: Fail) {
                if (e.code !in setOf("USER_NOT_FOUND", "USER_DISABLED", "INVALID_ID_TOKEN", "TOKEN_EXPIRED")) throw e
                if (again || e.code[0] == 'U') { gone(); throw Fail("LOGIN_AGAIN") }
                again = true
            }
        }
        val me = a
        if (verified(u) && me != null && !me.ok) { token(true); me.ok = true; keep(me.json()) }
        return state()
    }

    /** The answer never tells whether an address has an account. */
    fun forgot(email: String): Boolean {
        val m = good(email)
        try { auth("sendOobCode", "requestType" to "PASSWORD_RESET", "email" to m) } catch (e: Fail) { if (e.code != "EMAIL_NOT_FOUND") throw e }
        return true
    }

    fun logOut(): JSONObject { gone(); return state() }

    // ---------- the library ----------
    private fun me() = db + "/users/" + (a ?: throw Fail("LOGGED_OUT")).uid
    private fun part(p: String, i: Int) = me() + "/parts/" + p + "_" + i
    private fun sha(b: ByteArray) = MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }.take(24)

    private fun info(d: JSONObject): Head {
        val f = d.optJSONObject("fields") ?: JSONObject()
        fun v(k: String, t: String) = f.optJSONObject(k)?.optString(t) ?: ""
        val parts = try { JSONObject(v("parts", "stringValue")) } catch (_: Exception) { JSONObject() }
        return Head(v("rev", "integerValue").toLongOrNull() ?: 0, v("at", "integerValue").toLongOrNull() ?: 0, v("device", "stringValue"), parts, d.optString("updateTime").ifEmpty { null })
    }

    private fun denied(e: Fail): Fail = when {
        e.status == "PERMISSION_DENIED" || e.http == 403 -> Fail("NOT_ALLOWED")
        e.status == "RESOURCE_EXHAUSTED" || e.http == 429 -> Fail("BUSY")
        else -> { if (e.http == 401) tok = ""; e }
    }

    /**
     * What the account has. [rev] is the number this phone saw last; the answer is {same: true} if nothing is newer.
     * "data" holds the parts as JSON text, so the page can read them exactly as the desktop wrote them.
     */
    fun pull(rev: Long): JSONObject {
        val t = token()
        var h = try { info(call("$store/v1/" + me(), null, t) as JSONObject) } catch (e: Fail) {
            if (e.http == 404) { head = Head(0, 0, "", JSONObject(), null); return obj("rev" to 0) }
            throw denied(e)
        }
        if (rev != 0L && h.rev == rev) { head = h; return obj("rev" to rev, "same" to true, "at" to h.at, "device" to h.device) }
        repeat(3) { // everything in one answer, so it always belongs together
            val names = JSONArray().put(me())
            for (p in PARTS) for (i in 0 until minOf(MAX_CHUNKS, h.parts.optJSONObject(p)?.optInt("n") ?: 0)) names.put(part(p, i))
            val list = try { call("$store/v1/$db:batchGet", obj("documents" to names), t) as JSONArray } catch (e: Fail) { throw denied(e) }
            val docs = HashMap<String, JSONObject>()
            for (i in 0 until list.length()) list.getJSONObject(i).optJSONObject("found")?.let { docs[it.getString("name")] = it }
            val k = info(docs[me()] ?: return obj("rev" to 0))
            if (k.rev != h.rev) { h = k; return@repeat }
            val data = JSONObject()
            for (p in PARTS) {
                val w = k.parts.optJSONObject(p) ?: continue
                val b = ByteArrayOutputStream()
                for (i in 0 until w.getInt("n")) b.write(Base64.getDecoder().decode(docs[part(p, i)]?.optJSONObject("fields")?.optJSONObject("b")?.optString("bytesValue") ?: ""))
                if (sha(b.toByteArray()) != w.optString("h")) throw Fail("DAMAGED")
                data.put(p, unzip(b.toByteArray()))
            }
            head = k
            return obj("rev" to k.rev, "data" to data, "at" to k.at, "device" to k.device)
        }
        throw Fail("BUSY")
    }

    /** Saves the parts (JSON text) that changed, all or nothing. {conflict: true} if another device was faster: pull again first. */
    fun push(data: JSONObject): JSONObject {
        val h = head ?: return obj("conflict" to true)
        val t = token()
        val parts = JSONObject(h.parts.toString())
        val writes = JSONArray()
        for (p in PARTS) {
            if (data.isNull(p)) continue
            val text = data.getString(p)
            val v = sha(text.toByteArray())
            if (parts.optJSONObject(p)?.optString("v") == v) continue
            val b = zip(text)
            val n = (b.size + CHUNK - 1) / CHUNK
            if (n > MAX_CHUNKS || text.length > MAX_TEXT) throw Fail("TOO_BIG")
            for (i in 0 until n) writes.put(obj("update" to obj("name" to part(p, i), "fields" to obj("b" to obj("bytesValue" to Base64.getEncoder().encodeToString(b.copyOfRange(i * CHUNK, minOf(b.size, (i + 1) * CHUNK))))))))
            for (i in n until (h.parts.optJSONObject(p)?.optInt("n") ?: 0)) writes.put(obj("delete" to part(p, i)))
            parts.put(p, obj("n" to n, "h" to sha(b), "v" to v))
        }
        if (writes.length() == 0) return obj("rev" to h.rev, "at" to h.at)
        val rev = h.rev + 1
        val at = System.currentTimeMillis()
        val fields = obj("v" to obj("integerValue" to "1"), "rev" to obj("integerValue" to "$rev"), "at" to obj("integerValue" to "$at"), "device" to obj("stringValue" to name.take(60)), "parts" to obj("stringValue" to parts.toString()))
        val all = JSONArray().put(obj("update" to obj("name" to me(), "fields" to fields), "currentDocument" to if (h.updated != null) obj("updateTime" to h.updated) else obj("exists" to false)))
        for (i in 0 until writes.length()) all.put(writes.get(i))
        try {
            val j = call("$store/v1/$db:commit", obj("writes" to all), t) as JSONObject
            head = Head(rev, at, name, parts, j.getJSONArray("writeResults").getJSONObject(0).getString("updateTime"))
            return obj("rev" to rev, "at" to at)
        } catch (e: Fail) {
            if (e.http == 409 || e.status in setOf("FAILED_PRECONDITION", "ABORTED", "ALREADY_EXISTS")) { head = null; return obj("conflict" to true) }
            throw denied(e)
        }
    }

    /** Removes the library and then the account itself. Asks for the password again. */
    fun remove(pw: String): Boolean {
        val me = a ?: throw Fail("LOGGED_OUT")
        val j = auth("signInWithPassword", "email" to me.email, "password" to pw, "returnSecureToken" to true)
        if (j.getString("localId") != me.uid) throw Fail("INVALID_LOGIN_CREDENTIALS")
        tok = j.getString("idToken"); until = System.currentTimeMillis() + 3000000
        if (me.ok) {
            val writes = JSONArray().put(obj("delete" to me()))
            for (p in PARTS) for (i in 0 until MAX_CHUNKS) writes.put(obj("delete" to part(p, i)))
            try { call("$store/v1/$db:commit", obj("writes" to writes), tok) } catch (e: Fail) { throw denied(e) }
        }
        auth("delete", "idToken" to j.getString("idToken"))
        gone()
        return true
    }

    companion object {
        private val PARTS = listOf("lib", "log", "set")
        private const val CHUNK = 900000
        private const val MAX_CHUNKS = 8
        private const val MAX_TEXT = 40_000_000

        private fun zip(t: String): ByteArray = ByteArrayOutputStream().also { o -> GZIPOutputStream(o).use { it.write(t.toByteArray()) } }.toByteArray()
        private fun unzip(b: ByteArray): String {
            val o = ByteArrayOutputStream()
            GZIPInputStream(b.inputStream()).use { g ->
                val buf = ByteArray(65536)
                while (true) { val n = g.read(buf); if (n < 0) break; o.write(buf, 0, n); if (o.size() > MAX_TEXT) throw Fail("TOO_BIG") }
            }
            return o.toString("UTF-8")
        }
    }
}
