package com.mastercoding.offlineide.nativebridges;

import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

public final class LuaBridge {
    private static final boolean LOADED;
    private static final String LOAD_ERROR;

    static {
        boolean ok = false;
        String err = "";
        try {
            System.loadLibrary("mclua");
            ok = true;
        } catch (Throwable t) {
            err = t.getMessage() != null ? t.getMessage() : t.toString();
        }
        LOADED = ok;
        LOAD_ERROR = err;
    }

    private LuaBridge() {}

    public static boolean isAvailable() { return LOADED; }
    public static String getLoadError() { return LOAD_ERROR; }

    private static native String nativeExec(String code, String stdinText, String fileName, boolean compileOnly, int timeoutMs);

    public static String execute(String code, String stdinText, String fileName, boolean compileOnly, int timeoutMs) {
        if (!LOADED) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"unavailable\",\"line\":1,\"stdout\":\"\",\"stderr\":\"libmclua.so not loaded: "
                + escapeJson(LOAD_ERROR) + "\",\"version\":\"Lua 5.4.7\"}";
        }
        int safeTimeout = Math.max(500, Math.min(timeoutMs, 60000));
        ExecutorService exec = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "mc-lua-worker");
            t.setDaemon(true);
            return t;
        });
        try {
            Callable<String> task = () -> nativeExec(
                code != null ? code : "",
                stdinText != null ? stdinText : "",
                fileName != null ? fileName : "main.lua",
                compileOnly,
                safeTimeout
            );
            Future<String> fut = exec.submit(task);
            return fut.get(safeTimeout + 1500L, TimeUnit.MILLISECONDS);
        } catch (TimeoutException te) {
            return "{\"ok\":false,\"exitCode\":124,\"errorType\":\"timeout\",\"line\":1,\"stdout\":\"\",\"stderr\":\"Lua execution timed out after " + safeTimeout + " ms\",\"version\":\"Lua 5.4.7\"}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"runtime_error\",\"line\":1,\"stdout\":\"\",\"stderr\":\"" + escapeJson(t.toString()) + "\",\"version\":\"Lua 5.4.7\"}";
        } finally {
            exec.shutdownNow();
        }
    }

    public static String escapeJson(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) sb.append(String.format(java.util.Locale.ROOT, "\\u%04x", (int) c));
                    else sb.append(c);
            }
        }
        return sb.toString();
    }
}
