package com.osamu.roseplayer

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.support.v4.media.session.MediaControllerCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.CopyOnWriteArraySet
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Follows whatever media app is playing (YouTube Music first) through Android's media sessions,
 * and sends it play / pause / skip / seek. Needs notification access: Android only hands other
 * apps' sessions to an app that holds it.
 */
object NowPlaying {
    const val YTM = "com.google.android.apps.youtube.music"
    const val ART_URL = "https://appassets.androidplatform.net/now/art.jpg"

    private val main = Handler(Looper.getMainLooper())
    private lateinit var app: Context
    private var msm: MediaSessionManager? = null
    private var listening = false

    @Volatile var controller: MediaController? = null
        private set
    @Volatile private var compat: MediaControllerCompat? = null
    private val listeners = CopyOnWriteArraySet<() -> Unit>()

    /** Album art of the current song, as served to the web UI and drawn on the widget. */
    @Volatile var artJpeg: ByteArray? = null
        private set
    @Volatile var artBitmap: Bitmap? = null
        private set
    @Volatile var artKey = 0
        private set
    private var artSource: Bitmap? = null

    fun init(ctx: Context) {
        if (!::app.isInitialized) app = ctx.applicationContext
    }

    fun hasAccess(ctx: Context): Boolean =
        NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.packageName)

    private fun component() = ComponentName(app, RoseListener::class.java)

    /** Connect (or reconnect) to the active media sessions. Cheap and safe to call often. */
    fun start(ctx: Context) {
        init(ctx)
        if (!hasAccess(app)) {
            if (controller != null) attach(null)
            return
        }
        val m = msm ?: (app.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager).also { msm = it }
        try {
            if (!listening) {
                m.addOnActiveSessionsChangedListener(sessionsChanged, component(), main)
                listening = true
            }
            pick(m.getActiveSessions(component()))
        } catch (e: Exception) {
            listening = false
            if (controller != null) attach(null)
        }
    }

    private val sessionsChanged = MediaSessionManager.OnActiveSessionsChangedListener { list ->
        safe { pick(list ?: emptyList()) }
    }

    fun sessions(): List<MediaController> = try {
        msm?.getActiveSessions(component()) ?: emptyList()
    } catch (e: SecurityException) {
        emptyList()
    }

    fun addListener(l: () -> Unit) { listeners.add(l) }
    fun removeListener(l: () -> Unit) { listeners.remove(l) }

    private fun prefs() = app.getSharedPreferences("rose", Context.MODE_PRIVATE)

    fun isPlaying(c: MediaController?): Boolean = when (c?.playbackState?.state) {
        PlaybackState.STATE_PLAYING, PlaybackState.STATE_BUFFERING, PlaybackState.STATE_CONNECTING,
        PlaybackState.STATE_FAST_FORWARDING, PlaybackState.STATE_REWINDING,
        PlaybackState.STATE_SKIPPING_TO_NEXT, PlaybackState.STATE_SKIPPING_TO_PREVIOUS,
        PlaybackState.STATE_SKIPPING_TO_QUEUE_ITEM -> true
        else -> false
    }

    /** The app the person picked in DEVICES, else YouTube Music, else whatever is playing. */
    private fun pick(list: List<MediaController>) {
        val pref = prefs().getString("source", null)
        val chosen = list.firstOrNull { it.packageName == pref }
            ?: list.firstOrNull { it.packageName == YTM }
            ?: list.firstOrNull { isPlaying(it) }
            ?: list.firstOrNull()
        if (chosen?.sessionToken != controller?.sessionToken) attach(chosen) else changed()
    }

    fun pickSource(pkg: String) {
        prefs().edit().putString("source", pkg).apply()
        main.post { pick(sessions()) }
    }

    private fun attach(c: MediaController?) {
        controller?.unregisterCallback(callback)
        compat?.unregisterCallback(compatCallback)
        controller = c
        compat = null
        if (c != null) {
            c.registerCallback(callback, main)
            compat = try {
                MediaControllerCompat(app, MediaSessionCompat.Token.fromToken(c.sessionToken)).also {
                    it.registerCallback(compatCallback, main)
                }
            } catch (e: Exception) {
                null
            }
        }
        updateArt()
        changed()
    }

    private val callback = object : MediaController.Callback() {
        override fun onMetadataChanged(metadata: MediaMetadata?) { updateArt(); changed() }
        override fun onPlaybackStateChanged(state: PlaybackState?) { changed() }
        override fun onAudioInfoChanged(info: MediaController.PlaybackInfo) { changed() }
        override fun onSessionDestroyed() { main.post { attach(null); start(app) } }
    }

    private val compatCallback = object : MediaControllerCompat.Callback() {
        override fun onShuffleModeChanged(shuffleMode: Int) { changed() }
        override fun onRepeatModeChanged(repeatMode: Int) { changed() }
        override fun onSessionReady() { changed() }
    }

    // Many updates arrive together (metadata, then state, then art); send one.
    private val fire = Runnable {
        listeners.forEach { safe { it() } }
        RoseWidget.updateAll(app)
    }
    private fun changed() {
        main.removeCallbacks(fire)
        main.postDelayed(fire, 80)
    }

    private fun updateArt() {
        val md = controller?.metadata
        val bmp = md?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
            ?: md?.getBitmap(MediaMetadata.METADATA_KEY_ART)
            ?: md?.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
        if (bmp != null && bmp === artSource) return
        artSource = bmp
        if (bmp == null) {
            artJpeg = null; artBitmap = null; return
        }
        try {
            val soft = if (bmp.config == Bitmap.Config.HARDWARE) bmp.copy(Bitmap.Config.ARGB_8888, false) else bmp
            val big = max(soft.width, soft.height)
            val scaled = if (big > 640) {
                val k = 640f / big
                Bitmap.createScaledBitmap(soft, (soft.width * k).roundToInt(), (soft.height * k).roundToInt(), true)
            } else soft
            val bytes = ByteArrayOutputStream().use { scaled.compress(Bitmap.CompressFormat.JPEG, 90, it); it.toByteArray() }
            artBitmap = scaled
            artJpeg = bytes
            artKey = bytes.contentHashCode()
        } catch (e: Exception) {
            artJpeg = null; artBitmap = null
        }
    }

    fun position(ps: PlaybackState?): Long {
        if (ps == null) return 0
        var p = ps.position
        if (ps.state == PlaybackState.STATE_PLAYING && ps.lastPositionUpdateTime > 0) {
            p += ((SystemClock.elapsedRealtime() - ps.lastPositionUpdateTime) * ps.playbackSpeed).toLong()
        }
        return max(0L, p)
    }

    fun appLabel(pkg: String): String = try {
        val pm = app.packageManager
        pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (e: Exception) {
        pkg
    }

    data class Snapshot(val title: String, val artist: String, val album: String, val playing: Boolean, val active: Boolean)

    fun snapshot(): Snapshot {
        val c = controller ?: return Snapshot("", "", "", false, false)
        val md = c.metadata
        return Snapshot(title(md), artist(md), md?.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: "", isPlaying(c), true)
    }

    private fun title(md: MediaMetadata?) =
        md?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: md?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE) ?: ""

    private fun artist(md: MediaMetadata?) =
        md?.getString(MediaMetadata.METADATA_KEY_ARTIST)
            ?: md?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
            ?: md?.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE) ?: ""

    fun stateJson(): String {
        val o = JSONObject()
        o.put("access", ::app.isInitialized && hasAccess(app))
        val c = controller
        if (c == null) {
            o.put("active", false)
            return o.toString()
        }
        val md = c.metadata
        val ps = c.playbackState
        val t = title(md)
        val a = artist(md)
        o.put("active", true)
        o.put("pkg", c.packageName)
        o.put("appName", appLabel(c.packageName))
        o.put("id", "$t|$a")
        o.put("title", t)
        o.put("artist", a)
        o.put("album", md?.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: "")
        o.put("durationMs", max(0L, md?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0L))
        o.put("positionMs", position(ps))
        o.put("playing", isPlaying(c))
        o.put("art", if (artJpeg != null) "$ART_URL?k=$artKey" else "")
        o.put("canSeek", ps != null && (ps.actions and PlaybackState.ACTION_SEEK_TO) != 0L)
        o.put("shuffle", shuffleState() ?: JSONObject.NULL)
        o.put("repeat", repeatState() ?: JSONObject.NULL)
        o.put("volume", volumePct())
        return o.toString()
    }

    private fun readyCompat(): MediaControllerCompat? = compat?.takeIf { it.isSessionReady }

    private fun shuffleState(): Boolean? = when (readyCompat()?.shuffleMode) {
        PlaybackStateCompat.SHUFFLE_MODE_NONE -> false
        PlaybackStateCompat.SHUFFLE_MODE_ALL, PlaybackStateCompat.SHUFFLE_MODE_GROUP -> true
        else -> null
    }

    private fun repeatState(): String? = when (readyCompat()?.repeatMode) {
        PlaybackStateCompat.REPEAT_MODE_NONE -> "off"
        PlaybackStateCompat.REPEAT_MODE_ONE -> "one"
        PlaybackStateCompat.REPEAT_MODE_ALL, PlaybackStateCompat.REPEAT_MODE_GROUP -> "all"
        else -> null
    }

    private fun audio() = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    fun volumePct(): Int {
        val pi = controller?.playbackInfo
        if (pi != null && pi.playbackType == MediaController.PlaybackInfo.PLAYBACK_TYPE_REMOTE && pi.maxVolume > 0) {
            return pi.currentVolume * 100 / pi.maxVolume
        }
        val am = audio()
        val mx = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        return am.getStreamVolume(AudioManager.STREAM_MUSIC) * 100 / mx
    }

    private fun setVolumePct(pct: Int) {
        val c = controller
        val pi = c?.playbackInfo
        if (pi != null && pi.playbackType == MediaController.PlaybackInfo.PLAYBACK_TYPE_REMOTE && pi.maxVolume > 0) {
            c.setVolumeTo((pct * pi.maxVolume / 100f).roundToInt(), 0)
            return
        }
        val am = audio()
        val mx = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        am.setStreamVolume(AudioManager.STREAM_MUSIC, (pct.coerceIn(0, 100) * mx / 100f).roundToInt(), 0)
    }

    /** A button the player app itself offers (e.g. in its notification) whose name mentions [word]. */
    private fun customAction(c: MediaController, word: String): String? =
        c.playbackState?.customActions?.firstOrNull {
            it.action.contains(word, ignoreCase = true) || it.name.toString().contains(word, ignoreCase = true)
        }?.action

    /** Runs a command. Returns "" when sent, or a sentence to show the person. */
    fun command(name: String, arg: String): String {
        val c = controller
        if (c == null) {
            if (name == "play" || name == "toggle") {
                openPlayer(app)
                return "Opening YouTube Music. Start a song there."
            }
            return if (hasAccess(app)) "Nothing is playing. Start a song in YouTube Music first."
            else "Rose Player needs notification access first. Tap ☰."
        }
        val t = c.transportControls
        when (name) {
            "play" -> t.play()
            "pause" -> t.pause()
            "toggle" -> if (isPlaying(c)) t.pause() else t.play()
            "next" -> t.skipToNext()
            "previous" -> t.skipToPrevious()
            // A real stop makes YouTube Music close its session, so pause and rewind instead.
            "stop" -> { t.pause(); t.seekTo(0) }
            "seek" -> t.seekTo(arg.toLongOrNull() ?: return "")
            "volume" -> setVolumePct(arg.toIntOrNull() ?: return "")
            "shuffle" -> {
                val k = readyCompat()
                if (k != null && k.shuffleMode != PlaybackStateCompat.SHUFFLE_MODE_INVALID) {
                    k.transportControls.setShuffleMode(
                        if (arg == "true") PlaybackStateCompat.SHUFFLE_MODE_ALL else PlaybackStateCompat.SHUFFLE_MODE_NONE
                    )
                } else {
                    val ca = customAction(c, "shuffle") ?: return "${appLabel(c.packageName)} doesn’t let other apps change shuffle."
                    t.sendCustomAction(ca, null)
                }
            }
            "repeat" -> {
                val k = readyCompat()
                if (k != null && k.repeatMode != PlaybackStateCompat.REPEAT_MODE_INVALID) {
                    k.transportControls.setRepeatMode(
                        when (arg) {
                            "one" -> PlaybackStateCompat.REPEAT_MODE_ONE
                            "all" -> PlaybackStateCompat.REPEAT_MODE_ALL
                            else -> PlaybackStateCompat.REPEAT_MODE_NONE
                        }
                    )
                } else {
                    val ca = customAction(c, "repeat") ?: return "${appLabel(c.packageName)} doesn’t let other apps change repeat."
                    t.sendCustomAction(ca, null)
                }
            }
            else -> return "Unknown command: $name"
        }
        changed()
        return ""
    }

    fun sourcesJson(): String {
        val arr = JSONArray()
        val cur = controller?.sessionToken
        for (s in sessions()) {
            arr.put(JSONObject().apply {
                put("pkg", s.packageName)
                put("name", appLabel(s.packageName))
                put("playing", isPlaying(s))
                put("current", s.sessionToken == cur)
                put("title", title(s.metadata))
            })
        }
        return arr.toString()
    }

    fun openPlayer(ctx: Context) {
        val launch = ctx.packageManager.getLaunchIntentForPackage(YTM)
            ?: Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$YTM"))
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try { ctx.startActivity(launch) } catch (e: Exception) { /* nothing to open it with */ }
    }
}
