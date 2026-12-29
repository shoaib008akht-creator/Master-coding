package com.mastercoding.offlineide.nativebridges;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

public final class RubyBridge {
    private static final boolean LOADED;
    private static final String LOAD_ERROR;

    static {
        boolean ok = false;
        String err = "";
        try {
            System.loadLibrary("mcmruby");
            ok = true;
        } catch (Throwable t) {
            err = t.getMessage() != null ? t.getMessage() : t.toString();
        }
        LOADED = ok;
        LOAD_ERROR = err;
    }

    private RubyBridge() {}

    public static boolean isAvailable() { return LOADED; }
    public static String getLoadError() { return LOAD_ERROR; }

    private static native String nativeExec(String code, String stdinText, String fileName, boolean compileOnly);

    public static String execute(String code, String stdinText, String fileName, boolean compileOnly, int timeoutMs) {
        if (!LOADED) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"unavailable\",\"line\":1,\"stdout\":\"\",\"stderr\":\"libmcmruby.so not loaded: "
                + LuaBridge.escapeJson(LOAD_ERROR) + "\",\"version\":\"mruby 3.3.0\"}";
        }
        int safeTimeout = Math.max(500, Math.min(timeoutMs, 60000));
        ExecutorService exec = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "mc-ruby-worker");
            t.setDaemon(true);
            return t;
        });
        try {
            Future<String> fut = exec.submit(() -> nativeExec(
                code != null ? code : "",
                stdinText != null ? stdinText : "",
                fileName != null ? fileName : "app.rb",
                compileOnly
            ));
            return fut.get(safeTimeout + 1000L, TimeUnit.MILLISECONDS);
        } catch (TimeoutException te) {
            return "{\"ok\":false,\"exitCode\":124,\"errorType\":\"timeout\",\"line\":1,\"stdout\":\"\",\"stderr\":\"Ruby execution timed out after " + safeTimeout + " ms\",\"version\":\"mruby 3.3.0\"}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"runtime_error\",\"line\":1,\"stdout\":\"\",\"stderr\":\"" + LuaBridge.escapeJson(t.toString()) + "\",\"version\":\"mruby 3.3.0\"}";
        } finally {
            exec.shutdownNow();
        }
    }
}
