package com.taptapgacha.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
import java.util.Collections;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView webView;
    private FrameLayout root;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private WebViewAssetLoader assetLoader;

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(16, 43, 40));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                int handledTypes = WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime();
                Insets safe = insets.getInsets(handledTypes);
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                // The native container already protects the WebView from these areas.
                // Forward zeroes so CSS and keyboard resizing do not apply them again.
                return new WindowInsets.Builder(insets)
                    .setInsets(handledTypes, Insets.NONE)
                    .build();
            }
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            WindowInsets remaining = insets.replaceSystemWindowInsets(0, 0, 0, 0);
            if (Build.VERSION.SDK_INT >= 29) {
                return new WindowInsets.Builder(remaining)
                    .setStableInsets(Insets.NONE)
                    .setDisplayCutout(null)
                    .build();
            }
            return Build.VERSION.SDK_INT >= 28 ? remaining.consumeDisplayCutout() : remaining;
        });
        setContentView(root);
        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(16, 43, 40));
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);

        assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(getApplicationContext()))
            .build();
        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loadAsset(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isLocal(request.getUrl());
            }
        });
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return loadAsset(request.getUrl());
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenView != null) { callback.onCustomViewHidden(); return; }
                fullscreenView = view;
                fullscreenCallback = callback;
                webView.setVisibility(View.GONE);
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }
            @Override public void onHideCustomView() { leaveFullscreen(); }
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::handleBack);
        }
        webView.loadUrl("https://" + HOST + "/assets/index.html");
    }

    private boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost())
            && uri.getPath() != null && uri.getPath().startsWith("/assets/");
    }

    private WebResourceResponse loadAsset(Uri uri) {
        WebResourceResponse response = isLocal(uri) ? assetLoader.shouldInterceptRequest(uri) : null;
        return response != null ? response : new WebResourceResponse("text/plain", "UTF-8", 404,
            "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private void leaveFullscreen() {
        if (fullscreenView == null) return;
        root.removeView(fullscreenView);
        fullscreenView = null;
        webView.setVisibility(View.VISIBLE);
        getWindow().getDecorView().setSystemUiVisibility(0);
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        fullscreenCallback = null;
        callback.onCustomViewHidden();
        root.requestApplyInsets();
    }

    private void handleBack() {
        if (fullscreenView != null) { leaveFullscreen(); return; }
        webView.evaluateJavascript("(() => {"
            + "const dialogs = [...document.querySelectorAll('dialog[open]')];"
            + "if(dialogs.length){const d=dialogs[dialogs.length-1];"
            + "const b=d.querySelector('[data-close],#closeCardZoom');if(b)b.click();else d.close();return true;}"
            + "const game=document.getElementById('gameScreen');"
            + "if(game&&!game.hidden){document.getElementById('homeButton').click();return true;}"
            + "return false;})()", handled -> {
                if (!"true".equals(handled)) finish();
            });
    }

    @Override public void onBackPressed() { handleBack(); }
    @Override protected void onPause() { webView.onPause(); webView.pauseTimers(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (webView != null) { webView.onResume(); webView.resumeTimers(); } }
    @Override protected void onDestroy() {
        ServiceWorkerController.getInstance().setServiceWorkerClient(null);
        root.removeAllViews();
        webView.destroy();
        super.onDestroy();
    }
}
