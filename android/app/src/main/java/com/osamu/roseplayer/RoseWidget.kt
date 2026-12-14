package com.osamu.roseplayer

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/** Home-screen widget: the disc, song and artist on a little LCD, and prev / play-pause / next. */
class RoseWidget : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        safe { NowPlaying.start(context) }
        safe { render(context, manager, ids) }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val cmd = when (intent.action) {
            ACT_PREV -> "previous"
            ACT_TOGGLE -> "toggle"
            ACT_NEXT -> "next"
            else -> return
        }
        safe { NowPlaying.start(context) }
        safe { NowPlaying.command(cmd, "") }
        updateAll(context)
    }

    companion object {
        private const val ACT_PREV = "com.osamu.roseplayer.PREV"
        private const val ACT_TOGGLE = "com.osamu.roseplayer.TOGGLE"
        private const val ACT_NEXT = "com.osamu.roseplayer.NEXT"

        fun updateAll(ctx: Context) {
            val mgr = safe { AppWidgetManager.getInstance(ctx) } ?: return
            val ids = safe { mgr.getAppWidgetIds(ComponentName(ctx, RoseWidget::class.java)) } ?: return
            if (ids.isNotEmpty()) safe { render(ctx, mgr, ids) }
        }

        private fun broadcast(ctx: Context, action: String, code: Int): PendingIntent =
            PendingIntent.getBroadcast(
                ctx, code, Intent(ctx, RoseWidget::class.java).setAction(action),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

        private fun activity(ctx: Context, intent: Intent, code: Int): PendingIntent =
            PendingIntent.getActivity(ctx, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        fun render(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
            NowPlaying.init(ctx)
            val s = NowPlaying.snapshot()
            val access = NowPlaying.hasAccess(ctx)
            val v = RemoteViews(ctx.packageName, R.layout.widget_rose)

            v.setTextViewText(R.id.w_title, s.title.ifEmpty { if (access) "Nothing playing" else "Set up Rose Player" })
            v.setTextViewText(
                R.id.w_artist,
                s.artist.ifEmpty { if (access) "Start a song in YouTube Music" else "Tap to allow notification access" }
            )
            v.setImageViewResource(R.id.w_play, if (s.playing) R.drawable.ic_w_pause else R.drawable.ic_w_play)
            v.setContentDescription(R.id.w_play, if (s.playing) "Pause" else "Play")

            val disc = WidgetArt.disc(ctx)
            if (disc != null) v.setImageViewBitmap(R.id.w_disc, disc) else v.setImageViewResource(R.id.w_disc, R.drawable.ic_launcher_fg)

            // theme colors handed over by the app (Rosewater until it has run once)
            v.setInt(R.id.w_bg, "setColorFilter", WidgetArt.color(ctx, "shell", ctx.getColor(R.color.shell)))
            v.setInt(R.id.w_lcd, "setColorFilter", WidgetArt.color(ctx, "lcdBg", ctx.getColor(R.color.lcd_bg)))
            val fg = WidgetArt.color(ctx, "lcdFg", ctx.getColor(R.color.lcd_fg))
            v.setTextColor(R.id.w_title, fg)
            v.setTextColor(R.id.w_artist, fg)
            v.setTextColor(R.id.w_label, WidgetArt.color(ctx, "ink", ctx.getColor(R.color.ink)))
            v.setInt(R.id.w_led, "setColorFilter", if (s.playing) WidgetArt.color(ctx, "accent", 0xFFE0788E.toInt()) else 0x55000000)

            val open = activity(ctx, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), 10)
            v.setOnClickPendingIntent(R.id.w_disc, open)
            v.setOnClickPendingIntent(R.id.w_info, open)
            v.setOnClickPendingIntent(R.id.w_prev, broadcast(ctx, ACT_PREV, 1))
            v.setOnClickPendingIntent(R.id.w_next, broadcast(ctx, ACT_NEXT, 3))
            // With nothing playing, play opens YouTube Music (a widget can't start an app from the background).
            val ytm = ctx.packageManager.getLaunchIntentForPackage(NowPlaying.YTM)
            v.setOnClickPendingIntent(
                R.id.w_play,
                if (!s.active && access && ytm != null) activity(ctx, ytm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), 11)
                else if (!access) open
                else broadcast(ctx, ACT_TOGGLE, 2)
            )
            mgr.updateAppWidget(ids, v)
        }
    }
}
