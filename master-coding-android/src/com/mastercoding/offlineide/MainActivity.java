package com.mastercoding.offlineide;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

public class MainActivity extends Activity {
    private WebView webView;
    private FrameLayout rootLayout;

    @Override
    @SuppressWarnings("deprecation")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
        }

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(0xFF163A70);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFFEAF0F9);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setSaveFormData(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setMinimumFontSize(1);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient());
        webView.addJavascriptInterface(new AndroidBridge(), "MasterCodingAndroid");

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        );
        rootLayout.addView(webView, lp);

        // Apply exact safe-area insets (status bar, punch-hole camera cutout, nav bar, and IME)
        rootLayout.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                int bottom = Math.max(bars.bottom, ime.bottom);
                v.setPadding(bars.left, bars.top, bars.right, bottom);
                return WindowInsets.CONSUMED;
            } else {
                @SuppressWarnings("deprecation")
                int left = insets.getSystemWindowInsetLeft();
                @SuppressWarnings("deprecation")
                int top = insets.getSystemWindowInsetTop();
                @SuppressWarnings("deprecation")
                int right = insets.getSystemWindowInsetRight();
                @SuppressWarnings("deprecation")
                int bottom = insets.getSystemWindowInsetBottom();
                v.setPadding(left, top, right, bottom);
                return insets;
            }
        });

        setContentView(rootLayout);
        rootLayout.requestApplyInsets();

        // Keep white/light icons on the dark navy status bar
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController ctrl = window.getInsetsController();
            if (ctrl != null) {
                ctrl.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS);
            }
        } else {
            @SuppressWarnings("deprecation")
            int flags = window.getDecorView().getSystemUiVisibility();
            @SuppressWarnings("deprecation")
            int updated = flags & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            @SuppressWarnings("deprecation")
            View decor = window.getDecorView();
            decor.setSystemUiVisibility(updated);
        }

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                this::handleBackAction
            );
        }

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
                if (imm != null) {
                    if (webView != null && webView.getWindowToken() != null) {
                        imm.hideSoftInputFromWindow(webView.getWindowToken(), 0);
                    }
                    View decor = getWindow().getDecorView();
                    if (decor != null && decor.getWindowToken() != null) {
                        imm.hideSoftInputFromWindow(decor.getWindowToken(), 0);
                    }
                    View cur = getCurrentFocus();
                    if (cur != null && cur.getWindowToken() != null) {
                        imm.hideSoftInputFromWindow(cur.getWindowToken(), 0);
                    }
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
        public String getRuntimeInfo() {
            String abi = (Build.SUPPORTED_ABIS != null && Build.SUPPORTED_ABIS.length > 0) ? Build.SUPPORTED_ABIS[0] : "unknown";
            return "{\"abi\":\"" + abi + "\",\"sdk\":" + Build.VERSION.SDK_INT
                + ",\"bundled\":[\"javascript\",\"html\",\"css\",\"json\",\"markdown\",\"sql\"]}";
        }

        private String stripSqlStringsAndComments(String s) {
            StringBuilder out = new StringBuilder(s.length());
            char q = 0;
            boolean lineC = false, blockC = false;
            int n = s.length();
            for (int i = 0; i < n; i++) {
                char ch = s.charAt(i);
                char nx = i + 1 < n ? s.charAt(i + 1) : '\0';
                if (lineC) { if (ch == '\n') { lineC = false; out.append('\n'); } continue; }
                if (blockC) { if (ch == '*' && nx == '/') { blockC = false; i++; } continue; }
                if (q != 0) {
                    if (ch == q) { if (nx == q) i++; else q = 0; }
                    continue;
                }
                if (ch == '-' && nx == '-') { lineC = true; i++; continue; }
                if (ch == '/' && nx == '*') { blockC = true; i++; continue; }
                if (ch == '\'' || ch == '"') { q = ch; out.append(' '); continue; }
                out.append(ch);
            }
            return out.toString();
        }

        @JavascriptInterface
        public String runSql(String sqlScript) {
            SQLiteDatabase db = null;
            StringBuilder out = new StringBuilder();
            int currentStmtLine = 1;
            try {
                db = SQLiteDatabase.create(null);
                java.util.List<String> stmts = new java.util.ArrayList<>();
                java.util.List<Integer> stmtLines = new java.util.ArrayList<>();
                StringBuilder cur = new StringBuilder();
                char quote = 0;
                boolean lineComment = false;
                boolean blockComment = false;
                int lineNo = 1;
                int curStartLine = 0;
                int n = sqlScript != null ? sqlScript.length() : 0;
                for (int i = 0; i < n; i++) {
                    char ch = sqlScript.charAt(i);
                    char nx = i + 1 < n ? sqlScript.charAt(i + 1) : '\0';
                    if (ch == '\n') lineNo++;
                    if (lineComment) {
                        if (ch == '\n') { lineComment = false; cur.append('\n'); }
                        continue;
                    }
                    if (blockComment) {
                        if (ch == '*' && nx == '/') { blockComment = false; i++; }
                        continue;
                    }
                    if (quote != 0) {
                        cur.append(ch);
                        if (ch == quote) {
                            if (nx == quote) { cur.append(nx); i++; }
                            else quote = 0;
                        }
                        continue;
                    }
                    if (ch == '-' && nx == '-') { lineComment = true; i++; continue; }
                    if (ch == '/' && nx == '*') { blockComment = true; i++; continue; }
                    if (ch == '\'' || ch == '"') {
                        if (curStartLine == 0) curStartLine = (ch == '\n' ? lineNo - 1 : lineNo);
                        quote = ch; cur.append(ch); continue;
                    }
                    if (ch == ';') {
                        String s = cur.toString().trim();
                        if (!s.isEmpty()) { stmts.add(s); stmtLines.add(curStartLine > 0 ? curStartLine : lineNo); }
                        cur.setLength(0);
                        curStartLine = 0;
                    } else {
                        if (curStartLine == 0 && !Character.isWhitespace(ch)) curStartLine = lineNo;
                        cur.append(ch);
                    }
                }
                String tail = cur.toString().trim();
                if (!tail.isEmpty()) { stmts.add(tail); stmtLines.add(curStartLine > 0 ? curStartLine : lineNo); }

                for (int si = 0; si < stmts.size(); si++) {
                    String stmt = stmts.get(si);
                    currentStmtLine = stmtLines.get(si);
                    String stripped = stripSqlStringsAndComments(stmt).toUpperCase(java.util.Locale.ROOT);
                    if (stripped.matches("(?s).*\\bATTACH\\b.*")) {
                        return "SQL_ERROR_LINE:" + currentStmtLine + ": ATTACH DATABASE is disabled inside the sandboxed in-memory SQLite engine.";
                    }
                    String upLead = stripped.trim();
                    if (upLead.startsWith("SELECT") || upLead.startsWith("PRAGMA") || upLead.startsWith("EXPLAIN") || upLead.startsWith("WITH") || upLead.startsWith("VALUES")) {
                        Cursor c = db.rawQuery(stmt, null);
                        try {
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
                            int rows = 0;
                            while (c.moveToNext()) {
                                for (int i = 0; i < cols.length; i++) {
                                    if (i > 0) out.append(" | ");
                                    String v = c.getString(i);
                                    out.append(v != null ? v : "NULL");
                                }
                                out.append("\n");
                                if (++rows >= 2000) { out.append("... (truncated at 2000 rows)\n"); break; }
                            }
                            out.append("\n");
                        } finally {
                            c.close();
                        }
                    } else {
                        db.execSQL(stmt);
                    }
                }
            } catch (Exception e) {
                return "SQL_ERROR_LINE:" + currentStmtLine + ": " + (e.getMessage() != null ? e.getMessage() : e.toString());
            } finally {
                if (db != null) db.close();
            }
            return out.toString();
        }
    }
}
