/* Master Coding — Dev-C++ style single-pass offline syntax highlighter */

(function () {
  const KEYWORDS = {
    c: new Set(['auto','break','case','char','const','continue','default','do','double','else','enum','extern','float','for','goto','if','inline','int','long','register','restrict','return','short','signed','sizeof','static','struct','switch','typedef','union','unsigned','void','volatile','while']),
    cpp: new Set(['alignas','alignof','auto','bool','break','case','catch','char','class','const','constexpr','continue','default','delete','do','double','else','enum','explicit','extern','float','for','friend','goto','if','inline','int','long','namespace','new','noexcept','nullptr','operator','override','private','protected','public','return','short','signed','sizeof','static','struct','switch','template','this','throw','try','typedef','typename','union','unsigned','using','virtual','void','volatile','while']),
    python: new Set(['and','as','assert','async','await','break','class','continue','def','del','elif','else','except','finally','for','from','global','if','import','in','is','lambda','nonlocal','not','or','pass','raise','return','try','while','with','yield','match','case']),
    java: new Set(['abstract','assert','boolean','break','byte','case','catch','char','class','const','continue','default','do','double','else','enum','extends','final','finally','float','for','if','implements','import','instanceof','int','interface','long','new','package','private','protected','public','record','return','short','static','super','switch','synchronized','this','throw','throws','try','var','void','volatile','while']),
    csharp: new Set(['abstract','as','base','bool','break','byte','case','catch','char','class','const','continue','decimal','default','do','double','else','enum','false','finally','float','for','foreach','if','in','int','interface','internal','is','long','namespace','new','null','object','out','override','private','protected','public','readonly','ref','return','sealed','short','static','string','struct','switch','this','throw','true','try','typeof','using','var','virtual','void','while','async','await']),
    javascript: new Set(['async','await','break','case','catch','class','const','continue','debugger','default','delete','do','else','export','extends','finally','for','function','if','import','in','instanceof','let','new','of','return','static','super','switch','this','throw','try','typeof','var','void','while','with','yield']),
    typescript: new Set(['abstract','as','async','await','break','case','catch','class','const','continue','declare','default','delete','do','else','enum','export','extends','finally','for','from','function','if','implements','import','in','instanceof','interface','is','keyof','let','namespace','new','of','private','protected','public','readonly','return','static','super','switch','this','throw','try','type','typeof','var','void','while','yield']),
    php: new Set(['abstract','and','array','as','break','callable','case','catch','class','clone','const','continue','default','die','do','echo','else','elseif','empty','endfor','endforeach','endif','endswitch','endwhile','enum','exit','extends','final','finally','fn','for','foreach','function','global','if','implements','include','include_once','instanceof','interface','isset','list','match','namespace','new','or','print','private','protected','public','require','require_once','return','static','switch','throw','trait','try','unset','use','var','while','yield']),
    ruby: new Set(['alias','and','begin','break','case','class','def','do','else','elsif','end','ensure','for','if','in','module','next','not','or','rescue','retry','return','self','super','then','unless','until','when','while','yield','puts','print','require']),
    go: new Set(['break','case','chan','const','continue','default','defer','else','fallthrough','for','func','go','goto','if','import','interface','map','package','range','return','select','struct','switch','type','var']),
    rust: new Set(['as','async','await','break','const','continue','crate','dyn','else','enum','extern','fn','for','if','impl','in','let','loop','match','mod','move','mut','pub','ref','return','self','Self','static','struct','super','trait','type','unsafe','use','where','while','println','print','vec']),
    kotlin: new Set(['as','break','class','continue','do','else','false','for','fun','if','in','interface','is','null','object','package','return','super','this','throw','true','try','typealias','val','var','when','while']),
    dart: new Set(['abstract','as','assert','async','await','break','case','catch','class','const','continue','default','do','else','enum','extends','final','finally','for','if','implements','import','in','is','late','new','null','return','static','super','switch','this','throw','try','var','void','while']),
    bash: new Set(['if','then','elif','else','fi','for','while','until','do','done','case','esac','function','in','return','exit','export','local','readonly','echo','printf','read','source']),
    matlab: new Set(['break','case','catch','classdef','continue','else','elseif','end','for','function','global','if','otherwise','persistent','return','switch','try','while','disp','fprintf']),
    perl: new Set(['my','our','local','sub','use','require','package','if','elsif','else','unless','while','for','foreach','do','last','next','return','print','say','strict','warnings']),
    sql: new Set(['SELECT','FROM','WHERE','INSERT','INTO','VALUES','UPDATE','SET','DELETE','CREATE','TABLE','DROP','ALTER','PRIMARY','KEY','NOT','NULL','DEFAULT','JOIN','LEFT','RIGHT','INNER','ON','GROUP','BY','ORDER','ASC','DESC','LIMIT','AS','AND','OR','IN','IS','COUNT','SUM','AVG','MIN','MAX','INTEGER','TEXT','REAL']),
  };

  const BOOLS = new Set(['true','false','True','False','None','null','nil','undefined','TRUE','FALSE','NULL']);

  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function span(cls, txt) { return cls ? `<span class="tok-${cls}">${esc(txt)}</span>` : esc(txt); }

  function highlightCss(code) {
    let out = '', i = 0, n = code.length;
    while (i < n) {
      if (code[i] === '/' && code[i + 1] === '*') {
        const end = code.indexOf('*/', i + 2);
        const stop = end === -1 ? n : end + 2;
        out += span('comment', code.slice(i, stop)); i = stop;
      } else if (code[i] === '"' || code[i] === "'") {
        const q = code[i]; let j = i + 1;
        while (j < n && code[j] !== q) { if (code[j] === '\\') j++; j++; }
        j = Math.min(j + 1, n); out += span('string', code.slice(i, j)); i = j;
      } else if (code[i] === '#' && /[0-9a-fA-F]/.test(code[i + 1] || '')) {
        let j = i + 1; while (j < n && /[0-9a-fA-F]/.test(code[j])) j++;
        out += span('number', code.slice(i, j)); i = j;
      } else if (/[0-9]/.test(code[i])) {
        let j = i; while (j < n && /[0-9.a-zA-Z%]/.test(code[j])) j++;
        out += span('number', code.slice(i, j)); i = j;
      } else if (/[a-zA-Z_-]/.test(code[i])) {
        let j = i; while (j < n && /[a-zA-Z0-9_-]/.test(code[j])) j++;
        const w = code.slice(i, j);
        out += span(/^\s*:/.test(code.slice(j)) ? 'attr' : 'keyword', w); i = j;
      } else { out += esc(code[i]); i++; }
    }
    return out;
  }

  function highlightHtml(code) {
    let out = '', i = 0, n = code.length;
    while (i < n) {
      if (code.startsWith('<!--', i)) {
        const end = code.indexOf('-->', i + 4);
        const stop = end === -1 ? n : end + 3;
        out += span('comment', code.slice(i, stop)); i = stop;
      } else if (code[i] === '<') {
        const close = code.indexOf('>', i + 1);
        if (close === -1) { out += esc(code.slice(i)); break; }
        const tag = code.slice(i, close + 1);
        const m = tag.match(/^<\/?\s*([a-zA-Z0-9!-]+)([\s\S]*?)(\/?>)$/);
        if (!m) { out += esc(tag); i = close + 1; continue; }
        const [, name, attrs, endBrk] = m;
        let html = (tag.startsWith('</') ? '&lt;/' : '&lt;') + span('tag', name);
        let a = 0;
        while (a < attrs.length) {
          if (attrs[a] === '"' || attrs[a] === "'") {
            const q = attrs[a]; let j = a + 1;
            while (j < attrs.length && attrs[j] !== q) j++;
            j = Math.min(j + 1, attrs.length); html += span('string', attrs.slice(a, j)); a = j;
          } else if (/[a-zA-Z_:-]/.test(attrs[a])) {
            let j = a; while (j < attrs.length && /[a-zA-Z0-9_:-]/.test(attrs[j])) j++;
            html += span('attr', attrs.slice(a, j)); a = j;
          } else { html += esc(attrs[a]); a++; }
        }
        out += html + esc(endBrk); i = close + 1;
        const low = name.toLowerCase();
        if (!tag.startsWith('</') && !tag.endsWith('/>') && (low === 'script' || low === 'style')) {
          const endIdx = code.toLowerCase().indexOf(`</${low}`, i);
          if (endIdx !== -1) {
            const inner = code.slice(i, endIdx);
            out += low === 'style' ? highlightCss(inner) : highlightCode(inner, 'javascript');
            i = endIdx;
          }
        }
      } else {
        const next = code.indexOf('<', i);
        const stop = next === -1 ? n : next;
        out += esc(code.slice(i, stop)); i = stop;
      }
    }
    return out;
  }

  function highlightJson(code) {
    let out = '', i = 0, n = code.length;
    while (i < n) {
      if (code[i] === '"') {
        let j = i + 1; while (j < n && code[j] !== '"') { if (code[j] === '\\') j++; j++; }
        j = Math.min(j + 1, n);
        out += span(/^\s*:/.test(code.slice(j)) ? 'attr' : 'string', code.slice(i, j)); i = j;
      } else if (/-?[0-9]/.test(code[i]) && (code[i] !== '-' || /[0-9]/.test(code[i + 1] || ''))) {
        let j = i + 1; while (j < n && /[0-9.eE+-]/.test(code[j])) j++;
        out += span('number', code.slice(i, j)); i = j;
      } else if (/[a-zA-Z]/.test(code[i])) {
        let j = i; while (j < n && /[a-zA-Z]/.test(code[j])) j++;
        const w = code.slice(i, j); out += span(BOOLS.has(w) ? 'number' : '', w); i = j;
      } else { out += esc(code[i]); i++; }
    }
    return out;
  }

  function highlightCode(code, lang) {
    if (!code) return '';
    if (lang === 'html') return highlightHtml(code);
    if (lang === 'css') return highlightCss(code);
    if (lang === 'json') return highlightJson(code);
    if (lang === 'plaintext') return esc(code);
    if (lang === 'markdown') {
      return code.split('\n').map((ln) => {
        if (/^\s*#{1,6}\s/.test(ln)) return span('keyword', ln);
        return esc(ln).replace(/`([^`]+)`/g, '<span class="tok-preproc">`$1`</span>');
      }).join('\n');
    }

    const kw = KEYWORDS[lang] || new Set();
    const isSql = lang === 'sql';
    const isPre = lang === 'c' || lang === 'cpp';
    const hashCmt = ['python', 'ruby', 'bash', 'perl', 'php'].includes(lang);
    const slashCmt = ['c', 'cpp', 'java', 'csharp', 'javascript', 'typescript', 'php', 'go', 'rust', 'kotlin', 'dart'].includes(lang);
    const dashCmt = isSql;
    const pctCmt = lang === 'matlab';
    const hasVar = ['php', 'bash', 'perl'].includes(lang);

    let out = '', i = 0, n = code.length;
    while (i < n) {
      const ch = code[i], nx = code[i + 1] || '';

      if (slashCmt && ch === '/' && nx === '/') {
        const end = code.indexOf('\n', i); const stop = end === -1 ? n : end;
        out += span('comment', code.slice(i, stop)); i = stop; continue;
      }
      if (slashCmt && ch === '/' && nx === '*') {
        const end = code.indexOf('*/', i + 2); const stop = end === -1 ? n : end + 2;
        out += span('comment', code.slice(i, stop)); i = stop; continue;
      }
      if (hashCmt && ch === '#') {
        const end = code.indexOf('\n', i); const stop = end === -1 ? n : end;
        out += span('comment', code.slice(i, stop)); i = stop; continue;
      }
      if (dashCmt && ch === '-' && nx === '-') {
        const end = code.indexOf('\n', i); const stop = end === -1 ? n : end;
        out += span('comment', code.slice(i, stop)); i = stop; continue;
      }
      if (pctCmt && ch === '%') {
        const end = code.indexOf('\n', i); const stop = end === -1 ? n : end;
        out += span('comment', code.slice(i, stop)); i = stop; continue;
      }
      if (isPre && ch === '#' && (i === 0 || code[i - 1] === '\n' || /^\s+$/.test(code.slice(code.lastIndexOf('\n', i - 1) + 1, i)))) {
        const end = code.indexOf('\n', i); const stop = end === -1 ? n : end;
        out += span('preproc', code.slice(i, stop)); i = stop; continue;
      }
      if (lang === 'php' && (code.startsWith('<?php', i) || code.startsWith('?>', i) || code.startsWith('<?=', i))) {
        const l = code.startsWith('<?php', i) ? 5 : code.startsWith('<?=', i) ? 3 : 2;
        out += span('preproc', code.slice(i, i + l)); i += l; continue;
      }
      if (lang === 'python' && (code.startsWith('"""', i) || code.startsWith("'''", i))) {
        const q = code.slice(i, i + 3);
        const end = code.indexOf(q, i + 3); const stop = end === -1 ? n : end + 3;
        out += span('string', code.slice(i, stop)); i = stop; continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        let j = i + 1;
        while (j < n && code[j] !== ch) { if (code[j] === '\\') j++; j++; }
        j = Math.min(j + 1, n);
        out += span('string', code.slice(i, j)); i = j; continue;
      }
      if (hasVar && ch === '$' && /[a-zA-Z_]/.test(nx)) {
        let j = i + 1; while (j < n && /[a-zA-Z0-9_]/.test(code[j])) j++;
        out += span('attr', code.slice(i, j)); i = j; continue;
      }
      if (/[0-9]/.test(ch)) {
        let j = i + 1; while (j < n && /[0-9a-fA-FxXoObB._]/.test(code[j])) j++;
        out += span('number', code.slice(i, j)); i = j; continue;
      }
      if (/[a-zA-Z_]/.test(ch)) {
        let j = i + 1; while (j < n && /[a-zA-Z0-9_?]/.test(code[j])) j++;
        const w = code.slice(i, j);
        const key = isSql ? w.toUpperCase() : w;
        if (kw.has(key)) out += span('keyword', w);
        else if (BOOLS.has(w)) out += span('number', w);
        else out += esc(w);
        i = j; continue;
      }
      out += esc(ch); i++;
    }
    return out;
  }

  window.highlightCode = highlightCode;
})();
