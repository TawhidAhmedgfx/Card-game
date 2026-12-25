package com.tawhidahmed.tashadda;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

/**
 * The page may only talk to the phone it runs on. This hands everything over to the phone of the host, over the WiFi, even
 * when Android itself would rather use the mobile data. No Android here either.
 */
final class LanTunnel {
    interface Dial { Socket open() throws Exception; }
    private final Dial dial; private final String secret; private ServerSocket door; private volatile boolean open = true;
    LanTunnel(String secret, Dial dial) { this.secret = secret; this.dial = dial; }
    int start() throws Exception {
        door = new ServerSocket(0, 32, InetAddress.getByName("127.0.0.1"));
        run("lan-tunnel", () -> { while (open) try { Socket s = door.accept(); run("lan-pipe", () -> carry(s)); } catch (Exception e) { if (open) try { Thread.sleep(200); } catch (InterruptedException x) { return; } } });
        return door.getLocalPort();
    }
    void stop() { open = false; try { door.close(); } catch (Exception ignored) { } }
    private void carry(Socket page) {
        Socket far = null;
        try {
            page.setTcpNoDelay(true); page.setSoTimeout(8000); InputStream in = page.getInputStream(); StringBuilder b = new StringBuilder(); int c;
            while (b.length() < 8192 && (c = in.read()) >= 0) { b.append((char) c); if (c == '\n') break; } // the first line tells whether it is our page
            int i = b.indexOf(" /" + secret + "/"); if (i < 0) return; String first = b.substring(0, i + 2) + b.substring(i + 3 + secret.length());
            page.setSoTimeout(0); far = dial.open(); far.setTcpNoDelay(true); OutputStream out = far.getOutputStream(); out.write(first.getBytes(StandardCharsets.ISO_8859_1)); out.flush();
            final Socket f = far; Thread t = run("lan-back", () -> { try { copy(f.getInputStream(), page.getOutputStream()); } catch (Exception ignored) { } finally { shut(page); shut(f); } }); copy(in, out); far.shutdownOutput(); t.join();
        } catch (Exception ignored) { } finally { shut(page); shut(far); }
    }
    private static void copy(InputStream in, OutputStream out) throws Exception { byte[] b = new byte[32768]; for (int n; (n = in.read(b)) >= 0; ) { out.write(b, 0, n); out.flush(); } }
    private static void shut(Socket s) { if (s != null) try { s.close(); } catch (Exception ignored) { } }
    private static Thread run(String name, Runnable r) { Thread t = new Thread(r, name); t.setDaemon(true); t.start(); return t; }
}
