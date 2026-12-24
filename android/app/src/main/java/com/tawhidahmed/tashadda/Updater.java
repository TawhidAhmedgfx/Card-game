package com.tawhidahmed.tashadda;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

/** Downloads a new version and hands it to Android. Android only accepts it when it carries the same signature as this app. */
final class Updater {
    static final int ALLOW = 4;
    private static final String TAG = "TashUpdate";
    private static WeakReference<MainActivity> page = new WeakReference<>(null);
    private static String wanted;
    private static boolean busy;
    private Updater() { }

    /** The page that hears how it goes. */
    static void show(MainActivity a) { page = new WeakReference<>(a); }
    static void tell(String state) { MainActivity a = page.get(); if (a != null) a.runOnUiThread(() -> a.js("window.onShellUpdate && onShellUpdate('" + state + "')")); }
    static void run(MainActivity a, String url) {
        show(a); wanted = url;
        if (busy) return;
        // Android asks once whether this app may install updates
        if (Build.VERSION.SDK_INT >= 26 && !a.getPackageManager().canRequestPackageInstalls()) {
            tell("allow");
            try { a.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())), ALLOW); } catch (Exception e) { tell("fail"); }
            return;
        }
        busy = true;
        Context c = a.getApplicationContext();
        new Thread(() -> { try { load(c, url); } catch (Exception e) { Log.w(TAG, "update failed", e); tell("fail"); } finally { busy = false; } }).start();
    }
    static void allowed(MainActivity a) { if (wanted != null && (Build.VERSION.SDK_INT < 26 || a.getPackageManager().canRequestPackageInstalls())) run(a, wanted); }

    private static void load(Context c, String url) throws Exception {
        tell("0");
        PackageInstaller all = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED); // no question when Android allows that
        int id = all.createSession(p);
        try (PackageInstaller.Session s = all.openSession(id)) {
            OkHttpClient http = new OkHttpClient.Builder().connectTimeout(20, TimeUnit.SECONDS).readTimeout(40, TimeUnit.SECONDS).build();
            try (Response r = http.newCall(new Request.Builder().url(url).build()).execute()) {
                if (!r.isSuccessful() || r.body() == null) throw new java.io.IOException("server said " + r.code());
                long size = r.body().contentLength(), done = 0; int shown = 0;
                try (InputStream in = r.body().byteStream(); OutputStream out = s.openWrite("plaxo", 0, size)) {
                    byte[] b = new byte[64 * 1024];
                    for (int n; (n = in.read(b)) > 0; ) {
                        out.write(b, 0, n); done += n;
                        int now = size > 0 ? (int) (done * 100 / size) : 50;
                        if (now >= shown + 2) { shown = now; tell(String.valueOf(now)); }
                    }
                    s.fsync(out);
                }
                if (size > 0 && done != size) throw new java.io.IOException("download stopped early");
            }
            tell("install");
            Intent back = new Intent(c, Done.class);
            s.commit(PendingIntent.getBroadcast(c, 7, back, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
        } catch (Exception e) { try { all.abandonSession(id); } catch (Exception ignored) { } throw e; }
    }

    /** Android's answer. Not reachable for other apps. */
    public static class Done extends BroadcastReceiver {
        @SuppressWarnings("deprecation") @Override public void onReceive(Context c, Intent i) {
            int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            Log.i(TAG, "status " + status + " " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
                Activity a = page.get();
                try { if (ask != null && a != null) a.startActivity(ask); else if (ask != null) c.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { Log.w(TAG, e); tell("fail"); }
            } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED || status == PackageInstaller.STATUS_SUCCESS) tell("done");
            else tell("fail");
        }
    }
}
