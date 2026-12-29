package com.mastercoding.offlineide.nativebridges;

import android.content.Context;
import android.content.res.AssetManager;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class CBridge {
    private static final int MAX_OUT = 1024 * 1024;
    private static final Pattern DIAG_PAT = Pattern.compile("([^:\\n]+\\.c):(\\d+):(?:\\s*(warning|error):)?\\s*(.+)", Pattern.CASE_INSENSITIVE);
    private static volatile boolean headersExtracted = false;

    private CBridge() {}

    public static File getTccBinary(Context ctx) {
        return new File(ctx.getApplicationInfo().nativeLibraryDir, "libmctcc.so");
    }

    public static boolean isAvailable(Context ctx) {
        File bin = getTccBinary(ctx);
        return bin.exists() && bin.canExecute();
    }

    public static synchronized File ensureHeaders(Context ctx) {
        File dest = new File(ctx.getFilesDir(), "runtimes/tcc/include");
        File marker = new File(dest, ".v4_ok");
        if (headersExtracted && marker.exists()) return dest;
        if (marker.exists() && new File(dest, "stdio.h").exists()) {
            headersExtracted = true;
            return dest;
        }
        try {
            copyAssetDir(ctx.getAssets(), "public/runtimes/tcc/include", dest);
            try (FileOutputStream fos = new FileOutputStream(marker)) {
                fos.write("4.0".getBytes(StandardCharsets.UTF_8));
            }
            headersExtracted = true;
        } catch (Exception ignored) {}
        return dest;
    }

    private static void copyAssetDir(AssetManager am, String assetPath, File destDir) throws Exception {
        String[] list = am.list(assetPath);
        if (list == null || list.length == 0) {
            destDir.getParentFile().mkdirs();
            try (InputStream in = am.open(assetPath); FileOutputStream out = new FileOutputStream(destDir)) {
                byte[] buf = new byte[8192];
                int r;
                while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
            }
            return;
        }
        destDir.mkdirs();
        for (String name : list) {
            copyAssetDir(am, assetPath + "/" + name, new File(destDir, name));
        }
    }

    private static void writeFile(File f, String content) throws Exception {
        if (f.getParentFile() != null) f.getParentFile().mkdirs();
        try (FileOutputStream fos = new FileOutputStream(f)) {
            fos.write((content != null ? content : "").getBytes(StandardCharsets.UTF_8));
        }
    }

    private static String readLimited(InputStream is) {
        try {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int r;
            int total = 0;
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

    public static String execute(Context ctx, String mainFile, String code, Map<String, String> extraFiles,
                                 String stdinText, boolean compileOnly, int timeoutMs) {
        File tcc = getTccBinary(ctx);
        if (!tcc.exists() || !tcc.canExecute()) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"unavailable\",\"line\":1,\"stdout\":\"\",\"stderr\":\"TinyCC ARM64 binary (libmctcc.so) is not installed for this device ABI.\",\"version\":\"TinyCC 0.9.28rc\"}";
        }
        File incDir = ensureHeaders(ctx);
        File runDir = new File(ctx.getCacheDir(), "mc_c/run_" + System.nanoTime());
        runDir.mkdirs();
        int safeTimeout = Math.max(1000, Math.min(timeoutMs, 60000));
        Process proc = null;
        try {
            String safeMain = new File(mainFile != null && !mainFile.isEmpty() ? mainFile : "main.c").getName();
            if (!safeMain.endsWith(".c")) safeMain = "main.c";
            File srcFile = new File(runDir, safeMain);
            writeFile(srcFile, code);

            List<File> cFiles = new ArrayList<>();
            cFiles.add(srcFile);
            if (extraFiles != null) {
                for (Map.Entry<String, String> e : extraFiles.entrySet()) {
                    String name = new File(e.getKey()).getName();
                    if (name.isEmpty() || name.equals(safeMain)) continue;
                    File hf = new File(runDir, name);
                    writeFile(hf, e.getValue());
                    if (name.endsWith(".c") && !e.getValue().matches("(?s).*\\b(int|void)\\s+main\\s*\\(.*")) {
                        cFiles.add(hf);
                    }
                }
            }

            List<String> cmd = new ArrayList<>();
            cmd.add(tcc.getAbsolutePath());
            cmd.add("-I" + incDir.getAbsolutePath());
            cmd.add("-I" + runDir.getAbsolutePath());
            cmd.add("-Wall");
            if (compileOnly) {
                cmd.add("-c");
                cmd.add("-o");
                cmd.add(new File(runDir, "check.o").getAbsolutePath());
                cmd.add(srcFile.getAbsolutePath());
            } else {
                cmd.add("-run");
                for (File cf : cFiles) cmd.add(cf.getAbsolutePath());
                cmd.add("-lm");
            }

            ProcessBuilder pb = new ProcessBuilder(cmd);
            pb.directory(runDir);
            pb.environment().put("TMPDIR", runDir.getAbsolutePath());
            pb.environment().put("HOME", runDir.getAbsolutePath());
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
            final String[] outHolder = new String[1];
            final String[] errHolder = new String[1];
            Thread tOut = new Thread(() -> outHolder[0] = readLimited(pRef.getInputStream()), "mc-c-out");
            Thread tErr = new Thread(() -> errHolder[0] = readLimited(pRef.getErrorStream()), "mc-c-err");
            tOut.start(); tErr.start();

            boolean finished = proc.waitFor(safeTimeout, TimeUnit.MILLISECONDS);
            if (!finished) {
                proc.destroyForcibly();
                tOut.join(1000); tErr.join(1000);
                return "{\"ok\":false,\"exitCode\":124,\"errorType\":\"timeout\",\"line\":1,\"stdout\":\""
                    + LuaBridge.escapeJson(outHolder[0]) + "\",\"stderr\":\"C execution timed out after " + safeTimeout + " ms\",\"version\":\"TinyCC 0.9.28rc\"}";
            }
            tOut.join(2000); tErr.join(2000);
            int ec = proc.exitValue();
            String stdOut = outHolder[0] != null ? outHolder[0] : "";
            String stdErr = errHolder[0] != null ? errHolder[0] : "";
            int line = 0;
            Matcher m = DIAG_PAT.matcher(stdErr);
            if (m.find()) {
                try { line = Integer.parseInt(m.group(2)); } catch (Exception ignored) {}
            }
            String errType = ec == 0 ? "none" : (compileOnly || m.find(0) ? "compile_error" : "runtime_error");
            return "{\"ok\":" + (ec == 0) + ",\"exitCode\":" + ec + ",\"errorType\":\"" + errType
                + "\",\"line\":" + line + ",\"stdout\":\"" + LuaBridge.escapeJson(stdOut)
                + "\",\"stderr\":\"" + LuaBridge.escapeJson(stdErr) + "\",\"version\":\"TinyCC 0.9.28rc (ARM64)\"}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"runtime_error\",\"line\":1,\"stdout\":\"\",\"stderr\":\""
                + LuaBridge.escapeJson(t.getMessage() != null ? t.getMessage() : t.toString()) + "\",\"version\":\"TinyCC 0.9.28rc\"}";
        } finally {
            if (proc != null) { try { proc.destroyForcibly(); } catch (Exception ignored) {} }
            deleteRec(runDir);
        }
    }
}
