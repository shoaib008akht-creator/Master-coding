/* Master Coding Offline IDE v4.0 — Real On-Device Runtime Adapters
 * Zero Termux • Zero PC • Zero External Server • Zero Internet
 *
 * Connects:
 *   - TypeScript: Official Microsoft typescript.js (5.8.3) + 58 ES2022 .d.ts libs -> real diagnostics + V8
 *   - Python 3:   Official Pyodide (CPython 3.14 WASM) served in-memory via https://mc-runtime.internal/pyodide/
 *   - Java:       Eclipse ECJ 3.33.0 -> dalvik-dx -> Android ART DexClassLoader (setReadOnly)
 *   - C:          TinyCC 0.9.28rc (ARM64-v8a) + Bionic headers (isolated child process)
 *   - Lua 5.4:    PUC-Rio Lua 5.4.7 (JNI native libmclua.so, 64MB cap, timeout hook)
 *   - Ruby 3.3:   Matz mruby 3.3.0 (JNI native libmcmruby.so)
 *   - Bash/Shell: Android OS /system/bin/sh (mksh, isolated sandbox)
 *   - SQL:        Android OS SQLiteDatabase (in-memory, exact line errors)
 */
(function () {
  'use strict';

  let _pyodidePromise = null;
  let _pyodideInst = null;

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[data-mc-src="${src}"]`)) return resolve();
      const s = document.createElement('script');
      s.src = src;
      s.dataset.mcSrc = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load offline runtime script: ${src}`));
      document.head.appendChild(s);
    });
  }

  // ----- Unified Token & Category Extractor (NEVER sets wrong='c'/'python'/'java'!) -----
  function extractOffendingToken(code, lineNum, colNum, message) {
    const msg = String(message || '');
    const mNear = msg.match(/(?:near|got|unexpected token|cannot find name|undeclared|unknown type name|no such column:|no such table:)\s*['"`]?([A-Za-z_.$][\w.$]*|[^\s'"`]{1,24})['"`]?/i);
    if (mNear && mNear[1]) {
      const tok = mNear[1].replace(/[.,:;]+$/, '');
      if (tok && tok.length <= 32) return tok;
    }
    const mQuote = msg.match(/['"`]([^'"`]{1,32})['"`]/);
    if (mQuote && mQuote[1] && !/^(string|number|boolean|object|undefined|null)$/i.test(mQuote[1])) {
      return mQuote[1];
    }
    if (code && lineNum >= 1) {
      const lines = String(code).split('\n');
      const ln = lines[lineNum - 1] || '';
      if (ln.trim()) {
        const idx = Math.max(0, Math.min(ln.length - 1, (colNum || 1) - 1));
        const mTok = ln.slice(idx).trim().match(/^[A-Za-z_$][A-Za-z0-9_$]*|^\S+/);
        if (mTok) return mTok[0].slice(0, 32);
      }
    }
    return '—';
  }

  function inferDiagCategory(lang, message, severity) {
    if (severity === 'warning') return 'Warning';
    const low = String(message || '').toLowerCase();
    if (low.includes('include file') || low.includes('macro')) return 'Preprocessor';
    if (low.includes('undefined symbol') || low.includes('undefined reference') || low.includes('library')) return 'Linker';
    if (lang === 'typescript' && /\bts\d{4}\b/.test(low)) return 'Type/Semantic';
    if (low.includes('typeerror') || low.includes('not assignable') || low.includes('incompatible') || low.includes('undeclared')) return 'Type/Semantic';
    if (low.includes('syntax') || low.includes('expected') || low.includes('unexpected')) return 'Syntax';
    return 'Runtime';
  }

  // ----- Official Microsoft TypeScript 5.8.3 Compiler (100% Offline, Pure In-Memory) -----
  async function ensureTypeScript() {
    if (!window.ts) await loadScriptOnce('./runtimes/ts/typescript.js');
    if (!window.MC_TS_LIBS) await loadScriptOnce('./runtimes/ts/ts-libs.js');
    if (!window.ts) throw new Error('TypeScript compiler (typescript.js) unavailable');
    return window.ts;
  }

  function compileTypeScriptReal(code, fileName) {
    const ts = window.ts;
    const libs = window.MC_TS_LIBS || {};
    const mainName = (fileName && fileName.endsWith('.ts')) ? fileName : 'script.ts';
    const options = {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
      strict: false,
      noEmitOnError: false,
      skipLibCheck: true,
      lib: ['lib.es2022.d.ts', 'lib.mc_console.d.ts'],
    };

    const sourceFiles = new Map();
    sourceFiles.set(mainName, ts.createSourceFile(mainName, code, ts.ScriptTarget.ES2022, true));
    for (const [k, v] of Object.entries(libs)) {
      sourceFiles.set('/libs/' + k, ts.createSourceFile('/libs/' + k, v, ts.ScriptTarget.ES2022, true));
    }

    const host = {
      getSourceFile: (name) => {
        if (sourceFiles.has(name)) return sourceFiles.get(name);
        const base = name.replace(/^.*\//, '');
        return sourceFiles.get('/libs/' + base);
      },
      writeFile: () => {},
      getDefaultLibFileName: () => '/libs/lib.es2022.d.ts',
      getDefaultLibLocation: () => '/libs',
      useCaseSensitiveFileNames: () => true,
      getCanonicalFileName: (f) => f,
      getCurrentDirectory: () => '',
      getNewLine: () => '\n',
      fileExists: (name) => sourceFiles.has(name) || sourceFiles.has('/libs/' + name.replace(/^.*\//, '')),
      readFile: (name) => {
        const sf = sourceFiles.get(name) || sourceFiles.get('/libs/' + name.replace(/^.*\//, ''));
        return sf ? sf.text : undefined;
      },
    };

    const program = ts.createProgram([mainName], options, host);
    const allDiags = ts.getPreEmitDiagnostics(program);
    const problems = [];
    for (const d of allDiags) {
      if (d.file && d.file.fileName !== mainName) continue;
      let line = 1, col = 1;
      if (d.file && typeof d.start === 'number') {
        const lc = d.file.getLineAndCharacterOfPosition(d.start);
        line = lc.line + 1;
        col = lc.character + 1;
      }
      const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
      const sev = d.category === ts.DiagnosticCategory.Warning ? 'warning' : 'error';
      const wrong = extractOffendingToken(code, line, col, msg) !== '—'
        ? extractOffendingToken(code, line, col, msg)
        : `TS${d.code}`;
      problems.push({
        file: mainName,
        line,
        col,
        severity: sev,
        category: inferDiagCategory('typescript', `TS${d.code}: ${msg}`, sev),
        wrong,
        correct: 'Check type',
        message: `TS${d.code}: ${msg}`,
      });
    }
    const transpiled = ts.transpileModule(code, { compilerOptions: options, fileName: mainName });
    return { problems, jsCode: transpiled.outputText || '' };
  }

  async function runTypeScriptReal(code, fileName, compileOnly, emit) {
    const t0 = performance.now();
    const compilerName = 'Microsoft TypeScript 5.8.3 (Real Offline tsc + V8)';
    emit('status', { stage: 'compiling', runId: 'ts-' + Date.now(), compiler: compilerName, execLabel: `device/typescript/${fileName}` });
    try {
      await ensureTypeScript();
      const { problems, jsCode } = compileTypeScriptReal(code, fileName);
      const compileMs = Math.max(1, Math.round(performance.now() - t0));
      const errs = problems.filter((p) => p.severity === 'error').length;
      const warns = problems.filter((p) => p.severity === 'warning').length;
      emit('problems', { items: problems, errors: errs, warnings: warns, compileMs, compiler: compilerName });
      if (errs > 0 || compileOnly) {
        emit('exit', { code: errs > 0 ? 1 : 0, durationMs: 0, compileMs, stage: 'compile', errorType: errs > 0 ? 'compile_error' : 'none', errors: errs, warnings: warns });
        return;
      }
      emit('status', { stage: 'running', runId: 'ts-' + Date.now(), compiler: compilerName, execLabel: `device/typescript/${fileName}` });
      const rt0 = performance.now();
      const out = [];
      const fakeConsole = {
        log: (...a) => out.push(a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ') + '\n'),
        error: (...a) => out.push('[ERR] ' + a.map(String).join(' ') + '\n'),
        warn: (...a) => out.push('[WARN] ' + a.map(String).join(' ') + '\n'),
        info: (...a) => out.push(a.map(String).join(' ') + '\n'),
        debug: (...a) => out.push(a.map(String).join(' ') + '\n'),
      };
      const fn = new Function('console', jsCode);
      fn(fakeConsole);
      if (out.length) emit('stdout', { data: out.join('') });
      emit('exit', { code: 0, durationMs: Math.round(performance.now() - rt0), compileMs, stage: 'run', errorType: 'none', errors: 0, warnings: warns });
    } catch (e) {
      const msg = String(e.message || e);
      emit('stderr', { data: msg + '\n' });
      emit('problems', { items: [{ file: fileName, line: 1, col: 1, severity: 'error', category: 'Runtime', wrong: extractOffendingToken(code, 1, 1, msg), correct: 'Check line', message: msg }], errors: 1, warnings: 0, compileMs: Math.round(performance.now() - t0), compiler: compilerName });
      emit('exit', { code: 1, durationMs: 0, compileMs: Math.round(performance.now() - t0), stage: 'run', errorType: 'runtime_error', errors: 1, warnings: 0 });
    }
  }

  // ----- Official Pyodide CPython 3.14 WASM (100% Offline via in-memory shouldInterceptRequest) -----
  async function ensurePyodide() {
    if (_pyodideInst) return _pyodideInst;
    if (_pyodidePromise) return _pyodidePromise;
    _pyodidePromise = (async () => {
      await loadScriptOnce('https://mc-runtime.internal/pyodide/pyodide.js');
      if (typeof window.loadPyodide !== 'function') throw new Error('Pyodide loader missing');
      _pyodideInst = await window.loadPyodide({ indexURL: 'https://mc-runtime.internal/pyodide/' });
      return _pyodideInst;
    })();
    try {
      return await _pyodidePromise;
    } catch (e) {
      _pyodidePromise = null;
      throw e;
    }
  }

  async function runPythonPyodide(code, fileName, extraFiles, stdinText, compileOnly, emit) {
    const t0 = performance.now();
    const compilerName = 'CPython 3.14 (Pyodide WASM — Real Offline Python)';
    emit('status', { stage: 'compiling', runId: 'py-' + Date.now(), compiler: compilerName, execLabel: `device/python/${fileName}` });
    try {
      const py = await ensurePyodide();
      py.globals.set('__mc_code__', code);
      py.globals.set('__mc_stdin__', stdinText || '');
      py.globals.set('__mc_file__', fileName || 'main.py');
      py.globals.set('__mc_compile_only__', Boolean(compileOnly));
      py.globals.set('__mc_extra__', JSON.stringify(extraFiles || {}));

      const rawJson = await py.runPythonAsync(`
import io, json, os, sys, traceback

_mc_out = io.StringIO()
_mc_err = io.StringIO()
_old_out, _old_err, _old_in = sys.stdout, sys.stderr, sys.stdin
sys.stdout, sys.stderr = _mc_out, _mc_err
sys.stdin = io.StringIO(__mc_stdin__)

_mc_work = '/tmp/mc_py_ws'
os.makedirs(_mc_work, exist_ok=True)
if _mc_work not in sys.path:
    sys.path.insert(0, _mc_work)
try:
    for _k, _v in json.loads(__mc_extra__).items():
        _bn = os.path.basename(_k)
        if _bn:
            with open(os.path.join(_mc_work, _bn), 'w', encoding='utf-8') as _f:
                _f.write(_v)
except Exception:
    pass

_mc_ok = True
_mc_err_type = 'none'
_mc_line = 0
_mc_col = 1
_mc_ver = sys.version.split()[0]

try:
    _compiled = compile(__mc_code__, __mc_file__, 'exec')
    if not __mc_compile_only__:
        _ns = {'__name__': '__main__', '__file__': __mc_file__}
        exec(_compiled, _ns)
except SyntaxError as _se:
    _mc_ok = False
    _mc_err_type = 'compile_error'
    _mc_line = _se.lineno or 1
    _mc_col = _se.offset or 1
    traceback.print_exception(type(_se), _se, _se.__traceback__, file=_mc_err)
except SystemExit as _sx:
    _code_val = _sx.code if isinstance(_sx.code, int) else (0 if _sx.code is None else 1)
    if _code_val != 0:
        _mc_ok = False
        _mc_err_type = 'runtime_error'
except BaseException as _ex:
    _mc_ok = False
    _mc_err_type = 'runtime_error'
    _tb = _ex.__traceback__
    while _tb is not None:
        if _tb.tb_frame.f_code.co_filename == __mc_file__:
            _mc_line = _tb.tb_lineno
        _tb = _tb.tb_next
    traceback.print_exception(type(_ex), _ex, _ex.__traceback__, file=_mc_err)
finally:
    sys.stdout, sys.stderr, sys.stdin = _old_out, _old_err, _old_in

json.dumps({
    'ok': _mc_ok,
    'exitCode': 0 if _mc_ok else 1,
    'errorType': _mc_err_type,
    'line': _mc_line or (0 if _mc_ok else 1),
    'col': _mc_col,
    'stdout': _mc_out.getvalue(),
    'stderr': _mc_err.getvalue(),
    'version': f'CPython {_mc_ver} (Pyodide WASM)'
})
`);
      const res = JSON.parse(rawJson);
      const ms = Math.max(1, Math.round(performance.now() - t0));
      const errMsg = (res.stderr.trim().split('\n').pop() || 'Python Error').slice(0, 240);
      const probs = res.ok ? [] : [{
        file: fileName,
        line: res.line || 1,
        col: res.col || 1,
        severity: 'error',
        category: res.errorType === 'compile_error' ? 'Syntax' : 'Runtime',
        wrong: extractOffendingToken(code, res.line || 1, res.col || 1, errMsg),
        correct: 'Check line',
        message: errMsg,
      }];
      emit('problems', { items: probs, errors: probs.length, warnings: 0, compileMs: ms, compiler: res.version || compilerName });
      if (res.stdout) emit('stdout', { data: res.stdout });
      if (res.stderr) emit('stderr', { data: res.stderr });
      emit('exit', { code: res.exitCode, durationMs: compileOnly ? 0 : ms, compileMs: ms, stage: compileOnly || res.errorType === 'compile_error' ? 'compile' : 'run', errorType: res.errorType, errors: probs.length, warnings: 0 });
    } catch (e) {
      const msg = String(e.message || e);
      emit('stderr', { data: msg + '\n' });
      emit('problems', { items: [{ file: fileName, line: 1, col: 1, severity: 'error', category: 'Toolchain', wrong: '—', correct: 'Check runtime', message: msg }], errors: 1, warnings: 0, compileMs: Math.round(performance.now() - t0), compiler: compilerName });
      emit('exit', { code: 1, durationMs: 0, compileMs: Math.round(performance.now() - t0), stage: 'setup', errorType: 'unavailable', errors: 1, warnings: 0 });
    }
  }

  // ----- Unified Native Android Bridge Result Emitter (NO wrong: lang bug!) -----
  function emitNativeJsonResult(lang, fileName, resJson, compileOnly, startMs, emit, sourceCode = '') {
    let res;
    try { res = JSON.parse(resJson); } catch (_) {
      res = { ok: false, exitCode: 1, errorType: 'runtime_error', line: 0, stdout: '', stderr: String(resJson || 'Unknown native error'), version: lang };
    }
    const ms = Math.max(1, Math.round(performance.now() - startMs));
    const compilerLabel = res.version || lang;
    let probs = Array.isArray(res.problems) ? res.problems : [];
    if (!res.ok && probs.length === 0) {
      const firstMeaningful = ((res.stderr || '').split('\n')
        .map((s) => s.trim())
        .find((s) => s && !s.startsWith('In file included from') && !s.startsWith('from ') && !s.startsWith('^')) || `${lang} error`).slice(0, 260);
      const ln = res.line > 0 ? res.line : 1;
      probs = [{
        file: fileName,
        line: ln,
        col: 1,
        severity: 'error',
        category: inferDiagCategory(lang, firstMeaningful, 'error'),
        wrong: extractOffendingToken(sourceCode, ln, 1, firstMeaningful),
        correct: 'Check line',
        message: firstMeaningful,
      }];
    }
    const errs = probs.filter((p) => p.severity !== 'warning').length;
    const warns = probs.filter((p) => p.severity === 'warning').length;
    emit('status', { stage: compileOnly ? 'compiling' : 'running', runId: `${lang}-${Date.now()}`, compiler: compilerLabel, execLabel: `device/${lang}/${fileName}` });
    emit('problems', { items: probs, errors: res.ok ? 0 : (errs || 1), warnings: warns, compileMs: ms, compiler: compilerLabel });
    if (!compileOnly && res.stdout) emit('stdout', { data: res.stdout });
    if (res.stderr) emit('stderr', { data: res.stderr.endsWith('\n') ? res.stderr : res.stderr + '\n' });
    const stage = (res.errorType === 'unavailable') ? 'setup' : (compileOnly || res.errorType === 'compile_error' ? 'compile' : 'run');
    emit('exit', { code: res.exitCode ?? (res.ok ? 0 : 1), durationMs: compileOnly ? 0 : ms, compileMs: ms, stage, errorType: res.errorType || (res.ok ? 'none' : 'runtime_error'), errors: res.ok ? 0 : (errs || 1), warnings: warns });
  }

  window.MCRuntimesV4 = {
    extractOffendingToken,
    inferDiagCategory,
    compileTypeScriptReal,
    ensureTypeScript,
    runTypeScriptReal,
    runPythonPyodide,
    emitNativeJsonResult,
  };
})();
