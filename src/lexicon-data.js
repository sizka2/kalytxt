/*
 * The Kalyt lexicon: dictionary entries and what can be done with them,
 * independent of the page (so it can be tested, and reused by later tools).
 *
 * An entry:
 *   { id, kalyt, english, pos, notes, created, updated }
 *     kalyt   - the word in romanization, as typed in the editor ("kalita")
 *     english - translation(s); separate senses with ";" ("house; home")
 *     pos     - part of speech, free text ("noun")
 *     notes   - anything else
 *     created / updated - ms timestamps
 * Every field may be empty: an entry only needs something in it. An entry
 * without a Kalyt word or an English translation is "incomplete" and can be
 * filled in later.
 *
 * Files: JSON, { format: "kalytxt-lexicon", version: 1, entries: [...] }.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./script.js'));
  else root.KalytLexicon = factory(root.KalytScript);
})(typeof self !== 'undefined' ? self : this, function (S) {
  'use strict';

  const FORMAT = 'kalytxt-lexicon';
  const VERSION = 1;
  const FIELDS = ['kalyt', 'english', 'pos', 'notes'];
  // Fields an entry is incomplete without.
  const REQUIRED = ['kalyt', 'english'];

  let counter = 0;
  function newId(now) {
    counter = (counter + 1) % 1e6;
    return now.toString(36) + '-' + counter.toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

  // A well-formed entry from anything entry-like; fills ids and times.
  function normalize(raw, now = Date.now()) {
    const e = { id: typeof raw.id === 'string' && raw.id ? raw.id : newId(now) };
    for (const f of FIELDS) e[f] = clean(raw[f]);
    e.notes = typeof raw.notes === 'string' ? raw.notes.trim() : ''; // notes keep their line breaks
    e.created = Number.isFinite(raw.created) ? raw.created : now;
    e.updated = Number.isFinite(raw.updated) ? raw.updated : e.created;
    return e;
  }

  const isEmpty = (e) => FIELDS.every((f) => !e[f]);
  const missing = (e) => REQUIRED.filter((f) => !e[f]);
  const isComplete = (e) => missing(e).length === 0;
  const senses = (e) => e.english.split(';').map((s) => s.trim()).filter(Boolean);

  // ---- Adding ----------------------------------------------------------------

  // Adds an entry made from `fields`; returns { entries, entry } (a new list),
  // or { entries, entry: null } if the fields were all empty.
  function add(entries, fields, now = Date.now()) {
    const entry = normalize(Object.assign({}, fields, { id: undefined, created: now, updated: now }), now);
    if (isEmpty(entry)) return { entries, entry: null };
    return { entries: entries.concat([entry]), entry };
  }

  function update(entries, id, fields, now = Date.now()) {
    return entries.map((e) => (e.id === id ? normalize(Object.assign({}, e, fields, { id, created: e.created, updated: now }), now) : e));
  }

  const remove = (entries, id) => entries.filter((e) => e.id !== id);

  // One line of quick or bulk entry:
  //   "kalita = house; home"     kalyt = english
  //   "kalita = house (noun)"    a trailing "(…)" is the part of speech
  //   "kalita"                   just the word (incomplete)
  //   "= house"                  just the translation (incomplete)
  // A tab works like "=", so two columns pasted from a spreadsheet work too.
  function parseLine(line) {
    let s = line.trim();
    if (!s) return null;
    const out = { kalyt: '', english: '', pos: '' };
    const m = s.match(/^(.*?)\s*(?:=|\t)\s*(.*)$/);
    if (m) { out.kalyt = m[1]; s = m[2]; } else { out.kalyt = s; s = ''; }
    const p = s.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
    if (p) { s = p[1]; out.pos = p[2]; }
    out.english = s;
    for (const k in out) out[k] = clean(out[k]);
    return out.kalyt || out.english || out.pos ? out : null;
  }

  const parseLines = (text) => text.split(/\r?\n/).map(parseLine).filter(Boolean);

  // ---- Finding ---------------------------------------------------------------

  const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Romanization compared without break marks ("s'ha" finds "sha" and back).
  const foldKalyt = (s) => s.split(S.BREAK).join('');

  // Entries matching `query` in any field (case- and accent-insensitive).
  function search(entries, query) {
    const q = fold(clean(query));
    if (!q) return entries.slice();
    const qk = foldKalyt(q);
    return entries.filter((e) =>
      fold(foldKalyt(e.kalyt)).includes(qk) || fold(e.english).includes(q) || fold(e.pos).includes(q) || fold(e.notes).includes(q));
  }

  // ---- Ordering --------------------------------------------------------------

  // Kalyt alphabetical order: letters in palette order (consonants, then
  // vowels); "-" and anything else after the letters, by character.
  const glyphRank = new Map(S.GLYPHS.map((g, i) => [g.id, i]));
  function kalytKey(word) {
    const key = [];
    for (const t of S.tokenize(word)) {
      if (t.glyph) key.push(glyphRank.get(t.glyph.id));
      else if (t.type === 'break') continue;
      else if (t.type === 'space') key.push(-1); // "ka la" before "kala"
      else key.push(S.GLYPHS.length + word.codePointAt(t.start));
    }
    return key;
  }

  function compareKeys(a, b) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
    return a.length - b.length;
  }

  const byEnglish = (a, b) => fold(a.english).localeCompare(fold(b.english)) || a.created - b.created;

  // Entries without the sorted-by field go last, in the order they were added.
  const SORTS = {
    kalyt: (a, b) => (!a.kalyt - !b.kalyt) || compareKeys(kalytKey(a.kalyt), kalytKey(b.kalyt)) || byEnglish(a, b),
    english: (a, b) => (!a.english - !b.english) || byEnglish(a, b),
    recent: (a, b) => b.updated - a.updated,
  };

  const sort = (entries, by) => entries.slice().sort(SORTS[by] || SORTS.kalyt);

  // ---- Files -----------------------------------------------------------------

  function serialize(entries) {
    return JSON.stringify({ format: FORMAT, version: VERSION, entries }, null, 2) + '\n';
  }

  // Entries from a lexicon file (or a bare array of entries). Throws on
  // anything else.
  function parse(json) {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    const list = Array.isArray(data) ? data : data && data.format === FORMAT && Array.isArray(data.entries) ? data.entries : null;
    if (!list) throw new Error('not a kalytxt lexicon file');
    return list.filter((e) => e && typeof e === 'object').map((e) => normalize(e)).filter((e) => !isEmpty(e));
  }

  // Adds `incoming` to `entries`. An entry already present (same id) is
  // replaced only if the incoming copy is newer. Returns { entries, added, updated }.
  function merge(entries, incoming) {
    const out = entries.slice();
    const at = new Map(out.map((e, i) => [e.id, i]));
    let added = 0, updated = 0;
    for (const e of incoming) {
      if (!at.has(e.id)) { at.set(e.id, out.length); out.push(e); added++; }
      else if (e.updated > out[at.get(e.id)].updated) { out[at.get(e.id)] = e; updated++; }
    }
    return { entries: out, added, updated };
  }

  return {
    FORMAT, VERSION, FIELDS, REQUIRED,
    normalize, isEmpty, missing, isComplete, senses,
    add, update, remove, parseLine, parseLines,
    search, sort, kalytKey,
    serialize, parse, merge,
  };
});
