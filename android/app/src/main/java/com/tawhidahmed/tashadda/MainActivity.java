package com.tawhidahmed.tashadda;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.service.notification.StatusBarNotification;
import android.speech.tts.TextToSpeech;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;

/** Shows the app's own files, packed in the APK, and gives the page the phone features it needs. */
public class MainActivity extends Activity {
    private static final String HOST = "localhost";
    private FrameLayout root;
    private WebView web;
    private ImageView still;
    private boolean table;
    private String insets = "", target = "";
    private PermissionRequest waiting;
    private ValueCallback<Uri[]> picker;
    private TextToSpeech tts;
    private final Lan lan = new Lan(this);
    private boolean ttsReady;

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 31) getSplashScreen().setOnExitAnimationListener(v -> v.remove()); // Android's own fade would make the P blink away for a moment
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        root = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Shell(), "Shell");
        web.setWebViewClient(new Files());
        web.setWebChromeClient(new Chrome());
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        // The P stands still, exactly where the page will start to move it, until the page has something to show
        still = new ImageView(this);
        still.setImageResource(R.drawable.splash_p); still.setScaleType(ImageView.ScaleType.CENTER_INSIDE); still.setBackgroundColor(getColor(R.color.bg));
        root.addView(still, new FrameLayout.LayoutParams(-1, -1));
        root.postDelayed(this::uncover, 5000);
        setContentView(root);
        // The page draws behind the bars and keeps clear of them by itself. Only the keyboard moves it.
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, w) -> {
            Insets bars = w.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()), ime = w.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(0, 0, 0, ime.bottom);
            float d = getResources().getDisplayMetrics().density;
            insets = String.format(Locale.US, "for(const [k,v] of [['--sat',%.1f],['--sab',%.1f],['--sal',%.1f],['--sar',%.1f]])document.documentElement.style.setProperty(k,v+'px')", bars.top / d, ime.bottom > 0 ? 0 : bars.bottom / d, bars.left / d, bars.right / d);
            web.evaluateJavascript(insets, null);
            return WindowInsetsCompat.CONSUMED;
        });
        take(getIntent());
        page();
    }
    private void uncover() { if (still != null) { root.removeView(still); still = null; } }
    private final Runnable watch = () -> { if (Web.giveUp(this)) page(); };
    private void page() { Web.start(this); web.loadUrl("https://" + HOST + "/index.html"); root.removeCallbacks(watch); root.postDelayed(watch, 15_000); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); take(i); web.evaluateJavascript("window.onShellOpen && onShellOpen()", null); }
    /** Remembers where a tapped notification leads, until the page asks for it. */
    private void take(Intent i) {
        String o = i == null ? null : i.getStringExtra("open");
        Uri u = i == null ? null : i.getData(); // from Plaxo or a shared link, only in the app Dead Zone
        if (o == null && u != null && "deadzone".equals(u.getScheme()) && u.getPath() != null && u.getPath().matches("/join:\\d{5}")) { o = u.getPath().substring(1); i.setData(null); }
        boolean call = "call".equals(o);
        if (o != null && !o.isEmpty() && !call) target = o;
        if (i != null) i.removeExtra("open");
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(call); setTurnScreenOn(call); }
    }

    /** Serves the packed files as https://localhost, which the camera and microphone need. */
    private class Files extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost()) || u.getPort() != -1) return null;
            String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
            try { return new WebResourceResponse(mime(path), path.matches(".*\\.(html|js|css|webmanifest)") ? "utf-8" : null, Web.open(MainActivity.this, path)); }
            catch (Exception e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0])); }
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (HOST.equals(r.getUrl().getHost()) && r.getUrl().getPort() == -1) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { Log.w("Tash", e); }
            return true;
        }
        @Override public void onPageCommitVisible(WebView v, String url) { uncover(); }
        @Override public void onPageFinished(WebView v, String url) { if (!insets.isEmpty()) v.evaluateJavascript(insets, null); }
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    }
    private static String mime(String p) {
        String e = p.substring(p.lastIndexOf('.') + 1);
        switch (e) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "webp": return "image/webp";
            case "png": return "image/png";
            case "woff2": return "font/woff2";
            case "wav": return "audio/wav";
            case "mp3": return "audio/mpeg";
            case "webmanifest": return "application/manifest+json";
            default: return "application/octet-stream";
        }
    }

    private class Chrome extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest r) {
            runOnUiThread(() -> {
                if (!HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
                List<String> ask = new ArrayList<>();
                for (String x : r.getResources()) { String p = permission(x); if (p != null && !has(p)) ask.add(p); }
                if (ask.isEmpty()) { grant(r); return; }
                if (waiting != null) waiting.deny();
                waiting = r;
                requestPermissions(ask.toArray(new String[0]), 1);
            });
        }
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (picker != null) picker.onReceiveValue(null);
            picker = cb;
            try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), 2); }
            catch (Exception e) { picker = null; return false; }
            return true;
        }
    }
    private boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
    private static String permission(String resource) {
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        return null;
    }
    private void grant(PermissionRequest r) {
        List<String> ok = new ArrayList<>();
        for (String x : r.getResources()) { String p = permission(x); if (p != null && has(p)) ok.add(x); }
        if (ok.isEmpty()) r.deny(); else r.grant(ok.toArray(new String[0]));
    }
    @Override public void onRequestPermissionsResult(int code, @NonNull String[] names, @NonNull int[] results) { if (code == 1 && waiting != null) { PermissionRequest r = waiting; waiting = null; grant(r); } }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code == Updater.ALLOW) { Updater.allowed(this); return; }
        if (code != 2 || picker == null) return;
        picker.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[] { data.getData() } : null);
        picker = null;
    }

    /** What the page may ask of the phone. Mirrors src/native.ts. */
    private class Shell {
        @JavascriptInterface public void table(boolean on) {
            runOnUiThread(() -> {
                table = on;
                if (!on) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_USER); // the button below may have turned it
                else if (Store.zone(MainActivity.this)) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE); // Dead Zone is always played sideways
                keepAwake();
                fullScreen();
            });
        }
        /** Turns the screen even when the phone's own auto-rotate is off. */
        @JavascriptInterface public void rotate() {
            runOnUiThread(() -> setRequestedOrientation(Store.zone(MainActivity.this) || getResources().getConfiguration().orientation == Configuration.ORIENTATION_PORTRAIT ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT));
        }
        /** which of our two apps this is */
        @JavascriptInterface public String app() { return getString(R.string.app_kind); }
        @JavascriptInterface public void refresh(String server) { runOnUiThread(() -> Web.refresh(MainActivity.this, server)); }
        @JavascriptInterface public void restart() { runOnUiThread(MainActivity.this::page); }
        @JavascriptInterface public void ready() { Web.ready(MainActivity.this); }
        /** The phone's own share window, with every app that can send a text. */
        @JavascriptInterface public void share(String text) { runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null))); }
        @JavascriptInterface public void minimize() { runOnUiThread(() -> moveTaskToBack(true)); }
        @JavascriptInterface public void speak(String text, String lang) { runOnUiThread(() -> say(text, lang)); }
        @JavascriptInterface public void buzz(int ms) {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(Math.max(1, Math.min(500, ms)), VibrationEffect.DEFAULT_AMPLITUDE)); else v.vibrate(ms);
        }
        @JavascriptInterface public void bars(String color, boolean light) {
            runOnUiThread(() -> {
                try { root.setBackgroundColor(Color.parseColor(color)); web.setBackgroundColor(Color.parseColor(color)); } catch (Exception ignored) { }
                WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), root);
                c.setAppearanceLightStatusBars(light); c.setAppearanceLightNavigationBars(light);
            });
        }
        @JavascriptInterface public void signIn(String server, String token) {
            Store.of(MainActivity.this).edit().putString("server", server).putString("token", token).apply();
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !has(Manifest.permission.POST_NOTIFICATIONS) && !Store.of(MainActivity.this).getBoolean("asked", false)) { Store.of(MainActivity.this).edit().putBoolean("asked", true).apply(); requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 3); }
                NotifyService.sync(MainActivity.this);
            });
        }
        @JavascriptInterface public void signOut() { Store.of(MainActivity.this).edit().remove("token").apply(); runOnUiThread(() -> { NotifyService.sync(MainActivity.this); clear(); }); }
        @JavascriptInterface public void language(String lang) { Store.of(MainActivity.this).edit().putString("lang", lang).apply(); }
        @JavascriptInterface public void background(boolean on) { Store.of(MainActivity.this).edit().putBoolean("bg", on).apply(); runOnUiThread(() -> NotifyService.sync(MainActivity.this)); }
        @SuppressLint("BatteryLife") @JavascriptInterface public void battery() {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); }
                catch (Exception e) { startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); }
            });
        }
        @JavascriptInterface public boolean batteryOk() { return ((PowerManager) getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(getPackageName()); }
        @JavascriptInterface public void callAudio(boolean on, boolean speaker) { runOnUiThread(() -> route(on, speaker)); }
        @JavascriptInterface public String takeOpen() { String o = target; target = ""; return o; }
        @JavascriptInterface public void clearNotices() { runOnUiThread(MainActivity.this::clear); }
        // ----- playing by hotspot -----
        @JavascriptInterface public String lanHost(String json) { try { return lan.host(json); } catch (Exception e) { Log.w("Tash", "hotspot", e); return "{}"; } }
        @JavascriptInterface public void lanWho(String json) { lan.who(json); }
        @JavascriptInterface public void lanStop() { lan.stop(); }
        @JavascriptInterface public void lanFind(boolean on) { lan.find(on); }
        @JavascriptInterface public String lanJoin(String ip, int port) { try { return lan.join(ip, port); } catch (Exception e) { Log.w("Tash", "hotspot", e); return "{}"; } }
        @JavascriptInterface public void lanLeave() { lan.leave(); }
        @JavascriptInterface public String lanIps() { return lan.ips().toString(); }
        @JavascriptInterface public void lanUpdate() { lan.update(); }
        @JavascriptInterface public void netSettings(String what) { runOnUiThread(() -> lan.settings(what)); }
        @JavascriptInterface public String version() { return MainActivity.version(MainActivity.this); }
    }
    static String version(Context c) { try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (PackageManager.NameNotFoundException e) { return ""; } }
    /** at a table, and in the phone everybody plays on */
    void keepAwake() { if (table || lan.hosting()) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }
    void js(String code) { web.evaluateJavascript(code, null); }
    private void clear() { NotificationManager m = getSystemService(NotificationManager.class); for (StatusBarNotification n : m.getActiveNotifications()) if (n.getId() == 2) m.cancel(n.getTag(), 2); }
    private void route(boolean on, boolean speaker) {
        AudioManager a = getSystemService(AudioManager.class);
        Intent service = new Intent(this, CallService.class);
        try {
            if (!on) {
                if (Build.VERSION.SDK_INT >= 31) a.clearCommunicationDevice(); else a.setSpeakerphoneOn(false);
                a.setMode(AudioManager.MODE_NORMAL); stopService(service); return;
            }
            if (has(Manifest.permission.RECORD_AUDIO)) startService(service);
            a.setMode(AudioManager.MODE_IN_COMMUNICATION);
            if (Build.VERSION.SDK_INT >= 31) {
                AudioDeviceInfo best = null;
                for (AudioDeviceInfo d : a.getAvailableCommunicationDevices()) {
                    int t = d.getType();
                    if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_USB_HEADSET || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET) { best = d; break; }
                    if (t == (speaker ? AudioDeviceInfo.TYPE_BUILTIN_SPEAKER : AudioDeviceInfo.TYPE_BUILTIN_EARPIECE)) best = d;
                }
                if (best != null) a.setCommunicationDevice(best);
            } else a.setSpeakerphoneOn(speaker && !a.isWiredHeadsetOn());
        } catch (Exception e) { Log.w("Tash", "audio route", e); }
    }
    private void say(String text, String lang) {
        if (tts == null) { tts = new TextToSpeech(this, status -> { ttsReady = status == TextToSpeech.SUCCESS; if (ttsReady) say(text, lang); }); return; }
        if (!ttsReady) return;
        int got = lang.equals("bn") ? tts.setLanguage(new Locale("bn", "BD")) : tts.setLanguage(Locale.US);
        if (got < 0 && lang.equals("bn")) got = tts.setLanguage(new Locale("bn", "IN"));
        if (got < 0) { if (!lang.isEmpty()) Toast.makeText(this, lang.equals("bn") ? "ফোনে বাংলা ভয়েস নেই। ফোনের Text-to-speech সেটিংস থেকে নামাও।" : "This phone has no English voice installed.", Toast.LENGTH_LONG).show(); return; }
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "tutor");
    }
    private void fullScreen() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), root);
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (table) c.hide(WindowInsetsCompat.Type.systemBars()); else c.show(WindowInsetsCompat.Type.systemBars());
    }
    @Override protected void onStart() { super.onStart(); web.evaluateJavascript("window.onShellActive && onShellActive(true)", null); }
    @Override protected void onStop() { web.evaluateJavascript("window.onShellActive && onShellActive(false)", null); super.onStop(); }
    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has && table) fullScreen(); }
    @Override public void onBackPressed() { web.evaluateJavascript("window.onShellBack ? (onShellBack(), 1) : 0", r -> { if (!"1".equals(r)) moveTaskToBack(true); }); }
    @Override protected void onDestroy() {
        lan.end();
        if (tts != null) tts.shutdown();
        root.removeCallbacks(watch);
        route(false, false);
        root.removeView(web); web.destroy();
        super.onDestroy();
    }
}
