package expo.modules.upiapps

import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream

private const val ICON_PX = 96

/**
 * The UPI apps installed on this phone (whatever answers a upi://pay link:
 * GPay, PhonePe, Paytm, BHIM, bank apps...), each with its own launcher icon
 * as a PNG data URI, and opening a UPI link in one chosen app.
 *
 * Package visibility: Cashfree's SDK manifest already declares the
 * <queries> intent for the upi scheme, merged into the app's manifest.
 */
class UpiAppsModule : Module() {
  private val pm: PackageManager?
    get() = appContext.reactContext?.packageManager

  override fun definition() = ModuleDefinition {
    Name("UpiApps")

    Function("list") {
      val pm = pm ?: return@Function emptyList<Map<String, String>>()
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("upi://pay"))
      val seen = HashSet<String>()
      pm.queryIntentActivities(intent, 0).mapNotNull { info ->
        val pkg = info.activityInfo.packageName
        if (!seen.add(pkg)) return@mapNotNull null
        val app = info.activityInfo.applicationInfo
        mapOf(
          "packageName" to pkg,
          "name" to pm.getApplicationLabel(app).toString(),
          "icon" to (iconOf(pm.getApplicationIcon(app)) ?: ""),
        )
      }
    }

    /** Opens `url` (upi://pay?...) in the app `packageName`; false when it is not there. */
    Function("open") { url: String, packageName: String ->
      val activity = appContext.currentActivity ?: throw CodedException("No activity")
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
        if (packageName.isNotEmpty()) setPackage(packageName)
      }
      try {
        activity.startActivity(intent)
        true
      } catch (e: Exception) {
        false
      }
    }
  }

  /** The launcher icon (adaptive ones too) as a small PNG data URI. */
  private fun iconOf(drawable: Drawable): String? = try {
    val bitmap = if (drawable is BitmapDrawable && drawable.bitmap != null) {
      Bitmap.createScaledBitmap(drawable.bitmap, ICON_PX, ICON_PX, true)
    } else {
      Bitmap.createBitmap(ICON_PX, ICON_PX, Bitmap.Config.ARGB_8888).also {
        val canvas = Canvas(it)
        drawable.setBounds(0, 0, ICON_PX, ICON_PX)
        drawable.draw(canvas)
      }
    }
    val out = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
    "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
  } catch (e: Exception) {
    null
  }
}
