# Master Coding Offline IDE (`v2.3.0`)

Classic Dev-C++ / Master Coding rounded blue-white multi-language IDE with:
- **Android 15 safe-area & punch-hole cutout insets** (`WindowInsets` + `displayCutout` + `setTextZoom(100)`) — titlebar never overlaps status bar/clock
- **No accidental phone keyboard popup**: keeps `inputmode="none"` when custom 7-row programmer keyboard is hidden (use **Sys KB** to intentionally open the phone keyboard)
- **Single-line highlight precision**: independent per-layer active line tracking (`hlActiveLine`, `gutterActiveLine`, `bgActiveLine`) + runtime `<textarea>` line-height calibration (`calibrateEditorMetrics()`) + `0px` drift verified across edits & scrolling
- **All 21 languages offline inside the standalone APK**: 7 full native runtimes (`JS`, `TS`, `HTML`, `CSS`, `SQL` via Android SQLite, `JSON`, `Markdown`) + 14 built-in offline core interpreters (`C`, `C++`, `Python`, `Java`, `C#`, `Go`, `Rust`, `PHP`, `Ruby`, `Kotlin`, `Bash`, `MATLAB`, `Dart`, `Perl`) — connect PC/Termux `server.py` for full GCC/JDK/Go/Rust compilers

## Direct APK Download (`v2.3.0`, `versionCode 5`)
- **APK:** https://github.com/shoaib008akht-creator/Master-coding/raw/main/dist/MasterCoding-Offline-IDE.apk
- **Source ZIP:** https://github.com/shoaib008akht-creator/Master-coding/raw/main/dist/master-coding-offline-ide.zip
