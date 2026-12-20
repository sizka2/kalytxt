/*
 * The lexicon view: the published Kalyt dictionary, read-only.
 *
 * Shows language/lexicon.json, which is edited only with the command line
 * tool (npm run lexicon). The file is fetched again whenever the view is
 * opened or the page comes back into view, and every minute while the view
 * is open, so changes to it show up without a reload. See lexicon-data.js
 * for the entry format, search and Kalyt order.
 *
 * Fetching needs the page to be served over http(s) (GitHub Pages, or
 * npm run serve locally); a page opened straight from disk cannot load it.
 */
(function () {
  'use strict';

  const LX = window.KalytLexicon;
  const R = window.KalytRender;

  const SOURCE = 'language/lexicon.json';
  const POLL_MS = 60 * 1000;
  const PREFS_KEY = 'kalytxt.lexicon.view';
  const SETTINGS_KEY = 'kalytxt.settings';
  const WORD_EM = 30;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const loadJSON = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

  const list = $('lex-list');
  const search = $('lex-search'), filter = $('lex-filter'), sortSel = $('lex-sort');
  const countEl = $('lex-count'), statusEl = $('lex-status');

  const prefs = Object.assign({ sort: 'kalyt', filter: 'all' }, loadJSON(PREFS_KEY));
  const state = {
    entries: [],
    raw: null,        // the file's text as last loaded, to skip redraws when nothing changed
    loaded: false,
    error: null,
    styled: !!(loadJSON(SETTINGS_KEY) || {}).styled,
  };

  // ---- Loading ----------------------------------------------------------------

  let loading = null;
  function load() {
    if (loading) return loading;
    loading = (async () => {
      try {
        const res = await fetch(SOURCE, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`.trim());
        const text = await res.text();
        if (text !== state.raw || state.error) {
          state.entries = LX.parse(text);
          state.raw = text;
          state.error = null;
          state.loaded = true;
          render();
        }
      } catch (err) {
        // Keep showing what was loaded before; only an empty view reports the error.
        if (!state.loaded) {
          state.error = location.protocol === 'file:'
            ? 'The lexicon can’t be loaded from a page opened as a file. Run <code>npm run serve</code> and open the address it prints.'
            : `The lexicon could not be loaded (${esc(err.message || String(err))}).`;
          render();
        }
      } finally {
        loading = null;
      }
    })();
    return loading;
  }

  const showing = () => window.KalytApp.current === 'lexicon' && document.visibilityState === 'visible';
  setInterval(() => { if (showing()) load(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (showing()) load(); });
  window.addEventListener('kalytxt:tab', (ev) => { if (ev.detail.tab === 'lexicon') load(); });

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
    return `<li class="lex-entry${missing.length ? ' incomplete' : ''}">` +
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

  function render() {
    if (state.error) {
      list.innerHTML = `<li class="lex-empty">${state.error}</li>`;
      countEl.textContent = '';
      return;
    }
    if (!state.loaded) {
      list.innerHTML = '<li class="lex-empty">Loading the lexicon…</li>';
      countEl.textContent = '';
      return;
    }
    const shown = visibleEntries();
    list.innerHTML = shown.map(entryMarkup).join('') ||
      `<li class="lex-empty">${state.entries.length ? 'No entries match.' : 'The lexicon is empty.'}</li>`;
    const incomplete = state.entries.filter((e) => !LX.isComplete(e)).length;
    countEl.textContent = (shown.length !== state.entries.length ? `${shown.length} of ` : '') +
      `${state.entries.length} entr${state.entries.length === 1 ? 'y' : 'ies'}` +
      (incomplete ? ` · ${incomplete} incomplete` : '');
    const newest = state.entries.reduce((t, e) => Math.max(t, e.updated || 0), 0);
    statusEl.textContent = newest ? `Last changed ${new Date(newest).toLocaleDateString(undefined, { dateStyle: 'medium' })}.` : '';
  }

  // ---- Search, filter, sort --------------------------------------------------

  sortSel.value = prefs.sort;
  filter.value = prefs.filter;
  const savePrefs = () => localStorage.setItem(PREFS_KEY, JSON.stringify({ sort: sortSel.value, filter: filter.value }));
  search.addEventListener('input', render);
  filter.addEventListener('change', () => { savePrefs(); render(); });
  sortSel.addEventListener('change', () => { savePrefs(); render(); });

  // The Stylised switch redraws the words.
  window.addEventListener('kalytxt:settings', (ev) => {
    if (!!ev.detail.styled === state.styled) return;
    state.styled = !!ev.detail.styled;
    render();
  });

  render();
  load();
})();
