/*
 * kalytxt editor: keyboard/mouse editing, rendering, files and settings.
 *
 * The document is a romanized string (state.text) that always obeys the
 * syllable rule (see KalytScript.enforceSyllables). The caret is an offset
 * into that string and always sits on a layout slot (a sign boundary).
 * Columns run right to left.
 */
(function () {
  'use strict';

  const S = window.KalytScript;
  const L = window.KalytLayout;
  const R = window.KalytRender;

  const DOC_KEY = 'kalytxt.document';
  const SETTINGS_KEY = 'kalytxt.settings';
  const DEFAULT_SETTINGS = { em: 44, showRoman: true, styled: false };
  const SAMPLE = 'kalita ne sunako\nmoe ra-na 2026';

  const $ = (id) => document.getElementById(id);
  const page = $('page');
  const input = $('input');
  const roman = $('roman');
  const statusEl = $('status');
  const fileInput = $('file-input');

  const saved = loadJSON(SETTINGS_KEY);
  const state = {
    text: '',
    caret: 0,
    anchor: 0,
    tokens: [],
    lay: null,
    geo: null,
    settings: {
      em: saved.em || DEFAULT_SETTINGS.em,
      showRoman: saved.showRoman ?? DEFAULT_SETTINGS.showRoman,
      styled: saved.styled ?? DEFAULT_SETTINGS.styled,
    },
    fileName: 'untitled.kalyt',
    fileHandle: null,
    dirty: false,
    undo: [],
    redo: [],
    lastKind: '',
    lastTime: 0,
  };

  function loadJSON(key) {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
  }
  const normalizeNewlines = (s) => s.replace(/\r\n?/g, '\n');
  const escapeXml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // Sets the document text; returns `caret` snapped to a sign boundary.
  function setText(raw, caret) {
    state.text = normalizeNewlines(raw);
    relayout();
    return snap(caret);
  }

  // ---- Layout & geometry -------------------------------------------------------

  function relayout() {
    const em = state.settings.em;
    const colW = Math.round(em * 1.6);
    const pad = Math.round(em * 0.6);
    const height = Math.max(page.clientHeight, em * 4 + 2 * pad);
    const columnHeight = (height - 2 * pad) / em - 0.3; // spare room for the caret
    state.tokens = S.tokenize(state.text);
    state.lay = L.layout(state.tokens, columnHeight, state.text.length);
    const width = Math.max(page.clientWidth, state.lay.columns * colW + 2 * pad);
    state.geo = { em, colW, pad, width, height };
  }

  // Left edge of column c; column 0 is the rightmost.
  const colX = (c, width) => width - state.geo.pad - (c + 1) * state.geo.colW;
  const toPx = (yEm) => state.geo.pad + yEm * state.geo.em;

  const slots = () => state.lay.slots;

  // First slot at or after `offset` (or the last slot).
  function snap(offset) {
    const s = slots();
    for (const slot of s) if (slot.offset >= offset) return slot.offset;
    return s[s.length - 1].offset;
  }

  function slotIndex(offset) {
    const s = slots();
    const i = s.findIndex((slot) => slot.offset === offset);
    return i < 0 ? s.length - 1 : i;
  }

  const selRange = () => [Math.min(state.anchor, state.caret), Math.max(state.anchor, state.caret)];

  // ---- Rendering -------------------------------------------------------------

  const glyphPrefix = () => (state.settings.styled ? 'ks-' : 'kg-');

  // The editor's text as SVG elements (see KalytRender.markup).
  function contentMarkup(width, range) {
    const { em, colW, pad } = state.geo;
    return R.markup({ text: state.text, tokens: state.tokens, lay: state.lay, em, colW, pad, width, styled: state.settings.styled }, range);
  }

  const visible = () => page.offsetParent !== null;

  function render() {
    if (!visible()) return; // another tab is open; drawn again when shown
    relayout();
    const { em, colW, width, height } = state.geo;
    const slot = slots()[slotIndex(state.caret)];
    const cx = colX(slot.col, width);
    const cy = toPx(slot.y);
    page.innerHTML =
      `<svg class="sheet" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
      contentMarkup(width, selRange()) +
      `<line class="caret" x1="${cx + colW * 0.1}" y1="${cy}" x2="${cx + colW * 0.9}" y2="${cy}"/>` +
      '</svg>';
    // Keep the caret's column in view.
    const margin = colW;
    if (cx - margin < page.scrollLeft) page.scrollLeft = Math.max(0, cx - margin);
    else if (cx + colW + margin > page.scrollLeft + page.clientWidth) page.scrollLeft = cx + colW + margin - page.clientWidth;
    if (cy - em < page.scrollTop) page.scrollTop = Math.max(0, cy - em);
    updateStatus();
  }

  function updateStatus() {
    const count = (type) => state.tokens.filter((t) => t.type === type).length;
    const signs = count('consonant') + count('vowel');
    const slot = slots()[slotIndex(state.caret)];
    const [s0, s1] = selRange();
    const parts = [
      `${state.fileName}${state.dirty ? ' •' : ''}`,
      `${signs} sign${signs === 1 ? '' : 's'}`,
      `column ${slot.col + 1}`,
    ];
    if (s0 !== s1) {
      const n = state.tokens.filter((t) => t.glyph && t.start >= s0 && t.end <= s1).length;
      parts.push(`${n} selected`);
    }
    statusEl.textContent = parts.join('  ·  ');
    document.title = `${state.dirty ? '• ' : ''}${state.fileName} — kalytxt`;
  }

  function syncRoman(force) {
    if ((force || document.activeElement !== roman) && roman.value !== state.text) roman.value = state.text;
  }

  // ---- Editing ---------------------------------------------------------------

  function snapshot() { return { text: state.text, caret: state.caret, anchor: state.anchor }; }

  function pushUndo(kind) {
    const now = Date.now();
    const coalesce = kind === 'type' && state.lastKind === 'type' && now - state.lastTime < 1500;
    state.lastKind = kind;
    state.lastTime = now;
    if (coalesce) return;
    state.undo.push(snapshot());
    if (state.undo.length > 500) state.undo.shift();
    state.redo.length = 0;
  }

  function applySnapshot(s) {
    state.text = s.text;
    relayout();
    state.caret = snap(s.caret);
    state.anchor = snap(s.anchor);
    state.lastKind = '';
    changed();
  }

  function undo() {
    const s = state.undo.pop();
    if (!s) return;
    state.redo.push(snapshot());
    applySnapshot(s);
  }

  function redo() {
    const s = state.redo.pop();
    if (!s) return;
    state.undo.push(snapshot());
    applySnapshot(s);
  }

  function changed() {
    state.dirty = true;
    render();
    syncRoman();
    scheduleAutosave();
  }

  function replaceRange(a, b, str, kind) {
    pushUndo(kind);
    const caret = setText(state.text.slice(0, a) + str + state.text.slice(b), a + str.length);
    state.caret = state.anchor = caret;
    changed();
  }

  function insertText(str, kind) {
    str = normalizeNewlines(str);
    const [a, b] = selRange();
    if (!str && a === b) return;
    replaceRange(a, b, str, kind || 'type');
  }

  // Insert one sign from the palette. If its romanization would run into a
  // neighbour's (s + h would read as "sh"), a break mark goes between them.
  function insertSign(r) {
    const [a, b] = selRange();
    const test = (s) => S.tokenize(state.text.slice(0, a) + s + state.text.slice(b));
    let str = r;
    if (!S.hasBoundaryAt(test(str), a)) str = S.BREAK + str;
    if (!S.hasBoundaryAt(test(str), a + str.length)) str += S.BREAK;
    replaceRange(a, b, str, 'palette');
  }

  function deleteBackward() {
    const [a, b] = selRange();
    if (a !== b) return replaceRange(a, b, '', 'delete');
    const i = slotIndex(state.caret);
    if (i > 0) replaceRange(slots()[i - 1].offset, state.caret, '', 'delete');
  }

  function deleteForward() {
    const [a, b] = selRange();
    if (a !== b) return replaceRange(a, b, '', 'delete');
    const i = slotIndex(state.caret);
    const s = slots();
    if (i < s.length - 1) replaceRange(state.caret, s[i + 1].offset, '', 'delete');
  }

  // ---- Caret movement ----------------------------------------------------------

  function moveTo(offset, extend) {
    state.caret = offset;
    if (!extend) state.anchor = offset;
    state.lastKind = '';
    render();
  }

  function slotInColumn(col, y, fallbackForward) {
    const inCol = slots().filter((s) => s.col === col);
    if (!inCol.length) {
      const s = slots();
      return (fallbackForward ? s[s.length - 1] : s[0]).offset;
    }
    let best = inCol[0];
    for (const s of inCol) if (Math.abs(s.y - y) < Math.abs(best.y - y)) best = s;
    return best.offset;
  }

  function moveVertical(step, extend) {
    const s = slots();
    moveTo(s[clamp(slotIndex(state.caret) + step, 0, s.length - 1)].offset, extend);
  }

  // step +1 = next column in reading order (to the left).
  function moveColumn(step, extend) {
    const cur = slots()[slotIndex(state.caret)];
    moveTo(slotInColumn(cur.col + step, cur.y, step > 0), extend);
  }

  function moveColumnEdge(toEnd, extend) {
    const cur = slots()[slotIndex(state.caret)];
    const inCol = slots().filter((s) => s.col === cur.col);
    moveTo((toEnd ? inCol[inCol.length - 1] : inCol[0]).offset, extend);
  }

  function slotAtPoint(clientX, clientY) {
    const rect = page.getBoundingClientRect();
    const x = clientX - rect.left + page.scrollLeft;
    const y = clientY - rect.top + page.scrollTop;
    const g = state.geo;
    const col = clamp(Math.floor((g.width - g.pad - x) / g.colW), 0, state.lay.columns - 1);
    return slotInColumn(col, (y - g.pad) / g.em, true);
  }

  // ---- Input events ------------------------------------------------------------

  function focusEditor() { if (visible()) input.focus({ preventScroll: true }); }

  input.addEventListener('focus', () => page.classList.add('focused'));
  input.addEventListener('blur', () => page.classList.remove('focused'));

  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const shift = e.shiftKey;

    if (e.ctrlKey || e.metaKey) {
      switch (e.key.toLowerCase()) {
        case 'z': shift ? redo() : undo(); break;
        case 'y': redo(); break;
        case 'a': state.anchor = 0; moveTo(slots()[slots().length - 1].offset, true); break;
        case 's': save(shift); break;
        case 'o': openFile(); break;
        case 'home': moveTo(slots()[0].offset, shift); break;
        case 'end': moveTo(slots()[slots().length - 1].offset, shift); break;
        default: return; // copy/cut/paste etc. go to their own events
      }
      e.preventDefault();
      return;
    }

    switch (e.key) {
      case 'ArrowDown': moveVertical(1, shift); break;
      case 'ArrowUp': moveVertical(-1, shift); break;
      case 'ArrowLeft': moveColumn(1, shift); break;
      case 'ArrowRight': moveColumn(-1, shift); break;
      case 'Home': moveColumnEdge(false, shift); break;
      case 'End': moveColumnEdge(true, shift); break;
      case 'Backspace': deleteBackward(); break;
      case 'Delete': deleteForward(); break;
      case 'Enter': insertText('\n', 'newline'); break;
      case 'Escape': moveTo(state.caret, false); break;
      default: return;
    }
    e.preventDefault();
  });

  function flushInput() {
    const v = input.value;
    input.value = '';
    if (v) insertText(v, 'type');
  }
  input.addEventListener('input', (e) => { if (!e.isComposing) flushInput(); });
  input.addEventListener('compositionend', flushInput);

  input.addEventListener('copy', (e) => {
    const [a, b] = selRange();
    if (a === b) return;
    e.clipboardData.setData('text/plain', state.text.slice(a, b));
    e.preventDefault();
  });
  input.addEventListener('cut', (e) => {
    const [a, b] = selRange();
    if (a === b) return;
    e.clipboardData.setData('text/plain', state.text.slice(a, b));
    e.preventDefault();
    replaceRange(a, b, '', 'cut');
  });
  input.addEventListener('paste', (e) => {
    e.preventDefault();
    insertText(e.clipboardData.getData('text/plain'), 'paste');
  });

  let dragging = false;
  page.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    focusEditor();
    dragging = true;
    moveTo(slotAtPoint(e.clientX, e.clientY), e.shiftKey);
  });
  window.addEventListener('mousemove', (e) => {
    if (dragging) moveTo(slotAtPoint(e.clientX, e.clientY), true);
  });
  window.addEventListener('mouseup', () => { dragging = false; });

  roman.addEventListener('input', () => {
    pushUndo('type');
    state.caret = state.anchor = setText(roman.value, roman.selectionStart);
    if (roman.value !== state.text) {
      roman.value = state.text;
      roman.setSelectionRange(state.caret, state.caret);
    }
    state.dirty = true;
    render();
    scheduleAutosave();
  });

  // ---- Sign palette ------------------------------------------------------------

  function paletteButton(label, title, svgInner, viewH, onClick, spineEnd = viewH + 14) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'glyph-btn';
    btn.title = title;
    btn.innerHTML = `<svg viewBox="-24 -14 148 ${viewH + 28}" aria-hidden="true">` +
      `<line x1="50" y1="-14" x2="50" y2="${spineEnd}" stroke="currentColor" stroke-width="6"/>${svgInner}</svg>` +
      `<span>${escapeXml(label)}</span>`;
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => { onClick(); focusEditor(); });
    return btn;
  }

  function buildPalette() {
    const el = $('palette');
    el.innerHTML = '';
    const group = (title, buttons) => {
      const h = document.createElement('h3');
      h.textContent = title;
      const grid = document.createElement('div');
      grid.className = 'glyph-grid';
      grid.append(...buttons);
      el.append(h, grid);
    };
    const signs = (kind) => S.GLYPHS.filter((g) => g.kind === kind).map((g) =>
      paletteButton([g.roman, ...g.aliases].join(' '), `Insert “${g.roman}”` + (g.aliases.length ? ` (also typed as ${g.aliases.join(', ')})` : ''),
        `<use href="#${glyphPrefix()}${g.id}" x="${g.box[0]}" y="${g.box[1]}" width="${g.box[2]}" height="${g.box[3]}"/>`, g.height, () => insertSign(g.roman)));
    group('Consonants', signs('consonant'));
    group('Vowels', signs('vowel'));
    group('Punctuation', [
      paletteButton(S.EXTEND, 'Extend the spine (-)', '', 60, () => insertText(S.EXTEND, 'palette')),
      ...Object.entries(S.PUNCTUATION).map(([ch, m]) => {
        // Units of 100 = font size; the drawing is centred at y 30.
        const shape = L.markShape(m), oy = 30 - shape.height * 50;
        const P = ([x, y]) => [50 + x * 100, oy + y * 100];
        const stroke = `fill="none" stroke="currentColor" stroke-width="${S.STROKE_WIDTH}"`;
        let svg = shape.polys.map((poly) => `<polygon points="${poly.map(P).join(' ')}" ${stroke} stroke-linejoin="round"/>`).join('') +
          shape.lines.map(([x1, y1, x2, y2]) => { const [a, b] = P([x1, y1]), [c, d] = P([x2, y2]); return `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" ${stroke} stroke-linecap="round"/>`; }).join('');
        if (m.joinNext) svg += `<line x1="50" y1="${oy + shape.bottom * 100}" x2="50" y2="74" stroke="currentColor" stroke-width="6"/>`;
        const name = m.name[0].toUpperCase() + m.name.slice(1);
        const what = m.joinNext ? 'ends the spine; a letter right after it hangs from it' : 'ends the spine';
        return paletteButton(ch, `${name} (${ch}): ${what}`, svg, 60, () => insertText(ch, 'palette'), oy + shape.top * 100);
      }),
    ]);
  }

  // The selected text, or else the word the caret is in or next to, without
  // punctuation at its ends: what "Add to lexicon" defines.
  function wordAtCaret() {
    const [a, b] = selRange();
    let s0 = a, s1 = b;
    if (a === b) {
      while (s0 > 0 && !/\s/.test(state.text[s0 - 1])) s0--;
      while (s1 < state.text.length && !/\s/.test(state.text[s1])) s1++;
    }
    const edge = (ch) => /\s/.test(ch) || ch in S.PUNCTUATION;
    while (s0 < s1 && edge(state.text[s0])) s0++;
    while (s1 > s0 && edge(state.text[s1 - 1])) s1--;
    return state.text.slice(s0, s1);
  }

  // ---- Files -------------------------------------------------------------------

  function download(name, data, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function save(saveAs) {
    if (window.showSaveFilePicker) {
      try {
        if (!state.fileHandle || saveAs) {
          state.fileHandle = await window.showSaveFilePicker({
            suggestedName: state.fileName,
            types: [{ description: 'Kalyt text', accept: { 'text/plain': ['.kalyt', '.txt'] } }],
          });
        }
        const w = await state.fileHandle.createWritable();
        await w.write(state.text);
        await w.close();
        state.fileName = state.fileHandle.name;
      } catch (err) {
        if (err.name === 'AbortError') return;
        alert('Could not save: ' + err.message);
        return;
      }
    } else {
      download(state.fileName, state.text, 'text/plain;charset=utf-8');
    }
    state.dirty = false;
    updateStatus();
    scheduleAutosave();
  }

  function confirmDiscard() {
    return !state.dirty || confirm('Discard unsaved changes?');
  }

  function openFile() {
    if (confirmDiscard()) fileInput.click();
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (file) loadDocument(await file.text(), file.name);
  });

  function loadDocument(text, name, dirty) {
    state.fileName = name;
    state.fileHandle = null;
    state.undo = [];
    state.redo = [];
    state.caret = state.anchor = setText(text, 0);
    state.dirty = !!dirty;
    render();
    syncRoman(true);
    scheduleAutosave();
    focusEditor();
  }

  function newDocument() {
    if (confirmDiscard()) loadDocument('', 'untitled.kalyt');
  }

  function exportSvg() {
    relayout();
    const { colW, pad, height } = state.geo;
    const width = state.lay.columns * colW + 2 * pad;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
      `<rect width="100%" height="100%" fill="#fffdf8"/>` +
      `<defs>${S.defsMarkup()}</defs>` +
      `<g color="#1d1b18">${contentMarkup(width, null)}</g>` +
      '</svg>';
    download(state.fileName.replace(/\.[^.]*$/, '') + '.svg', svg, 'image/svg+xml');
  }

  let autosaveTimer = 0;
  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      try {
        localStorage.setItem(DOC_KEY, JSON.stringify({ text: state.text, fileName: state.fileName, dirty: state.dirty }));
      } catch { /* storage full or disabled */ }
    }, 400);
  }

  // The draft survives in localStorage, but warn so unsaved work isn't
  // mistaken for saved work.
  window.addEventListener('beforeunload', (e) => {
    if (state.dirty) e.preventDefault();
  });

  // ---- Settings & toolbar --------------------------------------------------------

  function applySettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
    document.body.classList.toggle('hide-roman', !state.settings.showRoman);
    render();
    window.dispatchEvent(new CustomEvent('kalytxt:settings', { detail: { ...state.settings } }));
  }

  const size = $('opt-size');
  const showRoman = $('opt-roman');
  size.value = state.settings.em;
  showRoman.checked = state.settings.showRoman;
  size.addEventListener('input', () => { state.settings.em = Number(size.value); applySettings(); });
  showRoman.addEventListener('change', () => { state.settings.showRoman = showRoman.checked; applySettings(); });
  const styled = $('opt-styled');
  styled.checked = state.settings.styled;
  styled.addEventListener('change', () => { state.settings.styled = styled.checked; buildPalette(); applySettings(); });

  $('btn-new').addEventListener('click', newDocument);
  $('btn-open').addEventListener('click', openFile);
  $('btn-save').addEventListener('click', () => save(false));
  $('btn-export').addEventListener('click', exportSvg);
  $('btn-define').addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('kalytxt:define', { detail: { kalyt: wordAtCaret() } }));
  });
  window.addEventListener('kalytxt:tab', (e) => {
    if (e.detail.tab !== 'text') return;
    render();
    syncRoman(true);
    focusEditor();
  });
  window.addEventListener('resize', render);

  // ---- Start -------------------------------------------------------------------

  $('glyph-defs').innerHTML = `<defs>${S.defsMarkup()}</defs>`;
  buildPalette();
  document.body.classList.toggle('hide-roman', !state.settings.showRoman);

  const doc = loadJSON(DOC_KEY);
  loadDocument(typeof doc.text === 'string' ? doc.text : SAMPLE, doc.fileName || 'untitled.kalyt', doc.dirty);
  state.caret = state.anchor = slots()[slots().length - 1].offset;
  render();
})();
