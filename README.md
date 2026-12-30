# Master Coding Offline IDE (`v5.0.0`)

Self-contained offline Android programming IDE (`com.mastercoding.offlineide`, `versionCode="11"`, `minSdk=24`, `targetSdk=35`) with **zero Termux**, **zero PC**, **zero external server**, and **zero `INTERNET` permission**.

Preserves the classic Dev-C++ / Master Coding UI, 21 SVG logos, glossy launcher icon, tabs/panels, and uppercase-legend / lowercase-typing 7-row adjustable computer keyboard (`F9` Compile, `F10` Run, `F11` Compile & Run).

- **Full Report & v5.0.0 Diagnostic Fixes:** see [LANGUAGE_COMPATIBILITY_REPORT.md](./LANGUAGE_COMPATIBILITY_REPORT.md)
- **What's Fixed in `v5.0.0`:**
  - Resolved the false `"#include <stdio.h>"` → `Wrong: 'c'` bug (all 4 root causes fixed: 1,090 Bionic headers + compat defines, dynamically linked ARM64 `libmctcc.so` with real `dlopen`/`dlsym`/`dlclose`, ARM64 `libtcc1.a` & `runmain.o`, strict GCC/Clang/TinyCC diagnostic parsing in `CBridge.java`/`server.py`/`runtimes-v4.js`, and zero hardcoded `wrong: lang` labels).
  - Removed `-nowarn` and hardcoded `wrong: "java"` from `JavaBridge.java`; added ECJ caret token/column slicing and amber warning rows in `app.js`.
  - Fixed `server.py` semicolon diagnostics so missing-`;` errors reported on the following line never suggest `0;;`, and classified Clang `'header.h' file not found` as `Preprocessor`.
- **Honest Single-APK Runtimes (`16,130,453` bytes, v2+v3 signed):**
  - **`GREEN` (`FULLY OFFLINE`):** JavaScript (V8), TypeScript `5.8.3` (`tsc` + V8), HTML, CSS, JSON, Markdown, SQL (Android `SQLiteDatabase`).
  - **`AMBER` (`PARTIALLY OFFLINE`):** C (TinyCC `0.9.28rc` `arm64-v8a`), Python 3 (Pyodide CPython `3.14` WASM), Java (ECJ `3.33.0` + `dalvik-dx` + ART), Lua `5.4.7` (JNI), Ruby `3.3.0` (`mruby` JNI), Bash/Shell (Android `mksh`).
  - **`RED` (`NOT INSTALLED`):** C++, C#, Go, Rust, PHP, Kotlin, Dart, Perl, R, MATLAB/Octave (separate large toolchains not bundled; no fake simulation).
  - **`GREY` (`NOT SUPPORTED`):** Swift.

## Direct Download (`v5.0.0`, `versionCode 11`)
- **APK:** https://github.com/shoaib008akht-creator/Master-coding/raw/main/dist/MasterCoding-Offline-IDE.apk
- **Source ZIP (`codeforge-offline-ide`):** https://github.com/shoaib008akht-creator/Master-coding/raw/main/dist/master-coding-offline-ide.zip
