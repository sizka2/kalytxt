const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { sanitize, build } = require('../tools/build-letters.js');

const INKSCAPE_FILE = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
     xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="100" height="80" viewBox="0 0 100 80">
  <metadata><rdf>stuff</rdf></metadata>
  <defs id="defs1"/>
  <sodipodi:namedview pagecolor="#fff"><sodipodi:guide position="50,0" orientation="1,0"/></sodipodi:namedview>
  <g id="guide" inkscape:label="guide"><line x1="50" y1="0" x2="50" y2="80" stroke="blue"/></g>
  <g id="layer1" inkscape:groupmode="layer" transform="translate(1,2)">
    <path id="path1" d="M50 6 L86 74 L14 74 Z" style="fill:#000000;stroke:#000;stroke-width:3;stroke-dasharray:2 2" sodipodi:nodetypes="ccc"/>
    <circle cx="50" cy="40" r="5" fill="red" stroke-width="2"/>
  </g>
</svg>`;

test('sanitize keeps the drawing and its size, drops editor data and styling', () => {
  const s = sanitize(INKSCAPE_FILE, 'test.svg');
  assert.equal(s.viewBox, '0 0 100 80');
  assert.deepEqual(s.box, [0, 0, 100, 80]);
  assert.deepEqual(s.warnings, []);
  assert.match(s.markup, /<path d="M50 6 L86 74 L14 74 Z" style="stroke-dasharray:2 2"\/>/);
  assert.match(s.markup, /<circle cx="50" cy="40" r="5"\/>/);
  assert.match(s.markup, /transform="translate\(1,2\)"/);
  assert.doesNotMatch(s.markup, /guide|metadata|sodipodi|inkscape|defs|id=|fill|stroke-width|blue/);
});

test('sanitize keeps wide pages as they are (100 units = font size)', () => {
  const s = sanitize('<svg viewBox="0 0 130 26"><circle cx="104" cy="13" r="11"/></svg>', 'o.svg');
  assert.deepEqual(s.box, [0, 0, 130, 26]);
});

test('sanitize falls back to width/height and warns about empty drawings', () => {
  const s = sanitize('<svg width="100" height="30"></svg>', 'e.svg');
  assert.equal(s.viewBox, '0 0 100 30');
  assert.equal(s.warnings.length, 1);
  assert.throws(() => sanitize('<svg></svg>', 'bad.svg'), /viewBox/);
});

test('src/letters.js is up to date with letters/ (run `npm run letters`)', () => {
  const current = fs.readFileSync(path.join(__dirname, '..', 'src', 'letters.js'), 'utf8');
  assert.equal(current, build({ dryRun: true }));
});
