package dev.sirovael.sovrn

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import java.net.URL

/**
 * Keeps SOVRN alive while music plays with the screen off and shows the
 * lock-screen / notification controls. The audio itself plays in the WebView.
 */
class PlaybackService : Service() {
    private lateinit var session: MediaSession
    private var title = ""
    private var artist = ""
    private var thumb = ""
    private var art: Bitmap? = null
    private var playing = false

    override fun onBind(i: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26)
            nm.createNotificationChannel(NotificationChannel(CH, "Playback", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        session = MediaSession(this, "SOVRN")
        session.setCallback(object : MediaSession.Callback() {
            override fun onPlay() = send("toggle")
            override fun onPause() = send("toggle")
            override fun onSkipToNext() = send("next")
            override fun onSkipToPrevious() = send("prev")
        })
        session.isActive = true
    }

    private fun send(cmd: String) { MainActivity.current?.command(cmd) }

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        instance = this
        i?.getStringExtra("cmd")?.let { send(it); update(); return START_NOT_STICKY }
        if (i != null && i.hasExtra("title"))
            set(i.getStringExtra("title") ?: "", i.getStringExtra("artist") ?: "", i.getStringExtra("thumb") ?: "", i.getBooleanExtra("playing", false))
        else update()
        return START_NOT_STICKY
    }

    fun set(t: String, a: String, th: String, p: Boolean) {
        title = t; artist = a; playing = p
        if (th != thumb) { thumb = th; art = null; loadArt(th) }
        update()
    }

    private fun loadArt(u: String) {
        if (!u.startsWith("http")) return
        Thread {
            try {
                val b = URL(u).openStream().use { BitmapFactory.decodeStream(it) }
                if (u == thumb) { art = b; update() }
            } catch (_: Exception) {}
        }.start()
    }

    private fun action(cmd: String, icon: Int, label: String, code: Int): Notification.Action {
        val pi = PendingIntent.getService(this, code, Intent(this, PlaybackService::class.java).putExtra("cmd", cmd),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return Notification.Action.Builder(Icon.createWithResource(this, icon), label, pi).build()
    }

    @Synchronized
    private fun update() {
        val md = MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
        art?.let { md.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it) }
        session.setMetadata(md.build())
        session.setPlaybackState(PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or
                PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS)
            .setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
            .build())

        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE)
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CH) else @Suppress("DEPRECATION") Notification.Builder(this)
        b.setSmallIcon(R.drawable.ic_stat)
            .setContentTitle(title.ifEmpty { "SOVRN" })
            .setContentText(artist)
            .setLargeIcon(art)
            .setContentIntent(open)
            .setOngoing(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(action("prev", android.R.drawable.ic_media_previous, "Previous", 1))
            .addAction(if (playing) action("toggle", android.R.drawable.ic_media_pause, "Pause", 2)
                       else action("toggle", android.R.drawable.ic_media_play, "Play", 2))
            .addAction(action("next", android.R.drawable.ic_media_next, "Next", 3))
            .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1, 2))
        val n = b.build()
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        else startForeground(1, n)
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        session.release()
        super.onDestroy()
    }

    companion object {
        const val CH = "playback"
        /** The running service; updates go straight to it so no new background start is needed. */
        @Volatile var instance: PlaybackService? = null
    }
}
