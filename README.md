# Master Coding Offline IDE (`v2.4.0`)

Classic Dev-C++ / Master Coding rounded blue-white multi-language IDE with:
- **Realistic 7-row computer keyboard**:
  - `F9` = Compile, `F10` = Run, `F11` = Compile & Run, `F5` = Run, `F1`–`F12` fully matched across virtual & physical keyboards
  - Dynamic `Shift`/`Caps` letter case + glowing shifted symbols (`! @ # $ % ^ & * ( ) _ + { } | : " < > ?`)
  - Deterministic per-tab Undo/Redo stack (`Ctrl+Z` / `Ctrl+Y`), smart `Home` (indent ↔ col 0), `Ctrl+Home`/`Ctrl+End`, `Ctrl+Left`/`Ctrl+Right` word jumps, `Ctrl+Backspace`/`Ctrl+Delete`, sticky vertical `goalCol`, proper `Shift+Arrows` selection, `Ctrl+D` duplicate line, `Ctrl+C`/`X` line copy/cut, `Ctrl+=`/`-`/`0` zoom, multi-line `Tab`/`Shift+Tab`, smart `Enter` inside `{|}`, and auto-release `Ctrl`
- **Android 15 safe-area & punch-hole cutout insets** (`WindowInsets` + `displayCutout` + `setTextZoom(100)`)
- **Zero-drift single-line highlight precision** (`calibrateEditorMetrics()` + independent per-layer tracking)
- **All 21 languages offline inside the standalone APK**: 7 full native runtimes + upgraded built-in offline core interpreters (C/C++ functions, recursion, arrays, `switch/case`, `else if`, `do..while`, `#define`, `break`/`continue`, `printf`/`scanf` + hints, Python `def` recursion, `elif`/`else`, `while`, lists, f-strings, builtins). Connect PC/Termux `server.py` for full GCC/G++/OpenJDK/Go/Rust compilers.

## Direct APK Download (`v2.4.0`, `versionCode 6`)
- **APK:** https://github.com/shoaib008akht-creator/Master-coding/raw/main/dist/MasterCoding-Offline-IDE.apk
- **Source ZIP:** https://github.com/shoaib008akht-creator/Master-coding/raw/main/dist/master-coding-offline-ide.zip
