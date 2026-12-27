package com.tawhidahmed.tashadda;

import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

/** Lets a voice chat go on when the screen turns off or another app is opened. */
public class CallService extends Service {
    @Override public int onStartCommand(Intent i, int flags, int id) {
        NotifyService.channels(this);
        boolean bn = Store.of(this).getString("lang", "bn").equals("bn");
        try {
            ServiceCompat.startForeground(this, 3, new NotificationCompat.Builder(this, "quiet").setSmallIcon(R.drawable.ic_stat_plaxo).setColor(androidx.core.content.ContextCompat.getColor(this, R.color.acc)).setContentTitle(bn ? "ভয়েস চলছে" : "Voice chat is on")
                .setContentText(bn ? "ফিরে যেতে চাপো" : "Tap to go back").setContentIntent(NotifyService.open(this, "", 3)).setOngoing(true).build(), Build.VERSION.SDK_INT >= 30 ? android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0);
        } catch (Exception e) { Log.w("TashCall", "foreground refused: " + e); stopSelf(); }
        return START_NOT_STICKY;
    }
    @Override public void onTaskRemoved(Intent i) { stopSelf(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
