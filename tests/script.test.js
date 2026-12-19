const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/script.js');
const { layout, markShape, METRICS: M } = require('../src/layout.js');

const kinds = (text) => S.tokenize(text).map((t) => (t.glyph ? t.glyph.roman : t.type));
const lay = (text, height = 100) => layout(S.tokenize(text), height, text.length);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);

test('tokenizer: longest match', () => {
  assert.deepEqual(kinds('ngasha'), ['ng', 'a', 'sh', 'a']);
});

test('tokenizer: capital letters are not romanization; they are written as typed', () => {
  assert.deepEqual(kinds('Ngasha'), ['text', 'g', 'a', 'sh', 'a']);
  assert.deepEqual(kinds('KA ka'), ['text', 'text', 'space', 'k', 'a']);
  assert.equal(S.tokenize('K')[0].text, 'K');
});

test('layout: capitals and other characters sit like numerals, with no spine', () => {
  const text = 'ABC ka;';
  const l = lay(text);
  assert.equal(l.spines.length, 1);              // only "ka"
  assert.equal(l.items.length, 6);
  const [a, b] = l.items;
  close(b.y, a.y + M.plainHeight + M.plainGap);
});

test('tokenizer: extend, digits, spaces, newlines, other characters', () => {
  assert.deepEqual(kinds('ka- 12\n;'), ['k', 'a', 'extend', 'space', 'digit', 'digit', 'newline', 'text']);
});

test('consonant clusters are left as typed', () => {
  assert.deepEqual(kinds('kk'), ['k', 'k']);
  assert.deepEqual(kinds('ngk'), ['ng', 'k']);
});

test('aliases: r is written with the l letter, and the text keeps the r', () => {
  assert.deepEqual(kinds('ra la'), ['l', 'a', 'space', 'l', 'a']);
  const [r] = S.tokenize('r');
  assert.equal(r.start, 0);
  assert.equal(r.end, 1);
  assert.deepEqual(S.glyphFor('l').aliases, ['r']);
});

test('aliases: c types ts and ch types tsh', () => {
  assert.deepEqual(kinds('ca cha'), ['ts', 'a', 'space', 'tsh', 'a']);
  assert.deepEqual(kinds("c'ha"), ['ts', 'break', 'h', 'a']);
  const [ch] = S.tokenize('ch');
  assert.equal(ch.end, 2);
  assert.deepEqual(S.glyphFor('ts').aliases, ['c']);
  assert.deepEqual(S.glyphFor('tsh').aliases, ['ch']);
});

test("break mark separates romanizations that would merge", () => {
  assert.deepEqual(kinds("s'h"), ['s', 'break', 'h']);
  assert.deepEqual(kinds('sh'), ['sh']);
  assert.deepEqual(kinds('tsha'), ['tsh', 'a']);
  assert.deepEqual(kinds("ts'ha"), ['ts', 'break', 'h', 'a']);
  assert.deepEqual(kinds('vawiyu'), ['v', 'a', 'w', 'i', 'y', 'u']);
  assert.deepEqual(kinds('ka.ta,'), ['k', 'a', 'punct', 't', 'a', 'punct']);
  assert.equal(S.tokenize(',')[0].mark.angle, 30);
  assert.equal(S.tokenize('.')[0].mark.shape, 'rect');
});

test('signs are outlines only, so the spine shows through', () => {
  for (const g of S.GLYPHS) assert.doesNotMatch(g.markup, /fill|stroke|style=/, g.roman);
  assert.equal((S.defsMarkup().match(/<g fill="none"/g) || []).length, S.GLYPHS.length);
});

test('every sign has a unique id and shape; k and a exist', () => {
  assert.equal(new Set(S.GLYPHS.map((g) => g.id)).size, S.GLYPHS.length);
  assert.equal(new Set(S.GLYPHS.map((g) => g.markup)).size, S.GLYPHS.length);
  assert.equal(S.glyphFor('k').kind, 'consonant');
  assert.equal(S.glyphFor('a').kind, 'vowel');
});

