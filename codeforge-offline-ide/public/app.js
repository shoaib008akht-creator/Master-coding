/* Master Coding Offline IDE — Dual Mode (Local Server + Standalone Android APK)
 * - Per-language isolated workspaces, tabs, stdin, compile log
 * - Straight full-width RED error line highlighting (NO red dot!)
 * - Exact cursor jump to (line, col) + inline error callout banner + one-click auto-fix
 * - Unlimited lines with fast gutter/background sync
 * - Exact 7-row Programmer Keyboard (auto-shown on mobile/APK with Code KB / Sys KB toggle)
 */

(() => {
  'use strict';

  const LANGS = window.MC_LANGS || {};
  const LANG_ORDER = window.MC_LANG_ORDER || Object.keys(LANGS);
  const I18N = window.MC_I18N || {};
  const isTouchOrApk = () => Boolean(window.MasterCodingAndroid) || window.innerWidth <= 900 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const useOffline = () => Boolean(window.MCOffline && window.MCOffline.isStandalone());
  const serverBase = () => (window.MCOffline ? window.MCOffline.getServerBase() : '');

  const SNIPPETS = {
    c: 'printf("\\n");',
    cpp: 'std::cout << "" << std::endl;',
    python: 'print("")',
    java: 'System.out.println("");',
    javascript: 'console.log("");',
    typescript: 'console.log("");',
    html: '<div class="box">\n    \n</div>',
    csharp: 'Console.WriteLine("");',
    go: 'fmt.Println("")',
    rust: 'println!("");',
    php: 'echo "\\n";',
    ruby: 'puts ""',
    kotlin: 'println("")',
    bash: 'echo ""',
    matlab: "disp('');",
    dart: "print('');",
    css: 'display: flex;\nalign-items: center;',
    sql: 'SELECT * FROM ',
    perl: 'print "\\n";',
    json: '"key": "value"',
    markdown: '## Heading\n',
  };

  function makeSession(langId) {
    const modeNote = useOffline() ? 'Standalone Offline APK Engine' : 'Real Local Offline Compilers';
    return {
      langId,
      files: [],
      tabs: [],
      activePath: null,
      stdin: '',
      compileLog: `Compiler: Ready (${(LANGS[langId] && LANGS[langId].name) || langId} — ${modeNote})\nWorkspace: ${langId}/\nPress ⚙ (Compile / F9) or ▶ (Run / F5).\n\nCheck results...\n--------\n- Errors: 0\n- Warnings: 0\n- Check time: 0.00s`,
      debugLog: `Debug / Execution Trace\n-----------------------\nLanguage: ${(LANGS[langId] && LANGS[langId].name) || langId}\nMode: ${modeNote}`,
      shellLog: `Local Offline Terminal — workspace/${langId}/`,
    };
  }

  const state = {
    uiLang: localStorage.getItem('mc_ui_lang') || 'en',
    fontSize: parseInt(localStorage.getItem('mc_font') || '14', 10),
    wordWrap: localStorage.getItem('mc_wrap') === 'true',
    runtimes: null,
    activeLang: localStorage.getItem('mc_active_lang') || 'c',
    sessions: {},
    currentRunId: null,
    currentRunController: null,
    previewOpen: false,
    findMatches: [],
    findIdx: -1,
    openMenu: null,
    langMenuOpen: false,
    consoleFinished: false,
    vkbCtrl: false,
    vkbShift: false,
    vkbCaps: false,
    useSysKb: false,
    activeInlineErr: null,
    flashErrLine: -1,
    hlActiveLine: -1,
    gutterActiveLine: -1,
    bgActiveLine: -1,
    goalCol: null,
    lastHlText: null,
    lastGutterSig: '',
  };

  const $ = (id) => document.getElementById(id);

  const el = {
    mcTitle: $('mcTitle'),
    btnLangPicker: $('btnLangPicker'),
    pickerHex: $('pickerHex'),
    pickerLabel: $('pickerLabel'),
    pickerArrow: $('pickerArrow'),
    langPopover: $('langPopover'),
    langList: $('langList'),
    menuPopup: $('menuPopup'),
    tabRow: $('tabRow'),
    gutter: $('gutter'),
    gutterInner: $('gutterInner'),
    codeWrap: $('codeWrap'),
    codeLinesBg: $('codeLinesBg'),
    codeLinesBgInner: $('codeLinesBgInner'),
    codeHl: $('codeHl'),
    codeInput: $('codeInput'),
    inlineErrorStrip: $('inlineErrorStrip'),
    inlineErrorText: $('inlineErrorText'),
    inlineErrorFix: $('inlineErrorFix'),
    inlineErrorClose: $('inlineErrorClose'),
    previewCard: $('previewCard'),
    previewTitle: $('previewTitle'),
    previewFrame: $('previewFrame'),
    mdBody: $('mdBody'),
    bottomCard: $('bottomCard'),
    pillCompiler: $('pillCompiler'),
    errBanner: $('errBanner'),
    errTableBody: $('errTableBody'),
    compileLogPre: $('compileLogPre'),
    debugPre: $('debugPre'),
    stdinBox: $('stdinBox'),
    resList: $('resList'),
    resCount: $('resCount'),
    resZipLink: $('resZipLink'),
    resFolderLabel: $('resFolderLabel'),
    wsSearchInput: $('wsSearchInput'),
    wsSearchResults: $('wsSearchResults'),
    shellOut: $('shellOut'),
    shellCmd: $('shellCmd'),
    stCursor: $('stCursor'),
    stCompiler: $('stCompiler'),
    vkb: $('vkb'),
    vkbSuggestions: $('vkbSuggestions'),
    vkbModBadge: $('vkbModBadge'),
    vkbSizeDown: $('vkbSizeDown'),
    vkbSizeSlider: $('vkbSizeSlider'),
    vkbSizeVal: $('vkbSizeVal'),
    vkbSizeUp: $('vkbSizeUp'),
    btnKbMode: $('btnKbMode'),
    consoleOverlay: $('consoleOverlay'),
    consolePath: $('consolePath'),
    consoleScreen: $('consoleScreen'),
    consoleStdinBar: $('consoleStdinBar'),
    consoleStdinInput: $('consoleStdinInput'),
    findBar: $('findBar'),
    findInput: $('findInput'),
    replaceInput: $('replaceInput'),
    findCount: $('findCount'),
    modalBg: $('modalBg'),
    modalTitle: $('modalTitle'),
    modalBody: $('modalBody'),
    modalOk: $('modalOk'),
    modalCancel: $('modalCancel'),
    toasts: $('toasts'),
  };

  function sess(langId = state.activeLang) {
    if (!state.sessions[langId]) state.sessions[langId] = makeSession(langId);
    return state.sessions[langId];
  }
  function activeTab() { const s = sess(); return s.tabs.find((x) => x.path === s.activePath) || null; }
  function t(k) { return (I18N[state.uiLang] && I18N[state.uiLang][k]) || (I18N.en && I18N.en[k]) || k; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function langMeta(id) { return LANGS[id] || LANGS.c; }
  function rtInfo(id) { return state.runtimes ? state.runtimes.languages.find((l) => l.id === id) : null; }

  function toast(msg, kind = '') {
    const d = document.createElement('div');
    d.className = `mc-toast ${kind}`;
    d.textContent = msg;
    el.toasts.appendChild(d);
    setTimeout(() => d.remove(), 2500);
  }

  function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach((n) => {
      const k = n.getAttribute('data-i18n');
      if (k) n.textContent = t(k);
    });
  }

  function resetEditorSyncCache() {
    state.lastGutterSig = '';
    state.lastHlText = null;
    state.hlActiveLine = -1;
    state.gutterActiveLine = -1;
    state.bgActiveLine = -1;
  }

  // Measure the device's TRUE rendered <textarea> line-height so gutter, highlight, and caret NEVER drift on any Android WebView!
  function calibrateEditorMetrics() {
    const nominalLh = Math.round(state.fontSize * 1.64);
    let exactLh = nominalLh;
    try {
      const probe = document.createElement('textarea');
      probe.setAttribute('aria-hidden', 'true');
      probe.setAttribute('wrap', 'off');
      probe.readOnly = true;
      probe.style.cssText = [
        'position:fixed', 'left:-9999px', 'top:-9999px', 'visibility:hidden',
        'width:600px', 'height:0px', 'padding:10px 16px 80px 12px',
        'border:0', 'outline:0', 'margin:0', 'overflow:hidden',
        'appearance:none', '-webkit-appearance:none',
        `font-family:${getComputedStyle(document.documentElement).getPropertyValue('--font-mono') || 'monospace'}`,
        `font-size:${state.fontSize}px`,
        `line-height:${nominalLh}px`,
        'white-space:pre', 'letter-spacing:0', 'word-spacing:0',
        'font-weight:400', 'font-variant-ligatures:none', 'box-sizing:border-box',
      ].join(';');
      probe.value = 'M';
      document.body.appendChild(probe);
      const h1 = probe.scrollHeight;
      probe.value = 'M\n'.repeat(20) + 'M';
      const h21 = probe.scrollHeight;
      probe.remove();
      const measured = (h21 - h1) / 20;
      if (Number.isFinite(measured) && measured >= state.fontSize && measured <= state.fontSize * 2.6) {
        exactLh = measured;
      }
    } catch (_) {}
    document.documentElement.style.setProperty('--editor-line-height', `${exactLh}px`);
    return exactLh;
  }

  function applyPrefs() {
    document.documentElement.style.setProperty('--editor-font-size', `${state.fontSize}px`);
    document.documentElement.style.setProperty('--editor-line-height', `${Math.round(state.fontSize * 1.64)}px`);
    el.codeWrap.classList.toggle('wrap-enabled', state.wordWrap);
    el.codeInput.setAttribute('wrap', state.wordWrap ? 'soft' : 'off');
    calibrateEditorMetrics();
    if (el.codeInput.value !== undefined && activeTab()) {
      resetEditorSyncCache();
      syncEditorState({ rehighlight: true, forceLines: true });
    }
  }

  function suppressSystemKeyboard() {
    if (window.MasterCodingAndroid && window.MasterCodingAndroid.hideSoftKeyboard) {
      try { window.MasterCodingAndroid.hideSoftKeyboard(); } catch (_) {}
      setTimeout(() => {
        if (!state.useSysKb) {
          try { window.MasterCodingAndroid.hideSoftKeyboard(); } catch (_) {}
        }
      }, 90);
    }
  }

  function hideCustomKeyboard(blurEditor = true) {
    el.vkb.classList.add('hidden');
    if (!state.useSysKb && isTouchOrApk()) {
      el.codeInput.setAttribute('inputmode', 'none');
      el.codeInput.setAttribute('virtualkeyboardpolicy', 'manual');
      if (blurEditor && document.activeElement === el.codeInput) {
        el.codeInput.blur();
      }
      suppressSystemKeyboard();
    }
    syncVkbModUI();
    requestAnimationFrame(() => { syncWrappedHeights(); syncEditorState(); });
  }

  function syncKeyboardInputMode() {
    // CRITICAL: Keep inputmode="none" whenever user is NOT explicitly in Sys KB mode,
    // EVEN when the custom keyboard is hidden — otherwise Android pops up the old phone keyboard!
    if (!state.useSysKb && isTouchOrApk()) {
      el.codeInput.setAttribute('inputmode', 'none');
      el.codeInput.setAttribute('virtualkeyboardpolicy', 'manual');
      suppressSystemKeyboard();
    } else {
      el.codeInput.setAttribute('inputmode', 'text');
      el.codeInput.removeAttribute('virtualkeyboardpolicy');
    }
    if (el.btnKbMode) {
      el.btnKbMode.textContent = state.useSysKb ? 'Code KB' : 'Sys KB';
      el.btnKbMode.title = state.useSysKb ? 'Switch back to Programmer Code Keyboard' : 'Use Android System Keyboard';
    }
  }

  async function api(url, opts = {}) {
    const base = serverBase();
    const full = url.startsWith('http') ? url : base + url;
    const r = await fetch(full, { headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, ...opts });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
    return data;
  }

  function flattenFiles(tree, list = []) {
    (tree || []).forEach((n) => {
      if (n.type === 'file') list.push(n);
      else if (n.children) flattenFiles(n.children, list);
    });
    return list;
  }

  function saveCurrentSessionUiState() {
    const s = sess();
    s.stdin = el.stdinBox.value;
    s.compileLog = el.compileLogPre.textContent;
    s.debugLog = el.debugPre.textContent;
    s.shellLog = el.shellOut.textContent;
  }

  function restoreSessionUiState() {
    const s = sess();
    el.stdinBox.value = s.stdin || '';
    el.compileLogPre.textContent = s.compileLog || '';
    el.debugPre.textContent = s.debugLog || '';
    el.shellOut.textContent = s.shellLog || '';
    el.resFolderLabel.textContent = useOffline() ? `device/${state.activeLang}/` : `workspace/${state.activeLang}/`;
    el.resZipLink.style.display = useOffline() ? 'none' : 'inline-flex';
    el.resZipLink.href = `${serverBase()}/api/download/zip?lang=${encodeURIComponent(state.activeLang)}`;
    el.wsSearchResults.textContent = `Search inside ${state.activeLang}/ only.`;
  }

  // ----- Runtimes & Per-Language Files (Dual Mode!) -----
  async function loadRuntimes() {
    if (useOffline()) {
      state.runtimes = window.MCOffline.buildRuntimes();
      renderLangPopover();
      updateHeaderAndStatus();
      return;
    }
    try {
      state.runtimes = await api('/api/runtimes');
      renderLangPopover();
      updateHeaderAndStatus();
    } catch (_) {
      // Fallback cleanly to standalone offline engine if server unreachable!
      if (window.MCOffline) {
        state.runtimes = window.MCOffline.buildRuntimes();
        renderLangPopover();
        updateHeaderAndStatus();
      }
    }
  }

  async function loadFiles(langId = state.activeLang) {
    const s = sess(langId);
    if (useOffline()) {
      s.files = window.MCOffline.listFiles(langId);
      if (langId === state.activeLang) renderResources();
      return;
    }
    try {
      const data = await api(`/api/files?lang=${encodeURIComponent(langId)}`);
      s.files = flattenFiles(data.tree);
      if (langId === state.activeLang) renderResources();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  function logoHtml(id, size = 24) {
    return window.mcLangLogo ? window.mcLangLogo(id, size) : `<span class="mc-lang-sq" style="width:${size}px;height:${size}px;">${esc(langMeta(id).badge)}</span>`;
  }

  function renderResources() {
    const s = sess();
    el.resCount.textContent = `${s.files.length} file(s)`;
    el.resFolderLabel.textContent = useOffline() ? `device/${state.activeLang}/` : `workspace/${state.activeLang}/`;
    el.resZipLink.style.display = useOffline() ? 'none' : 'inline-flex';
    el.resZipLink.href = `${serverBase()}/api/download/zip?lang=${encodeURIComponent(state.activeLang)}`;
    el.resList.innerHTML = '';
    if (!s.files.length) {
      el.resList.innerHTML = `<div style="color:#64748b;font-size:12.5px;padding:8px;">Empty ${esc(langMeta(state.activeLang).name)} folder. Click + New File.</div>`;
      return;
    }
    s.files.forEach((f) => {
      const item = document.createElement('div');
      item.className = 'mc-res-item';
      item.innerHTML = `
        ${logoHtml(state.activeLang, 22)}
        <span class="mc-res-name" title="${esc(f.path)}">${esc(f.path)}</span>
        <button class="mc-sm-btn" data-act="ren" title="Rename">✎</button>
        <button class="mc-sm-btn danger" data-act="del" title="Delete">×</button>
      `;
      item.onclick = (e) => {
        const act = e.target.getAttribute('data-act');
        if (act === 'ren') { e.stopPropagation(); renameFilePrompt(f.path); return; }
        if (act === 'del') { e.stopPropagation(); deleteFilePrompt(f.path); return; }
        openFile(f.path);
      };
      el.resList.appendChild(item);
    });
  }

  // ----- Language Dropdown Popover -----
  function renderLangPopover() {
    el.langList.innerHTML = '';
    LANG_ORDER.forEach((id) => {
      const m = LANGS[id];
      if (!m) return;
      const rt = rtInfo(id);
      const statusMode = rt ? (rt.statusMode || (rt.available ? 'offline' : 'online')) : (['html', 'css', 'json', 'markdown'].includes(id) ? 'offline' : 'online');
      const statusTitle = (rt && rt.statusText) || (statusMode === 'subset' ? 'PARTIALLY OFFLINE' : (statusMode === 'offline' ? 'FULLY OFFLINE' : 'NOT INSTALLED'));
      const statusLabel = statusMode === 'subset' ? 'partial' : (statusMode === 'offline' ? 'offline' : 'missing');
      const isActive = id === state.activeLang;
      const count = state.sessions[id] ? state.sessions[id].files.length : 0;

      const btn = document.createElement('button');
      btn.className = 'mc-lang-item' + (isActive ? ' active' : '');
      btn.style.setProperty('--item-stripe', m.stripe);
      btn.style.setProperty('--item-color', m.color);
      btn.innerHTML = `
        ${logoHtml(id, 26)}
        <span class="mc-lang-name">${esc(m.name)}${count ? ` <span style="opacity:0.65;font-size:11px;font-weight:400;">(${count})</span>` : ''}</span>
        <span class="mc-status-badge ${statusMode}" title="${esc(statusTitle)}">${statusLabel}</span>
        ${isActive ? '<span class="mc-check">✓</span>' : ''}
      `;
      btn.onclick = () => switchLanguage(id);
      el.langList.appendChild(btn);
    });
  }

  function toggleLangPopover(force) {
    closeMenu();
    state.langMenuOpen = force !== undefined ? force : !state.langMenuOpen;
    el.langPopover.classList.toggle('hidden', !state.langMenuOpen);
    el.btnLangPicker.setAttribute('aria-expanded', String(state.langMenuOpen));
    el.pickerArrow.textContent = state.langMenuOpen ? '▲' : '▼';
    if (state.langMenuOpen) renderLangPopover();
  }

  async function switchLanguage(langId) {
    toggleLangPopover(false);
    if (langId === state.activeLang) return;
    if (state.currentRunId) await stopRun();
    hideInlineError();
    saveCurrentSessionUiState();
    state.activeLang = langId;
    localStorage.setItem('mc_active_lang', langId);
    const s = sess(langId);
    restoreSessionUiState();
    await loadFiles(langId);
    if (!s.tabs.length) {
      if (s.files.length) {
        const order = langId === 'c'
          ? [...s.files].sort((a, b) => (a.path === 'Untitled2.c' ? -1 : b.path === 'Untitled2.c' ? 1 : a.path.localeCompare(b.path)))
          : s.files;
        for (const f of order.slice(0, 4)) await openFile(f.path, null, langId, false);
        const pref = s.tabs.find((x) => x.path === 'Untitled3.c') || s.tabs[0];
        if (pref) s.activePath = pref.path;
      } else {
        await createFileWithTemplate(langMeta(langId).defaultFile, langId);
      }
    }
    if (state.previewOpen && !['html', 'css', 'markdown'].includes(langId)) {
      state.previewOpen = false;
      el.previewCard.classList.add('hidden');
    } else if (state.previewOpen) refreshPreview();
    resetEditorSyncCache();
    renderAll();
    updateSuggestions();
    toast(`${langMeta(langId).name} workspace (${langId}/)`, 'ok');
  }

  // ----- File Operations -----
  async function openFile(relPath, jumpLine = null, langId = state.activeLang, doRender = true) {
    const s = sess(langId);
    let tab = s.tabs.find((x) => x.path === relPath);
    if (!tab) {
      try {
        const d = useOffline()
          ? window.MCOffline.readFile(langId, relPath)
          : await api(`/api/file?lang=${encodeURIComponent(langId)}&path=${encodeURIComponent(relPath)}`);
        tab = { path: d.path, name: d.name, language: langId, content: d.content, savedContent: d.content, dirty: false, problems: [] };
        s.tabs.push(tab);
      } catch (e) { toast(`Open failed: ${e.message}`, 'err'); return; }
    }
    s.activePath = tab.path;
    if (doRender && langId === state.activeLang) {
      resetEditorSyncCache();
      renderAll();
      if (jumpLine) jumpTo(jumpLine, 1);
      if (state.previewOpen) refreshPreview();
      updateSuggestions();
    }
  }

  async function createFileWithTemplate(filename, langId = state.activeLang) {
    const m = langMeta(langId);
    if (useOffline()) window.MCOffline.writeFile(langId, filename, m.template || '');
    else await api('/api/file', { method: 'POST', body: JSON.stringify({ lang: langId, path: filename, content: m.template || '' }) });
    await loadFiles(langId);
    await openFile(filename, null, langId, true);
    toast(`Created ${filename}`, 'ok');
  }

  async function saveActive(silent = false) {
    const tab = activeTab();
    if (!tab) return;
    try {
      if (useOffline()) window.MCOffline.writeFile(state.activeLang, tab.path, tab.content);
      else await api('/api/file', { method: 'POST', body: JSON.stringify({ lang: state.activeLang, path: tab.path, content: tab.content }) });
      tab.savedContent = tab.content;
      tab.dirty = false;
      renderTabs();
      updateHeaderAndStatus();
      await loadFiles(state.activeLang);
      if (!silent) toast(`Saved ${tab.name}`, 'ok');
    } catch (e) { toast(e.message, 'err'); }
  }

  function closeTab(relPath, ev) {
    if (ev) ev.stopPropagation();
    const s = sess();
    const idx = s.tabs.findIndex((x) => x.path === relPath);
    if (idx === -1) return;
    if (s.tabs[idx].dirty && !confirm(`Close "${s.tabs[idx].name}" without saving?`)) return;
    s.tabs.splice(idx, 1);
    if (s.activePath === relPath) {
      const next = s.tabs[Math.min(idx, s.tabs.length - 1)];
      s.activePath = next ? next.path : null;
    }
    hideInlineError();
    resetEditorSyncCache();
    renderAll();
  }

  function renderAll() {
    renderTabs();
    renderEditor();
    renderResources();
    updateHeaderAndStatus();
    renderLangPopover();
  }

  function renderTabs() {
    const s = sess();
    el.tabRow.innerHTML = '';
    s.tabs.forEach((tab) => {
      const d = document.createElement('div');
      d.className = 'mc-tab' + (tab.path === s.activePath ? ' active' : '');
      d.innerHTML = `<span>${tab.dirty ? '[*] ' : ''}${esc(tab.name)}</span><button class="mc-tab-close" title="Close">×</button>`;
      d.onclick = () => { s.activePath = tab.path; hideInlineError(); resetEditorSyncCache(); renderAll(); if (state.previewOpen) refreshPreview(); updateSuggestions(); };
      d.querySelector('.mc-tab-close').onclick = (e) => closeTab(tab.path, e);
      el.tabRow.appendChild(d);
    });
  }

  function renderEditor() {
    const tab = activeTab();
    if (!tab) {
      el.codeInput.value = '';
      el.codeHl.innerHTML = '';
      el.codeLinesBgInner.innerHTML = '';
      el.gutterInner.innerHTML = '<div class="mc-gutter-line active">1</div>';
      el.codeInput.disabled = true;
      renderErrorsTable([]);
      resetEditorSyncCache();
      return;
    }
    el.codeInput.disabled = false;
    el.codeInput.value = tab.content;
    resetEditorSyncCache();
    syncEditorState({ rehighlight: true, forceLines: true });
    renderErrorsTable(tab.problems || []);
  }

  function updateHeaderAndStatus() {
    const tab = activeTab();
    const langId = state.activeLang;
    const m = langMeta(langId);
    const rt = rtInfo(langId);
    el.mcTitle.textContent = `Master Coding - [${tab && tab.dirty ? '[*] ' : ''}${tab ? tab.name : 'No file'}]`;
    el.pickerHex.innerHTML = logoHtml(langId, 22);
    el.pickerHex.style.color = '';
    el.pickerLabel.textContent = m.name;

    const mode = rt ? (rt.statusMode || (rt.available ? 'offline' : 'online')) : 'offline';
    let verShort = rt && rt.version ? (rt.version.match(/(\d+\.\d+(?:\.\d+)?)/)?.[1] || rt.version.split(/\s+/)[0]) : 'offline';
    if (rt && rt.statusMode === 'subset') verShort = 'core';
    const dotColor = mode === 'offline' ? '#4ade80' : mode === 'subset' ? '#facc15' : '#94a3b8';
    const lbl = mode === 'offline' ? 'Offline' : mode === 'subset' ? 'Offline Engine' : 'Needs Server';
    el.stCompiler.innerHTML = `<span class="mc-st-dot" style="background:${dotColor};"></span>${lbl} | ${esc(m.short)} ${esc(verShort)}`;
  }

  // Tag-aware plain-text column range wrapper — NEVER corrupts <span class="..."> or misaligns columns!
  function wrapPlainRangeInHtml(htmlLine, startCol0, endCol0, cls) {
    if (endCol0 <= startCol0) return htmlLine;
    let out = '';
    let i = 0;
    let plainIdx = 0;
    let inMark = false;
    const n = htmlLine.length;

    while (i < n) {
      if (htmlLine[i] === '<') {
        const gt = htmlLine.indexOf('>', i);
        if (gt === -1) { out += htmlLine.slice(i); break; }
        const tag = htmlLine.slice(i, gt + 1);
        if (inMark && tag.startsWith('</')) {
          out += `</span>${tag}<span class="${cls}">`;
        } else if (inMark && !tag.startsWith('</')) {
          out += `</span>${tag}<span class="${cls}">`;
        } else {
          out += tag;
        }
        i = gt + 1;
        continue;
      }
      // Decode one visible character (handling HTML entities as 1 character!)
      let chunk = htmlLine[i];
      if (chunk === '&') {
        const semi = htmlLine.indexOf(';', i);
        if (semi !== -1 && semi - i <= 6) {
          chunk = htmlLine.slice(i, semi + 1);
          i = semi + 1;
        } else i++;
      } else i++;

      if (!inMark && plainIdx >= startCol0 && plainIdx < endCol0) {
        out += `<span class="${cls}">`;
        inMark = true;
      }
      out += chunk;
      plainIdx++;
      if (inMark && plainIdx >= endCol0) {
        out += '</span>';
        inMark = false;
      }
    }
    if (inMark) out += '</span>';
    return out;
  }

  // ----- Single-Source-of-Truth Cursor, Line, Error & Highlight Synchronization Engine -----
  function computeCursorMetrics(text, selStart, selEnd) {
    const len = text.length;
    const s = Math.max(0, Math.min(len, selStart || 0));
    const e = Math.max(s, Math.min(len, selEnd ?? s));
    let line = 1, lastNl = -1;
    for (let i = 0; i < s; i++) {
      if (text.charCodeAt(i) === 10) { line++; lastNl = i; }
    }
    let lineCount = line;
    for (let i = s; i < len; i++) {
      if (text.charCodeAt(i) === 10) lineCount++;
    }
    return { line, col: s - lastNl, selLen: e - s, lineCount, selStart: s, selEnd: e };
  }

  // Keep compiler error line numbers synchronized when lines are inserted/deleted above,
  // and clear stale markers on lines the user actively edited!
  function remapProblemsOnEdit(tab, oldText, newText) {
    if (!tab || !tab.problems || !tab.problems.length || oldText === newText) return false;
    const minLen = Math.min(oldText.length, newText.length);
    let prefix = 0;
    while (prefix < minLen && oldText.charCodeAt(prefix) === newText.charCodeAt(prefix)) prefix++;
    let oldEnd = oldText.length;
    let newEnd = newText.length;
    while (oldEnd > prefix && newEnd > prefix && oldText.charCodeAt(oldEnd - 1) === newText.charCodeAt(newEnd - 1)) {
      oldEnd--;
      newEnd--;
    }

    let editStartLine = 1;
    for (let i = 0; i < prefix; i++) if (oldText.charCodeAt(i) === 10) editStartLine++;
    let oldEditEndLine = editStartLine;
    for (let i = prefix; i < oldEnd; i++) if (oldText.charCodeAt(i) === 10) oldEditEndLine++;
    let newEditEndLine = editStartLine;
    for (let i = prefix; i < newEnd; i++) if (newText.charCodeAt(i) === 10) newEditEndLine++;
    const lineDelta = newEditEndLine - oldEditEndLine;

    const updated = [];
    for (const p of tab.problems) {
      if (p.line < editStartLine) {
        updated.push(p);
      } else if (p.line > oldEditEndLine) {
        updated.push({ ...p, line: p.line + lineDelta });
      }
      // Errors strictly inside the edited line range are cleared until recompile
    }
    const changed = updated.length !== tab.problems.length || lineDelta !== 0;
    tab.problems = updated;
    if (state.activeInlineErr && !updated.some((p) => p.line === state.activeInlineErr.line && p.message === state.activeInlineErr.message)) {
      hideInlineError();
    }
    if (changed) {
      renderErrorsTable(tab.problems);
      state.lastHlText = null;
      state.lastGutterSig = '';
    }
    return changed;
  }

  let _monoCanvasCtx = null;
  function measureCharWidth() {
    if (!_monoCanvasCtx) _monoCanvasCtx = document.createElement('canvas').getContext('2d');
    const cs = getComputedStyle(el.codeInput);
    _monoCanvasCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    return _monoCanvasCtx.measureText('M').width || (state.fontSize * 0.6);
  }

  function _setLayerActive(container, prevLn, nextLn, force) {
    const nodes = container.children;
    if (force) {
      for (let i = 0; i < nodes.length; i++) nodes[i].classList.remove('active');
    } else if (prevLn >= 1 && nodes[prevLn - 1]) {
      nodes[prevLn - 1].classList.remove('active');
    }
    if (nextLn >= 1 && nodes[nextLn - 1]) {
      nodes[nextLn - 1].classList.add('active');
    }
    return nextLn;
  }

  function updateActiveLineClasses(activeLn, force = false) {
    // Independent per-layer O(1) active tracking — IMPOSSIBLE for two layers to disagree!
    if (force || state.hlActiveLine !== activeLn) {
      state.hlActiveLine = _setLayerActive(el.codeHl, state.hlActiveLine, activeLn, force);
    }
    if (force || state.gutterActiveLine !== activeLn) {
      state.gutterActiveLine = _setLayerActive(el.gutterInner, state.gutterActiveLine, activeLn, force);
    }
    if (force || state.bgActiveLine !== activeLn) {
      state.bgActiveLine = _setLayerActive(el.codeLinesBgInner, state.bgActiveLine, activeLn, force);
    }
  }

  function syncWrappedHeights() {
    if (!state.wordWrap) return;
    const hlNodes = el.codeHl.children;
    const gNodes = el.gutterInner.children;
    const bNodes = el.codeLinesBgInner.children;
    const count = Math.min(hlNodes.length, gNodes.length, bNodes.length);
    for (let i = 0; i < count; i++) {
      const h = hlNodes[i].getBoundingClientRect().height;
      const px = `${h}px`;
      if (gNodes[i].style.height !== px) gNodes[i].style.height = px;
      if (bNodes[i].style.height !== px) bNodes[i].style.height = px;
    }
  }

  function syncHighlight(force = false) {
    const tab = activeTab();
    if (!tab) return;
    const code = el.codeInput.value;
    const probs = tab.problems || [];
    const probSig = probs.map((p) => `${p.line}:${p.col}:${p.severity}:${p.wrong}`).join('|');
    const cacheKey = `${state.activeLang}::${probSig}::${code}`;
    const m = computeCursorMetrics(code, el.codeInput.selectionStart, el.codeInput.selectionEnd);

    if (!force && cacheKey === state.lastHlText) {
      updateActiveLineClasses(m.line);
      syncScroll();
      return;
    }
    state.lastHlText = cacheKey;

    const hlRaw = window.highlightCode(code, state.activeLang);
    const plainLines = code.split('\n');
    const hlLines = hlRaw.split('\n');

    const errMap = new Map();
    const warnMap = new Map();
    const byLine = new Map();
    probs.forEach((p) => {
      if (!p.line || p.line < 1) return;
      if (p.severity === 'error') errMap.set(p.line, true);
      else warnMap.set(p.line, true);
      if (!byLine.has(p.line)) byLine.set(p.line, []);
      byLine.get(p.line).push(p);
    });

    const out = new Array(plainLines.length);
    for (let i = 0; i < plainLines.length; i++) {
      const ln = i + 1;
      const pLine = plainLines[i];
      let lineHtml = hlLines[i] !== undefined ? hlLines[i] : esc(pLine);

      // Apply exact tag-safe plain-text column wavy underline for every error/warning on this line
      const lineProbs = byLine.get(ln);
      if (lineProbs) {
        lineProbs.forEach((p) => {
          if (!p.wrong || p.wrong.length > 48) return;
          let sCol = Math.max(0, (p.col || 1) - 1);
          let eCol = sCol + p.wrong.length;
          if (pLine.includes(p.wrong)) {
            const atCol = pLine.indexOf(p.wrong, Math.max(0, sCol - p.wrong.length));
            const found = atCol !== -1 ? atCol : pLine.lastIndexOf(p.wrong);
            sCol = found;
            eCol = found + p.wrong.length;
          }
          eCol = Math.min(pLine.length, Math.max(sCol + 1, eCol));
          if (sCol < pLine.length) {
            lineHtml = wrapPlainRangeInHtml(lineHtml, sCol, eCol, 'mc-tok-err-hl');
          }
        });
      }

      const isErr = errMap.has(ln);
      const isWarn = !isErr && warnMap.has(ln);
      const isAct = ln === m.line;
      const cls = isErr
        ? (ln === state.flashErrLine ? 'mc-hl-line error error-flash' : 'mc-hl-line error')
        : isWarn ? 'mc-hl-line warning'
        : isAct ? 'mc-hl-line active'
        : 'mc-hl-line';
      // Ensure empty lines keep full height inside display:block span
      out[i] = `<span class="${cls}">${lineHtml || ' '}</span>`;
    }

    el.codeHl.innerHTML = out.join('');
    state.hlActiveLine = m.line;
    syncWrappedHeights();
    syncScroll();
  }

  // Exact GPU transform sync — NEVER clamped by scrollHeight mismatches or drifts during scroll!
  function syncScroll() {
    const st = el.codeInput.scrollTop;
    const sl = el.codeInput.scrollLeft;
    el.codeHl.style.transform = `translate3d(${-sl}px, ${-st}px, 0)`;
    el.codeLinesBgInner.style.transform = `translate3d(0, ${-st}px, 0)`;
    el.gutterInner.style.transform = `translate3d(0, ${-st}px, 0)`;
  }

  // Unlimited lines — fast cached diff signature + exact wrap height sync!
  function renderGutterAndLines(force = false) {
    const tab = activeTab();
    const val = el.codeInput.value;
    const m = computeCursorMetrics(val, el.codeInput.selectionStart, el.codeInput.selectionEnd);

    const errSet = new Set();
    const warnSet = new Set();
    ((tab && tab.problems) || []).forEach((p) => {
      if (p.severity === 'error') errSet.add(p.line);
      else warnSet.add(p.line);
    });

    const sig = `${m.lineCount}|${[...errSet].join(',')}|${[...warnSet].join(',')}|${state.wordWrap ? 1 : 0}`;
    if (!force && sig === state.lastGutterSig) {
      updateActiveLineClasses(m.line);
      syncWrappedHeights();
      syncScroll();
      return;
    }
    state.lastGutterSig = sig;

    const digits = Math.max(2, String(m.lineCount).length);
    el.gutter.style.minWidth = `${Math.max(46, digits * 10 + 22)}px`;

    const gParts = new Array(m.lineCount);
    const bParts = new Array(m.lineCount);
    for (let i = 1; i <= m.lineCount; i++) {
      const isErr = errSet.has(i);
      const isWarn = !isErr && warnSet.has(i);
      const isAct = i === m.line;
      const gCls = isErr ? 'mc-gutter-line error' : isWarn ? 'mc-gutter-line warning' : isAct ? 'mc-gutter-line active' : 'mc-gutter-line';
      const bCls = isErr
        ? (i === state.flashErrLine ? 'mc-bg-line error error-flash' : 'mc-bg-line error')
        : isWarn ? 'mc-bg-line warning'
        : isAct ? 'mc-bg-line active'
        : 'mc-bg-line';
      gParts[i - 1] = `<div class="${gCls}">${i}</div>`;
      bParts[i - 1] = `<div class="${bCls}"></div>`;
    }
    el.gutterInner.innerHTML = gParts.join('');
    el.codeLinesBgInner.innerHTML = bParts.join('');
    state.gutterActiveLine = m.line;
    state.bgActiveLine = m.line;
    syncWrappedHeights();
    syncScroll();
    state.flashErrLine = -1;
  }

  function updateCursor() {
    const m = computeCursorMetrics(el.codeInput.value, el.codeInput.selectionStart, el.codeInput.selectionEnd);
    el.stCursor.innerHTML = `Line: ${m.line} Col: ${m.col} &nbsp; Sel: ${m.selLen} &nbsp; Lines: ${m.lineCount} &nbsp; Insert`;
  }

  function ensureCaretVisible() {
    const tab = activeTab();
    if (!tab) return;
    const m = computeCursorMetrics(el.codeInput.value, el.codeInput.selectionStart, el.codeInput.selectionEnd);
    const lh = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--editor-line-height'), 10) || 23;
    const hlNode = el.codeHl.children[m.line - 1];
    const lineTop = hlNode ? (hlNode.offsetTop - 10) : ((m.line - 1) * lh);
    const lineBottom = lineTop + (hlNode ? hlNode.offsetHeight : lh);
    const viewH = el.codeInput.clientHeight || 200;
    const pad = lh;

    if (lineTop < el.codeInput.scrollTop + pad) {
      el.codeInput.scrollTop = Math.max(0, lineTop - pad);
    } else if (lineBottom > el.codeInput.scrollTop + viewH - pad) {
      el.codeInput.scrollTop = Math.max(0, lineBottom - viewH + pad * 1.5);
    }

    if (!state.wordWrap) {
      const charW = measureCharWidth();
      const caretX = (m.col - 1) * charW + 12;
      const viewW = el.codeInput.clientWidth || 300;
      if (caretX < el.codeInput.scrollLeft + 24) {
        el.codeInput.scrollLeft = Math.max(0, caretX - 36);
      } else if (caretX > el.codeInput.scrollLeft + viewW - 36) {
        el.codeInput.scrollLeft = Math.max(0, caretX - viewW + 64);
      }
    }
    syncScroll();
  }

  // Unified single-source-of-truth refresh for every edit, cursor move, resize, and keyboard toggle
  function syncEditorState({ rehighlight = false, forceLines = false, ensureVisible = false } = {}) {
    if (!activeTab()) return;
    if (rehighlight) syncHighlight(forceLines);
    renderGutterAndLines(forceLines);
    updateCursor();
    const m = computeCursorMetrics(el.codeInput.value, el.codeInput.selectionStart, el.codeInput.selectionEnd);
    updateActiveLineClasses(m.line, forceLines);
    if (ensureVisible) ensureCaretVisible();
    else syncScroll();
  }

  function showInlineError(p) {
    state.activeInlineErr = p;
    if (!p) { hideInlineError(); return; }
    const fixText = p.correct && p.correct !== 'Check line' ? ` → Fix: '${p.correct}'` : '';
    el.inlineErrorText.textContent = `Line ${p.line}, Col ${p.col || 1} — Wrong: '${p.wrong || '?'}'${fixText} · ${p.message}`;
    el.inlineErrorFix.style.display = p.correct && p.correct !== 'Check line' && !p.correct.startsWith('# define') ? 'inline-block' : 'none';
    el.inlineErrorStrip.classList.remove('hidden');
  }
  function hideInlineError() {
    state.activeInlineErr = null;
    el.inlineErrorStrip.classList.add('hidden');
  }

  function jumpTo(lineNum, colNum = 1, problemObj = null) {
    const lines = el.codeInput.value.split('\n');
    const ln = Math.max(1, Math.min(lineNum, lines.length));
    let pos = 0;
    for (let i = 0; i < ln - 1; i++) pos += lines[i].length + 1;
    const lineText = lines[ln - 1] || '';
    const lineEnd = pos + lineText.length;

    let selStart = Math.min(lineEnd, pos + Math.max(0, colNum - 1));
    let selEnd = selStart;
    if (problemObj && problemObj.wrong && lineText.includes(problemObj.wrong)) {
      const atCol = lineText.indexOf(problemObj.wrong, Math.max(0, (colNum - 1) - problemObj.wrong.length));
      const wIdx = atCol !== -1 ? atCol : lineText.lastIndexOf(problemObj.wrong);
      selStart = pos + wIdx;
      selEnd = selStart + problemObj.wrong.length;
    }

    el.codeInput.focus();
    el.codeInput.setSelectionRange(selStart, selEnd);

    state.flashErrLine = problemObj ? ln : -1;
    resetEditorSyncCache();
    syncEditorState({ rehighlight: true, forceLines: true });

    // Center error line vertically using real measured DOM offsetTop & scroll horizontally to exact column!
    const hlNode = el.codeHl.children[ln - 1];
    const lh = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--editor-line-height'), 10) || 23;
    const lineTop = hlNode ? (hlNode.offsetTop - 10) : ((ln - 1) * lh);
    const viewH = el.codeInput.clientHeight || 220;
    el.codeInput.scrollTop = Math.max(0, lineTop - viewH * 0.4);
    if (!state.wordWrap) {
      const charW = measureCharWidth();
      const targetX = (selStart - pos) * charW;
      const viewW = el.codeInput.clientWidth || 300;
      el.codeInput.scrollLeft = targetX < viewW * 0.65 ? 0 : Math.max(0, targetX - viewW * 0.4);
    } else {
      el.codeInput.scrollLeft = 0;
    }
    syncScroll();
    if (problemObj) showInlineError(problemObj);
  }

  // ----- Error Correction Table -----
  function renderErrorsTable(problems) {
    const errs = problems.filter((p) => p.severity === 'error');
    const warns = problems.filter((p) => p.severity === 'warning');
    el.pillCompiler.classList.toggle('has-err', errs.length > 0);
    el.pillCompiler.textContent = errs.length > 0 ? `${t('compiler')} (${errs.length})` : t('compiler');

    if (!problems.length) {
      el.errBanner.className = 'mc-err-banner ok';
      el.errBanner.textContent = '0 errors, 0 warnings — ready to compile & run!';
      el.errTableBody.innerHTML = '<tr><td colspan="5" style="color:#64748b;padding:12px;">No errors found. Press ⚙ (Compile / F9) or ▶ (Run / F5).</td></tr>';
      return;
    }

    el.errBanner.className = 'mc-err-banner' + (errs.length ? '' : ' ok');
    el.errBanner.textContent = errs.length
      ? `Total ${errs.length} error(s)${warns.length ? `, ${warns.length} warning(s)` : ''} — tap any row to jump cursor to that exact line`
      : `${warns.length} warning(s) found — you can still run the program`;

    el.errTableBody.innerHTML = '';
    problems.forEach((p) => {
      const isWarn = p.severity === 'warning';
      const tr = document.createElement('tr');
      tr.className = 'mc-err-row' + (isWarn ? ' warn' : '');
      if (isWarn) tr.style.background = '#fffbeb';
      const metaPrefix = p.category ? `[${p.category}] ` : '';
      const fileInfo = p.file ? `${p.file}:${p.line}:${p.col || 1}` : `Line ${p.line}`;
      tr.title = `${fileInfo} — tap to jump`;
      tr.innerHTML = `
        <td><strong>${p.line}</strong></td>
        <td>${p.col || 1}</td>
        <td><span class="mc-wrong-word" style="${isWarn ? 'color:#92400e;background:#fef3c7;' : ''}">${esc(p.wrong || '—')}</span></td>
        <td><span class="mc-correct-word" title="Tap to auto-fix">${esc(p.correct || 'Fix')}</span></td>
        <td>${esc(metaPrefix + (p.message || ''))}</td>
      `;
      tr.onclick = () => jumpTo(p.line, p.col || 1, p);
      tr.querySelector('.mc-correct-word').onclick = (e) => { e.stopPropagation(); applyQuickFix(p); };
      el.errTableBody.appendChild(tr);
    });
  }

  function applyQuickFix(p) {
    const tab = activeTab();
    if (!tab || !p || !p.correct) return;
    if (p.correct.startsWith('#include')) {
      if (!tab.content.includes(p.correct)) {
        pushHistory(tab, tab.content, el.codeInput.selectionStart, el.codeInput.selectionEnd);
        tab.content = p.correct + '\n' + tab.content;
        el.codeInput.value = tab.content;
        tab.dirty = true;
        hideInlineError();
        resetEditorSyncCache();
        renderTabs(); syncEditorState({ rehighlight: true, forceLines: true });
        toast(`Added ${p.correct}`, 'ok');
      }
      return;
    }
    if (p.correct === 'Check line' || p.correct.startsWith('# define') || p.correct.startsWith('int ')) {
      jumpTo(p.line, p.col || 1, p);
      return;
    }
    const lines = tab.content.split('\n');
    if (p.line >= 1 && p.line <= lines.length) {
      const ln = lines[p.line - 1];
      let nextLine = null;
      if (p.wrong && ln.includes(p.wrong)) {
        const idx = ln.lastIndexOf(p.wrong);
        nextLine = ln.slice(0, idx) + p.correct + ln.slice(idx + p.wrong.length);
      } else if (p.correct.endsWith(';')) {
        nextLine = ln.trimEnd() + ';';
      } else {
        jumpTo(p.line, p.col || 1, p);
        return;
      }
      pushHistory(tab, tab.content, el.codeInput.selectionStart, el.codeInput.selectionEnd);
      lines[p.line - 1] = nextLine;
      tab.content = lines.join('\n');
      el.codeInput.value = tab.content;
      tab.dirty = tab.content !== tab.savedContent;
      hideInlineError();
      resetEditorSyncCache();
      renderTabs(); syncEditorState({ rehighlight: true, forceLines: true });
      toast(`Fixed: ${p.wrong || ''} → ${p.correct}`, 'ok');
      runProgram(true);
    }
  }

  function switchPanel(name) {
    if (window.innerHeight <= 820 && !el.vkb.classList.contains('hidden')) {
      hideCustomKeyboard(true);
    }
    el.bottomCard.classList.remove('collapsed');
    document.querySelectorAll('.mc-pill-tab').forEach((b) => b.classList.toggle('active', b.dataset.panel === name));
    ['compiler', 'resources', 'log', 'debug', 'stdin', 'find', 'shell'].forEach((id) => {
      const node = $('panel' + id.charAt(0).toUpperCase() + id.slice(1));
      if (node) node.classList.toggle('active', id === name);
    });
    requestAnimationFrame(() => syncEditorState({ forceLines: true }));
  }

  // ----- SSE Streaming (Server Mode) -----
  async function consumeSSE(url, payload, controller, onEvent) {
    const full = url.startsWith('http') ? url : serverBase() + url;
    const res = await fetch(full, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let sep;
      while ((sep = buf.indexOf('\n\n')) !== -1) {
        const block = buf.slice(0, sep);
        buf = buf.slice(sep + 2);
        let ev = 'message', data = '';
        for (const ln of block.split('\n')) {
          if (ln.startsWith('event:')) ev = ln.slice(6).trim();
          else if (ln.startsWith('data:')) data += ln.slice(5).trim();
        }
        if (data) { try { onEvent(ev, JSON.parse(data)); } catch (_) {} }
      }
    }
  }

  function openConsoleOverlay(execPath) {
    state.consoleFinished = false;
    el.consolePath.textContent = execPath || 'Offline Console';
    el.consoleScreen.innerHTML = '';
    el.consoleStdinBar.style.display = useOffline() ? 'none' : 'flex';
    el.consoleOverlay.classList.remove('hidden');
  }
  function closeConsoleOverlay() {
    if (state.currentRunId) stopRun();
    el.consoleOverlay.classList.add('hidden');
  }
  function appendConsole(text, cls = '') {
    const s = document.createElement('span');
    if (cls) s.className = cls;
    s.textContent = text;
    el.consoleScreen.appendChild(s);
    el.consoleScreen.scrollTop = el.consoleScreen.scrollHeight;
  }

  async function stopRun() {
    if (state.currentRunId && !useOffline()) {
      await fetch(`${serverBase()}/api/run/stop`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ runId: state.currentRunId }) }).catch(() => {});
    }
    if (state.currentRunController) state.currentRunController.abort();
  }

  async function runProgram(compileOnly = false) {
    const tab = activeTab();
    if (!tab) return toast('Open or create a file first.', 'err');

    if (compileOnly && ['html', 'css'].includes(state.activeLang) && window.MCOffline) {
      // Let offline checker validate HTML/CSS syntax when pressing F9 Compile
      if (state.currentRunId) await stopRun();
      tab.problems = [];
      hideInlineError();
      resetEditorSyncCache();
      syncEditorState({ rehighlight: true, forceLines: true });
      renderErrorsTable([]);
      el.consoleOverlay.classList.add('hidden');
      switchPanel('log');
      const sHtml = sess();
      window.MCOffline.runOffline(state.activeLang, tab.path, tab.content, '', true, (ev, d) => {
        if (ev === 'problems') {
          tab.problems = d.items || [];
          renderErrorsTable(tab.problems);
          resetEditorSyncCache();
          syncEditorState({ rehighlight: true, forceLines: true });
        } else if (ev === 'exit') {
          const errs = d.errors || 0;
          const warns = d.warnings || 0;
          sHtml.compileLog = `Checker: Built-in ${state.activeLang.toUpperCase()} Syntax Checker (Offline)\nWorkspace: ${state.activeLang}/${tab.path}\nError Type: ${errs ? 'Compilation / Syntax Error' : 'None'}\n- Errors: ${errs}\n- Warnings: ${warns}`;
          el.compileLogPre.textContent = sHtml.compileLog;
          if (errs === 0) { switchPanel('log'); toast('Syntax clean — 0 errors!', 'ok'); }
          else {
            switchPanel('compiler');
            const firstErr = (tab.problems || []).find((p) => p.severity === 'error');
            if (firstErr) jumpTo(firstErr.line, firstErr.col || 1, firstErr);
            toast(`Found ${errs} syntax error(s)`, 'err');
          }
        }
      });
      return;
    }
    if (!compileOnly && ['html', 'css', 'markdown'].includes(state.activeLang)) {
      await saveActive(true);
      state.previewOpen = true;
      refreshPreview();
      return toast('Live Preview updated', 'ok');
    }
    if (state.activeLang === 'json') return formatAstyle();

    if (state.currentRunId) await stopRun();
    tab.problems = [];
    hideInlineError();
    resetEditorSyncCache();
    syncEditorState({ rehighlight: true, forceLines: true });
    renderErrorsTable([]);

    const s = sess();
    let compilerText = 'Local Offline Compiler';
    let lastErrs = 0, lastWarns = 0, compileMs = 0, execLabel = `${state.activeLang}/${tab.path}`;
    let rawPhpOut = '';

    if (!compileOnly) openConsoleOverlay(execLabel);
    else { el.consoleOverlay.classList.add('hidden'); switchPanel('log'); el.compileLogPre.textContent = 'Compiling / checking syntax...'; }

    const onEvent = (ev, d) => {
      if (ev === 'status') {
        state.currentRunId = d.runId;
        if (d.compiler) compilerText = d.compiler;
        if (d.execLabel) { execLabel = d.execLabel; el.consolePath.textContent = execLabel; }
      } else if (ev === 'problems') {
        tab.problems = d.items || [];
        lastErrs = d.errors || 0;
        lastWarns = d.warnings || 0;
        compileMs = d.compileMs || 0;
        renderErrorsTable(tab.problems);
        resetEditorSyncCache();
        syncEditorState({ rehighlight: true, forceLines: true });
      } else if (ev === 'stdout') {
        if (!compileOnly) appendConsole(d.data);
        if (state.activeLang === 'php') rawPhpOut += d.data;
      } else if (ev === 'stderr') {
        if (!compileOnly) appendConsole(d.data, 'mc-con-err');
      } else if (ev === 'exit') {
        const isUnavailable = d.stage === 'setup' || d.errorType === 'unavailable';
        if (!isUnavailable) {
          tab.savedContent = tab.content;
          tab.dirty = false;
        }
        renderTabs();
        updateHeaderAndStatus();
        compileMs = d.compileMs || compileMs;
        const checkSec = (compileMs / 1000).toFixed(2);
        const runSec = ((d.durationMs || 0) / 1000).toFixed(3);
        const errs = d.stage === 'compile' ? (d.errors ?? lastErrs) : (d.code === 0 ? 0 : lastErrs || 1);
        const warns = d.warnings ?? lastWarns;
        const errTypeLabel =
          d.errorType === 'unavailable' ? 'Toolchain Not Installed'
          : d.errorType === 'timeout' ? 'Execution Timeout'
          : d.errorType === 'compile_error' ? 'Compilation / Syntax Error'
          : d.errorType === 'runtime_error' ? 'Runtime Error'
          : (d.code === 0 ? 'None' : (d.stage === 'compile' ? 'Compilation / Syntax Error' : 'Runtime Error'));

        s.compileLog = `Compiler: ${compilerText}\nWorkspace: ${state.activeLang}/${tab.path}\nError Type: ${errTypeLabel}\n\nCheck results...\n--------\n- Errors: ${errs}\n- Warnings: ${warns}\n- Check time: ${checkSec}s`;
        s.debugLog = `Last Execution Summary\n----------------------\nLanguage: ${langMeta(state.activeLang).name}\nFile: ${state.activeLang}/${tab.path}\nCompiler: ${compilerText}\nStage: ${d.stage}\nError Type: ${errTypeLabel}\nExit Code: ${d.code}\nCompile Time: ${checkSec}s\nRun Time: ${runSec}s`;
        el.compileLogPre.textContent = s.compileLog;
        el.debugPre.textContent = s.debugLog;

        if (isUnavailable) {
          switchPanel('log');
          toast('Toolchain not installed locally — see Compiler Log', 'err');
        } else if (d.stage === 'compile' && d.code !== 0) {
          if (!compileOnly) el.consoleOverlay.classList.add('hidden');
          switchPanel('compiler');
          // AUTOMATICALLY jump cursor to the FIRST error line & highlight it straight across in red!
          const firstErr = (tab.problems || []).find((p) => p.severity === 'error') || (tab.problems || [])[0];
          if (firstErr) jumpTo(firstErr.line, firstErr.col || 1, firstErr);
          toast(`Compilation Error: ${errs} error(s) — cursor moved to line`, 'err');
        } else if (compileOnly) {
          if (errs === 0) { switchPanel('log'); toast('Compiled cleanly — 0 errors!', 'ok'); }
          else {
            switchPanel('compiler');
            const firstErr = (tab.problems || []).find((p) => p.severity === 'error');
            if (firstErr) jumpTo(firstErr.line, firstErr.col || 1, firstErr);
            toast(`${errTypeLabel}: ${errs} error(s)`, 'err');
          }
        } else {
          state.consoleFinished = true;
          el.consoleStdinBar.style.display = 'none';
          const exitNote = d.code === 0 ? '' : ` [${errTypeLabel}]`;
          appendConsole(`\n--------------------------------\nProcess exited after ${runSec} seconds with return value ${d.code}${exitNote}\nPress any key / tap Close to continue . . .`, d.code === 0 ? 'mc-con-exit' : 'mc-con-err');
          if (d.code !== 0) toast(`${errTypeLabel} (exit ${d.code})`, 'err');
          if (state.activeLang === 'php' && /<(html|body|div|h1|h2|p|table)\b/i.test(rawPhpOut)) {
            state.previewOpen = true;
            showHtmlPreview(rawPhpOut, `PHP Preview · ${tab.name}`);
          }
        }
      }
    };

    if (useOffline()) {
      window.MCOffline.writeFile(state.activeLang, tab.path, tab.content);
      await window.MCOffline.runOffline(state.activeLang, tab.path, tab.content, el.stdinBox.value || '', compileOnly, onEvent);
      state.currentRunId = null;
      loadFiles(state.activeLang);
      return;
    }

    const controller = new AbortController();
    state.currentRunController = controller;
    try {
      await consumeSSE('/api/run/stream', { lang: state.activeLang, language: state.activeLang, path: tab.path, code: tab.content, stdin: el.stdinBox.value || '', save: true, compileOnly }, controller, onEvent);
    } catch (e) {
      if (e.name !== 'AbortError') {
        const msg = `[Error] ${e.message}`;
        s.compileLog = `Compile failed: ${msg}`;
        el.compileLogPre.textContent = s.compileLog;
        if (!compileOnly) appendConsole(`\n${msg}\n`, 'mc-con-err');
        toast(e.message, 'err');
      }
    } finally {
      state.currentRunId = null;
      state.currentRunController = null;
      loadFiles(state.activeLang);
    }
  }

  async function sendConsoleInput() {
    const val = el.consoleStdinInput.value;
    if (!state.currentRunId || useOffline()) return;
    el.consoleStdinInput.value = '';
    await fetch(`${serverBase()}/api/run/input`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ runId: state.currentRunId, input: val + '\n' }) }).catch(() => {});
  }

  // ----- AStyle Format (works offline too!) -----
  function formatLocalBrace(code, lang) {
    if (lang === 'json') return JSON.stringify(JSON.parse(code), null, 2) + '\n';
    if (['python', 'ruby', 'bash', 'markdown'].includes(lang)) return code.split('\n').map((l) => l.trimEnd()).join('\n').trimEnd() + '\n';
    let indent = 0;
    return code.split('\n').map((raw) => {
      const s = raw.trim();
      if (!s) return '';
      if (/^[}\])]/.test(s)) indent = Math.max(0, indent - 1);
      const line = '    '.repeat(indent) + s;
      const cl = s.replace(/\/\/.*$/, '').replace(/"(?:\\.|[^"\\])*"/g, '');
      const o = (cl.match(/\{/g) || []).length;
      let c = (cl.match(/\}/g) || []).length;
      if (s.startsWith('}')) c = Math.max(0, c - 1);
      indent = Math.max(0, indent + o - c);
      return line;
    }).join('\n') + '\n';
  }

  async function formatAstyle() {
    const tab = activeTab();
    if (!tab) return;
    try {
      const formatted = useOffline()
        ? formatLocalBrace(tab.content, state.activeLang)
        : (await api('/api/format/code', { method: 'POST', body: JSON.stringify({ content: tab.content, language: state.activeLang }) })).formatted;
      const prev = tab.content;
      pushHistory(tab, prev, el.codeInput.selectionStart, el.codeInput.selectionEnd);
      tab.content = formatted;
      el.codeInput.value = tab.content;
      tab.dirty = tab.content !== tab.savedContent;
      remapProblemsOnEdit(tab, prev, tab.content);
      resetEditorSyncCache();
      syncEditorState({ rehighlight: true, forceLines: true, ensureVisible: true });
      renderTabs();
      toast('Code formatted (AStyle)', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  }

  // ----- Live Preview -----
  function showHtmlPreview(html, title = 'Live Preview') {
    el.previewCard.classList.remove('hidden');
    el.previewTitle.textContent = title;
    el.previewFrame.style.display = 'block';
    el.mdBody.style.display = 'none';
    el.previewFrame.srcdoc = html;
  }

  function refreshPreview() {
    const tab = activeTab();
    if (!state.previewOpen || !tab) { el.previewCard.classList.add('hidden'); return; }
    el.previewCard.classList.remove('hidden');
    if (state.activeLang === 'markdown') {
      el.previewTitle.textContent = `Markdown · ${tab.name}`;
      el.previewFrame.style.display = 'none';
      el.mdBody.style.display = 'block';
      el.mdBody.innerHTML = esc(tab.content).replace(/^# (.+)$/gm, '<h1>$1</h1>').replace(/^## (.+)$/gm, '<h2>$1</h2>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\n/g, '<br/>');
    } else if (state.activeLang === 'css') {
      showHtmlPreview(`<!doctype html><html><head><style>${tab.content}</style></head><body><h1>CSS Live Preview</h1><p>Editing ${esc(tab.name)}</p><button>Button</button></body></html>`, `CSS · ${tab.name}`);
    } else showHtmlPreview(tab.content, `Live Preview · ${tab.name}`);
  }

  // ----- Modals -----
  function showModal(title, htmlContent, okLabel, onOk) {
    el.modalTitle.textContent = title;
    el.modalBody.innerHTML = htmlContent;
    el.modalOk.textContent = okLabel;
    el.modalOk.style.display = okLabel ? 'inline-flex' : 'none';
    el.modalBg.classList.remove('hidden');
    const close = () => el.modalBg.classList.add('hidden');
    el.modalCancel.onclick = close;
    el.modalOk.onclick = async () => { if (await onOk(close)) close(); };
  }

  function serverSettingsModal() {
    const cur = localStorage.getItem('mc_server_url') || '';
    showModal('Local Compiler Server (Optional)', `
      <p style="margin:0;font-size:12.5px;color:#475569;line-height:1.5;">
        By default the Android APK runs <strong>standalone offline</strong> (HTML/CSS/JS, TypeScript, Android SQLite, and built-in C/C++/Python engine).<br/><br/>
        To compile with <strong>full GCC, G++, OpenJDK, Go, Rust, .NET C#, PHP, Ruby, Dart</strong>, enter your PC or Termux server URL below (e.g. <code>http://127.0.0.1:8080</code> or <code>http://192.168.1.5:8080</code>):
      </p>
      <label>Server URL (leave empty for Standalone Offline APK)
        <input id="mSrv" type="text" placeholder="http://127.0.0.1:8080" value="${esc(cur)}" />
      </label>
    `, 'Save & Reload', () => {
      const val = $('mSrv').value.trim().replace(/\/+$/, '');
      if (val) localStorage.setItem('mc_server_url', val);
      else localStorage.removeItem('mc_server_url');
      location.reload();
      return true;
    });
  }

  function newFilePrompt() {
    const m = langMeta(state.activeLang);
    const s = sess();
    let n = 1, suggested = `Untitled${n}${m.ext}`;
    while (s.files.some((f) => f.path === suggested)) { n++; suggested = `Untitled${n}${m.ext}`; }
    showModal(`New ${m.name} File`, `
      <div style="font-size:12px;color:#2563eb;background:#e6f0fd;padding:6px 10px;border-radius:8px;font-family:var(--font-mono);">Saving inside: ${esc(state.activeLang)}/</div>
      <label>File Name<input id="mName" type="text" value="${esc(suggested)}" /></label>
    `, 'Create', async () => {
      const name = $('mName').value.trim();
      if (!name) return false;
      await createFileWithTemplate(name, state.activeLang);
      return true;
    });
    setTimeout(() => { $('mName') && $('mName').focus(); }, 20);
  }

  function openFileModal() {
    const s = sess(), m = langMeta(state.activeLang);
    const rows = s.files.map((f) => `<div class="mc-res-item" data-open="${esc(f.path)}">${logoHtml(state.activeLang, 22)}<span class="mc-res-name">${esc(f.path)}</span></div>`).join('');
    showModal(`Open ${m.name} File (${state.activeLang}/)`, `<div style="display:flex;flex-direction:column;gap:6px;max-height:50vh;overflow-y:auto;">${rows || '<p>No files yet.</p>'}</div>`, '', () => true);
    el.modalBody.querySelectorAll('[data-open]').forEach((row) => {
      row.onclick = () => { openFile(row.getAttribute('data-open')); el.modalBg.classList.add('hidden'); };
    });
  }

  function renameFilePrompt(oldPath) {
    showModal('Rename File', `<label>New Name<input id="mRen" type="text" value="${esc(oldPath)}" /></label>`, 'Rename', async () => {
      const next = $('mRen').value.trim();
      if (!next || next === oldPath) return false;
      if (useOffline()) window.MCOffline.renameFile(state.activeLang, oldPath, next);
      else await api('/api/rename', { method: 'POST', body: JSON.stringify({ lang: state.activeLang, oldPath, newPath: next }) });
      const s = sess();
      const tab = s.tabs.find((x) => x.path === oldPath);
      if (tab) { tab.path = next; tab.name = next.split('/').pop(); if (s.activePath === oldPath) s.activePath = next; }
      await loadFiles(state.activeLang); renderAll();
      toast(`Renamed to ${next}`, 'ok');
      return true;
    });
  }

  async function deleteFilePrompt(path) {
    if (!confirm(`Delete "${state.activeLang}/${path}" permanently?`)) return;
    if (useOffline()) window.MCOffline.deleteFile(state.activeLang, path);
    else await api(`/api/file?lang=${encodeURIComponent(state.activeLang)}&path=${encodeURIComponent(path)}`, { method: 'DELETE' });
    const s = sess();
    const idx = s.tabs.findIndex((x) => x.path === path);
    if (idx !== -1) s.tabs.splice(idx, 1);
    if (s.activePath === path) s.activePath = s.tabs[0] ? s.tabs[0].path : null;
    await loadFiles(state.activeLang); renderAll();
    toast(`Deleted ${path}`, 'ok');
  }

  function newFolderPrompt() {
    if (useOffline()) { toast('Subfolders supported when connected to PC/Termux server.', 'err'); return; }
    showModal(`New Folder (${state.activeLang}/)`, `<label>Folder Name<input id="mFld" type="text" value="src" /></label>`, 'Create', async () => {
      const p = $('mFld').value.trim();
      if (!p) return false;
      await api('/api/mkdir', { method: 'POST', body: JSON.stringify({ lang: state.activeLang, path: p }) });
      await loadFiles(state.activeLang);
      toast(`Created folder ${p}`, 'ok');
      return true;
    });
  }

  function goToLinePrompt() {
    showModal('Go to Line', `<label>Line Number<input id="mLn" type="number" min="1" value="1" /></label>`, 'Go', () => {
      const n = parseInt($('mLn').value, 10);
      if (n > 0) jumpTo(n, 1);
      return true;
    });
  }

  // ----- Reliable Per-Tab Undo / Redo Stack (works deterministically on Android WebView) -----
  function ensureHistory(tab) {
    if (!tab) return null;
    if (!Array.isArray(tab.undoStack)) tab.undoStack = [];
    if (!Array.isArray(tab.redoStack)) tab.redoStack = [];
    return tab;
  }

  function pushHistory(tab, value, selStart, selEnd) {
    if (!ensureHistory(tab)) return;
    const last = tab.undoStack[tab.undoStack.length - 1];
    if (last && last.v === value) return;
    tab.undoStack.push({ v: value, s: selStart, e: selEnd });
    if (tab.undoStack.length > 150) tab.undoStack.shift();
    tab.redoStack.length = 0;
  }

  function applyHistoryEntry(tab, entry) {
    const ta = el.codeInput;
    const prev = tab.content;
    tab.content = entry.v;
    ta.value = entry.v;
    ta.focus();
    const s = Math.max(0, Math.min(entry.v.length, entry.s));
    const e = Math.max(s, Math.min(entry.v.length, entry.e));
    ta.setSelectionRange(s, e);
    remapProblemsOnEdit(tab, prev, entry.v);
    tab.dirty = tab.content !== tab.savedContent;
    resetEditorSyncCache();
    renderTabs();
    updateHeaderAndStatus();
    syncEditorState({ rehighlight: true, forceLines: true, ensureVisible: true });
    updateSuggestions();
  }

  function applyUndo() {
    const tab = ensureHistory(activeTab());
    if (!tab) return;
    if (tab.undoStack.length) {
      const ta = el.codeInput;
      tab.redoStack.push({ v: ta.value, s: ta.selectionStart, e: ta.selectionEnd });
      const prev = tab.undoStack.pop();
      applyHistoryEntry(tab, prev);
      toast('Undo');
    } else {
      document.execCommand('undo');
      requestAnimationFrame(() => syncEditorState({ rehighlight: true, ensureVisible: true }));
    }
  }

  function applyRedo() {
    const tab = ensureHistory(activeTab());
    if (!tab) return;
    if (tab.redoStack.length) {
      const ta = el.codeInput;
      tab.undoStack.push({ v: ta.value, s: ta.selectionStart, e: ta.selectionEnd });
      const next = tab.redoStack.pop();
      applyHistoryEntry(tab, next);
      toast('Redo');
    } else {
      document.execCommand('redo');
      requestAnimationFrame(() => syncEditorState({ rehighlight: true, ensureVisible: true }));
    }
  }

  // ----- Exact 7-Row Realistic Computer Programmer Keyboard -----
  function syncVkbModUI() {
    el.vkb.classList.toggle('shift-on', state.vkbShift);
    el.vkb.querySelectorAll('[data-mod="ctrl"]').forEach((b) => b.classList.toggle('active-mod', state.vkbCtrl));
    el.vkb.querySelectorAll('[data-mod="shift"]').forEach((b) => b.classList.toggle('active-mod', state.vkbShift));
    el.vkb.querySelectorAll('[data-mod="caps"]').forEach((b) => b.classList.toggle('active-mod', state.vkbCaps));
    $('btnCtrlKeys').classList.toggle('active', !el.vkb.classList.contains('hidden'));
    const mods = [];
    if (state.vkbCtrl) mods.push('CTRL');
    if (state.vkbShift) mods.push('SHIFT');
    if (state.vkbCaps) mods.push('CAPS');
    el.vkbModBadge.textContent = mods.join(' + ');
    syncKeyboardInputMode();
  }

  function getCurrentWordInfo() {
    const val = el.codeInput.value, pos = el.codeInput.selectionStart;
    const m = val.slice(0, pos).match(/([a-zA-Z_][a-zA-Z0-9_]*)$/);
    return m ? { word: m[1], start: pos - m[1].length, end: pos } : { word: '', start: pos, end: pos };
  }

  let sugRaf = null;
  function updateSuggestions() {
    if (el.vkb.classList.contains('hidden')) return;
    if (sugRaf) return;
    sugRaf = requestAnimationFrame(() => {
      sugRaf = null;
      const { word } = getCurrentWordInfo();
      const sample = el.codeInput.value.length > 15000 ? el.codeInput.value.slice(0, 15000) : el.codeInput.value;
      const idents = new Set((sample.match(/\b[a-zA-Z_][a-zA-Z0-9_]{1,}\b/g) || []));
      const defaults = {
        c: ['printf', 'scanf', 'include', 'enum', 'struct', 'return', 'main', 'int', 'void'],
        cpp: ['cout', 'cin', 'vector', 'string', 'include', 'return', 'namespace', 'using'],
        python: ['print', 'input', 'def', 'return', 'import', 'range', 'for', 'if', 'class'],
        java: ['System', 'println', 'public', 'static', 'void', 'main', 'class', 'String'],
      };
      (defaults[state.activeLang] || []).forEach((w) => idents.add(w));
      const list = [...idents].filter((w) => !word || w.toLowerCase().startsWith(word.toLowerCase())).slice(0, 6);
      el.vkbSuggestions.innerHTML = '';
      (list.length ? list : ['main', 'return', 'print']).slice(0, 5).forEach((s) => {
        const b = document.createElement('button');
        b.className = 'mc-sug-chip';
        b.textContent = s;
        b.onpointerdown = (e) => {
          e.preventDefault();
          const info = getCurrentWordInfo();
          const tab = activeTab();
          if (tab) pushHistory(tab, el.codeInput.value, el.codeInput.selectionStart, el.codeInput.selectionEnd);
          el.codeInput.focus();
          el.codeInput.setRangeText(s, info.start, info.end, 'end');
          el.codeInput.dispatchEvent(new Event('input'));
          updateSuggestions();
        };
        el.vkbSuggestions.appendChild(b);
      });
    });
  }

  function insertTextAtCursor(txt, selMode = 'end') {
    const ta = el.codeInput;
    const tab = activeTab();
    if (tab) pushHistory(tab, ta.value, ta.selectionStart, ta.selectionEnd);
    state.goalCol = null;
    ta.focus();
    ta.setRangeText(txt, ta.selectionStart, ta.selectionEnd, selMode);
    ta.dispatchEvent(new Event('input'));
    updateSuggestions();
    if (!state.useSysKb && window.MasterCodingAndroid && window.MasterCodingAndroid.hideSoftKeyboard) {
      try { window.MasterCodingAndroid.hideSoftKeyboard(); } catch (_) {}
    }
  }

  function prevWordBoundary(val, pos) {
    let i = Math.max(0, pos);
    while (i > 0 && /\s/.test(val[i - 1])) i--;
    if (i > 0 && /\w/.test(val[i - 1])) {
      while (i > 0 && /\w/.test(val[i - 1])) i--;
    } else if (i > 0) {
      while (i > 0 && !/\w/.test(val[i - 1]) && !/\s/.test(val[i - 1])) i--;
    }
    return i;
  }

  function nextWordBoundary(val, pos) {
    let i = Math.max(0, Math.min(val.length, pos));
    if (i < val.length && /\w/.test(val[i])) {
      while (i < val.length && /\w/.test(val[i])) i++;
    } else if (i < val.length && !/\s/.test(val[i])) {
      while (i < val.length && !/\w/.test(val[i]) && !/\s/.test(val[i])) i++;
    }
    while (i < val.length && /\s/.test(val[i])) i++;
    return i;
  }

  function moveCursor(dir) {
    const ta = el.codeInput, val = ta.value;
    const hasSel = ta.selectionStart !== ta.selectionEnd;
    const isBack = ta.selectionDirection === 'backward';
    const activeEnd = isBack ? ta.selectionStart : ta.selectionEnd;
    const anchor = isBack ? ta.selectionEnd : ta.selectionStart;
    let pos = activeEnd;

    if (dir === 'left') {
      state.goalCol = null;
      if (state.vkbCtrl) pos = prevWordBoundary(val, activeEnd);
      else if (hasSel && !state.vkbShift) pos = ta.selectionStart;
      else pos = Math.max(0, activeEnd - 1);
    } else if (dir === 'right') {
      state.goalCol = null;
      if (state.vkbCtrl) pos = nextWordBoundary(val, activeEnd);
      else if (hasSel && !state.vkbShift) pos = ta.selectionEnd;
      else pos = Math.min(val.length, activeEnd + 1);
    } else if (dir === 'home') {
      state.goalCol = null;
      if (state.vkbCtrl) {
        pos = 0;
      } else {
        const ls = val.lastIndexOf('\n', activeEnd - 1) + 1;
        const nl = val.indexOf('\n', ls);
        const lineText = val.slice(ls, nl === -1 ? val.length : nl);
        const indentLen = (lineText.match(/^[ \t]*/) || [''])[0].length;
        const firstCode = ls + indentLen;
        // Smart PC Home: toggle between first non-whitespace char and column 0
        pos = (activeEnd === firstCode) ? ls : firstCode;
      }
    } else if (dir === 'end') {
      state.goalCol = null;
      if (state.vkbCtrl) pos = val.length;
      else { const nl = val.indexOf('\n', activeEnd); pos = nl === -1 ? val.length : nl; }
    } else if (dir === 'up' || dir === 'down') {
      const ls = val.lastIndexOf('\n', activeEnd - 1) + 1;
      const curCol = activeEnd - ls;
      if (state.goalCol === null) state.goalCol = curCol;
      const targetCol = state.goalCol;
      if (dir === 'up') {
        if (ls === 0) pos = 0;
        else { const pls = val.lastIndexOf('\n', ls - 2) + 1; pos = Math.min(ls - 1, pls + targetCol); }
      } else {
        const nl = val.indexOf('\n', activeEnd);
        if (nl === -1) pos = val.length;
        else { const nnl = val.indexOf('\n', nl + 1); pos = Math.min(nnl === -1 ? val.length : nnl, nl + 1 + targetCol); }
      }
    }

    ta.focus();
    if (state.vkbShift) {
      ta.setSelectionRange(Math.min(anchor, pos), Math.max(anchor, pos), pos < anchor ? 'backward' : 'forward');
    } else {
      ta.setSelectionRange(pos, pos);
    }
    if (state.vkbCtrl) { state.vkbCtrl = false; syncVkbModUI(); }
    syncEditorState({ ensureVisible: true });
    updateSuggestions();
  }

  function currentLineRange(val, pos) {
    const start = val.lastIndexOf('\n', pos - 1) + 1;
    const nl = val.indexOf('\n', pos);
    return { start, end: nl === -1 ? val.length : nl, nl };
  }

  async function copyToClipboard(txt) {
    if (window.MasterCodingAndroid && window.MasterCodingAndroid.copyText) {
      try { window.MasterCodingAndroid.copyText(txt); return; } catch (_) {}
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(txt).catch(() => {});
    }
  }

  async function handleCtrlCombo(keyLow) {
    const ta = el.codeInput;
    const tab = activeTab();
    if (keyLow === 's') await saveActive(false);
    else if (keyLow === 'a') { ta.focus(); ta.select(); syncEditorState(); toast('Selected all'); }
    else if (keyLow === 'c') {
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (sel) {
        await copyToClipboard(sel);
        toast('Copied');
      } else {
        const lr = currentLineRange(ta.value, ta.selectionStart);
        await copyToClipboard(ta.value.slice(lr.start, lr.end) + '\n');
        toast('Copied line');
      }
    } else if (keyLow === 'x') {
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (sel) {
        await copyToClipboard(sel);
        if (tab) pushHistory(tab, ta.value, ta.selectionStart, ta.selectionEnd);
        ta.setRangeText('', ta.selectionStart, ta.selectionEnd, 'end');
        ta.dispatchEvent(new Event('input'));
        toast('Cut');
      } else {
        const lr = currentLineRange(ta.value, ta.selectionStart);
        const cutEnd = lr.nl === -1 ? lr.end : lr.nl + 1;
        await copyToClipboard(ta.value.slice(lr.start, cutEnd));
        if (tab) pushHistory(tab, ta.value, ta.selectionStart, ta.selectionEnd);
        ta.setRangeText('', lr.start, cutEnd, 'start');
        ta.dispatchEvent(new Event('input'));
        toast('Cut line');
      }
    } else if (keyLow === 'v') {
      const txt = (window.MasterCodingAndroid && window.MasterCodingAndroid.getClipboard)
        ? window.MasterCodingAndroid.getClipboard()
        : (navigator.clipboard && navigator.clipboard.readText ? await navigator.clipboard.readText().catch(() => '') : '');
      if (txt) insertTextAtCursor(txt);
    } else if (keyLow === 'z') {
      applyUndo();
    } else if (keyLow === 'y') {
      applyRedo();
    } else if (keyLow === 'd') {
      // Ctrl+D: duplicate current line (like VS Code / Dev-C++)
      const lr = currentLineRange(ta.value, ta.selectionStart);
      const lineStr = ta.value.slice(lr.start, lr.end);
      if (tab) pushHistory(tab, ta.value, ta.selectionStart, ta.selectionEnd);
      ta.focus();
      ta.setRangeText('\n' + lineStr, lr.end, lr.end, 'end');
      ta.dispatchEvent(new Event('input'));
      toast('Line duplicated');
    } else if (keyLow === '=' || keyLow === '+') {
      state.fontSize = Math.min(24, state.fontSize + 1); localStorage.setItem('mc_font', state.fontSize); applyPrefs();
    } else if (keyLow === '-') {
      state.fontSize = Math.max(11, state.fontSize - 1); localStorage.setItem('mc_font', state.fontSize); applyPrefs();
    } else if (keyLow === '0') {
      state.fontSize = 14; localStorage.setItem('mc_font', state.fontSize); applyPrefs();
    } else if (keyLow === 'f') openFind();
    else if (keyLow === 'n') newFilePrompt();
    else if (keyLow === 'o') openFileModal();
    else if (keyLow === 'g') goToLinePrompt();
    else if (keyLow === '/') toggleComment();
    else if (keyLow === 'enter') runProgram(false);
    state.vkbCtrl = false;
    syncVkbModUI();
  }

  function handleVkbKey(btn) {
    const mod = btn.dataset.mod;
    if (mod === 'ctrl') { state.vkbCtrl = !state.vkbCtrl; syncVkbModUI(); return; }
    if (mod === 'shift') { state.vkbShift = !state.vkbShift; syncVkbModUI(); return; }
    if (mod === 'caps') { state.vkbCaps = !state.vkbCaps; syncVkbModUI(); return; }
    const act = btn.dataset.act;
    if (act) {
      if (act === 'esc') {
        if (!el.consoleOverlay.classList.contains('hidden')) closeConsoleOverlay();
        else if (!el.modalBg.classList.contains('hidden')) el.modalBg.classList.add('hidden');
        closeMenu(); toggleLangPopover(false); el.findBar.classList.add('hidden'); hideInlineError();
        if (state.vkbCtrl || state.vkbShift) { state.vkbCtrl = false; state.vkbShift = false; syncVkbModUI(); }
        return;
      }
      if (act === 'hide') { hideCustomKeyboard(true); return; }
      if (act === 'compact') { el.vkb.classList.toggle('compact'); requestAnimationFrame(() => { syncWrappedHeights(); syncEditorState({ ensureVisible: true }); }); return; }
      if (act === 'f1') { toast('F9: Compile · F10: Run · F11: Compile & Run · F5: Run · F6: Preview · F7: Format · F8: Shell · Ctrl+S: Save'); return; }
      if (act === 'f2') { const t0 = activeTab(); if (t0) renameFilePrompt(t0.path); else toast('Open a file first', 'err'); return; }
      if (act === 'f3') { if (el.findBar.classList.contains('hidden') || !el.findInput.value) openFind(); else stepFind(1); return; }
      if (act === 'f4') { toggleLangPopover(); return; }
      if (act === 'f5' || act === 'f10' || act === 'f11') { runProgram(false); return; }
      if (act === 'f6') {
        if (['html', 'css', 'markdown'].includes(state.activeLang)) { state.previewOpen = !state.previewOpen; refreshPreview(); }
        else toast('Live Preview is for HTML / CSS / Markdown');
        return;
      }
      if (act === 'f7') { formatAstyle(); return; }
      if (act === 'f8') {
        const shellActive = $('panelShell') && $('panelShell').classList.contains('active') && !el.bottomCard.classList.contains('collapsed');
        if (shellActive) el.bottomCard.classList.add('collapsed');
        else switchPanel('shell');
        requestAnimationFrame(() => { syncWrappedHeights(); syncEditorState(); });
        return;
      }
      if (act === 'f9') { runProgram(true); return; }
      if (act === 'f12') {
        loadRuntimes();
        switchPanel('resources');
        toast('Files & runtimes refreshed', 'ok');
        return;
      }
      if (act === 'tab') {
        const ta = el.codeInput;
        const tab = activeTab();
        const s = ta.selectionStart, e = ta.selectionEnd;
        const hasMulti = s !== e && ta.value.slice(s, e).includes('\n');
        if (state.vkbShift) {
          if (tab) pushHistory(tab, ta.value, s, e);
          const ls = ta.value.lastIndexOf('\n', s - 1) + 1;
          const block = ta.value.slice(ls, e);
          const un = block.replace(/^( {1,4}|\t)/gm, '');
          ta.focus();
          ta.setRangeText(un, ls, e, hasMulti ? 'select' : 'end');
          ta.dispatchEvent(new Event('input'));
          state.vkbShift = false; syncVkbModUI();
        } else if (hasMulti) {
          if (tab) pushHistory(tab, ta.value, s, e);
          const ls = ta.value.lastIndexOf('\n', s - 1) + 1;
          const block = ta.value.slice(ls, e);
          const ind = block.replace(/^/gm, '    ');
          ta.focus();
          ta.setRangeText(ind, ls, e, 'select');
          ta.dispatchEvent(new Event('input'));
        } else {
          insertTextAtCursor('    ');
        }
        return;
      }
      if (act === 'enter') {
        if (!el.consoleOverlay.classList.contains('hidden') && state.consoleFinished) { closeConsoleOverlay(); return; }
        if (state.vkbCtrl) { handleCtrlCombo('enter'); return; }
        const ta = el.codeInput, start = ta.selectionStart, end = ta.selectionEnd, val = ta.value;
        const ls = val.lastIndexOf('\n', start - 1) + 1;
        const line = val.slice(ls, start);
        const indent = (line.match(/^\s*/) || [''])[0];
        const extra = /[:{]\s*$/.test(line) ? '    ' : '';
        // Smart Enter between {|} expands to indented block cleanly
        if (start === end && val[start - 1] === '{' && val[start] === '}') {
          const tab = activeTab();
          if (tab) pushHistory(tab, val, start, end);
          const snippet = `\n${indent}    \n${indent}`;
          ta.focus();
          ta.setRangeText(snippet, start, end, 'start');
          const caretPos = start + 1 + indent.length + 4;
          ta.setSelectionRange(caretPos, caretPos);
          ta.dispatchEvent(new Event('input'));
          updateSuggestions();
          return;
        }
        insertTextAtCursor(`\n${indent}${extra}`);
        return;
      }
      if (act === 'bksp') {
        const ta = el.codeInput, s = ta.selectionStart, e = ta.selectionEnd;
        const tab = activeTab();
        if (tab) pushHistory(tab, ta.value, s, e);
        state.goalCol = null;
        ta.focus();
        if (s !== e) ta.setRangeText('', s, e, 'end');
        else if (state.vkbCtrl && s > 0) {
          const wb = prevWordBoundary(ta.value, s);
          ta.setRangeText('', wb, s, 'end');
          state.vkbCtrl = false; syncVkbModUI();
        } else if (s > 0) ta.setRangeText('', s - 1, s, 'end');
        ta.dispatchEvent(new Event('input')); updateSuggestions(); return;
      }
      if (act === 'del') {
        const ta = el.codeInput, s = ta.selectionStart, e = ta.selectionEnd;
        const tab = activeTab();
        if (tab) pushHistory(tab, ta.value, s, e);
        state.goalCol = null;
        ta.focus();
        if (s !== e) ta.setRangeText('', s, e, 'end');
        else if (state.vkbCtrl && s < ta.value.length) {
          const wb = nextWordBoundary(ta.value, s);
          ta.setRangeText('', s, wb, 'end');
          state.vkbCtrl = false; syncVkbModUI();
        } else if (s < ta.value.length) ta.setRangeText('', s, s + 1, 'end');
        ta.dispatchEvent(new Event('input')); updateSuggestions(); return;
      }
      if (['left', 'right', 'up', 'down', 'home', 'end'].includes(act)) { moveCursor(act); return; }
    }
    const baseKey = btn.dataset.k;
    if (baseKey !== undefined) {
      if (state.vkbCtrl) { handleCtrlCombo(baseKey.toLowerCase()); return; }
      let out = baseKey;
      if (btn.dataset.s && state.vkbShift) out = btn.dataset.s;
      else if (/^[a-z]$/.test(baseKey) && (state.vkbShift !== state.vkbCaps)) out = baseKey.toUpperCase();
      insertTextAtCursor(out);
      if (state.vkbShift) { state.vkbShift = false; syncVkbModUI(); }
    }
  }

  // ----- Menus -----
  const MENUS = {
    file: [
      { label: 'New File', kbd: 'Ctrl+N', fn: newFilePrompt },
      { label: 'Open File...', kbd: 'Ctrl+O', fn: openFileModal },
      { label: 'Save', kbd: 'Ctrl+S', fn: () => saveActive(false) },
      { sep: true },
      { label: 'Close Tab', fn: () => activeTab() && closeTab(activeTab().path) },
      { label: 'Download This Language ZIP', fn: () => { if (!useOffline()) location.href = `${serverBase()}/api/download/zip?lang=${encodeURIComponent(state.activeLang)}`; else toast('ZIP download available in PC/Termux server mode'); } },
    ],
    edit: [
      { label: 'Undo', kbd: 'Ctrl+Z', fn: applyUndo },
      { label: 'Redo', kbd: 'Ctrl+Y', fn: applyRedo },
      { sep: true },
      { label: 'Duplicate Line', kbd: 'Ctrl+D', fn: () => handleCtrlCombo('d') },
      { label: 'Select All', kbd: 'Ctrl+A', fn: () => { el.codeInput.focus(); el.codeInput.select(); syncEditorState(); } },
      { label: 'Toggle Comment', kbd: 'Ctrl+/', fn: toggleComment },
    ],
    search: [
      { label: 'Find & Replace', kbd: 'Ctrl+F', fn: openFind },
      { label: 'Find in This Language', fn: () => { switchPanel('find'); el.wsSearchInput.focus(); } },
      { label: 'Go to Line...', kbd: 'Ctrl+G', fn: goToLinePrompt },
    ],
    view: [
      { label: 'Toggle Programmer Keyboard', fn: () => { if (!el.vkb.classList.contains('hidden')) hideCustomKeyboard(true); else { el.vkb.classList.remove('hidden'); syncVkbModUI(); updateSuggestions(); requestAnimationFrame(() => { syncWrappedHeights(); syncEditorState({ ensureVisible: true }); }); } } },
      { label: 'Toggle Live Preview', fn: () => { state.previewOpen = !state.previewOpen; refreshPreview(); requestAnimationFrame(() => syncEditorState({ forceLines: true })); } },
      { label: 'Toggle Word Wrap', fn: () => { state.wordWrap = !state.wordWrap; localStorage.setItem('mc_wrap', String(state.wordWrap)); applyPrefs(); } },
      { label: 'Zoom In (Font +)', kbd: 'Ctrl+=', fn: () => { state.fontSize = Math.min(24, state.fontSize + 1); localStorage.setItem('mc_font', state.fontSize); applyPrefs(); } },
      { label: 'Zoom Out (Font -)', kbd: 'Ctrl+-', fn: () => { state.fontSize = Math.max(11, state.fontSize - 1); localStorage.setItem('mc_font', state.fontSize); applyPrefs(); } },
      { label: 'Toggle Bottom Panel', fn: () => { el.bottomCard.classList.toggle('collapsed'); requestAnimationFrame(() => syncEditorState({ forceLines: true })); } },
    ],
    project: [
      { label: 'Open Resources', fn: () => switchPanel('resources') },
      { label: 'New Folder', fn: newFolderPrompt },
      { label: 'Refresh Workspace', fn: () => loadFiles(state.activeLang) },
    ],
    execute: [
      { label: 'Compile (Check Errors)', kbd: 'F9', fn: () => runProgram(true) },
      { label: 'Compile & Run', kbd: 'F10 / F11 / F5', fn: () => runProgram(false) },
      { sep: true },
      { label: 'Parameters / Input (stdin)', fn: () => switchPanel('stdin') },
      { label: 'Stop Process', fn: stopRun },
    ],
    tools: [
      { label: 'Server Settings (PC / Termux)', fn: serverSettingsModal },
      { label: 'Open Language List', fn: () => toggleLangPopover(true) },
      { label: 'Open Local Terminal', fn: () => switchPanel('shell') },
      { label: 'Refresh Compilers', fn: loadRuntimes },
    ],
    astyle: [{ label: 'Format Current Code', kbd: 'AStyle', fn: formatAstyle }],
    window: [
      { label: 'Compiler Errors Tab', fn: () => switchPanel('compiler') },
      { label: 'Compile Log Tab', fn: () => switchPanel('log') },
      { label: 'Debug Tab', fn: () => switchPanel('debug') },
    ],
    help: [
      { label: 'Switch UI: EN / हिंदी', fn: toggleUiLang },
      { label: 'About Master Coding Offline', fn: () => showModal('About Master Coding', `<p style="margin:0;line-height:1.6;color:#334155;">Mode: <strong>${useOffline() ? 'Standalone Android Offline APK' : 'Connected Local Compiler Server'}</strong><br/><br/>Supports unlimited lines, straight red full-line error highlighting, exact cursor jump to error location, one-click auto-fix, per-language separate workspaces, and exact 7-row programmer keyboard.</p>`, '', () => true) },
    ],
  };

  function closeMenu() { state.openMenu = null; el.menuPopup.classList.add('hidden'); document.querySelectorAll('.mc-menu-btn').forEach((b) => b.classList.remove('open')); }

  function toggleComment() {
    const tab = activeTab(); if (!tab) return;
    const sym = (LANGS[state.activeLang] && LANGS[state.activeLang].comment) || '//';
    if (!sym || sym === '<!--' || sym === '/*') return;
    const ta = el.codeInput, start = ta.selectionStart, end = ta.selectionEnd;
    const ls = ta.value.lastIndexOf('\n', start - 1) + 1;
    const lines = ta.value.slice(ls, end).split('\n');
    const all = lines.every((l) => !l.trim() || l.trimStart().startsWith(sym));
    const out = lines.map((l) => !l.trim() ? l : all ? l.replace(new RegExp(`^(\\s*)${sym}\\s?`), '$1') : `${sym} ${l}`).join('\n');
    ta.setRangeText(out, ls, end, 'select');
    ta.dispatchEvent(new Event('input'));
  }

  function toggleUiLang() {
    state.uiLang = state.uiLang === 'en' ? 'hi' : 'en';
    localStorage.setItem('mc_ui_lang', state.uiLang);
    applyI18n();
    renderErrorsTable((activeTab() && activeTab().problems) || []);
  }

  function openFind() { el.findBar.classList.remove('hidden'); el.findInput.focus(); updateFind(); }
  function updateFind() {
    const q = el.findInput.value.toLowerCase();
    state.findMatches = []; state.findIdx = -1;
    if (!q) { el.findCount.textContent = '0/0'; return; }
    const hay = el.codeInput.value.toLowerCase();
    let i = 0;
    while ((i = hay.indexOf(q, i)) !== -1) { state.findMatches.push([i, i + q.length]); i += Math.max(1, q.length); }
    el.findCount.textContent = `0/${state.findMatches.length}`;
  }
  function stepFind(d) {
    if (!state.findMatches.length) updateFind();
    if (!state.findMatches.length) return;
    state.findIdx = (state.findIdx + d + state.findMatches.length) % state.findMatches.length;
    const [s, e] = state.findMatches[state.findIdx];
    el.codeInput.focus(); el.codeInput.setSelectionRange(s, e);
    el.findCount.textContent = `${state.findIdx + 1}/${state.findMatches.length}`;
    syncEditorState({ ensureVisible: true });
  }

  async function runWorkspaceSearch() {
    const q = el.wsSearchInput.value.trim(); if (!q) return;
    const d = useOffline()
      ? window.MCOffline.searchFiles(state.activeLang, q)
      : await api(`/api/search?lang=${encodeURIComponent(state.activeLang)}&q=${encodeURIComponent(q)}`);
    if (!d.results.length) { el.wsSearchResults.textContent = `No matches in ${state.activeLang}/ for "${q}".`; return; }
    el.wsSearchResults.innerHTML = d.results.map((h) => `<div style="padding:5px 0;border-bottom:1px solid #e2e8f0;cursor:pointer;" data-fp="${esc(h.path)}" data-ln="${h.line}"><strong style="color:#2563eb;">${esc(h.path)}:${h.line}</strong> — <span style="font-family:var(--font-mono);">${esc(h.text)}</span></div>`).join('');
    el.wsSearchResults.querySelectorAll('[data-fp]').forEach((row) => {
      row.onclick = () => openFile(row.getAttribute('data-fp'), parseInt(row.getAttribute('data-ln'), 10));
    });
  }

  async function runShell() {
    if (useOffline()) { el.shellOut.textContent += '\n[Offline APK] Connect PC/Termux server in Tools -> Server Settings to run shell commands.\n'; return; }
    const cmd = el.shellCmd.value.trim(); if (!cmd) return;
    el.shellCmd.value = '';
    el.shellOut.textContent += `\n$ ${cmd}\n`;
    const ctrl = new AbortController();
    await consumeSSE('/api/shell/stream', { lang: state.activeLang, command: cmd }, ctrl, (ev, d) => {
      if (ev === 'stdout' || ev === 'stderr') { el.shellOut.textContent += d.data; el.shellOut.scrollTop = el.shellOut.scrollHeight; }
    }).catch((e) => { el.shellOut.textContent += `[error] ${e.message}\n`; });
    loadFiles(state.activeLang);
  }

  // Expose Android Back button handler
  window.mcHandleBack = () => {
    if (!el.consoleOverlay.classList.contains('hidden')) { closeConsoleOverlay(); return true; }
    if (!el.modalBg.classList.contains('hidden')) { el.modalBg.classList.add('hidden'); return true; }
    if (state.langMenuOpen) { toggleLangPopover(false); return true; }
    if (state.openMenu) { closeMenu(); return true; }
    if (!el.vkb.classList.contains('hidden')) { hideCustomKeyboard(true); return true; }
    return false;
  };

  // ----- Wire UI Events -----
  el.btnLangPicker.onclick = (e) => { e.stopPropagation(); toggleLangPopover(); };
  $('btnUiLang').onclick = toggleUiLang;
  $('btnCtrlKeys').onclick = () => {
    if (!el.vkb.classList.contains('hidden')) {
      hideCustomKeyboard(true);
    } else {
      el.vkb.classList.remove('hidden');
      syncVkbModUI();
      updateSuggestions();
      requestAnimationFrame(() => { syncWrappedHeights(); syncEditorState({ ensureVisible: true }); });
    }
  };
  el.btnKbMode.onclick = () => {
    state.useSysKb = !state.useSysKb;
    syncKeyboardInputMode();
    if (state.useSysKb) {
      el.codeInput.focus();
      if (window.MasterCodingAndroid && window.MasterCodingAndroid.showSoftKeyboard) {
        try { window.MasterCodingAndroid.showSoftKeyboard(); } catch (_) {}
      }
    }
    requestAnimationFrame(() => { syncWrappedHeights(); syncEditorState({ ensureVisible: true }); });
  };
  function applyVkbHeight(px) {
    const clamped = Math.max(28, Math.min(64, Math.round(Number(px) || 42)));
    el.vkb.style.setProperty('--vkb-key-h', `${clamped}px`);
    if (el.vkbSizeSlider) el.vkbSizeSlider.value = String(clamped);
    if (el.vkbSizeVal) el.vkbSizeVal.textContent = `${clamped}px`;
    localStorage.setItem('mc_vkb_height', String(clamped));
    if (activeTab()) {
      requestAnimationFrame(() => { syncWrappedHeights(); syncEditorState({ ensureVisible: true }); });
    }
  }
  applyVkbHeight(localStorage.getItem('mc_vkb_height') || 42);
  if (el.vkbSizeSlider) {
    el.vkbSizeSlider.addEventListener('input', () => applyVkbHeight(el.vkbSizeSlider.value));
  }
  if (el.vkbSizeDown) {
    el.vkbSizeDown.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      applyVkbHeight((parseInt(el.vkbSizeSlider.value, 10) || 42) - 2);
    });
  }
  if (el.vkbSizeUp) {
    el.vkbSizeUp.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      applyVkbHeight((parseInt(el.vkbSizeSlider.value, 10) || 42) + 2);
    });
  }
  document.addEventListener('selectionchange', () => {
    if (document.activeElement === el.codeInput) {
      syncEditorState();
    }
  });
  $('vkbBolt').onclick = () => insertTextAtCursor(SNIPPETS[state.activeLang] || '');
  let vkbRepTimer = null, vkbRepInt = null;
  function stopVkbRepeat() { clearTimeout(vkbRepTimer); clearInterval(vkbRepInt); vkbRepTimer = null; vkbRepInt = null; }
  el.vkb.querySelectorAll('.mc-key').forEach((btn) => {
    const repeatable = ['bksp', 'del', 'left', 'right', 'up', 'down'].includes(btn.dataset.act) || btn.dataset.k === ' ';
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stopVkbRepeat();
      handleVkbKey(btn);
      if (repeatable) {
        vkbRepTimer = setTimeout(() => {
          vkbRepInt = setInterval(() => handleVkbKey(btn), 48);
        }, 360);
      }
    });
    btn.addEventListener('pointerup', stopVkbRepeat);
    btn.addEventListener('pointercancel', stopVkbRepeat);
    btn.addEventListener('pointerleave', stopVkbRepeat);
  });
  el.inlineErrorClose.onclick = hideInlineError;
  el.inlineErrorFix.onclick = () => { if (state.activeInlineErr) applyQuickFix(state.activeInlineErr); };

  $('btnNew').onclick = newFilePrompt;
  $('btnOpen').onclick = openFileModal;
  $('btnSave').onclick = () => saveActive(false);
  $('btnCloseTab').onclick = () => activeTab() && closeTab(activeTab().path);
  $('btnCompile').onclick = () => runProgram(true);
  $('btnRun').onclick = () => runProgram(false);
  $('btnAstyle').onclick = formatAstyle;
  $('btnPreviewToggle').onclick = () => { state.previewOpen = !state.previewOpen; refreshPreview(); requestAnimationFrame(() => syncEditorState({ forceLines: true })); };
  $('btnPreviewClose').onclick = () => { state.previewOpen = false; refreshPreview(); requestAnimationFrame(() => syncEditorState({ forceLines: true })); };
  $('btnPreviewReload').onclick = refreshPreview;
  $('btnCloseConsole').onclick = closeConsoleOverlay;
  $('btnConsoleSend').onclick = sendConsoleInput;
  el.consoleStdinInput.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); sendConsoleInput(); } };
  $('resNewFile').onclick = newFilePrompt;
  $('resNewFolder').onclick = newFolderPrompt;
  $('resRefresh').onclick = () => loadFiles(state.activeLang);
  $('wsSearchBtn').onclick = runWorkspaceSearch;
  el.wsSearchInput.onkeydown = (e) => { if (e.key === 'Enter') runWorkspaceSearch(); };
  $('shellRunBtn').onclick = runShell;
  el.shellCmd.onkeydown = (e) => { if (e.key === 'Enter') runShell(); };

  el.findInput.oninput = updateFind;
  $('findPrev').onclick = () => stepFind(-1);
  $('findNext').onclick = () => stepFind(1);
  $('findClose').onclick = () => el.findBar.classList.add('hidden');
  $('btnRepOne').onclick = () => { if (state.findIdx < 0) stepFind(1); else { const [s, e] = state.findMatches[state.findIdx]; el.codeInput.setRangeText(el.replaceInput.value, s, e, 'select'); el.codeInput.dispatchEvent(new Event('input')); updateFind(); } };
  $('btnRepAll').onclick = () => { const q = el.findInput.value; if (!q) return; el.codeInput.value = el.codeInput.value.replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), el.replaceInput.value); el.codeInput.dispatchEvent(new Event('input')); updateFind(); };

  document.querySelectorAll('.mc-menu-btn').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation(); toggleLangPopover(false);
      const id = btn.dataset.menu;
      if (state.openMenu === id) { closeMenu(); return; }
      closeMenu(); state.openMenu = id; btn.classList.add('open');
      const rect = btn.getBoundingClientRect();
      el.menuPopup.style.left = `${Math.min(rect.left, window.innerWidth - 225)}px`;
      el.menuPopup.style.top = `${rect.bottom + 4}px`;
      el.menuPopup.innerHTML = '';
      (MENUS[id] || []).forEach((item) => {
        if (item.sep) { const sp = document.createElement('div'); sp.className = 'mc-menu-sep'; el.menuPopup.appendChild(sp); return; }
        const b = document.createElement('button');
        b.className = 'mc-menu-item';
        b.innerHTML = `<span>${esc(item.label)}</span>${item.kbd ? `<span class="mc-menu-kbd">${esc(item.kbd)}</span>` : ''}`;
        b.onclick = () => { closeMenu(); item.fn(); };
        el.menuPopup.appendChild(b);
      });
      el.menuPopup.classList.remove('hidden');
    };
  });

  document.querySelectorAll('.mc-pill-tab').forEach((b) => { b.onclick = () => switchPanel(b.dataset.panel); });

  const handleEditorContentSync = () => {
    const tab = activeTab(); if (!tab) return;
    const prev = tab.content;
    const next = el.codeInput.value;
    if (prev !== next) {
      remapProblemsOnEdit(tab, prev, next);
      tab.content = next;
    }
    const dirty = tab.content !== tab.savedContent;
    if (dirty !== tab.dirty) { tab.dirty = dirty; renderTabs(); updateHeaderAndStatus(); }
    syncEditorState({ rehighlight: true, ensureVisible: true });
    updateSuggestions();
    if (state.previewOpen && ['html', 'css', 'markdown'].includes(state.activeLang)) refreshPreview();
  };
  el.codeInput.addEventListener('input', handleEditorContentSync);
  el.codeInput.addEventListener('paste', () => requestAnimationFrame(handleEditorContentSync));
  el.codeInput.addEventListener('cut', () => requestAnimationFrame(handleEditorContentSync));
  el.codeInput.addEventListener('drop', () => requestAnimationFrame(handleEditorContentSync));
  el.codeInput.addEventListener('compositionend', () => requestAnimationFrame(handleEditorContentSync));
  el.codeInput.addEventListener('scroll', syncScroll, { passive: true });
  el.codeInput.addEventListener('focus', () => {
    if (isTouchOrApk() && !state.useSysKb) {
      el.codeInput.setAttribute('inputmode', 'none');
      el.codeInput.setAttribute('virtualkeyboardpolicy', 'manual');
      suppressSystemKeyboard();
    }
    requestAnimationFrame(() => syncEditorState());
  });
  el.codeInput.addEventListener('pointerup', () => requestAnimationFrame(() => syncEditorState()));
  el.codeInput.addEventListener('click', () => {
    syncEditorState();
    updateSuggestions();
    if (isTouchOrApk() && !state.useSysKb) {
      el.vkb.classList.remove('hidden');
      syncVkbModUI();
      updateSuggestions();
      requestAnimationFrame(() => syncEditorState({ forceLines: true, ensureVisible: true }));
    }
  });
  el.codeInput.addEventListener('keyup', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      syncEditorState({ ensureVisible: true });
      updateSuggestions();
    } else if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
      requestAnimationFrame(handleEditorContentSync);
    } else {
      syncEditorState();
    }
  });
  el.codeInput.addEventListener('keydown', (e) => {
    const ta = el.codeInput, start = ta.selectionStart, end = ta.selectionEnd, val = ta.value;
    const mod = e.ctrlKey || e.metaKey;
    const tab = activeTab();
    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        if (tab) pushHistory(tab, val, start, end);
        const ls = val.lastIndexOf('\n', start - 1) + 1;
        const block = val.slice(ls, end);
        const un = block.replace(/^( {1,4}|\t)/gm, '');
        ta.setRangeText(un, ls, end, (start !== end && block.includes('\n')) ? 'select' : 'end');
        ta.dispatchEvent(new Event('input'));
      } else if (start !== end && val.slice(start, end).includes('\n')) {
        if (tab) pushHistory(tab, val, start, end);
        const ls = val.lastIndexOf('\n', start - 1) + 1;
        const block = val.slice(ls, end);
        ta.setRangeText(block.replace(/^/gm, '    '), ls, end, 'select');
        ta.dispatchEvent(new Event('input'));
      } else {
        if (tab) pushHistory(tab, val, start, end);
        ta.setRangeText('    ', start, end, 'end');
        ta.dispatchEvent(new Event('input'));
      }
    } else if (e.key === 'Enter' && !mod) {
      e.preventDefault();
      const ls = val.lastIndexOf('\n', start - 1) + 1;
      const line = val.slice(ls, start);
      const indent = (line.match(/^\s*/) || [''])[0];
      const extra = /[:{]\s*$/.test(line) ? '    ' : '';
      if (tab) pushHistory(tab, val, start, end);
      if (start === end && val[start - 1] === '{' && val[start] === '}') {
        ta.setRangeText(`\n${indent}    \n${indent}`, start, end, 'start');
        const cp = start + 1 + indent.length + 4;
        ta.setSelectionRange(cp, cp);
      } else {
        ta.setRangeText(`\n${indent}${extra}`, start, end, 'end');
      }
      ta.dispatchEvent(new Event('input'));
    } else if (mod && e.key === '/') {
      e.preventDefault();
      toggleComment();
    } else if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) applyRedo(); else applyUndo();
    } else if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      applyRedo();
    } else if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      handleCtrlCombo('d');
    } else if (mod && (e.key === '=' || e.key === '+')) {
      e.preventDefault();
      handleCtrlCombo('=');
    } else if (mod && e.key === '-') {
      e.preventDefault();
      handleCtrlCombo('-');
    } else if (mod && e.key === '0') {
      e.preventDefault();
      handleCtrlCombo('0');
    }
  });

  // Viewport & Container Resize Synchronization (Android WebView, System Keyboard, Custom Keyboard Resize, Rotation)
  let _vpSyncRaf = null;
  function scheduleViewportSync() {
    if (window.visualViewport) {
      document.documentElement.style.setProperty('--app-vvh', `${Math.round(window.visualViewport.height)}px`);
    }
    if (_vpSyncRaf) cancelAnimationFrame(_vpSyncRaf);
    _vpSyncRaf = requestAnimationFrame(() => {
      _vpSyncRaf = null;
      syncWrappedHeights();
      syncEditorState({ ensureVisible: document.activeElement === el.codeInput });
    });
  }
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => scheduleViewportSync());
    if (el.codeWrap) ro.observe(el.codeWrap);
    if (el.vkb) ro.observe(el.vkb);
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleViewportSync);
    window.visualViewport.addEventListener('scroll', scheduleViewportSync);
  }
  window.addEventListener('resize', scheduleViewportSync);
  window.addEventListener('orientationchange', () => setTimeout(scheduleViewportSync, 80));

  document.addEventListener('click', (e) => {
    if (!el.langPopover.contains(e.target) && !el.btnLangPicker.contains(e.target)) toggleLangPopover(false);
    if (!el.menuPopup.contains(e.target) && !e.target.closest('.mc-menu-btn')) closeMenu();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!el.consoleOverlay.classList.contains('hidden')) closeConsoleOverlay();
      else if (!el.modalBg.classList.contains('hidden')) el.modalBg.classList.add('hidden');
      closeMenu(); toggleLangPopover(false); el.findBar.classList.add('hidden'); hideInlineError();
      return;
    }
    if (!el.consoleOverlay.classList.contains('hidden') && state.consoleFinished && e.key === 'Enter') { closeConsoleOverlay(); return; }
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'F5' || e.key === 'F10' || e.key === 'F11' || (mod && e.key === 'Enter')) { e.preventDefault(); runProgram(false); }
    else if (e.key === 'F9') { e.preventDefault(); runProgram(true); }
    else if (e.key === 'F1') { e.preventDefault(); toast('F9: Compile · F10: Run · F11: Compile & Run · F5: Run · F6: Preview · F7: Format · F8: Shell · Ctrl+S: Save'); }
    else if (e.key === 'F2') { e.preventDefault(); const t0 = activeTab(); if (t0) renameFilePrompt(t0.path); else toast('Open a file first', 'err'); }
    else if (e.key === 'F3') { e.preventDefault(); if (el.findBar.classList.contains('hidden') || !el.findInput.value) openFind(); else stepFind(1); }
    else if (e.key === 'F4') { e.preventDefault(); toggleLangPopover(); }
    else if (e.key === 'F6') { e.preventDefault(); if (['html', 'css', 'markdown'].includes(state.activeLang)) { state.previewOpen = !state.previewOpen; refreshPreview(); } else toast('Live Preview is for HTML / CSS / Markdown'); }
    else if (e.key === 'F7') { e.preventDefault(); formatAstyle(); }
    else if (e.key === 'F8') {
      e.preventDefault();
      const shellActive = $('panelShell') && $('panelShell').classList.contains('active') && !el.bottomCard.classList.contains('collapsed');
      if (shellActive) el.bottomCard.classList.add('collapsed');
      else switchPanel('shell');
    }
    else if (e.key === 'F12') { e.preventDefault(); loadRuntimes(); switchPanel('resources'); toast('Files & runtimes refreshed', 'ok'); }
    else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveActive(false); }
    else if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); openFind(); }
    else if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); newFilePrompt(); }
    else if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); openFileModal(); }
    else if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); goToLinePrompt(); }
  });

  async function init() {
    if (!LANGS[state.activeLang]) state.activeLang = 'c';
    applyPrefs();
    applyI18n();
    restoreSessionUiState();
    // Auto-show the exact 7-row programmer keyboard on mobile / Android APK!
    if (isTouchOrApk()) {
      el.vkb.classList.remove('hidden');
    }
    await Promise.all([loadRuntimes(), loadFiles(state.activeLang)]);
    const s = sess();
    if (s.files.length) {
      for (const f of s.files.slice(0, 4)) await openFile(f.path, null, state.activeLang, false);
      const pref = s.tabs.find((x) => x.path === 'Untitled3.c') || s.tabs[0];
      if (pref) s.activePath = pref.path;
    } else {
      await createFileWithTemplate(langMeta(state.activeLang).defaultFile, state.activeLang);
    }
    resetEditorSyncCache();
    renderAll();
    syncVkbModUI();
    updateSuggestions();
    scheduleViewportSync();
  }

  init();
})();
