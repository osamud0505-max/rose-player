package com.osamu.roseplayer

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import android.util.Base64
import org.json.JSONObject
import java.io.File
import kotlin.math.min

/**
 * The disc picture and colors the widget uses. The web UI draws the chosen disc (it owns the disc
 * designs) and hands it over; the Song Cover disc is drawn here from the album art, so it stays
 * current while Rose Player is closed.
 */
object WidgetArt {
    private const val SIZE = 320
    private const val R_HOLE = 0.165f
    private const val R_PRINT = 0.41f
    private const val R_EDGE = 0.975f

    private var cacheKey = ""
    private var cache: Bitmap? = null

    private fun prefs(ctx: Context) = ctx.getSharedPreferences("rose", Context.MODE_PRIVATE)

    fun save(ctx: Context, id: String, discPng: String, lightPng: String, colorsJson: String) {
        fun write(name: String, dataUrl: String) {
            val b64 = dataUrl.substringAfter("base64,", "")
            if (b64.isEmpty()) return
            try { File(ctx.filesDir, name).writeBytes(Base64.decode(b64, Base64.DEFAULT)) } catch (e: Exception) { }
        }
        write("disc.png", discPng)
        write("light.png", lightPng)
        prefs(ctx).edit()
            .putString("disc", id)
            .putString("colors", colorsJson)
            .putLong("discStamp", System.currentTimeMillis())
            .apply()
        cacheKey = ""
    }

    fun color(ctx: Context, name: String, fallback: Int): Int = try {
        val hex = JSONObject(prefs(ctx).getString("colors", "{}") ?: "{}").optString(name, "")
        if (hex.isEmpty()) fallback else Color.parseColor(hex)
    } catch (e: Exception) {
        fallback
    }

    fun disc(ctx: Context): Bitmap? {
        val p = prefs(ctx)
        val id = p.getString("disc", "") ?: ""
        val song = id == "songcover"
        val key = "$id:${p.getLong("discStamp", 0)}:${if (song) NowPlaying.artKey else 0}"
        if (key == cacheKey && cache != null) return cache
        val bmp = if (song) NowPlaying.artBitmap?.let { songDisc(ctx, it) } else null
        val out = bmp ?: File(ctx.filesDir, "disc.png").takeIf { it.exists() }?.let { BitmapFactory.decodeFile(it.path) }
        cacheKey = key
        cache = out
        return out
    }

    /** The album art printed on a disc: art ring, frosted clear hub, see-through hole, lamp light. */
    private fun songDisc(ctx: Context, art: Bitmap): Bitmap {
        val s = SIZE.toFloat()
        val out = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
        val g = Canvas(out)
        val c = s / 2
        val r = s / 2
        val ring = Path().apply {
            fillType = Path.FillType.EVEN_ODD
            addCircle(c, c, r * R_EDGE, Path.Direction.CW)
            addCircle(c, c, r * R_PRINT, Path.Direction.CW)
        }
        val side = min(art.width, art.height)
        val src = android.graphics.Rect((art.width - side) / 2, (art.height - side) / 2, (art.width + side) / 2, (art.height + side) / 2)
        g.save()
        g.clipPath(ring)
        g.drawBitmap(art, src, RectF(0f, 0f, s, s), Paint(Paint.FILTER_BITMAP_FLAG))
        g.restore()
        val hub = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(90, 255, 255, 255) }
        g.drawPath(Path().apply {
            fillType = Path.FillType.EVEN_ODD
            addCircle(c, c, r * R_PRINT, Path.Direction.CW)
            addCircle(c, c, r * R_HOLE, Path.Direction.CW)
        }, hub)
        val rim = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(70, 255, 255, 255) }
        g.drawPath(Path().apply {
            fillType = Path.FillType.EVEN_ODD
            addCircle(c, c, r, Path.Direction.CW)
            addCircle(c, c, r * R_EDGE, Path.Direction.CW)
        }, rim)
        File(ctx.filesDir, "light.png").takeIf { it.exists() }?.let { BitmapFactory.decodeFile(it.path) }?.let {
            g.drawBitmap(it, null, RectF(0f, 0f, s, s), Paint(Paint.FILTER_BITMAP_FLAG))
        }
        g.drawCircle(c, c, r * R_HOLE, Paint(Paint.ANTI_ALIAS_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) })
        return out
    }
}