// Layout tests use made-up letters so that redrawing the real ones can't break them:
//   C consonant (0.8 tall)   V vowel (0.2)   R vowel beside the spine (raise 0.5)
//   H tall consonant (1.2, hang 0.3)   plus space, newline, -, ' and digits.
const FAKE = {
  C: { kind: 'consonant', height: 80, hang: 0, raise: 0 },
  V: { kind: 'vowel', height: 20, hang: 0, raise: 0 },
  R: { kind: 'vowel', height: 26, hang: 0, raise: 0.5 },
  N: { kind: 'consonant', height: 80, hang: 0, raise: 0, noRaise: true },
  H: { kind: 'consonant', height: 120, hang: 0.3, raise: 0 },
};
function fakeTokens(text) {
  return Array.from(text, (ch, i) => {
    const g = FAKE[ch];
    const type = g ? g.kind : { ' ': 'space', '\n': 'newline', '-': 'extend', "'": 'break' }[ch] || (S.PUNCTUATION[ch] ? 'punct' : 'digit');
    return Object.assign({ type, start: i, end: i + 1 }, g && { glyph: g }, type === 'punct' && { mark: S.PUNCTUATION[ch] });
  });
}
const flay = (text, height = 100) => layout(fakeTokens(text), height, text.length);

test('layout: consonant + vowel is one spine, the vowel closely follows', () => {
  const l = flay('CV');
  const [c, v] = l.items;
  assert.equal(l.spines.length, 1);
  close(c.y, 0);
  close(l.spines[0].y0, c.y);   // no spine above a first consonant
  close(v.y, c.y + c.h + M.gapCV);
  close(l.spines[0].y1, v.y + v.h + M.overhang);
});

test('layout: a word starting with a vowel keeps the spine above it', () => {
  const l = flay('VC');
  const [v] = l.items;
  close(l.spines[0].y0, 0);
  close(v.y, M.overhang);
  // Same for a word starting with "-".
  close(flay('-C').spines[0].y0, 0);
  close(flay('-C').items[1].y, M.overhang + M.extend + M.gap);
});

test('layout: vowels in a row sit at the normal gap; "-" adds spine length', () => {
  const vv = flay('VV').items;
  close(vv[1].y - (vv[0].y + vv[0].h), M.gap);
  const ext = flay('V-V');
  close(ext.items[2].y - (ext.items[0].y + ext.items[0].h), 2 * M.gap + M.extend);
  assert.equal(ext.spines.length, 1);
});

test('layout: each word gets its own spine; digits get none', () => {
  const l = flay('CV CV 42');
  assert.equal(l.spines.length, 2);
  assert.equal(l.items.length, 6);
});

test('layout: newline starts a new column', () => {
  const l = flay('CV\nCV');
  assert.deepEqual(l.items.map((i) => i.col), [0, 0, 1, 1]);
  assert.equal(l.columns, 2);
});

test('layout: a word that does not fit moves whole to the next column', () => {
  // "CVCV" is about 2.36 em tall; the column is 3 em, "CV" + space uses ~2 em.
  const l = flay('CV CVCV', 3);
  assert.deepEqual(l.items.map((i) => i.col), [0, 0, 1, 1, 1, 1]);
});

test('layout: a word taller than a column is split', () => {
  const l = flay('CVCVCVCVCVCV', 3);
  assert.ok(l.columns > 1);
  assert.ok(l.spines.length > 1);
  for (const it of l.items) assert.ok(it.y + it.h <= 3 + 1e-9);
});

test('layout: break marks take no space and no caret slot', () => {
  const l = flay("C'C");
  assert.equal(l.items.length, 2);
  assert.equal(l.spines.length, 1);
  assert.deepEqual(l.slots.map((s) => s.offset), [0, 2, 3]);
  close(l.items[1].y - (l.items[0].y + l.items[0].h), M.gap);
});

