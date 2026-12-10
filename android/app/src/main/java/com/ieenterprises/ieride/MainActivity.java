package com.ieenterprises.ieride;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.text.TextUtils;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

public class MainActivity extends AppCompatActivity {
    private static final String PREFS_NAME = "ieride_prefs";
    private static final String KEY_SERVER_URL = "server_url";
    private static final int LOCATION_PERMISSION_CODE = 1001;
    private WebView webView;
    private String activeUrl;
    private boolean showingFallback = false;

    private String getSavedOrDefaultUrl() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        String saved = prefs.getString(KEY_SERVER_URL, "");
        if (!TextUtils.isEmpty(saved)) {
            return saved;
        }
        return BuildConfig.START_URL;
    }

    private String saveServerUrl(String rawUrl) {
        String trimmed = rawUrl == null ? "" : rawUrl.trim();
        if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
            trimmed = "https://" + trimmed;
        }
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .edit()
                .putString(KEY_SERVER_URL, trimmed)
                .apply();
        return trimmed;
    }

    private String resolveDeepLinkUrl(Intent intent) {
        if (intent == null) return null;
        Uri data = intent.getData();
        if (data == null) return null;

        String scheme = data.getScheme();
        if ("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme)) {
            return data.toString();
        }
        if ("ieride".equalsIgnoreCase(scheme) && "open".equalsIgnoreCase(data.getHost())) {
            String fullUrl = data.getQueryParameter("url");
            if (!TextUtils.isEmpty(fullUrl)) {
                return fullUrl;
            }
            String relPath = data.getQueryParameter("path");
            if (!TextUtils.isEmpty(relPath)) {
                String base = activeUrl.endsWith("/") ? activeUrl.substring(0, activeUrl.length() - 1) : activeUrl;
                if (!relPath.startsWith("/")) relPath = "/" + relPath;
                return base + relPath;
            }
        }
        return null;
    }

    private void showFallbackPage(String reason) {
        if (showingFallback || webView == null) return;
        showingFallback = true;
        String safeUrl = TextUtils.htmlEncode(activeUrl == null ? "" : activeUrl);
        String safeReason = TextUtils.htmlEncode(reason == null ? "Server unreachable" : reason);
        String html = "<!doctype html><html><head><meta charset='utf-8'/>"
                + "<meta name='viewport' content='width=device-width,initial-scale=1'/>"
                + "<style>"
                + "body{font-family:sans-serif;background:#f4f4f5;margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;box-sizing:border-box;}"
                + ".card{background:#fff;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.08);max-width:400px;width:100%;padding:24px;text-align:center;}"
                + "h1{font-size:20px;margin:0 0 8px;color:#111827;}"
                + "p{font-size:13px;color:#6b7280;margin:0 0 14px;line-height:1.45;}"
                + ".err{background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;border-radius:10px;padding:8px 12px;font-size:12px;margin-bottom:14px;}"
                + "input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #d4d4d8;border-radius:10px;font-size:14px;margin-bottom:12px;}"
                + ".row{display:flex;gap:8px;}"
                + "button{flex:1;padding:12px;border-radius:10px;border:none;font-weight:600;font-size:14px;}"
                + ".primary{background:#000;color:#fff;}"
                + ".secondary{background:#e4e4e7;color:#111827;}"
                + "</style></head><body><div class='card'>"
                + "<h1>Connect to ieRide Server</h1>"
                + "<p>Enter your live ieRide deployment URL (Render, Cloudbase, Vercel, or custom domain).</p>"
                + "<div class='err'>" + safeReason + "</div>"
                + "<form onsubmit=\"event.preventDefault();window.location.href='ieride-connect://save?url='+encodeURIComponent(document.getElementById('url').value);\">"
                + "<input id='url' type='url' required value='" + safeUrl + "' placeholder='https://ieride.apps.iecloudbase.com/' />"
                + "<div class='row'>"
                + "<button type='button' class='secondary' onclick=\"window.location.href='ieride-connect://retry'\">Retry</button>"
                + "<button type='submit' class='primary'>Connect & Save</button>"
                + "</div></form></div></body></html>";
        webView.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this,
                    new String[]{
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                    },
                    LOCATION_PERMISSION_CODE
            );
        }

        activeUrl = getSavedOrDefaultUrl();
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String url = uri.toString();
                if (url.startsWith("ieride-connect://")) {
                    if ("save".equals(uri.getHost())) {
                        String nextUrl = uri.getQueryParameter("url");
                        if (!TextUtils.isEmpty(nextUrl)) {
                            activeUrl = saveServerUrl(nextUrl);
                        }
                    }
                    showingFallback = false;
                    view.loadUrl(activeUrl);
                    return true;
                }
                if (url.startsWith("tel:") || url.startsWith("mailto:")) {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    return true;
                }
                return false;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    CharSequence desc = error != null ? error.getDescription() : "Connection failed";
                    showFallbackPage("Unable to load (" + desc + ")");
                }
            }

            @Override
            public void onReceivedHttpError(
                    WebView view,
                    WebResourceRequest request,
                    WebResourceResponse errorResponse
            ) {
                if (request != null && request.isForMainFrame() && errorResponse != null && errorResponse.getStatusCode() >= 400) {
                    showFallbackPage("Server returned HTTP " + errorResponse.getStatusCode());
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(
                    String origin,
                    GeolocationPermissions.Callback callback
            ) {
                callback.invoke(origin, true, false);
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        setContentView(webView);
        String deepLink = resolveDeepLinkUrl(getIntent());
        webView.loadUrl(!TextUtils.isEmpty(deepLink) ? deepLink : activeUrl);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String deepLink = resolveDeepLinkUrl(intent);
        if (!TextUtils.isEmpty(deepLink) && webView != null) {
            showingFallback = false;
            webView.loadUrl(deepLink);
        }
    }
}
