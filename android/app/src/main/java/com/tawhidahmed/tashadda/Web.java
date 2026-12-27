package com.tawhidahmed.tashadda;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Base64;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.cert.CertificateFactory;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The files the app shows: those packed in the APK, or newer ones from our server. files.json lists every file with its
 * SHA-256 and size, so a new version is only the few files that changed, and Android has nothing to install.
 * Fetched files are stored under their SHA-256. A version that does not open is thrown away again.
 */
final class Web {
    private static final String TAG = "TashWeb";
    private static JSONObject packed;
    private static volatile JSONObject active; // null while the packed files are in use
    private static volatile boolean busy, trial; // trial = a fetched version that has not yet said that it runs
    private Web() { }

    private static File dir(Context c) { File d = new File(c.getFilesDir(), "web"); d.mkdirs(); return d; }
    private static File list(Context c) { return new File(dir(c), "files.json"); }
    private static String text(InputStream in) throws IOException {
        try (InputStream i = in) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n); return new String(o.toByteArray(), StandardCharsets.UTF_8); }
    }
    private static synchronized JSONObject packed(Context c) throws Exception { if (packed == null) packed = new JSONObject(text(c.getAssets().open("www/files.json"))); return packed; }
    static boolean newer(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < 3; i++) { int p = i < x.length ? Integer.parseInt(x[i]) : 0, q = i < y.length ? Integer.parseInt(y[i]) : 0; if (p != q) return p > q; }
        return false;
    }
    private static boolean inApk(Context c, String path, String sha) throws Exception { JSONArray f = packed(c).getJSONObject("files").optJSONArray(path); return f != null && sha.equals(f.getString(0)); }

    /** The version the person really uses, also asked while the app itself is closed. */
    static String version(Context c) {
        try {
            JSONObject m = active; String own = packed(c).getString("version");
            if (m == null && list(c).exists()) { m = new JSONObject(text(new FileInputStream(list(c)))); if (!m.getString("version").equals(Store.of(c).getString("webOk", ""))) m = null; }
            return m != null && newer(m.getString("version"), own) ? m.getString("version") : own;
        } catch (Exception e) { return MainActivity.version(c); }
    }
    /** Chooses the files each time the page opens. */
    static void start(Context c) {
        active = null; trial = false;
        if (!list(c).exists()) return;
        SharedPreferences s = Store.of(c);
        try {
            JSONObject m = new JSONObject(text(new FileInputStream(list(c)))), files = m.getJSONObject("files");
            String v = m.getString("version");
            if (!newer(v, packed(c).getString("version"))) throw new IOException("the app itself is as new as " + v);
            boolean works = v.equals(s.getString("webOk", ""));
            int tries = s.getInt("webTries", 0);
            if (!works && tries >= 2) throw new IOException(v + " did not open");
            for (Iterator<String> i = files.keys(); i.hasNext(); ) {
                String path = i.next(); JSONArray f = files.getJSONArray(path);
                if (!inApk(c, path, f.getString(0)) && new File(dir(c), f.getString(0)).length() != f.getLong(1)) throw new IOException("incomplete: " + path);
            }
            if (!works) s.edit().putInt("webTries", tries + 1).commit();
            active = m; trial = !works;
            Log.i(TAG, "showing " + v);
        } catch (Exception e) { Log.w(TAG, "using the packed files: " + e.getMessage()); list(c).delete(); }
    }
    static InputStream open(Context c, String path) throws Exception {
        JSONObject m = active;
        if (path.equals("/files.json") || path.equals("/files.sig")) return m == null ? c.getAssets().open("www" + path) : new FileInputStream(new File(dir(c), path.substring(1))); // for somebody in the same hotspot whose app is older
        if (m == null) return c.getAssets().open("www" + path);
        JSONArray f = m.getJSONObject("files").optJSONArray(path);
        if (f == null) throw new FileNotFoundException(path);
        return inApk(c, path, f.getString(0)) ? c.getAssets().open("www" + path) : new FileInputStream(new File(dir(c), f.getString(0)));
    }
    /** A new version that stays silent is broken: back to the packed files. True when the page has to open again. */
    static boolean giveUp(Context c) {
        if (!trial) return false;
        Log.w(TAG, "the new version did not open, going back"); list(c).delete(); active = null; trial = false; return true;
    }
    /** The page runs. Keep this version and drop what it does not need. */
    static void ready(Context c) {
        trial = false;
        try {
            JSONObject m = active; Set<String> keep = new HashSet<>();
            if (m != null) {
                Store.of(c).edit().putString("webOk", m.getString("version")).putInt("webTries", 0).apply();
                JSONObject files = m.getJSONObject("files"); keep.add("files.json"); keep.add("files.sig");
                for (Iterator<String> i = files.keys(); i.hasNext(); ) keep.add(files.getJSONArray(i.next()).getString(0));
            }
            File[] all = dir(c).listFiles();
            if (!busy && all != null) for (File f : all) if (!keep.contains(f.getName())) f.delete();
        } catch (Exception e) { Log.w(TAG, e); }
    }

    /** Fetches the new version. When the Android part changed too, the whole app is installed instead. */
    static void refresh(MainActivity a, String server) {
        Updater.show(a);
        if (busy) return;
        busy = true;
        Context c = a.getApplicationContext();
        new Thread(() -> {
            try { fetch(a, c, server); } catch (Exception e) { Log.w(TAG, "update failed", e); Updater.tell("fail"); } finally { busy = false; }
        }).start();
    }
    private static void fetch(MainActivity a, Context c, String server) throws Exception {
        Updater.tell("0");
        OkHttpClient http = new OkHttpClient.Builder().connectTimeout(20, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS).build();
        JSONObject m; String raw, sig = ""; boolean near = server.startsWith("http://localhost:") && server.indexOf('/', 17) > 0; // from the phone of a friend, not from our server
        try (Response r = http.newCall(new Request.Builder().url(server + "/files.json?t=" + System.currentTimeMillis()).build()).execute()) {
            if (!r.isSuccessful() || r.body() == null) throw new IOException("server said " + r.code());
            m = new JSONObject(raw = r.body().string());
        }
        try (Response r = http.newCall(new Request.Builder().url(server + "/files.sig?t=" + System.currentTimeMillis()).build()).execute()) { if (r.isSuccessful() && r.body() != null) sig = r.body().string().trim(); } catch (IOException e) { if (near) throw e; }
        if (near && !ours(c, raw, sig)) throw new IOException("this list was not made by us");
        if (!newer(m.getString("version"), version(c))) throw new IOException("the server still has " + m.getString("version"));
        if (newer(m.getString("shell"), MainActivity.version(c))) { if (near) { Updater.tell("apk"); return; } a.runOnUiThread(() -> Updater.run(a, server + (Store.zone(a) ? "/app?k=dz" : "/app"))); return; }
        JSONObject files = m.getJSONObject("files"); Map<String, String> need = new LinkedHashMap<>(); long total = 0, done = 0; int shown = 0;
        for (Iterator<String> i = files.keys(); i.hasNext(); ) {
            String path = i.next(), sha = files.getJSONArray(path).getString(0); long size = files.getJSONArray(path).getLong(1);
            if (!sha.matches("[0-9a-f]{64}")) throw new IOException("bad list");
            if (inApk(c, path, sha) || new File(dir(c), sha).length() == size || need.containsKey(sha)) continue;
            need.put(sha, path); total += size;
        }
        Log.i(TAG, m.getString("version") + ": " + need.size() + " files, " + total + " bytes");
        byte[] b = new byte[32 * 1024];
        for (Map.Entry<String, String> f : need.entrySet()) {
            File part = new File(dir(c), f.getKey() + ".part"); MessageDigest sum = MessageDigest.getInstance("SHA-256");
            try (Response r = http.newCall(new Request.Builder().url(server + f.getValue()).build()).execute()) {
                if (!r.isSuccessful() || r.body() == null) throw new IOException("server said " + r.code() + " for " + f.getValue());
                try (InputStream in = r.body().byteStream(); FileOutputStream out = new FileOutputStream(part)) {
                    for (int n; (n = in.read(b)) > 0; ) {
                        out.write(b, 0, n); sum.update(b, 0, n); done += n;
                        int now = (int) Math.min(99, done * 100 / Math.max(1, total));
                        if (now > shown) { shown = now; Updater.tell(String.valueOf(now)); }
                    }
                }
            }
            StringBuilder got = new StringBuilder(); for (byte x : sum.digest()) got.append(String.format("%02x", x));
            if (!got.toString().equals(f.getKey()) || !part.renameTo(new File(dir(c), f.getKey()))) { part.delete(); throw new IOException("damaged: " + f.getValue()); }
        }
        File next = new File(dir(c), "files.next");
        try (FileOutputStream out = new FileOutputStream(next)) { out.write(raw.getBytes(StandardCharsets.UTF_8)); out.getFD().sync(); }
        try (FileOutputStream out = new FileOutputStream(new File(dir(c), "files.sig"))) { out.write(sig.getBytes(StandardCharsets.UTF_8)); }
        Store.of(c).edit().putInt("webTries", 0).commit();
        if (!next.renameTo(list(c))) throw new IOException("could not save the list");
        Updater.tell("ready");
    }
    /** A version from the phone of a friend is only taken when it carries the mark of the key this app itself is signed with. */
    private static boolean ours(Context c, String list, String sig) {
        try {
            PackageInfo p = c.getPackageManager().getPackageInfo(c.getPackageName(), Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES);
            android.content.pm.Signature[] l = Build.VERSION.SDK_INT >= 28 ? p.signingInfo.getApkContentsSigners() : p.signatures;
            for (android.content.pm.Signature x : l) { PublicKey k = CertificateFactory.getInstance("X.509").generateCertificate(new java.io.ByteArrayInputStream(x.toByteArray())).getPublicKey(); Signature s = Signature.getInstance("RSA".equals(k.getAlgorithm()) ? "SHA256withRSA" : "SHA256withECDSA"); s.initVerify(k); s.update(list.getBytes(StandardCharsets.UTF_8)); if (s.verify(Base64.decode(sig, Base64.DEFAULT))) return true; }
        } catch (Exception e) { Log.w(TAG, "mark", e); }
        return false;
    }
}