test('layout: a raised vowel sits beside its consonant, never above it', () => {
  const [c, r] = flay('CR').items;
  close(r.y, c.y + c.h + M.gapCV - FAKE.R.raise);
  assert.ok(r.y >= c.y);
  // Nothing follows until below both signs.
  const [, r2, c2] = flay('CRC').items;
  close(c2.y, Math.max(c.y + c.h, r2.y + r2.h) + M.gap);
  // Not after a consonant that fills that side.
  const [n, r4] = flay('NR').items;
  close(r4.y, n.y + n.h + M.gapCV);
  // Not after a consonant: no raise.
  const [v, r3] = flay('VR').items;
  close(r3.y, v.y + v.h + M.gap);
});

test('layout: a hanging letter overlaps the space below without pushing its vowel the full way', () => {
  const [h, v] = flay('HV').items;
  close(h.h, FAKE.H.height / 100);
  close(v.y, h.y + h.h - FAKE.H.hang + M.gapCV);
  assert.ok(v.y < h.y + h.h, 'vowel starts beside the hanging part');
});

test('layout: the spine reaches past the bottom of a hanging letter', () => {
  const l = flay('H');
  const [h] = l.items;
  close(l.spines[0].y1, h.y + h.h + M.overhang);
  // And whatever follows the word starts below the drawing.
  const [h2, c] = flay('H C').items;
  assert.ok(c.y > h2.y + h2.h);
});

test('layout: a full stop cuts the spine off at its rectangle; the next sign starts a new spine', () => {
  const l = flay('CV.CV');
  assert.equal(l.spines.length, 2);
  const [c, v, p, c2] = l.items;
  const [a, b] = l.spines;
  assert.ok(a.cut && !b.cut);
  close(a.y1, v.y + v.h + M.overhang + M.punctSpace); // a little past where it would have ended
  close(p.h, M.punct + S.PUNCTUATION['.'].height);
  close(p.y + M.punct / 2, a.y1);             // the spine ends at the rectangle's top edge
  close(b.y0, p.y + p.h + M.runGap);          // the next word starts just below it
  close(c2.y, b.y0);
  // With a space after it, the new spine starts a word gap below.
  const [, , p2, c3] = flay('CV. CV').items;
  close(c3.y, p2.y + p2.h + M.wordGap);
  // Typed text keeps a caret slot before and after the full stop.
  assert.deepEqual(l.slots.map((s) => s.offset), [0, 1, 2, 3, 4, 5]);
});

test('layout: a comma works like a full stop, its box as tall as its tilted bar', () => {
  const l = flay('CV,CV');
  assert.equal(l.spines.length, 2);
  const p = l.items[2];
  close(p.h, M.punct + S.PUNCTUATION[','].width * Math.sin((30 * Math.PI) / 180));
  close(p.y + p.h / 2, l.spines[0].y1);       // the bar is centred on the spine's end
  close(l.spines[1].y0, p.y + p.h + M.runGap);
});

test('layout: a full stop with no spine before it stands alone', () => {
  const l = flay('.');
  assert.equal(l.spines.length, 0);
  assert.equal(l.items.length, 1);
  assert.equal(flay('CV .').spines[0].cut, undefined);
});

test('layout: caret slots are sorted and end at the text length', () => {
  const text = 'CV-C.V 7.\nV';
  const l = flay(text);
  const offsets = l.slots.map((s) => s.offset);
  assert.deepEqual(offsets, [...offsets].sort((a, b) => a - b));
  assert.equal(offsets.at(-1), text.length);
});

test('layout works with the real letters', () => {
  const text = "kasep 2026\nmo'ru";
  const l = lay(text);
  assert.equal(l.items.length, S.tokenize(text).filter((t) => !['space', 'newline', 'break'].includes(t.type)).length);
  assert.equal(l.slots.at(-1).offset, text.length);
});

test('layout: punctuation moves to the next column with the word or numeral before it', () => {
  for (const text of ['CV CV.', 'CV 77.']) {
    const l = flay(text, 2.6);
    const p = l.items.at(-1);
    assert.equal(p.col, l.items.at(-2).col, text);
  }
});

