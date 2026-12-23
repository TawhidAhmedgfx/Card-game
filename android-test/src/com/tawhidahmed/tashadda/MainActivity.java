package com.tawhidahmed.tashadda;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Test build: shows the app's own web files, packed inside the APK, in a full-screen WebView. */
public class MainActivity extends Activity {
    private static final String HOST = "localhost";
    private WebView web;
    private boolean table;
    private PermissionRequest waiting;
    private ValueCallback<Uri[]> picker;
    private TextToSpeech tts;
    private boolean ttsReady;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Let the table use the whole screen beside a camera hole (Android 9+)
        if (Build.VERSION.SDK_INT >= 28) {
            try {
                WindowManager.LayoutParams p = getWindow().getAttributes();
                WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode").setInt(p, 1);
                getWindow().setAttributes(p);
            } catch (Exception ignored) { }
        }
        web = new WebView(this);
        web.setBackgroundColor(0xFF0A3220);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setLongClickable(false);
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
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** Serves the packed files as https://localhost, which the camera and microphone need. */
    private class Files extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
            try {
                return new WebResourceResponse(mime(path), path.matches(".*\\.(html|js|css|webmanifest)") ? "utf-8" : null, getAssets().open("www" + path));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new java.util.HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
            }
        }
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, String url) {
            if (HOST.equals(Uri.parse(url).getHost())) return false;
            open(url);
            return true;
        }
    }
    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }
    private void open(String url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(final PermissionRequest r) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (!HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
                    List<String> ask = new ArrayList<String>();
                    for (String x : r.getResources()) {
                        String p = permission(x);
                        if (p != null && checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) ask.add(p);
                    }
                    if (ask.isEmpty()) { grant(r); return; }
                    waiting = r;
                    requestPermissions(ask.toArray(new String[0]), 1);
                }
            });
        }
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (picker != null) picker.onReceiveValue(null);
            picker = cb;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("image/*");
            try { startActivityForResult(i, 2); } catch (Exception e) { picker = null; return false; }
            return true;
        }
    }
    private static String permission(String resource) {
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        return null;
    }
    private void grant(PermissionRequest r) {
        List<String> ok = new ArrayList<String>();
        for (String x : r.getResources()) {
            String p = permission(x);
            if (p != null && checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) ok.add(x);
        }
        if (ok.isEmpty()) r.deny(); else r.grant(ok.toArray(new String[0]));
    }
    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (waiting != null) { grant(waiting); waiting = null; }
    }
    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code != 2 || picker == null) return;
        picker.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[] { data.getData() } : null);
        picker = null;
    }

    /** The few phone features the web side asks for. */
    private class Shell {
        @JavascriptInterface
        public void table(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    table = on;
                    setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    fullScreen();
                }
            });
        }
        @JavascriptInterface
        public void minimize() {
            runOnUiThread(new Runnable() { @Override public void run() { moveTaskToBack(true); } });
        }
        @JavascriptInterface
        public void speak(final String text) {
            runOnUiThread(new Runnable() { @Override public void run() { say(text); } });
        }
    }
    private void say(final String text) {
        if (tts == null) {
            tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
                @Override public void onInit(int status) {
                    ttsReady = status == TextToSpeech.SUCCESS;
                    if (ttsReady) { tts.setLanguage(new Locale("bn", "BD")); tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "tutor"); }
                }
            });
        } else if (ttsReady) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "tutor");
    }
    private void fullScreen() {
        web.setSystemUiVisibility(table
            ? View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            : View.SYSTEM_UI_FLAG_VISIBLE);
    }
    @Override
    public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has && web != null) fullScreen(); }
    @Override
    public void onBackPressed() { web.evaluateJavascript("window.onShellBack && onShellBack()", null); }
    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        if (web != null) { ((android.view.ViewGroup) web.getParent()).removeView(web); web.destroy(); }
        super.onDestroy();
    }
}
