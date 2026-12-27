package com.tawhidahmed.tashadda;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import androidx.core.app.NotificationCompat;

/** Restarts notifications after a reboot or an update, and keeps the connection alive while the phone sleeps. */
public class Wake extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        NotifyService.sync(c);
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) return;
        // Installing closes the app, so say that it is ready again
        NotifyService.channels(c);
        boolean bn = Store.of(c).getString("lang", "bn").equals("bn");
        try {
            c.getSystemService(NotificationManager.class).notify("update", 2, NotifyService.look(c, "updates").setContentTitle(c.getString(R.string.app_name) + (bn ? " আপডেট হয়ে গেছে" : " is up to date"))
                .setContentText(bn ? "খুলতে চাপো" : "Tap to open").setContentIntent(NotifyService.open(c, "", 8)).setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_HIGH).build());
        } catch (Exception e) { Log.w("TashUpdate", e); }
    }
}
