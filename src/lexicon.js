/*
 * The lexicon view: a dictionary of Kalyt words with English translations.
 * Entries are kept in localStorage (and can be exported / imported as JSON);
 * see lexicon-data.js for the entry format and the logic.
 *
 * Adding is meant to be quick: type the romanization, Tab, the English,
 * Enter. Any field can be left empty; incomplete entries are marked and can
 * be listed on their own to fill in later. "Add to lexicon" in the text view
 * starts an entry from the word at the caret.
 */
(function () {
  'use strict';

  const LX = window.KalytLexicon;
  const R = window.KalytRender;

  const KEY = 'kalytxt.lexicon';
  const PREFS_KEY = 'kalytxt.lexicon.view';
  const SETTINGS_KEY = 'kalytxt.settings';
  const WORD_EM = 30;
  const PREVIEW_EM = 34;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const loadJSON = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

  const form = $('lex-add');
  const fKalyt = $('lex-kalyt'), fEnglish = $('lex-english'), fPos = $('lex-pos');
  const preview = $('lex-add-preview');
  const hint = $('lex-add-hint');
  const list = $('lex-list');
  const search = $('lex-search'), filter = $('lex-filter'), sortSel = $('lex-sort');
  const countEl = $('lex-count'), statusEl = $('lex-status');
  const bulk = $('lex-bulk'), bulkText = $('lex-bulk-text');
  const fileInput = $('lex-file');

  const prefs = Object.assign({ sort: 'kalyt', filter: 'all' }, loadJSON(PREFS_KEY));
  const state = {
    entries: loadEntries(),
    styled: !!(loadJSON(SETTINGS_KEY) || {}).styled,
    editing: null,    // id of the entry open for editing
    flash: null,      // id of an entry to highlight once (just added or saved)
    undo: null,       // { entry, index } of the last deleted entry
  };

  function loadEntries() {
    try { return LX.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
  }

  function persist() {
    try {
      localStorage.setItem(KEY, LX.serialize(state.entries));
    } catch {
      setStatus('Could not save the lexicon in this browser. Use Export to keep a copy.');
    }
  }

  function commit(entries) {
    state.entries = entries;
    persist();
    render();
  }

  // ---- Drawing Kalyt ---------------------------------------------------------

  const cache = new Map();
  function script(text, em) {
    const key = `${state.styled ? 's' : 'p'}|${em}|${text}`;
    if (!cache.has(key)) {
      if (cache.size > 2000) cache.clear();
      cache.set(key, R.word(text, { em, styled: state.styled }).svg);
    }
    return cache.get(key);
  }

  function updatePreview() {
    const text = fKalyt.value.trim();
    preview.innerHTML = text ? script(text, PREVIEW_EM) : '';
    preview.classList.toggle('empty', !text);
    // Tell the user if the word is already in the lexicon (homonyms are fine).
    const same = text ? state.entries.filter((e) => e.kalyt === text) : [];
    if (same.length) {
      const what = same.map((e) => (e.english ? `“${esc(e.english)}”` : 'no translation yet')).join(', ');
      hint.innerHTML = `<span class="lex-dup">Already in the lexicon: <b>${esc(text)}</b> = ${what}.</span> Add again for another meaning, or search to edit it.`;
    } else {
      hint.innerHTML = defaultHint;
    }
  }
  const defaultHint = hint.innerHTML;

  // ---- The list --------------------------------------------------------------

  function visibleEntries() {
    let out = LX.search(state.entries, search.value);
    if (filter.value === 'incomplete') out = out.filter((e) => !LX.isComplete(e));
    return LX.sort(out, sortSel.value);
  }

  const MISSING_LABEL = { kalyt: 'needs Kalyt', english: 'needs English' };

  function entryMarkup(e) {
    const senses = LX.senses(e);
    const missing = LX.missing(e);
    const cls = ['lex-entry', missing.length ? 'incomplete' : '', e.id === state.flash ? 'flash' : ''].filter(Boolean).join(' ');
    return `<li class="${cls}" data-id="${esc(e.id)}" tabindex="0" title="Click to edit">` +
      `<div class="lex-script">${e.kalyt ? script(e.kalyt, WORD_EM) : '<span class="lex-none">?</span>'}</div>` +
      '<div class="lex-body">' +
        '<div class="lex-head">' +
          (e.kalyt ? `<span class="lex-roman">${esc(e.kalyt)}</span>` : '') +
          (e.pos ? `<span class="lex-pos">${esc(e.pos)}</span>` : '') +
          missing.map((f) => `<span class="lex-badge">${MISSING_LABEL[f]}</span>`).join('') +
        '</div>' +
        (senses.length > 1
          ? `<ol class="lex-senses">${senses.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`
          : senses.length ? `<div class="lex-english">${esc(senses[0])}</div>` : '') +
        (e.notes ? `<p class="lex-notes">${esc(e.notes)}</p>` : '') +
      '</div></li>';
  }

  function editorMarkup(e) {
    return `<li class="lex-entry editing" data-id="${esc(e.id)}">` +
      `<div class="lex-script" data-preview>${e.kalyt ? script(e.kalyt, WORD_EM) : ''}</div>` +
      '<form class="lex-edit" autocomplete="off">' +
        `<label>Kalyt <input name="kalyt" value="${esc(e.kalyt)}" spellcheck="false" autocapitalize="off"></label>` +
        `<label>English <input name="english" value="${esc(e.english)}"></label>` +
        `<label class="narrow">Part of speech <input name="pos" value="${esc(e.pos)}" list="lex-pos-list"></label>` +
        `<label class="wide">Notes <textarea name="notes" rows="2">${esc(e.notes)}</textarea></label>` +
        '<div class="lex-edit-actions">' +
          '<button type="submit" class="primary">Save</button>' +
          '<button type="button" data-act="cancel">Cancel</button>' +
          '<span class="spacer"></span>' +
          '<button type="button" data-act="delete" class="danger">Delete</button>' +
        '</div>' +
      '</form></li>';
  }

  function render() {
    const shown = visibleEntries();
    list.innerHTML = shown.map((e) => (e.id === state.editing ? editorMarkup(e) : entryMarkup(e))).join('') ||
      `<li class="lex-empty">${state.entries.length ? 'No entries match.' : 'The lexicon is empty. Add a word above.'}</li>`;
    const incomplete = state.entries.filter((e) => !LX.isComplete(e)).length;
    countEl.textContent = (shown.length !== state.entries.length ? `${shown.length} of ` : '') +
      `${state.entries.length} entr${state.entries.length === 1 ? 'y' : 'ies'}` +
      (incomplete ? ` · ${incomplete} incomplete` : '');
    // Parts of speech already used, for the fields' suggestions.
    const pos = [...new Set(state.entries.map((e) => e.pos).filter(Boolean))].sort();
    $('lex-pos-list').innerHTML = pos.map((p) => `<option value="${esc(p)}">`).join('');
    if (state.flash) {
      const el = list.querySelector(`[data-id="${CSS.escape(state.flash)}"]`);
      if (el) el.scrollIntoView({ block: 'nearest' });
      state.flash = null;
    }
    const edit = list.querySelector('.editing');
    if (edit) wireEditor(edit);
  }

  function setStatus(html) { statusEl.innerHTML = html; }

  // ---- Adding ----------------------------------------------------------------

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const { entries, entry } = LX.add(state.entries, { kalyt: fKalyt.value, english: fEnglish.value, pos: fPos.value });
    if (!entry) { fKalyt.focus(); return; }
    state.flash = entry.id;
    commit(entries);
    setStatus(`Added ${describe(entry)}.` + (LX.isComplete(entry) ? '' : ' It is marked incomplete until both Kalyt and English are filled in.'));
    form.reset();
    updatePreview();
    fKalyt.focus();
  });

  fKalyt.addEventListener('input', updatePreview);

  function describe(e) {
    return e.kalyt ? `“${esc(e.kalyt)}”` + (e.english ? ` (${esc(e.english)})` : '') : `“${esc(e.english || e.pos || e.notes)}”`;
  }

  $('lex-bulk-toggle').addEventListener('click', () => { bulk.hidden = !bulk.hidden; if (!bulk.hidden) bulkText.focus(); });
  $('lex-bulk-cancel').addEventListener('click', () => { bulk.hidden = true; fKalyt.focus(); });
  $('lex-bulk-add').addEventListener('click', () => {
    const rows = LX.parseLines(bulkText.value);
    if (!rows.length) { bulkText.focus(); return; }
    let entries = state.entries;
    for (const r of rows) entries = LX.add(entries, r).entries;
    commit(entries);
    const incomplete = rows.filter((r) => !r.kalyt || !r.english).length;
    setStatus(`Added ${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}` + (incomplete ? ` (${incomplete} incomplete).` : '.'));
    bulkText.value = '';
    bulk.hidden = true;
  });

  // "Add to lexicon" in the text view.
  window.addEventListener('kalytxt:define', (ev) => {
    window.KalytApp.show('lexicon');
    form.reset();
    fKalyt.value = ev.detail.kalyt || '';
    updatePreview();
    (fKalyt.value ? fEnglish : fKalyt).focus();
  });

  // ---- Editing ---------------------------------------------------------------

  // Opening another entry keeps what was typed into the one already open.
  function open(id) {
    const f = list.querySelector('.editing form');
    if (f && state.editing) {
      const fields = { kalyt: f.kalyt.value, english: f.english.value, pos: f.pos.value, notes: f.notes.value };
      if (!LX.isEmpty(LX.normalize(fields))) state.entries = LX.update(state.entries, state.editing, fields);
      persist();
    }
    state.editing = id;
    render();
  }

  function wireEditor(li) {
    const f = li.querySelector('form');
    const id = li.dataset.id;
    const prev = li.querySelector('[data-preview]');
    f.kalyt.addEventListener('input', () => { prev.innerHTML = f.kalyt.value.trim() ? script(f.kalyt.value.trim(), WORD_EM) : ''; });
    // Clicks inside the form are not clicks on the entry.
    f.addEventListener('click', (ev) => ev.stopPropagation());
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fields = { kalyt: f.kalyt.value, english: f.english.value, pos: f.pos.value, notes: f.notes.value };
      if (LX.isEmpty(LX.normalize(fields))) return remove(id);
      state.editing = null;
      state.flash = id;
      commit(LX.update(state.entries, id, fields));
      setStatus('Saved.');
      list.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    });
    f.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); cancel(id); }
      // Enter in the notes adds a line; Ctrl+Enter saves from anywhere.
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); f.requestSubmit(); }
    });
    f.querySelector('[data-act="cancel"]').addEventListener('click', () => cancel(id));
    f.querySelector('[data-act="delete"]').addEventListener('click', () => remove(id));
    const first = LX.missing(state.entries.find((e) => e.id === id) || {})[0];
    (f[first] || f.kalyt).focus();
  }

  function cancel(id) {
    state.editing = null;
    render();
    list.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }

  function remove(id) {
    const index = state.entries.findIndex((e) => e.id === id);
    if (index < 0) return;
    state.undo = { entry: state.entries[index], index };
    state.editing = null;
    commit(LX.remove(state.entries, id));
    setStatus(`Deleted ${describe(state.undo.entry)}. <button type="button" class="link" id="lex-undo">Undo</button>`);
  }

  statusEl.addEventListener('click', (ev) => {
    if (ev.target.id !== 'lex-undo' || !state.undo) return;
    const { entry, index } = state.undo;
    state.undo = null;
    const entries = state.entries.slice();
    entries.splice(index, 0, entry);
    state.flash = entry.id;
    commit(entries);
    setStatus(`Restored ${describe(entry)}.`);
  });

  list.addEventListener('click', (ev) => {
    const li = ev.target.closest('.lex-entry');
    if (li && !li.classList.contains('editing')) open(li.dataset.id);
  });
  list.addEventListener('keydown', (ev) => {
    const li = ev.target.closest('.lex-entry');
    if (!li || li.classList.contains('editing') || ev.target !== li) return;
    if (ev.key === 'Enter') { ev.preventDefault(); open(li.dataset.id); }
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      (ev.key === 'ArrowDown' ? li.nextElementSibling : li.previousElementSibling)?.focus();
    }
  });

  // ---- Search, filter, sort --------------------------------------------------

  sortSel.value = prefs.sort;
  filter.value = prefs.filter;
  const savePrefs = () => localStorage.setItem(PREFS_KEY, JSON.stringify({ sort: sortSel.value, filter: filter.value }));
  search.addEventListener('input', render);
  filter.addEventListener('change', () => { savePrefs(); render(); });
  sortSel.addEventListener('change', () => { savePrefs(); render(); });

  // ---- Files -----------------------------------------------------------------

  $('lex-export').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([LX.serialize(state.entries)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kalyt-lexicon.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Exported ${state.entries.length} entries.`);
  });

  $('lex-import').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const { entries, added, updated } = LX.merge(state.entries, LX.parse(await file.text()));
      commit(entries);
      setStatus(`Imported ${esc(file.name)}: ${added} new, ${updated} updated.`);
    } catch (err) {
      setStatus(`Could not import ${esc(file.name)}: ${esc(err.message)}.`);
    }
  });

  // ---- Keeping in step ---------------------------------------------------------

  // The Stylised switch redraws the words.
  window.addEventListener('kalytxt:settings', (ev) => {
    if (!!ev.detail.styled === state.styled) return;
    state.styled = !!ev.detail.styled;
    updatePreview();
    render();
  });
  // Changes made in another browser tab.
  window.addEventListener('storage', (ev) => {
    if (ev.key !== KEY) return;
    state.entries = loadEntries();
    render();
  });
  window.addEventListener('kalytxt:tab', (ev) => {
    if (ev.detail.tab === 'lexicon' && !state.editing) fKalyt.focus();
  });

  render();
  updatePreview();
  if (window.KalytApp.current === 'lexicon') fKalyt.focus();
})();
