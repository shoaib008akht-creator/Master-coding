# CodeForge Offline IDE

A zero-dependency, **100% offline desktop-style multi-language IDE** powered by your computer's local compilers and runtimes.

## Supported Languages
- **Python 3** (`.py`) — `python3 -u`
- **C** (`.c`) — `gcc -Wall -O2 ... -lm` (or `clang`)
- **C++ 20** (`.cpp`, `.cc`, `.cxx`) — `g++ -std=c++20 -Wall -O2`
- **Java (JDK)** (`.java`) — `javac` + `java` (auto-detects `package` and `public class`)
- **JavaScript** (`.js`, `.mjs`) — Node.js
- **TypeScript** (`.ts`) — Node.js v22+ (`--experimental-strip-types`)
- **HTML / CSS / JS** (`.html`, `.css`) — Built-in Live Offline Preview (Desktop / Tablet / Mobile + Console capture)
- **PHP** (`.php`) — PHP CLI + automatic Web Preview for HTML output
- **Ruby** (`.rb`) — Ruby
- **Go** (`.go`) — `go build` + run
- **Rust** (`.rs`) — `rustc -O` + run
- **Bash / Shell** (`.sh`) — `bash`
- **Perl** (`.pl`) — `perl`
- **SQL (SQLite 3)** (`.sql`) — In-memory SQLite table output
- **JSON** (`.json`) — Offline syntax validator & formatter
- **Markdown** (`.md`) — Live rendered preview

## Key Features
- **Zero External Dependencies / Zero Internet**: Pure Python 3 standard library backend + vanilla HTML/CSS/JS frontend. No `npm install`, no `pip install`, no CDNs.
- **Real Desktop Compilation & Interactive I/O**: Uses POSIX PTY for unbuffered interactive terminal prompts (`input()`, `scanf()`, `cin`, `Scanner`, etc.), plus batch `Input (stdin)` redirection for EOF-based competitive programming.
- **Clickable Compiler Diagnostics**: Errors and warnings are parsed into the **Problems** tab and highlighted in the editor gutter.
- **Built-in Local Shell Terminal**: Run real shell commands inside `./workspace`.
- **Full File Manager**: Create files/folders, rename, delete, search across files, and download the workspace as a ZIP.
- **Bilingual UI**: Switch instantly between **English** and **हिंदी** (`हि / EN`).
- **Dark & Light Themes**: Slate charcoal dark theme + crisp light theme, font zoom (`Ctrl+=`/`Ctrl+-`), word wrap, find & replace (`Ctrl+F`).

## How to Run Offline on Your Computer
- **Linux / macOS:** `chmod +x start.sh && ./start.sh`
- **Windows:** Double-click `start.bat` (or run `python server.py`)
- Open `http://127.0.0.1:8080` in any browser.

## Keyboard Shortcuts
| Action | Shortcut |
|---|---|
| Compile & Run | `F5` or `Ctrl + Enter` |
| Save File | `Ctrl + S` |
| Find & Replace | `Ctrl + F` |
| Toggle Comment | `Ctrl + /` |
| Indent / Outdent | `Tab` / `Shift + Tab` |
| Toggle Sidebar | `Ctrl + B` |
| Toggle Console | ``Ctrl + ` `` |
| Font Zoom | `Ctrl + =` / `Ctrl + -` |
