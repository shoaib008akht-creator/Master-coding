package com.mastercoding.offlineide.nativebridges;

import android.content.Context;

import dalvik.system.DexClassLoader;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.PrintStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Genuine on-device Java Compiler & Runner:
 *   Eclipse ECJ 3.33.0 (.java -> .class) -> dalvik-dx (.class -> .dex) -> Android ART DexClassLoader
 * Zero Termux, zero PC, zero external server, zero internet.
 */
public final class JavaBridge {
    private static final Object IO_LOCK = new Object();
    private static final int MAX_OUT = 1024 * 1024;
    private static final Pattern ECJ_HEADER = Pattern.compile("(ERROR|WARNING)\\s+in\\s+(.+?\\.java)\\s+\\(at line (\\d+)\\)");
    private static final Pattern PUB_CLASS = Pattern.compile("\\bpublic\\s+(?:final\\s+|abstract\\s+)?class\\s+(\\w+)");
    private static final Pattern ANY_CLASS = Pattern.compile("\\bclass\\s+(\\w+)");
    private static final Pattern PKG_PAT = Pattern.compile("^\\s*package\\s+([\\w.]+)\\s*;", Pattern.MULTILINE);

    private JavaBridge() {}

    public static boolean isAvailable() {
        try {
            Class.forName("org.eclipse.jdt.internal.compiler.batch.Main");
            Class.forName("com.android.dx.command.dexer.Main");
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    private static File ensureRtStub(Context ctx) throws Exception {
        File dir = new File(ctx.getFilesDir(), "runtimes/java");
        dir.mkdirs();
        File stub = new File(dir, "android-rt-stub.jar");
        if (stub.exists() && stub.length() > 100_000) return stub;
        try (InputStream in = ctx.getAssets().open("public/runtimes/java/android-rt-stub.jar");
             FileOutputStream out = new FileOutputStream(stub)) {
            byte[] buf = new byte[8192];
            int r;
            while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
        }
        return stub;
    }

    private static void writeFile(File f, String text) throws Exception {
        if (f.getParentFile() != null) f.getParentFile().mkdirs();
        try (FileOutputStream fos = new FileOutputStream(f)) {
            fos.write((text != null ? text : "").getBytes(StandardCharsets.UTF_8));
        }
    }

    private static void deleteRec(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) { for (File k : kids) deleteRec(k); }
        f.delete();
    }

    private static String parseMainClass(String code, String fallback) {
        Matcher mp = PKG_PAT.matcher(code);
        String pkg = mp.find() ? mp.group(1) : null;
        Matcher m = PUB_CLASS.matcher(code);
        String cls = m.find() ? m.group(1) : null;
        if (cls == null) {
            Matcher m2 = ANY_CLASS.matcher(code);
            if (m2.find()) cls = m2.group(1);
        }
        if (cls == null) cls = fallback;
        return (pkg != null && !pkg.isEmpty()) ? (pkg + "." + cls) : cls;
    }

    private static String extractClassName(String code, String fileName) {
        Matcher m = PUB_CLASS.matcher(code);
        if (m.find()) return m.group(1);
        int dot = fileName.lastIndexOf('.');
        return dot > 0 ? fileName.substring(0, dot) : fileName;
    }

    private static int firstEcjLine(String diag) {
        Matcher m = ECJ_HEADER.matcher(diag);
        if (m.find()) {
            try { return Integer.parseInt(m.group(3)); } catch (Exception ignored) {}
        }
        return 1;
    }

    private static int firstStackLine(Throwable t, String targetSimpleClass) {
        for (StackTraceElement ste : t.getStackTrace()) {
            if (ste.getLineNumber() > 0 && ste.getClassName().endsWith(targetSimpleClass)) {
                return ste.getLineNumber();
            }
        }
        return 1;
    }

    private static String buildProblemsJson(String diag) {
        StringBuilder sb = new StringBuilder("[");
        String[] blocks = diag.split("----------\\s*");
        int count = 0;
        for (String b : blocks) {
            Matcher m = ECJ_HEADER.matcher(b);
            if (!m.find()) continue;
            String sev = "WARNING".equalsIgnoreCase(m.group(1)) ? "warning" : "error";
            String file = new File(m.group(2)).getName();
            int line = 1;
            try { line = Integer.parseInt(m.group(3)); } catch (Exception ignored) {}
            String[] lines = b.split("\\r?\\n");
            String msg = "";
            String srcLine = "";
            int col = 1;
            int caretLen = 1;
            for (int i = 0; i < lines.length; i++) {
                String t = lines[i];
                String tr = t.trim();
                if (tr.startsWith("^") && i > 0) {
                    srcLine = lines[i - 1];
                    int firstCaret = t.indexOf('^');
                    if (firstCaret >= 0) {
                        col = firstCaret + 1;
                        int lastCaret = t.lastIndexOf('^');
                        caretLen = Math.max(1, lastCaret - firstCaret + 1);
                    }
                }
            }
            for (int i = lines.length - 1; i >= 0; i--) {
                String t = lines[i].trim();
                if (!t.isEmpty() && !t.startsWith("^") && !t.contains("problems (") && !t.contains("problem (")) {
                    msg = t;
                    break;
                }
            }
            if (msg.isEmpty()) msg = "Java compilation " + sev;
            String wrong = "—";
            if (!srcLine.isEmpty() && col - 1 < srcLine.length()) {
                int end = Math.min(srcLine.length(), col - 1 + caretLen);
                String cand = srcLine.substring(Math.max(0, col - 1), end).trim();
                if (!cand.isEmpty() && cand.length() <= 40) wrong = cand;
            }
            String category = "warning".equals(sev) ? "Warning"
                : (msg.toLowerCase(java.util.Locale.ROOT).contains("cannot convert") || msg.toLowerCase(java.util.Locale.ROOT).contains("type") || msg.toLowerCase(java.util.Locale.ROOT).contains("resolved") ? "Type/Semantic" : "Syntax");
            if (count > 0) sb.append(",");
            sb.append("{\"file\":\"").append(LuaBridge.escapeJson(file))
              .append("\",\"line\":").append(line)
              .append(",\"col\":").append(col)
              .append(",\"severity\":\"").append(sev)
              .append("\",\"category\":\"").append(category)
              .append("\",\"wrong\":\"").append(LuaBridge.escapeJson(wrong))
              .append("\",\"correct\":\"Check line\",\"message\":\"")
              .append(LuaBridge.escapeJson(msg)).append("\"}");
            if (++count >= 30) break;
        }
        sb.append("]");
        return sb.toString();
    }

    public static String execute(Context ctx, String mainFile, String code, Map<String, String> extraFiles,
                                 String stdinText, boolean compileOnly, int timeoutMs) {
        if (!isAvailable()) {
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"unavailable\",\"line\":1,\"problems\":[],\"stdout\":\"\",\"stderr\":\"ECJ/DX compiler classes not bundled in APK\",\"version\":\"ECJ 3.33.0\"}";
        }
        File runDir = new File(ctx.getCacheDir(), "mc_java/run_" + System.nanoTime());
        File srcDir = new File(runDir, "src");
        File clsDir = new File(runDir, "classes");
        File optDir = new File(runDir, "opt");
        srcDir.mkdirs(); clsDir.mkdirs(); optDir.mkdirs();
        int safeTimeout = Math.max(1000, Math.min(timeoutMs, 60000));

        try {
            File rtStub = ensureRtStub(ctx);
            String clsSimple = extractClassName(code != null ? code : "", mainFile != null ? mainFile : "Main.java");
            String mainFileName = clsSimple + ".java";
            File mainSrc = new File(srcDir, mainFileName);
            writeFile(mainSrc, code != null ? code : "");

            List<String> allSrcPaths = new ArrayList<>();
            allSrcPaths.add(mainSrc.getAbsolutePath());
            if (extraFiles != null) {
                for (Map.Entry<String, String> e : extraFiles.entrySet()) {
                    String nm = new File(e.getKey()).getName();
                    if (nm.endsWith(".java") && !nm.equals(mainFileName)) {
                        File f = new File(srcDir, nm);
                        writeFile(f, e.getValue());
                        allSrcPaths.add(f.getAbsolutePath());
                    }
                }
            }

            // 1. Compile with real Eclipse ECJ 3.33.0
            StringWriter swOut = new StringWriter();
            StringWriter swErr = new StringWriter();
            List<String> ecjArgs = new ArrayList<>();
            ecjArgs.add("-1.8");
            ecjArgs.add("-encoding"); ecjArgs.add("UTF-8");
            ecjArgs.add("-bootclasspath"); ecjArgs.add(rtStub.getAbsolutePath());
            ecjArgs.add("-sourcepath"); ecjArgs.add(srcDir.getAbsolutePath());
            ecjArgs.add("-d"); ecjArgs.add(clsDir.getAbsolutePath());
            ecjArgs.addAll(allSrcPaths);

            Class<?> ecjMain = Class.forName("org.eclipse.jdt.internal.compiler.batch.Main");
            Object ecjInst = ecjMain.getConstructor(PrintWriter.class, PrintWriter.class, boolean.class)
                .newInstance(new PrintWriter(swOut), new PrintWriter(swErr), Boolean.FALSE);
            Method compileM = ecjMain.getMethod("compile", String[].class);
            Boolean compiled = (Boolean) compileM.invoke(ecjInst, (Object) ecjArgs.toArray(new String[0]));

            String diagText = (swErr.toString() + "\n" + swOut.toString()).trim();
            String probsJson = buildProblemsJson(diagText);
            if (!Boolean.TRUE.equals(compiled)) {
                int ln = firstEcjLine(diagText);
                return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"compile_error\",\"line\":" + ln
                    + ",\"problems\":" + probsJson
                    + ",\"stdout\":\"\",\"stderr\":\"" + LuaBridge.escapeJson(diagText)
                    + "\",\"version\":\"Eclipse ECJ 3.33.0 (Java 8 -> ART)\"}";
            }
            if (compileOnly) {
                return "{\"ok\":true,\"exitCode\":0,\"errorType\":\"none\",\"line\":0,\"problems\":" + probsJson
                    + ",\"stdout\":\"\",\"stderr\":\"\",\"version\":\"Eclipse ECJ 3.33.0 (Java 8 -> ART)\"}";
            }

            // 2. Dex .class -> app.dex using real dalvik-dx (dexer.Main takes NO --dex flag!)
            File dexFile = new File(runDir, "app.dex");
            String[] dxArgs = new String[] { "--output=" + dexFile.getAbsolutePath(), clsDir.getAbsolutePath() };
            Class<?> dxMain = Class.forName("com.android.dx.command.dexer.Main");
            Integer dxRc = (Integer) dxMain.getMethod("run", dxMain.getDeclaredClasses().length > 0
                ? Class.forName("com.android.dx.command.dexer.Main$Arguments")
                : String[].class).invoke(null, buildDxArg(dxArgs));
            if (dxRc == null || dxRc != 0 || !dexFile.exists()) {
                return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"compile_error\",\"line\":1,\"problems\":[],\"stdout\":\"\",\"stderr\":\"DEX conversion failed (exit " + dxRc + ")\",\"version\":\"ECJ 3.33.0 + dalvik-dx\"}";
            }

            // Android 14/15 DCL requirement: mark dynamically loaded dex read-only before DexClassLoader
            dexFile.setReadOnly();

            // 3. Execute main(String[]) on Android ART VM with captured I/O & timeout
            String fqn = parseMainClass(code != null ? code : "", clsSimple);
            DexClassLoader loader = new DexClassLoader(dexFile.getAbsolutePath(), optDir.getAbsolutePath(), null, JavaBridge.class.getClassLoader());
            Class<?> targetCls = loader.loadClass(fqn);
            Method mainM = targetCls.getMethod("main", String[].class);

            final String[] resHolder = new String[1];
            ExecutorService exec = Executors.newSingleThreadExecutor(r -> {
                Thread t = new Thread(r, "mc-java-worker");
                t.setDaemon(true);
                return t;
            });
            try {
                Future<?> fut = exec.submit(() -> {
                    synchronized (IO_LOCK) {
                        PrintStream oldOut = System.out;
                        PrintStream oldErr = System.err;
                        InputStream oldIn = System.in;
                        ByteArrayOutputStream capOut = new ByteArrayOutputStream();
                        ByteArrayOutputStream capErr = new ByteArrayOutputStream();
                        int exitCode = 0;
                        String errType = "none";
                        int errLine = 0;
                        try {
                            System.setOut(new PrintStream(capOut, true, StandardCharsets.UTF_8.name()));
                            System.setErr(new PrintStream(capErr, true, StandardCharsets.UTF_8.name()));
                            System.setIn(new ByteArrayInputStream((stdinText != null ? stdinText : "").getBytes(StandardCharsets.UTF_8)));
                            mainM.invoke(null, (Object) new String[0]);
                        } catch (InvocationTargetException ite) {
                            Throwable cause = ite.getCause() != null ? ite.getCause() : ite;
                            exitCode = 1;
                            errType = "runtime_error";
                            errLine = firstStackLine(cause, clsSimple);
                            StringWriter esw = new StringWriter();
                            cause.printStackTrace(new PrintWriter(esw));
                            try { capErr.write(esw.toString().getBytes(StandardCharsets.UTF_8)); } catch (Exception ignored) {}
                        } catch (Throwable t) {
                            exitCode = 1;
                            errType = "runtime_error";
                            errLine = firstStackLine(t, clsSimple);
                            try { capErr.write((t.toString() + "\n").getBytes(StandardCharsets.UTF_8)); } catch (Exception ignored) {}
                        } finally {
                            System.setOut(oldOut);
                            System.setErr(oldErr);
                            System.setIn(oldIn);
                        }
                        String sOut = new String(capOut.toByteArray(), 0, Math.min(capOut.size(), MAX_OUT), StandardCharsets.UTF_8);
                        String sErr = new String(capErr.toByteArray(), 0, Math.min(capErr.size(), MAX_OUT), StandardCharsets.UTF_8);
                        resHolder[0] = "{\"ok\":" + (exitCode == 0) + ",\"exitCode\":" + exitCode
                            + ",\"errorType\":\"" + errType + "\",\"line\":" + errLine
                            + ",\"problems\":" + probsJson
                            + ",\"stdout\":\"" + LuaBridge.escapeJson(sOut)
                            + "\",\"stderr\":\"" + LuaBridge.escapeJson(sErr)
                            + "\",\"version\":\"Eclipse ECJ 3.33.0 + Android ART\"}";
                    }
                });
                fut.get(safeTimeout, TimeUnit.MILLISECONDS);
                return resHolder[0];
            } catch (TimeoutException te) {
                return "{\"ok\":false,\"exitCode\":124,\"errorType\":\"timeout\",\"line\":1,\"problems\":[],\"stdout\":\"\",\"stderr\":\"Java execution timed out after " + safeTimeout + " ms\",\"version\":\"Eclipse ECJ 3.33.0 + Android ART\"}";
            } finally {
                exec.shutdownNow();
            }
        } catch (Throwable t) {
            String msg = t.getMessage() != null ? t.getMessage() : t.toString();
            return "{\"ok\":false,\"exitCode\":1,\"errorType\":\"runtime_error\",\"line\":1,\"problems\":[],\"stdout\":\"\",\"stderr\":\"" + LuaBridge.escapeJson(msg) + "\",\"version\":\"Eclipse ECJ 3.33.0 + Android ART\"}";
        } finally {
            deleteRec(runDir);
        }
    }

    private static Object buildDxArg(String[] dxArgs) throws Exception {
        Class<?> argsCls = Class.forName("com.android.dx.command.dexer.Main$Arguments");
        Object argsObj = argsCls.getDeclaredConstructor().newInstance();
        Method parse = argsCls.getMethod("parse", String[].class);
        parse.invoke(argsObj, (Object) dxArgs);
        return argsObj;
    }
}
