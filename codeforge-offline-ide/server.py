#!/usr/bin/env python3
"""
Master Coding — Offline Desktop-Class Multi-Language IDE Backend
Zero external Python dependencies. Uses real local compilers & runtimes:
C, C++, Python, Java, JavaScript, HTML/CSS, C#, Go, Rust, PHP, Ruby,
Kotlin, TypeScript, Bash, MATLAB/Octave, Dart, Perl, SQL (SQLite3), JSON, Markdown.
"""

from __future__ import annotations

import argparse
import io
import json
import mimetypes
import os
import platform
import re
import select
import shutil
import signal
import subprocess
import sys
import threading
import time
import urllib.parse
import uuid
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

HAS_PTY = False
HAS_RESOURCE = False
if os.name == "posix":
    try:
        import fcntl
        import pty
        import struct
        import termios
        HAS_PTY = True
    except ImportError:
        HAS_PTY = False
    try:
        import resource
        HAS_RESOURCE = True
    except ImportError:
        HAS_RESOURCE = False

MAX_JSON_BODY = 25 * 1024 * 1024  # 25 MB safety cap

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
WORKSPACE_DIR = BASE_DIR / "workspace"
BUILD_DIR = BASE_DIR / ".build"

WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)
BUILD_DIR.mkdir(parents=True, exist_ok=True)

ACTIVE_RUNS: Dict[str, Dict[str, Any]] = {}
ACTIVE_RUNS_LOCK = threading.Lock()

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")


VALID_LANG_DIRS = {
    "c", "cpp", "python", "java", "javascript", "html", "csharp", "go",
    "rust", "php", "ruby", "kotlin", "typescript", "bash", "matlab",
    "dart", "css", "sql", "perl", "json", "markdown", "plaintext",
    "lua", "swift", "r",
}


def get_lang_workspace(lang: Optional[str]) -> Path:
    if lang:
        key = re.sub(r"[^a-z]", "", lang.lower())
        if key in VALID_LANG_DIRS:
            d = WORKSPACE_DIR / key
            d.mkdir(parents=True, exist_ok=True)
            return d
    return WORKSPACE_DIR


def safe_workspace_path(rel_path: str, lang: Optional[str] = None) -> Path:
    base = get_lang_workspace(lang)
    cleaned = (rel_path or "").strip().lstrip("/\\")
    target = (base / cleaned).resolve()
    base_resolved = base.resolve()
    if target != base_resolved and not str(target).startswith(str(base_resolved) + os.sep):
        raise ValueError("Invalid path outside workspace")
    return target


def safe_public_path(rel_path: str) -> Path:
    cleaned = (rel_path or "").lstrip("/\\")
    if not cleaned:
        cleaned = "index.html"
    target = (PUBLIC_DIR / cleaned).resolve()
    pub_resolved = PUBLIC_DIR.resolve()
    if target != pub_resolved and not str(target).startswith(str(pub_resolved) + os.sep):
        raise ValueError("Invalid static path")
    return target


_VERSION_CACHE: Dict[Tuple[str, float, Tuple[str, ...]], Optional[str]] = {}


def run_version_cmd(cmd: List[str], timeout: float = 3.0) -> Optional[str]:
    if not cmd:
        return None
    exe = cmd[0]
    try:
        mtime = os.path.getmtime(exe) if exe and os.path.exists(exe) else 0.0
    except OSError:
        mtime = 0.0
    cache_key = (exe, mtime, tuple(cmd[1:]))
    if cache_key in _VERSION_CACHE:
        return _VERSION_CACHE[cache_key]
    try:
        proc = subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            timeout=timeout,
            encoding="utf-8",
            errors="replace",
        )
        lines = [ln.strip() for ln in (proc.stdout or "").splitlines() if ln.strip()]
        res = lines[0] if lines else None
    except Exception:
        res = None
    _VERSION_CACHE[cache_key] = res
    return res


def find_executable(candidates: List[str]) -> Optional[str]:
    for c in candidates:
        p = shutil.which(c)
        if p:
            return p
    return None


def check_node_strip_types(node_path: Optional[str]) -> bool:
    if not node_path:
        return False
    ver = run_version_cmd([node_path, "--version"])
    if not ver:
        return False
    m = re.search(r"v(\d+)", ver)
    return bool(m and int(m.group(1)) >= 22)


def detect_runtimes() -> Dict[str, Any]:
    py = find_executable(["python3", "python"])
    gcc = find_executable(["gcc"])
    gpp = find_executable(["g++"])
    clang = find_executable(["clang"])
    javac = find_executable(["javac"])
    java = find_executable(["java"])
    node = find_executable(["node"])
    tsc = find_executable(["tsc"])
    php = find_executable(["php"])
    ruby = find_executable(["ruby"])
    go = find_executable(["go"])
    rustc = find_executable(["rustc"])
    bash = find_executable(["bash", "sh"])
    perl = find_executable(["perl"])
    sqlite3 = find_executable(["sqlite3"])
    dotnet = find_executable(["dotnet"])
    kotlinc = find_executable(["kotlinc"])
    octave = find_executable(["octave"])
    dart = find_executable(["dart"])
    ts_ok = check_node_strip_types(node)

    def info(
        lang_id: str,
        name: str,
        label: str,
        exts: List[str],
        exe: Optional[str],
        ver_args: List[str],
        cmd_preview: str,
        compiled: bool,
        badge: str,
        color: str,
        stripe: str,
        previewable: bool = False,
        builtin: bool = False,
        extra_exe: Optional[str] = None,
        hint: str = "",
        partial: bool = False,
    ) -> Dict[str, Any]:
        available = builtin or (bool(exe) and (extra_exe is None or bool(extra_exe)))
        version = "Built-in (Offline)" if builtin else (run_version_cmd([exe] + ver_args) if available and exe else None)
        if not available:
            mode, txt = "online", "NOT INSTALLED"
        elif partial:
            mode, txt = "subset", "PARTIALLY OFFLINE"
        else:
            mode, txt = "offline", "FULLY OFFLINE"
        return {
            "id": lang_id,
            "name": name,
            "label": label,
            "badge": badge,
            "color": color,
            "stripe": stripe,
            "extensions": exts,
            "available": available,
            "statusMode": mode,
            "statusText": txt,
            "executable": exe if not builtin else "builtin",
            "version": version or ("Installed" if available else "Not Installed"),
            "commandPreview": cmd_preview,
            "compiled": compiled,
            "previewable": previewable,
            "builtin": builtin,
            "installHint": hint,
        }

    # Exact order matching the Master Coding screenshots!
    langs = [
        info("c", "C Language", "C Language", [".c"], gcc or clang, ["--version"],
             "gcc -Wall -O2 {file} -o {out} -lm && ./{out}", True, "C", "#2b7de9", "#2b7de9",
             hint="Install GCC (build-essential / MinGW-w64)"),
        info("cpp", "C++ Language", "C++ Language", [".cpp", ".cc", ".cxx", ".hpp"], gpp, ["--version"],
             "g++ -std=c++20 -Wall -O2 {file} -o {out} && ./{out}", True, "C++", "#1e67c6", "#f05a5a",
             hint="Install G++ (build-essential / MinGW-w64)"),
        info("python", "Python Language", "Python Language", [".py", ".pyw"], py, ["--version"],
             "python3 -u {file}", False, "Py", "#3572a5", "#f0c948",
             hint="Install Python 3"),
        info("java", "Java Language", "Java Language", [".java"], javac, ["-version"],
             "javac {file} && java {class}", True, "Jv", "#e08b3e", "#9b6be8", extra_exe=java,
             hint="Install OpenJDK 17/21"),
        info("javascript", "JavaScript", "JavaScript", [".js", ".mjs", ".cjs"], node, ["--version"],
             "node {file}", False, "JS", "#f0db4f", "#f0db4f", previewable=True,
             hint="Install Node.js LTS"),
        info("html", "HTML Language", "HTML Language", [".html", ".htm"], None, [],
             "Live Offline Browser Preview", False, "H5", "#e36d45", "#e36d45", previewable=True, builtin=True),
        info("csharp", "C# Language", "C# Language", [".cs"], dotnet, ["--version"],
             "dotnet run {file}", True, "C#", "#7d4bc9", "#8c5ce0",
             hint="Install .NET SDK 8/9/10+"),
        info("go", "Go Language", "Go Language", [".go"], go, ["version"],
             "go build -o {out} {file} && ./{out}", True, "Go", "#19b5cc", "#2cc58e",
             hint="Install Go"),
        info("rust", "Rust Language", "Rust Language", [".rs"], rustc, ["--version"],
             "rustc -O {file} -o {out} && ./{out}", True, "Rs", "#c7533b", "#8c5ce0",
             hint="Install Rust via rustup"),
        info("php", "PHP Language", "PHP Language", [".php"], php, ["--version"],
             "php {file}", False, "php", "#6c7eb7", "#3f87e8", previewable=True,
             hint="Install PHP CLI"),
        info("ruby", "Ruby Language", "Ruby Language", [".rb"], ruby, ["--version"],
             "ruby {file}", False, "Rb", "#cc342d", "#e36d45",
             hint="Install Ruby"),
        info("kotlin", "Kotlin Language", "Kotlin Language", [".kt", ".kts"], kotlinc, ["-version"],
             "kotlinc {file} -include-runtime -d {out}.jar && java -jar {out}.jar", True, "Kt", "#8b5cf6", "#ec4899", extra_exe=java,
             hint="Install Kotlin compiler (kotlinc)"),
        info("typescript", "TypeScript", "TypeScript", [".ts"], node if ts_ok else None, ["--version"],
             "tsc --noEmit && node --experimental-strip-types {file}" if tsc else "node --experimental-strip-types {file}", False, "TS", "#3178c6", "#39b980",
             hint="Install tsc for full static type-checking; Node.js v22+ strips types", partial=not bool(tsc)),
        info("bash", "Bash Language", "Bash Language", [".sh", ".bash"], bash, ["--version"],
             "bash {file}", False, ">_", "#2e9e4f", "#39b980",
             hint="Built-in on Linux/macOS"),
        info("matlab", "MATLAB / Octave", "MATLAB / Octave", [".m"], octave, ["--version"],
             "octave --no-gui {file}", False, "M", "#d96b27", "#2b86d9",
             hint="Install GNU Octave (apt install octave)"),
        info("dart", "Dart Language", "Dart Language", [".dart"], dart, ["--version"],
             "dart run {file}", False, "Dt", "#0175c2", "#29b6f6",
             hint="Install Dart SDK"),
        info("css", "CSS Language", "CSS Language", [".css"], None, [],
             "Live Stylesheet Preview", False, "CSS", "#2b8ce3", "#2b8ce3", previewable=True, builtin=True),
        info("sql", "SQL (SQLite 3)", "SQL (SQLite 3)", [".sql"], sqlite3, ["--version"],
             "sqlite3 -header -column :memory: < {file}", False, "SQL", "#2ca58d", "#2ca58d",
             hint="Install SQLite3 CLI"),
        info("perl", "Perl Language", "Perl Language", [".pl"], perl, ["-e", "print $^V"],
             "perl {file}", False, "Pl", "#508aa8", "#508aa8",
             hint="Install Perl"),
        info("json", "JSON", "JSON", [".json"], None, [],
             "Validate & Format JSON", False, "{}", "#b78b1e", "#d4a638", builtin=True),
        info("markdown", "Markdown", "Markdown", [".md", ".markdown"], None, [],
             "Live Markdown Preview", False, "MD", "#64748b", "#64748b", previewable=True, builtin=True),
    ]

    # Audit extra requested languages without modifying existing 21-language UI list
    lua_exe = find_executable(["lua5.4", "lua", "luajit"])
    swift_exe = find_executable(["swiftc", "swift"])
    r_exe = find_executable(["Rscript"])
    tsc_exe = find_executable(["tsc"])
    extra_runtimes = [
        {"id": "lua", "name": "Lua", "installed": bool(lua_exe), "status": "FULLY OFFLINE" if lua_exe else "NOT INSTALLED", "executable": lua_exe, "version": run_version_cmd([lua_exe, "-v"]) if lua_exe else None},
        {"id": "swift", "name": "Swift", "installed": bool(swift_exe), "status": "FULLY OFFLINE" if swift_exe else "NOT INSTALLED", "executable": swift_exe, "version": run_version_cmd([swift_exe, "--version"]) if swift_exe else None},
        {"id": "r", "name": "R", "installed": bool(r_exe), "status": "FULLY OFFLINE" if r_exe else "NOT INSTALLED", "executable": r_exe, "version": run_version_cmd([r_exe, "--version"]) if r_exe else None},
        {"id": "tsc", "name": "TypeScript Compiler (tsc)", "installed": bool(tsc_exe), "status": "FULLY OFFLINE" if tsc_exe else "NOT INSTALLED", "executable": tsc_exe, "version": run_version_cmd([tsc_exe, "--version"]) if tsc_exe else None},
    ]

    return {
        "platform": f"{platform.system()} {platform.release()}",
        "arch": platform.machine(),
        "python": sys.version.split()[0],
        "hasPty": HAS_PTY,
        "workspace": str(WORKSPACE_DIR),
        "languages": langs,
        "extraRuntimes": extra_runtimes,
    }


