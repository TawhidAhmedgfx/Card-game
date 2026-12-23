package com.tawhidahmed.tashadda;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Restarts notifications after a reboot or an update, and keeps the connection alive while the phone sleeps. */
public class Wake extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { NotifyService.sync(c); }
}
