package com.tawhidahmed.tashadda;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * The small server in the phone of the host, for playing by hotspot. It knows nothing of the games: it lets people in who know
 * the code and joins each of them with the page of the host, which is the judge. No Android here, so it can be tested anywhere.
 *
 *   /who                     who is the host, for everybody in this network
 *   /link?k=CODE[&a=TICKET]  a player (WebSocket)
 *   /host/ID?s=SECRET        the page of the host takes the other end of that line, only from this phone
 *   /pack/NAME               a file of the game, handed over by the page of the host: /give/ID?s=SECRET
 *   /files.json, /files.sig, /assets/...   the app itself, for somebody whose version is older
 */
final class LanServer {
    interface Ear {
        /** what: "in" a player, "out" he is gone, "want" somebody lacks a file of the game */
        void tell(String what, int id, String text);
        InputStream file(String path) throws Exception;
        String who();
    }
    private static final int HEAD = 8192, FRAME = 1 << 20, MOST = 24, WAIT = 12_000, QUIET = 35_000;
    private final Ear ear; private final String code, secret; private ServerSocket door; private volatile boolean open = true;
    private final Map<Integer, Line> lines = new ConcurrentHashMap<>(); private final AtomicInteger next = new AtomicInteger(1), busy = new AtomicInteger();
    private final Map<String, long[]> wrong = new ConcurrentHashMap<>(); // address -> how often a wrong code, since when

    LanServer(String code, String secret, Ear ear) { this.code = code; this.secret = secret; this.ear = ear; }
    /** Opens the first free door. Returns its number. */
    int start(int first) throws IOException {
        IOException last = null;
        for (int p = first; p < first + 10; p++) try { ServerSocket s = new ServerSocket(); s.setReuseAddress(true); s.bind(new InetSocketAddress(p), 32); door = s; break; } catch (IOException e) { last = e; }
        if (door == null) throw last == null ? new IOException("no door") : last;
        Thread t = new Thread(this::accept, "lan-door"); t.setDaemon(true); t.start(); return door.getLocalPort();
    }
    void stop() { open = false; try { door.close(); } catch (Exception ignored) { } for (Line l : lines.values()) l.close(); lines.clear(); }
    private void accept() {
        while (open) try {
            Socket s = door.accept(); if (busy.get() >= MOST * 3) { s.close(); continue; }
            busy.incrementAndGet(); Thread t = new Thread(() -> { try { serve(s); } catch (Exception ignored) { } finally { busy.decrementAndGet(); try { s.close(); } catch (IOException ignored) { } } }, "lan"); t.setDaemon(true); t.start();
        } catch (IOException e) { if (open) try { Thread.sleep(200); } catch (InterruptedException ignored) { return; } }
    }

