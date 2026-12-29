package com.denhau.hau;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

/**
 * Adds an Android "share to this app" entry point on top of Capacitor's bridge. When the user
 * shares a Google Maps place (ACTION_SEND, text/plain), we hand the raw text to the web layer by
 * calling a global {@code window.__handleSharedText(text)} it registers (see NavShareService).
 * The text/plain intent filter is declared only in the dev flavor's manifest (src/dev/), so the
 * public prod flavor does not offer itself as a text share target.
 *
 * No Capacitor plugin is involved on purpose: the standard receive-intent plugins do not yet track
 * Capacitor 8, and org.json + evaluateJavascript are already on the platform. Because a cold start
 * fires the intent before the web app has loaded, delivery retries until the handler exists.
 */
public class MainActivity extends BridgeActivity {

    private static final long RETRY_DELAY_MS = 500;
    private static final int MAX_ATTEMPTS = 40; // ~20s, long enough for a cold start to finish loading

    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Local Capacitor plugin (shared files, e.g. the MyBMW charging export): must be registered before super.
        registerPlugin(SharedFilePlugin.class);
        super.onCreate(savedInstanceState);
        installNavigationInfo();
        handleSendIntent(getIntent());
        // Only a fresh launch carries a new shared file; a recreated activity would re-deliver the old intent.
        if (savedInstanceState == null) {
            handleSharedFileIntent(getIntent());
        }
    }

    // ── System navigation mode (3-button / 2-button / gesture) ───────────────────────────────
    // Web layer reads `window.HauNative.getNavigation()` (JSON) from DeviceContextService. A pull
    // interface (instead of pushing) means there is nothing to race with page load, and no
    // WindowInsets listener that could interfere with Capacitor's SystemBars inset handling.
    // Values are cached from a global-layout listener (fires on every inset / rotation change) because
    // JavascriptInterface methods run on a background thread.
    private volatile String navMode = "unknown";
    private volatile float navBarBottomDp = 0f;

    private void installNavigationInfo() {
        final View decor = getWindow().getDecorView();
        decor.getViewTreeObserver().addOnGlobalLayoutListener(this::updateNavigationInfo);
        updateNavigationInfo();
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.addJavascriptInterface(new Object() {
                @JavascriptInterface
                public String getNavigation() {
                    return "{\"mode\":\"" + navMode + "\",\"navBarBottom\":" + navBarBottomDp + "}";
                }
            }, "HauNative");
        }
    }

    private void updateNavigationInfo() {
        View decor = getWindow().getDecorView();
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(decor);
        float density = getResources().getDisplayMetrics().density;
        int navBottomPx = 0;
        int tappableBottomPx = 0;
        if (insets != null) {
            navBottomPx = insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom;
            tappableBottomPx = insets.getInsets(WindowInsetsCompat.Type.tappableElement()).bottom;
        }
        // 0 = 3-button, 1 = 2-button, 2 = gesture (AOSP Settings.Secure "navigation_mode").
        int setting = Settings.Secure.getInt(getContentResolver(), "navigation_mode", -1);
        String mode;
        if (setting == 0 || setting == 1) {
            mode = "buttons";
        } else if (setting == 2) {
            mode = "gesture";
        } else if (tappableBottomPx > 0) {
            mode = "buttons";
        } else if (navBottomPx > 0) {
            mode = "gesture";
        } else {
            mode = "unknown";
        }
        navMode = mode;
        navBarBottomDp = navBottomPx / density;
    }

    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleSendIntent(intent);
        handleSharedFileIntent(intent);
    }

    /**
     * ACTION_SEND with a spreadsheet stream (MyBMW "Istoric încărcare" export). Copied to the app
     * cache by SharedFilePlugin and picked up by the web layer. Text shares are left to handleSendIntent.
     */
    private void handleSharedFileIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) {
            return;
        }
        String type = intent.getType();
        if (!"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet".equals(type)
            && !"application/vnd.ms-excel".equals(type)
            && !"application/octet-stream".equals(type)
            && !"application/zip".equals(type)) {
            return;
        }
        Uri uri;
        if (Build.VERSION.SDK_INT >= 33) {
            uri = intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        } else {
            uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        }
        if (uri == null) {
            return;
        }
        SharedFilePlugin.ingest(this, uri, type);
    }

    private void handleSendIntent(Intent intent) {
        if (intent == null) {
            return;
        }
        if (!Intent.ACTION_SEND.equals(intent.getAction())) {
            return;
        }
        String type = intent.getType();
        if (type == null || !type.startsWith("text/")) {
            return;
        }
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null || text.trim().isEmpty()) {
            return;
        }
        deliverWhenReady(text, 0);
    }

    private void deliverWhenReady(final String text, final int attempt) {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) {
            if (attempt < MAX_ATTEMPTS) {
                handler.postDelayed(() -> deliverWhenReady(text, attempt + 1), RETRY_DELAY_MS);
            }
            return;
        }

        // JSONObject.quote produces a safely escaped, double-quoted JS string literal.
        final String payload = JSONObject.quote(text);
        final String js =
            "(function(){"
                + "if (window.__handleSharedText) { window.__handleSharedText(" + payload + "); return true; }"
                + "return false;"
                + "})()";

        final WebView target = webView;
        target.post(() -> target.evaluateJavascript(js, value -> {
            // evaluateJavascript returns the JS result as a string: "true" once the web handler ran.
            if (!"true".equals(value) && attempt < MAX_ATTEMPTS) {
                handler.postDelayed(() -> deliverWhenReady(text, attempt + 1), RETRY_DELAY_MS);
            }
        }));
    }
}
