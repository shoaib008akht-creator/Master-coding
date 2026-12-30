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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Master Coding Offline IDE v5.0 — Real TinyCC 0.9.28rc ARM64 C99/C11 Adapter
 * Fixes v4.0 bugs:
 *   1. Bundles ALL 23 Bionic C/POSIX headers (incl. stdint.h, xlocale.h, android/*) + ARM64 libtcc1.a & runmain.o.
 *   2. Uses .v5_ok marker so upgrades replace broken v4.0 cached headers automatically.
 *   3. Passes Bionic compat defines (-DBIONIC_IOCTL_NO_SIGNEDNESS_OVERLOAD, -D_Nonnull=, etc.) and -B<tccDir>.
 *   4. Removes buggy trailing -lm after -run (which passed "-lm" as argv[1] to main()).
 *   5. Uses a strict C/GCC/Clang/TinyCC diagnostic parser that SKIPS "In file included from", "from ",
 *      "In function", and caret lines — never blaming "#include <stdio.h>" or setting wrong="c".
 */
public final class CBridge {
    private static final int MAX_OUT = 1024 * 1024;
    private static final Pattern TCC_GCC_DIAG = Pattern.compile(
        "^([^:\\n]+):(\\d+):(?:(\\d+):)?\\s*(fatal error|error|warning|note):\\s*(.+)$",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern TCC_PLAIN_DIAG = Pattern.compile(
        "^([^:\\n]+\\.(?:c|h)):(\\d+):\\s*(.+)$",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern QUOTED_TOK = Pattern.compile("(?:got|near|undeclared|unknown type name)\\s+'([^']+)'|'([A-Za-z_][A-Za-z0-9_]*)'");
    private static volatile boolean assetsReady = false;

    private CBridge() {}

    public static File getTccBinary(Context ctx) {
        return new File(ctx.getApplicationInfo().nativeLibraryDir, "libmctcc.so");
    }

    public static boolean isAvailable(Context ctx) {
        File bin = getTccBinary(ctx);
        return bin.exists() && bin.canExecute();
    }

    public static synchronized File ensureTccRuntime(Context ctx) {
        File base = new File(ctx.getFilesDir(), "runtimes/tcc");
        File marker = new File(base, ".v5_ok");
        if (assetsReady && marker.exists()) return base;
        if (marker.exists()
            && new File(base, "include/stdint.h").exists()
            && new File(base, "include/stdio.h").exists()
            && new File(base, "libtcc1.a").exists()
            && new File(base, "runmain.o").exists()) {
            assetsReady = true;
            return base;
        }
        try {
            // Wipe stale v4.0 headers so missing stdint.h / xlocale.h / libtcc1.a are cleanly replaced
            deleteRec(base);
            base.mkdirs();
            copyAssetDir(ctx.getAssets(), "public/runtimes/tcc", base);
            try (FileOutputStream fos = new FileOutputStream(marker)) {
                fos.write("5.0".getBytes(StandardCharsets.UTF_8));
            }
            assetsReady = true;
        } catch (Exception ignored) {}
        return base;
    }

    private static void copyAssetDir(AssetManager am, String assetPath, File destDir) throws Exception {
        String[] list = am.list(assetPath);
        if (list == null || list.length == 0) {
            if (destDir.getParentFile() != null) destDir.getParentFile().mkdirs();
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

    private static String extractToken(String[] srcLines, int lineNum, int colNum, String message) {
        String msgLow = message.toLowerCase(java.util.Locale.ROOT);
        if ((msgLow.contains("include file") || msgLow.contains("file not found")) && message.contains("'")) {
            int a = message.indexOf('\'');
            int b = message.indexOf('\'', a + 1);
            if (b > a) return message.substring(a + 1, b);
        }
        Matcher mq = QUOTED_TOK.matcher(message);
        if (mq.find()) {
            String tok = mq.group(1) != null ? mq.group(1) : mq.group(2);
            if (tok != null && !tok.isEmpty() && tok.length() <= 40) return tok;
        }
        if (lineNum >= 1 && lineNum <= srcLines.length) {
            String ln = srcLines[lineNum - 1];
            if (!ln.trim().isEmpty()) {
                int idx = Math.max(0, Math.min(ln.length() - 1, colNum - 1));
                String sub = ln.substring(idx).trim();
                Matcher mw = Pattern.compile("^[A-Za-z_][A-Za-z0-9_]*|^\\S+").matcher(sub);
                if (mw.find()) return mw.group(0);
            }
        }
        return "—";
    }

    private static String suggestFix(String msg, String wrong) {
        String low = msg.toLowerCase(java.util.Locale.ROOT);
        if (low.contains("';' expected") || low.contains("expected ';'")) return ";";
        if (low.contains("')' expected") || low.contains("expected ')'")) return ")";
        if (low.contains("'}' expected") || low.contains("expected '}'")) return "}";
        if ((low.contains("include file") || low.contains("file not found")) && low.contains("not found")) return "Check header name";
        if (low.contains("undeclared")) return "Declare " + wrong;
        return "Check line";
    }

    private static String inferCategory(String msg, String sev) {
        String low = msg.toLowerCase(java.util.Locale.ROOT);
        if ("warning".equals(sev)) return "Warning";
        if (low.contains("include file") || low.contains("file not found") || low.contains("macro") || low.contains("#")) return "Preprocessor";
        if (low.contains("undefined symbol") || low.contains("undefined reference") || low.contains("library")) return "Linker";
        if (low.contains("incompatible") || low.contains("type") || low.contains("undeclared")) return "Type/Semantic";
        return "Syntax";
    }

    private static String parseDiagnosticsJson(String stdErr, String safeMain, Map<String, String> sourceMap, int[] firstErrLineOut) {
        StringBuilder sb = new StringBuilder("[");
        int count = 0;
        String[] lines = (stdErr != null ? stdErr : "").split("\\r?\\n");
        for (String raw : lines) {
            String trimmed = raw.trim();
            if (trimmed.isEmpty()) continue;
            // Strictly ignore GCC/Clang/TinyCC include-chain & context headers — NEVER report as errors!
            if (trimmed.startsWith("In file included from ")
                || trimmed.startsWith("from ")
                || trimmed.contains(": In function ")
                || trimmed.contains(": At top level:")
                || trimmed.startsWith("^")
                || trimmed.startsWith("~")
                || trimmed.startsWith("|")) {
                continue;
            }
            if (trimmed.startsWith("tcc: error:") || trimmed.startsWith("tcc: warning:")) {
                boolean isWarn = trimmed.startsWith("tcc: warning:");
                String msg = trimmed.substring(isWarn ? 13 : 11).trim();
                String sev = isWarn ? "warning" : "error";
                String tok = extractToken(new String[0], 1, 1, msg);
                if (msg.contains("file '") && msg.contains("not found")) {
                    // Toolchain/linker error, not line 1 #include
                    if (count > 0) sb.append(",");
                    sb.append("{\"file\":\"").append(LuaBridge.escapeJson(safeMain))
                      .append("\",\"line\":1,\"col\":1,\"severity\":\"").append(sev)
                      .append("\",\"category\":\"Linker\",\"wrong\":\"").append(LuaBridge.escapeJson(tok))
                      .append("\",\"correct\":\"Check build\",\"message\":\"")
                      .append(LuaBridge.escapeJson(msg)).append("\"}");
                    count++;
                } else {
                    if (count > 0) sb.append(",");
                    sb.append("{\"file\":\"").append(LuaBridge.escapeJson(safeMain))
                      .append("\",\"line\":1,\"col\":1,\"severity\":\"").append(sev)
                      .append("\",\"category\":\"").append(inferCategory(msg, sev))
                      .append("\",\"wrong\":\"").append(LuaBridge.escapeJson(tok))
                      .append("\",\"correct\":\"Check line\",\"message\":\"")
                      .append(LuaBridge.escapeJson(msg)).append("\"}");
                    count++;
                }
                if (count >= 40) break;
                continue;
            }

            String fpath = null, sev = "error", msg = null;
            int ln = 1, cl = 1;
            Matcher m1 = TCC_GCC_DIAG.matcher(raw);
            if (m1.matches()) {
                fpath = m1.group(1).trim();
                ln = Integer.parseInt(m1.group(2));
                cl = m1.group(3) != null ? Integer.parseInt(m1.group(3)) : 1;
                String rawSev = m1.group(4).toLowerCase(java.util.Locale.ROOT);
                if ("note".equals(rawSev)) continue;
                sev = "warning".equals(rawSev) ? "warning" : "error";
                msg = m1.group(5).trim();
            } else {
                Matcher m2 = TCC_PLAIN_DIAG.matcher(raw);
                if (m2.matches()) {
                    fpath = m2.group(1).trim();
                    ln = Integer.parseInt(m2.group(2));
                    msg = m2.group(3).trim();
                    if (msg.toLowerCase(java.util.Locale.ROOT).startsWith("warning:")) {
                        sev = "warning";
                        msg = msg.substring(8).trim();
                    }
                }
            }
            if (msg == null) continue;
            // Ignore secondary path notes inside system/bionic headers unless it's a genuine user-side error
            String baseName = new File(fpath).getName();
            boolean isSystemHeader = fpath.contains("/runtimes/tcc/include/");
            if (isSystemHeader && "warning".equals(sev)) continue;

            String srcText = sourceMap.get(baseName);
            String[] srcLines = srcText != null ? srcText.split("\\r?\\n", -1) : new String[0];
            String displayFile = isSystemHeader ? baseName + " (system header)" : baseName;
            String wrong = isSystemHeader ? baseName : extractToken(srcLines, ln, cl, msg);
            String correct = suggestFix(msg, wrong);
            String cat = inferCategory(msg, sev);

            if (!isSystemHeader && "error".equals(sev) && firstErrLineOut[0] == 0) {
                firstErrLineOut[0] = ln;
            }
            if (count > 0) sb.append(",");
            sb.append("{\"file\":\"").append(LuaBridge.escapeJson(displayFile))
              .append("\",\"line\":").append(isSystemHeader ? 1 : ln)
              .append(",\"col\":").append(cl)
              .append(",\"severity\":\"").append(sev)
              .append("\",\"category\":\"").append(cat)
              .append("\",\"wrong\":\"").append(LuaBridge.escapeJson(wrong))
              .append("\",\"correct\":\"").append(LuaBridge.escapeJson(correct))
              .append("\",\"message\":\"").append(LuaBridge.escapeJson(msg)).append("\"}");
            if (++count >= 40) break;
        }
        sb.append("]");
        return sb.toString();
    }

    public static String execute(Context ctx, String mainFile, String code, Map<String, String> extraFiles,
                                 String stdinText, boolean compileOnly, int timeoutMs) {
        File tcc = getTccBinary(ctx);
        if (!tcc.exists() || !tcc.canExecute()) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"unavailable\",\"line\":0,\"problems\":[],\"stdout\":\"\",\"stderr\":\"TinyCC ARM64 binary (libmctcc.so) is not installed for this device ABI.\",\"version\":\"TinyCC 0.9.28rc\"}";
        }
        File tccDir = ensureTccRuntime(ctx);
        File incDir = new File(tccDir, "include");
        File runDir = new File(ctx.getCacheDir(), "mc_c/run_" + System.nanoTime());
        runDir.mkdirs();
        int safeTimeout = Math.max(1000, Math.min(timeoutMs, 60000));
        Process proc = null;
        try {
            String safeMain = new File(mainFile != null && !mainFile.isEmpty() ? mainFile : "main.c").getName();
            if (!safeMain.endsWith(".c")) safeMain = "main.c";
            File srcFile = new File(runDir, safeMain);
            String mainCode = code != null ? code : "";
            writeFile(srcFile, mainCode);

            Map<String, String> sourceMap = new HashMap<>();
            sourceMap.put(safeMain, mainCode);

            List<File> cFiles = new ArrayList<>();
            cFiles.add(srcFile);
            if (extraFiles != null) {
                for (Map.Entry<String, String> e : extraFiles.entrySet()) {
                    String name = new File(e.getKey()).getName();
                    if (name.isEmpty() || name.equals(safeMain)) continue;
                    String content = e.getValue() != null ? e.getValue() : "";
                    File hf = new File(runDir, name);
                    writeFile(hf, content);
                    sourceMap.put(name, content);
                    if (name.endsWith(".c") && !content.matches("(?s).*\\b(int|void)\\s+main\\s*\\(.*")) {
                        cFiles.add(hf);
                    }
                }
            }

            List<String> cmd = new ArrayList<>();
            cmd.add(tcc.getAbsolutePath());
            cmd.add("-B" + tccDir.getAbsolutePath());
            cmd.add("-nostdinc");
            cmd.add("-I" + incDir.getAbsolutePath());
            cmd.add("-I" + runDir.getAbsolutePath());
            // Android Bionic ARM64 C99/C11 compatibility definitions for TinyCC
            cmd.add("-D__ANDROID__");
            cmd.add("-D__ANDROID_API__=24");
            cmd.add("-D__aarch64__");
            cmd.add("-D__LP64__");
            cmd.add("-D_Nonnull=");
            cmd.add("-D_Nullable=");
            cmd.add("-D_Null_unspecified=");
            cmd.add("-DBIONIC_IOCTL_NO_SIGNEDNESS_OVERLOAD");
            cmd.add("-D__has_feature(x)=0");
            cmd.add("-D__has_extension(x)=0");
            cmd.add("-Wall");
            if (compileOnly) {
                cmd.add("-c");
                cmd.add("-o");
                cmd.add(new File(runDir, "check.o").getAbsolutePath());
                cmd.add(srcFile.getAbsolutePath());
            } else {
                // Note: Do NOT place -lm after -run (TinyCC passes args after -run <file> as argv[] to main()).
                // libm.so is already loaded in libmctcc.so's process namespace via NEEDED libm.so.
                cmd.add("-run");
                for (File cf : cFiles) cmd.add(cf.getAbsolutePath());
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
                return "{\"ok\":false,\"exitCode\":124,\"errorType\":\"timeout\",\"line\":0,\"problems\":[],\"stdout\":\""
                    + LuaBridge.escapeJson(outHolder[0]) + "\",\"stderr\":\"C execution timed out after " + safeTimeout + " ms\",\"version\":\"TinyCC 0.9.28rc (ARM64)\"}";
            }
            tOut.join(2000); tErr.join(2000);
            int ec = proc.exitValue();
            String stdOut = outHolder[0] != null ? outHolder[0] : "";
            String stdErr = errHolder[0] != null ? errHolder[0] : "";
            int[] firstErrLine = new int[] { 0 };
            String probsJson = parseDiagnosticsJson(stdErr, safeMain, sourceMap, firstErrLine);
            boolean hasCompileDiag = ec != 0 && !probsJson.equals("[]");
            String errType = ec == 0 ? "none" : (compileOnly || hasCompileDiag ? "compile_error" : "runtime_error");
            return "{\"ok\":" + (ec == 0) + ",\"exitCode\":" + ec + ",\"errorType\":\"" + errType
                + "\",\"line\":" + firstErrLine[0]
                + ",\"problems\":" + probsJson
                + ",\"stdout\":\"" + LuaBridge.escapeJson(stdOut)
                + "\",\"stderr\":\"" + LuaBridge.escapeJson(stdErr) + "\",\"version\":\"TinyCC 0.9.28rc (ARM64)\"}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"runtime_error\",\"line\":0,\"problems\":[],\"stdout\":\"\",\"stderr\":\""
                + LuaBridge.escapeJson(t.getMessage() != null ? t.getMessage() : t.toString()) + "\",\"version\":\"TinyCC 0.9.28rc (ARM64)\"}";
        } finally {
            if (proc != null) { try { proc.destroyForcibly(); } catch (Exception ignored) {} }
            deleteRec(runDir);
        }
    }
}
