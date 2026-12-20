#!/usr/bin/env node
/*
 * Command line tool for the language's lexicon, language/lexicon.json.
 * Uses the same entry logic as the website (src/lexicon-data.js) and writes
 * the file sorted in Kalyt order, so diffs stay small and readable.
 *
 *   npm run lexicon -- add "kalita = house; home (noun)" ["moe" …]   (or lines on stdin)
 *   npm run lexicon -- find <text>        search either language
 *   npm run lexicon -- list               everything, in Kalyt order
 *   npm run lexicon -- incomplete         entries missing the Kalyt or the English
 *   npm run lexicon -- check              spelling problems and duplicates (exit 1 if any)
 *   npm run lexicon -- import <file>      merge another lexicon file (newer copies win)
 *
 * --file <path> works on another lexicon file.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const LX = require('../src/lexicon-data.js');
const S = require('../src/script.js');

const DEFAULT_FILE = path.join(__dirname, '..', 'language', 'lexicon.json');

// Problems with how an entry's Kalyt word is written: anything the script
// would not draw as Kalyt letters (capitals, digits, punctuation, other characters).
function spellingProblems(e) {
  if (!e.kalyt) return [];
  const bad = new Set();
  for (const t of S.tokenize(e.kalyt)) {
    if (t.glyph || ['space', 'extend', 'break'].includes(t.type)) continue;
    bad.add(e.kalyt.slice(t.start, t.end));
  }
  return bad.size ? [`not Kalyt romanization: ${[...bad].map((c) => JSON.stringify(c)).join(' ')}`] : [];
}

// Entries with the same word and the same English (after folding case and spaces).
function duplicates(entries) {
  const seen = new Map(), out = [];
  for (const e of entries) {
    if (!e.kalyt || !e.english) continue;
    const key = e.kalyt + '\u0000' + e.english.toLowerCase();
    if (seen.has(key)) out.push([seen.get(key), e]);
    else seen.set(key, e);
  }
  return out;
}

function format(e) {
  const missing = LX.missing(e);
  return (e.kalyt || '(no Kalyt)') +
    (e.english ? ` = ${e.english}` : '') +
    (e.pos ? ` (${e.pos})` : '') +
    (missing.length ? `   [needs ${missing.join(', ')}]` : '') +
    (e.notes ? `\n    ${e.notes.replace(/\n/g, '\n    ')}` : '');
}

function read(file) {
  if (!fs.existsSync(file)) return [];
  return LX.parse(fs.readFileSync(file, 'utf8'));
}

function write(file, entries) {
  fs.writeFileSync(file, LX.serialize(LX.sort(entries, 'kalyt')));
}

function main(argv) {
  let file = DEFAULT_FILE;
  const i = argv.indexOf('--file');
  if (i >= 0) { file = path.resolve(argv[i + 1]); argv.splice(i, 2); }
  const [cmd, ...args] = argv;
  let entries = read(file);

  switch (cmd) {
    case 'add': {
      const lines = args.length ? args : fs.readFileSync(0, 'utf8').split(/\r?\n/);
      const rows = lines.map(LX.parseLine).filter(Boolean);
      if (!rows.length) { console.error('Nothing to add. Give entries like "kalita = house (noun)".'); return 1; }
      const added = [];
      for (const r of rows) {
        const res = LX.add(entries, r);
        entries = res.entries;
        added.push(res.entry);
      }
      write(file, entries);
      for (const e of added) {
        console.log('added  ' + format(e));
        for (const p of spellingProblems(e)) console.log('  warning: ' + p);
        const same = entries.filter((o) => o !== e && o.kalyt && o.kalyt === e.kalyt);
        for (const o of same) console.log(`  note: "${e.kalyt}" is also in the lexicon as: ${o.english || '(no English)'}`);
      }
      return 0;
    }
    case 'find': {
      const hits = LX.sort(LX.search(entries, args.join(' ')), 'kalyt');
      for (const e of hits) console.log(format(e));
      console.log(`${hits.length} of ${entries.length} entries`);
      return 0;
    }
    case 'list':
    case 'incomplete': {
      const shown = LX.sort(cmd === 'list' ? entries : entries.filter((e) => !LX.isComplete(e)), 'kalyt');
      for (const e of shown) console.log(format(e));
      console.log(`${shown.length} of ${entries.length} entries`);
      return 0;
    }
    case 'check': {
      let problems = 0;
      for (const e of entries) for (const p of spellingProblems(e)) { console.log(`${e.kalyt}: ${p}`); problems++; }
      for (const [a, b] of duplicates(entries)) { console.log(`duplicate: ${format(a)}  (ids ${a.id}, ${b.id})`); problems++; }
      const incomplete = entries.filter((e) => !LX.isComplete(e)).length;
      console.log(`${entries.length} entries, ${incomplete} incomplete, ${problems} problem${problems === 1 ? '' : 's'}`);
      return problems ? 1 : 0;
    }
    case 'import': {
      if (!args[0]) { console.error('Usage: npm run lexicon -- import <file>'); return 1; }
      const res = LX.merge(entries, LX.parse(fs.readFileSync(args[0], 'utf8')));
      write(file, res.entries);
      console.log(`${res.added} added, ${res.updated} updated; ${res.entries.length} entries now`);
      return 0;
    }
    default:
      console.log(fs.readFileSync(__filename, 'utf8').match(/\/\*([\s\S]*?)\*\//)[1].replace(/^ \* ?/gm, '').trim());
      return cmd ? 1 : 0;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { spellingProblems, duplicates };
