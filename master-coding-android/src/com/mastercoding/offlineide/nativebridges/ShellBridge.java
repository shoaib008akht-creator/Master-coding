package com.mastercoding.offlineide.nativebridges;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class ShellBridge {
    private static final int MAX_OUT = 1024 * 1024;
    private static final Pattern LINE_PAT = Pattern.compile("\\[(\\d+)\\]|line\\s+(\\d+)", Pattern.CASE_INSENSITIVE);

    private ShellBridge() {}

    public static boolean isAvailable() {
        File sh = new File("/system/bin/sh");
        return sh.exists() && sh.canExecute();
    }

    private static String readLimited(InputStream is) {
        try {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int r, total = 0;
            while ((r = is.read(buf)) != -1) {
                int keep = Math.min(r, MAX_OUT - total);
                if (keep > 0) { bos.write(buf, 0, keep); total += keep; }
                if (total >= MAX_OUT) break;
            }
            return bos.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return "";
        }
    }

    private static void deleteRec(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) { for (File k : kids) deleteRec(k); }
        f.delete();
    }

    public static String execute(Context ctx, String script, String stdinText, boolean compileOnly, int timeoutMs) {
        File sh = new File("/system/bin/sh");
        if (!sh.exists() || !sh.canExecute()) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"unavailable\",\"line\":1,\"stdout\":\"\",\"stderr\":\"/system/bin/sh unavailable\",\"version\":\"Android mksh\"}";
        }
        File runDir = new File(ctx.getCacheDir(), "mc_sh/run_" + System.nanoTime());
        runDir.mkdirs();
        int safeTimeout = Math.max(500, Math.min(timeoutMs, 60000));
        Process proc = null;
        try {
            File f = new File(runDir, "script.sh");
            try (FileOutputStream fos = new FileOutputStream(f)) {
                fos.write((script != null ? script : "").getBytes(StandardCharsets.UTF_8));
            }
            ProcessBuilder pb = compileOnly
                ? new ProcessBuilder("/system/bin/sh", "-n", f.getAbsolutePath())
                : new ProcessBuilder("/system/bin/sh", f.getAbsolutePath());
            pb.directory(runDir);
            pb.environment().put("HOME", runDir.getAbsolutePath());
            pb.environment().put("TMPDIR", runDir.getAbsolutePath());
            pb.environment().put("PATH", "/system/bin:/system/xbin");
            proc = pb.start();

            if (!compileOnly && stdinText != null && !stdinText.isEmpty()) {
                try (OutputStream os = proc.getOutputStream()) {
                    os.write(stdinText.getBytes(StandardCharsets.UTF_8));
                    os.flush();
                } catch (Exception ignored) {}
            } else {
                try { proc.getOutputStream().close(); } catch (Exception ignored) {}
            }

            final Process pRef = proc;
            final String[] outH = new String[1];
            final String[] errH = new String[1];
            Thread tOut = new Thread(() -> outH[0] = readLimited(pRef.getInputStream()), "mc-sh-out");
            Thread tErr = new Thread(() -> errH[0] = readLimited(pRef.getErrorStream()), "mc-sh-err");
            tOut.start(); tErr.start();

            if (!proc.waitFor(safeTimeout, TimeUnit.MILLISECONDS)) {
                proc.destroyForcibly();
                tOut.join(1000); tErr.join(1000);
                return "{\"ok\":false,\"exitCode\":124,\"errorType\":\"timeout\",\"line\":1,\"stdout\":\""
                    + LuaBridge.escapeJson(outH[0]) + "\",\"stderr\":\"Shell script timed out\",\"version\":\"Android mksh (POSIX sh)\"}";
            }
            tOut.join(2000); tErr.join(2000);
            int ec = proc.exitValue();
            String stdOut = outH[0] != null ? outH[0] : "";
            String stdErr = errH[0] != null ? errH[0] : "";
            int line = 0;
            Matcher m = LINE_PAT.matcher(stdErr);
            if (m.find()) {
                String g = m.group(1) != null ? m.group(1) : m.group(2);
                try { line = Integer.parseInt(g); } catch (Exception ignored) {}
            }
            String errType = ec == 0 ? "none" : (compileOnly ? "compile_error" : "runtime_error");
            return "{\"ok\":" + (ec == 0) + ",\"exitCode\":" + ec + ",\"errorType\":\"" + errType
                + "\",\"line\":" + line + ",\"stdout\":\"" + LuaBridge.escapeJson(stdOut)
                + "\",\"stderr\":\"" + LuaBridge.escapeJson(stdErr) + "\",\"version\":\"Android /system/bin/sh (mksh)\"}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"runtime_error\",\"line\":1,\"stdout\":\"\",\"stderr\":\""
                + LuaBridge.escapeJson(t.toString()) + "\",\"version\":\"Android mksh\"}";
        } finally {
            if (proc != null) { try { proc.destroyForcibly(); } catch (Exception ignored) {} }
            deleteRec(runDir);
        }
    }
}
