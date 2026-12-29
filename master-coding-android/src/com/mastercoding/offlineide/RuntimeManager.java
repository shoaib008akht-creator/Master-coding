package com.mastercoding.offlineide;

import android.content.Context;
import android.os.Build;

import com.mastercoding.offlineide.nativebridges.CBridge;
import com.mastercoding.offlineide.nativebridges.JavaBridge;
import com.mastercoding.offlineide.nativebridges.LuaBridge;
import com.mastercoding.offlineide.nativebridges.RubyBridge;
import com.mastercoding.offlineide.nativebridges.ShellBridge;

import java.io.File;
import java.io.FileInputStream;
import java.security.MessageDigest;

/**
 * Dedicated Internal Runtime Manager for Master Coding Offline IDE v4.0.
 * Strictly distinguishes:
 *   GREEN  -> FULLY OFFLINE (verified real runtime bundled natively / built-in)
 *   AMBER  -> PARTIALLY OFFLINE (real local engine with subset/API/verification limits)
 *   RED    -> NOT INSTALLED (requires separate app-managed offline runtime package)
 *   GREY   -> NOT SUPPORTED (technically unsupported on standalone Android)
 * Zero Termux, zero PC, zero external server, zero internet dependency.
 */
public final class RuntimeManager {
    private RuntimeManager() {}

