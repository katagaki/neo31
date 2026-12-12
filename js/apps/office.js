'use strict';
/* A compact, editable Office suite for Windows 31. Files use documented simulator
   formats (marked office31; files saved before that say neoOffice and still open) and never masquerade as native Microsoft Office binaries. */
(() => {
  const wordHTML = html => safeDocumentHTML(html || '<p><br></p>');
  const officeSave = async (owner, ext, path, data, title) => {
    let target = path;
    if (!target) target = await fileDialog({ mode: 'save', owner, defExt: ext, name: '*.' + ext.toLowerCase(), filters: [[`${title} (*.${ext})`, `*.${ext}`], ['All Files (*.*)', '*.*']] });
    if (!target) return null;
    try { FS.write(target, JSON.stringify(data)); return FS.full(target); }
    catch (e) { await msgBox(`Unable to save ${target}.\n${e.message}`, title, { icon: 'stop', owner }); return null; }
  };
  const officeOpen = async (owner, ext, title) => fileDialog({ owner, filters: [[`${title} (*.${ext})`, `*.${ext}`], ['All Files (*.*)', '*.*']] });

  Sys.registerApp('winword', {
    name: 'Microsoft Word', icon: 'winword', help: 'write',
    run(opts = {}) {
      let path = null, dirty = false, font = 'Arial', size = 12;
      const editor = h('div', { contenteditable: 'true', spellcheck: false, role: 'textbox', 'aria-label': 'Document', 'aria-multiline': 'true', style: { minHeight: '100%', width: '720px', maxWidth: '100%', margin: '18px auto', padding: '34px 44px', boxSizing: 'border-box', background: '#fff', color: '#111', font: '16px/1.45 Arial', outline: 'none', boxShadow: '0 1px 5px #777' } });
      const scroll = h('div', { style: { flex: 1, minHeight: 0, overflow: 'auto', background: '#b8b8b8', padding: '1px 0' } }, editor);
      const status = h('div', { class: 'status', style: { justifyContent: 'space-between' } });
      const name = () => path ? FS.basename(path) : 'Document1.DOC';
      const stats = () => { const words = (editor.innerText.trim().match(/\S+/g) || []).length; status.innerHTML = ''; const pages = Math.max(1, Math.ceil(editor.offsetHeight / 1056) + editor.querySelectorAll('hr[style*="dashed"]').length); status.append(h('span', { text: `${pages === 1 ? '1 page' : pages + ' pages'}  ·  ${words} words` }), h('span', { text: dirty ? 'Modified' : 'Ready' })); };
      const title = () => { w.setTitle('Microsoft Word - ' + name() + (dirty ? ' *' : '')); stats(); };
      const setDirty = () => { if (!dirty) { dirty = true; title(); } };
      const confirm = async () => {
        if (!dirty) return true;
        const r = await msgBox(`Save changes to ${name()}?`, 'Microsoft Word', { buttons: 'yesnocancel', icon: 'question', owner: w });
        if (r === 'cancel') return false;
        if (r === 'no') return true;
        return !!(await save());
      };
      const payload = () => ({ office31: 'word-1', html: wordHTML(editor.innerHTML), font, size });
      const save = async (as = false) => {
        const p = await officeSave(w, 'DOC', as ? null : path, payload(), 'Word document');
        if (!p) return false; path = p; dirty = false; title(); return true;
      };
      const load = p => {
        try {
          const raw = FS.read(p); let data;
          try { data = JSON.parse(raw); } catch { data = { html: raw }; }
          editor.innerHTML = wordHTML(data.html || data.content || (typeof data === 'string' ? data : ''));
          font = data.font || 'Arial'; size = Number(data.size) || 12; editor.style.fontFamily = font; editor.style.fontSize = `${size + 4}px`;
          path = FS.full(p); dirty = false; title(); scroll.scrollTop = 0;
        } catch { msgBox(`Cannot open ${p}.`, 'Microsoft Word', { icon: 'stop', owner: w }); }
      };
      const format = (cmd, value) => { editor.focus(); document.execCommand('styleWithCSS', false, true); document.execCommand(cmd, false, value); setDirty(); };
      /* every text node under the editor, with its offset into the document's text */
      const textNodes = () => { const out = [], tw = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT); let n, at = 0; while ((n = tw.nextNode())) { out.push([n, at]); at += n.data.length; } return out; };
      const caret = () => { const sel = getSelection(); if (!sel.rangeCount || !editor.contains(sel.focusNode)) return 0; const hit = textNodes().find(([n]) => n === sel.focusNode); return hit ? hit[1] + sel.focusOffset : 0; };
      const rangeOf = (from, to) => {
        const nodes = textNodes(), at = pos => { for (const [n, o] of nodes) if (pos <= o + n.data.length) return [n, pos - o]; const l = nodes[nodes.length - 1]; return l ? [l[0], l[0].data.length] : [editor, 0]; };
        const r = document.createRange(), a = at(from), b = at(to); r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]); return r;
      };
      /* the Find dialog keeps the keyboard, so a match is marked with a highlight, not the selection */
      let found = null, foundEnd = 0;
      const mark = r => { found = r; if (window.Highlight && CSS.highlights) { if (r) CSS.highlights.set('w31-find', new Highlight(r)); else CSS.highlights.delete('w31-find'); } };
      const findNext = (what, matchCase, owner) => {
        const text = textNodes().map(([n]) => n.data).join(''), hay = matchCase ? text : text.toLowerCase(), needle = matchCase ? what : what.toLowerCase();
        if (!needle) return false;
        let i = hay.indexOf(needle, found ? foundEnd : caret()); if (i < 0) i = hay.indexOf(needle);
        if (i < 0) { mark(null); msgBox(`Word has finished searching the document. "${what}" was not found.`, 'Microsoft Word', { icon: 'info', owner }); return false; }
        const r = rangeOf(i, i + what.length); foundEnd = i + what.length; mark(r);
        const box = r.getBoundingClientRect(), sb = scroll.getBoundingClientRect(); if (box.top < sb.top || box.bottom > sb.bottom) scroll.scrollTop += box.top - sb.top - 60;
        return true;
      };
      const endFind = () => { const r = found; mark(null); foundEnd = 0; if (r && editor.contains(r.startContainer)) { editor.focus(); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } };
      const replaceAll = (what, to, matchCase) => {
        if (!what) return 0;
        let count = 0; const re = new RegExp(what.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi');
        for (const [n] of textNodes()) { const v = n.data.replace(re, () => { count++; return to; }); if (v !== n.data) n.data = v; }
        if (count) { setDirty(); stats(); }
        return count;
      };
      const findDialog = replace => dialog({ title: replace ? 'Replace' : 'Find', w: 360, h: replace ? 128 : 96, owner: w, build(d) {
        const what = UI.text(String(getSelection()).split('\n')[0].slice(0, 60)), to = UI.text(''), mc = UI.check('Match &case', false);
        d.add(UI.label('Fi&nd what:', what), 10, 14); d.add(what, 92, 10, 160);
        if (replace) { d.add(UI.label('Re&place with:', to), 10, 44); d.add(to, 92, 40, 160); }
        d.add(mc.el || mc, 10, replace ? 74 : 44);
        const isCase = () => !!(mc.input || mc.el?.querySelector('input') || mc).checked;
        d.add(UI.button('&Find Next', { default: true, onClick: () => findNext(what.value, isCase(), d.win) }), 262, 8, 88, 25);
        if (replace) {
          d.add(UI.button('&Replace', { onClick: () => { const cur = found ? String(found) : ''; if (cur && (isCase() ? cur === what.value : cur.toLowerCase() === what.value.toLowerCase())) { const t = document.createTextNode(to.value); found.deleteContents(); found.insertNode(t); editor.normalize(); foundEnd += to.value.length - cur.length; mark(null); found = rangeOf(foundEnd, foundEnd); setDirty(); stats(); } findNext(what.value, isCase(), d.win); } }), 262, 38, 88, 25);
          d.add(UI.button('Replace &All', { onClick: () => { mark(null); foundEnd = 0; const n = replaceAll(what.value, to.value, isCase()); msgBox(n ? `Word made ${n} replacement${n === 1 ? '' : 's'}.` : `"${what.value}" was not found.`, 'Microsoft Word', { icon: 'info', owner: d.win }); } }), 262, 68, 88, 25);
        }
        d.add(UI.button('Cancel', { cancel: true, onClick: () => d.close() }), 262, replace ? 98 : 38, 88, 25);
        setTimeout(() => d.win && d.win.on('closed', endFind), 0);
      } });
      /* execCommand only knows sizes 1-7, so mark the selection with size 7 and give it the real size */
      const setSize = pt => {
        const sel = getSelection();
        if (!sel.rangeCount || sel.isCollapsed || !editor.contains(sel.anchorNode)) { size = pt; editor.style.fontSize = `${pt + 4}px`; setDirty(); return; }
        editor.focus(); document.execCommand('styleWithCSS', false, false); document.execCommand('fontSize', false, '7');
        editor.querySelectorAll('font[size="7"]').forEach(f => { f.removeAttribute('size'); f.style.fontSize = `${pt + 4}px`; });
        setDirty();
      };
      const insertHTML = html => { editor.focus(); document.execCommand('insertHTML', false, html); setDirty(); stats(); };
      const wordCount = () => {
        const t = editor.innerText, words = (t.trim().match(/\S+/g) || []).length;
        msgBox(`Words:  ${words}\nCharacters (no spaces):  ${t.replace(/\s/g, '').length}\nCharacters (with spaces):  ${t.replace(/\n/g, '').length}\nParagraphs:  ${t.split(/\n+/).filter(x => x.trim()).length}\nLines:  ${Math.max(1, Math.round(editor.scrollHeight / 23))}`, 'Word Count', { icon: 'info', owner: w });
      };
      const insertTable = () => dialog({ title: 'Insert Table', w: 250, h: 110, owner: w, build(d) {
        const rows = UI.text('3'), cols = UI.text('3');
        d.add(UI.label('&Rows:', rows), 12, 14); d.add(rows, 72, 10, 50);
        d.add(UI.label('&Columns:', cols), 12, 44); d.add(cols, 72, 40, 50);
        d.add(UI.button('Insert', { default: true, onClick: () => {
          const r = clamp(parseInt(rows.value, 10) || 0, 1, 20), c = clamp(parseInt(cols.value, 10) || 0, 1, 10);
          if (!r || !c) return;
          const table = h('table', { style: { borderCollapse: 'collapse', width: '100%' } });
          for (let y = 0; y < r; y++) { const tr = h('tr'); for (let x = 0; x < c; x++) tr.appendChild(h('td', { contenteditable: 'true', style: { border: '1px solid #555', minWidth: '70px', height: '22px', padding: '3px' }, html: '&nbsp;' })); table.appendChild(tr); }
          const at = lastRange && editor.contains(lastRange.startContainer) ? lastRange : null; if (at) { at.collapse(false); at.insertNode(table); } else editor.appendChild(table); table.after(h('p', {}, h('br'))); setDirty(); stats(); d.close();
        } }), 150, 8, 82, 25);
        d.add(UI.button('Cancel', { cancel: true, onClick: () => d.close() }), 150, 40, 82, 25);
      } });
      const w = new Win({
        title: 'Microsoft Word - Document1.DOC', icon: 'winword', w: 760, h: 560, minW: 420, minH: 300,
        onClose: confirm,
        menu: [
          { label: '&File', items: [
            { label: '&New', key: 'Ctrl+N', action: async () => { if (await confirm()) { editor.innerHTML = '<p><br></p>'; path = null; dirty = false; title(); } } },
            { label: '&Open...', key: 'Ctrl+O', action: async () => { if (!(await confirm())) return; const p = await officeOpen(w, 'DOC', 'Word documents'); if (p) load(p); } },
            { label: '&Save', key: 'Ctrl+S', action: () => save() }, { label: 'Save &As...', action: () => save(true) }, '-',
            { label: '&Print...', key: 'Ctrl+P', action: () => printDoc('Microsoft Word', name(), editor.innerText, w) }, '-',
            { label: 'E&xit', action: () => w.close() }] },
          { label: '&Edit', items: [
            { label: '&Undo', key: 'Ctrl+Z', action: () => { editor.focus(); document.execCommand('undo'); setDirty(); } }, { label: '&Cut', key: 'Ctrl+X', action: () => { editor.focus(); document.execCommand('cut'); setDirty(); } },
            { label: 'C&opy', key: 'Ctrl+C', action: () => { editor.focus(); document.execCommand('copy'); } }, { label: '&Paste', key: 'Ctrl+V', action: () => { editor.focus(); document.execCommand('paste'); setDirty(); } }, '-',
            { label: '&Select All', key: 'Ctrl+A', action: () => { editor.focus(); document.execCommand('selectAll'); } }, '-',
            { label: '&Find...', key: 'Ctrl+F', action: () => findDialog(false) }, { label: 'R&eplace...', key: 'Ctrl+H', action: () => findDialog(true) }] },
          { label: '&Insert', items: [
            { label: '&Table...', action: insertTable },
            { label: '&Date and Time', action: () => insertHTML(`${Intl31.longDate(Sys.now())} ${Intl31.time(Sys.now())}`) },
            { label: '&Horizontal Line', action: () => insertHTML('<hr style="border:0;border-top:1px solid #555"><p><br></p>') },
            { label: '&Page Break', key: 'Ctrl+Enter', action: () => insertHTML('<hr class="pb" style="border:0;border-top:2px dashed #888;break-before:page"><p><br></p>') }] },
          { label: '&Format', items: [
            { label: '&Bold', key: 'Ctrl+B', action: () => format('bold') }, { label: '&Italic', key: 'Ctrl+I', action: () => format('italic') }, { label: '&Underline', key: 'Ctrl+U', action: () => format('underline') }, '-',
            { label: '&Align Left', action: () => format('justifyLeft') }, { label: 'Align &Center', action: () => format('justifyCenter') }, { label: 'Align &Right', action: () => format('justifyRight') }, '-',
            { label: 'Bulle&ts', action: () => format('insertUnorderedList') }, { label: '&Numbering', action: () => format('insertOrderedList') }, '-',
            { label: '&Style', items: [['&Normal', 'p'], ['Heading &1', 'h1'], ['Heading &2', 'h2'], ['Heading &3', 'h3']].map(([label, tag]) => ({ label, action: () => format('formatBlock', '<' + tag + '>') })) },
            { label: 'Text C&olour', items: [['&Automatic', '#111111'], ['&Red', '#c00000'], ['&Blue', '#0000c0'], ['&Green', '#007000'], ['&Purple', '#700070'], ['Gra&y', '#707070']].map(([label, c]) => ({ label, action: () => format('foreColor', c) })) },
            { label: '&Highlight', items: [['&None', 'transparent'], ['&Yellow', '#ffff00'], ['&Aqua', '#00ffff'], ['&Lime', '#00ff00']].map(([label, c]) => ({ label, action: () => format('hiliteColor', c) })) },
            { label: '&Font...', action: () => dialog({ title: 'Font', w: 300, h: 140, owner: w, build(d) {
              const f = UI.combo({ items: ['Arial', 'Times New Roman', 'Courier New', 'Fixedsys', 'MS Sans Serif'] }); f.setText(font);
              const z = UI.combo({ items: ['8', '9', '10', '11', '12', '14', '16', '18', '24', '36'] }); z.setText(String(size));
              d.add(UI.label('&Font:', f), 12, 14); d.add(f, 82, 10, 200); d.add(UI.label('&Size:', z), 12, 46); d.add(z, 82, 42, 80);
              d.add(UI.button('OK', { default: true, onClick: () => { const face = f.value?.text || font, pt = +(z.value?.text || size), sel = getSelection(), whole = !sel.rangeCount || sel.isCollapsed || !editor.contains(sel.anchorNode); if (whole) { font = face; editor.style.fontFamily = face; } else format('fontName', face); setSize(pt); d.close(); } }), 112, 82, 80, 25);
              d.add(UI.button('Cancel', { cancel: true, onClick: () => d.close() }), 202, 82, 80, 25);
            } }) }] },
          { label: '&Tools', items: [{ label: '&Word Count...', action: wordCount }] },
          { label: '&Help', items: [{ label: '&About Microsoft Word...', action: () => aboutBox('Microsoft Word', 'winword', w) }] }
        ]
      });
      w.body.style.display = 'flex'; w.body.style.flexDirection = 'column';
      const bar = h('div', { style: { display: 'flex', gap: '3px', padding: '3px', background: 'var(--btn-face)', borderBottom: '1px solid #000' } });
      [['B', 'bold'], ['I', 'italic'], ['U', 'underline'], ['•', 'insertUnorderedList']].forEach(([label, cmd]) => bar.appendChild(UI.button(label, { onClick: () => format(cmd), title: cmd })));
      bar.appendChild(UI.button('Center', { onClick: () => format('justifyCenter') }));
      w.body.append(bar, scroll, status);
      let lastRange = null;
      const keepRange = () => { const sel = getSelection(); if (sel.rangeCount && editor.contains(sel.anchorNode)) lastRange = sel.getRangeAt(0).cloneRange(); };
      for (const ev of ['keyup', 'pointerup', 'blur']) editor.addEventListener(ev, keepRange);
      editor.addEventListener('input', () => { setDirty(); stats(); });
      editor.addEventListener('keydown', e => {
        if (!(e.ctrlKey || e.metaKey)) return;
        const k = e.key.toLowerCase();
        if (k === 'f' || k === 'h') { e.preventDefault(); findDialog(k === 'h'); }
        else if (k === 'enter') { e.preventDefault(); insertHTML('<hr class="pb" style="border:0;border-top:2px dashed #888;break-before:page"><p><br></p>'); }
      });
      editor.addEventListener('paste', () => setTimeout(() => { editor.querySelectorAll('script,iframe,object,embed').forEach(n => n.remove()); setDirty(); }, 0));
      editor.innerHTML = '<h1>Document1</h1><p>Start typing here.</p>'; stats();
      if (opts.args) load(FS.full(opts.args.trim(), 'C:\\WINDOWS'));
      return w;
    }
  });

  const colName = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const cellAddress = (r, c) => colName(c) + (r + 1);
  const decodeAddress = a => { const m = /^([A-Z]+)([1-9]\d*)$/i.exec(a); if (!m) return null; let c = 0; for (const x of m[1].toUpperCase()) c = c * 26 + x.charCodeAt(0) - 64; return { r: +m[2] - 1, c: c - 1 }; };

  Sys.registerApp('excel', {
    name: 'Microsoft Excel', icon: 'excel', help: 'calc',
    run(opts = {}) {
      let path = null, dirty = false, cells = {}, formats = {}, active = { r: 0, c: 0 }, cols = 12, rows = 60;
      const name = () => path ? FS.basename(path) : 'Book1.XLS';
      const title = () => w.setTitle('Microsoft Excel - ' + name() + (dirty ? ' *' : ''));
      const key = (r, c) => cellAddress(r, c);
      const getRaw = (r, c) => cells[key(r, c)] || '';
      const resolve = (r, c, trail = new Set()) => {
        const addr = key(r, c), raw = getRaw(r, c);
        if (!raw.startsWith('=')) return raw === '' ? 0 : (Number.isFinite(+raw) && raw.trim() !== '' ? +raw : raw);
        if (trail.has(addr)) throw new Error('Circular reference');
        trail.add(addr);
        const tokens = (raw.slice(1).match(/\s*(?:"[^"]*"|\d+(?:\.\d+)?|[A-Za-z]+[1-9]\d*|[A-Za-z]+|<=|>=|<>|[()+\-*/^,:<>=&])\s*/g) || []).map(x => x.trim()).map(x => x[0] === '"' ? x : x.toUpperCase());
        if (tokens.join('') !== raw.slice(1).replace(/\s+(?=(?:[^"]*"[^"]*")*[^"]*$)/g, '').replace(/[a-z]+(?=(?:[^"]*"[^"]*")*[^"]*$)/g, m => m.toUpperCase())) return '#NAME?';
        let i = 0;
        const atom = () => {
          const t = tokens[i++];
          if (t === '(') { const v = expr(); if (tokens[i++] !== ')') throw 0; return v; }
          if (t && t[0] === '"') return t.slice(1, -1);
          if (t === 'TRUE' && tokens[i] !== '(') return true;
          if (t === 'FALSE' && tokens[i] !== '(') return false;
          if (t === '+' || t === '-') { const v = atom(); return t === '-' ? -v : v; }
          if (/^\d/.test(t || '')) return +t;
          if (/^[A-Z]+[1-9]\d*$/.test(t || '')) {
            const p = decodeAddress(t); if (!p) throw 0;
            if (tokens[i] === ':') { i++; const end = decodeAddress(tokens[i++]); if (!end) throw 0; const list = []; for (let y = Math.min(p.r, end.r); y <= Math.max(p.r, end.r); y++) for (let x = Math.min(p.c, end.c); x <= Math.max(p.c, end.c); x++) list.push(resolve(y, x, new Set(trail))); return list; }
            return resolve(p.r, p.c, new Set(trail));
          }
          if (/^[A-Z]+$/.test(t || '') && tokens[i] === '(') {
            i++; const args = []; if (tokens[i] !== ')') { do { args.push(expr()); if (tokens[i] !== ',') break; i++; } while (true); }
            if (tokens[i++] !== ')') throw 0;
            const a = args.flat(Infinity).map(Number).filter(Number.isFinite);
            if (t === 'SUM') return a.reduce((x, y) => x + y, 0);
            if (t === 'AVERAGE') return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
            if (t === 'MIN') return a.length ? Math.min(...a) : 0;
            if (t === 'MAX') return a.length ? Math.max(...a) : 0;
            if (t === 'COUNT') return a.length;
            if (t === 'PRODUCT') return a.reduce((x, y) => x * y, 1);
            if (t === 'MEDIAN') { const m = [...a].sort((x, y) => x - y), k = m.length >> 1; return m.length ? (m.length % 2 ? m[k] : (m[k - 1] + m[k]) / 2) : 0; }
            if (t === 'IF') return args[0] ? args[1] : (args.length > 2 ? args[2] : false);
            if (t === 'AND') return args.flat(Infinity).every(Boolean);
            if (t === 'OR') return args.flat(Infinity).some(Boolean);
            if (t === 'NOT') return !args[0];
            if (t === 'ROUND') { const k = 10 ** (Number(args[1]) || 0); return Math.round(Number(args[0]) * k) / k; }
            if (t === 'ABS') return Math.abs(Number(args[0]));
            if (t === 'SQRT') return Math.sqrt(Number(args[0]));
            if (t === 'INT') return Math.floor(Number(args[0]));
            if (t === 'MOD') return Number(args[0]) - Number(args[1]) * Math.floor(Number(args[0]) / Number(args[1]));
            if (t === 'POWER') return Number(args[0]) ** Number(args[1]);
            if (t === 'PI') return Math.PI;
            if (t === 'LEN') return String(args[0] ?? '').length;
            if (t === 'UPPER') return String(args[0] ?? '').toUpperCase();
            if (t === 'LOWER') return String(args[0] ?? '').toLowerCase();
            if (t === 'CONCATENATE') return args.flat(Infinity).join('');
            if (t === 'TODAY') return Intl31.date(Sys.now());
            throw new Error('Unknown function ' + t);
          }
          throw 0;
        };
        const power = () => { let v = atom(); while (tokens[i] === '^') { i++; v = v ** atom(); } return v; };
        const product = () => { let v = power(); while (['*', '/'].includes(tokens[i])) { const op = tokens[i++], b = power(); v = op === '*' ? v * b : v / b; } return v; };
        const num = v => { if (typeof v === 'boolean') return +v; if (typeof v !== 'number') throw 0; return v; };
        const sum = () => { let v = product(); while (['+', '-'].includes(tokens[i])) { const op = tokens[i++], b = product(); v = op === '+' ? num(v) + num(b) : num(v) - num(b); } return v; };
        const join = () => { let v = sum(); while (tokens[i] === '&') { i++; v = String(v) + String(sum()); } return v; };
        const expr = () => {
          let v = join();
          while (['=', '<>', '<', '>', '<=', '>='].includes(tokens[i])) { const op = tokens[i++], b = join(); v = op === '=' ? v === b : op === '<>' ? v !== b : op === '<' ? v < b : op === '>' ? v > b : op === '<=' ? v <= b : v >= b; }
          return v;
        };
        try {
          const v = expr();
          if (i !== tokens.length || Array.isArray(v) || v == null) return '#VALUE!';
          if (typeof v === 'number' && !Number.isFinite(v)) return Number.isNaN(v) ? '#VALUE!' : '#DIV/0!';
          return v;
        } catch (e) { return e && e.message === 'Circular reference' ? '#CIRC!' : e && /^Unknown function/.test(e.message || '') ? '#NAME?' : '#VALUE!'; }
      };
      const FUNCTIONS = ['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'PRODUCT', 'MEDIAN', 'IF', 'AND', 'OR', 'NOT', 'ROUND', 'ABS', 'SQRT', 'INT', 'MOD', 'POWER', 'PI', 'LEN', 'UPPER', 'LOWER', 'CONCATENATE', 'TODAY'];
      const NUMFMT = { general: 'General', fixed: '0.00', money: 'Currency', pct: 'Percent' };
      const display = (r, c) => {
        const v = resolve(r, c), f = (formats[key(r, c)] || {}).f;
        if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
        if (typeof v !== 'number') return String(v);
        if (f === 'pct') return +(v * 100).toFixed(2) + '%';
        if (f === 'fixed' || f === 'money') {
          const o = Intl31.get(), [whole, frac] = Math.abs(v).toFixed(2).split('.');
          return (v < 0 ? '-' : '') + (f === 'money' ? o.sCurrency || '$' : '') + whole.replace(/\B(?=(\d{3})+$)/g, f === 'money' ? o.sThousand || ',' : '') + (o.sDecimal || '.') + frac;
        }
        return String(+v.toPrecision(10));
      };
      const isNum = (r, c) => typeof resolve(r, c) === 'number' && getRaw(r, c) !== '';
      const used = () => { const ks = [...Object.keys(cells), ...Object.keys(formats)].map(decodeAddress).filter(Boolean); return { r: Math.max(-1, ...ks.map(k => k.r)), c: Math.max(-1, ...ks.map(k => k.c)) }; };
      const changed = () => { dirty = true; title(); render(); };
      const setFormat = patch => { const a = key(active.r, active.c), f = Object.assign({}, formats[a], patch); for (const k of Object.keys(f)) if (!f[k] || f[k] === 'general') delete f[k]; if (Object.keys(f).length) formats[a] = f; else delete formats[a]; changed(); };
      const fmtOf = () => formats[key(active.r, active.c)] || {};
      /* insert or delete a row or column: cells move and the references in formulas follow them */
      const shift = (axis, at, delta) => {
        const fix = f => f[0] !== '=' ? f : f.replace(/"[^"]*"|\b([A-Za-z]+)([1-9]\d*)\b/g, (m, col, row) => {
          const p = col && decodeAddress(col + row);
          if (!p) return m;
          const k = axis === 'r' ? 'r' : 'c';
          if (delta < 0 && p[k] === at) return '#REF!';
          if (p[k] >= at) p[k] += delta;
          return cellAddress(p.r, p.c);
        });
        const moved = (src, isCells) => {
          const out = {};
          for (const [a, v] of Object.entries(src)) {
            const p = decodeAddress(a), k = axis === 'r' ? 'r' : 'c';
            if (!p || (delta < 0 && p[k] === at)) continue;
            if (p[k] >= at) p[k] += delta;
            out[cellAddress(p.r, p.c)] = isCells ? fix(v) : v;
          }
          return out;
        };
        cells = moved(cells, true); formats = moved(formats, false); changed();
      };
      const sortBy = desc => {
        const u = used(), c = active.c;
        if (u.r < 1) return;
        const head = !isNum(0, c) && getRaw(0, c) !== '' && Array.from({ length: u.r }, (_, i) => i + 1).some(r => isNum(r, c)) ? 1 : 0;
        const rowsData = [];
        for (let r = head; r <= u.r; r++) { const v = getRaw(r, c) === '' ? null : resolve(r, c); rowsData.push({ v, cells: Array.from({ length: u.c + 1 }, (_, x) => [cells[key(r, x)], formats[key(r, x)]]) }); }
        rowsData.sort((a, b) => {
          if (a.v == null || b.v == null) return (a.v == null) - (b.v == null);
          const d = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), undefined, { numeric: true, sensitivity: 'base' });
          return desc ? -d : d;
        });
        rowsData.forEach((row, i) => row.cells.forEach(([v, f], x) => { const a = key(head + i, x); if (v != null) cells[a] = v; else delete cells[a]; if (f) formats[a] = f; else delete formats[a]; }));
        changed(); status.textContent = `Sorted by column ${colName(c)}`;
      };
      const chart = () => {
        const c = active.c, u = used(), pts = [];
        const head = !isNum(0, c) && getRaw(0, c) !== '' ? String(resolve(0, c)) : `Column ${colName(c)}`;
        for (let r = 0; r <= u.r; r++) if (isNum(r, c)) pts.push([c > 0 && getRaw(r, c - 1) !== '' ? display(r, c - 1) : String(r + 1), resolve(r, c)]);
        if (!pts.length) { msgBox(`Column ${colName(c)} has no numbers to chart.\n\nSelect a cell in a column of numbers, then choose Chart again.`, 'Microsoft Excel', { icon: 'info', owner: w }); return; }
        const data = pts.slice(0, 24), W = 440, H = 250, cv = h('canvas', { width: W, height: H, style: { imageRendering: 'pixelated', border: '1px solid #000', background: '#fff' } }), x = cv.getContext('2d');
        const hi = Math.max(0, ...data.map(p => p[1])), lo = Math.min(0, ...data.map(p => p[1])), span = hi - lo || 1, top = 34, bottom = H - 34, left = 52, bw = Math.floor((W - left - 14) / data.length);
        const y = v => Math.round(bottom - (v - lo) / span * (bottom - top));
        x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
        x.fillStyle = '#000'; x.font = 'bold 13px "W31 MS Sans Serif"'; x.textAlign = 'center'; x.fillText(head, W / 2, 18);
        x.font = '13px "W31 MS Sans Serif"';
        for (let k = 0; k <= 4; k++) { const v = lo + span * k / 4; x.fillStyle = '#c0c0c0'; x.fillRect(left, y(v), W - left - 10, 1); x.fillStyle = '#000'; x.textAlign = 'right'; x.fillText(String(+v.toPrecision(4)), left - 5, y(v) + 4); }
        const colors = ['#000080', '#008000', '#800000', '#808000', '#800080', '#008080'];
        data.forEach(([label, v], k) => {
          const bx = left + k * bw + 3, y0 = y(0), y1 = y(v);
          x.fillStyle = '#000'; x.fillRect(bx, Math.min(y0, y1), Math.max(2, bw - 6), Math.abs(y1 - y0) + 1);
          x.fillStyle = colors[k % colors.length]; x.fillRect(bx + 1, Math.min(y0, y1) + 1, Math.max(0, bw - 8), Math.max(0, Math.abs(y1 - y0) - 1));
          x.fillStyle = '#000'; x.textAlign = 'center';
          if (bw >= 26) x.fillText(label.length > bw / 7 ? label.slice(0, Math.max(1, Math.floor(bw / 7))) : label, bx + (bw - 6) / 2, H - 14);
        });
        x.fillStyle = '#000'; x.fillRect(left, top - 4, 1, bottom - top + 5); x.fillRect(left, y(0), W - left - 10, 1);
        dialog({ title: `Chart - ${head}`, w: 464, h: 310, owner: w, build(d) {
          d.add(cv, 12, 10);
          d.add(UI.button('&Save as Picture...', { onClick: async () => { const t = await fileDialog({ mode: 'save', owner: d.win, defExt: 'BMP', name: 'chart.bmp', dir: KNOWN.pictures, filters: [['Bitmap Files (*.BMP)', '*.BMP']] }); if (!t) return; try { FS.write(t, cv.toDataURL()); status.textContent = 'Chart saved to ' + FS.full(t); d.close(); } catch (e) { msgBox(e.message, 'Microsoft Excel', { icon: 'stop', owner: d.win }); } } }), 230, 272, 130, 25);
          d.add(UI.button('Close', { default: true, cancel: true, onClick: () => d.close() }), 370, 272, 82, 25);
        } });
      };
      const copyCell = cut => { const raw = getRaw(active.r, active.c); Sys.setClipboard({ type: 'text', data: raw }); clip = { raw, fmt: formats[key(active.r, active.c)], from: { ...active } }; if (cut) { delete cells[key(active.r, active.c)]; changed(); } status.textContent = cut ? 'Cut' : 'Copied'; };
      const pasteCell = () => {
        const cb = Sys.clipboard, text = cb && cb.type === 'text' ? String(cb.data) : '';
        if (clip && clip.raw === text) {
          const dr = active.r - clip.from.r, dc = active.c - clip.from.c;
          const v = clip.raw[0] === '=' ? clip.raw.replace(/"[^"]*"|\b([A-Za-z]+)([1-9]\d*)\b/g, (m, col, row) => { const p = col && decodeAddress(col + row); if (!p) return m; return p.r + dr < 0 || p.c + dc < 0 ? '#REF!' : cellAddress(p.r + dr, p.c + dc); }) : clip.raw;
          if (v) cells[key(active.r, active.c)] = v; else delete cells[key(active.r, active.c)];
          if (clip.fmt) formats[key(active.r, active.c)] = { ...clip.fmt };
        } else if (text) text.replace(/\r/g, '').split('\n').forEach((line, r) => line.split('\t').forEach((v, c) => { if (v !== '') cells[key(active.r + r, active.c + c)] = v; }));
        else return;
        changed();
      };
      let clip = null;
      const grid = h('div', { tabindex: '0', role: 'grid', 'aria-label': 'Spreadsheet', style: { flex: 1, minHeight: 0, outline: 'none', overflow: 'auto', background: '#fff', font: '13px Arial' } });
      const formula = UI.text(''); formula.setAttribute('aria-label', 'Formula bar');
      const address = h('div', { class: 'tx', style: { width: '72px', flex: 'none', padding: '3px' } });
      const formulaRow = h('div', { style: { display: 'flex', alignItems: 'center', gap: '4px', padding: '4px', background: 'var(--btn-face)', borderBottom: '1px solid #000' } }, address, h('span', { class: 'txt', text: 'fx' }), formula);
      formula.style.flex = '1';
      const status = h('div', { class: 'status', text: 'Ready' });
      const updateSelection = () => { address.textContent = key(active.r, active.c); formula.value = getRaw(active.r, active.c); tally(); grid.querySelectorAll('[data-cell]').forEach(e => e.classList.toggle('sel', e.dataset.cell === key(active.r, active.c))); };
      const tally = () => {
        const u = used(), v = [];
        for (let r = 0; r <= u.r; r++) if (isNum(r, active.c)) v.push(resolve(r, active.c));
        const sum = v.reduce((a, b) => a + b, 0);
        status.textContent = v.length > 1 ? `Column ${colName(active.c)}:  Sum ${+sum.toPrecision(10)}   Average ${+(sum / v.length).toPrecision(6)}   Count ${v.length}` : 'Ready';
      };
      const render = () => {
        const keep = [grid.scrollLeft, grid.scrollTop];
        grid.innerHTML = '';
        const table = h('div', { style: { display: 'grid', gridTemplateColumns: `38px repeat(${cols}, minmax(82px, 1fr))`, gridAutoRows: '22px', minWidth: `${38 + cols * 82}px` } });
        table.appendChild(h('div', { class: 'xl-head' }));
        for (let c = 0; c < cols; c++) table.appendChild(h('div', { class: 'xl-head', text: colName(c) }));
        for (let r = 0; r < rows; r++) {
          table.appendChild(h('div', { class: 'xl-rowhead', text: String(r + 1) }));
          for (let c = 0; c < cols; c++) {
            const addr = key(r, c), fm = formats[addr], shown = getRaw(r, c) === '' ? '' : display(r, c), cell = h('div', { class: 'xl-cell' + (active.r === r && active.c === c ? ' sel' : ''), text: shown });
            if (fm && fm.b) cell.style.fontWeight = 'bold';
            cell.style.textAlign = (fm && fm.a) || (shown !== '' && typeof resolve(r, c) === 'number' ? 'right' : 'left');
            if (shown[0] === '#') cell.style.color = '#800000';
            cell.dataset.cell = addr; cell.setAttribute('role', 'gridcell'); cell.tabIndex = active.r === r && active.c === c ? 0 : -1;
            cell.addEventListener('pointerdown', () => { active = { r, c }; updateSelection(); });
            cell.addEventListener('dblclick', () => { active = { r, c }; updateSelection(); formula.focus(); formula.select(); });
            table.appendChild(cell);
          }
        }
        grid.appendChild(table); updateSelection(); grid.scrollLeft = keep[0]; grid.scrollTop = keep[1];
      };
      const commit = () => {
        const a = key(active.r, active.c), v = formula.value;
        if (v) cells[a] = v; else delete cells[a];
        dirty = true; title(); render();
      };
      const save = async as => {
        let target = path;
        if (as || !target) target = await fileDialog({ mode: 'save', owner: w, defExt: 'XLS', name: '*.' + 'xls', filters: [['Excel Workbook (*.XLS)', '*.XLS'], ['CSV (*.CSV)', '*.CSV']] });
        if (!target) return false;
        try {
          if (FS.ext(target) === 'CSV') {
            const maxR = Math.max(0, ...Object.keys(cells).map(a => decodeAddress(a).r)), maxC = Math.max(0, ...Object.keys(cells).map(a => decodeAddress(a).c));
            const csv = Array.from({ length: maxR + 1 }, (_, r) => Array.from({ length: maxC + 1 }, (_, c) => {
              const raw = getRaw(r, c); return /[",\n]/.test(raw) ? '"' + raw.replace(/"/g, '""') + '"' : raw;
            }).join(',')).join('\r\n'); FS.write(target, csv);
          } else FS.write(target, JSON.stringify({ office31: 'excel-1', cells, formats }));
          path = FS.full(target); dirty = false; title(); status.textContent = 'Saved'; return true;
        } catch (e) { await msgBox(e.message, 'Microsoft Excel', { icon: 'stop', owner: w }); return false; }
      };
      const parseCSV = text => {
        const out = []; let row = [], field = '', q = false;
        for (let i = 0; i < text.length; i++) { const ch = text[i]; if (q) { if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') q = false; else field += ch; }
          else if (ch === '"') q = true; else if (ch === ',') { row.push(field); field = ''; } else if (ch === '\n') { row.push(field.replace(/\r$/, '')); out.push(row); row = []; field = ''; } else field += ch; }
        row.push(field); out.push(row); return out;
      };
      const load = p => {
        try {
          const raw = FS.read(p); let d;
          if (FS.ext(p) === 'CSV') {
            cells = {}; formats = {}; parseCSV(raw).forEach((row, r) => row.forEach((v, c) => { if (v !== '') cells[key(r, c)] = v; }));
          } else { d = JSON.parse(raw); if ((d.office31 || d.neoOffice) !== 'excel-1' || !d.cells || typeof d.cells !== 'object') throw 0; cells = d.cells; formats = d.formats && typeof d.formats === 'object' ? d.formats : {}; }
          path = FS.full(p); dirty = false; active = { r: 0, c: 0 }; title(); render();
        } catch { msgBox('This is not a valid Windows 31 workbook or CSV file.', 'Microsoft Excel', { icon: 'stop', owner: w }); }
      };
      const move = (dr, dc) => { active = { r: clamp(active.r + dr, 0, 999), c: clamp(active.c + dc, 0, 99) }; if (active.r >= rows) rows = active.r + 20; if (active.c >= cols) cols = active.c + 4; render(); grid.focus(); };
      const confirm = async () => { if (!dirty) return true; const r = await msgBox(`Save changes to ${name()}?`, 'Microsoft Excel', { buttons: 'yesnocancel', icon: 'question', owner: w }); return r === 'no' || (r === 'yes' && await save(false)); };
      const w = new Win({
        title: 'Microsoft Excel - Book1.XLS', icon: 'excel', w: 820, h: 570, minW: 500, minH: 320, onClose: confirm,
        menu: [
          { label: '&File', items: [
            { label: '&New', key: 'Ctrl+N', action: async () => { if (await confirm()) { cells = {}; formats = {}; path = null; dirty = false; render(); title(); } } },
            { label: '&Open...', key: 'Ctrl+O', action: async () => { if (!(await confirm())) return; const p = await officeOpen(w, 'XLS', 'Excel workbooks'); if (p) load(p); } },
            { label: '&Save', key: 'Ctrl+S', action: () => save(false) }, { label: 'Save &As...', action: () => save(true) }, { label: '&Import CSV...', action: async () => { const p = await officeOpen(w, 'CSV', 'CSV files'); if (p) load(p); } }, { label: '&Export CSV...', action: () => save(true) }, '-',
            { label: '&Print...', key: 'Ctrl+P', action: () => printDoc('Microsoft Excel', name(), Array.from({ length: Math.min(rows, 60) }, (_, r) => Array.from({ length: cols }, (_, c) => display(r, c)).join('\t')).join('\n'), w) }, { label: 'E&xit', action: () => w.close() }] },
          { label: '&Edit', items: [
            { label: 'Cu&t', key: 'Ctrl+X', action: () => copyCell(true) }, { label: '&Copy', key: 'Ctrl+C', action: () => copyCell(false) }, { label: '&Paste', key: 'Ctrl+V', action: pasteCell }, '-',
            { label: 'C&lear Cell', key: 'Del', action: () => { delete cells[key(active.r, active.c)]; changed(); } },
            { label: '&Fill Down', key: 'Ctrl+D', action: () => { if (!active.r) return; const from = { r: active.r - 1, c: active.c }, keepAt = { ...active }; clip = { raw: getRaw(from.r, from.c), fmt: formats[key(from.r, from.c)], from }; Sys.setClipboard({ type: 'text', data: clip.raw }); active = keepAt; pasteCell(); } }, '-',
            { label: 'Insert &Row', action: () => shift('r', active.r, 1) }, { label: 'Insert Colu&mn', action: () => shift('c', active.c, 1) },
            { label: '&Delete Row', action: () => shift('r', active.r, -1) }, { label: 'D&elete Column', action: () => shift('c', active.c, -1) }] },
          { label: '&Insert', items: [
            { label: '&Function...', action: () => { const f = UI.combo({ items: FUNCTIONS }); dialog({ title: 'Insert Function', w: 280, h: 100, owner: w, build(d) { d.add(UI.label('&Function:', f), 12, 14); d.add(f, 92, 10, 170); d.add(UI.button('Insert', { default: true, onClick: () => { formula.value = '=' + (f.value?.text || 'SUM') + '('; formula.focus(); d.close(); } }), 92, 52, 80, 25); d.add(UI.button('Cancel', { cancel: true, onClick: () => d.close() }), 182, 52, 80, 25); } }); } },
            { label: '&Chart...', key: 'F11', action: chart }] },
          { label: 'F&ormat', items: [
            { label: '&Bold', key: 'Ctrl+B', checked: () => !!fmtOf().b, action: () => setFormat({ b: !fmtOf().b }) }, '-',
            ...[['Align &Left', 'left'], ['Align &Center', 'center'], ['Align &Right', 'right']].map(([label, a]) => ({ label, checked: () => fmtOf().a === a, action: () => setFormat({ a: fmtOf().a === a ? '' : a }) })), '-',
            ...Object.entries(NUMFMT).map(([f, label]) => ({ label: '&' + label, checked: () => (fmtOf().f || 'general') === f, action: () => setFormat({ f }) }))] },
          { label: '&Data', items: [{ label: 'Sort &Ascending', action: () => sortBy(false) }, { label: 'Sort &Descending', action: () => sortBy(true) }] },
          { label: '&Help', items: [{ label: '&About Microsoft Excel...', action: () => aboutBox('Microsoft Excel', 'excel', w) }] }
        ]
      });
      w.body.style.display = 'flex'; w.body.style.flexDirection = 'column'; w.body.append(formulaRow, grid, status);
      formula.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); move(1, 0); } else if (e.key === 'Escape') { formula.value = getRaw(active.r, active.c); grid.focus(); } });
      grid.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); move(1, 0); } else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1, 0); } else if (e.key === 'ArrowLeft') { e.preventDefault(); move(0, -1); } else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); move(e.key === 'Enter' ? 1 : 0, e.key === 'ArrowRight' ? 1 : 0); } else if (e.key === 'F2') { formula.focus(); formula.select(); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delete cells[key(active.r, active.c)]; changed(); grid.focus(); } else if ((e.ctrlKey || e.metaKey) && 'cxvbd'.includes(e.key.toLowerCase())) { e.preventDefault(); const k = e.key.toLowerCase(); if (k === 'c') copyCell(false); else if (k === 'x') copyCell(true); else if (k === 'v') pasteCell(); else if (k === 'b') setFormat({ b: !fmtOf().b }); else if (active.r) { clip = { raw: getRaw(active.r - 1, active.c), fmt: formats[key(active.r - 1, active.c)], from: { r: active.r - 1, c: active.c } }; Sys.setClipboard({ type: 'text', data: clip.raw }); pasteCell(); } grid.focus(); } else if (e.key === 'F11') { e.preventDefault(); chart(); } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); formula.value = e.key; formula.focus(); } });
      render();
      if (opts.args) load(FS.full(opts.args.trim(), 'C:\\WINDOWS'));
      return w;
    }
  });

  Sys.registerApp('powerpoint', {
    name: 'Microsoft PowerPoint', icon: 'powerpoint', help: 'write',
    run(opts = {}) {
      let slides = [{ title: 'Presentation', body: 'Click to add notes and content.' }], index = 0, path = null, dirty = false, theme = 'Office';
      const name = () => path ? FS.basename(path) : 'Presentation.PPT';
      const title = () => w.setTitle('Microsoft PowerPoint - ' + name() + (dirty ? ' *' : ''));
      const touch = () => { dirty = true; title(); };
      const stage = h('div', { style: { position: 'relative', flex: 1, margin: '14px auto', width: 'min(720px, calc(100% - 30px))', aspectRatio: '4 / 3', maxHeight: 'calc(100% - 28px)', boxSizing: 'border-box', background: '#fff', border: '1px solid #444', boxShadow: '0 1px 5px #777', padding: '9% 8%' } });
      const head = h('div', { contenteditable: 'true', spellcheck: false, role: 'textbox', 'aria-label': 'Slide title', style: { font: 'bold 28px Arial', color: '#17365d', minHeight: '48px', outline: 'none', borderBottom: '2px solid #4472c4', paddingBottom: '8px' } });
      const body = h('div', { contenteditable: 'true', spellcheck: false, role: 'textbox', 'aria-label': 'Slide body', style: { font: '20px/1.5 Arial', whiteSpace: 'pre-wrap', marginTop: '24px', minHeight: '150px', outline: 'none' } });
      stage.append(head, body);
      const list = h('div', { style: { width: '150px', flex: 'none', overflow: 'auto', borderRight: '1px solid #000', background: '#ddd', padding: '4px' }, role: 'listbox', 'aria-label': 'Slides' });
      const center = h('div', { style: { display: 'flex', flex: 1, minHeight: 0, background: '#aaa' } }, list, stage);
      const status = h('div', { class: 'status', text: 'Slide 1 of 1' });
      const notes = h('textarea', { class: 'tx', spellcheck: false, 'aria-label': 'Speaker notes', placeholder: 'Click to add speaker notes', style: { flex: 1, height: '44px', resize: 'none', font: 'var(--w31-small, 13px Arial)' } });
      const notesRow = h('div', { style: { display: 'flex', gap: '6px', alignItems: 'flex-start', padding: '4px', background: 'var(--btn-face)', borderTop: '1px solid #000' } }, h('span', { class: 'txt', text: 'Notes:' }), notes);
      const LAYOUTS = { content: 'Title and Content', title: 'Title Slide', section: 'Section Header' };
      const applyLayout = () => {
        const lay = slides[index]?.layout || 'content', big = lay !== 'content';
        stage.style.display = 'flex'; stage.style.flexDirection = 'column'; stage.style.justifyContent = big ? 'center' : 'flex-start';
        head.style.textAlign = body.style.textAlign = lay === 'title' ? 'center' : 'left';
        head.style.fontSize = big ? '36px' : '28px'; head.style.borderBottomWidth = lay === 'title' ? '0' : '2px';
        body.style.minHeight = big ? '40px' : '150px'; body.style.color = big ? '#555' : '';
      };
      const setLayout = lay => { capture(); slides[index].layout = lay; touch(); sync(); };
      const sync = () => { head.textContent = slides[index]?.title || ''; body.textContent = slides[index]?.body || ''; notes.value = slides[index]?.notes || ''; applyLayout(); stage.style.background = theme === 'Dark Blue' ? '#e8edf7' : theme === 'Green' ? '#edf5ec' : '#fff'; renderList(); status.textContent = `Slide ${index + 1} of ${slides.length}${dirty ? '  ·  Modified' : ''}`; };
      const renderList = () => { list.innerHTML = ''; slides.forEach((s, i) => { const b = h('div', { class: 'it' + (i === index ? ' sel' : ''), style: { whiteSpace: 'normal', minHeight: '50px', margin: '3px 0', border: '1px solid #666', background: '#fff', padding: '5px' } }, h('strong', { text: String(i + 1) + '. ' }), s.title || '(Untitled)'); b.addEventListener('pointerdown', () => { capture(); index = i; sync(); }); list.appendChild(b); }); };
      const capture = () => { if (!slides[index]) return; slides[index].title = head.textContent; slides[index].body = body.innerText.replace(/\n$/, ''); slides[index].notes = notes.value; };
      const save = async as => { capture(); const p = await officeSave(w, 'PPT', as ? null : path, { office31: 'powerpoint-1', theme, slides }, 'PowerPoint presentation'); if (!p) return false; path = p; dirty = false; title(); sync(); return true; };
      const load = p => { try { const d = JSON.parse(FS.read(p)); if ((d.office31 || d.neoOffice) !== 'powerpoint-1' || !Array.isArray(d.slides)) throw 0; slides = d.slides.map(s => ({ title: String(s.title || ''), body: String(s.body || ''), notes: String(s.notes || ''), layout: LAYOUTS[s.layout] ? s.layout : 'content' })); if (!slides.length) slides = [{ title: '', body: '' }]; theme = d.theme || 'Office'; index = 0; path = FS.full(p); dirty = false; title(); sync(); } catch { msgBox('This is not a valid Windows 31 presentation.', 'Microsoft PowerPoint', { icon: 'stop', owner: w }); } };
      const confirm = async () => { if (!dirty) return true; const r = await msgBox(`Save changes to ${name()}?`, 'Microsoft PowerPoint', { buttons: 'yesnocancel', icon: 'question', owner: w }); return r === 'no' || (r === 'yes' && await save(false)); };
      const slideshow = () => {
        capture(); let i = index;
        const overlay = h('div', { style: { position: 'absolute', inset: 0, zIndex: 300000, background: '#101e38', color: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '8vw', fontFamily: 'Arial', boxSizing: 'border-box' } });
        let showNotes = false;
        const draw = () => {
          overlay.innerHTML = ''; const s = slides[i], lay = s.layout || 'content', dark = theme !== 'Green';
          overlay.style.background = theme === 'Green' ? '#edf5ec' : theme === 'Office' ? '#101e38' : '#000080'; overlay.style.color = dark ? '#fff' : '#17365d';
          overlay.style.justifyContent = lay === 'content' ? 'flex-start' : 'center'; overlay.style.textAlign = lay === 'title' ? 'center' : 'left';
          const lines = h('div', { style: { fontSize: 'min(4vw, 30px)', marginTop: '30px', lineHeight: '1.5' } });
          for (const line of String(s.body || '').split('\n')) {
            const m = /^\s*[-*•]\s+(.*)$/.exec(line);
            lines.appendChild(m ? h('div', { style: { display: 'flex', gap: '14px' } }, h('span', { style: { width: '12px', height: '12px', marginTop: '.55em', flex: 'none', background: dark ? '#ffff00' : '#217346' } }), h('span', { text: m[1] })) : h('div', { style: { minHeight: '1em' }, text: line }));
          }
          overlay.append(h('h1', { style: { fontSize: lay === 'content' ? 'min(7vw, 56px)' : 'min(9vw, 72px)', margin: 0, borderBottom: lay === 'title' ? '0' : `4px solid ${dark ? '#70a4ff' : '#217346'}`, paddingBottom: '16px' }, text: s.title }), lines,
            h('div', { style: { position: 'absolute', bottom: '24px', right: '30px', fontSize: '16px' }, text: `${i + 1} / ${slides.length}` }));
          if (showNotes) overlay.appendChild(h('div', { style: { position: 'absolute', left: '30px', right: '120px', bottom: '20px', padding: '8px 10px', background: '#ffffe1', color: '#000', border: '1px solid #000', fontSize: '16px', whiteSpace: 'pre-wrap', textAlign: 'left' }, text: s.notes || '(No notes for this slide)' }));
        };
        const keydown = e => { if (e.key.toLowerCase() === 'n') { showNotes = !showNotes; draw(); } else if (e.key === 'Home') { i = 0; draw(); } else if (e.key === 'End') { i = slides.length - 1; draw(); } else if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', keydown, true); } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); i = (i + 1) % slides.length; draw(); } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { i = (i + slides.length - 1) % slides.length; draw(); } };
        overlay.addEventListener('pointerup', e => { if (e.clientX > innerWidth / 2) i = (i + 1) % slides.length; else i = (i + slides.length - 1) % slides.length; draw(); });
        document.addEventListener('keydown', keydown, true); draw(); Sys.screen.appendChild(overlay); overlay.focus();
      };
      const w = new Win({
        title: 'Microsoft PowerPoint - Presentation.PPT', icon: 'powerpoint', w: 800, h: 570, minW: 520, minH: 350, onClose: confirm,
        menu: [
          { label: '&File', items: [{ label: '&New', key: 'Ctrl+N', action: async () => { if (await confirm()) { slides = [{ title: 'Presentation', body: '' }]; path = null; index = 0; dirty = false; sync(); title(); } } }, { label: '&Open...', key: 'Ctrl+O', action: async () => { if (!(await confirm())) return; const p = await officeOpen(w, 'PPT', 'PowerPoint presentations'); if (p) load(p); } }, { label: '&Save', key: 'Ctrl+S', action: () => save(false) }, { label: 'Save &As...', action: () => save(true) }, '-', { label: '&Start Slide Show', key: 'F5', action: slideshow }, { label: '&Print...', action: () => { capture(); printDoc('Microsoft PowerPoint', name(), slides.map((s, i) => `${i + 1}. ${s.title}\n\n${s.body}`).join('\n\n'), w); } }, '-', { label: 'E&xit', action: () => w.close() }] },
          { label: '&Insert', items: [{ label: '&New Slide', key: 'Ctrl+M', action: () => { capture(); slides.splice(index + 1, 0, { title: 'New Slide', body: '' }); index++; dirty = true; sync(); title(); } }, { label: '&Duplicate Slide', action: () => { capture(); slides.splice(index + 1, 0, { ...slides[index] }); index++; touch(); sync(); } }] },
          { label: '&Slide', items: [{ label: '&Delete Slide', action: async () => { if (slides.length < 2) return msgBox('A presentation must contain at least one slide.', 'Microsoft PowerPoint', { owner: w }); const r = await msgBox('Delete this slide?', 'Microsoft PowerPoint', { buttons: 'okcancel', icon: 'question', owner: w }); if (r === 'ok') { slides.splice(index, 1); index = Math.min(index, slides.length - 1); touch(); sync(); } } }, { label: '&Layout', items: Object.entries(LAYOUTS).map(([k, label]) => ({ label, checked: () => (slides[index].layout || 'content') === k, action: () => setLayout(k) })) }, { label: 'Move &Up', action: () => { if (index > 0) { capture(); [slides[index - 1], slides[index]] = [slides[index], slides[index - 1]]; index--; touch(); sync(); } } }, { label: 'Move &Down', action: () => { if (index < slides.length - 1) { capture(); [slides[index + 1], slides[index]] = [slides[index], slides[index + 1]]; index++; touch(); sync(); } } }, { label: '&Design...', action: () => dialog({ title: 'Slide Design', w: 260, h: 110, owner: w, build(d) { const cb = UI.combo({ items: ['Office', 'Dark Blue', 'Green'] }); cb.setText(theme); d.add(UI.label('&Theme:', cb), 12, 16); d.add(cb, 82, 12, 160); d.add(UI.button('Apply', { default: true, onClick: () => { theme = cb.value?.text || 'Office'; touch(); d.close(); sync(); } }), 72, 58, 78, 25); d.add(UI.button('Cancel', { cancel: true, onClick: () => d.close() }), 162, 58, 78, 25); } }) }] },
          { label: '&Help', items: [{ label: '&About Microsoft PowerPoint...', action: () => aboutBox('Microsoft PowerPoint', 'powerpoint', w) }] }
        ]
      });
      w.body.style.display = 'flex'; w.body.style.flexDirection = 'column'; w.body.append(center, notesRow, status);
      notes.addEventListener('input', () => { slides[index].notes = notes.value; touch(); });
      head.addEventListener('input', () => { slides[index].title = head.textContent; touch(); renderList(); }); body.addEventListener('input', () => { slides[index].body = body.innerText.replace(/\n$/, ''); touch(); });
      sync(); if (opts.args) load(FS.full(opts.args.trim(), 'C:\\WINDOWS'));
      return w;
    }
  });
})();