test('punctuation: ! and ? are triangles, " is two comma bars', () => {
  assert.deepEqual(kinds('ka!ta?"'), ['k', 'a', 'punct', 't', 'a', 'punct', 'punct']);
  const shape = (ch) => markShape(S.tokenize(ch)[0].mark);
  assert.equal(shape('!').polys[0].length, 3);
  assert.equal(shape('!').polys[0][2][1], shape('!').height); // points down
  assert.equal(shape('?').polys[0][0][1], 0);                 // points up
  const q = shape('"');
  assert.equal(q.lines.length, 2);
  close(q.lines[1][1] - q.lines[0][1], S.PUNCTUATION['"'].gap);  // parallel, a gap apart
  close(q.lines[0][3] - q.lines[0][1], S.PUNCTUATION[','].width * -Math.sin(Math.PI / 6));
});

test('layout: a triangle cuts the spine off at its top', () => {
  for (const ch of '!?') {
    const l = flay(`CV${ch}CV`);
    const [, v, p] = l.items;
    assert.equal(l.spines.length, 2);
    close(l.spines[0].y1, v.y + v.h + M.overhang + M.punctSpace);
    close(p.y + M.punct / 2, l.spines[0].y1);
  }
});

test('layout: a letter right after a quotation mark hangs from it on one spine', () => {
  const l = flay('"CV');
  const [q, c] = l.items;
  const shape = markShape(S.PUNCTUATION['"']);
  assert.equal(l.spines.length, 1);
  const sp = l.spines[0];
  assert.ok(sp.joined);
  close(sp.y0, q.y + M.punct / 2 + shape.bottom);   // from the lower bar ...
  close(c.y, q.y + q.h + M.quoteGap);              // ... down to the letter
  // A closing quote cuts the word off like any mark, at its upper bar; a word after it hangs from it.
  const l2 = flay('CV"CV');
  assert.equal(l2.spines.length, 2);
  const q2 = l2.items[2];
  assert.ok(l2.spines[0].cut && l2.spines[1].joined);
  close(l2.spines[0].y1, q2.y + M.punct / 2 + shape.top);
  // With a space after it, or after other marks, the next word gets its own spine.
  assert.ok(!flay('" CV').spines[0].joined);
  assert.ok(!flay(',CV').spines[0].joined);
  close(flay(',CV').spines[0].y0, flay(',CV').items[0].y + flay(',CV').items[0].h + M.runGap);
});

test('layout: a quotation mark moves to the next column with the word hanging from it', () => {
  const l = flay('CV "CV', 2.6);
  assert.equal(l.items[2].col, l.items[3].col);
  assert.ok(l.spines.at(-1).joined);
});

test('punctuation: ? has the cross of o just below its triangle, not touching it', () => {
  const s = markShape(S.PUNCTUATION['?']);
  assert.equal(s.lines.length, 2);
  const crossTop = Math.min(...s.lines.flatMap((l) => [l[1], l[3]]));
  const gap = crossTop - S.PUNCTUATION['?'].height;   // between stroke centres
  assert.ok(gap > S.STROKE_WIDTH / 100 && gap < 0.25, String(gap));
  close(s.height, Math.max(...s.lines.flatMap((l) => [l[1], l[3]])));
  // A ? still cuts the spine off at its point.
  const l = flay('CV?CV');
  close(l.items[2].y + M.punct / 2, l.spines[0].y1);
});

