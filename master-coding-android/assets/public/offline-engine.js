/* Master Coding — Standalone Offline Engine (used inside Android APK / file:// without backend server)
 * - Per-language isolated localStorage filesystem (workspace/<lang>/)
 * - Real native JS & TS execution
 * - Real native Android SQLite via MasterCodingAndroid.runSql()
 * - Lightweight offline syntax checker & learning interpreter for C, C++, Python
 * - Structured Wrong-Word / Correct-Word error table matching desktop Master Coding
 */

(function () {
  'use strict';

  const IS_STANDALONE =
    location.protocol === 'file:' ||
    Boolean(window.MasterCodingAndroid) ||
    Boolean(localStorage.getItem('mc_force_offline'));

  const STARTERS = {
    c: {
      'Untitled3.c': `#include <stdio.h>
enum day
{
SUN, MON, TUE, WED, THU, FRI, SAT
};
int main()
{
    enum day today;
    today = THU;
    printf("Today day number is: %d\\n", today);
    return 0;
}
`,
      'Untitled2.c': `#include <stdio.h>

int main()
{
    printf("Hello from Master Coding Offline C!\\n");
    for (int i = 1; i <= 5; i++)
    {
        printf("Line %d\\n", i);
    }
    return 0;
}
`
    },
    cpp: {
      'hello.cpp': `#include <iostream>
using namespace std;

int main()
{
    int a = 15, b = 27;
    cout << "Hello from C++ Offline!" << endl;
    cout << "Sum = " << (a + b) << endl;
    return 0;
}
`
    },
    python: {
      'hello.py': `# Python 3 — Offline Workspace
print("Namaste! Hello from Python Offline")
total = 0
for i in range(1, 11):
    total = total + i
print("Sum of 1..10 =", total)
`
    },
    java: {
      'Main.java': `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from Java Offline!");
        int sum = 0;
        for (int i = 1; i <= 10; i++) sum += i;
        System.out.println("Sum = " + sum);
    }
}
`
    },
    javascript: {
      'app.js': `// JavaScript — Native Offline Runtime
console.log("Hello from JavaScript (Offline)!");
const nums = [12, 5, 29, 8, 41, 17];
const sum = nums.reduce((a, b) => a + b, 0);
console.log("Sum:", sum, "| Avg:", (sum / nums.length).toFixed(2));
`
    },
    html: {
      'index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Offline Web Demo</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, sans-serif; background: #eef4fc; color: #1a2b44; }
    .card { background: #fff; padding: 26px 30px; border-radius: 16px; box-shadow: 0 12px 32px rgba(26,71,138,0.14); text-align: center; }
    h1 { color: #1f5fc2; margin: 0 0 8px; }
    .count { font-size: 3rem; font-weight: 800; color: #1f8a4c; margin: 12px 0; }
    button { padding: 10px 18px; border: 0; border-radius: 8px; margin: 0 4px; font-weight: 700; cursor: pointer; background: #2d73d2; color: #fff; }
    button.reset { background: #dc3545; }
  </style>
</head>
<body>
  <div class="card">
    <h1>HTML + CSS + JS Offline</h1>
    <p>Works 100% offline inside the APK!</p>
    <div class="count" id="num">0</div>
    <button onclick="chg(-1)">- 1</button>
    <button class="reset" onclick="rst()">Reset</button>
    <button onclick="chg(1)">+ 1</button>
  </div>
  <script>
    let n = 0;
    const el = document.getElementById('num');
    function chg(d) { n += d; el.textContent = n; }
    function rst() { n = 0; el.textContent = n; }
  </script>
</body>
</html>
`
    },
    csharp: { 'Program.cs': `using System;\nclass Program {\n    static void Main() {\n        Console.WriteLine("Hello from C#!");\n    }\n}\n` },
    go: { 'main.go': `package main\nimport "fmt"\nfunc main() {\n    fmt.Println("Hello from Go!")\n}\n` },
    rust: { 'main.rs': `fn main() {\n    println!("Hello from Rust!");\n}\n` },
    php: { 'index.php': `<?php\necho "Hello from PHP Offline!\\n";\n$sum = 0;\nfor ($i = 1; $i <= 5; $i++) $sum += $i;\necho "Sum = " . $sum . "\\n";\n?>\n` },
    ruby: { 'app.rb': `puts "Hello from Ruby Offline!"\nputs "Sum = #{(1..5).sum}"\n` },
    kotlin: { 'Main.kt': `fun main() {\n    println("Hello from Kotlin!")\n}\n` },
    typescript: { 'script.ts': `interface App { name: string; offline: boolean; }\nconst app: App = { name: "Master Coding", offline: true };\nconsole.log(app.name, "offline:", app.offline);\n` },
    bash: { 'script.sh': `#!/usr/bin/env bash\necho "Hello from Bash!"\n` },
    matlab: { 'demo.m': `x = 1:5;\ndisp(x.^2);\n` },
    dart: { 'main.dart': `void main() {\n  print('Hello from Dart!');\n}\n` },
    css: { 'style.css': `body { background: #eef4fc; color: #1e293b; font-family: system-ui, sans-serif; }\nh1 { color: #2d73d2; }\n` },
    sql: { 'query.sql': `CREATE TABLE langs (id INTEGER PRIMARY KEY, name TEXT, mode TEXT);\nINSERT INTO langs (name, mode) VALUES\n  ('HTML/JS', 'Native Offline'),\n  ('SQL', 'Native Android SQLite'),\n  ('C', 'Offline Engine / GCC Server'),\n  ('Python', 'Offline Engine / Python Server');\nSELECT * FROM langs;\n` },
    perl: { 'script.pl': `print "Hello from Perl!\\n";\n` },
    json: { 'data.json': `{\n  "app": "Master Coding Offline",\n  "apk": true\n}\n` },
    markdown: { 'README.md': `# Master Coding Offline IDE\n\nEdit unlimited lines, tap any error row to jump straight to that exact line & column, and code anywhere offline!\n` },
  };

  function fsKey(lang) { return `mc_offline_fs_${lang}`; }
  function loadLangFS(lang) {
    try {
      const raw = localStorage.getItem(fsKey(lang));
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    const seed = { ...(STARTERS[lang] || {}) };
    saveLangFS(lang, seed);
    return seed;
  }
  function saveLangFS(lang, obj) {
    try { localStorage.setItem(fsKey(lang), JSON.stringify(obj)); } catch (_) {}
  }

  function detectLang(name) {
    const ext = '.' + (name.split('.').pop() || '').toLowerCase();
    const map = { '.c': 'c', '.h': 'c', '.cpp': 'cpp', '.cc': 'cpp', '.py': 'python', '.java': 'java', '.js': 'javascript', '.html': 'html', '.htm': 'html', '.cs': 'csharp', '.go': 'go', '.rs': 'rust', '.php': 'php', '.rb': 'ruby', '.kt': 'kotlin', '.ts': 'typescript', '.sh': 'bash', '.m': 'matlab', '.dart': 'dart', '.css': 'css', '.sql': 'sql', '.pl': 'perl', '.json': 'json', '.md': 'markdown' };
    return map[ext] || 'plaintext';
  }

  // ---------- Offline Syntax & Error Checker (produces Wrong / Correct table!) ----------
  function checkBraceSyntax(code, lang) {
    const problems = [];
    const lines = code.split('\n');
    const stack = [];
    const needsSemi = new Set(['c', 'cpp', 'java', 'csharp', 'rust', 'php', 'dart']);

    let inBlockComment = false;
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      // Strip block & line comments properly without breaking "http://..." strings!
      let noComment = '';
      let q = null;
      for (let c = 0; c < raw.length; c++) {
        const ch = raw[c], nx = raw[c + 1] || '';
        if (inBlockComment) {
          if (ch === '*' && nx === '/') { inBlockComment = false; c++; }
          continue;
        }
        if (q) {
          noComment += ch;
          if (ch === '\\') { noComment += nx; c++; }
          else if (ch === q) q = null;
          continue;
        }
        if (ch === '"' || ch === "'") { q = ch; noComment += ch; continue; }
        if (ch === '/' && nx === '/') break;
        if (ch === '/' && nx === '*') { inBlockComment = true; c++; continue; }
        noComment += ch;
      }
      const trimmed = noComment.trim();
      const ln = i + 1;

      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('<?') || trimmed.startsWith('?>')) continue;

      // Track brackets/parens/braces ignoring strings
      let inStr = null;
      for (let c = 0; c < noComment.length; c++) {
        const ch = noComment[c];
        if (inStr) {
          if (ch === '\\') { c++; continue; }
          if (ch === inStr) inStr = null;
          continue;
        }
        if (ch === '"' || ch === "'") { inStr = ch; continue; }
        if (ch === '(' || ch === '{' || ch === '[') stack.push({ ch, ln, col: c + 1 });
        else if (ch === ')' || ch === '}' || ch === ']') {
          const want = ch === ')' ? '(' : ch === '}' ? '{' : '[';
          if (!stack.length || stack[stack.length - 1].ch !== want) {
            problems.push({ line: ln, col: c + 1, severity: 'error', wrong: ch, correct: '', message: `unexpected '${ch}' — no matching '${want}'` });
          } else stack.pop();
        }
      }
      if (inStr) {
        problems.push({ line: ln, col: raw.lastIndexOf(inStr) + 1, severity: 'error', wrong: trimmed.slice(-10), correct: trimmed.slice(-10) + inStr, message: `unclosed string literal (${inStr})` });
      }

      // Missing semicolon heuristic (catches `return 0`, `printf(...)`, `x = 5`, `cout << ...` cleanly!)
      if (needsSemi.has(lang)) {
        const skipEnd = /[;{},:]\s*$/.test(trimmed);
        const isCtrl = /^(if|else|elseif|for|while|switch|case|default|do|enum|struct|typedef|class|public|private|protected|namespace|fn|func|using|package|import|else\s+if|catch|finally|try)\b/.test(trimmed);
        const isSimpleStmt = /^(return\b|printf\s*\(|scanf\s*\(|puts\s*\(|cout\b|cin\b|System\.out|Console\.Write|echo\b|break$|continue$|\w+\s*=\s*[^=])/.test(trimmed);
        if (!skipEnd && !isCtrl && isSimpleStmt) {
          const mTok = trimmed.match(/(\S+)\s*$/);
          const wrong = mTok ? mTok[1] : trimmed;
          const col = Math.max(1, raw.lastIndexOf(wrong) + wrong.length);
          problems.push({ line: ln, col: col + 1, severity: 'error', wrong, correct: wrong + ';', message: "expected ';' here at the end of this statement" });
        }
      }
    }

    stack.forEach((op) => {
      const close = op.ch === '(' ? ')' : op.ch === '{' ? '}' : ']';
      problems.push({ line: op.ln, col: op.col, severity: 'error', wrong: op.ch, correct: close, message: `unclosed '${op.ch}' — expected '${close}'` });
    });

    return problems;
  }

  function checkPythonSyntax(code) {
    const problems = [];
    const lines = code.split('\n');
    const stack = [];
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const noC = raw.replace(/#.*$/, '');
      const tr = noC.trim();
      const ln = i + 1;
      if (!tr) continue;

      if (/^(def|class|if|elif|else|for|while|try|except|finally|with)\b/.test(tr) && !tr.endsWith(':') && !tr.endsWith('\\')) {
        const wrong = tr.split(/\s+/).pop();
        problems.push({ line: ln, col: raw.lastIndexOf(wrong) + wrong.length + 1, severity: 'error', wrong, correct: wrong + ':', message: "expected ':' at the end of this header" });
      }
      let inS = null;
      for (let c = 0; c < noC.length; c++) {
        const ch = noC[c];
        if (inS) { if (ch === '\\') { c++; continue; } if (ch === inS) inS = null; continue; }
        if (ch === '"' || ch === "'") { inS = ch; continue; }
        if ('({['.includes(ch)) stack.push({ ch, ln, col: c + 1 });
        else if (')}]'.includes(ch)) {
          const want = ch === ')' ? '(' : ch === '}' ? '{' : '[';
          if (!stack.length || stack[stack.length - 1].ch !== want) {
            problems.push({ line: ln, col: c + 1, severity: 'error', wrong: ch, correct: '', message: `unmatched '${ch}'` });
          } else stack.pop();
        }
      }
    }
    stack.forEach((op) => {
      const cl = op.ch === '(' ? ')' : op.ch === '{' ? '}' : ']';
      problems.push({ line: op.ln, col: op.col, severity: 'error', wrong: op.ch, correct: cl, message: `unclosed '${op.ch}' — expected '${cl}'` });
    });
    return problems;
  }

  // ---------- Upgraded Offline C / C++ Interpreter (functions, recursion, arrays, enums, #define, local #include, if/else if/else, switch, for/while/do-while, break/continue, printf/scanf, cout/cin) ----------
  function inlineLocalHeaders(code, lang, depth = 0, seen = new Set()) {
    if (depth > 4) return code;
    const fs = loadLangFS(lang || 'c');
    return code.replace(/^[ \t]*#include[ \t]+"([^"]+)"[ \t]*$/gm, (full, incPath) => {
      const key = incPath.trim().replace(/^\.\//, '');
      if (seen.has(key)) return '';
      const headerContent = fs[key] || fs[key.split('/').pop()];
      if (typeof headerContent !== 'string') return full;
      seen.add(key);
      return '\n' + inlineLocalHeaders(headerContent, lang, depth + 1, seen) + '\n';
    });
  }

  function runSimpleC(code, stdinText, lang = 'c') {
    const out = [];
    const globalEnv = {};
    const funcs = {};
    const tokensIn = (stdinText || '').trim() ? (stdinText || '').trim().split(/\s+/) : [];
    let inIdx = 0;
    let warnedEmptyStdin = false;

    const CONTROL_BREAK = { __ctrl: 'break' };
    const CONTROL_CONT = { __ctrl: 'continue' };
    const makeReturn = (val) => ({ __ctrl: 'return', val });

    // Inline local project headers (e.g. #include "helper.h") before stripping directives
    const expanded = inlineLocalHeaders(code, lang);
    // Strip comments cleanly (string-safe)
    const clean = stripCLikeComments(expanded);

    // Parse #define constants
    const withoutDefines = clean.replace(/^[ \t]*#define[ \t]+([a-zA-Z_]\w*)[ \t]+(.+)$/gm, (_, name, val) => {
      const v = val.trim();
      try {
        globalEnv[name] = Function(`"use strict"; return (${v});`)();
      } catch (_) {
        globalEnv[name] = v.replace(/^"|"$/g, '');
      }
      return '';
    }).replace(/^[ \t]*#.*$/gm, '');

    // Parse enums
    const srcNoEnums = withoutDefines.replace(/enum\s+(?:\w+\s*)?\{([\s\S]*?)\}\s*(?:[\w\s,]*);/g, (_, body) => {
      let val = 0;
      body.split(',').forEach((part) => {
        const p = part.trim();
        if (!p) return;
        const eq = p.match(/^(\w+)\s*=\s*(-?\d+)$/);
        if (eq) { val = parseInt(eq[2], 10); globalEnv[eq[1]] = val; val++; }
        else { const m = p.match(/^(\w+)/); if (m) { globalEnv[m[1]] = val; val++; } }
      });
      return '';
    }).replace(/^\s*using\s+namespace\s+\w+\s*;/gm, '');

    // Extract top-level functions (including main)
    function parseTopLevel(src) {
      let i = 0;
      while (i < src.length) {
        while (i < src.length && /\s/.test(src[i])) i++;
        if (i >= src.length) break;
        // Function definition: <type> <name>(<params>) { ... }
        const mFn = src.slice(i).match(/^(?:static\s+|inline\s+|const\s+|unsigned\s+|long\s+)*(?:int|void|float|double|char|bool|long|short|string|std::string)\s*\*?\s*([a-zA-Z_]\w*)\s*\(([^)]*)\)\s*\{/);
        if (mFn) {
          const openIdx = i + mFn[0].length - 1;
          const ex = extractBraceBody(src, openIdx);
          const params = mFn[2].trim()
            ? splitTopArgs(mFn[2]).map((p) => {
                const nm = p.replace(/\[[^\]]*\]/g, '').trim().split(/[\s*&]+/).pop();
                return nm;
              }).filter(Boolean)
            : [];
          funcs[mFn[1]] = { params, body: ex.body };
          i = ex.end;
          continue;
        }
        // Global variable declaration
        const semi = src.indexOf(';', i);
        if (semi === -1) break;
        const decl = src.slice(i, semi).trim();
        i = semi + 1;
        if (decl && !decl.startsWith('struct ') && !decl.startsWith('class ') && !decl.startsWith('typedef ')) {
          try { execDeclOrAssign(decl, globalEnv); } catch (_) {}
        }
      }
    }

    const STDLIB = {
      sqrt: Math.sqrt, pow: Math.pow, abs: Math.abs, fabs: Math.abs,
      floor: Math.floor, ceil: Math.ceil, round: Math.round,
      sin: Math.sin, cos: Math.cos, tan: Math.tan, log: Math.log, exp: Math.exp,
      rand: () => Math.floor(Math.random() * 32768),
      strlen: (s) => String(s).length,
      atoi: (s) => parseInt(s, 10) || 0,
      atof: (s) => parseFloat(s) || 0,
      toupper: (c) => (typeof c === 'number' ? String.fromCharCode(c).toUpperCase().charCodeAt(0) : String(c).toUpperCase()),
      tolower: (c) => (typeof c === 'number' ? String.fromCharCode(c).toLowerCase().charCodeAt(0) : String(c).toLowerCase()),
    };

    function formatPrintf(fmt, args) {
      let ai = 0;
      return fmt
        .replace(/%%/g, '\x00PCT\x00')
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '\t')
        .replace(/\\r/g, '\r')
        .replace(/\\"/g, '"')
        .replace(/\\'/g, "'")
        .replace(/%(\d+)?(\.\d+)?(?:ll|l|h)?([diufsxcXo])/g, (_, width, prec, spec) => {
          const v = args[ai++];
          let str = '';
          if (spec === 'd' || spec === 'i') str = String(parseInt(v, 10) || 0);
          else if (spec === 'u') str = String((parseInt(v, 10) || 0) >>> 0);
          else if (spec === 'f') { const p = prec ? parseInt(prec.slice(1), 10) : 6; str = (Number(v) || 0).toFixed(p); }
          else if (spec === 'c') str = typeof v === 'number' ? String.fromCharCode(v) : String(v ?? '').charAt(0);
          else if (spec === 's') str = String(v ?? '');
          else if (spec === 'x') str = (parseInt(v, 10) || 0).toString(16);
          else if (spec === 'X') str = (parseInt(v, 10) || 0).toString(16).toUpperCase();
          else if (spec === 'o') str = (parseInt(v, 10) || 0).toString(8);
          else str = String(v ?? '');
          if (width) { const w = parseInt(width, 10); if (str.length < w) str = ' '.repeat(w - str.length) + str; }
          return str;
        })
        .replace(/\x00PCT\x00/g, '%');
    }

    let steps = 0;
    let callDepth = 0;

    function lookupVar(name, env) {
      if (Object.prototype.hasOwnProperty.call(env, name)) return env[name];
      if (Object.prototype.hasOwnProperty.call(globalEnv, name)) return globalEnv[name];
      return undefined;
    }

    function setVar(name, val, env) {
      if (Object.prototype.hasOwnProperty.call(env, name)) env[name] = val;
      else if (Object.prototype.hasOwnProperty.call(globalEnv, name)) globalEnv[name] = val;
      else env[name] = val;
    }

    function callFunc(name, args) {
      if (STDLIB[name]) return STDLIB[name](...args);
      const fn = funcs[name];
      if (!fn) throw new Error(`Undefined function '${name}'`);
      if (++callDepth > 200) throw new Error('Stack overflow (recursion limit exceeded)');
      try {
        const local = {};
        fn.params.forEach((p, idx) => { local[p] = args[idx] ?? 0; });
        const res = execBlock(fn.body, local);
        if (res && res.__ctrl === 'return') return res.val;
        return 0;
      } finally {
        callDepth--;
      }
    }

    function evalExpr(expr, env) {
      let e = String(expr || '').trim();
      if (!e) return 0;
      // Preserve string literals temporarily so identifier replacement never touches them!
      const strs = [];
      e = e.replace(/"(?:\\.|[^"\\])*"/g, (m) => { const idx = strs.length; strs.push(m); return `\x01STR${idx}\x01`; });
      // Handle char literals
      e = e.replace(/'(\\.|[^'\\])'/g, (_, ch) => {
        if (ch === '\\n') return '10';
        if (ch === '\\t') return '9';
        if (ch === '\\0') return '0';
        return String(ch.charCodeAt(ch.length - 1));
      });
      // Replace C casts like (int)x, (double)x, (float)x safely
      e = e.replace(/\(\s*(?:int|long|short|float|double|char|unsigned)\s*\)\s*/g, '');
      // Handle user/stdlib function calls inside expressions
      const scopeObj = { ...STDLIB };
      Object.keys(funcs).forEach((fnName) => {
        scopeObj[fnName] = (...a) => callFunc(fnName, a);
      });
      const allKeys = new Set([...Object.keys(globalEnv), ...Object.keys(env), ...Object.keys(scopeObj)]);
      const keys = [...allKeys].filter((k) => /^[a-zA-Z_]\w*$/.test(k));
      const vals = keys.map((k) => {
        if (Object.prototype.hasOwnProperty.call(env, k)) return env[k];
        if (Object.prototype.hasOwnProperty.call(globalEnv, k)) return globalEnv[k];
        return scopeObj[k];
      });
      e = e.replace(/\x01STR(\d+)\x01/g, (_, idx) => strs[+idx]);
      try {
        return Function(...keys, `"use strict"; return (${e});`)(...vals);
      } catch (_) {
        return e.replace(/^"|"$/g, '');
      }
    }

    function execDeclOrAssign(s, env) {
      // enum day today;
      if (/^enum\s+\w+\s+\w+$/.test(s)) { env[s.split(/\s+/).pop()] = 0; return true; }
      // Array declaration: int arr[5] = {1,2,3}; or int arr[] = {1,2,3};
      let mArr = s.match(/^(?:int|long|short|float|double|char|bool|string|std::string)\s+(\w+)\s*\[\s*\d*\s*\](?:\s*=\s*\{([\s\S]*)\})?$/);
      if (mArr) {
        env[mArr[1]] = mArr[2] !== undefined ? splitTopArgs(mArr[2]).map((x) => evalExpr(x, env)) : [];
        return true;
      }
      // char str[] = "abc";
      const mCStr = s.match(/^char\s+(\w+)\s*\[\s*\d*\s*\]\s*=\s*"((?:\\.|[^"\\])*)"$/);
      if (mCStr) {
        env[mCStr[1]] = mCStr[2].replace(/\\n/g, '\n').replace(/\\t/g, '\t');
        return true;
      }
      // Typed variable declarations: int a = 1, b = 2;
      const md = s.match(/^(?:const\s+|static\s+|unsigned\s+|signed\s+)*(?:int|long|short|float|double|char|bool|auto|string|std::string)\s+([\s\S]+)$/);
      if (md) {
        splitTopArgs(md[1]).forEach((decl) => {
          const eq = decl.match(/^(\w+)\s*=\s*([\s\S]+)$/);
          if (eq) env[eq[1]] = evalExpr(eq[2], env);
          else { const nm = decl.trim().replace(/^\*/, ''); if (/^\w+$/.test(nm)) env[nm] = 0; }
        });
        return true;
      }
      // Array element assignment: arr[i] = val;
      const mAE = s.match(/^(\w+)\s*\[([^\]]+)\]\s*(\+|-|\*|\/|%)?=\s*([\s\S]+)$/);
      if (mAE) {
        const arr = lookupVar(mAE[1], env) || [];
        const idx = parseInt(evalExpr(mAE[2], env), 10) || 0;
        const val = evalExpr(mAE[4], env);
        if (mAE[3] === '+') arr[idx] = (arr[idx] || 0) + val;
        else if (mAE[3] === '-') arr[idx] = (arr[idx] || 0) - val;
        else if (mAE[3] === '*') arr[idx] = (arr[idx] || 0) * val;
        else if (mAE[3] === '/') arr[idx] = (arr[idx] || 0) / val;
        else if (mAE[3] === '%') arr[idx] = (arr[idx] || 0) % val;
        else arr[idx] = val;
        setVar(mAE[1], arr, env);
        return true;
      }
      // ++ / -- (postfix or prefix)
      const mInc = s.match(/^(?:(\w+)\+\+|\+\+(\w+))$/);
      if (mInc) { const n = mInc[1] || mInc[2]; setVar(n, (Number(lookupVar(n, env)) || 0) + 1, env); return true; }
      const mDec = s.match(/^(?:(\w+)--|--(\w+))$/);
      if (mDec) { const n = mDec[1] || mDec[2]; setVar(n, (Number(lookupVar(n, env)) || 0) - 1, env); return true; }
      // Simple / compound assignment
      const ma = s.match(/^(\w+)\s*(\+|-|\*|\/|%)?=\s*([\s\S]+)$/);
      if (ma) {
        const [, name, op, rhs] = ma;
        const val = evalExpr(rhs, env);
        const cur = Number(lookupVar(name, env)) || 0;
        if (op === '+') setVar(name, cur + Number(val), env);
        else if (op === '-') setVar(name, cur - Number(val), env);
        else if (op === '*') setVar(name, cur * Number(val), env);
        else if (op === '/') setVar(name, cur / Number(val), env);
        else if (op === '%') setVar(name, cur % Number(val), env);
        else setVar(name, val, env);
        return true;
      }
      return false;
    }

    function readBodyOrStmt(src, startIdx) {
      let i = startIdx;
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src[i] === '{') {
        const ex = extractBraceBody(src, i);
        return { body: ex.body, next: ex.end };
      }
      const semi = src.indexOf(';', i);
      if (semi === -1) return { body: src.slice(i), next: src.length };
      return { body: src.slice(i, semi + 1), next: semi + 1 };
    }

    function execStmt(s, env) {
      const t = s.trim();
      if (!t) return null;
      if (t === 'break') return CONTROL_BREAK;
      if (t === 'continue') return CONTROL_CONT;
      if (t === 'return') return makeReturn(0);
      const mRet = t.match(/^return\s+([\s\S]+)$/);
      if (mRet) return makeReturn(evalExpr(mRet[1], env));

      const mp = t.match(/^printf\s*\(([\s\S]*)\)$/);
      if (mp) {
        const args = splitTopArgs(mp[1]);
        const fmtRaw = args.shift() || '""';
        const fmtStr = fmtRaw.replace(/^"|"$/g, '');
        out.push(formatPrintf(fmtStr, args.map((a) => evalExpr(a, env))));
        return null;
      }
      const mputs = t.match(/^puts\s*\(([\s\S]*)\)$/);
      if (mputs) { out.push(String(evalExpr(mputs[1], env)) + '\n'); return null; }
      const ms = t.match(/^scanf\s*\(([\s\S]*)\)$/);
      if (ms) {
        const args = splitTopArgs(ms[1]).slice(1);
        args.forEach((a) => {
          const name = a.replace(/^&/, '').trim();
          if (inIdx >= tokensIn.length && !warnedEmptyStdin) {
            out.push('[Input needed: enter values in the "Input (stdin)" tab & re-run]\n');
            warnedEmptyStdin = true;
          }
          const raw = tokensIn[inIdx++] ?? '0';
          setVar(name, isNaN(Number(raw)) ? raw : Number(raw), env);
        });
        return null;
      }
      const mc = t.match(/^(?:std::)?cout\s*<<\s*([\s\S]+)$/);
      if (mc) {
        // Split on top-level <<
        const parts = [];
        let cur = '', inS = null, d = 0;
        const rhs = mc[1];
        for (let k = 0; k < rhs.length; k++) {
          const ch = rhs[k];
          if (inS) { cur += ch; if (ch === '\\') { cur += rhs[++k] || ''; } else if (ch === inS) inS = null; continue; }
          if (ch === '"' || ch === "'") { inS = ch; cur += ch; continue; }
          if (ch === '(') d++; else if (ch === ')') d--;
          if (ch === '<' && rhs[k + 1] === '<' && d === 0) { parts.push(cur.trim()); cur = ''; k++; continue; }
          cur += ch;
        }
        if (cur.trim()) parts.push(cur.trim());
        parts.forEach((p) => {
          if (p === 'endl' || p === 'std::endl') out.push('\n');
          else if (/^"(?:\\.|[^"\\])*"$/.test(p)) out.push(p.slice(1, -1).replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"'));
          else out.push(String(evalExpr(p, env)));
        });
        return null;
      }
      const mcin = t.match(/^(?:std::)?cin\s*>>\s*([\s\S]+)$/);
      if (mcin) {
        mcin[1].split('>>').forEach((part) => {
          const name = part.trim();
          if (inIdx >= tokensIn.length && !warnedEmptyStdin) {
            out.push('[Input needed: enter values in the "Input (stdin)" tab & re-run]\n');
            warnedEmptyStdin = true;
          }
          const raw = tokensIn[inIdx++] ?? '0';
          setVar(name, isNaN(Number(raw)) ? raw : Number(raw), env);
        });
        return null;
      }
      if (execDeclOrAssign(t, env)) return null;
      // Standalone function call statement (e.g. greet();)
      if (/^[a-zA-Z_]\w*\s*\([\s\S]*\)$/.test(t)) { evalExpr(t, env); return null; }
      return null;
    }

    function execBlock(src, env) {
      let i = 0;
      while (i < src.length) {
        if (++steps > 80000) throw new Error('Loop limit exceeded (safety stop).');
        while (i < src.length && /\s/.test(src[i])) i++;
        if (i >= src.length) break;
        const rest = src.slice(i);

        // for (...) { ... } or single statement
        const mFor = rest.match(/^for\s*\(([^;]*);([^;]*);([^)]*)\)/);
        if (mFor) {
          const bd = readBodyOrStmt(src, i + mFor[0].length);
          i = bd.next;
          if (mFor[1].trim()) execStmt(mFor[1].trim(), env);
          while (evalExpr(mFor[2].trim() || '1', env)) {
            const res = execBlock(bd.body, env);
            if (res && res.__ctrl === 'break') break;
            if (res && res.__ctrl === 'return') return res;
            if (mFor[3].trim()) splitTopArgs(mFor[3]).forEach((u) => execStmt(u.trim(), env));
            if (++steps > 80000) throw new Error('Loop limit exceeded.');
          }
          continue;
        }
        // do { ... } while (cond);
        const mDo = rest.match(/^do\b/);
        if (mDo && /^do[\s{]/.test(rest)) {
          const bd = readBodyOrStmt(src, i + 2);
          const mTail = src.slice(bd.next).match(/^\s*while\s*\(([^)]*)\)\s*;?/);
          i = bd.next + (mTail ? mTail[0].length : 0);
          do {
            const res = execBlock(bd.body, env);
            if (res && res.__ctrl === 'break') break;
            if (res && res.__ctrl === 'return') return res;
            if (++steps > 80000) throw new Error('Loop limit exceeded.');
          } while (mTail && evalExpr(mTail[1], env));
          continue;
        }
        // while (...) { ... } or single statement
        const mWhile = rest.match(/^while\s*\(([^)]*)\)/);
        if (mWhile) {
          const bd = readBodyOrStmt(src, i + mWhile[0].length);
          i = bd.next;
          while (evalExpr(mWhile[1], env)) {
            const res = execBlock(bd.body, env);
            if (res && res.__ctrl === 'break') break;
            if (res && res.__ctrl === 'return') return res;
            if (++steps > 80000) throw new Error('Loop limit exceeded.');
          }
          continue;
        }
        // switch (expr) { case x: ... break; default: ... }
        const mSw = rest.match(/^switch\s*\(([^)]*)\)\s*\{/);
        if (mSw) {
          const ex = extractBraceBody(src, i + mSw[0].length - 1);
          i = ex.end;
          const target = evalExpr(mSw[1], env);
          const swBody = ex.body;
          const cases = [];
          const re = /\b(?:case\s+([^:]+)|default)\s*:/g;
          let cm;
          while ((cm = re.exec(swBody)) !== null) {
            cases.push({ isDefault: cm[1] === undefined, expr: cm[1], pos: re.lastIndex, head: cm.index });
          }
          let startIdx = -1;
          for (const c of cases) {
            if (!c.isDefault && evalExpr(c.expr, env) == target) { startIdx = c.pos; break; }
          }
          if (startIdx === -1) {
            const def = cases.find((c) => c.isDefault);
            if (def) startIdx = def.pos;
          }
          if (startIdx !== -1) {
            const strippedSw = swBody.slice(startIdx).replace(/\b(?:case\s+[^:]+|default)\s*:/g, '');
            const res = execBlock(strippedSw, env);
            if (res && res.__ctrl === 'return') return res;
          }
          continue;
        }
        // if / else if / else chain
        const mIf = rest.match(/^if\s*\(([^)]*)\)/);
        if (mIf) {
          let curPos = i + mIf[0].length;
          let matched = false;
          let cond = mIf[1];
          while (true) {
            const bd = readBodyOrStmt(src, curPos);
            curPos = bd.next;
            if (!matched && evalExpr(cond, env)) {
              matched = true;
              const res = execBlock(bd.body, env);
              if (res && res.__ctrl) { i = curPos; while (true) { const mE = src.slice(i).match(/^\s*else(?:\s+if\s*\([^)]*\))?/); if (!mE) break; i = readBodyOrStmt(src, i + mE[0].length).next; } return res; }
            }
            const mElseIf = src.slice(curPos).match(/^\s*else\s+if\s*\(([^)]*)\)/);
            if (mElseIf) { curPos += mElseIf[0].length; cond = mElseIf[1]; continue; }
            const mElse = src.slice(curPos).match(/^\s*else\b/);
            if (mElse && /^\s*else[\s{]/.test(src.slice(curPos))) {
              const bdE = readBodyOrStmt(src, curPos + mElse[0].length);
              curPos = bdE.next;
              if (!matched) {
                const res = execBlock(bdE.body, env);
                if (res && res.__ctrl) { i = curPos; return res; }
              }
            }
            break;
          }
          i = curPos;
          continue;
        }

        const semi = src.indexOf(';', i);
        if (semi === -1) break;
        const res = execStmt(src.slice(i, semi).trim(), env);
        i = semi + 1;
        if (res && res.__ctrl) return res;
      }
      return null;
    }

    parseTopLevel(srcNoEnums);
    if (!funcs.main) throw new Error('No main() function found.');
    callFunc('main', []);
    return out.join('');
  }

  // ---------- Upgraded Offline Python 3 Interpreter (def/recursion, if/elif/else, for/while, break/continue, lists, f-strings, builtins) ----------
  function runSimplePython(code, stdinText) {
    const out = [];
    const inLines = (stdinText || '').split('\n');
    let inIdx = 0;
    let warnedEmptyIn = false;
    const BREAK = { __ctrl: 'break' };
    const CONT = { __ctrl: 'continue' };
    const RET = (val) => ({ __ctrl: 'return', val });

    const builtins = {
      abs: Math.abs, round: Math.round, max: Math.max, min: Math.min,
      len: (x) => (x != null && typeof x.length === 'number' ? x.length : Object.keys(x || {}).length),
      sum: (arr) => (Array.isArray(arr) ? arr.reduce((a, b) => a + Number(b), 0) : 0),
      int: (x) => parseInt(x, 10) || 0,
      float: (x) => parseFloat(x) || 0,
      str: (x) => (Array.isArray(x) ? '[' + x.join(', ') + ']' : String(x)),
      bool: (x) => Boolean(x),
      ord: (c) => String(c).charCodeAt(0),
      chr: (n) => String.fromCharCode(Number(n) || 0),
      pow: Math.pow,
      list: (x) => Array.from(x || []),
      sorted: (arr) => [...arr].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
      reversed: (arr) => [...arr].reverse(),
      range: (a, b, step = 1) => {
        const res = [];
        const [st, en] = b === undefined ? [0, a] : [a, b];
        for (let k = st; step > 0 ? k < en : k > en; k += step) res.push(k);
        return res;
      },
      enumerate: (arr) => Array.from(arr || []).map((v, idx) => [idx, v]),
      input: (p = '') => {
        if (p) out.push(String(p));
        if (inIdx >= inLines.length && !warnedEmptyIn && !(stdinText || '').trim()) {
          out.push('[Input needed: enter values in the "Input (stdin)" tab & re-run]\n');
          warnedEmptyIn = true;
        }
        return inLines[inIdx++] ?? '';
      },
    };
    const globals = {};
    const pyFuncs = {};
    const lines = code.split('\n');
    let steps = 0;
    let callDepth = 0;

    function stripPyComment(raw) {
      let q = null;
      for (let i = 0; i < raw.length; i++) {
        const ch = raw[i];
        if (q) { if (ch === '\\') { i++; continue; } if (ch === q) q = null; continue; }
        if (ch === '"' || ch === "'") { q = ch; continue; }
        if (ch === '#') return raw.slice(0, i);
      }
      return raw;
    }

    function evalPy(expr, env) {
      let e = String(expr || '').trim();
      e = e.replace(/\bf(["'])((?:\\.|(?!\1).)*)\1/g, (_, q, body) => '`' + body.replace(/\{([^}]+)\}/g, '${$1}') + '`');
      e = e.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null');
      e = e.replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\s+/g, '!');
      e = e.replace(/(\b\w+\b|\))\s*\*\*\s*(\b\w+\b|\()/g, 'Math.pow($1,$2)');
      e = e.replace(/\/\//g, '/**/'); // avoid breaking comment — handled cleanly below
      if (e.includes('/**/')) {
        e = e.replace(/([\w.)]+)\s*\/\*\*\/\s*([\w.(]+)/g, 'Math.floor($1/$2)');
      }
      const merged = { ...builtins, ...globals, ...env };
      Object.keys(pyFuncs).forEach((name) => {
        merged[name] = (...a) => callPyFunc(name, a);
      });
      const keys = Object.keys(merged).filter((k) => /^[a-zA-Z_]\w*$/.test(k));
      const vals = keys.map((k) => merged[k]);
      return Function(...keys, `"use strict"; return (${e});`)(...vals);
    }

    function callPyFunc(name, args) {
      const fn = pyFuncs[name];
      if (++callDepth > 200) throw new Error('RecursionError: maximum recursion depth exceeded');
      try {
        const local = {};
        fn.params.forEach((p, idx) => { local[p] = args[idx]; });
        const res = execLines(fn.start, fn.end, fn.indent, local);
        if (res && res.__ctrl === 'return') return res.val;
        return null;
      } finally {
        callDepth--;
      }
    }

    function findBlockEnd(fromIdx, parentIndent) {
      let k = fromIdx;
      while (k < lines.length) {
        const tr = stripPyComment(lines[k]).trim();
        if (!tr) { k++; continue; }
        const ind = lines[k].match(/^\s*/)[0].length;
        if (ind <= parentIndent) break;
        k++;
      }
      return k;
    }

    function execLines(startIdx, endIdx, minIndent, env) {
      let i = startIdx;
      while (i < endIdx) {
        if (++steps > 80000) throw new Error('Loop limit exceeded (safety stop)');
        const raw = lines[i];
        const tr = stripPyComment(raw).trim();
        if (!tr) { i++; continue; }
        const indent = raw.match(/^\s*/)[0].length;
        if (indent < minIndent) break;

        if (tr === 'pass' || tr.startsWith('import ') || tr.startsWith('from ')) { i++; continue; }
        if (tr === 'break') return BREAK;
        if (tr === 'continue') return CONT;
        if (tr === 'return') return RET(null);
        const mRet = tr.match(/^return\s+([\s\S]+)$/);
        if (mRet) return RET(evalPy(mRet[1], env));

        // def name(params):
        const mDef = tr.match(/^def\s+(\w+)\s*\(([^)]*)\)\s*:$/);
        if (mDef) {
          const bEnd = findBlockEnd(i + 1, indent);
          const params = mDef[2].trim() ? splitTopArgs(mDef[2]).map((p) => p.split('=')[0].trim()) : [];
          pyFuncs[mDef[1]] = { params, start: i + 1, end: bEnd, indent: indent + 1 };
          i = bEnd;
          continue;
        }
        // for x in expr:
        const mFor = tr.match(/^for\s+(\w+)\s+in\s+([\s\S]+):$/);
        if (mFor) {
          const bEnd = findBlockEnd(i + 1, indent);
          const seq = evalPy(mFor[2], env);
          for (const item of seq) {
            env[mFor[1]] = item;
            const res = execLines(i + 1, bEnd, indent + 1, env);
            if (res && res.__ctrl === 'break') break;
            if (res && res.__ctrl === 'return') return res;
            if (++steps > 80000) throw new Error('Loop limit exceeded');
          }
          i = bEnd;
          continue;
        }
        // while cond:
        const mW = tr.match(/^while\s+([\s\S]+):$/);
        if (mW) {
          const bEnd = findBlockEnd(i + 1, indent);
          while (evalPy(mW[1], env)) {
            const res = execLines(i + 1, bEnd, indent + 1, env);
            if (res && res.__ctrl === 'break') break;
            if (res && res.__ctrl === 'return') return res;
            if (++steps > 80000) throw new Error('Loop limit exceeded');
          }
          i = bEnd;
          continue;
        }
        // if / elif / else chain
        const mIf = tr.match(/^if\s+([\s\S]+):$/);
        if (mIf) {
          let curI = i;
          let matched = false;
          let cond = mIf[1];
          while (curI < endIdx) {
            const bEnd = findBlockEnd(curI + 1, indent);
            if (!matched && evalPy(cond, env)) {
              matched = true;
              const res = execLines(curI + 1, bEnd, indent + 1, env);
              if (res && res.__ctrl) {
                curI = bEnd;
                while (curI < endIdx) {
                  const nxTr = stripPyComment(lines[curI]).trim();
                  const nxInd = lines[curI].match(/^\s*/)[0].length;
                  if (nxInd === indent && /^(elif\s+[\s\S]+:|else:)$/.test(nxTr)) curI = findBlockEnd(curI + 1, indent);
                  else if (!nxTr) curI++;
                  else break;
                }
                return res;
              }
            }
            curI = bEnd;
            while (curI < endIdx && !stripPyComment(lines[curI]).trim()) curI++;
            if (curI >= endIdx) break;
            const nxTr = stripPyComment(lines[curI]).trim();
            const nxInd = lines[curI].match(/^\s*/)[0].length;
            if (nxInd !== indent) break;
            const mElif = nxTr.match(/^elif\s+([\s\S]+):$/);
            if (mElif) { cond = mElif[1]; continue; }
            if (nxTr === 'else:') {
              const eEnd = findBlockEnd(curI + 1, indent);
              if (!matched) {
                const res = execLines(curI + 1, eEnd, indent + 1, env);
                if (res && res.__ctrl) return res;
              }
              curI = eEnd;
            }
            break;
          }
          i = curI;
          continue;
        }
        // print(...)
        const mPr = tr.match(/^print\s*\(([\s\S]*)\)$/);
        if (mPr) {
          const inside = mPr[1].trim();
          if (!inside) out.push('\n');
          else {
            const args = splitTopArgs(inside);
            let endChar = '\n', sepChar = ' ';
            const valsOut = [];
            args.forEach((a) => {
              const kwEnd = a.match(/^end\s*=\s*([\s\S]+)$/);
              const kwSep = a.match(/^sep\s*=\s*([\s\S]+)$/);
              if (kwEnd) endChar = String(evalPy(kwEnd[1], env));
              else if (kwSep) sepChar = String(evalPy(kwSep[1], env));
              else valsOut.push(builtins.str(evalPy(a, env)));
            });
            out.push(valsOut.join(sepChar) + endChar);
          }
          i++; continue;
        }
        // Compound assignment: x += 1
        const mCA = tr.match(/^(\w+)\s*(\+|-|\*|\/|%)=\s*([\s\S]+)$/);
        if (mCA) {
          const rhs = evalPy(mCA[3], env);
          const cur = env[mCA[1]] ?? globals[mCA[1]] ?? 0;
          if (mCA[2] === '+') env[mCA[1]] = cur + rhs;
          else if (mCA[2] === '-') env[mCA[1]] = cur - rhs;
          else if (mCA[2] === '*') env[mCA[1]] = cur * rhs;
          else if (mCA[2] === '/') env[mCA[1]] = cur / rhs;
          else if (mCA[2] === '%') env[mCA[1]] = cur % rhs;
          i++; continue;
        }
        // Assignment: x = expr
        const ma = tr.match(/^(\w+)\s*=\s*([\s\S]+)$/);
        if (ma) { env[ma[1]] = evalPy(ma[2], env); i++; continue; }
        // Expression statement (e.g. function call)
        try { evalPy(tr, env); } catch (_) {}
        i++;
      }
      return null;
    }

    execLines(0, lines.length, 0, globals);
    return out.join('');
  }

  // ---------- Native JavaScript / TypeScript Runner ----------
  function runJs(code, stripTypes) {
    const out = [];
    let src = code;
    if (stripTypes) {
      src = src
        .replace(/^\s*interface\s+\w+\s*\{[\s\S]*?\}\s*$/gm, '')
        .replace(/:\s*(?:string|number|boolean|any|void|unknown|[A-Z]\w*(?:\[\])?)/g, '');
    }
    const fakeConsole = {
      log: (...a) => out.push(a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ') + '\n'),
      error: (...a) => out.push('[ERR] ' + a.map(String).join(' ') + '\n'),
      warn: (...a) => out.push('[WARN] ' + a.map(String).join(' ') + '\n'),
    };
    const fn = new Function('console', src);
    fn(fakeConsole);
    return out.join('');
  }

  // ---------- Unified Built-in Offline Script / Multi-Language Interpreters (core syntax, real evaluation) ----------
  function splitTopArgs(str) {
    const res = [];
    let cur = '', d = 0, inS = null;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (inS) { cur += ch; if (ch === '\\') { cur += str[++i] || ''; } else if (ch === inS) inS = null; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { inS = ch; cur += ch; continue; }
      if (ch === '(' || ch === '[' || ch === '{') d++;
      else if (ch === ')' || ch === ']' || ch === '}') d--;
      if (ch === ',' && d === 0) { res.push(cur.trim()); cur = ''; } else cur += ch;
    }
    if (cur.trim()) res.push(cur.trim());
    return res;
  }

  function unquote(s) {
    const t = String(s || '').trim();
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
      return t.slice(1, -1).replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"').replace(/\\'/g, "'");
    }
    return null;
  }

  function evalWithEnv(expr, env) {
    let e = String(expr || '').trim();
    if (!e) return '';
    // Handle PHP / Perl string concatenation "." only outside numbers & strings
    const keys = Object.keys(env).filter((k) => /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k));
    const vals = keys.map((k) => env[k]);
    return Function(...keys, `"use strict"; return (${e});`)(...vals);
  }

  function interpStr(tpl, env, mode) {
    let s = tpl.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"');
    if (mode === 'dollar') {
      s = s.replace(/\$\{([^}]+)\}/g, (_, ex) => { try { return String(evalWithEnv(ex, env)); } catch (_) { return ''; } });
      s = s.replace(/\$([a-zA-Z_]\w*)/g, (_, v) => (v in env ? String(env[v]) : ''));
    } else if (mode === 'hash') {
      s = s.replace(/#\{([^}]+)\}/g, (_, ex) => {
        const rangeSum = ex.trim().match(/^\((-?\d+)\.\.(-?\d+)\)\.sum$/);
        if (rangeSum) {
          let sum = 0; for (let k = +rangeSum[1]; k <= +rangeSum[2]; k++) sum += k; return String(sum);
        }
        try { return String(evalWithEnv(ex, env)); } catch (_) { return ''; }
      });
    } else if (mode === 'cs') {
      s = s.replace(/\{([^}]+)\}/g, (_, ex) => { try { return String(evalWithEnv(ex, env)); } catch (_) { return ''; } });
    }
    return s;
  }

  function extractBraceBody(src, openIdx) {
    let d = 1, j = openIdx + 1, inS = null;
    while (j < src.length && d > 0) {
      const ch = src[j];
      if (inS) { if (ch === '\\') { j += 2; continue; } if (ch === inS) inS = null; j++; continue; }
      if (ch === '"' || ch === "'") { inS = ch; j++; continue; }
      if (ch === '{') d++;
      else if (ch === '}') d--;
      j++;
    }
    return { body: src.slice(openIdx + 1, j - 1), end: j };
  }

  function stripCLikeComments(src) {
    let out = '', inBlock = false, inS = null;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i], nx = src[i + 1] || '';
      if (inBlock) { if (ch === '*' && nx === '/') { inBlock = false; i++; } continue; }
      if (inS) { out += ch; if (ch === '\\') { out += nx; i++; } else if (ch === inS) inS = null; continue; }
      if (ch === '"' || ch === "'") { inS = ch; out += ch; continue; }
      if (ch === '/' && nx === '/') { while (i < src.length && src[i] !== '\n') i++; out += '\n'; continue; }
      if (ch === '/' && nx === '*') { inBlock = true; i++; continue; }
      out += ch;
    }
    return out;
  }

  // Generic offline interpreter for Java, C#, Go, Rust, Kotlin, Dart, PHP
  function runBraceLang(lang, code) {
    const out = [];
    const env = {};
    let clean = stripCLikeComments(code);
    if (lang === 'php') clean = clean.replace(/<\?php|\?>/g, '');

    // Locate entry main() block for compiled brace languages
    let entryBody = clean;
    if (lang === 'java') {
      const m = clean.match(/static\s+void\s+main\s*\([^)]*\)\s*\{/);
      if (m) entryBody = extractBraceBody(clean, m.index + m[0].length - 1).body;
    } else if (lang === 'csharp') {
      const m = clean.match(/static\s+(?:void|int|Task)\s+Main\s*\([^)]*\)\s*\{/);
      if (m) entryBody = extractBraceBody(clean, m.index + m[0].length - 1).body;
    } else if (lang === 'go') {
      const m = clean.match(/func\s+main\s*\([^)]*\)\s*\{/);
      if (m) entryBody = extractBraceBody(clean, m.index + m[0].length - 1).body;
    } else if (lang === 'rust') {
      const m = clean.match(/fn\s+main\s*\([^)]*\)\s*\{/);
      if (m) entryBody = extractBraceBody(clean, m.index + m[0].length - 1).body;
    } else if (lang === 'kotlin') {
      const m = clean.match(/fun\s+main\s*\([^)]*\)\s*\{/);
      if (m) entryBody = extractBraceBody(clean, m.index + m[0].length - 1).body;
    } else if (lang === 'dart') {
      const m = clean.match(/(?:void|Future<void>)\s+main\s*\([^)]*\)\s*\{/);
      if (m) entryBody = extractBraceBody(clean, m.index + m[0].length - 1).body;
    }

    let steps = 0;
    const isLineLang = lang === 'go' || lang === 'kotlin';

    function evalExpr(raw) {
      let e = String(raw || '').trim();
      if (!e) return '';
      if (lang === 'php') {
        // Convert PHP string concat '.' carefully by splitting on top-level ' . '
        const parts = [];
        let cur = '', inS = null;
        for (let i = 0; i < e.length; i++) {
          const ch = e[i];
          if (inS) { cur += ch; if (ch === '\\') { cur += e[++i] || ''; } else if (ch === inS) inS = null; continue; }
          if (ch === '"' || ch === "'") { inS = ch; cur += ch; continue; }
          if (ch === '.' && (e[i - 1] === ' ' || e[i + 1] === ' ')) { parts.push(cur.trim()); cur = ''; continue; }
          cur += ch;
        }
        parts.push(cur.trim());
        if (parts.length > 1) return parts.map((p) => String(evalExpr(p))).join('');
      }
      if (lang === 'csharp' && e.startsWith('$"') && e.endsWith('"')) return interpStr(e.slice(2, -1), env, 'cs');
      if (e.startsWith('"') && e.endsWith('"')) {
        const inner = e.slice(1, -1);
        if (lang === 'kotlin' || lang === 'dart' || lang === 'php') return interpStr(inner, env, 'dollar');
        return inner.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"');
      }
      if (e.startsWith("'") && e.endsWith("'")) {
        const inner = e.slice(1, -1);
        if (lang === 'dart') return interpStr(inner, env, 'dollar');
        return inner.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
      }
      e = e.replace(/\btrue\b/gi, 'true').replace(/\bfalse\b/gi, 'false');
      return evalWithEnv(e, env);
    }

    function runStmt(raw) {
      let s = raw.trim().replace(/;+$/, '').trim();
      if (!s || s.startsWith('import ') || s.startsWith('package ') || s.startsWith('using ')) return;

      // Print statements across languages
      let m = null;
      if (lang === 'java' && (m = s.match(/^System\.out\.(println|print)\s*\(([\s\S]*)\)$/))) {
        const val = m[2].trim() ? String(evalExpr(m[2])) : '';
        out.push(val + (m[1] === 'println' ? '\n' : '')); return;
      }
      if (lang === 'csharp' && (m = s.match(/^Console\.(WriteLine|Write)\s*\(([\s\S]*)\)$/))) {
        const val = m[2].trim() ? String(evalExpr(m[2])) : '';
        out.push(val + (m[1] === 'WriteLine' ? '\n' : '')); return;
      }
      if (lang === 'go' && (m = s.match(/^fmt\.(Println|Print|Printf)\s*\(([\s\S]*)\)$/))) {
        const args = splitTopArgs(m[2]);
        if (m[1] === 'Printf') {
          let fmt = String(evalExpr(args.shift() || '""'));
          let ai = 0;
          fmt = fmt.replace(/%[dvfs]/g, () => String(evalExpr(args[ai++] || '""')));
          out.push(fmt);
        } else {
          out.push(args.map((a) => String(evalExpr(a))).join(m[1] === 'Println' ? ' ' : '') + (m[1] === 'Println' ? '\n' : ''));
        }
        return;
      }
      if (lang === 'rust' && (m = s.match(/^(println|print)!\s*\(([\s\S]*)\)$/))) {
        const args = splitTopArgs(m[2]);
        let fmt = String(evalExpr(args.shift() || '""'));
        let ai = 0;
        fmt = fmt.replace(/\{[^}]*\}/g, () => String(evalExpr(args[ai++] || '""')));
        out.push(fmt + (m[1] === 'println' ? '\n' : '')); return;
      }
      if ((lang === 'kotlin') && (m = s.match(/^(println|print)\s*\(([\s\S]*)\)$/))) {
        const val = m[2].trim() ? String(evalExpr(m[2])) : '';
        out.push(val + (m[1] === 'println' ? '\n' : '')); return;
      }
      if (lang === 'dart' && (m = s.match(/^print\s*\(([\s\S]*)\)$/))) {
        out.push(String(evalExpr(m[1])) + '\n'); return;
      }
      if (lang === 'php' && (m = s.match(/^(?:echo|print)\s+([\s\S]+)$/))) {
        out.push(String(evalExpr(m[1]))); return;
      }

      // Variable declarations
      if (lang === 'go' && (m = s.match(/^([a-zA-Z_]\w*)\s*:=\s*([\s\S]+)$/))) { env[m[1]] = evalExpr(m[2]); return; }
      if (lang === 'go' && (m = s.match(/^var\s+([a-zA-Z_]\w*)(?:\s+\w+)?\s*=\s*([\s\S]+)$/))) { env[m[1]] = evalExpr(m[2]); return; }
      if (lang === 'rust' && (m = s.match(/^let\s+(?:mut\s+)?([a-zA-Z_]\w*)(?:\s*:\s*[\w&<>]+)?\s*=\s*([\s\S]+)$/))) { env[m[1]] = evalExpr(m[2]); return; }
      if (lang === 'kotlin' && (m = s.match(/^(?:val|var)\s+([a-zA-Z_]\w*)(?:\s*:\s*\w+)?\s*=\s*([\s\S]+)$/))) { env[m[1]] = evalExpr(m[2]); return; }
      if (lang === 'dart' && (m = s.match(/^(?:var|final|const|int|double|String|bool)\s+([a-zA-Z_]\w*)\s*=\s*([\s\S]+)$/))) { env[m[1]] = evalExpr(m[2]); return; }
      if ((lang === 'java' || lang === 'csharp') && (m = s.match(/^(?:int|long|double|float|String|string|boolean|bool|var)\s+([a-zA-Z_]\w*)\s*=\s*([\s\S]+)$/))) { env[m[1]] = evalExpr(m[2]); return; }
      if (lang === 'php' && (m = s.match(/^(\$[a-zA-Z_]\w*)\s*(\+|-|\*|\/|\.)?=\s*([\s\S]+)$/))) {
        const val = evalExpr(m[3]);
        if (m[2] === '+') env[m[1]] = Number(env[m[1]] || 0) + Number(val);
        else if (m[2] === '-') env[m[1]] = Number(env[m[1]] || 0) - Number(val);
        else if (m[2] === '*') env[m[1]] = Number(env[m[1]] || 0) * Number(val);
        else if (m[2] === '/') env[m[1]] = Number(env[m[1]] || 0) / Number(val);
        else if (m[2] === '.') env[m[1]] = String(env[m[1]] || '') + String(val);
        else env[m[1]] = val;
        return;
      }

      // ++ / --
      if ((m = s.match(/^(\$?[a-zA-Z_]\w*)\+\+$/))) { env[m[1]] = Number(env[m[1]] || 0) + 1; return; }
      if ((m = s.match(/^(\$?[a-zA-Z_]\w*)--$/))) { env[m[1]] = Number(env[m[1]] || 0) - 1; return; }
      // Assignment / compound assignment
      if ((m = s.match(/^(\$?[a-zA-Z_]\w*)\s*(\+|-|\*|\/)?=\s*([\s\S]+)$/))) {
        const val = evalExpr(m[3]);
        if (m[2] === '+') env[m[1]] = (typeof val === 'string' || typeof env[m[1]] === 'string') ? String(env[m[1]] || '') + String(val) : Number(env[m[1]] || 0) + Number(val);
        else if (m[2] === '-') env[m[1]] = Number(env[m[1]] || 0) - Number(val);
        else if (m[2] === '*') env[m[1]] = Number(env[m[1]] || 0) * Number(val);
        else if (m[2] === '/') env[m[1]] = Number(env[m[1]] || 0) / Number(val);
        else env[m[1]] = val;
      }
    }

    function runBlock(src) {
      let i = 0;
      while (i < src.length) {
        if (++steps > 40000) throw new Error('Loop limit exceeded (safety stop).');
        while (i < src.length && /\s/.test(src[i])) i++;
        if (i >= src.length) break;
        const rest = src.slice(i);

        // C-style for (init; cond; inc) { ... } OR single statement
        let mFor = rest.match(/^for\s*\(([^;]*);([^;]*);([^)]*)\)\s*/);
        if (mFor) {
          i += mFor[0].length;
          let body = '';
          if (src[i] === '{') { const ex = extractBraceBody(src, i); body = ex.body; i = ex.end; }
          else { const semi = src.indexOf(';', i); body = src.slice(i, semi === -1 ? src.length : semi + 1); i = semi === -1 ? src.length : semi + 1; }
          if (mFor[1].trim()) runStmt(mFor[1]);
          while (evalExpr(mFor[2].trim() || 'true')) {
            runBlock(body);
            if (mFor[3].trim()) runStmt(mFor[3]);
            if (++steps > 40000) throw new Error('Loop limit exceeded.');
          }
          continue;
        }
        // Go for init; cond; inc { ... }
        if (lang === 'go' && (mFor = rest.match(/^for\s+([^;{]*);([^;{]*);([^{]*)\{/))) {
          const ex = extractBraceBody(src, i + mFor[0].length - 1); i = ex.end;
          if (mFor[1].trim()) runStmt(mFor[1]);
          while (evalExpr(mFor[2].trim() || 'true')) {
            runBlock(ex.body);
            if (mFor[3].trim()) runStmt(mFor[3]);
            if (++steps > 40000) throw new Error('Loop limit exceeded.');
          }
          continue;
        }
        // Rust / Kotlin range loop: for i in a..b / a..=b
        if ((lang === 'rust' || lang === 'kotlin') && (mFor = rest.match(/^for\s*\(?\s*(\w+)\s+in\s+(-?\d+)\.\.(=)?(-?\d+)\s*\)?\s*\{/))) {
          const ex = extractBraceBody(src, i + mFor[0].length - 1); i = ex.end;
          const endVal = +mFor[4] + (mFor[3] === '=' || lang === 'kotlin' ? 1 : 0);
          for (let v = +mFor[2]; v < endVal; v++) { env[mFor[1]] = v; runBlock(ex.body); }
          continue;
        }
        // while (cond) { ... }
        const mW = rest.match(/^while\s*\(?([^{)]+)\)?\s*\{/);
        if (mW) {
          const ex = extractBraceBody(src, i + mW[0].length - 1); i = ex.end;
          while (evalExpr(mW[1])) { runBlock(ex.body); if (++steps > 40000) throw new Error('Loop limit exceeded.'); }
          continue;
        }
        // if (...) { ... } else { ... }
        const mIf = rest.match(/^if\s*\(?([^{)]+)\)?\s*\{/);
        if (mIf) {
          const ex = extractBraceBody(src, i + mIf[0].length - 1); i = ex.end;
          let elseBody = '';
          const mElse = src.slice(i).match(/^\s*else\s*\{/);
          if (mElse) {
            const ex2 = extractBraceBody(src, i + mElse[0].length - 1); elseBody = ex2.body; i = ex2.end;
          }
          if (evalExpr(mIf[1])) runBlock(ex.body);
          else if (elseBody) runBlock(elseBody);
          continue;
        }

        // Single statement terminated by ; or newline (for Go/Kotlin)
        const nextSemi = src.indexOf(';', i);
        const nextNl = src.indexOf('\n', i);
        const cut = isLineLang
          ? (nextNl === -1 ? src.length : (nextSemi !== -1 && nextSemi < nextNl ? nextSemi : nextNl))
          : (nextSemi === -1 ? (nextNl === -1 ? src.length : nextNl) : nextSemi);
        const stmt = src.slice(i, cut).trim();
        i = cut + 1;
        if (stmt) runStmt(stmt);
      }
    }

    runBlock(entryBody);
    return out.join('');
  }

  function runRubyOffline(code) {
    const out = [];
    const env = {};
    const lines = code.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const tr = lines[i].replace(/#(?![{]).*$/, '').trim();
      if (!tr) continue;
      let m = tr.match(/^(puts|print)\s+([\s\S]+)$/);
      if (m) {
        const arg = m[2].trim();
        let val = '';
        if (arg.startsWith('"') && arg.endsWith('"')) val = interpStr(arg.slice(1, -1), env, 'hash');
        else if (arg.startsWith("'") && arg.endsWith("'")) val = arg.slice(1, -1);
        else {
          const rs = arg.match(/^\((-?\d+)\.\.(-?\d+)\)\.sum$/);
          if (rs) { let sum = 0; for (let k = +rs[1]; k <= +rs[2]; k++) sum += k; val = String(sum); }
          else val = String(evalWithEnv(arg, env));
        }
        out.push(val + (m[1] === 'puts' ? '\n' : ''));
        continue;
      }
      if ((m = tr.match(/^([a-zA-Z_]\w*)\s*=\s*([\s\S]+)$/))) {
        env[m[1]] = evalWithEnv(m[2], env);
      }
    }
    return out.join('');
  }

  function runBashOffline(code) {
    const out = [];
    const env = {};
    const lines = code.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const tr = lines[i].trim();
      if (!tr || tr.startsWith('#')) continue;
      let m = tr.match(/^echo\s+([\s\S]+)$/);
      if (m) {
        let s = m[1].trim();
        if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
          const isSingle = s.startsWith("'");
          s = s.slice(1, -1);
          if (!isSingle) {
            s = s.replace(/\$\(\(([^)]+)\)\)/g, (_, ex) => String(evalWithEnv(ex, env)));
            s = interpStr(s, env, 'dollar');
          }
        } else {
          s = s.replace(/\$\(\(([^)]+)\)\)/g, (_, ex) => String(evalWithEnv(ex, env)));
          s = interpStr(s, env, 'dollar');
        }
        out.push(s + '\n');
        continue;
      }
      if ((m = tr.match(/^([a-zA-Z_]\w*)=(.+)$/))) {
        let v = m[2].trim();
        if (v.startsWith('$(( ') || v.startsWith('$((')) v = String(evalWithEnv(v.replace(/^\$\(\(|\)\)$/g, ''), env));
        else v = unquote(v) ?? v;
        env[m[1]] = isNaN(Number(v)) ? v : Number(v);
      }
    }
    return out.join('');
  }

  function runMatlabOffline(code) {
    const out = [];
    const env = {};
    code.split('\n').forEach((raw) => {
      const tr = raw.replace(/%.*$/, '').trim().replace(/;$/, '').trim();
      if (!tr) return;
      let m = tr.match(/^([a-zA-Z_]\w*)\s*=\s*(-?\d+):(-?\d+)$/);
      if (m) {
        const arr = []; for (let v = +m[2]; v <= +m[3]; v++) arr.push(v);
        env[m[1]] = arr; return;
      }
      if ((m = tr.match(/^disp\s*\(([\s\S]+)\)$/))) {
        const arg = m[1].trim();
        const uq = unquote(arg);
        if (uq !== null) { out.push(uq + '\n'); return; }
        const powM = arg.match(/^([a-zA-Z_]\w*)\.\^(\d+)$/);
        if (powM && Array.isArray(env[powM[1]])) {
          out.push('   ' + env[powM[1]].map((n) => Math.pow(n, +powM[2])).join('   ') + '\n'); return;
        }
        const v = env[arg];
        out.push((Array.isArray(v) ? '   ' + v.join('   ') : String(evalWithEnv(arg, env))) + '\n');
        return;
      }
      if ((m = tr.match(/^([a-zA-Z_]\w*)\s*=\s*([\s\S]+)$/))) {
        env[m[1]] = evalWithEnv(m[2], env);
      }
    });
    return out.join('');
  }

  function runPerlOffline(code) {
    const out = [];
    const env = {};
    code.split(/;|\n/).forEach((raw) => {
      const tr = raw.replace(/#.*$/, '').trim();
      if (!tr) return;
      let m = tr.match(/^my\s+(\$[a-zA-Z_]\w*)\s*=\s*([\s\S]+)$/);
      if (m) { env[m[1]] = unquote(m[2]) ?? evalWithEnv(m[2], env); return; }
      if ((m = tr.match(/^(\$[a-zA-Z_]\w*)\s*=\s*([\s\S]+)$/))) { env[m[1]] = unquote(m[2]) ?? evalWithEnv(m[2], env); return; }
      if ((m = tr.match(/^print\s+([\s\S]+)$/))) {
        const arg = m[1].trim();
        if (arg.startsWith('"') && arg.endsWith('"')) out.push(interpStr(arg.slice(1, -1), env, 'dollar'));
        else if (arg.startsWith("'") && arg.endsWith("'")) out.push(arg.slice(1, -1));
        else out.push(String(evalWithEnv(arg, env)));
      }
    });
    return out.join('');
  }

  function checkSimpleQuotes(code) {
    const problems = [];
    code.split('\n').forEach((raw, i) => {
      const tr = raw.trim();
      if (!tr || tr.startsWith('#') || tr.startsWith('%')) return;
      let q = null;
      for (let c = 0; c < raw.length; c++) {
        const ch = raw[c];
        if (q) { if (ch === '\\') { c++; continue; } if (ch === q) q = null; continue; }
        if (ch === '#') break;
        if (ch === '"' || ch === "'") q = ch;
      }
      if (q) problems.push({ line: i + 1, col: raw.lastIndexOf(q) + 1, severity: 'error', wrong: tr.slice(-10), correct: tr.slice(-10) + q, message: `unclosed string literal (${q})` });
    });
    return problems;
  }

  function checkHtmlSyntax(code) {
    const problems = [];
    const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
    const lines = code.split('\n');
    const stack = [];
    let inComment = false;
    let inRawTag = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const ln = i + 1;
      let idx = 0;
      while (idx < line.length) {
        if (inComment) {
          const endC = line.indexOf('-->', idx);
          if (endC === -1) break;
          inComment = false; idx = endC + 3; continue;
        }
        if (inRawTag) {
          const reClose = new RegExp(`</\\s*${inRawTag}\\s*>`, 'i');
          const mC = reClose.exec(line.slice(idx));
          if (!mC) break;
          inRawTag = null;
          const openIdx = stack.map((s) => s.tag).lastIndexOf(mC[0].match(/\w+/)[0].toLowerCase());
          if (openIdx !== -1) stack.splice(openIdx, 1);
          idx += mC.index + mC[0].length;
          continue;
        }
        const lt = line.indexOf('<', idx);
        if (lt === -1) break;
        if (line.startsWith('<!--', lt)) { inComment = true; idx = lt + 4; continue; }
        if (line.startsWith('<!', lt) || line.startsWith('<?', lt)) {
          const gt = line.indexOf('>', lt);
          idx = gt === -1 ? line.length : gt + 1;
          continue;
        }
        const gt = line.indexOf('>', lt);
        if (gt === -1) {
          problems.push({ line: ln, col: lt + 1, severity: 'error', wrong: line.slice(lt).trim(), correct: '>', message: 'Unclosed HTML tag — missing ">"' });
          break;
        }
        const inside = line.slice(lt + 1, gt).trim();
        idx = gt + 1;
        if (!inside) continue;
        const mClose = inside.match(/^\/\s*([a-zA-Z][\w-]*)/);
        if (mClose) {
          const tag = mClose[1].toLowerCase();
          if (voidTags.has(tag)) continue;
          if (!stack.length) {
            problems.push({ line: ln, col: lt + 1, severity: 'error', wrong: `</${tag}>`, correct: '', message: `Unexpected closing tag </${tag}> with no matching opening tag` });
          } else if (stack[stack.length - 1].tag !== tag) {
            const top = stack[stack.length - 1];
            problems.push({ line: ln, col: lt + 1, severity: 'error', wrong: `</${tag}>`, correct: `</${top.tag}>`, message: `Mismatched closing tag </${tag}> — expected </${top.tag}> (opened on line ${top.ln})` });
            const matchIdx = stack.map((s) => s.tag).lastIndexOf(tag);
            if (matchIdx !== -1) stack.splice(matchIdx, 1);
          } else {
            stack.pop();
          }
          continue;
        }
        const mOpen = inside.match(/^([a-zA-Z][\w-]*)/);
        if (mOpen) {
          const tag = mOpen[1].toLowerCase();
          const selfClosing = inside.endsWith('/') || voidTags.has(tag);
          if (!selfClosing) {
            stack.push({ tag, ln, col: lt + 1 });
            if (tag === 'script' || tag === 'style') inRawTag = tag;
          }
        }
      }
    }
    if (inComment) problems.push({ line: lines.length, col: 1, severity: 'error', wrong: '<!--', correct: '-->', message: 'Unclosed HTML comment' });
    stack.forEach((op) => {
      problems.push({ line: op.ln, col: op.col, severity: 'error', wrong: `<${op.tag}>`, correct: `</${op.tag}>`, message: `Unclosed <${op.tag}> tag — missing </${op.tag}>` });
    });
    return problems;
  }

  function checkCssSyntax(code) {
    const problems = [];
    const lines = code.split('\n');
    const stack = [];
    let inComment = false;
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const ln = i + 1;
      let q = null;
      for (let c = 0; c < raw.length; c++) {
        const ch = raw[c], nx = raw[c + 1] || '';
        if (inComment) { if (ch === '*' && nx === '/') { inComment = false; c++; } continue; }
        if (q) { if (ch === '\\') { c++; continue; } if (ch === q) q = null; continue; }
        if (ch === '/' && nx === '*') { inComment = true; c++; continue; }
        if (ch === '"' || ch === "'") { q = ch; continue; }
        if (ch === '{') stack.push({ ch, ln, col: c + 1 });
        else if (ch === '}') {
          if (!stack.length) problems.push({ line: ln, col: c + 1, severity: 'error', wrong: '}', correct: '', message: "Unexpected '}' — no matching '{'" });
          else stack.pop();
        }
      }
      if (q) problems.push({ line: ln, col: raw.lastIndexOf(q) + 1, severity: 'error', wrong: raw.trim().slice(-10), correct: raw.trim().slice(-10) + q, message: `Unclosed CSS string (${q})` });
    }
    if (inComment) problems.push({ line: lines.length, col: 1, severity: 'error', wrong: '/*', correct: '*/', message: 'Unclosed CSS comment' });
    stack.forEach((op) => {
      problems.push({ line: op.ln, col: op.col, severity: 'error', wrong: '{', correct: '}', message: "Unclosed CSS rule block — missing '}'" });
    });
    return problems;
  }

  // ---------- Public API (v4.0 — Real On-Device Runtimes, Zero Fake Simulation) ----------
  const UNAVAILABLE_NOTES = {
    cpp: 'C++ (clang++ / libc++) requires a ~120 MB+ separate offline runtime package. Not bundled inside this APK.',
    csharp: 'C# (.NET SDK) requires a ~180 MB+ separate offline runtime package. Not bundled inside this APK.',
    go: 'Go toolchain requires a ~180 MB+ separate offline runtime package. Not bundled inside this APK.',
    rust: 'Rust (rustc / cargo) requires a ~350 MB+ separate offline runtime package. Not bundled inside this APK.',
    php: 'PHP CLI / WASM requires a ~25-90 MB separate offline runtime package. Not bundled inside this APK.',
    kotlin: 'Kotlin compiler (kotlinc) requires a ~55 MB+ separate offline runtime package. Not bundled inside this APK.',
    matlab: 'GNU Octave requires a ~250 MB+ separate offline runtime package. Not bundled inside this APK.',
    dart: 'Dart SDK requires a ~200 MB+ separate offline runtime package. Not bundled inside this APK.',
    perl: 'Perl 5 runtime requires a ~30 MB+ separate offline runtime package. Not bundled inside this APK.',
    r: 'R / webR requires a ~47 MB+ separate offline runtime package. Not bundled inside this APK.',
    swift: 'Swift SDK (~600 MB+) is technically unsupported inside a standalone Android APK.',
  };

  function getNativeCatalog() {
    if (window.MasterCodingAndroid && typeof window.MasterCodingAndroid.getRuntimeCatalog === 'function') {
      try { return JSON.parse(window.MasterCodingAndroid.getRuntimeCatalog()); } catch (_) {}
    }
    return null;
  }

  function buildRuntimes() {
    const nativeCat = getNativeCatalog();
    const list = (window.MC_LANG_ORDER || []).map((id) => {
      const m = (window.MC_LANGS && window.MC_LANGS[id]) || { name: id, badge: id.toUpperCase(), color: '#2b7de9', stripe: '#2b7de9', ext: '.' + id };
      if (nativeCat && nativeCat.languages && nativeCat.languages[id]) {
        const nc = nativeCat.languages[id];
        return {
          id,
          name: m.name,
          badge: m.badge,
          color: m.color,
          stripe: m.stripe,
          extensions: [m.ext],
          available: Boolean(nc.available),
          statusMode: nc.statusMode,
          statusText: nc.statusText,
          badgeColor: nc.badgeColor,
          version: nc.version,
          source: nc.source,
          note: nc.note,
          builtin: String(nc.source || '').startsWith('bundled'),
        };
      }
      // Browser standalone fallback (no Android JNI bridge present)
      const webNative = ['html', 'css', 'javascript', 'typescript', 'json', 'markdown'].includes(id);
      const isSwift = id === 'swift';
      return {
        id,
        name: m.name,
        badge: m.badge,
        color: m.color,
        stripe: m.stripe,
        extensions: [m.ext],
        available: webNative,
        statusMode: webNative ? 'offline' : (isSwift ? 'unsupported' : 'missing'),
        statusText: webNative ? 'FULLY OFFLINE' : (isSwift ? 'NOT SUPPORTED' : 'NOT INSTALLED'),
        badgeColor: webNative ? 'GREEN' : (isSwift ? 'GREY' : 'RED'),
        version: webNative ? (id === 'typescript' ? 'TypeScript 5.8.3' : 'Native Offline') : (isSwift ? 'Not Supported' : 'Not Installed'),
        source: webNative ? 'bundled-web' : 'offline-pack',
        note: webNative ? 'Runs natively offline' : (UNAVAILABLE_NOTES[id] || 'Runtime not installed on device'),
        builtin: webNative,
      };
    });
    return {
      platform: nativeCat ? nativeCat.platform : (window.MasterCodingAndroid ? 'Android APK (Offline)' : 'Browser Standalone'),
      abi: nativeCat ? nativeCat.abi : 'web',
      hasPty: false,
      workspace: 'local-device',
      zeroTermux: true,
      zeroServer: true,
      languages: list,
    };
  }

  async function runOffline(lang, path, code, stdinText, compileOnly, emit) {
    const t0 = performance.now();
    const label = `device/${lang}/${path}`;
    const v4 = window.MCRuntimesV4;
    const bridge = window.MasterCodingAndroid;

    // 1. Official Microsoft TypeScript 5.8.3 (Real tsc diagnostics + V8)
    if (lang === 'typescript' && v4 && v4.runTypeScriptReal) {
      await v4.runTypeScriptReal(code, path, compileOnly, emit);
      return;
    }

    // 2. Real Official Pyodide CPython 3.14 WASM (Android in-memory asset loader — ZERO server/internet)
    if (lang === 'python' && v4 && v4.runPythonPyodide && bridge) {
      const fs = loadLangFS('python');
      await v4.runPythonPyodide(code, path, fs, stdinText, compileOnly, emit);
      return;
    }

    // 3. Real Native Android / ART / JNI / OS Runtimes (ZERO Termux, ZERO PC, ZERO server)
    if (lang === 'lua' && bridge && typeof bridge.runLua === 'function' && v4) {
      const resJson = bridge.runLua(code, stdinText || '', path, Boolean(compileOnly), 15000);
      v4.emitNativeJsonResult('lua', path, resJson, compileOnly, t0, emit, code);
      return;
    }
    if (lang === 'ruby' && bridge && typeof bridge.runRuby === 'function' && v4) {
      const resJson = bridge.runRuby(code, stdinText || '', path, Boolean(compileOnly), 15000);
      v4.emitNativeJsonResult('ruby', path, resJson, compileOnly, t0, emit, code);
      return;
    }
    if (lang === 'c' && bridge && typeof bridge.runC === 'function' && v4) {
      const fs = loadLangFS('c');
      const resJson = bridge.runC(path, code, JSON.stringify(fs), stdinText || '', Boolean(compileOnly), 20000);
      v4.emitNativeJsonResult('c', path, resJson, compileOnly, t0, emit, code);
      return;
    }
    if (lang === 'java' && bridge && typeof bridge.runJava === 'function' && v4) {
      const fs = loadLangFS('java');
      const resJson = bridge.runJava(path, code, JSON.stringify(fs), stdinText || '', Boolean(compileOnly), 25000);
      v4.emitNativeJsonResult('java', path, resJson, compileOnly, t0, emit, code);
      return;
    }
    if (lang === 'bash' && bridge && typeof bridge.runShell === 'function' && v4) {
      const resJson = bridge.runShell(code, stdinText || '', Boolean(compileOnly), 15000);
      v4.emitNativeJsonResult('bash', path, resJson, compileOnly, t0, emit, code);
      return;
    }

    // 4. Built-in Real Native WebView / JSON / Android SQLite Runtimes
    if (lang === 'javascript' || lang === 'json' || lang === 'html' || lang === 'css' || (lang === 'sql' && bridge)) {
      const compilerName =
        lang === 'javascript' ? 'Android WebView V8 Engine (Real Native Offline)'
        : lang === 'sql' ? 'Android Native SQLite3 (Real In-Memory Database)'
        : lang === 'html' ? 'Built-in HTML Syntax Checker & WebView Preview (Offline)'
        : lang === 'css' ? 'Built-in CSS Syntax Checker & WebView Preview (Offline)'
        : 'JSON Native Validator (Real Offline)';

      emit('status', { stage: 'compiling', runId: 'offline-' + Date.now(), compiler: compilerName, execLabel: label });

      let problems = [];
      if (lang === 'html') problems = checkHtmlSyntax(code);
      else if (lang === 'css') problems = checkCssSyntax(code);
      else if (lang === 'javascript') {
        const lineCount = Math.max(1, code.split('\n').length);
        try { new Function(code); } catch (e) {
          let ln = 1, cl = 1;
          const frames = [...String(e.stack || '').matchAll(/<anonymous>:(\d+):(\d+)/g)];
          for (const m of frames) {
            const cand = Math.max(1, parseInt(m[1], 10) - 2);
            if (cand <= lineCount) { ln = cand; cl = Math.max(1, parseInt(m[2], 10)); break; }
          }
          if (ln === 1 && lineCount > 1) {
            const srcLines = code.split('\n');
            for (let k = 1; k <= srcLines.length; k++) {
              try { new Function(srcLines.slice(0, k).join('\n')); }
              catch (e2) { if (e2.message === e.message) { ln = k; break; } }
            }
          }
          const finalLn = Math.min(ln, lineCount);
          const tok = v4 && v4.extractOffendingToken ? v4.extractOffendingToken(code, finalLn, cl, e.message) : '—';
          problems = [{ file: path, line: finalLn, col: cl, severity: 'error', category: 'Syntax', wrong: tok, correct: 'Check line', message: e.message }];
        }
      } else if (lang === 'json') {
        try { JSON.parse(code); } catch (e) {
          const msg = String(e.message || e);
          let ln = 1, cl = 1;
          const mPos = msg.match(/position\s+(\d+)/i);
          if (mPos) {
            const p = Math.min(code.length, parseInt(mPos[1], 10));
            const before = code.slice(0, p).split('\n');
            ln = before.length;
            cl = before[before.length - 1].length + 1;
          } else {
            const mSnip = msg.match(/,\s*(?:\.\.\.)?"([\s\S]+?)"\s+is not valid JSON/i);
            if (mSnip) {
              const unesc = mSnip[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
              const idx = code.indexOf(unesc.trim());
              if (idx !== -1) {
                const before = code.slice(0, idx + unesc.trim().length).split('\n');
                ln = before.length;
                cl = Math.max(1, before[before.length - 1].length);
              }
            }
          }
          const tok = v4 && v4.extractOffendingToken ? v4.extractOffendingToken(code, ln, cl, msg) : '—';
          problems = [{ file: path, line: ln, col: cl, severity: 'error', category: 'Syntax', wrong: tok, correct: 'Check syntax', message: msg }];
        }
      }

      const compileMs = Math.max(1, Math.round(performance.now() - t0));
      const errs = problems.filter((p) => p.severity === 'error').length;
      const warns = problems.filter((p) => p.severity === 'warning').length;
      emit('problems', { items: problems, errors: errs, warnings: warns, compileMs, compiler: compilerName });

      if (errs > 0 || compileOnly) {
        emit('exit', { code: errs > 0 ? 1 : 0, durationMs: 0, compileMs, stage: 'compile', errorType: errs > 0 ? 'compile_error' : 'none', errors: errs, warnings: warns });
        return;
      }

      emit('status', { stage: 'running', runId: 'offline-' + Date.now(), compiler: compilerName, execLabel: label });
      const rt0 = performance.now();
      try {
        let outText = '';
        if (lang === 'javascript') outText = runJs(code, false);
        else if (lang === 'json') outText = JSON.stringify(JSON.parse(code), null, 2) + '\n';
        else if (lang === 'sql') {
          const sqlOut = String(bridge.runSql(code) || '');
          const mLineErr = sqlOut.match(/^SQL_ERROR_LINE:(\d+):\s*([\s\S]*)$/);
          if (mLineErr || sqlOut.startsWith('SQL_ERROR:')) {
            const errLn = mLineErr ? Math.max(1, parseInt(mLineErr[1], 10)) : 1;
            const errMsg = mLineErr ? mLineErr[2].trim() : sqlOut.slice('SQL_ERROR:'.length).trim();
            const tok = v4 && v4.extractOffendingToken ? v4.extractOffendingToken(code, errLn, 1, errMsg) : '—';
            emit('stderr', { data: `SQL Error (line ${errLn}): ${errMsg}\n` });
            emit('problems', { items: [{ file: path, line: errLn, col: 1, severity: 'error', category: 'SQL', wrong: tok, correct: 'Check query', message: errMsg }], errors: 1, warnings: warns, compileMs, compiler: compilerName });
            emit('exit', { code: 1, durationMs: Math.round(performance.now() - rt0), compileMs, stage: 'run', errorType: 'runtime_error', errors: 1, warnings: warns });
            return;
          }
          outText = sqlOut;
        }
        if (outText) emit('stdout', { data: outText });
        emit('exit', { code: 0, durationMs: Math.round(performance.now() - rt0), compileMs, stage: 'run', errorType: 'none', errors: 0, warnings: warns });
      } catch (err) {
        const lineCount = Math.max(1, code.split('\n').length);
        let ln = 1, cl = 1;
        for (const m of [...String(err.stack || '').matchAll(/<anonymous>:(\d+):(\d+)/g)]) {
          const cand = Math.max(1, parseInt(m[1], 10) - 2);
          if (cand <= lineCount) { ln = cand; cl = Math.max(1, parseInt(m[2], 10)); break; }
        }
        const errMsg = String(err.message || err);
        const tok = v4 && v4.extractOffendingToken ? v4.extractOffendingToken(code, ln, cl, errMsg) : '—';
        emit('stderr', { data: errMsg + '\n' });
        emit('problems', { items: [{ file: path, line: ln, col: cl, severity: 'error', category: 'Runtime', wrong: tok, correct: 'Check line', message: errMsg }], errors: 1, warnings: warns, compileMs, compiler: compilerName });
        emit('exit', { code: 1, durationMs: Math.round(performance.now() - rt0), compileMs, stage: 'run', errorType: 'runtime_error', errors: 1, warnings: warns });
      }
      return;
    }

    // 5. Honest Reporting for Uninstalled / Unsupported Languages (NO fake JS simulation!)
    const reason = UNAVAILABLE_NOTES[lang] || `No genuine offline runtime for '${lang}' is installed on this device.`;
    const labelMsg = lang === 'swift' ? 'NOT SUPPORTED' : 'NOT INSTALLED';
    emit('status', { stage: 'error', runId: 'unavail-' + Date.now(), compiler: `${lang.toUpperCase()} (${labelMsg})`, execLabel: label });
    emit('stderr', { data: `[${labelMsg}] ${reason}\n` });
    emit('exit', { code: 1, durationMs: 0, compileMs: 0, stage: 'setup', errorType: 'unavailable', errors: 1, warnings: 0 });
  }

  function getRuntimeSummary() {
    const cat = getNativeCatalog();
    return {
      isAndroid: Boolean(window.MasterCodingAndroid),
      device: cat,
      bundledNative: ['javascript', 'typescript', 'html', 'css', 'json', 'markdown', 'sql', 'c', 'python', 'java', 'bash', 'ruby', 'lua'],
      offlinePackRequired: ['cpp', 'csharp', 'go', 'rust', 'php', 'kotlin', 'matlab', 'dart', 'perl', 'r'],
      unsupported: ['swift'],
    };
  }

  window.MCOffline = {
    isStandalone: () => IS_STANDALONE && !localStorage.getItem('mc_server_url'),
    getServerBase: () => (localStorage.getItem('mc_server_url') || '').replace(/\/+$/, ''),
    getRuntimeSummary,
    buildRuntimes,
    listFiles: (lang) => Object.keys(loadLangFS(lang)).sort().map((name) => ({ name, path: name, type: 'file', language: lang || detectLang(name) })),
    readFile: (lang, path) => { const fs = loadLangFS(lang); if (!(path in fs)) throw new Error('File not found'); return { path, name: path.split('/').pop(), lang, language: lang, content: fs[path] }; },
    writeFile: (lang, path, content) => { const fs = loadLangFS(lang); fs[path] = content; saveLangFS(lang, fs); return { ok: true, path }; },
    deleteFile: (lang, path) => { const fs = loadLangFS(lang); delete fs[path]; saveLangFS(lang, fs); return { ok: true }; },
    renameFile: (lang, oldP, newP) => { const fs = loadLangFS(lang); if (!(oldP in fs)) throw new Error('Not found'); fs[newP] = fs[oldP]; delete fs[oldP]; saveLangFS(lang, fs); return { ok: true }; },
    searchFiles: (lang, q) => {
      const fs = loadLangFS(lang); const ql = q.toLowerCase(); const res = [];
      for (const [p, content] of Object.entries(fs)) {
        content.split('\n').forEach((ln, idx) => { if (ln.toLowerCase().includes(ql)) res.push({ path: p, line: idx + 1, text: ln.trim() }); });
      }
      return { results: res };
    },
    runOffline,
  };
})();
