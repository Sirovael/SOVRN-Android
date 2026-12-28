package dev.sirovael.sovrn

import android.content.Context
import android.content.pm.ApplicationInfo
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Accounts on the phone: keeps the login on disk, locked with a key that never leaves the phone's key store,
 * and runs the commands of the page (see "accounts" in shim.js) one after the other on a thread of its own.
 */
class Account private constructor(ctx: Context) {
    // no backup: a login or a sync state from another phone would be wrong here
    private val dir: File = ctx.noBackupFilesDir
    private val login = File(dir, "account.bin")
    private val base = File(dir, "account-base.json")
    private val old = File(dir, "other-libraries")
    private val run = Executors.newSingleThreadExecutor()
    private val cloud: Cloud

    init {
        // Tests: a debug build uses the stand-in server whose address is in files/cloud (never in a release).
        val test = if (ctx.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) try { File(ctx.filesDir, "cloud").readText().trim() } catch (_: Exception) { "" } else ""
        cloud = Cloud(if (test.isEmpty()) KEY else "test", if (test.isEmpty()) PROJECT else "demo-sovrn", test, "Android phone",
            load = { if (login.exists()) unlock(login.readBytes()) else null },
            keep = { t -> try { if (t == null) login.delete() else write(login, lock(t)) } catch (_: Exception) {} })
    }

    private fun write(f: File, b: ByteArray) {
        val t = File(f.path + ".tmp")
        t.writeBytes(b)
        if (!t.renameTo(f)) throw java.io.IOException("not saved")
    }

    // ---------- the lock on the login ----------
    private fun secret(): SecretKey {
        val s = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (s.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        g.init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
        return g.generateKey()
    }

    private fun lock(t: String): ByteArray {
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, secret()) }
        return byteArrayOf(c.iv.size.toByte()) + c.iv + c.doFinal(t.toByteArray())
    }

    private fun unlock(b: ByteArray): String {
        val n = b[0].toInt()
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, secret(), GCMParameterSpec(128, b, 1, n)) }
        return String(c.doFinal(b, 1 + n, b.size - 1 - n))
    }

    // ---------- commands of the page ----------
    /** Runs one command and gives [done] the answer as JSON text: {"v": result} or {"err": code}. */
    fun command(what: String, args: String, done: (String) -> Unit) {
        run.execute {
            val r = JSONObject()
            try {
                val a = JSONArray(args)
                r.put("v", when (what) {
                    "state" -> cloud.state()
                    "up" -> cloud.signUp(a.optString(0), a.optString(1))
                    "in" -> cloud.logIn(a.optString(0), a.optString(1))
                    "mail" -> cloud.mail()
                    "check" -> cloud.check()
                    "forgot" -> cloud.forgot(a.optString(0))
                    "out" -> cloud.logOut()
                    "remove" -> cloud.remove(a.optString(0))
                    "pull" -> cloud.pull(a.optLong(0))
                    "push" -> cloud.push(a.getJSONObject(0))
                    "base" -> if (base.exists()) base.readText() else JSONObject.NULL
                    "base-save" -> { if (a.isNull(0)) base.delete() else write(base, a.getString(0).toByteArray()); true }
                    else -> throw Cloud.Fail("UNKNOWN")
                })
            } catch (e: Cloud.Fail) { r.remove("v"); r.put("err", e.code) } catch (e: Exception) { r.remove("v"); r.put("err", "UNKNOWN") }
            done(r.toString())
        }
    }

    // ---------- the library that was here before somebody else logged in ----------
    fun keepOld(text: String): Boolean = try {
        old.mkdirs()
        write(File(old, "sovrn-library-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd-HHmmss")) + ".json"), text.toByteArray())
        true
    } catch (_: Exception) { false }

    /** Name and text of the newest one, or null. */
    fun newestOld(): Pair<String, String>? = old.listFiles { f -> f.name.endsWith(".json") }?.maxByOrNull { it.name }?.let { it.name to it.readText() }

    companion object {
        // Both values are public by design; the rules on the server decide who may read what.
        private const val KEY = "AIzaSyBEF8uN9rovZUrbr1F2XyfZ4HJlGJJ4Kv8"
        private const val PROJECT = "sovrn-22b3d"
        private const val ALIAS = "sovrn-login"
        @Volatile private var one: Account? = null
        fun of(ctx: Context): Account = one ?: synchronized(this) { one ?: Account(ctx.applicationContext).also { one = it } }
    }
}
