package run.openbot.mobile.wear.art

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import androidx.core.graphics.createBitmap
import androidx.core.graphics.withSave
import run.openbot.mobile.wear.core.WatchColors
import run.openbot.mobile.wear.data.ComplicationData

enum class BuddyMood {
  Calm,
  Alert,
  Busy,
  Asleep,
  Away;

  companion object {
    fun of(data: ComplicationData): BuddyMood =
      when {
        data.isLocked -> Asleep
        !data.isReady -> Away
        data.count > 0 -> Alert
        data.workingCount > 0 -> Busy
        else -> Calm
      }
  }
}

data class BuddyBadge(val count: Int, val color: Int) {
  val label: String get() = if (count > BADGE_LIMIT) "$BADGE_LIMIT+" else count.toString()
  val labelColor: Int get() = if (color == WatchColors.ORANGE) Color.BLACK else Color.WHITE

  companion object {
    private const val BADGE_LIMIT = 99

    fun of(data: ComplicationData): BuddyBadge? {
      if (!data.isReady) return null
      if (data.count > 0) return BuddyBadge(data.count, WatchColors.ORANGE)
      if (data.unreadCount > 0) return BuddyBadge(data.unreadCount, WatchColors.BLUE)
      return null
    }
  }
}

object BuddyArt {
  val TOP: Int = Color.rgb(0.659f, 0.773f, 0.910f)
  val BOTTOM: Int = Color.rgb(0.431f, 0.565f, 0.722f)
  val INK: Int = Color.rgb(0.016f, 0f, 0.027f)

  private val LEFT =
    floatArrayOf(
      161.6f, 154.1f, 157.4f, 161.9f, 152.2f, 169f, 146f, 175.3f, 139f, 180.7f, 131.3f, 185.1f, 123.1f, 188.3f,
      114.5f, 190.4f, 105.7f, 191.2f, 96.9f, 190.9f, 88.2f, 189.2f, 79.8f, 186.5f, 71.9f, 182.5f, 64.7f, 177.5f,
      58.1f, 171.6f, 52.5f, 164.8f, 47.9f, 157.2f, 44.4f, 149.1f, 42f, 140.6f, 40.9f, 131.9f, 40.9f, 123f, 42.3f,
      114.3f, 44.8f, 105.8f, 48.4f, 97.8f, 53.2f, 90.4f, 58.9f, 83.6f, 65.5f, 77.8f, 72.9f, 72.9f, 80.9f, 69.1f,
      89.3f, 66.5f, 98f, 65f, 81.6f, 70.3f, 67.3f, 80.2f, 56.4f, 93.7f, 49.8f, 109.8f, 48f, 127.2f, 51.3f, 144.4f,
      59.3f, 159.9f, 71.4f, 172.6f, 86.6f, 181.2f, 103.6f, 185.2f, 121f, 184.2f, 137.3f, 178.2f, 151.2f, 167.9f,
      161.6f, 154.1f, 151.2f, 165.9f, 137.8f, 174.4f, 122.6f, 179f, 106.5f, 179.2f, 91f, 175.1f, 77.1f, 166.8f, 66f,
      155.1f, 58.5f, 140.8f, 55.2f, 125f, 56.4f, 109f, 61.8f, 93.9f, 71.1f, 80.9f, 83.5f, 71.1f, 98f, 65f, 85.4f,
      71.8f, 74.9f, 81.7f, 67.2f, 94.1f, 63f, 108.1f, 62.5f, 122.8f, 65.8f, 137.2f, 72.8f, 150.3f, 82.9f, 161.1f,
      95.4f, 168.9f, 109.5f, 173.3f, 124.1f, 173.8f, 138.3f, 170.6f, 151.1f, 163.8f, 161.6f, 154.1f, 151f, 161.8f,
      138.8f, 166.8f, 125.7f, 168.6f, 112.4f, 167.3f, 99.8f, 162.8f, 88.6f, 155.4f, 79.5f, 145.5f, 73.1f, 133.7f,
      69.7f, 120.7f, 69.6f, 107.3f, 72.6f, 94.3f, 78.6f, 82.5f, 87.3f, 72.6f, 98f, 65f, 92.2f, 70.1f, 87.1f, 75.9f,
      82.9f, 82.3f, 79.7f, 89.3f, 77.5f, 96.7f, 76.3f, 104.3f, 76.2f, 112f, 77.2f, 119.6f, 79.2f, 127f, 82.3f, 134.1f,
      86.3f, 140.6f, 91.2f, 146.6f, 96.9f, 151.8f, 103.2f, 156.1f, 110.1f, 159.5f, 117.4f, 161.9f, 125f, 163.3f,
      132.7f, 163.5f, 140.4f, 162.7f, 147.8f, 160.9f, 154.9f, 158f, 161.6f, 154.1f,
    )
  private val RIGHT =
    floatArrayOf(
      172f, 52f, 177.7f, 76.3f, 202f, 82f, 177.7f, 87.7f, 172f, 112f, 166.3f, 87.7f, 142f, 82f, 166.3f, 76.3f, 172f,
      52f, 172f, 112f, 172f, 82f, 142f, 82f, 202f, 82f,
    )
  private val BOUNDS = RectF(31f, 47f, 207f, 196f)
  private const val LINE_WIDTH = 9.5f
  private const val AWAY_ALPHA = 128
  private const val ICON_ZOOM = 1.35f
  private const val DOT_ALPHA = 0.6f

