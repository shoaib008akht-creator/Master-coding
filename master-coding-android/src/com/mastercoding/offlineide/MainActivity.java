package com.mastercoding.offlineide;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

public class MainActivity extends Activity {
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setSupportZoom(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient());
        webView.addJavascriptInterface(new AndroidBridge(), "MasterCodingAndroid");

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                this::handleBackAction
            );
        }

        setContentView(webView);
        webView.loadUrl("file:///android_asset/public/index.html");
    }

    private void handleBackAction() {
        if (webView != null) {
            webView.evaluateJavascript("(function(){ return window.mcHandleBack ? window.mcHandleBack() : false; })()", value -> {
                if (!"true".equals(value)) {
                    finish();
                }
            });
        } else {
            finish();
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBackAction();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    public class AndroidBridge {
        @JavascriptInterface
        public boolean isAndroid() {
            return true;
        }

        @JavascriptInterface
        public void hideSoftKeyboard() {
            runOnUiThread(() -> {
                InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null && webView != null) {
                    imm.hideSoftInputFromWindow(webView.getWindowToken(), 0);
                }
            });
        }

        @JavascriptInterface
        public void showSoftKeyboard() {
            runOnUiThread(() -> {
                InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null && webView != null) {
                    webView.requestFocus();
                    imm.showSoftInput(webView, InputMethodManager.SHOW_IMPLICIT);
                }
            });
        }

        @JavascriptInterface
        public void copyText(String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("code", text));
                }
            });
        }

        @JavascriptInterface
        public String getClipboard() {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null && cm.hasPrimaryClip() && cm.getPrimaryClip().getItemCount() > 0) {
                    CharSequence cs = cm.getPrimaryClip().getItemAt(0).coerceToText(MainActivity.this);
                    return cs != null ? cs.toString() : "";
                }
            } catch (Exception ignored) {}
            return "";
        }

        @JavascriptInterface
        public String runSql(String sqlScript) {
            SQLiteDatabase db = null;
            StringBuilder out = new StringBuilder();
            try {
                db = SQLiteDatabase.create(null);
                String[] stmts = sqlScript.split(";");
                for (String raw : stmts) {
                    String stmt = raw.trim();
                    if (stmt.isEmpty()) continue;
                    String up = stmt.toUpperCase();
                    if (up.startsWith("SELECT") || up.startsWith("PRAGMA") || up.startsWith("EXPLAIN") || up.startsWith("WITH")) {
                        Cursor c = db.rawQuery(stmt, null);
                        String[] cols = c.getColumnNames();
                        for (int i = 0; i < cols.length; i++) {
                            if (i > 0) out.append(" | ");
                            out.append(cols[i]);
                        }
                        out.append("\n");
                        for (int i = 0; i < cols.length; i++) {
                            if (i > 0) out.append("-+-");
                            out.append("--------");
                        }
                        out.append("\n");
                        while (c.moveToNext()) {
                            for (int i = 0; i < cols.length; i++) {
                                if (i > 0) out.append(" | ");
                                String v = c.getString(i);
                                out.append(v != null ? v : "NULL");
                            }
                            out.append("\n");
                        }
                        c.close();
                        out.append("\n");
                    } else {
                        db.execSQL(stmt);
                    }
                }
            } catch (Exception e) {
                out.append("SQL Error: ").append(e.getMessage()).append("\n");
            } finally {
                if (db != null) db.close();
            }
            return out.toString();
        }
    }
}
