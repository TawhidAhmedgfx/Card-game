package com.tawhidahmed.tashadda;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import org.json.JSONObject;

/** Keeps one quiet connection to our own server, so messages, calls and invites arrive while the app is closed. */
public class NotifyService extends Service {
    private static final String TAG = "TashNotify";
    static final int ID = 1;
    private static final long BEAT = 9 * 60_000;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final OkHttpClient http = new OkHttpClient.Builder().connectTimeout(20, TimeUnit.SECONDS).readTimeout(0, TimeUnit.SECONDS).build();
    private WebSocket ws;
    private String key;          // the account this connection belongs to
    private int tries;
    private long heard;
    private static volatile long linkedAt; // when the server last spoke to us
    /** Is the connection alive, so that nobody else has to ask for news? */
    static boolean linked() { return linkedAt > 0 && SystemClock.elapsedRealtime() - linkedAt < 2 * BEAT; }
    private ConnectivityManager.NetworkCallback net;

    /** Starts or stops the service, whichever the settings ask for. */
    static void sync(Context c) {
        Intent i = new Intent(c, NotifyService.class); Check.plan(c);
        if (Store.token(c) == null || !Store.background(c)) { c.stopService(i); return; }
        try { ContextCompat.startForegroundService(c, i); } catch (Exception e) { Log.w(TAG, "not now: " + e); }
    }
    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager m = c.getSystemService(NotificationManager.class);
        boolean bn = Store.of(c).getString("lang", "bn").equals("bn");
        m.createNotificationChannel(new NotificationChannel("messages", bn ? "মেসেজ" : "Messages", NotificationManager.IMPORTANCE_HIGH));
        m.createNotificationChannel(new NotificationChannel("games", bn ? "খেলার ডাক" : "Game invites", NotificationManager.IMPORTANCE_HIGH));
        m.createNotificationChannel(new NotificationChannel("social", bn ? "কমেন্ট আর রিকোয়েস্ট" : "Comments and requests", NotificationManager.IMPORTANCE_DEFAULT));
        m.createNotificationChannel(new NotificationChannel("updates", bn ? "নতুন আপডেট" : "New versions", NotificationManager.IMPORTANCE_HIGH));
        NotificationChannel calls = new NotificationChannel("calls", bn ? "কল" : "Calls", NotificationManager.IMPORTANCE_HIGH);
        calls.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
        calls.enableVibration(true);
        calls.setVibrationPattern(new long[] { 0, 700, 500, 700, 500, 700 });
        m.createNotificationChannel(calls);
        NotificationChannel quiet = new NotificationChannel("quiet", bn ? "সংযোগ" : "Connection", NotificationManager.IMPORTANCE_MIN);
        quiet.setShowBadge(false);
        m.createNotificationChannel(quiet);
    }
    /** Every notification carries our logo: the small sign in the status bar and the full one beside the text. */
    static NotificationCompat.Builder look(Context c, String channel) {
        // Android puts several notices of one app into one heap, and a tap on that heap only opens the app. In Dead Zone every kind stands alone, so an invitation leads into the room
        return new NotificationCompat.Builder(c, channel).setGroup(Store.zone(c) ? channel : null).setSmallIcon(R.drawable.ic_stat_plaxo).setLargeIcon(BitmapFactory.decodeResource(c.getResources(), R.mipmap.ic_launcher)).setColor(ContextCompat.getColor(c, R.color.acc));
    }
    static PendingIntent open(Context c, String target, int code) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("open", target);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override public void onCreate() {
        super.onCreate();
        channels(this);
        Notification n = new NotificationCompat.Builder(this, "quiet").setGroup(Store.zone(this) ? "quiet" : null).setSmallIcon(R.drawable.ic_stat_plaxo).setColor(ContextCompat.getColor(this, R.color.acc)).setContentTitle(getString(R.string.app_name))
            .setContentText(Store.of(this).getString("lang", "bn").equals("bn") ? Store.zone(this) ? "বন্ধুদের ডাকের জন্য যুক্ত আছে" : "মেসেজ আর কলের জন্য যুক্ত আছে" : Store.zone(this) ? "Connected for invitations" : "Connected for messages and calls")
            .setContentIntent(open(this, "", ID)).setPriority(NotificationCompat.PRIORITY_MIN).setShowWhen(false).setOngoing(true).build();
        try { ServiceCompat.startForeground(this, ID, n, Build.VERSION.SDK_INT >= 34 ? android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING : 0); }
        catch (Exception e) { Log.w(TAG, "foreground refused: " + e); stopSelf(); return; }
        ConnectivityManager cm = getSystemService(ConnectivityManager.class);
        net = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(@NonNull Network n) { main.post(() -> { tries = 0; if (ws == null || SystemClock.elapsedRealtime() - heard > 30_000) connect(); }); }
            @Override public void onLost(@NonNull Network n) { main.post(() -> drop()); }
        };
        try { cm.registerDefaultNetworkCallback(net, main); } catch (Exception e) { net = null; }
    }
    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (Store.token(this) == null || !Store.background(this)) { stopSelf(); return START_NOT_STICKY; }
        String now = Store.server(this) + " " + Store.token(this);
        if (ws == null || !now.equals(key) || SystemClock.elapsedRealtime() - heard > 2 * BEAT + 60_000) connect(); else ws.send("ping");
        // Wakes the phone for a moment every nine minutes, otherwise the network closes a silent connection
        AlarmManager a = getSystemService(AlarmManager.class);
        a.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + BEAT, beat());
        return START_STICKY;
    }
    private PendingIntent beat() { return PendingIntent.getBroadcast(this, 9, new Intent(this, Wake.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }

    private void drop() { main.removeCallbacks(retry); if (ws != null) { WebSocket old = ws; ws = null; old.cancel(); } }
    private final Runnable retry = this::connect;
    private void connect() {
        drop();
        String server = Store.server(this), token = Store.token(this);
        if (server == null || token == null) return;
        key = server + " " + token; heard = SystemClock.elapsedRealtime();
        final WebSocket[] me = new WebSocket[1];
        me[0] = ws = http.newWebSocket(new Request.Builder().url(server.replaceFirst("^http", "ws") + "/ws").build(), new WebSocketListener() {
            @Override public void onOpen(@NonNull WebSocket w, @NonNull Response r) {
                try { w.send(new JSONObject().put("t", "auth").put("token", token).put("active", false).put("bg", true).put("v", Web.version(NotifyService.this)).put("app", Store.zone(NotifyService.this) ? "dz" : null).toString()); } catch (Exception e) { Log.w(TAG, e); }
            }
            @Override public void onMessage(@NonNull WebSocket w, @NonNull String text) { main.post(() -> { if (w == ws) { heard = linkedAt = SystemClock.elapsedRealtime(); tries = 0; if (!text.equals("pong")) receive(text); } }); }
            @Override public void onClosing(@NonNull WebSocket w, int code, @NonNull String why) { w.close(1000, null); lost(w); }
            @Override public void onFailure(@NonNull WebSocket w, @NonNull Throwable t, @Nullable Response r) { lost(w); }
        });
    }
    private void lost(WebSocket w) {
        main.post(() -> { if (w != ws) return; ws = null; linkedAt = 0; main.removeCallbacks(retry); main.postDelayed(retry, Math.min(5 * 60_000L, 2000L << Math.min(8, tries++))); });
    }
    private void receive(String text) {
        try {
            JSONObject m = new JSONObject(text);
            NotificationManager nm = getSystemService(NotificationManager.class);
            switch (m.getString("t")) {
                case "ready": Log.i(TAG, "ready"); break;
                case "logout": Store.of(this).edit().remove("token").apply(); stopSelf(); break;
                case "unnotice": nm.cancel(m.getString("tag"), 2); break;
                case "notice": show(this, m); if (m.has("ack") && ws != null) ws.send(new JSONObject().put("t", "got").put("ack", m.getString("ack")).toString()); break; // now the server may forget it
            }
        } catch (Exception e) { Log.w(TAG, "bad message", e); }
    }
    static void show(Context c, JSONObject m) throws Exception {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        String channel = m.getString("channel"), tag = m.getString("tag");
        boolean call = channel.equals("calls");
        PendingIntent go = open(c, m.getString("open"), tag.hashCode());
        NotificationCompat.Builder b = look(c, channel)
            .setContentTitle(m.getString("title")).setContentText(m.getString("body")).setStyle(new NotificationCompat.BigTextStyle().bigText(m.getString("body")))
            .setContentIntent(go).setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(call ? NotificationCompat.CATEGORY_CALL : channel.equals("social") ? NotificationCompat.CATEGORY_SOCIAL : NotificationCompat.CATEGORY_MESSAGE);
        if (call) b.setFullScreenIntent(go, true).setTimeoutAfter(45_000).setOngoing(true).setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
        else b.setDefaults(NotificationCompat.DEFAULT_ALL);
        Notification n = b.build();
        if (call) n.flags |= Notification.FLAG_INSISTENT; // keeps ringing until answered or over
        nm.notify(tag, 2, n);
        Log.i(TAG, "shown " + tag);
    }
    @Override public void onDestroy() {
        drop(); linkedAt = 0;
        ConnectivityManager cm = getSystemService(ConnectivityManager.class);
        if (net != null) try { cm.unregisterNetworkCallback(net); } catch (Exception ignored) { }
        getSystemService(AlarmManager.class).cancel(beat());
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent i) { return null; }
}