    private void serve(Socket s) throws Exception {
        s.setTcpNoDelay(true); s.setSoTimeout(8000); InputStream in = new BufferedInputStream(s.getInputStream(), 32768); OutputStream out = new BufferedOutputStream(s.getOutputStream(), 32768);
        Map<String, String> h = new HashMap<>(); String[] first = head(in, h).split(" "); if (first.length < 2) return;
        String full = first[1], path = full, q = ""; int i = full.indexOf('?'); if (i >= 0) { path = full.substring(0, i); q = full.substring(i + 1); } Map<String, String> a = query(q);
        InetAddress from = s.getInetAddress(); String key = h.get("sec-websocket-key"); boolean own = from.isLoopbackAddress() && same(secret, a.get("s"));
        if ("OPTIONS".equals(first[0])) { say(out, "204 No Content", "text/plain", new byte[0]); return; }
        if (path.equals("/who")) { say(out, "200 OK", "application/json", ear.who().getBytes(StandardCharsets.UTF_8)); return; }
        if (path.equals("/link") && key != null) { if (!knows(from, a.get("k"))) { say(out, "403 Forbidden", "text/plain", "code".getBytes(StandardCharsets.UTF_8)); return; } if (lines.size() >= MOST) { say(out, "503 Full", "text/plain", new byte[0]); return; } hello(out, key); player(s, in, out, a.get("a"), from); return; }
        if (path.startsWith("/host/") && key != null && own) { Line l = lines.get(number(path.substring(6))); if (l == null || l.host != null) { say(out, "404 Not Found", "text/plain", new byte[0]); return; } hello(out, key); s.setSoTimeout(0); l.attach(out); try { l.pump(in, true); } finally { l.close(); } return; }
        if (path.startsWith("/give/") && key != null && own) { Line l = lines.get(number(path.substring(6))); if (l == null || l.host != null) { say(out, "404 Not Found", "text/plain", new byte[0]); return; } hello(out, key); l.attach(out); try { l.file(in); } finally { l.close(); } return; }
        if (path.startsWith("/pack/")) { if (!knows(from, a.get("k"))) { say(out, "403 Forbidden", "text/plain", new byte[0]); return; } int id = next.getAndIncrement(); Line l = new Line(id, s, out); lines.put(id, l); try { ear.tell("want", id, path.substring(6)); l.waitForHost(); if (l.host == null) say(out, "504 Host is busy", "text/plain", new byte[0]); else l.done(); } finally { lines.remove(id); } return; }
        if (!"GET".equals(first[0]) || path.contains("..") || !path.matches("/[\\w./-]+")) { say(out, "404 Not Found", "text/plain", new byte[0]); return; }
        try (InputStream f = ear.file(path)) { s.setSoTimeout(0); out.write(("HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Type: application/octet-stream\r\nAccess-Control-Allow-Origin: *\r\n\r\n").getBytes(StandardCharsets.UTF_8)); byte[] b = new byte[32768]; for (int n; (n = f.read(b)) > 0; ) out.write(b, 0, n); out.flush(); }
        catch (Exception e) { say(out, "404 Not Found", "text/plain", new byte[0]); }
    }
    private void player(Socket s, InputStream in, OutputStream out, String ticket, InetAddress from) throws Exception {
        int id = next.getAndIncrement(); Line l = new Line(id, s, out); lines.put(id, l);
        try { ear.tell("in", id, ticket == null ? "" : ticket); l.waitForHost(); if (l.host == null) return; s.setSoTimeout(QUIET); l.pump(in, false); } finally { lines.remove(id); l.close(); ear.tell("out", id, ""); }
    }
    /** Five wrong codes, then this address has to wait a minute. */
    private boolean knows(InetAddress from, String k) {
        String w = from.getHostAddress(); long now = System.currentTimeMillis(); long[] x = wrong.computeIfAbsent(w, z -> new long[] { 0, now });
        synchronized (x) { if (now - x[1] > 60_000) { x[0] = 0; x[1] = now; } if (x[0] >= 5) return false; if (same(code, k)) { x[0] = 0; return true; } x[0]++; x[1] = now; return false; }
    }
    private static boolean same(String a, String b) { return b != null && MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8)); }
    private static int number(String s) { try { return Integer.parseInt(s); } catch (NumberFormatException e) { return -1; } }

    /** Two ends of one line: a player and the page of the host. Both speak WebSocket as clients, so every message is unpacked here and packed again. */
    private final class Line {
        final int id; final Socket socket; final OutputStream guest; volatile OutputStream host; private boolean over;
        Line(int id, Socket socket, OutputStream guest) { this.id = id; this.socket = socket; this.guest = guest; }
        synchronized void attach(OutputStream o) { host = o; notifyAll(); }
        synchronized void waitForHost() throws InterruptedException { long end = System.currentTimeMillis() + WAIT; while (host == null && open && !over) { long w = end - System.currentTimeMillis(); if (w <= 0) return; wait(w); } }
        synchronized void done() throws InterruptedException { while (!over && open) wait(1000); }
        synchronized void close() { if (over) return; over = true; notifyAll(); for (OutputStream o : new OutputStream[] { guest, host }) if (o != null) try { synchronized (o) { o.write(new byte[] { (byte) 0x88, 0 }); o.flush(); } } catch (IOException ignored) { } try { socket.close(); } catch (IOException ignored) { } if (host != null) try { host.close(); } catch (IOException ignored) { } }
        void pump(InputStream in, boolean fromHost) throws IOException {
            byte[][] b = { new byte[4096] }; OutputStream back = fromHost ? host : guest, to = fromHost ? guest : host;
            for (;;) { int[] f = frame(in, b); int op = f[0] & 15; if (op == 8) return; if (op == 9) { send(back, 0x8A, b[0], f[1]); continue; } if (op == 10) continue; send(to, f[0], b[0], f[1]); }
        }
        /** the page answers with a text (length, or an empty one: not there) and then the bytes of the file */
        void file(InputStream in) throws IOException {
            byte[][] b = { new byte[4096] }; int[] f = frame(in, b); String size = new String(b[0], 0, f[1], StandardCharsets.UTF_8); if (!size.matches("\\d{1,10}")) { say(guest, "404 Not Found", "text/plain", new byte[0]); return; }
            long left = Long.parseLong(size); guest.write(("HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: " + left + "\r\nContent-Type: application/octet-stream\r\nAccess-Control-Allow-Origin: *\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            while (left > 0) { f = frame(in, b); if ((f[0] & 15) == 8) return; if ((f[0] & 15) != 2 && (f[0] & 15) != 0) continue; guest.write(b[0], 0, f[1]); left -= f[1]; send(host, 0x81, new byte[] { '+' }, 1); /* the next piece, please */ } guest.flush(); synchronized (this) { over = true; notifyAll(); }
        }
    }
    /** Reads one frame of a client into b[0]. Returns its first byte and its length. */
    private static int[] frame(InputStream in, byte[][] b) throws IOException {
        int a = need(in), c = need(in); long n = c & 127; if (n == 126) n = need(in) << 8 | need(in); else if (n == 127) { n = 0; for (int i = 0; i < 8; i++) n = n << 8 | need(in); }
        if ((c & 128) == 0 || n < 0 || n > FRAME) throw new IOException("bad frame"); int m0 = need(in), m1 = need(in), m2 = need(in), m3 = need(in), len = (int) n; if (b[0].length < len) b[0] = new byte[Math.max(len, b[0].length * 2)]; byte[] d = b[0];
        for (int k = 0; k < len; ) { int r = in.read(d, k, len - k); if (r < 0) throw new EOFException(); k += r; }
        int[] m = { m0, m1, m2, m3 }; for (int k = 0; k < len; k++) d[k] ^= (byte) m[k & 3]; return new int[] { a, len };
    }
    private static int need(InputStream in) throws IOException { int c = in.read(); if (c < 0) throw new EOFException(); return c; }
    private static void send(OutputStream o, int first, byte[] d, int len) throws IOException {
        synchronized (o) { o.write(first); if (len < 126) o.write(len); else if (len < 65536) { o.write(126); o.write(len >> 8); o.write(len); } else { o.write(127); for (int i = 7; i >= 0; i--) o.write(i > 3 ? 0 : len >> (8 * i)); } o.write(d, 0, len); o.flush(); }
    }
    static String head(InputStream in, Map<String, String> h) throws IOException {
        StringBuilder b = new StringBuilder(); int c; while (b.length() < HEAD) { c = in.read(); if (c < 0) break; b.append((char) c); if (c == '\n' && b.length() > 3 && b.charAt(b.length() - 3) == '\n') break; }
        String[] l = b.toString().split("\r\n"); for (int i = 1; i < l.length; i++) { int k = l[i].indexOf(':'); if (k > 0) h.put(l[i].substring(0, k).trim().toLowerCase(Locale.ROOT), l[i].substring(k + 1).trim()); } return l.length == 0 ? "" : l[0];
    }
    static Map<String, String> query(String q) { Map<String, String> a = new HashMap<>(); for (String p : q.split("&")) { int i = p.indexOf('='); if (i > 0) a.put(p.substring(0, i), p.substring(i + 1)); } return a; }
    private static void hello(OutputStream o, String key) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.US_ASCII));
        o.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + base64(d) + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII)); o.flush();
    }
    /** java.util.Base64 is missing on Android 7 */
    private static String base64(byte[] d) { String a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; StringBuilder s = new StringBuilder(); for (int i = 0; i < d.length; i += 3) { int n = (d[i] & 255) << 16 | (i + 1 < d.length ? (d[i + 1] & 255) << 8 : 0) | (i + 2 < d.length ? d[i + 2] & 255 : 0); s.append(a.charAt(n >> 18)).append(a.charAt(n >> 12 & 63)).append(i + 1 < d.length ? a.charAt(n >> 6 & 63) : '=').append(i + 2 < d.length ? a.charAt(n & 63) : '='); } return s.toString(); }
    private static void say(OutputStream o, String status, String type, byte[] d) throws IOException { synchronized (o) { o.write(("HTTP/1.1 " + status + "\r\nConnection: close\r\nContent-Type: " + type + "; charset=utf-8\r\nContent-Length: " + d.length + "\r\nAccess-Control-Allow-Origin: *\r\n\r\n").getBytes(StandardCharsets.UTF_8)); o.write(d); o.flush(); } }
}
