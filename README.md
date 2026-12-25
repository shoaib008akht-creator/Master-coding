# Master Coding Offline IDE (`v2.2.0`)

Classic Dev-C++ / Master Coding rounded blue-white multi-language IDE with:
- **Per-language isolated workspaces** (`workspace/<lang>/` on server, per-language `localStorage` FS on standalone APK)
- **Official offline SVG logos** for all 21 languages
- **Zero-drift editor synchronization**: GPU `translate3d` scrolling across gutter, highlight layer, and full-width active/error bands; O(1) active-line class sync; `remapProblemsOnEdit()` keeps error lines accurate across insertions/deletions; `ResizeObserver` + `visualViewport` sync for Android WebView and keyboard resizing
- **Exact 7-row computer-style adjustable programmer keyboard** (`−` / slider / `+`, `28px`–`64px`, default `42px`, persisted locally)
- **Full-width straight RED error line highlighting** (never dot-only!), tag-safe wavy token underline, exact `(line, col)` cursor jump, and one-click auto-fix
- **Dual mode**:
  - **Standalone Android APK**: HTML/CSS/JS, TypeScript, Android native SQLite, Markdown, JSON formatting, and built-in C/C++/Python offline subset
  - **Local Compiler Server (`server.py`)**: 15 real local compilers/interpreters on PC/Termux (GCC, G++, Python 3, OpenJDK, Node.js, .NET C#, Go, Rust, PHP, Ruby, TS, Bash, Dart, SQLite, Perl)

## Direct APK Download (`v2.2.0`, `versionCode 4`)
- **APK:** https://github.com/shoaib008akht-creator/Master-coding/raw/main/dist/MasterCoding-Offline-IDE.apk
- **Source ZIP:** https://github.com/shoaib008akht-creator/Master-coding/raw/main/dist/master-coding-offline-ide.zip
