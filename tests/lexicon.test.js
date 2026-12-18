const test = require('node:test');
const assert = require('node:assert/strict');
const LX = require('../src/lexicon-data.js');
const R = require('../src/render.js');

const words = (entries) => entries.map((e) => e.kalyt || e.english);

test('lexicon: entries may be incomplete, but not empty', () => {
  let { entries, entry } = LX.add([], { kalyt: ' kalita ', english: '' }, 1000);
  assert.equal(entry.kalyt, 'kalita');
  assert.deepEqual(LX.missing(entry), ['english']);
  assert.equal(LX.isComplete(entry), false);
  ({ entries, entry } = LX.add(entries, { english: 'house' }, 1001));
  assert.deepEqual(LX.missing(entry), ['kalyt']);
  const none = LX.add(entries, { kalyt: '  ', english: '', pos: '' });
  assert.equal(none.entry, null);
  assert.equal(none.entries.length, 2);
});

test('lexicon: updating fills an entry in and keeps its id and creation time', () => {
  const { entries, entry } = LX.add([], { kalyt: 'kalita' }, 1000);
  const [e] = LX.update(entries, entry.id, { english: 'house;  home ', pos: 'noun' }, 2000);
  assert.equal(e.id, entry.id);
  assert.equal(e.created, 1000);
  assert.equal(e.updated, 2000);
  assert.ok(LX.isComplete(e));
  assert.deepEqual(LX.senses(e), ['house', 'home']);
  assert.equal(LX.remove([e], e.id).length, 0);
});

test('lexicon: quick-entry lines', () => {
  assert.deepEqual(LX.parseLine('kalita = house; home (noun)'), { kalyt: 'kalita', english: 'house; home', pos: 'noun' });
  assert.deepEqual(LX.parseLine('sunako\tto sing'), { kalyt: 'sunako', english: 'to sing', pos: '' });
  assert.deepEqual(LX.parseLine('moe'), { kalyt: 'moe', english: '', pos: '' });
  assert.deepEqual(LX.parseLine('= water'), { kalyt: '', english: 'water', pos: '' });
  assert.equal(LX.parseLine('   '), null);
  assert.equal(LX.parseLines('ka = a\n\nna = b\n').length, 2);
});

test('lexicon: search covers both languages, ignoring case, accents and break marks', () => {
  let entries = [];
  for (const f of [{ kalyt: "s'ha", english: 'Café' }, { kalyt: 'kalita', english: 'house' }, { kalyt: 'ne', notes: 'a particle' }]) {
    entries = LX.add(entries, f).entries;
  }
  assert.deepEqual(words(LX.search(entries, 'sha')), ["s'ha"]);
  assert.deepEqual(words(LX.search(entries, 'cafe')), ["s'ha"]);
  assert.deepEqual(words(LX.search(entries, 'HOUSE')), ['kalita']);
  assert.deepEqual(words(LX.search(entries, 'particle')), ['ne']);
  assert.equal(LX.search(entries, '').length, 3);
});

test('lexicon: Kalyt order follows the palette (k g t d …), entries without a word last', () => {
  let entries = [];
  for (const f of [{ english: 'no word yet' }, { kalyt: 'ta' }, { kalyt: 'ga' }, { kalyt: 'ka' }, { kalyt: 'kala' }, { kalyt: 'ki' }]) {
    entries = LX.add(entries, f).entries;
  }
  // consonants k g t …; vowels in palette order (a e i …) after them
  assert.deepEqual(words(LX.sort(entries, 'kalyt')), ['ka', 'kala', 'ki', 'ga', 'ta', 'no word yet']);
  assert.deepEqual(words(LX.sort(entries, 'english')).slice(0, 1), ['no word yet']);
});

test('lexicon: files round-trip and merge by id, newer copy wins', () => {
  const a = LX.add([], { kalyt: 'ka', english: 'one' }, 1000).entries;
  const file = LX.serialize(a);
  assert.deepEqual(LX.parse(file), a);
  const newer = LX.update(a, a[0].id, { english: 'one, single' }, 5000);
  const extra = LX.add(newer, { kalyt: 'na' }, 6000).entries;
  const m = LX.merge(a, extra);
  assert.equal(m.added, 1);
  assert.equal(m.updated, 1);
  assert.equal(m.entries[0].english, 'one, single');
  assert.equal(LX.merge(extra, a).updated, 0); // older copy doesn't overwrite
  assert.throws(() => LX.parse('{"hello":1}'));
  assert.equal(LX.parse('[{"kalyt":"ka"},{},null]').length, 1); // a bare array works; junk dropped
});

test('render: a word is drawn in one column, sized to fit', () => {
  const short = R.word('ka', { em: 30 });
  const long = R.word('kalitasunako', { em: 30 });
  assert.match(short.svg, /^<svg [^>]*width="\d+" height="\d+"/);
  assert.match(short.svg, /href="#kg-/);
  assert.equal(short.width, long.width);
  assert.ok(long.height > short.height * 3);
  assert.match(R.word('ka', { styled: true }).svg, /href="#ks-/);
  assert.equal(R.word('ka ne', { em: 30 }).width, short.width); // a phrase stays in one column
});
