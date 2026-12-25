package com.tawhidahmed.tashadda;
import java.io.*; import java.net.*; import java.nio.charset.StandardCharsets;
/** The server and the tunnel of playing by hotspot on a computer, for tests: Try host CODE SECRET PORT DIR | Try guest SECRET HOSTPORT. Prints what the app would tell its page; a line on the input of the host is the new answer to "who is there?". */
public class Try {
  static volatile String who = "{\"n\":\"Test\"}";
  public static void main(String[] a) throws Exception {
    PrintStream out = new PrintStream(new FileOutputStream(FileDescriptor.out), true, "UTF-8");
    if (a[0].equals("host")) { LanServer s = new LanServer(a[1], a[2], new LanServer.Ear() {
        public void tell(String what, int id, String text) { synchronized (out) { out.println("{\"t\":\"" + what + "\",\"id\":" + id + ",\"a\":\"" + text + "\"}"); } }
        public InputStream file(String p) throws Exception { return new FileInputStream(a[4] + p); } public String who() { return who; } });
      out.println("{\"t\":\"port\",\"port\":" + s.start(Integer.parseInt(a[3])) + "}"); }
    else { LanTunnel t = new LanTunnel(a[1], () -> new Socket("127.0.0.1", Integer.parseInt(a[2]))); out.println("{\"t\":\"port\",\"port\":" + t.start() + "}"); }
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8)); for (String l; (l = in.readLine()) != null; ) if (l.startsWith("{")) who = l;
    System.exit(0);
  }
}
