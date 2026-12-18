/*
 * Kalyt script: the letters and the tokenizer.
 *
 * Kalyt is an abugida written in vertical columns (right to left). The signs
 * of a word sit one below another on a vertical line, the word's spine,
 * which always shows through them: signs are outlines, never filled. Signs
 * never join or change shape. A vowel always comes below its consonant; some
 * vowels sit beside the spine instead of on it, rising up alongside the
 * consonant. Text is stored as romanization.
 *
 *   "-"   extends the spine with nothing on it
 *   "'"   separates signs whose romanizations would otherwise merge:
 *         s'h is s + h, sh is one sign. It is never drawn.
 *   0-9   Arabic numerals in the column, without a spine; capital letters
 *         and anything else Kalyt has no sign for are written the same way
 *   . , ! ? "   punctuation (see PUNCTUATION): the spine stops at the mark,
 *         and whatever follows starts a new spine, with or without a space
 *         (except after ", where a letter's spine hangs from the mark)
 *
 * Consonant clusters are allowed (handy while editing); the default vowel is
 * "a", but nothing inserts it automatically.
 *
 * The letters themselves are drawn as SVG files in letters/ and compiled
 * into src/letters.js by tools/build-letters.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./letters.js'));
  else root.KalytScript = factory(root.KalytLetters);
})(typeof self !== 'undefined' ? self : this, function (LETTERS) {
  'use strict';

  const DEFAULT_VOWEL = 'a';
  const EXTEND = '-';
  const BREAK = "'";
  // Punctuation marks, centred on the column; each cuts the spine off. Sizes
  // in ems (1 = font size), between stroke centres. A new mark only needs an
  // entry here (shapes: see KalytLayout.markShape).
  //   'rect'     a flat outlined rectangle, width x height
  //   'tri'      an outlined triangle, width x height, pointing 'down' or 'up'
  //   'bar'      a line of the given width tilted by angle (degrees, rising to
  //              the right); lines > 1 stacks that many, gap apart
  //   cross      adds the cross of "o" (an X turned 12 degrees), centred on
  //              the column just below the mark, not touching it
  //   joinNext   a letter directly after the mark starts its spine at the
  //              bottom of the mark instead of a new, separate spine
  //   after      typed directly after the marks named here ('*': any mark),
  //              this one sticks under that mark, this far below it (between
  //              stroke centres; 0 = touching), in the same column
  //   repeat     the same mark typed again right after itself: each later one
  //              takes the next entry's sizes (the last entry for all the rest)
  const PUNCTUATION = {
    '.': { name: 'full stop', shape: 'rect', width: 0.73, height: 0.16, // as wide as the widest letters (h, j)
           repeat: [{ width: 0.56 }, { width: 0.22 }], after: { '.': 0.11 } },
    ',': { name: 'comma', shape: 'bar', width: 0.68, angle: 30 },
    // !! touch point to edge; !? touch point to point, an hourglass.
    '!': { name: 'exclamation mark', shape: 'tri', point: 'down', width: 0.56, height: 0.3, after: { '!': 0 } },
    '?': { name: 'question mark', shape: 'tri', point: 'up', width: 0.56, height: 0.3, cross: true, after: { '!': 0, '?': 0.12 } },
    '"': { name: 'quotation mark', shape: 'bar', width: 0.68, angle: 30, lines: 2, gap: 0.16, joinNext: true, after: { '*': 0.12 } },
  };

  // Each letter: { roman, kind, box [x, y, width, height] in units where
  // 100 = the font size and the spine is at x = 50, height (= box height),
  // markup, raise (vowels: ems to move up beside a preceding consonant),
  // hang (ems of the drawing that hang down beside whatever follows) }.
  const GLYPHS = [
    ...LETTERS.consonants.map((l) => Object.assign({ kind: 'consonant', raise: 0, hang: 0 }, l)),
    ...LETTERS.vowels.map((l) => Object.assign({ kind: 'vowel', raise: 0, hang: 0 }, l)),
  ];
  for (const g of GLYPHS) {
    g.height = g.box[3];
    g.id = (g.kind === 'consonant' ? 'c-' : 'v-') + Array.from(g.roman, (ch) => ch.codePointAt(0).toString(16)).join('-');
  }

  // Romanization -> letter, including aliases (Kalyt doesn't distinguish r
  // and l, so "r" is an alias of "l"). Each letter lists its aliases.
  const byRoman = new Map(GLYPHS.map((g) => [g.roman, g]));
  for (const g of GLYPHS) g.aliases = [];
  for (const [alias, target] of Object.entries(LETTERS.aliases || {})) {
    byRoman.set(alias, byRoman.get(target));
    byRoman.get(target).aliases.push(alias);
  }
  const MAX_ROMAN = Math.max(1, ...Array.from(byRoman.keys(), (r) => r.length));

  // ---- Tokenizer -------------------------------------------------------------
  // Token types: consonant, vowel (both carry .glyph), extend, break, punct
  // (carries .mark), digit, space, newline, text (anything else: capital
  // letters and characters Kalyt has no sign for, written as they are, like
  // numerals). Romanization is lower case only. start/end are UTF-16 offsets.
  function tokenize(text) {
    const tokens = [];
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      const simple =
        ch === '\n' ? 'newline' :
        ch === ' ' || ch === '\t' ? 'space' :
        ch === EXTEND ? 'extend' :
        ch === BREAK ? 'break' :
        ch >= '0' && ch <= '9' ? 'digit' : null;
      if (PUNCTUATION[ch]) {
        // A repeated mark (..., see repeat) takes the sizes for its place in
        // the row; one directly after a mark it sticks to gets .stick (see after).
        let mark = PUNCTUATION[ch], k = 0;
        while (mark.repeat && text[i - 1 - k] === ch) k++;
        const prev = text[i - 1];
        const stick = PUNCTUATION[prev] && mark.after ? (mark.after[prev] ?? mark.after['*']) : undefined;
        if (k || stick !== undefined) {
          mark = Object.assign({}, mark, k ? mark.repeat[Math.min(k, mark.repeat.length) - 1] : null, stick !== undefined ? { stick } : null);
        }
        tokens.push({ type: 'punct', start: i, end: i + 1, mark });
        i++;
        continue;
      }
      if (simple) {
        tokens.push({ type: simple, start: i, end: i + 1 });
        i++;
        continue;
      }
      let glyph = null, len = 0;
      for (let n = Math.min(MAX_ROMAN, text.length - i); n > 0; n--) {
        glyph = byRoman.get(text.slice(i, i + n));
        if (glyph) { len = n; break; }
      }
      if (glyph) {
        tokens.push({ type: glyph.kind, start: i, end: i + len, glyph });
        i += len;
      } else {
        const n = text.codePointAt(i) > 0xffff ? 2 : 1;
        tokens.push({ type: 'text', start: i, end: i + n, text: text.slice(i, i + n) });
        i += n;
      }
    }
    return tokens;
  }

  function hasBoundaryAt(tokens, offset) {
    return offset === 0 || tokens.some((t) => t.start === offset || t.end === offset);
  }

  // ---- SVG -------------------------------------------------------------------
  // <symbol> definitions for every letter: "kg-<id>" plain (one uniform stroke
  // style on a wrapper group; the letter files carry none of their own) and
  // "ks-<id>" stylised (filled outlines built by tools/stylize.js).
  function defsMarkup() {
    return GLYPHS.map((g) =>
      `<symbol id="kg-${g.id}" viewBox="${g.box.join(' ')}" overflow="visible">` +
      `<g fill="none" stroke="currentColor" stroke-width="${LETTERS.strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${g.markup}</g>` +
      '</symbol>' +
      `<symbol id="ks-${g.id}" viewBox="${g.box.join(' ')}" overflow="visible">` +
      `<g fill="currentColor" stroke="none">${g.styled}</g>` +
      '</symbol>').join('');
  }

  return {
    GLYPHS, DEFAULT_VOWEL, EXTEND, BREAK, PUNCTUATION, STYLE: LETTERS.style, STROKE_WIDTH: LETTERS.strokeWidth,
    tokenize, hasBoundaryAt, defsMarkup,
    glyphFor: (r) => byRoman.get(r),
  };
});
