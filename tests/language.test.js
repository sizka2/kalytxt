const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const LX = require('../src/lexicon-data.js');
const { spellingProblems, duplicates } = require('../tools/lexicon.js');

const FILE = path.join(__dirname, '..', 'language', 'lexicon.json');

test('language/lexicon.json is a valid lexicon file', () => {
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  assert.equal(data.format, LX.FORMAT);
  assert.ok(Array.isArray(data.entries));
  const entries = LX.parse(data);
  assert.equal(entries.length, data.entries.length, 'no empty or malformed entries');
  assert.equal(new Set(entries.map((e) => e.id)).size, entries.length, 'ids are unique');
});

test('language/lexicon.json: every word is Kalyt romanization, no duplicates', () => {
  const entries = LX.parse(fs.readFileSync(FILE, 'utf8'));
  const bad = entries.flatMap((e) => spellingProblems(e).map((p) => `${e.kalyt}: ${p}`));
  assert.deepEqual(bad, []);
  assert.deepEqual(duplicates(entries).map(([a]) => a.kalyt), []);
});

test('lexicon tool: spelling check flags capitals, digits and punctuation', () => {
  assert.deepEqual(spellingProblems({ kalyt: "kalita s'ha-" }), []);
  assert.equal(spellingProblems({ kalyt: 'Kalita2.' }).length, 1);
  assert.match(spellingProblems({ kalyt: 'Kalita2.' })[0], /"K" "2" "\."/);
});
