package com.tawhidahmed.tashadda;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.util.Log;
import java.util.concurrent.TimeUnit;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import org.json.JSONArray;
import org.json.JSONObject;

/** Some phones close the background connection to save battery. Then this asks our server every quarter of an hour whether there is news. */
public class Check extends JobService {
    private static final int ID = 11;
    static void plan(Context c) {
        JobScheduler j = c.getSystemService(JobScheduler.class);
        if (Store.token(c) == null || !Store.background(c)) { j.cancel(ID); return; }
        if (j.getPendingJob(ID) == null) j.schedule(new JobInfo.Builder(ID, new ComponentName(c, Check.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(15 * 60_000).setPersisted(true).build());
    }
    @Override public boolean onStartJob(JobParameters p) {
        if (NotifyService.linked()) return false;
        NotifyService.sync(this);
        new Thread(() -> { try { ask(); } catch (Exception e) { Log.w("TashNotify", "check failed: " + e); } finally { jobFinished(p, false); } }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return false; }
    private void ask() throws Exception {
        String server = Store.server(this), token = Store.token(this);
        if (server == null || token == null) return;
        OkHttpClient http = new OkHttpClient.Builder().connectTimeout(20, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS).build();
        RequestBody body = RequestBody.create(new JSONObject().put("v", Web.version(this)).put("app", Store.zone(this) ? "dz" : null).toString(), MediaType.get("application/json"));
        try (Response r = http.newCall(new Request.Builder().url(server + "/api/missed").header("authorization", "Bearer " + token).post(body).build()).execute()) {
            if (!r.isSuccessful() || r.body() == null) { Log.w("TashNotify", "check: " + r.code()); return; }
            JSONArray l = new JSONObject(r.body().string()).getJSONArray("notices");
            NotifyService.channels(this);
            for (int i = 0; i < l.length(); i++) NotifyService.show(this, l.getJSONObject(i));
            Log.i("TashNotify", "checked, " + l.length() + " notices");
        }
    }
}