    public static String sha256File(File f) {
        if (f == null || !f.exists() || !f.isFile()) return "";
        try (FileInputStream fis = new FileInputStream(f)) {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[8192];
            int r;
            while ((r = fis.read(buf)) != -1) md.update(buf, 0, r);
            StringBuilder sb = new StringBuilder();
            for (byte b : md.digest()) sb.append(String.format(java.util.Locale.ROOT, "%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private static boolean hasAsset(Context ctx, String assetPath) {
        try (java.io.InputStream is = ctx.getAssets().open(assetPath)) {
            return is != null;
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean hasPackInstalled(Context ctx, String langId) {
        File dir = new File(ctx.getFilesDir(), "runtimes/" + langId);
        File manifest = new File(dir, "manifest.json");
        return manifest.exists() && manifest.length() > 0;
    }

    public static String buildRuntimeCatalogJson(Context ctx) {
        String abi = (Build.SUPPORTED_ABIS != null && Build.SUPPORTED_ABIS.length > 0) ? Build.SUPPORTED_ABIS[0] : "unknown";
        boolean hasTs = hasAsset(ctx, "public/runtimes/ts/typescript.js");
        boolean hasPyodide = hasAsset(ctx, "public/runtimes/pyodide/pyodide.asm.wasm") && hasAsset(ctx, "public/runtimes/pyodide/python_stdlib.zip");
        boolean hasJava = JavaBridge.isAvailable() && hasAsset(ctx, "public/runtimes/java/android-rt-stub.jar");
        boolean hasC = CBridge.isAvailable(ctx);
        boolean hasLua = LuaBridge.isAvailable();
        boolean hasRuby = RubyBridge.isAvailable();
        boolean hasSh = ShellBridge.isAvailable();

        StringBuilder sb = new StringBuilder(2048);
        sb.append("{\"platform\":\"Android ").append(Build.VERSION.RELEASE)
          .append(" (API ").append(Build.VERSION.SDK_INT).append(")\",")
          .append("\"abi\":\"").append(LuaBridge.escapeJson(abi)).append("\",")
          .append("\"runtimeDir\":\"").append(LuaBridge.escapeJson(new File(ctx.getFilesDir(), "runtimes").getAbsolutePath())).append("\",")
          .append("\"nativeLibDir\":\"").append(LuaBridge.escapeJson(ctx.getApplicationInfo().nativeLibraryDir)).append("\",")
          .append("\"zeroTermux\":true,\"zeroServer\":true,\"zeroCloud\":true,\"languages\":{");

        // APK-bundled real engines (zero Termux / zero server / zero internet)
        appendEntry(sb, "javascript", true, "offline", "GREEN", "FULLY OFFLINE", "Android WebView V8", "bundled-builtin", "Real native V8 ES2023+ runtime", false);
        appendEntry(sb, "typescript", hasTs, hasTs ? "offline" : "missing", hasTs ? "GREEN" : "RED",
            hasTs ? "FULLY OFFLINE" : "NOT INSTALLED", hasTs ? "TypeScript 5.8.3 + V8" : "Not Installed",
            "bundled-asset", hasTs ? "Official Microsoft tsc diagnostics + V8 execution" : "Missing typescript.js", true);
        appendEntry(sb, "html", true, "offline", "GREEN", "FULLY OFFLINE", "WebView HTML5", "bundled-builtin", "Native HTML5 renderer + F9 tag checker", true);
        appendEntry(sb, "css", true, "offline", "GREEN", "FULLY OFFLINE", "WebView CSS3", "bundled-builtin", "Native CSS3 renderer + F9 brace checker", true);
        appendEntry(sb, "json", true, "offline", "GREEN", "FULLY OFFLINE", "Native JSON.parse", "bundled-builtin", "RFC 8259 validator & formatter", true);
        appendEntry(sb, "markdown", true, "offline", "GREEN", "FULLY OFFLINE", "Built-in GFM Preview", "bundled-builtin", "Offline Markdown preview", true);
        appendEntry(sb, "sql", true, "offline", "GREEN", "FULLY OFFLINE", "Android SQLite3", "bundled-os", "Real C SQLiteDatabase engine (in-memory, 2000-row cap)", true);

        // Real APK-bundled native / ART / WASM engines (marked AMBER = PARTIALLY OFFLINE honestly for subset/API/hardware caveats)
        appendEntry(sb, "c", hasC, hasC ? "subset" : "missing", hasC ? "AMBER" : "RED",
            hasC ? "PARTIALLY OFFLINE" : "NOT INSTALLED", hasC ? "TinyCC 0.9.28rc (ARM64)" : "Not Installed",
            "bundled-native-exe", hasC ? "Real ARM64 C99/C11 compiler w/ Bionic headers (not full GCC -O2)" : "Requires arm64-v8a device", true);
        appendEntry(sb, "python", hasPyodide, hasPyodide ? "subset" : "missing", hasPyodide ? "AMBER" : "RED",
            hasPyodide ? "PARTIALLY OFFLINE" : "NOT INSTALLED", hasPyodide ? "CPython 3.14 (Pyodide WASM)" : "Not Installed",
            "bundled-wasm", hasPyodide ? "Real CPython 3.14 stdlib in WASM (no native C wheels like torch)" : "Missing Pyodide assets", true);
        appendEntry(sb, "java", hasJava, hasJava ? "subset" : "missing", hasJava ? "AMBER" : "RED",
            hasJava ? "PARTIALLY OFFLINE" : "NOT INSTALLED", hasJava ? "ECJ 3.33.0 + Android ART" : "Not Installed",
            "bundled-art", hasJava ? "Real Java 8 compiler -> DEX -> ART (no Swing/AWT/Java 21 APIs)" : "Missing ECJ/DX", true);
        appendEntry(sb, "bash", hasSh, hasSh ? "subset" : "missing", hasSh ? "AMBER" : "RED",
            hasSh ? "PARTIALLY OFFLINE" : "NOT INSTALLED", hasSh ? "Android /system/bin/sh (mksh)" : "Not Installed",
            "bundled-os", hasSh ? "Real POSIX shell (mksh; not GNU Bash 5 bashisms)" : "/system/bin/sh unavailable", true);
        appendEntry(sb, "ruby", hasRuby, hasRuby ? "subset" : "missing", hasRuby ? "AMBER" : "RED",
            hasRuby ? "PARTIALLY OFFLINE" : "NOT INSTALLED", hasRuby ? "mruby 3.3.0 (JNI Native)" : "Not Installed",
            "bundled-jni", hasRuby ? "Real Matz mruby 3.3 OOP/blocks/stdlib (no CRuby gems)" : "libmcmruby.so unavailable", true);
        appendEntry(sb, "lua", hasLua, hasLua ? "subset" : "missing", hasLua ? "AMBER" : "RED",
            hasLua ? "PARTIALLY OFFLINE" : "NOT INSTALLED", hasLua ? "Lua 5.4.7 (JNI Native)" : "Not Installed",
            "bundled-jni", hasLua ? "Real PUC-Rio Lua 5.4.7 w/ 64MB cap & timeout hook" : "libmclua.so unavailable", true);

        // Separately installable large native toolchains — honestly RED (NOT INSTALLED)
        String[] packLangs = {"cpp", "csharp", "go", "rust", "php", "kotlin", "matlab", "dart", "perl", "r"};
        String[] packNotes = {
            "C++ (clang++/libc++) requires ~120 MB+ separate offline runtime pack",
            "C# (.NET SDK) requires ~180 MB+ separate offline runtime pack",
            "Go toolchain requires ~180 MB+ separate offline runtime pack",
            "Rust (rustc/cargo) requires ~350 MB+ separate offline runtime pack",
            "PHP CLI/WASM requires ~25-90 MB separate offline runtime pack",
            "Kotlin (kotlinc) requires ~55 MB+ separate offline runtime pack",
            "GNU Octave requires ~250 MB+ separate offline runtime pack",
            "Dart SDK requires ~200 MB+ separate offline runtime pack",
            "Perl 5 runtime requires ~30 MB+ separate offline runtime pack",
            "R / webR requires ~47 MB+ separate offline runtime pack"
        };
        for (int i = 0; i < packLangs.length; i++) {
            boolean ok = hasPackInstalled(ctx, packLangs[i]);
            appendEntry(sb, packLangs[i], ok, ok ? "subset" : "missing", ok ? "AMBER" : "RED",
                ok ? "PARTIALLY OFFLINE" : "NOT INSTALLED", ok ? "Installed Offline Pack" : "Not Installed",
                "offline-pack", packNotes[i], true);
        }

        // Technically unsupported on standalone Android
        appendEntry(sb, "swift", false, "unsupported", "GREY", "NOT SUPPORTED", "Not Supported",
            "unsupported", "Apple Swift SDK (~600 MB+) has no supported standalone Android APK runtime", true);

        sb.append("}}");
        return sb.toString();
    }

    private static void appendEntry(StringBuilder sb, String id, boolean avail, String mode, String badgeColor,
                                    String statusText, String version, String source, String note, boolean comma) {
        if (comma) sb.append(",");
        sb.append("\"").append(id).append("\":{")
          .append("\"available\":").append(avail)
          .append(",\"statusMode\":\"").append(mode)
          .append("\",\"badgeColor\":\"").append(badgeColor)
          .append("\",\"statusText\":\"").append(statusText)
          .append("\",\"version\":\"").append(LuaBridge.escapeJson(version))
          .append("\",\"source\":\"").append(source)
          .append("\",\"note\":\"").append(LuaBridge.escapeJson(note))
          .append("\"}");
    }
}
