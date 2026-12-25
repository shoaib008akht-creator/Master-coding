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
        const isCtrl = /^(if|else|for|while|switch|do|enum|struct|class|public|private|protected|namespace|fn|func|using|package|import|else\s+if|catch|finally|try)\b/.test(trimmed);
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

  // ---------- Lightweight Offline C / C++ Interpreter (enums, vars, printf/scanf, cout, loops, if/else) ----------
  function runSimpleC(code, stdinText) {
    const out = [];
    const env = {};
    const enums = {};
    const tokensIn = (stdinText || '').trim() ? (stdinText || '').trim().split(/\s+/) : [];
    let inIdx = 0;

    // Parse enums
    code.replace(/enum\s+\w+\s*\{([\s\S]*?)\}\s*;/g, (_, body) => {
      let val = 0;
      body.split(',').forEach((part) => {
        const p = part.trim();
        if (!p) return;
        const eq = p.match(/^(\w+)\s*=\s*(-?\d+)$/);
        if (eq) { val = parseInt(eq[2], 10); enums[eq[1]] = val; env[eq[1]] = val; val++; }
        else { const m = p.match(/^(\w+)/); if (m) { enums[m[1]] = val; env[m[1]] = val; val++; } }
      });
      return '';
    });

    function evalExpr(expr) {
      let e = expr.trim();
      if (!e) return 0;
      // Handle char literals
      e = e.replace(/'(\\?.)'/g, (_, ch) => String(ch === '\\n' ? 10 : ch.charCodeAt(0)));
      // Replace identifiers with values from env
      e = e.replace(/\b([a-zA-Z_]\w*)\b/g, (w) => {
        if (Object.prototype.hasOwnProperty.call(env, w)) return JSON.stringify(env[w]);
        if (['true', 'false'].includes(w)) return w;
        if (w === 'sqrt') return 'Math.sqrt';
        if (w === 'pow') return 'Math.pow';
        if (w === 'abs') return 'Math.abs';
        return w;
      });
      try { return Function(`"use strict"; return (${e});`)(); } catch (_) { return e; }
    }

    function formatPrintf(fmt, args) {
      let ai = 0;
      return fmt
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '\t')
        .replace(/%(\.\d+)?([dfsucx])/g, (_, prec, spec) => {
          const v = args[ai++];
          if (spec === 'd') return String(parseInt(v, 10) || 0);
          if (spec === 'f') { const p = prec ? parseInt(prec.slice(1), 10) : 6; return (Number(v) || 0).toFixed(p); }
          if (spec === 's' || spec === 'c') return String(v ?? '');
          if (spec === 'x') return (parseInt(v, 10) || 0).toString(16);
          return String(v ?? '');
        });
    }

    function splitArgs(str) {
      const res = [];
      let cur = '', depth = 0, inS = null;
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (inS) { cur += ch; if (ch === '\\') { cur += str[++i] || ''; } else if (ch === inS) inS = null; continue; }
        if (ch === '"' || ch === "'") { inS = ch; cur += ch; continue; }
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        if (ch === ',' && depth === 0) { res.push(cur.trim()); cur = ''; } else cur += ch;
      }
      if (cur.trim()) res.push(cur.trim());
      return res;
    }

    // Extract main() body
    const mainMatch = code.match(/\b(?:int|void)\s+main\s*\([^)]*\)\s*\{/);
    if (!mainMatch) throw new Error('No main() function found.');
    let start = mainMatch.index + mainMatch[0].length;
    let d = 1, end = start;
    while (end < code.length && d > 0) {
      if (code[end] === '{') d++;
      else if (code[end] === '}') d--;
      end++;
    }
    const body = code.slice(start, end - 1);

    let steps = 0;
    function execBlock(src) {
      const stmts = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      let i = 0;
      while (i < stmts.length) {
        if (++steps > 50000) throw new Error('Loop limit exceeded (safety stop).');
        while (i < stmts.length && /\s/.test(stmts[i])) i++;
        if (i >= stmts.length) break;

        // for (...) { ... }
        const mFor = stmts.slice(i).match(/^for\s*\(([^;]*);([^;]*);([^)]*)\)\s*\{/);
        if (mFor) {
          i += mFor[0].length;
          let bd = 1, j = i;
          while (j < stmts.length && bd > 0) { if (stmts[j] === '{') bd++; else if (stmts[j] === '}') bd--; j++; }
          const loopBody = stmts.slice(i, j - 1);
          i = j;
          if (mFor[1].trim()) execStmt(mFor[1].trim());
          while (evalExpr(mFor[2].trim() || '1')) {
            execBlock(loopBody);
            if (mFor[3].trim()) execStmt(mFor[3].trim());
            if (++steps > 50000) throw new Error('Loop limit exceeded.');
          }
          continue;
        }
        // while (...) { ... }
        const mWhile = stmts.slice(i).match(/^while\s*\(([^)]*)\)\s*\{/);
        if (mWhile) {
          i += mWhile[0].length;
          let bd = 1, j = i;
          while (j < stmts.length && bd > 0) { if (stmts[j] === '{') bd++; else if (stmts[j] === '}') bd--; j++; }
          const loopBody = stmts.slice(i, j - 1);
          i = j;
          while (evalExpr(mWhile[1])) {
            execBlock(loopBody);
            if (++steps > 50000) throw new Error('Loop limit exceeded.');
          }
          continue;
        }
        // if (...) { ... }
        const mIf = stmts.slice(i).match(/^if\s*\(([^)]*)\)\s*\{/);
        if (mIf) {
          i += mIf[0].length;
          let bd = 1, j = i;
          while (j < stmts.length && bd > 0) { if (stmts[j] === '{') bd++; else if (stmts[j] === '}') bd--; j++; }
          const ifBody = stmts.slice(i, j - 1);
          i = j;
          let elseBody = '';
          const mElse = stmts.slice(i).match(/^\s*else\s*\{/);
          if (mElse) {
            i += mElse[0].length;
            let ebd = 1, ej = i;
            while (ej < stmts.length && ebd > 0) { if (stmts[ej] === '{') ebd++; else if (stmts[ej] === '}') ebd--; ej++; }
            elseBody = stmts.slice(i, ej - 1);
            i = ej;
          }
          if (evalExpr(mIf[1])) execBlock(ifBody);
          else if (elseBody) execBlock(elseBody);
          continue;
        }

        const semi = stmts.indexOf(';', i);
        if (semi === -1) break;
        execStmt(stmts.slice(i, semi).trim());
        i = semi + 1;
      }
    }

    function execStmt(s) {
      if (!s || s.startsWith('return')) return;
      // printf(...)
      const mp = s.match(/^printf\s*\(([\s\S]*)\)$/);
      if (mp) {
        const args = splitArgs(mp[1]);
        const fmt = args.shift() || '""';
        const fmtStr = fmt.replace(/^"|"$/g, '');
        out.push(formatPrintf(fmtStr, args.map(evalExpr)));
        return;
      }
      // puts(...)
      const mputs = s.match(/^puts\s*\(([\s\S]*)\)$/);
      if (mputs) { out.push(String(evalExpr(mputs[1])).replace(/^"|"$/g, '') + '\n'); return; }
      // scanf(...)
      const ms = s.match(/^scanf\s*\(([\s\S]*)\)$/);
      if (ms) {
        const args = splitArgs(ms[1]).slice(1);
        args.forEach((a) => {
          const name = a.replace(/^&/, '').trim();
          const raw = tokensIn[inIdx++] ?? '0';
          env[name] = isNaN(Number(raw)) ? raw : Number(raw);
        });
        return;
      }
      // C++ cout << ...
      const mc = s.match(/^(?:std::)?cout\s*<<\s*([\s\S]+)$/);
      if (mc) {
        mc[1].split('<<').forEach((part) => {
          const p = part.trim();
          if (p === 'endl' || p === 'std::endl') out.push('\n');
          else if (/^".*"$/.test(p)) out.push(p.slice(1, -1).replace(/\\n/g, '\n').replace(/\\t/g, '\t'));
          else out.push(String(evalExpr(p)));
        });
        return;
      }
      // C++ cin >> ...
      const mcin = s.match(/^(?:std::)?cin\s*>>\s*([\s\S]+)$/);
      if (mcin) {
        mcin[1].split('>>').forEach((part) => {
          const name = part.trim();
          const raw = tokensIn[inIdx++] ?? '0';
          env[name] = isNaN(Number(raw)) ? raw : Number(raw);
        });
        return;
      }
      // enum day today;
      if (/^enum\s+\w+\s+\w+$/.test(s)) { env[s.split(/\s+/).pop()] = 0; return; }
      // Typed variable declarations: int a = 1, b = 2;
      const md = s.match(/^(?:int|long|short|float|double|char|bool)\s+([\s\S]+)$/);
      if (md) {
        splitArgs(md[1]).forEach((decl) => {
          const eq = decl.match(/^(\w+)\s*=\s*([\s\S]+)$/);
          if (eq) env[eq[1]] = evalExpr(eq[2]);
          else env[decl.trim()] = 0;
        });
        return;
      }
      // ++ / --
      const mInc = s.match(/^(\w+)\+\+$/); if (mInc) { env[mInc[1]] = (env[mInc[1]] || 0) + 1; return; }
      const mDec = s.match(/^(\w+)--$/); if (mDec) { env[mDec[1]] = (env[mDec[1]] || 0) - 1; return; }
      // Assignment
      const ma = s.match(/^(\w+)\s*(\+|-|\*|\/)?=\s*([\s\S]+)$/);
      if (ma) {
        const [, name, op, rhs] = ma;
        const val = evalExpr(rhs);
        if (op === '+') env[name] = (env[name] || 0) + val;
        else if (op === '-') env[name] = (env[name] || 0) - val;
        else if (op === '*') env[name] = (env[name] || 0) * val;
        else if (op === '/') env[name] = (env[name] || 0) / val;
        else env[name] = val;
      }
    }

    execBlock(body);
    return out.join('');
  }

  // ---------- Lightweight Offline Python Runner ----------
  function runSimplePython(code, stdinText) {
    const out = [];
    const env = { abs: Math.abs, round: Math.round, max: Math.max, min: Math.min };
    const inLines = (stdinText || '').split('\n');
    let inIdx = 0;
    env.input = (p = '') => { if (p) out.push(String(p)); return inLines[inIdx++] ?? ''; };

    function evalPy(expr) {
      let e = expr.trim();
      e = e.replace(/\bf(["'])(.*?)\1/g, (_, q, body) => '`' + body.replace(/\{([^}]+)\}/g, '${$1}') + '`');
      e = e.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null');
      e = e.replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\s+/g, '!');
      e = e.replace(/(\w+)\s*\*\*\s*(\w+)/g, 'Math.pow($1,$2)');
      const keys = Object.keys(env);
      const vals = keys.map((k) => env[k]);
      return Function(...keys, `"use strict"; return (${e});`)(...vals);
    }

    const lines = code.split('\n');
    let steps = 0;
    function execLines(startIdx, minIndent) {
      let i = startIdx;
      while (i < lines.length) {
        if (++steps > 50000) throw new Error('Loop limit exceeded');
        const raw = lines[i];
        const stripped = raw.replace(/#.*$/, '');
        const tr = stripped.trim();
        if (!tr) { i++; continue; }
        const indent = raw.match(/^\s*/)[0].length;
        if (indent < minIndent) break;

        // for x in range(...):
        const mFor = tr.match(/^for\s+(\w+)\s+in\s+range\(([^)]+)\)\s*:$/);
        if (mFor) {
          const rArgs = mFor[2].split(',').map((a) => Number(evalPy(a)));
          const [st, en, step] = rArgs.length === 1 ? [0, rArgs[0], 1] : rArgs.length === 2 ? [rArgs[0], rArgs[1], 1] : rArgs;
          const bodyStart = i + 1;
          let nextI = bodyStart;
          while (nextI < lines.length && (!lines[nextI].trim() || lines[nextI].match(/^\s*/)[0].length > indent)) nextI++;
          for (let v = st; step > 0 ? v < en : v > en; v += step) {
            env[mFor[1]] = v;
            execLines(bodyStart, indent + 1);
          }
          i = nextI;
          continue;
        }
        // print(...)
        const mPr = tr.match(/^print\s*\(([\s\S]*)\)$/);
        if (mPr) {
          const inside = mPr[1].trim();
          if (!inside) { out.push('\n'); }
          else {
            const parts = inside.match(/(?:[^,"']+|"[^"]*"|'[^']*')+/g) || [];
            out.push(parts.map((p) => String(evalPy(p))).join(' ') + '\n');
          }
          i++; continue;
        }
        // if expr:
        const mIf = tr.match(/^if\s+([\s\S]+):$/);
        if (mIf) {
          const cond = Boolean(evalPy(mIf[1]));
          const bStart = i + 1;
          let nextI = bStart;
          while (nextI < lines.length && (!lines[nextI].trim() || lines[nextI].match(/^\s*/)[0].length > indent)) nextI++;
          if (cond) execLines(bStart, indent + 1);
          i = nextI;
          continue;
        }
        // Assignment
        const ma = tr.match(/^(\w+)\s*=\s*([\s\S]+)$/);
        if (ma) { env[ma[1]] = evalPy(ma[2]); i++; continue; }
        i++;
      }
      return i;
    }

    execLines(0, 0);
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

  // ---------- Public API (called by app.js when standalone) ----------
  const BUILTIN_ENGINE_LANGS = new Set(['c', 'cpp', 'python', 'java', 'csharp', 'go', 'rust', 'php', 'ruby', 'kotlin', 'bash', 'matlab', 'dart', 'perl']);

  function buildRuntimes() {
    const list = (window.MC_LANG_ORDER || []).map((id) => {
      const m = (window.MC_LANGS && window.MC_LANGS[id]) || { name: id, badge: id.toUpperCase(), color: '#2b7de9', stripe: '#2b7de9', ext: '.' + id };
      const fullNative = ['html', 'css', 'javascript', 'typescript', 'json', 'markdown'].includes(id) || (id === 'sql' && window.MasterCodingAndroid);
      const isBuiltIn = BUILTIN_ENGINE_LANGS.has(id);
      return {
        id,
        name: m.name,
        badge: m.badge,
        color: m.color,
        stripe: m.stripe,
        extensions: [m.ext],
        available: fullNative || isBuiltIn,
        statusMode: fullNative ? 'offline' : 'subset',
        version: fullNative ? (id === 'sql' ? 'Android SQLite' : 'Native Offline') : 'Offline Engine',
        builtin: fullNative,
      };
    });
    return { platform: window.MasterCodingAndroid ? 'Android APK (Offline)' : 'Browser Standalone', hasPty: false, workspace: 'local-device', languages: list };
  }

  function runOffline(lang, path, code, stdinText, compileOnly, emit) {
    const t0 = performance.now();
    const label = `device/${lang}/${path}`;
    const compilerName =
      lang === 'javascript' || lang === 'typescript' ? 'Android WebView V8 Engine (Full Offline)'
      : lang === 'sql' && window.MasterCodingAndroid ? 'Android Native SQLite3 (Full Offline)'
      : lang === 'json' ? 'JSON Native Validator (Full Offline)'
      : `Built-in Offline ${lang.toUpperCase()} Engine (Core Syntax) — Connect PC/Termux Server for Full Compiler`;

    emit('status', { stage: 'compiling', runId: 'offline-' + Date.now(), compiler: compilerName, execLabel: label });

    let problems = [];
    if (lang === 'python') problems = checkPythonSyntax(code);
    else if (['c', 'cpp', 'java', 'csharp', 'go', 'rust', 'php', 'kotlin', 'dart'].includes(lang)) problems = checkBraceSyntax(code, lang);
    else if (['ruby', 'bash', 'matlab', 'perl'].includes(lang)) problems = checkSimpleQuotes(code);
    else if (lang === 'javascript') {
      try { new Function(code); } catch (e) { problems = [{ line: 1, col: 1, severity: 'error', wrong: 'syntax', correct: 'Check line', message: e.message }]; }
    } else if (lang === 'json') {
      try { JSON.parse(code); } catch (e) { problems = [{ line: 1, col: 1, severity: 'error', wrong: 'json', correct: 'Check syntax', message: e.message }]; }
    }

    const compileMs = Math.max(1, Math.round(performance.now() - t0));
    const errs = problems.filter((p) => p.severity === 'error').length;
    const warns = problems.filter((p) => p.severity === 'warning').length;
    emit('problems', { items: problems, errors: errs, warnings: warns, compileMs, compiler: compilerName });

    if (errs > 0 || compileOnly) {
      emit('exit', { code: errs > 0 ? 1 : 0, durationMs: 0, compileMs, stage: 'compile', errors: errs, warnings: warns });
      return;
    }

    emit('status', { stage: 'running', runId: 'offline-' + Date.now(), compiler: compilerName, execLabel: label });
    const rt0 = performance.now();
    try {
      let outText = '';
      if (lang === 'c' || lang === 'cpp') outText = runSimpleC(code, stdinText);
      else if (lang === 'python') outText = runSimplePython(code, stdinText);
      else if (['java', 'csharp', 'go', 'rust', 'php', 'kotlin', 'dart'].includes(lang)) outText = runBraceLang(lang, code);
      else if (lang === 'ruby') outText = runRubyOffline(code);
      else if (lang === 'bash') outText = runBashOffline(code);
      else if (lang === 'matlab') outText = runMatlabOffline(code);
      else if (lang === 'perl') outText = runPerlOffline(code);
      else if (lang === 'javascript') outText = runJs(code, false);
      else if (lang === 'typescript') outText = runJs(code, true);
      else if (lang === 'json') outText = JSON.stringify(JSON.parse(code), null, 2) + '\n';
      else if (lang === 'sql' && window.MasterCodingAndroid) outText = String(window.MasterCodingAndroid.runSql(code) || '');
      else if (lang === 'sql') outText = '[Tip] Native SQLite3 runs inside the Android APK or via PC/Termux server.py.\n';
      if (outText) emit('stdout', { data: outText });
      emit('exit', { code: 0, durationMs: Math.round(performance.now() - rt0), compileMs, stage: 'run', errors: 0, warnings: warns });
    } catch (err) {
      emit('stderr', { data: String(err.message || err) + '\n' });
      emit('problems', { items: [{ line: 1, col: 1, severity: 'error', wrong: 'runtime', correct: 'Check line', message: String(err.message || err) }], errors: 1, warnings: warns, compileMs, compiler: compilerName });
      emit('exit', { code: 1, durationMs: Math.round(performance.now() - rt0), compileMs, stage: 'run', errors: 1, warnings: warns });
    }
  }

  window.MCOffline = {
    isStandalone: () => IS_STANDALONE && !localStorage.getItem('mc_server_url'),
    getServerBase: () => (localStorage.getItem('mc_server_url') || '').replace(/\/+$/, ''),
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