EXT_TO_LANG: Dict[str, str] = {
    ".c": "c", ".h": "c",
    ".cpp": "cpp", ".cc": "cpp", ".cxx": "cpp", ".hpp": "cpp",
    ".py": "python", ".pyw": "python",
    ".java": "java",
    ".js": "javascript", ".mjs": "javascript", ".cjs": "javascript",
    ".html": "html", ".htm": "html",
    ".cs": "csharp",
    ".go": "go",
    ".rs": "rust",
    ".php": "php",
    ".rb": "ruby",
    ".kt": "kotlin", ".kts": "kotlin",
    ".ts": "typescript",
    ".sh": "bash", ".bash": "bash",
    ".m": "matlab",
    ".dart": "dart",
    ".css": "css",
    ".sql": "sql",
    ".pl": "perl",
    ".json": "json",
    ".md": "markdown", ".markdown": "markdown",
    ".lua": "lua",
    ".swift": "swift",
    ".r": "r",
    ".txt": "plaintext",
}


def detect_language_from_path(path_str: str) -> str:
    return EXT_TO_LANG.get(Path(path_str).suffix.lower(), "plaintext")


def build_file_tree(directory: Path, rel_root: str = "") -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    try:
        entries = sorted(directory.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
    except OSError:
        return items
    for entry in entries:
        if entry.name in {".build", ".git", "__pycache__"}:
            continue
        rel = f"{rel_root}/{entry.name}".lstrip("/")
        if entry.is_dir():
            items.append({"name": entry.name, "path": rel, "type": "dir", "children": build_file_tree(entry, rel)})
        else:
            try:
                st = entry.stat()
                size, mtime = st.st_size, int(st.st_mtime * 1000)
            except OSError:
                size, mtime = 0, 0
            items.append({
                "name": entry.name,
                "path": rel,
                "type": "file",
                "size": size,
                "mtime": mtime,
                "language": detect_language_from_path(entry.name),
            })
    return items


def parse_java_class_name(code: str, fallback: str) -> Tuple[str, Optional[str]]:
    pkg_match = re.search(r"^\s*package\s+([\w.]+)\s*;", code, re.MULTILINE)
    pkg = pkg_match.group(1) if pkg_match else None
    pub_match = re.search(r"\bpublic\s+(?:final\s+|abstract\s+)?class\s+(\w+)", code)
    if pub_match:
        main_class = pub_match.group(1)
    else:
        classes = list(re.finditer(r"\bclass\s+(\w+)", code))
        main_pos = code.find("static void main")
        main_class = None
        if main_pos != -1 and classes:
            before = [m for m in classes if m.start() < main_pos]
            if before:
                main_class = before[-1].group(1)
        if not main_class:
            main_class = classes[0].group(1) if classes else fallback
    fqn = f"{pkg}.{main_class}" if pkg else main_class
    return fqn, main_class


def _extract_word_fix(src_lines: List[str], line_num: int, col_num: int, message: str) -> Tuple[str, str, str]:
    """Generate beginner-friendly (wrong_word, correct_word, clean_explanation) matching Master Coding's table."""
    src_line = src_lines[line_num - 1] if 1 <= line_num <= len(src_lines) else ""
    stripped = src_line.rstrip()
    msg_low = message.lower()

    # Missing semicolon (GCC/Clang/TinyCC/Java/JS/PHP/C#/Rust)
    if any(k in msg_low for k in ("expected ';'", "expected ‘;’", "';' expected", "missing semicolon")):
        m_before = re.search(r"(?:before|got)\s+['‘]([^'’]+)['’]", message)
        if stripped.endswith(";") and m_before:
            prev_line = ""
            for p_idx in range(line_num - 2, -1, -1):
                cand = src_lines[p_idx].rstrip()
                if cand.strip() and not cand.strip().startswith("//"):
                    prev_line = cand
                    break
            if prev_line and not prev_line.endswith((";", "{", "}", ":")):
                pm = re.search(r"(\S+)\s*$", prev_line)
                pw = pm.group(1) if pm else m_before.group(1)
                return pw, f"{pw};", message.strip()
            return m_before.group(1), ";", message.strip()
        tok_match = re.search(r"(\S+)\s*$", stripped)
        wrong = tok_match.group(1) if tok_match else "(end)"
        return wrong, f"{wrong};" if not wrong.endswith(";") else ";", message.strip()

    # Missing closing parenthesis / brace
    if "expected ')'" in msg_low or "')' expected" in msg_low:
        tok_match = re.search(r"(\S+)\s*$", stripped)
        wrong = tok_match.group(1) if tok_match else ")"
        return wrong, f"{wrong})", message.strip()
    if "expected '}'" in msg_low or "'}' expected" in msg_low:
        return stripped.strip() or "(end)", "}", message.strip()

    # Missing include file (TinyCC / GCC / Clang)
    m_inc = re.search(r"(?:include file '([^']+)' not found|'([^']+)' file not found|([^:\s]+): No such file or directory)", message)
    if m_inc:
        hdr = m_inc.group(1) or m_inc.group(2) or m_inc.group(3)
        return hdr, f"Check #include <{hdr}>", message.strip()

    # Undeclared identifier with GCC/Clang suggestion
    m_did = re.search(r"did you mean '([^']+)'", message)
    m_name = re.search(r"'([^']+)'\s+(?:undeclared|was not declared|is not defined)", message)
    if m_did and m_name:
        return m_name.group(1), m_did.group(1), f"'{m_name.group(1)}' not found — did you mean '{m_did.group(1)}'?"
    if m_name:
        name = m_name.group(1)
        if name in {"printf", "scanf", "puts", "getchar"}:
            return name, "#include <stdio.h>", f"'{name}' requires #include <stdio.h> at the top"
        if name in {"cout", "cin", "endl"}:
            return name, "std::" + name, f"'{name}' requires #include <iostream> and std::{name}"
        return name, f"Declare {name}", message.strip()

    # TinyCC "got 'tok'" or explicit quoted token
    m_got = re.search(r"(?:got|near)\s+'([^']+)'", message)
    if m_got:
        return m_got.group(1), "Check line", message.strip()

    # Python SyntaxError / NameError
    if "was never closed" in msg_low:
        return stripped.strip()[-12:] or "(line)", stripped.strip()[-1:] + ")", message.strip()
    if "expected ':'" in msg_low:
        tok = stripped.split()[-1] if stripped.split() else ":"
        return tok, f"{tok}:", "expected ':' at the end of this block header"
    m_py_name = re.search(r"name '([^']+)' is not defined", message)
    if m_py_name:
        return m_py_name.group(1), f"# define {m_py_name.group(1)}", message.strip()

    # Token near column fallback
    if src_line.strip():
        idx = max(0, min(len(src_line) - 1, col_num - 1))
        m_tok = re.match(r"[\w$]+|\S+", src_line[idx:].strip())
        wrong = m_tok.group(0) if m_tok else stripped.strip()[:16]
    else:
        wrong = "—"
    return wrong, "Check line", message.strip()


def _infer_diag_category(sev: str, msg: str) -> str:
    if sev == "warning":
        return "Warning"
    low = msg.lower()
    if any(k in low for k in ("include", "macro", "no such file", "file not found")):
        return "Preprocessor"
    if "undefined reference" in low or "undefined symbol" in low or "ld returned" in low:
        return "Linker"
    if any(k in low for k in ("undeclared", "incompatible", "type", "not assignable")):
        return "Type/Semantic"
    return "Syntax"


def parse_diagnostics(language: str, output: str, target_rel: str, code: str = "") -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    if not output:
        return items
    src_lines = code.splitlines()

    if language in {"c", "cpp", "go"}:
        # Filter out GCC/Clang/TinyCC include-chain & context lines before regex parsing!
        clean_lines: List[str] = []
        for ln_raw in output.splitlines():
            tr = ln_raw.strip()
            if (not tr
                or tr.startswith("In file included from ")
                or tr.startswith("from ")
                or tr.startswith("^")
                or tr.startswith("~")
                or tr.startswith("|")
                or ": In function " in tr
                or ": At top level:" in tr):
                continue
            clean_lines.append(ln_raw)
        filtered = "\n".join(clean_lines)
        pat = re.compile(r"^(.+?):(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note)?:?\s*(.+)$", re.MULTILINE)
        for m in pat.finditer(filtered):
            fpath, line_s, col_s, sev, msg = m.groups()
            if sev == "note":
                continue
            if language == "go" and sev is None:
                if fpath.strip().startswith("#"):
                    continue
                sev = "error"
            if language in {"c", "cpp"} and sev is None:
                continue
            ln = int(line_s)
            cl = int(col_s) if col_s else 1
            norm_sev = "warning" if sev == "warning" else "error"
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, msg)
            items.append({
                "file": os.path.basename(fpath) if "/" in fpath else fpath,
                "path": target_rel,
                "line": ln,
                "col": cl,
                "severity": norm_sev,
                "category": _infer_diag_category(norm_sev, clean_msg),
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "python":
        matches = list(re.finditer(r'File "([^"]+)", line (\d+)', output))
        err_lines = [ln.strip() for ln in output.strip().splitlines() if ln.strip()]
        last_msg = err_lines[-1] if err_lines else "Python Error"
        if matches:
            fpath, line_s = matches[-1].groups()
            ln = int(line_s)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, 1, last_msg)
            items.append({
                "file": os.path.basename(fpath),
                "path": target_rel,
                "line": ln,
                "col": 1,
                "severity": "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "java":
        pat = re.compile(r"^(.+?\.java):(\d+):\s*(error|warning):\s*(.+)$", re.MULTILINE)
        for m in pat.finditer(output):
            fpath, line_s, sev, msg = m.groups()
            ln = int(line_s)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, 1, msg)
            items.append({
                "file": os.path.basename(fpath),
                "path": target_rel,
                "line": ln,
                "col": 1,
                "severity": sev,
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "csharp":
        pat = re.compile(r"\((\d+),(\d+)\):\s*(error|warning)\s*(CS\d+):\s*(.+)", re.MULTILINE)
        for m in pat.finditer(output):
            line_s, col_s, sev, code_id, msg = m.groups()
            ln, cl = int(line_s), int(col_s)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, f"{code_id}: {msg}")
            items.append({
                "file": os.path.basename(target_rel),
                "path": target_rel,
                "line": ln,
                "col": cl,
                "severity": sev,
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "rust":
        pat = re.compile(r"(error(?:\[E\d+\])?|warning):\s*(.+?)\n\s*-->\s*(.+?):(\d+):(\d+)", re.MULTILINE)
        for m in pat.finditer(output):
            sev, msg, fpath, line_s, col_s = m.groups()
            ln, cl = int(line_s), int(col_s)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, f"{sev}: {msg}")
            items.append({
                "file": os.path.basename(fpath),
                "path": target_rel,
                "line": ln,
                "col": cl,
                "severity": "warning" if sev.startswith("warning") else "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "php":
        pat = re.compile(r"(Parse error|Fatal error|Warning|Notice):\s*(.+?)\s+in\s+(.+?)\s+on line\s+(\d+)", re.MULTILINE)
        for m in pat.finditer(output):
            sev, msg, fpath, line_s = m.groups()
            ln = int(line_s)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, 1, f"{sev}: {msg}")
            items.append({
                "file": os.path.basename(fpath),
                "path": target_rel,
                "line": ln,
                "col": 1,
                "severity": "warning" if sev in {"Warning", "Notice"} else "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "ruby":
        pat = re.compile(r"^(.+?\.rb):(\d+):\s*(.+)$", re.MULTILINE)
        for m in pat.finditer(output):
            fpath, line_s, msg = m.groups()
            ln = int(line_s)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, 1, msg)
            items.append({
                "file": os.path.basename(fpath),
                "path": target_rel,
                "line": ln,
                "col": 1,
                "severity": "warning" if "warning" in msg.lower() else "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "dart":
        pat_an = re.compile(r"^\s*(error|warning|info)\s*-\s*([^\s:]+):(\d+):(\d+)\s*-\s*(.+?)(?:\s*-\s*\w+)?\s*$", re.MULTILINE)
        for m in pat_an.finditer(output):
            sev, fpath, line_s, col_s, msg = m.groups()
            if sev == "info":
                continue
            ln, cl = int(line_s), int(col_s)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, msg)
            items.append({
                "file": os.path.basename(fpath),
                "path": target_rel,
                "line": ln,
                "col": cl,
                "severity": "warning" if sev == "warning" else "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
        if not items:
            pat_rt = re.compile(r"([^\s():]+\.dart):(\d+)(?::(\d+))?", re.MULTILINE)
            m = pat_rt.search(output)
            if m:
                fpath, line_s, col_s = m.groups()
                ln, cl = int(line_s), int(col_s) if col_s else 1
                err_line = next((ln_s.strip() for ln_s in output.splitlines() if "Error:" in ln_s), "Dart Error")
                wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, err_line)
                items.append({
                    "file": os.path.basename(fpath),
                    "path": target_rel,
                    "line": ln,
                    "col": cl,
                    "severity": "error",
                    "wrong": wrong,
                    "correct": correct,
                    "message": clean_msg,
                })
    elif language in {"javascript", "typescript"}:
        if language == "typescript":
            pat_tsc = re.compile(r"^(.+?\.tsx?)\((\d+),(\d+)\):\s*(error|warning)\s+(TS\d+):\s*(.+)$", re.MULTILINE)
            for m in pat_tsc.finditer(output):
                fpath, line_s, col_s, sev, code_id, msg = m.groups()
                ln, cl = int(line_s), int(col_s)
                wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, f"{code_id}: {msg}")
                items.append({
                    "file": os.path.basename(fpath),
                    "path": target_rel,
                    "line": ln,
                    "col": cl,
                    "severity": sev,
                    "wrong": wrong,
                    "correct": correct,
                    "message": clean_msg,
                })
        if not items:
            pat = re.compile(r"([^\s():]+\.(?:js|mjs|cjs|ts)):(\d+)(?::(\d+))?", re.MULTILINE)
            m = pat.search(output)
            if m:
                fpath, line_s, col_s = m.groups()
                ln, cl = int(line_s), int(col_s) if col_s else 1
                err_line = next((ln_s.strip() for ln_s in output.splitlines() if re.search(r"(Error|SyntaxError|TypeError|ReferenceError):", ln_s)), "Syntax/Runtime Error")
                wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, err_line)
                items.append({
                    "file": os.path.basename(fpath),
                    "path": target_rel,
                    "line": ln,
                    "col": cl,
                    "severity": "error",
                    "wrong": wrong,
                    "correct": correct,
                    "message": clean_msg,
                })
    elif language == "bash":
        pat = re.compile(r"^.+?: line (\d+):\s*(.+)$", re.MULTILINE)
        for m in pat.finditer(output):
            ln = int(m.group(1))
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, 1, m.group(2))
            items.append({
                "file": os.path.basename(target_rel),
                "path": target_rel,
                "line": ln,
                "col": 1,
                "severity": "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "perl":
        pat = re.compile(r"^(.+?)\s+at\s+(.+?)\s+line\s+(\d+)(?:,\s*(.+))?\.?$", re.MULTILINE)
        for m in pat.finditer(output):
            msg, fpath, line_s, extra = m.groups()
            ln = int(line_s)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, 1, f"{msg} ({extra})" if extra else msg)
            items.append({
                "file": os.path.basename(fpath),
                "path": target_rel,
                "line": ln,
                "col": 1,
                "severity": "warning" if "warning" in msg.lower() else "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "sql":
        pat = re.compile(r"(?:Parse error|Runtime error|Error)(?:\s+near line\s+(\d+))?:\s*(.+)", re.IGNORECASE)
        for m in pat.finditer(output):
            line_s, msg = m.groups()
            ln = int(line_s) if line_s else 1
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, 1, msg)
            items.append({
                "file": os.path.basename(target_rel),
                "path": target_rel,
                "line": ln,
                "col": 1,
                "severity": "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "kotlin":
        pat = re.compile(r"^(.+?\.kts?):(\d+):(\d+):\s*(error|warning):\s*(.+)$", re.MULTILINE)
        for m in pat.finditer(output):
            fpath, line_s, col_s, sev, msg = m.groups()
            ln, cl = int(line_s), int(col_s)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, msg)
            items.append({
                "file": os.path.basename(fpath),
                "path": target_rel,
                "line": ln,
                "col": cl,
                "severity": sev,
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "matlab":
        pat = re.compile(r"(?:parse error|error:?\s*parse error|error:?)\s*near line\s+(\d+)(?:,\s*column\s+(\d+))?[^\n]*\n?(?:  syntax error\n)?(?:>>>\s*([^\n]+))?", re.IGNORECASE)
        for m in pat.finditer(output):
            line_s, col_s, snippet = m.groups()
            ln, cl = int(line_s), (int(col_s) if col_s else 1)
            msg = f"syntax error near '{snippet.strip()}'" if snippet else "Octave parse/syntax error"
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, msg)
            items.append({
                "file": os.path.basename(target_rel),
                "path": target_rel,
                "line": ln,
                "col": cl,
                "severity": "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "lua":
        pat = re.compile(r"(?:lua[\d.]*|luac[\d.]*):\s*(.+?\.lua):(\d+):\s*(.+)$|^(.+?\.lua):(\d+):\s*(.+)$", re.MULTILINE)
        for m in pat.finditer(output):
            fpath = m.group(1) or m.group(4)
            ln = int(m.group(2) or m.group(5))
            msg = m.group(3) or m.group(6)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, 1, msg)
            items.append({
                "file": os.path.basename(fpath),
                "path": target_rel,
                "line": ln,
                "col": 1,
                "severity": "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "swift":
        pat = re.compile(r"^(.+?\.swift):(\d+):(\d+):\s*(error|warning):\s*(.+)$", re.MULTILINE)
        for m in pat.finditer(output):
            fpath, line_s, col_s, sev, msg = m.groups()
            ln, cl = int(line_s), int(col_s)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, msg)
            items.append({
                "file": os.path.basename(fpath),
                "path": target_rel,
                "line": ln,
                "col": cl,
                "severity": sev,
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })
    elif language == "r":
        pat = re.compile(r"Error(?: in [^:]+)?:\s*(?:.+?:)?(\d+):(\d+):\s*(.+)|Error(?: in [^:]+)?:\s*(.+)", re.MULTILINE)
        for m in pat.finditer(output):
            if m.group(1):
                ln, cl, msg = int(m.group(1)), int(m.group(2)), m.group(3)
            else:
                ln, cl, msg = 1, 1, m.group(4)
            wrong, correct, clean_msg = _extract_word_fix(src_lines, ln, cl, msg)
            items.append({
                "file": os.path.basename(target_rel),
                "path": target_rel,
                "line": ln,
                "col": cl,
                "severity": "error",
                "wrong": wrong,
                "correct": correct,
                "message": clean_msg,
            })

    return items[:40]


def format_code_astyle(code: str, language: str) -> str:
    """Lightweight offline AStyle-style formatter for brace-based languages, Python cleanup, and JSON."""
    if language == "json":
        return json.dumps(json.loads(code), indent=2, ensure_ascii=False) + "\n"
    if language in {"python", "ruby", "bash", "yaml", "markdown"}:
        lines = [ln.rstrip() for ln in code.splitlines()]
        return "\n".join(lines).rstrip("\n") + "\n"

    # Brace-based AStyle indentation (Allman / K&R preserved cleanly)
    lines = code.splitlines()
    out: List[str] = []
    indent = 0
    for raw in lines:
        s = raw.strip()
        if not s:
            out.append("")
            continue
        # Count leading closing braces
        if s.startswith("}") or s.startswith("]") or s.startswith(")"):
            indent = max(0, indent - 1)
        pad = "    " * indent
        out.append(pad + s)
        # Strip string literals & line comments before counting braces
        cleaned = re.sub(r"//.*$", "", s)
        cleaned = re.sub(r'"(?:\\.|[^"\\])*"', "", cleaned)
        cleaned = re.sub(r"'(?:\\.|[^'\\])*'", "", cleaned)
        opens = cleaned.count("{")
        closes = cleaned.count("}")
        if s.startswith("}"):
            closes = max(0, closes - 1)
        indent = max(0, indent + opens - closes)
    return "\n".join(out).rstrip("\n") + "\n"


def kill_process_tree(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    try:
        if os.name == "posix":
            os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
        else:
            proc.kill()
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass


def register_run(run_id: str, proc: Optional[subprocess.Popen], master_fd: Optional[int], use_pty: bool) -> None:
    with ACTIVE_RUNS_LOCK:
        ACTIVE_RUNS[run_id] = {"proc": proc, "master_fd": master_fd, "use_pty": use_pty, "killed": False}


def unregister_run(run_id: str) -> None:
    with ACTIVE_RUNS_LOCK:
        ACTIVE_RUNS.pop(run_id, None)


def send_sse(handler: BaseHTTPRequestHandler, event: str, payload: Dict[str, Any]) -> bool:
    try:
        chunk = f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n".encode("utf-8")
        handler.wfile.write(chunk)
        handler.wfile.flush()
        return True
    except (BrokenPipeError, ConnectionResetError, OSError):
        return False


def stream_subprocess(
    handler: BaseHTTPRequestHandler,
    run_id: str,
    cmd: List[str],
    cwd: Path,
    stdin_text: str,
    env: Dict[str, str],
    timeout_sec: float = 120.0,
    interactive_pty: bool = True,
    on_output: Optional[Callable[[str, str], None]] = None,
    emit_sse: bool = True,
) -> Tuple[int, bool, bool, int]:
    start_t = time.monotonic()
    timed_out = False
    killed = False
    master_fd: Optional[int] = None
    slave_fd: Optional[int] = None
    use_pty = HAS_PTY and interactive_pty and (stdin_text == "")

    popen_kwargs: Dict[str, Any] = {"cwd": str(cwd), "env": env, "close_fds": True}
    if os.name == "posix":
        cpu_cap = max(30, int(timeout_sec) + 10)

        def _sandbox_preexec() -> None:
            os.setsid()
            if HAS_RESOURCE:
                try:
                    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
                except Exception:
                    pass
                try:
                    resource.setrlimit(resource.RLIMIT_CPU, (cpu_cap, cpu_cap))
                except Exception:
                    pass

        popen_kwargs["preexec_fn"] = _sandbox_preexec

    if use_pty:
        master_fd, slave_fd = pty.openpty()
        try:
            fcntl.ioctl(slave_fd, termios.TIOCSWINSZ, struct.pack("HHHH", 32, 110, 0, 0))
        except Exception:
            pass
        popen_kwargs["stdin"] = slave_fd
        popen_kwargs["stdout"] = slave_fd
        popen_kwargs["stderr"] = slave_fd
        proc = subprocess.Popen(cmd, **popen_kwargs)
        os.close(slave_fd)
        slave_fd = None
    else:
        popen_kwargs["stdin"] = subprocess.PIPE
        popen_kwargs["stdout"] = subprocess.PIPE
        popen_kwargs["stderr"] = subprocess.PIPE
        proc = subprocess.Popen(cmd, **popen_kwargs)

    register_run(run_id, proc, master_fd, use_pty)
    try:
        if not use_pty:
            if proc.stdin is not None and stdin_text:
                try:
                    proc.stdin.write(stdin_text.encode("utf-8"))
                    proc.stdin.flush()
                    proc.stdin.close()
                except Exception:
                    pass
                proc.stdin = None

            def pipe_reader(stream, event_name: str):
                try:
                    while True:
                        chunk = stream.read1(4096) if hasattr(stream, "read1") else stream.read(1024)
                        if not chunk:
                            break
                        text = chunk.decode("utf-8", errors="replace")
                        if on_output:
                            on_output(event_name, text)
                        if emit_sse and not send_sse(handler, event_name, {"data": text}):
                            break
                except Exception:
                    pass
                finally:
                    try:
                        stream.close()
                    except Exception:
                        pass

            t_out = threading.Thread(target=pipe_reader, args=(proc.stdout, "stdout"), daemon=True)
            t_err = threading.Thread(target=pipe_reader, args=(proc.stderr, "stderr"), daemon=True)
            t_out.start()
            t_err.start()
            while proc.poll() is None:
                if time.monotonic() - start_t > timeout_sec:
                    timed_out = True
                    kill_process_tree(proc)
                    break
                with ACTIVE_RUNS_LOCK:
                    info = ACTIVE_RUNS.get(run_id)
                    if info and info.get("killed"):
                        killed = True
                        break
                time.sleep(0.03)
            t_out.join(timeout=2.0)
            t_err.join(timeout=2.0)
        else:
            assert master_fd is not None
            try:
                fl = fcntl.fcntl(master_fd, fcntl.F_GETFL)
                fcntl.fcntl(master_fd, fcntl.F_SETFL, fl | os.O_NONBLOCK)
            except Exception:
                pass
            eof_seen = False
            while True:
                if time.monotonic() - start_t > timeout_sec:
                    timed_out = True
                    kill_process_tree(proc)
                    break
                with ACTIVE_RUNS_LOCK:
                    info = ACTIVE_RUNS.get(run_id)
                    if info and info.get("killed"):
                        killed = True
                        break
                try:
                    rlist, _, _ = select.select([master_fd], [], [], 0.04)
                except (OSError, ValueError):
                    break
                if master_fd in rlist:
                    try:
                        data = os.read(master_fd, 4096)
                        if not data:
                            eof_seen = True
                        else:
                            text = data.decode("utf-8", errors="replace").replace("\r\n", "\n")
                            if on_output:
                                on_output("stdout", text)
                            if emit_sse and not send_sse(handler, "stdout", {"data": text}):
                                kill_process_tree(proc)
                                killed = True
                                break
                    except BlockingIOError:
                        pass
                    except OSError:
                        eof_seen = True
                if proc.poll() is not None and (eof_seen or not rlist):
                    for _ in range(4):
                        try:
                            data = os.read(master_fd, 4096)
                            if not data:
                                break
                            text = data.decode("utf-8", errors="replace").replace("\r\n", "\n")
                            if on_output:
                                on_output("stdout", text)
                            if emit_sse:
                                send_sse(handler, "stdout", {"data": text})
                        except OSError:
                            break
                    break
        exit_code = proc.wait(timeout=2.0) if proc.poll() is None else proc.returncode
    except Exception as exc:
        if emit_sse:
            send_sse(handler, "stderr", {"data": f"\n[Execution Error] {exc}\n"})
        exit_code = -1
    finally:
        if master_fd is not None:
            try:
                os.close(master_fd)
            except OSError:
                pass
        if slave_fd is not None:
            try:
                os.close(slave_fd)
            except OSError:
                pass
        unregister_run(run_id)
    return int(exit_code if exit_code is not None else -1), timed_out, killed, int((time.monotonic() - start_t) * 1000)


def _has_main_entry(text: str, language: str) -> bool:
    stripped = re.sub(r"//.*$", "", text, flags=re.MULTILINE)
    stripped = re.sub(r"/\*[\s\S]*?\*/", "", stripped)
    if language in {"c", "cpp"}:
        return bool(re.search(r"\b(?:int|void)\s+main\s*\(", stripped))
    if language == "csharp":
        return bool(re.search(r"\bstatic\s+(?:async\s+)?(?:void|int|Task(?:<int>)?)\s+Main\s*\(", stripped))
    return False


def _find_helper_sources(target: Path, exts: Tuple[str, ...], language: str) -> List[Path]:
    """Find sibling helper source files without main() so multi-file C/C++/C# projects link automatically."""
    helpers: List[Path] = []
    try:
        for p in sorted(target.parent.iterdir()):
            if not p.is_file() or p.resolve() == target.resolve():
                continue
            if p.suffix.lower() not in exts:
                continue
            try:
                content = p.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue
            if not _has_main_entry(content, language):
                helpers.append(p)
    except OSError:
        pass
    return helpers


_BLOCKED_FLAG_PREFIXES = ("-plugin", "-fplugin", "-include", "-imacros", "@", "--output")
_BLOCKED_FLAG_WITH_ARG = ("-o", "-include", "-imacros")


def _safe_extra_flags(raw_flags: Any, is_compiler_flag: bool = False) -> List[str]:
    if not raw_flags:
        return []
    tokens = raw_flags if isinstance(raw_flags, list) else str(raw_flags).split()
    out: List[str] = []
    i = 0
    limit = min(len(tokens), 24)
    while i < limit:
        s = str(tokens[i]).strip()
        i += 1
        if not s or len(s) > 80 or "\x00" in s:
            continue
        if is_compiler_flag:
            low = s.lower()
            if s in _BLOCKED_FLAG_WITH_ARG or low in _BLOCKED_FLAG_WITH_ARG:
                i += 1  # skip the following argument token too
                continue
            if s.startswith("-o") or any(low == p or low.startswith(p) for p in _BLOCKED_FLAG_PREFIXES):
                continue
            if ".." in s and ("/" in s or "\\" in s):
                continue
        out.append(s)
    return out


def _detect_dotnet_tfm(ver: str) -> str:
    m = re.match(r"(\d+)\.", ver or "")
    if m:
        major = int(m.group(1))
        if 6 <= major <= 12:
            return f"net{major}.0"
    return "net8.0"


def prepare_execution_plan(
    language: str, file_path: Path, code: str, run_id: str,
    extra_flags: Optional[List[str]] = None, prog_args: Optional[List[str]] = None,
    orig_dir: Optional[Path] = None,
) -> Tuple[Optional[List[str]], Optional[List[str]], str, str, str, Optional[Path], Optional[str]]:
    """Returns (compile_cmd, run_cmd, display_cmd, exec_label, compiler_label, job_dir, err)."""
    job_dir = BUILD_DIR / f"run_{run_id[:12]}"
    job_dir.mkdir(parents=True, exist_ok=True)
    stem = re.sub(r"[^a-zA-Z0-9_]", "_", file_path.stem) or "program"
    exe_ext = ".exe" if os.name == "nt" else ""
    out_bin = job_dir / f"{stem}{exe_ext}"
    exec_label = str(file_path)
    flags = _safe_extra_flags(extra_flags, is_compiler_flag=True)
    args = _safe_extra_flags(prog_args, is_compiler_flag=False)
    inc_dirs = [f"-I{file_path.parent}"]
    if orig_dir and orig_dir.resolve() != file_path.parent.resolve():
        inc_dirs.append(f"-I{orig_dir}")

    if language == "c":
        cc = find_executable(["gcc", "clang"])
        if not cc:
            return None, None, "", "", "", job_dir, "GCC/Clang compiler is not installed locally."
        helpers = _find_helper_sources(file_path, (".c",), "c")
        ver = run_version_cmd([cc, "--version"]) or "GCC"
        src_list = [str(file_path)] + [str(h) for h in helpers]
        return (
            [cc, "-Wall", "-Wextra", "-O2"] + inc_dirs + flags + src_list + ["-o", str(out_bin), "-lm"],
            [str(out_bin)] + args,
            f"{os.path.basename(cc)} -Wall -O2 {file_path.name}" + (f" (+{len(helpers)} helper)" if helpers else "") + f" -o {stem} -lm",
            f"{WORKSPACE_DIR.name}/{stem}{exe_ext or ''}",
            f"{ver} (Real Local Offline Compiler)",
            job_dir,
            None,
        )

    if language == "cpp":
        cxx = find_executable(["g++", "clang++"])
        if not cxx:
            return None, None, "", "", "", job_dir, "G++/Clang++ compiler is not installed locally."
        helpers = _find_helper_sources(file_path, (".cpp", ".cc", ".cxx"), "cpp")
        ver = run_version_cmd([cxx, "--version"]) or "G++"
        src_list = [str(file_path)] + [str(h) for h in helpers]
        return (
            [cxx, "-std=c++20", "-Wall", "-Wextra", "-O2"] + inc_dirs + flags + src_list + ["-o", str(out_bin)],
            [str(out_bin)] + args,
            f"{os.path.basename(cxx)} -std=c++20 -Wall -O2 {file_path.name}" + (f" (+{len(helpers)} helper)" if helpers else "") + f" -o {stem}",
            f"{WORKSPACE_DIR.name}/{stem}{exe_ext or ''}",
            f"{ver} (Real Local Offline Compiler)",
            job_dir,
            None,
        )

    if language == "python":
        py = find_executable(["python3", "python"])
        if not py:
            return None, None, "", "", "", job_dir, "Python 3 is not installed locally."
        ver = run_version_cmd([py, "--version"]) or "Python 3"
        return None, [py, "-u", str(file_path)] + args, f"python3 -u {file_path.name}", exec_label, f"{ver} (Offline Interpreter)", job_dir, None

    if language == "java":
        javac = find_executable(["javac"])
        java = find_executable(["java"])
        if not javac or not java:
            return None, None, "", "", "", job_dir, "Java JDK (javac & java) is not installed locally."
        fqn, pub_class = parse_java_class_name(code, file_path.stem)
        java_src = file_path
        if pub_class and file_path.stem != pub_class:
            java_src = job_dir / f"{pub_class}.java"
            java_src.write_text(code, encoding="utf-8")
        ver = run_version_cmd([javac, "-version"]) or "OpenJDK"
        sp_dir = str(orig_dir if orig_dir and orig_dir.resolve() != file_path.parent.resolve() else file_path.parent)
        return (
            [javac, "-encoding", "UTF-8", "-sourcepath", sp_dir, "-d", str(job_dir)] + flags + [str(java_src)],
            [java, "-Dfile.encoding=UTF-8", "-cp", str(job_dir), fqn] + args,
            f"javac {java_src.name} && java {fqn}",
            f"java {fqn}",
            f"{ver} (Real Local JVM Offline)",
            job_dir,
            None,
        )

    if language == "javascript":
        node = find_executable(["node"])
        if not node:
            return None, None, "", "", "", job_dir, "Node.js is not installed locally."
        ver = run_version_cmd([node, "--version"]) or "Node.js"
        return None, [node, str(file_path)] + args, f"node {file_path.name}", exec_label, f"Node.js {ver} (Offline Runtime)", job_dir, None

    if language == "typescript":
        node = find_executable(["node"])
        if not check_node_strip_types(node):
            return None, None, "", "", "", job_dir, "Node.js v22+ is required for offline TypeScript."
        ver = run_version_cmd([node, "--version"]) or "Node.js 22"
        return None, [node, "--experimental-strip-types", str(file_path)] + args, f"node --experimental-strip-types {file_path.name}", exec_label, f"Node.js {ver} TypeScript Strip-Types (Offline)", job_dir, None

    if language == "csharp":
        dotnet = find_executable(["dotnet"])
        if not dotnet:
            return None, None, "", "", "", job_dir, ".NET SDK is not installed locally."
        ver = run_version_cmd([dotnet, "--version"]) or ".NET"
        tfm = _detect_dotnet_tfm(ver)
        proj_name = "AppRun"
        (job_dir / f"{proj_name}.csproj").write_text(
            '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>'
            f'<OutputType>Exe</OutputType><TargetFramework>{tfm}</TargetFramework>'
            '<ImplicitUsings>enable</ImplicitUsings><Nullable>disable</Nullable>'
            '</PropertyGroup></Project>',
            encoding="utf-8",
        )
        (job_dir / "Program.cs").write_text(code, encoding="utf-8")
        for helper in _find_helper_sources(file_path, (".cs",), "csharp"):
            (job_dir / helper.name).write_text(helper.read_text(encoding="utf-8", errors="ignore"), encoding="utf-8")
        return (
            [dotnet, "build", str(job_dir / f"{proj_name}.csproj"), "--nologo", "-v", "q"] + flags,
            [dotnet, str(job_dir / "bin" / "Debug" / tfm / f"{proj_name}.dll")] + args,
            f"dotnet build {file_path.name} ({tfm}) && dotnet run",
            f"dotnet {stem}.dll",
            f".NET SDK {ver} (Offline C# Compiler)",
            job_dir,
            None,
        )

    if language == "lua":
        lua = find_executable(["lua5.4", "lua", "luajit"])
        if not lua:
            return None, None, "", "", "", job_dir, "Lua interpreter is not installed locally."
        ver = run_version_cmd([lua, "-v"]) or "Lua"
        return None, [lua, str(file_path)] + args, f"{os.path.basename(lua)} {file_path.name}", exec_label, f"{ver} (Offline Runtime)", job_dir, None

    if language == "swift":
        swiftc = find_executable(["swiftc"])
        if not swiftc:
            return None, None, "", "", "", job_dir, "Swift compiler (swiftc) is not installed locally."
        ver = run_version_cmd([swiftc, "--version"]) or "Swift"
        return [swiftc, str(file_path)] + flags + ["-o", str(out_bin)], [str(out_bin)] + args, f"swiftc {file_path.name} -o {stem}", f"{WORKSPACE_DIR.name}/{stem}", f"{ver} (Offline Compiler)", job_dir, None

    if language == "r":
        rscript = find_executable(["Rscript"])
        if not rscript:
            return None, None, "", "", "", job_dir, "Rscript is not installed locally."
        ver = run_version_cmd([rscript, "--version"]) or "R"
        return None, [rscript, str(file_path)] + args, f"Rscript {file_path.name}", exec_label, f"{ver} (Offline Runtime)", job_dir, None

    if language == "go":
        go = find_executable(["go"])
        if not go:
            return None, None, "", "", "", job_dir, "Go compiler is not installed locally."
        ver = run_version_cmd([go, "version"]) or "Go"
        return [go, "build"] + flags + ["-o", str(out_bin), str(file_path)], [str(out_bin)] + args, f"go build -o {stem} {file_path.name}", f"{WORKSPACE_DIR.name}/{stem}", f"{ver} (Offline Compiler)", job_dir, None

    if language == "rust":
        rustc = find_executable(["rustc"])
        if not rustc:
            return None, None, "", "", "", job_dir, "Rust (rustc) is not installed locally."
        ver = run_version_cmd([rustc, "--version"]) or "rustc"
        return [rustc, "-O"] + flags + [str(file_path), "-o", str(out_bin)], [str(out_bin)] + args, f"rustc -O {file_path.name} -o {stem}", f"{WORKSPACE_DIR.name}/{stem}", f"{ver} (Offline Compiler)", job_dir, None

    if language == "php":
        php = find_executable(["php"])
        if not php:
            return None, None, "", "", "", job_dir, "PHP CLI is not installed locally."
        ver = run_version_cmd([php, "--version"]) or "PHP"
        return None, [php, str(file_path)] + args, f"php {file_path.name}", exec_label, f"{ver} (Offline Runtime)", job_dir, None

    if language == "ruby":
        ruby = find_executable(["ruby"])
        if not ruby:
            return None, None, "", "", "", job_dir, "Ruby is not installed locally."
        ver = run_version_cmd([ruby, "--version"]) or "Ruby"
        return None, [ruby, str(file_path)] + args, f"ruby {file_path.name}", exec_label, f"{ver} (Offline Runtime)", job_dir, None

    if language == "kotlin":
        kotlinc = find_executable(["kotlinc"])
        java = find_executable(["java"])
        if not kotlinc or not java:
            return None, None, "", "", "", job_dir, "Kotlin compiler (kotlinc) is not installed on this machine."
        jar = job_dir / f"{stem}.jar"
        return [kotlinc] + flags + [str(file_path), "-include-runtime", "-d", str(jar)], [java, "-jar", str(jar)] + args, f"kotlinc {file_path.name} && java -jar {stem}.jar", f"java -jar {stem}.jar", "Kotlin Compiler (Offline)", job_dir, None

    if language == "bash":
        bash = find_executable(["bash", "sh"])
        if not bash:
            return None, None, "", "", "", job_dir, "Bash shell is not available."
        ver = run_version_cmd([bash, "--version"]) or "Bash"
        return None, [bash, str(file_path)] + args, f"bash {file_path.name}", exec_label, f"{ver} (Offline Shell)", job_dir, None

    if language == "matlab":
        octave = find_executable(["octave"])
        if not octave:
            return None, None, "", "", "", job_dir, "GNU Octave (MATLAB-compatible offline runner) is not installed on this machine."
        ver = run_version_cmd([octave, "--version"]) or "Octave"
        return None, [octave, "--no-gui", "--quiet", str(file_path)] + args, f"octave --no-gui {file_path.name}", exec_label, f"{ver} (Offline)", job_dir, None

    if language == "dart":
        dart = find_executable(["dart"])
        if not dart:
            return None, None, "", "", "", job_dir, "Dart SDK is not installed locally."
        ver = run_version_cmd([dart, "--version"]) or "Dart"
        return None, [dart, "run", str(file_path)] + args, f"dart run {file_path.name}", exec_label, f"{ver} (Offline)", job_dir, None

    if language == "perl":
        perl = find_executable(["perl"])
        if not perl:
            return None, None, "", "", "", job_dir, "Perl is not installed locally."
        return None, [perl, str(file_path)] + args, f"perl {file_path.name}", exec_label, "Perl (Offline Runtime)", job_dir, None

    if language == "sql":
        sqlite3 = find_executable(["sqlite3"])
        if not sqlite3:
            return None, None, "", "", "", job_dir, "SQLite 3 CLI is not installed locally."
        ver = run_version_cmd([sqlite3, "--version"]) or "SQLite 3"
        return None, [sqlite3, "-header", "-column", ":memory:"], f"sqlite3 -header -column :memory: < {file_path.name}", exec_label, f"SQLite {ver.split()[0]} (Offline)", job_dir, None

    return None, None, "", "", "", job_dir, f"Language '{language}' runs in Live Preview or formatter."


class IDEHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        sys.stderr.write(f"[MasterCoding] {args[0]}\n")

    def _send_json(self, data: Any, status: int = 200) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length < 0 or length > MAX_JSON_BODY:
            raise ValueError(f"Request body exceeds safety limit ({MAX_JSON_BODY // (1024 * 1024)} MB)")
        return json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}

    def _serve_file(self, target: Path) -> None:
        if not target.exists() or not target.is_file():
            self._send_json({"error": "File not found"}, 404)
            return
        mime, _ = mimetypes.guess_type(str(target))
        if not mime:
            mime = "application/octet-stream"
        if mime.startswith("text/") or mime in {"application/javascript", "application/json", "image/svg+xml"}:
            mime = f"{mime}; charset=utf-8"
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _begin_sse(self) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()
        self.close_connection = True

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)
        try:
            if path == "/api/health":
                self._send_json({"ok": True, "mode": "offline-local", "platform": f"{platform.system()} {platform.release()}"})
                return
            if path == "/api/runtimes":
                self._send_json(detect_runtimes())
                return
            if path == "/api/files":
                lang = qs.get("lang", [""])[0] or None
                base = get_lang_workspace(lang)
                self._send_json({"root": base.name, "lang": lang or "all", "workspacePath": str(base), "tree": build_file_tree(base)})
                return
            if path == "/api/file":
                lang = qs.get("lang", [""])[0] or None
                rel = qs.get("path", [""])[0]
                target = safe_workspace_path(rel, lang)
                if not target.exists() or not target.is_file():
                    self._send_json({"error": "File not found"}, 404)
                    return
                self._send_json({
                    "path": rel,
                    "name": target.name,
                    "lang": lang or detect_language_from_path(target.name),
                    "language": lang or detect_language_from_path(target.name),
                    "content": target.read_text(encoding="utf-8", errors="replace"),
                    "size": target.stat().st_size,
                })
                return
            if path == "/api/search":
                lang = qs.get("lang", [""])[0] or None
                base = get_lang_workspace(lang)
                query = qs.get("q", [""])[0].strip()
                results: List[Dict[str, Any]] = []
                if query:
                    q_low = query.lower()
                    for root, dirs, files in os.walk(base):
                        dirs[:] = [d for d in dirs if d not in {".build", ".git", "__pycache__"}]
                        for fname in sorted(files):
                            fp = Path(root) / fname
                            if fp.stat().st_size > 1_000_000:
                                continue
                            rel = str(fp.relative_to(base)).replace("\\", "/")
                            try:
                                text = fp.read_text(encoding="utf-8", errors="ignore")
                            except Exception:
                                continue
                            for idx, line in enumerate(text.splitlines(), start=1):
                                if q_low in line.lower():
                                    results.append({"path": rel, "line": idx, "text": line.strip()[:180]})
                                    if len(results) >= 120:
                                        break
                self._send_json({"query": query, "lang": lang or "all", "results": results})
                return
            if path == "/api/download/zip":
                lang = qs.get("lang", [""])[0] or None
                base = get_lang_workspace(lang)
                zip_name = f"master-coding-{lang}.zip" if lang else "master-coding-all-workspaces.zip"
                buf = io.BytesIO()
                with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
                    for root, dirs, files in os.walk(base):
                        dirs[:] = [d for d in dirs if d not in {".build", ".git", "__pycache__"}]
                        for fname in files:
                            fp = Path(root) / fname
                            zf.write(fp, str(fp.relative_to(base)).replace("\\", "/"))
                data = buf.getvalue()
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", f'attachment; filename="{zip_name}"')
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
            if path.startswith("/api/preview/raw/"):
                rel = urllib.parse.unquote(path[len("/api/preview/raw/"):])
                lang = qs.get("lang", [""])[0] or None
                self._serve_file(safe_workspace_path(rel, lang))
                return
            static_target = safe_public_path(path)
            if static_target.is_dir():
                static_target = static_target / "index.html"
            self._serve_file(static_target)
        except ValueError as ve:
            self._send_json({"error": str(ve)}, 400)
        except Exception as exc:
            self._send_json({"error": str(exc)}, 500)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        try:
            body = self._read_json()
            if path == "/api/file":
                lang = body.get("lang") or None
                rel = body.get("path", "")
                content = body.get("content", "")
                target = safe_workspace_path(rel, lang)
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(content, encoding="utf-8")
                self._send_json({"ok": True, "path": rel, "language": lang or detect_language_from_path(target.name), "size": target.stat().st_size})
                return
            if path == "/api/mkdir":
                lang = body.get("lang") or None
                rel = body.get("path", "")
                safe_workspace_path(rel, lang).mkdir(parents=True, exist_ok=True)
                self._send_json({"ok": True, "path": rel})
                return
            if path == "/api/rename":
                lang = body.get("lang") or None
                old_t = safe_workspace_path(body.get("oldPath", ""), lang)
                new_t = safe_workspace_path(body.get("newPath", ""), lang)
                if not old_t.exists():
                    self._send_json({"error": "Source does not exist"}, 404)
                    return
                if new_t.exists():
                    self._send_json({"error": "Destination already exists"}, 409)
                    return
                new_t.parent.mkdir(parents=True, exist_ok=True)
                old_t.rename(new_t)
                self._send_json({"ok": True})
                return
            if path == "/api/format/code":
                code = body.get("content", "")
                lang = body.get("language", "c")
                self._send_json({"ok": True, "formatted": format_code_astyle(code, lang)})
                return
            if path == "/api/format/json":
                parsed_json = json.loads(body.get("content", ""))
                self._send_json({"ok": True, "formatted": json.dumps(parsed_json, indent=2, ensure_ascii=False) + "\n"})
                return
            if path == "/api/run/input":
                run_id = body.get("runId", "")
                user_input = body.get("input", "")
                with ACTIVE_RUNS_LOCK:
                    info = ACTIVE_RUNS.get(run_id)
                if not info:
                    self._send_json({"ok": False, "error": "Process not running"}, 404)
                    return
                payload = user_input.encode("utf-8")
                if info.get("use_pty") and info.get("master_fd") is not None:
                    os.write(info["master_fd"], payload)
                elif info.get("proc") and info["proc"].stdin:
                    info["proc"].stdin.write(payload)
                    info["proc"].stdin.flush()
                self._send_json({"ok": True})
                return
            if path == "/api/run/stop":
                run_id = body.get("runId", "")
                with ACTIVE_RUNS_LOCK:
                    info = ACTIVE_RUNS.get(run_id)
                    if info:
                        info["killed"] = True
                if info and info.get("proc"):
                    kill_process_tree(info["proc"])
                    self._send_json({"ok": True, "stopped": True})
                else:
                    self._send_json({"ok": True, "stopped": False})
                return
            if path == "/api/run/stream":
                self._handle_run_stream(body)
                return
            if path == "/api/shell/stream":
                self._handle_shell_stream(body)
                return
            self._send_json({"error": "Unknown endpoint"}, 404)
        except json.JSONDecodeError as je:
            self._send_json({"ok": False, "error": f"JSON Syntax Error at line {je.lineno}, col {je.colno}: {je.msg}"}, 400)
        except ValueError as ve:
            self._send_json({"error": str(ve)}, 400)
        except Exception as exc:
            self._send_json({"error": str(exc)}, 500)

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        try:
            if parsed.path == "/api/file":
                lang = qs.get("lang", [""])[0] or None
                rel = qs.get("path", [""])[0]
                base = get_lang_workspace(lang)
                target = safe_workspace_path(rel, lang)
                if target == base.resolve():
                    self._send_json({"error": "Cannot delete workspace root"}, 400)
                    return
                if not target.exists():
                    self._send_json({"error": "Not found"}, 404)
                    return
                if target.is_dir():
                    shutil.rmtree(target)
                else:
                    target.unlink()
                self._send_json({"ok": True})
                return
            self._send_json({"error": "Unknown endpoint"}, 404)
        except Exception as exc:
            self._send_json({"error": str(exc)}, 500)

    def _handle_run_stream(self, body: Dict[str, Any]) -> None:
        rel_path = body.get("path", "Untitled1.c")
        code = body.get("code", "")
        lang_ws = body.get("lang") or None
        language = body.get("language") or lang_ws or detect_language_from_path(rel_path)
        stdin_text = body.get("stdin", "") or ""
        save_first = bool(body.get("save", True))
        compile_only = bool(body.get("compileOnly", False))
        run_id = uuid.uuid4().hex

        self._begin_sse()
        target = safe_workspace_path(rel_path, lang_ws or language)
        orig_dir = target.parent
        temp_unsaved_dir: Optional[Path] = None
        if save_first:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(code, encoding="utf-8")
        elif "code" in body and code is not None:
            # Never silently run stale file on disk when client sends unsaved code buffer (even if empty)!
            temp_unsaved_dir = BUILD_DIR / f"unsaved_{run_id[:12]}"
            temp_unsaved_dir.mkdir(parents=True, exist_ok=True)
            target = temp_unsaved_dir / Path(rel_path).name
            target.write_text(code, encoding="utf-8")

        compile_cmd, run_cmd, display_cmd, exec_label, compiler_label, job_dir, err = prepare_execution_plan(
            language, target, code, run_id, extra_flags=body.get("flags"), prog_args=body.get("args"), orig_dir=orig_dir
        )
        if err:
            send_sse(self, "status", {"stage": "error", "runId": run_id, "command": display_cmd, "compiler": compiler_label, "execLabel": exec_label})
            send_sse(self, "stderr", {"data": err + "\n"})
            send_sse(self, "exit", {"code": 1, "durationMs": 0, "compileMs": 0, "stage": "setup", "errorType": "unavailable", "timedOut": False, "killed": False, "errors": 1, "warnings": 0})
            if job_dir and job_dir.exists():
                shutil.rmtree(job_dir, ignore_errors=True)
            if temp_unsaved_dir and temp_unsaved_dir.exists():
                shutil.rmtree(temp_unsaved_dir, ignore_errors=True)
            return

        env = os.environ.copy()
        env["PYTHONUNBUFFERED"] = "1"
        env["PYTHONIOENCODING"] = "utf-8"
        py_paths = [str(target.parent)]
        if orig_dir.resolve() != target.parent.resolve():
            py_paths.append(str(orig_dir))
        if env.get("PYTHONPATH"):
            py_paths.append(env["PYTHONPATH"])
        env["PYTHONPATH"] = os.pathsep.join(py_paths)
        env["TERM"] = "xterm-256color"
        env["NO_COLOR"] = "1"
        env["NODE_DISABLE_COLORS"] = "1"
        env["DOTNET_NOLOGO"] = "1"
        env["DOTNET_CLI_TELEMETRY_OPTOUT"] = "1"
        env["NUGET_XMLDOC_MODE"] = "skip"

        collected_all: List[str] = []
        collected_err: List[str] = []

        def capture(ev: str, txt: str) -> None:
            collected_all.append(txt)
            if ev == "stderr":
                collected_err.append(txt)

        compile_ms = 0
        problems: List[Dict[str, Any]] = []
        try:
            # Compile step
            if compile_cmd:
                if language == "csharp":
                    if not (job_dir / "obj" / "project.assets.json").exists():
                        compile_cmd = [c for c in compile_cmd if c != "--no-restore"]

                send_sse(self, "status", {"stage": "compiling", "runId": run_id, "command": display_cmd, "compiler": compiler_label, "execLabel": exec_label})
                c_code, c_timeout, c_killed, compile_ms = stream_subprocess(
                    self, run_id, compile_cmd, target.parent, "", env, timeout_sec=60.0, interactive_pty=False, on_output=capture, emit_sse=True
                )
                problems = parse_diagnostics(language, "".join(collected_all), rel_path, code)
                err_count = sum(1 for p in problems if p["severity"] == "error")
                warn_count = sum(1 for p in problems if p["severity"] == "warning")
                send_sse(self, "problems", {"items": problems, "errors": err_count, "warnings": warn_count, "compileMs": compile_ms, "compiler": compiler_label})
                if c_code != 0 or c_killed or c_timeout:
                    send_sse(self, "exit", {
                        "code": c_code, "durationMs": 0, "compileMs": compile_ms, "stage": "compile",
                        "errorType": "timeout" if c_timeout else "compile_error",
                        "timedOut": c_timeout, "killed": c_killed, "errors": max(err_count, 1), "warnings": warn_count,
                    })
                    return
                if compile_only:
                    send_sse(self, "exit", {
                        "code": 0, "durationMs": 0, "compileMs": compile_ms, "stage": "compile", "errorType": "none",
                        "timedOut": False, "killed": False, "errors": 0, "warnings": warn_count,
                    })
                    return
            elif compile_only:
                check_cmd = None
                check_stdin = ""
                if language == "python":
                    check_cmd = [find_executable(["python3", "python"]), "-m", "py_compile", str(target)]
                elif language == "php":
                    check_cmd = [find_executable(["php"]), "-l", str(target)]
                elif language == "javascript":
                    check_cmd = [find_executable(["node"]), "--check", str(target)]
                elif language == "typescript":
                    tsc_exe = find_executable(["tsc"])
                    if tsc_exe:
                        check_cmd = [tsc_exe, "--noEmit", "--target", "es2022", "--lib", "es2022,dom", "--pretty", "false", str(target)]
                    else:
                        check_cmd = [find_executable(["node"]), "--experimental-strip-types", "--check", str(target)]
                elif language == "lua":
                    luac_exe = find_executable(["luac5.4", "luac"])
                    lua_exe = find_executable(["lua5.4", "lua", "luajit"])
                    if luac_exe:
                        check_cmd = [luac_exe, "-p", str(target)]
                    elif lua_exe:
                        check_cmd = [lua_exe, "-e", "local f,e=loadfile(arg[1]); if not f then io.stderr:write(tostring(e)..'\\n'); os.exit(1) end", str(target)]
                elif language == "r":
                    r_exe = find_executable(["Rscript"])
                    if r_exe:
                        check_cmd = [r_exe, "-e", "parse(commandArgs(TRUE)[1])", str(target)]
                elif language == "ruby":
                    check_cmd = [find_executable(["ruby"]), "-c", str(target)]
                elif language == "bash":
                    check_cmd = [find_executable(["bash"]), "-n", str(target)]
                elif language == "perl":
                    check_cmd = [find_executable(["perl"]), "-c", str(target)]
                elif language == "dart":
                    check_cmd = [find_executable(["dart"]), "analyze", str(target)]
                elif language == "sql":
                    sqlite3_exe = find_executable(["sqlite3"])
                    if sqlite3_exe:
                        check_cmd = [sqlite3_exe, "-bail", ":memory:"]
                        check_stdin = code if code.endswith("\n") else (code + "\n")
                if check_cmd and check_cmd[0]:
                    send_sse(self, "status", {"stage": "compiling", "runId": run_id, "command": "syntax-check " + target.name, "compiler": compiler_label, "execLabel": exec_label})
                    c_code, c_timeout, c_killed, compile_ms = stream_subprocess(
                        self, run_id, check_cmd, target.parent, check_stdin, env, timeout_sec=20.0, interactive_pty=False, on_output=capture, emit_sse=True
                    )
                    problems = parse_diagnostics(language, "".join(collected_all), rel_path, code)
                    err_count = sum(1 for p in problems if p["severity"] == "error")
                    warn_count = sum(1 for p in problems if p["severity"] == "warning")
                    send_sse(self, "problems", {"items": problems, "errors": err_count, "warnings": warn_count, "compileMs": compile_ms, "compiler": compiler_label})
                    send_sse(self, "exit", {
                        "code": c_code, "durationMs": 0, "compileMs": compile_ms, "stage": "compile",
                        "errorType": "none" if c_code == 0 else ("timeout" if c_timeout else "compile_error"),
                        "timedOut": c_timeout, "killed": c_killed, "errors": err_count if c_code == 0 else max(err_count, 1), "warnings": warn_count,
                    })
                    return

            # Execute step
            collected_all.clear()
            collected_err.clear()
            assert run_cmd is not None
            effective_stdin = code if language == "sql" else stdin_text
            if language == "sql" and effective_stdin and not effective_stdin.endswith("\n"):
                effective_stdin += "\n"
            send_sse(self, "status", {
                "stage": "running", "runId": run_id, "command": display_cmd,
                "compiler": compiler_label, "execLabel": exec_label,
                "interactive": effective_stdin == "" and HAS_PTY,
            })
            r_code, r_timeout, r_killed, run_ms = stream_subprocess(
                self, run_id, run_cmd, target.parent, effective_stdin, env,
                timeout_sec=120.0, interactive_pty=(effective_stdin == ""), on_output=capture, emit_sse=True
            )
            if r_code != 0:
                diag_src = "".join(collected_err) or "".join(collected_all)
                run_probs = parse_diagnostics(language, diag_src, rel_path, code)
                if run_probs:
                    send_sse(self, "problems", {"items": run_probs, "errors": sum(1 for p in run_probs if p["severity"] == "error"), "warnings": 0, "compileMs": compile_ms, "compiler": compiler_label})
            send_sse(self, "exit", {
                "code": r_code, "durationMs": run_ms, "compileMs": compile_ms, "stage": "run",
                "errorType": "none" if r_code == 0 else ("timeout" if r_timeout else "runtime_error"),
                "timedOut": r_timeout, "killed": r_killed,
                "errors": 0 if r_code == 0 else 1, "warnings": sum(1 for p in problems if p["severity"] == "warning"),
            })
        finally:
            if job_dir and job_dir.exists():
                shutil.rmtree(job_dir, ignore_errors=True)
            if temp_unsaved_dir and temp_unsaved_dir.exists():
                shutil.rmtree(temp_unsaved_dir, ignore_errors=True)

    def _handle_shell_stream(self, body: Dict[str, Any]) -> None:
        cmd_str = (body.get("command") or "").strip()
        cwd = get_lang_workspace(body.get("lang") or None)
        run_id = uuid.uuid4().hex
        self._begin_sse()
        if not cmd_str:
            send_sse(self, "exit", {"code": 0, "durationMs": 0, "compileMs": 0, "stage": "shell", "timedOut": False, "killed": False})
            return
        env = os.environ.copy()
        env["TERM"] = "xterm-256color"
        send_sse(self, "status", {"stage": "running", "runId": run_id, "command": cmd_str, "interactive": HAS_PTY})
        shell_cmd = ["bash", "-lc", cmd_str] if find_executable(["bash"]) else [os.environ.get("COMSPEC", "cmd.exe"), "/c", cmd_str]
        code, timed_out, killed, duration_ms = stream_subprocess(
            self, run_id, shell_cmd, cwd, "", env, timeout_sec=120.0, interactive_pty=True
        )
        send_sse(self, "exit", {"code": code, "durationMs": duration_ms, "compileMs": 0, "stage": "shell", "timedOut": timed_out, "killed": killed})


def main() -> None:
    parser = argparse.ArgumentParser(description="Master Coding Offline IDE Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    for pat in ("run_*", "unsaved_*"):
        for item in BUILD_DIR.glob(pat):
            shutil.rmtree(item, ignore_errors=True)
    server = ThreadingHTTPServer((args.host, args.port), IDEHandler)
    print(f"Master Coding Offline IDE running at http://{args.host}:{args.port}")
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
