# Third-Party Licenses — Master Coding Offline IDE v4.0.0

All bundled compilers and runtimes inside the standalone Android APK are official open-source releases:

| Component | Language | Version | License | Source |
|---|---|---|---|---|
| TypeScript | TypeScript | 5.8.3 | Apache-2.0 | https://github.com/microsoft/TypeScript |
| Pyodide + CPython | Python 3 | 314.0.8 (CPython 3.14) | MPL-2.0 / PSF-2.0 | https://github.com/pyodide/pyodide |
| Eclipse ECJ | Java | 3.33.0 | EPL-2.0 | https://www.eclipse.org/jdt/core/ |
| dalvik-dx (`com.jakewharton.android.repackaged`) | Java DEX | 11.0.0_r3 | Apache-2.0 | https://android.googlesource.com/platform/dalvik/ |
| TinyCC (TCC) | C (C99/C11) | 0.9.28rc (`mob`) | LGPL-2.1 | https://repo.or.cz/tinycc.git |
| PUC-Rio Lua | Lua | 5.4.7 | MIT | https://www.lua.org/ |
| mruby | Ruby | 3.3.0 | MIT | https://github.com/mruby/mruby |
| Android WebView V8 | JavaScript / HTML / CSS | OS-provided | BSD-3 | Android OS |
| Android SQLiteDatabase | SQL | OS-provided | Public Domain | https://www.sqlite.org/ |
| Android mksh (`/system/bin/sh`) | POSIX Shell | OS-provided | MirOS | Android OS |

Note: TinyCC (`LGPL-2.1`) is packaged as a separate dynamically invoked executable (`libmctcc.so`). Users may inspect, rebuild, or replace it from the included source scripts.
