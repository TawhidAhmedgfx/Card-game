package com.tawhidahmed.tashadda;

import android.content.Context;
import android.content.SharedPreferences;

/** The few things the phone must remember while the app is closed. */
final class Store {
    private Store() { }
    /** the app that is only Dead Zone, not Plaxo */
    static boolean zone(Context c) { return "dz".equals(c.getString(R.string.app_kind)); }
    static SharedPreferences of(Context c) { return c.getSharedPreferences("app", Context.MODE_PRIVATE); }
    static String token(Context c) { return of(c).getString("token", null); }
    static String server(Context c) { return of(c).getString("server", null); }
    static boolean background(Context c) { return of(c).getBoolean("bg", true); }
}
