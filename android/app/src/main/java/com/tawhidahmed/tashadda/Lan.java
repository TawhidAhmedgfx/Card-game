package com.tawhidahmed.tashadda;

import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.RouteInfo;
import android.net.wifi.WifiManager;
import android.provider.Settings;
import android.util.Log;
import androidx.annotation.NonNull;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** Playing by hotspot: opens the door in the phone of the host, finds the host from the others, and keeps to the WiFi even when it has no internet. */
final class Lan {
    private static final int DOOR = 45454, CALL = 45453; private static final String ASK = "PLAXO?1", TAG = "TashLan";
    private final MainActivity a; private LanServer server; private LanTunnel tunnel; private DatagramSocket ear, seeker; private volatile boolean seeking; private volatile String who = "{}";
    private volatile Network wifi; private ConnectivityManager.NetworkCallback watch; private WifiManager.MulticastLock lock; private String tunnelBase;
    Lan(MainActivity a) { this.a = a; }
    boolean hosting() { return server != null; }

    // ---- the host ----
    synchronized String host(String json) throws Exception {
        stop(); JSONObject x = new JSONObject(json); String secret = word(); who = x.getJSONObject("who").toString();
        server = new LanServer(x.getString("code"), secret, new LanServer.Ear() {
            @Override public void tell(String what, int id, String text) { try { say(new JSONObject().put("t", what).put("id", id).put("a", text)); } catch (Exception e) { Log.w(TAG, e); } }
            @Override public java.io.InputStream file(String path) throws Exception { return Web.open(a, path); }
            @Override public String who() { return who; }
        });
        int port = server.start(DOOR); listen(port); awake(); return new JSONObject().put("port", port).put("secret", secret).put("ips", ips()).toString();
    }
    void who(String json) { who = json; }
    synchronized void stop() {
        if (server != null) server.stop(); server = null; if (ear != null) ear.close(); ear = null; if (lock != null && lock.isHeld()) lock.release(); lock = null; awake();
    }
    private void awake() { a.runOnUiThread(a::keepAwake); }
    /** Others in this network ask loudly who is there. The answer has a very small picture of the host. */
    private void listen(int port) {
        try {
            lock = ((WifiManager) a.getApplicationContext().getSystemService(Context.WIFI_SERVICE)).createMulticastLock("plaxo"); lock.setReferenceCounted(false); lock.acquire();
            DatagramSocket s = new DatagramSocket(null); s.setReuseAddress(true); s.bind(new InetSocketAddress(CALL)); ear = s;
            run(() -> { byte[] b = new byte[64]; while (!s.isClosed()) try { DatagramPacket p = new DatagramPacket(b, b.length); s.receive(p); if (!new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8).startsWith(ASK)) continue; JSONObject w = new JSONObject(who); byte[] d = w.put("p", port).toString().getBytes(StandardCharsets.UTF_8); s.send(new DatagramPacket(d, d.length, p.getSocketAddress())); } catch (Exception e) { if (!s.isClosed()) try { Thread.sleep(300); } catch (InterruptedException x) { return; } } });
        } catch (Exception e) { Log.w(TAG, "nobody will find this room by itself", e); }
    }

    // ---- the others ----
    void find(boolean on) {
        if (on == seeking) return; seeking = on; if (!on) { if (seeker != null) seeker.close(); seeker = null; return; } hold();
        run(() -> {
            while (seeking) try (DatagramSocket s = new DatagramSocket()) {
                seeker = s; s.setBroadcast(true); s.setSoTimeout(1200); Network w = wifi; if (w != null) try { w.bindSocket(s); } catch (Exception ignored) { }
                byte[] q = ASK.getBytes(StandardCharsets.UTF_8); for (InetAddress to : targets()) try { s.send(new DatagramPacket(q, q.length, to, CALL)); } catch (Exception ignored) { }
                byte[] b = new byte[4096]; long end = System.currentTimeMillis() + 1500;
                while (seeking && System.currentTimeMillis() < end) { DatagramPacket p = new DatagramPacket(b, b.length); s.receive(p); JSONObject x = new JSONObject(new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8)); int port = x.getInt("p"); say(new JSONObject().put("t", "found").put("ip", p.getAddress().getHostAddress()).put("port", port).put("n", x.optString("n")).put("g", x.optString("g")).put("v", x.optString("v")).put("c", x.optInt("count", 1)).put("color", x.optInt("c")).put("pic", x.optString("mini")).put("id", x.optString("id"))); }
            } catch (java.net.SocketTimeoutException ignored) { } catch (Exception e) { try { Thread.sleep(700); } catch (InterruptedException x) { return; } }
        });
    }
    private Set<InetAddress> targets() throws Exception {
        Set<InetAddress> l = new LinkedHashSet<>(); Network w = wifi; ConnectivityManager c = a.getSystemService(ConnectivityManager.class);
        if (w != null) { LinkProperties p = c.getLinkProperties(w); if (p != null) for (RouteInfo r : p.getRoutes()) if (r.getGateway() instanceof Inet4Address && !r.getGateway().isAnyLocalAddress()) l.add(r.getGateway()); }
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) if (near(n)) for (InterfaceAddress i : n.getInterfaceAddresses()) if (i.getBroadcast() != null) l.add(i.getBroadcast());
        l.add(InetAddress.getByName("255.255.255.255")); return l;
    }
    /** A line to the host for the page. It goes over the WiFi, whatever else the phone uses. */
    synchronized String join(String ip, int port) throws Exception {
        leave(); hold(); if (!ip.matches("\\d{1,3}(\\.\\d{1,3}){3}")) throw new IllegalArgumentException("address"); InetAddress to = InetAddress.getByName(ip); if (!to.isSiteLocalAddress() && !to.isLinkLocalAddress()) throw new IllegalArgumentException("only this network"); String secret = word();
        LanTunnel t = new LanTunnel(secret, () -> { Network w = wifi; Socket s = null; if (w != null) try { s = w.getSocketFactory().createSocket(); s.connect(new InetSocketAddress(to, port), 4000); return s; } catch (Exception e) { if (s != null) s.close(); } s = new Socket(); s.connect(new InetSocketAddress(to, port), 4000); return s; });
        int p = t.start(); tunnel = t; tunnelBase = "http://localhost:" + p + "/" + secret; return new JSONObject().put("port", p).put("secret", secret).toString();
    }
    synchronized void leave() { if (tunnel != null) tunnel.stop(); tunnel = null; tunnelBase = null; if (server == null && !seeking) letGo(); }
    void update() { String b = tunnelBase; if (b != null) a.runOnUiThread(() -> Web.refresh(a, b)); }
    void end() { find(false); stop(); leave(); letGo(); }

    // ---- the network ----
    /** Android leaves a WiFi without internet when nobody needs it. We do. */
    private synchronized void hold() {
        if (watch != null) return; ConnectivityManager c = a.getSystemService(ConnectivityManager.class);
        watch = new ConnectivityManager.NetworkCallback() { @Override public void onAvailable(@NonNull Network n) { wifi = n; net(); } @Override public void onLost(@NonNull Network n) { if (n.equals(wifi)) wifi = null; net(); } };
        try { c.requestNetwork(new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build(), watch); } catch (Exception e) { Log.w(TAG, e); watch = null; }
    }
    private synchronized void letGo() { if (watch != null) try { a.getSystemService(ConnectivityManager.class).unregisterNetworkCallback(watch); } catch (Exception ignored) { } watch = null; wifi = null; }
    private void net() { try { say(new JSONObject().put("t", "net").put("wifi", wifi != null).put("ips", ips())); } catch (Exception e) { Log.w(TAG, e); } }
    /** the networks where somebody beside me can be: WiFi and hotspot, not the mobile data */
    private static boolean near(NetworkInterface n) throws Exception { return n.isUp() && !n.isLoopback() && !n.isPointToPoint() && !n.getName().matches("(rmnet|ccmni|pdp|tun|dummy|clat|v4-|r_rmnet).*"); }
    JSONArray ips() { JSONArray l = new JSONArray(); try { for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) if (near(n)) for (InetAddress i : Collections.list(n.getInetAddresses())) if (i instanceof Inet4Address && i.isSiteLocalAddress()) l.put(i.getHostAddress()); } catch (Exception e) { Log.w(TAG, e); } return l; }
    void settings(String what) {
        Intent[] l = what.equals("hotspot") ? new Intent[] { new Intent().setClassName("com.android.settings", "com.android.settings.TetherSettings"), new Intent("android.settings.TETHER_SETTINGS"), new Intent(Settings.ACTION_WIRELESS_SETTINGS), new Intent(Settings.ACTION_SETTINGS) } : new Intent[] { new Intent(Settings.ACTION_WIFI_SETTINGS), new Intent(Settings.ACTION_SETTINGS) };
        for (Intent i : l) try { a.startActivity(i); return; } catch (Exception e) { Log.i(TAG, "no " + i); }
    }
    private void say(JSONObject x) { a.runOnUiThread(() -> a.js("window.onShellLan && onShellLan(" + x + ")")); }
    private static String word() { byte[] b = new byte[16]; new SecureRandom().nextBytes(b); StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x)); return s.toString(); }
    private static void run(Runnable r) { Thread t = new Thread(r, "lan-call"); t.setDaemon(true); t.start(); }
}
