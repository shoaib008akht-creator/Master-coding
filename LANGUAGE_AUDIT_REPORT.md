# Master Coding Offline IDE — Complete Audit & Language Compatibility Report (`v2.5.0`)

> **Honesty & Integrity Statement:** No simulated compilers are falsely labeled as full native compilers. On-device standalone Android APK execution (~485 KB) is separated clearly from real local native toolchain execution via [server.py](file:///home/antigravity/codeforge-offline-ide/server.py) (PC or Android **Termux** offline on `127.0.0.1:8080`).

---

## 1. Backup & Preservation
- Full pre-audit backup saved at `/home/antigravity/backups/pre-audit-v2.4.0/` (`codeforge-offline-ide` + `master-coding-android`).
- Existing UI, theme, colors, toolbar, tabs, sidebar/bottom panels, custom 7-row adjustable keyboard, and saved workspace files are preserved unchanged.
- Original signing keystore (`release.keystore`), package name (`com.mastercoding.offlineide`), and launcher icon are preserved (`versionCode="7"`, `versionName="2.5.0"`).

---

## 2. Complete Language-by-Language Matrix (All 21 Catalog Languages + Requested Extras)

| # | Language | Local Server Mode (`server.py`, Real Toolchain) | Local Server Test | Standalone APK Mode (`offline-engine.js`, No Server) | Honest Status & Limitations |
|---|----------|------------------------------------------------|-------------------|------------------------------------------------------|-----------------------------|
| 1 | **C** | `gcc 13.3.0` (`-Wall -Wextra -O2 -I<dir> -lm`) | **PASS** (`OK:42:4`, err line `3`, stdin `41`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** (functions/recursion/arrays/`switch`/`do..while`/`#define`/`printf`/`scanf`; no pointers/full libc/multi-`.c` linking) |
| 2 | **C++** | `g++ 13.3.0` (`-std=c++20 -Wall -Wextra -O2 -I<dir>`) | **PASS** (`OK:42`, err line `3`, stdin `39`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** (`cin`/`cout`/core syntax; no STL containers/templates/classes) |
| 3 | **Python** | `Python 3.12.16` (`-u`, `py_compile`) | **PASS** (`OK:36:4`, err line `1`, runtime err line `1`, `5,000`-line file) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** (`def`/recursion/`elif`/`while`/lists/f-strings/builtins; no NumPy/stdlib imports) |
| 4 | **Java** | `OpenJDK javac/java 21.0.13` (`-sourcepath <dir>`) | **PASS** (`OK:42`, err line `3`, stdin `21`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** (no JVM bundled in 485 KB APK) |
| 5 | **JavaScript** | `Node.js v22.23.5` (`--check`) | **PASS** (`OK:42`, err line `3`, stdin `39`) | **Real Android WebView V8 Engine** | **PASS (Full Offline in both modes)** (no Node `fs` API inside WebView) |
| 6 | **TypeScript** | `Node.js v22.23.5` (`--experimental-strip-types`) | **PASS** (`OK:42`, err line `1`) | Regex type-strip + WebView V8 | Server: **PASS (Strip-Types)** · APK: **PARTIAL** (no full `tsc` type checker) |
| 7 | **HTML** | Built-in Offline Browser Preview | **PASS** (Live `srcdoc`) | **Real WebView `srcdoc` Preview** | **PASS (Full Offline in both modes)** |
| 8 | **CSS** | Built-in Offline Stylesheet Preview | **PASS** (Live `srcdoc`) | **Real WebView `srcdoc` Preview** | **PASS (Full Offline in both modes)** |
| 9 | **C#** | `.NET SDK 10.0.115` (`dotnet build`) | **PASS** (`OK:42`, err line `3`, stdin `21`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** (no .NET runtime in APK) |
| 10 | **Go** | `Go 1.24.3 linux/amd64` (`go build`) | **PASS** (`OK:42`, err line `4`, stdin `21`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** (no Go toolchain in APK) |
| 11 | **Rust** | `rustc 1.100.0` (`-O`) | **PASS** (`OK:42`, err line `2`, stdin `21`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** (no `rustc` in APK) |
| 12 | **PHP** | `PHP 8.3.6 (cli)` (`php -l`) | **PASS** (`OK:42`, err line `3`, stdin `21`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** |
| 13 | **Ruby** | `Ruby 3.2.3` (`ruby -c`) | **PASS** (`OK:42`, err line `2`, stdin `21`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** |
| 14 | **Kotlin** | `kotlinc` **NOT INSTALLED** on VM | **FAIL (Honest `unavailable`)** | Subset JS interpreter (`offline core`) | Install `kotlinc` on PC/Termux to enable full native JVM Kotlin compilation |
| 15 | **Bash** | `GNU Bash 5.2.21` (`bash -n`) | **PASS** (`OK:42`, err line `3`, stdin `21`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** (no Android shell execution from WebView sandbox) |
| 16 | **MATLAB / Octave** | `octave` **NOT INSTALLED** on VM | **FAIL (Honest `unavailable`)** | Subset JS interpreter (`offline core`) | Install GNU Octave on PC/Termux for full scripts |
| 17 | **Dart** | `Dart SDK 3.14.0` (`dart analyze` + `dart run`) | **PASS** (`OK:42`, analyzer err `2:11`, warn `2:7`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** |
| 18 | **SQL** | `SQLite 3.50.6` (`-bail :memory:`) | **PASS** (`OK:42`, err line `1`) | **Real Android `SQLiteDatabase`** (in-memory, `ATTACH` blocked) | **PASS (Full Offline in both modes)** (sandboxed in-memory DB) |
| 19 | **Perl** | `Perl v5.38.2` (`perl -c`) | **PASS** (`OK:42`, err line `2`, stdin `21`) | Subset JS interpreter (`offline core`) | Server: **PASS (Full)** · APK: **PARTIAL** |
| 20 | **JSON** | Built-in JSON Validator & Formatter | **PASS** | **Native `JSON.parse` / `stringify`** (line-aware V8 error parser) | **PASS (Full Offline in both modes)** |
| 21 | **Markdown** | Built-in Live Preview | **PASS** | **Built-in Live Preview** | **PASS (Full Offline in both modes)** |

### Additional Languages Mentioned in Prompt (Not Installed on VM / Not in Original 21-Language UI Catalog)
- **Swift (`swiftc`), Lua (`lua`/`luajit`), R (`Rscript`), TypeScript `tsc`:** **NOT installed** on this VM (`x86_64`). Not falsely added as working offline compilers.

---

## 3. Defects Discovered & Fixed During This Audit (`v2.5.0`)
1. **`server.py` — `save: false` ran stale file on disk:** Now writes unsaved code into an isolated temp directory under `.build/unsaved_*` so it never executes stale saved contents.
2. **`server.py` — `F9` (`compileOnly`) skipped TS, Dart, and SQL:** Added real syntax/static checks for `typescript` (`node --experimental-strip-types --check`), `dart` (`dart analyze`), and `sql` (`sqlite3 -bail :memory:`).
3. **`server.py` — Dart 3.14 `--no-fatal-infos` flag failure & missing parser:** Removed invalid flag and added exact `error|warning|info - file:line:col` parser (verified `line=2, col=11`).
4. **`server.py` — Missing diagnostic parsers:** Added parsers for `perl`, `sql`, `kotlin`, and `matlab/octave` (all unit-tested).
5. **`server.py` — Security & resource limits:** Added `MAX_JSON_BODY = 25 MB`, POSIX `RLIMIT_CORE=0` & `RLIMIT_CPU` caps alongside `os.setsid()` process-group kill, explicit `errorType` (`compile_error` vs `runtime_error` vs `timeout` vs `unavailable`), and `-I <dir>` / `-sourcepath <dir>` multi-file header/class resolution.
6. **`MainActivity.java` — Security & SQLite parser hardening:** Explicit `setAllowFileAccessFromFileURLs(false)`, `setAllowUniversalAccessFromFileURLs(false)`, `setSaveFormData(false)`, quote/comment-aware SQL statement splitting, row truncation cap (`2000` rows), `ATTACH DATABASE` blocked inside in-memory SQLite, and explicit `SQL_ERROR:` prefix.
7. **`offline-engine.js` — Honest diagnostics & error reporting:** SQL errors now emit `stderr` + `exit code 1` + `runtime_error` (previously exited `0`!), JSON/JS syntax errors parse real line/column numbers (including modern V8 snippet format), and Compile Log explicitly identifies built-in subset interpreters vs real native compilers.

---

## 4. Technical Explanation: Why Full Native Compilers Aren't Bundled Inside a ~485 KB APK
Genuine native ARM64 toolchains (`GCC`, `G++`, `OpenJDK`, `Go`, `Rust`, `.NET`, `Dart`, `PHP`, `Ruby`, `Perl`, `Octave`, `kotlinc`) exceed **1–3 GB** combined, require Android `arm64-v8a` ELF binaries, and cannot legally or practically execute directly from Android `assets/` due to W^X / SELinux `noexec` policies on modern Android (`API 29–35`).

**How to get 100% genuine PC-level offline compilation on your Android phone (zero internet after install):**
1. Install **Termux** on Android and install desired compilers (`pkg install python clang openjdk-17 golang rust php ruby dart perl sqlite`).
2. Run `python3 server.py --host 127.0.0.1 --port 8080` locally inside Termux (airplane mode supported).
3. Inside Master Coding APK, open **Tools → Server Settings** and enter `http://127.0.0.1:8080`.
