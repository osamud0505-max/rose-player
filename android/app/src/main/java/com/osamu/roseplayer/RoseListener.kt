package com.osamu.roseplayer

import android.service.notification.NotificationListenerService

/**
 * Exists only so Rose Player can hold notification access, which is what lets it see and control
 * YouTube Music's media session. It never reads, stores or changes any notification.
 */
class RoseListener : NotificationListenerService() {
    override fun onListenerConnected() {
        safe { NowPlaying.start(this) }
    }

    override fun onListenerDisconnected() {
        safe { NowPlaying.start(this) }
    }
}
