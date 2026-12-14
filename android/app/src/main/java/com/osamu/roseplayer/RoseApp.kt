package com.osamu.roseplayer

import android.app.Application
import android.os.Build
import java.io.File

/** Keeps the last crash on disk so the next launch can show it (there's no other way to see it without a computer). */
class RoseApp : Application() {
    override fun onCreate() {
        super.onCreate()
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, e ->
            try {
                val info = "Rose Player ${versionName()} · Android ${Build.VERSION.RELEASE} (SDK ${Build.VERSION.SDK_INT}) · ${Build.MANUFACTURER} ${Build.MODEL}\n" +
                    "Thread: ${thread.name}\n\n" + e.stackTraceToString()
                crashFile(this).writeText(info.take(20000))
            } catch (_: Throwable) { }
            previous?.uncaughtException(thread, e)
        }
    }

    private fun versionName(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: ""
    } catch (_: Throwable) { "" }

    companion object {
        fun crashFile(app: Application) = File(app.filesDir, "last_crash.txt")
    }
}
