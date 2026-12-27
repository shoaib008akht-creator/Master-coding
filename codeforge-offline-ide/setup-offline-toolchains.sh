#!/usr/bin/env bash
set -euo pipefail

# Master Coding Offline IDE — First-Party Offline Toolchain Setup Helper
# Installs real native compilers/interpreters ONCE so server.py runs 100% offline afterward.
# Note: Never modifies your app UI or sends code to any cloud API.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "============================================================"
echo " Master Coding Offline IDE — Local Toolchain Setup Helper"
echo "============================================================"
echo ""

if [ -n "${TERMUX_VERSION:-}" ] || [ -d "/data/data/com.termux/files/usr" ]; then
  echo "[Detected] Android Termux environment"
  echo "Installing core offline compilers via pkg (one-time download)..."
  pkg update -y
  pkg install -y \
    python clang openjdk-17 nodejs-lts golang rust \
    php ruby bash sqlite perl lua54
  echo ""
  echo "Optional heavy toolchains on Termux (install only if needed):"
  echo "  pkg install -y kotlin dart octave r-base"
  echo ""
  echo "After setup finishes, turn on Airplane Mode and run:"
  echo "  python3 \"$SCRIPT_DIR/server.py\" --host 127.0.0.1 --port 8080"
  echo "Then in the Android APK menu, connect Server URL to: http://127.0.0.1:8080"
elif command -v apt-get >/dev/null 2>&1; then
  echo "[Detected] Debian / Ubuntu Linux environment"
  echo "Installing core offline compilers via apt-get (one-time download)..."
  sudo apt-get update -y
  sudo apt-get install -y \
    build-essential gcc g++ python3 openjdk-21-jdk nodejs \
    golang-go rustc php-cli ruby bash sqlite3 perl lua5.4
  echo ""
  echo "Optional toolchains (check versions for your distro):"
  echo "  sudo apt-get install -y octave r-base kotlin"
  echo "  (For latest Kotlin, Dart, .NET SDK, and TypeScript tsc, install from official offline tarballs/SDKs.)"
  echo ""
  echo "After setup finishes, disconnect internet and run:"
  echo "  python3 \"$SCRIPT_DIR/server.py\" --host 127.0.0.1 --port 8080"
else
  echo "[Info] Non-apt / non-Termux OS detected."
  echo "Please install the native toolchains you need via your OS package manager:"
  echo "  - C/C++: gcc, g++   - Python: python3   - Java: openjdk"
  echo "  - JS/TS: node (>=22), tsc (optional)    - C#: dotnet SDK"
  echo "  - Go, Rust, PHP, Ruby, Bash, Dart, SQLite3, Perl, Lua 5.4, Octave, R, Kotlin, Swift"
fi

echo ""
echo "Checking currently detected runtimes..."
python3 - <<'PY'
import shutil
tools = [
    ("C (gcc/clang)", ["gcc", "clang"]),
    ("C++ (g++/clang++)", ["g++", "clang++"]),
    ("Python 3", ["python3", "python"]),
    ("Java (javac)", ["javac"]),
    ("Java (java)", ["java"]),
    ("Node.js (JS/TS)", ["node"]),
    ("TypeScript (tsc)", ["tsc"]),
    (".NET (C#)", ["dotnet"]),
    ("Go", ["go"]),
    ("Rust (rustc)", ["rustc"]),
    ("PHP", ["php"]),
    ("Ruby", ["ruby"]),
    ("Kotlin (kotlinc)", ["kotlinc"]),
    ("Bash", ["bash"]),
    ("Octave/MATLAB", ["octave"]),
    ("Dart", ["dart"]),
    ("SQLite 3", ["sqlite3"]),
    ("Perl", ["perl"]),
    ("Lua", ["lua5.4", "lua", "luajit"]),
    ("Swift", ["swiftc"]),
    ("R (Rscript)", ["Rscript"]),
]
for label, cands in tools:
    found = next((shutil.which(c) for c in cands if shutil.which(c)), None)
    status = f"INSTALLED ({found})" if found else "NOT INSTALLED"
    print(f"  {label:20s}: {status}")
PY