  fun face(mood: BuddyMood, side: Int, badge: BuddyBadge? = null, details: Boolean = true): Bitmap =
    draw(side, mood) { canvas, size ->
      val paint = Paint(Paint.ANTI_ALIAS_FLAG)
      paint.shader = LinearGradient(0f, 0f, 0f, size, TOP, BOTTOM, Shader.TileMode.CLAMP)
      canvas.drawCircle(size / 2, size / 2, size / 2, paint)
      val shownBadge = badge?.takeIf { details && it.count > 0 }
      val center = size / 2
      eyes(canvas, mood, size, center, center + size * (if (shownBadge != null) -0.1f else -0.02f), INK)
      when {
        shownBadge != null -> badge(canvas, shownBadge, size, center, center + size * 0.27f)
        details && mood == BuddyMood.Busy -> dots(canvas, size, center, center + size * 0.26f, INK)
      }
    }

  fun eyes(mood: BuddyMood, side: Int, ink: Int = Color.WHITE): Bitmap =
    draw(side, mood) { canvas, size ->
      canvas.withSave {
        scale(ICON_ZOOM, ICON_ZOOM, size / 2, size / 2)
        eyes(this, mood, size, size / 2, size / 2 - size * 0.02f, ink)
      }
    }

  private fun draw(side: Int, mood: BuddyMood, content: (Canvas, Float) -> Unit): Bitmap {
    val bitmap = createBitmap(side, side)
    val canvas = Canvas(bitmap)
    val size = side.toFloat()
    if (mood == BuddyMood.Away) {
      val layer = canvas.saveLayerAlpha(0f, 0f, size, size, AWAY_ALPHA)
      content(canvas, size)
      canvas.restoreToCount(layer)
    } else {
      content(canvas, size)
    }
    return bitmap
  }

  private fun eyes(canvas: Canvas, mood: BuddyMood, side: Float, centerX: Float, centerY: Float, ink: Int) {
    if (mood == BuddyMood.Asleep) {
      closedEyes(canvas, RectF(centerX - side * 0.3f, centerY - side * 0.07f, centerX + side * 0.3f, centerY + side * 0.07f), ink)
      return
    }
    val x = centerX + if (mood == BuddyMood.Busy) side * 0.05f else 0f
    val frame = RectF(x - side * 0.33f, centerY - side * 0.19f, x + side * 0.33f, centerY + side * 0.19f)
    canvas.withSave {
      if (mood == BuddyMood.Alert) scale(1.12f, 1.12f, frame.centerX(), frame.centerY())
      openEyes(this, frame, ink)
    }
  }

  private fun openEyes(canvas: Canvas, rect: RectF, ink: Int) {
    val scale = minOf(rect.width() / BOUNDS.width(), rect.height() / BOUNDS.height())
    val dx = rect.centerX() - BOUNDS.centerX() * scale
    val dy = rect.centerY() - BOUNDS.centerY() * scale
    val path = Path()
    for (values in listOf(LEFT, RIGHT)) {
      for (index in values.indices step 2) {
        val px = values[index] * scale + dx
        val py = values[index + 1] * scale + dy
        if (index == 0) path.moveTo(px, py) else path.lineTo(px, py)
      }
    }
    canvas.drawPath(path, stroke(ink, LINE_WIDTH * scale))
  }

  private fun closedEyes(canvas: Canvas, rect: RectF, ink: Int) {
    val eye = rect.width() * 0.36f
    val gap = rect.width() - eye * 2
    val path = Path()
    for (start in listOf(rect.left, rect.left + eye + gap)) {
      path.moveTo(start, rect.centerY())
      path.quadTo(start + eye / 2, rect.centerY() + rect.height() * 0.9f, start + eye, rect.centerY())
    }
    canvas.drawPath(path, stroke(ink, rect.width() * 0.09f))
  }

  private fun badge(canvas: Canvas, badge: BuddyBadge, side: Float, centerX: Float, centerY: Float) {
    val text =
      Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = badge.labelColor
        textSize = side * 0.24f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        textAlign = Paint.Align.CENTER
      }
    val width = maxOf(text.measureText(badge.label) + side * 0.16f, side * 0.36f)
    val height = side * 0.3f
    val pill = RectF(centerX - width / 2, centerY - height / 2, centerX + width / 2, centerY + height / 2)
    canvas.drawRoundRect(pill, height / 2, height / 2, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = badge.color })
    val baseline = centerY - (text.descent() + text.ascent()) / 2
    canvas.drawText(badge.label, centerX, baseline, text)
  }

  private fun dots(canvas: Canvas, side: Float, centerX: Float, centerY: Float, ink: Int) {
    val dot = side * 0.08f
    val spacing = side * 0.05f
    val paint =
      Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = ink
        alpha = (DOT_ALPHA * 255).toInt()
      }
    val start = centerX - (dot * 3 + spacing * 2) / 2 + dot / 2
    for (index in 0 until 3) canvas.drawCircle(start + index * (dot + spacing), centerY, dot / 2, paint)
  }

  private fun stroke(ink: Int, width: Float): Paint =
    Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = ink
      style = Paint.Style.STROKE
      strokeWidth = width
      strokeCap = Paint.Cap.ROUND
      strokeJoin = Paint.Join.ROUND
    }
}