test('punctuation: repeated full stops narrow and stick together', () => {
  const marks = S.tokenize('ka....').filter((t) => t.type === 'punct').map((t) => t.mark);
  assert.deepEqual(marks.map((m) => m.width), [0.73, 0.56, 0.22, 0.22]);
  assert.deepEqual(marks.map((m) => m.stick), [undefined, 0.11, 0.11, 0.11]);
  // A break or space between them starts over.
  assert.equal(S.tokenize(". .")[2].mark.width, 0.73);
  const l = lay('ka...ka');
  const [, , p1, p2, p3, c] = l.items;
  const h = S.PUNCTUATION['.'].height, g = S.PUNCTUATION['.'].after['.'];
  close(p2.y, p1.y + h + g);
  close(p3.y, p2.y + h + g);
  assert.equal(l.spines.length, 2);
  close(c.y, p3.y + p3.h + M.runGap);
  // They move to the next column together with the word before them.
  const w = lay('ka ka...', 2.9);
  assert.equal(new Set(w.items.slice(2).map((i) => i.col)).size, 1);
});

test('punctuation: !! and !? touch, ?? and a quote after a mark sit close', () => {
  const bottomOf = (it, t) => it.y + M.punct / 2 + markShape(t.mark).height; // drawing bottom
  const topOf = (it) => it.y + M.punct / 2;                                  // drawing top
  for (const [text, gap] of [['ka!!', 0], ['ka!?', 0], ['ka??', 0.12], ['ka."', 0.12], ['ka?"', 0.12]]) {
    const tokens = S.tokenize(text), l = layout(tokens, 100, text.length);
    const [a, b] = l.items.slice(-2);
    close(topOf(b) - bottomOf(a, tokens[a.token]), gap);
    assert.equal(a.col, b.col);
  }
  // !? is an hourglass: the two points meet on the column.
  const tokens = S.tokenize('!?'), l = layout(tokens, 100, 2);
  const [a, b] = l.items;
  close(topOf(a) + markShape(tokens[0].mark).polys[0][2][1], topOf(b) + markShape(tokens[1].mark).polys[0][0][1]);
  // Marks with no rule keep the usual gap: ?! and ,.
  for (const text of ['?!', ',.']) {
    const t2 = S.tokenize(text);
    assert.equal(t2[1].mark.stick, undefined, text);
    const [p, q] = layout(t2, 100, 2).items;
    close(q.y, p.y + p.h + M.runGap + M.punctSpace);
  }
});

test('layout: a doubled consonant overlaps itself; a break mark keeps them apart', () => {
  const [c1, c2, v] = flay('CCV').items;
  close(c2.y, c1.y + M.doubleStep * c1.h);
  assert.ok(c2.y < c1.y + c1.h, 'the drawings overlap');
  close(v.y, c2.y + c2.h + M.gapCV);           // the vowel still follows the second closely
  assert.equal(flay('CCV').spines.length, 1);
  const [n1, n2] = flay("C'C").items;
  close(n2.y, n1.y + n1.h + M.gap);
  // Different consonants don't overlap.
  const [a, b] = flay('CN').items;
  close(b.y, a.y + a.h + M.gap);
  // Three in a row: each overlaps the one before.
  const [t1, t2, t3] = flay('CCC').items;
  close(t3.y - t2.y, t2.y - t1.y);
});

test('layout: "tt" is spaced clearly wider than the two t shapes of "d"', () => {
  const [t1, t2] = lay('tt').items;
  const dOffset = 0.22; // letters/consonants/d.svg: the second v is 22 units below the first
  assert.ok(t2.y - t1.y > dOffset * 1.4, String(t2.y - t1.y));
  assert.ok(t2.y - t1.y < t1.h, 'but they still overlap');
  // r is an alias of l, so "rl" is a doubled l too.
  const [r, l] = lay('rl').items;
  close(l.y - r.y, M.doubleStep * r.h);
});

test('layout: tall doubled consonants step down as if standard height', () => {
  const [h1, h2] = flay('HH').items;            // H is 1.2 tall
  close(h2.y - h1.y, M.doubleStep * M.standardHeight);
  for (const text of ['kk', 'pp', 'ss']) {
    const [a, b] = lay(text).items;
    close(b.y - a.y, M.doubleStep * M.standardHeight);
  }
  // Short ones still use their own height.
  const [t1, t2] = lay('tt').items;
  close(t2.y - t1.y, M.doubleStep * t1.h);
});
