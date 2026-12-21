package dev.sirovael.sovrn

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.os.Handler
import android.os.Looper
import java.net.HttpURLConnection
import java.net.URL

/**
 * Downloads a new SOVRN APK from the GitHub release and hands it to Android's installer.
 * The first time, Android asks the user to allow SOVRN to install apps.
 */
object Updater {
    @Volatile private var busy = false

    /** Only APKs from this repository's releases are accepted. */
    private fun allowed(u: String) =
        u.startsWith("https://github.com/Sirovael/SOVRN-Android/releases/download/") && u.endsWith(".apk")

    fun start(ctx: Context, url: String, progress: (Int) -> Unit, done: (String?) -> Unit) {
        if (!allowed(url)) { done("bad update link"); return }
        if (busy) { done("already updating"); return }
        busy = true
        Thread {
            val pi = ctx.packageManager.packageInstaller
            var made = -1
            try {
                val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
                params.setAppPackageName(ctx.packageName)
                if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                val id = pi.createSession(params)
                made = id
                pi.openSession(id).use { s ->
                    var c = URL(url).openConnection() as HttpURLConnection
                    c.instanceFollowRedirects = true
                    c.connectTimeout = 15000; c.readTimeout = 30000
                    // GitHub sends release files from another host; follow that hop by hand.
                    var hops = 0
                    while (c.responseCode in 300..399 && hops++ < 5) {
                        val next = c.getHeaderField("Location") ?: break
                        c = URL(next).openConnection() as HttpURLConnection
                    }
                    if (c.responseCode != 200) throw Exception("download failed (${c.responseCode})")
                    val total = c.contentLengthLong
                    s.openWrite("sovrn.apk", 0, if (total > 0) total else -1).use { out ->
                        c.inputStream.use { inp ->
                            val buf = ByteArray(64 * 1024)
                            var got = 0L; var last = -1
                            while (true) {
                                val n = inp.read(buf); if (n < 0) break
                                out.write(buf, 0, n); got += n
                                if (total > 0) { val p = (got * 100 / total).toInt(); if (p != last) { last = p; progress(p) } }
                            }
                        }
                        s.fsync(out)
                    }
                    val intent = Intent(ctx, UpdateReceiver::class.java)
                    val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
                    s.commit(PendingIntent.getBroadcast(ctx, id, intent, flags).intentSender)
                }
                done(null)
            } catch (e: Exception) {
                if (made >= 0) try { pi.abandonSession(made) } catch (_: Exception) {}
                done(e.message ?: "update failed")
            } finally { busy = false }
        }.start()
    }
}

/** Gets the installer's answer; when Android needs the user to confirm, shows its screen. */
class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val confirm = (if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                               else i.getParcelableExtra(Intent.EXTRA_INTENT)) ?: return
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                ctx.startActivity(confirm)
            }
            PackageInstaller.STATUS_SUCCESS -> {}
            else -> MainActivity.current?.updateFailed(i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "install failed")
        }
    }
}

/**
 * Android closes an app while it is being replaced. After an update started from inside SOVRN, open it again;
 * where Android does not let an app open itself, show a notification that does it with one tap.
 */
class UpdatedReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        if (i.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        // installed by SOVRN's own updater, not by a file manager or a store (those offer to open the app themselves)
        val by = try {
            if (Build.VERSION.SDK_INT >= 30) ctx.packageManager.getInstallSourceInfo(ctx.packageName).installingPackageName
            else @Suppress("DEPRECATION") ctx.packageManager.getInstallerPackageName(ctx.packageName)
        } catch (_: Exception) { null }
        if (by != ctx.packageName) return
        val open = Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try { ctx.startActivity(open) } catch (_: Exception) {}
        val wait = goAsync()
        Handler(Looper.getMainLooper()).postDelayed({
            if (MainActivity.current == null) notify(ctx, open)
            wait.finish()
        }, 2500)
    }

    private fun notify(ctx: Context, open: Intent) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH, "Updates", NotificationManager.IMPORTANCE_HIGH))
        val v = ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName
        nm.notify(NOTE, Notification.Builder(ctx, CH).setSmallIcon(R.drawable.ic_stat)
            .setContentTitle("SOVRN $v is ready").setContentText("Tap to open it and see what's new")
            .setContentIntent(PendingIntent.getActivity(ctx, 9, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            .setAutoCancel(true).build())
    }

    companion object { const val CH = "updates"; const val NOTE = 9 }
}
