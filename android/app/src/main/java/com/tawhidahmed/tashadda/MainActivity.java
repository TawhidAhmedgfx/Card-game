package com.tawhidahmed.tashadda;

import android.content.pm.ActivityInfo;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean table;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        getBridge().getWebView().addJavascriptInterface(new Shell(), "Shell");
        getBridge().reload(); // the page must load after the bridge above exists
    }

    /** Turns the phone sideways and hides the system bars while a game table is open. */
    private class Shell {
        @JavascriptInterface
        public void table(boolean on) {
            runOnUiThread(() -> {
                table = on;
                setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                fullScreen();
            });
        }
        @JavascriptInterface
        public void minimize() { runOnUiThread(() -> moveTaskToBack(true)); }
    }

    private void fullScreen() {
        getWindow().getDecorView().setSystemUiVisibility(table
            ? View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            : View.SYSTEM_UI_FLAG_VISIBLE);
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has && table) fullScreen();
    }
}
