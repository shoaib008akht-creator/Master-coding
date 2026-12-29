package com.mastercoding.offlineide;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import com.mastercoding.offlineide.nativebridges.CBridge;
import com.mastercoding.offlineide.nativebridges.JavaBridge;
import com.mastercoding.offlineide.nativebridges.LuaBridge;
import com.mastercoding.offlineide.nativebridges.RubyBridge;
import com.mastercoding.offlineide.nativebridges.ShellBridge;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

public class MainActivity extends Activity {
    private static final String VIRTUAL_RUNTIME_HOST = "mc-runtime.internal";
    private WebView webView;
    private FrameLayout rootLayout;

    @Override
    @SuppressWarnings("deprecation")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Clean leftover temp build folders from any prior crash
        cleanCacheSubdir("mc_c");
        cleanCacheSubdir("mc_java");
        cleanCacheSubdir("mc_sh");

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
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setMinimumFontSize(1);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);

        webView.setWebChromeClient(new WebChromeClient());
        // Serve bundled WASM/Pyodide assets purely in-memory from APK assets (NO network, NO localhost server!)
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request != null ? request.getUrl() : null;
                if (uri != null && VIRTUAL_RUNTIME_HOST.equals(uri.getHost())) {
                    String path = uri.getPath() != null ? uri.getPath().replaceAll("^/+", "") : "";
                    if (path.contains("..")) return empty404();
                    String assetPath = "public/runtimes/" + path;
                    try {
                        InputStream is = getAssets().open(assetPath);
                        String mime = guessMime(path);
                        Map<String, String> headers = new HashMap<>();
                        headers.put("Access-Control-Allow-Origin", "*");
                        headers.put("Access-Control-Allow-Methods", "GET, OPTIONS");
                        headers.put("Access-Control-Allow-Headers", "*");
                        headers.put("Cache-Control", "max-age=31536000, immutable");
                        return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, is);
                    } catch (Exception e) {
                        return empty404();
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }
        });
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

    private void cleanCacheSubdir(String name) {
        try {
            File d = new File(getCacheDir(), name);
            deleteRec(d);
        } catch (Exception ignored) {}
    }

    private void deleteRec(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) { for (File k : kids) deleteRec(k); }
        f.delete();
    }

    private static String guessMime(String path) {
        String low = path.toLowerCase(java.util.Locale.ROOT);
        if (low.endsWith(".wasm")) return "application/wasm";
        if (low.endsWith(".mjs") || low.endsWith(".js")) return "application/javascript";
        if (low.endsWith(".json")) return "application/json";
        if (low.endsWith(".zip")) return "application/zip";
        if (low.endsWith(".txt") || low.endsWith(".ts")) return "text/plain";
        return "application/octet-stream";
    }

    private static WebResourceResponse empty404() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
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

    private static Map<String, String> parseExtraFiles(String json) {
        Map<String, String> map = new HashMap<>();
        if (json == null || json.isEmpty()) return map;
        try {
            JSONObject obj = new JSONObject(json);
            Iterator<String> it = obj.keys();
            while (it.hasNext()) {
                String k = it.next();
                map.put(k, obj.optString(k, ""));
            }
        } catch (Exception ignored) {}
        return map;
    }

    public class AndroidBridge {
        @JavascriptInterface
        public boolean isAndroid() {
            return true;
        }

        @JavascriptInterface
        public String getRuntimeCatalog() {
            return RuntimeManager.buildRuntimeCatalogJson(MainActivity.this);
        }

        @JavascriptInterface
        public String getRuntimeInfo() {
            String abi = (Build.SUPPORTED_ABIS != null && Build.SUPPORTED_ABIS.length > 0) ? Build.SUPPORTED_ABIS[0] : "unknown";
            return "{\"abi\":\"" + abi + "\",\"sdk\":" + Build.VERSION.SDK_INT
                + ",\"bundled\":[\"javascript\",\"typescript\",\"html\",\"css\",\"json\",\"markdown\",\"sql\",\"c\",\"python\",\"java\",\"bash\",\"ruby\",\"lua\"]}";
        }

        @JavascriptInterface
        public String runLua(String code, String stdinText, String fileName, boolean compileOnly, int timeoutMs) {
            return LuaBridge.execute(code, stdinText, fileName, compileOnly, timeoutMs);
        }

        @JavascriptInterface
        public String runRuby(String code, String stdinText, String fileName, boolean compileOnly, int timeoutMs) {
            return RubyBridge.execute(code, stdinText, fileName, compileOnly, timeoutMs);
        }

        @JavascriptInterface
        public String runC(String fileName, String code, String extraFilesJson, String stdinText, boolean compileOnly, int timeoutMs) {
            return CBridge.execute(MainActivity.this, fileName, code, parseExtraFiles(extraFilesJson), stdinText, compileOnly, timeoutMs);
        }

        @JavascriptInterface
        public String runJava(String fileName, String code, String extraFilesJson, String stdinText, boolean compileOnly, int timeoutMs) {
            return JavaBridge.execute(MainActivity.this, fileName, code, parseExtraFiles(extraFilesJson), stdinText, compileOnly, timeoutMs);
        }

        @JavascriptInterface
        public String runShell(String script, String stdinText, boolean compileOnly, int timeoutMs) {
            return ShellBridge.execute(MainActivity.this, script, stdinText, compileOnly, timeoutMs);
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
