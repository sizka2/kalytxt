/*
 * Vertical layout. Everything here is measured in ems (1 = font size), with
 * y = 0 at the top of a column. Column order on screen is the renderer's job.
 *
 * A word is a "spine run": consecutive consonants, vowels and "-" on one
 * spine. Numerals (and capital letters and other characters written as they
 * are) form "plain runs" with no
 * spine. Break marks (') take no space. Each newline starts a new column; a
 * run that does not fit in what is left of a column moves to the next one,
 * and a run taller than a whole column is split.
 *
 * A vowel with a `raise` (drawn beside the spine) moves up by that much when
 * it follows a consonant, so it sits nearly side by side with it - but never
 * above the consonant's top - unless the consonant has `noRaise` (it fills
 * that side itself), in which case the vowel simply follows it.
 *
 * A doubled consonant (kk, tt; typed with nothing between) overlaps itself:
 * the second starts doubleStep of the first's height below the first's top,
 * so the two drawings overlap by the rest. At 0.75, "tt" (0.33 em apart)
 * stays clearly looser than "d" (two t shapes 0.22 em apart). A letter taller
 * than the standard consonant (standardHeight) counts as standard height here,
 * ignoring the part that hangs below it, so "kk" and "pp" pack as tightly as
 * "zz". "t't" keeps the normal spacing.
 *
 * A word's spine starts at the top of its first sign when that is a
 * consonant, and a little above it (the overhang) when it is a vowel or "-".
 * It always runs a little past the bottom of the last sign.
 *
 * Punctuation (. , ! ? ") cuts the word's spine off at the mark, a little
 * below where the spine would otherwise end (punctSpace), so it doesn't crowd
 * the last sign; whatever follows starts a new spine, as after a space but
 * only a run gap away. With no spine before it, the mark stands alone. Spines
 * cut off this way have `cut: true`. A mark's box is its drawing plus a
 * little room (punct); the spine ends at the drawing's top (see markShape).
 * A mark with joinNext (") is different only in what follows: a letter
 * directly after it starts its spine at the bottom of the mark (`joined:
 * true`), quoteGap above the letter. A mark that sticks to the mark
 * before it (`mark.stick`, set by the tokenizer: "...", "!?", '."') sits
 * right under it, that far away, and always stays in that column.
 *
 * A letter with a `hang` takes up that much less room than it is tall: its
 * lower part hangs down beside whatever follows. The spine always reaches
 * past the bottom of every drawing, and column fitting uses the full drawing.
 *
 * Returns:
 *   items   - [{ token, col, y, h }] every visible token (h = drawn height)
 *   spines  - [{ col, y0, y1 }] one per word (or word piece, if split)
 *   slots   - [{ offset, col, y }] caret positions, sorted by offset
 *   columns - number of columns, including the one holding the last slot
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KalytLayout = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const METRICS = {
    gapCV: 0.08,      // consonant -> its vowel ("closely followed")
    gap: 0.3,         // any other two signs on a spine
    doubleStep: 0.75, // a doubled consonant starts this much of the first's height below its top
    standardHeight: 0.8, // ... counting a taller letter as this tall
    extend: 0.5,      // height of one "-"
    overhang: 0.2,    // spine beyond the last sign of a word, and above it when it starts with a vowel
    wordGap: 0.7,     // a space
    runGap: 0.3,      // between a word and an adjacent numeral
    plainHeight: 0.75,
    plainGap: 0.05,
    punct: 0.1,       // room around a punctuation mark's lines, top and bottom together
    punctSpace: 0.3,  // extra room above a punctuation mark
    quoteGap: 0.2,    // from the bottom of a joinNext mark's box to the letter hanging from it
  };

  function kindOf(t) {
    switch (t.type) {
      case 'consonant': case 'vowel': case 'extend': return 'spine';
      case 'digit': case 'text': return 'plain';
      case 'punct': return 'punct';
      default: return t.type; // space, newline, break
    }
  }

  function heightOf(t, M) {
    if (t.glyph) return t.glyph.height / 100;
    if (t.mark) return M.punct + markShape(t.mark).height;
    return t.type === 'extend' ? M.extend : M.plainHeight;
  }

  function gapBetween(prev, t, M) {
    if (kindOf(t) === 'plain') return M.plainGap;
    return prev.type === 'consonant' && t.type === 'vowel' ? M.gapCV : M.gap;
  }

  // A punctuation mark's drawing, in ems: x from the spine, y down from the
  // top of the drawing (which sits punct / 2 below the top of its box).
  //   polys  - closed outlines [[x, y], ...]     lines - [[x1, y1, x2, y2], ...]
  //   height - of the drawing                   top    - where a spine above ends
  //   bottom - where a spine below starts (joinNext marks)
  const CROSS = { reach: 0.166, gap: 0.13 }; // gap: stroke centres, about 0.06 clear
  function markShape(m) {
    const w = m.width, hw = w / 2;
    if (m.shape === 'rect' || m.shape === 'tri') {
      const h = m.height;
      const polys = m.shape === 'rect' ? [[[-hw, 0], [hw, 0], [hw, h], [-hw, h]]]
        : m.point === 'up' ? [[[0, 0], [hw, h], [-hw, h]]]
        : [[[-hw, 0], [hw, 0], [0, h]]];
      const lines = [];
      let height = h;
      if (m.cross) {
        // The X of "o": arms 0.332 x 0.216 across, turned 12 degrees, centred
        // on the column with a little clear space under the mark.
        const cy = h + CROSS.gap + CROSS.reach;
        lines.push([-0.166, cy - 0.108, 0.166, cy + 0.108], [-0.108, cy + 0.166, 0.108, cy - 0.166]);
        height = cy + CROSS.reach;
      }
      return { polys, lines, height, top: 0, bottom: height };
    }
    const a = ((m.angle || 0) * Math.PI) / 180, n = m.lines || 1, gap = m.gap || 0;
    const rise = w * Math.sin(Math.abs(a)), dx = hw * Math.cos(a), dy = hw * Math.sin(a);
    const lines = Array.from({ length: n }, (_, k) => {
      const cy = rise / 2 + k * gap;
      return [-dx, cy + dy, dx, cy - dy];
    });
    return { polys: [], lines, height: rise + (n - 1) * gap, top: rise / 2, bottom: rise / 2 + (n - 1) * gap };
  }

  // Where in a punctuation mark's box the spine it cuts off ends.
  const attachOf = (t, M) => M.punct / 2 + markShape(t.mark).top;

  const advanceOf = (t, M) => heightOf(t, M) - ((t.glyph && t.glyph.hang) || 0);

  const raiseOf = (prev, t) =>
    (prev.type === 'consonant' && t.type === 'vowel' && !prev.glyph.noRaise ? t.glyph.raise || 0 : 0);

  // Top of token t when it follows prev (top prevTop) with the run's lowest
  // point so far at y.
  // The same consonant twice in a row, typed with nothing between (kk, not k'k).
  const isDoubled = (prev, t) =>
    prev.type === 'consonant' && t.type === 'consonant' && prev.glyph === t.glyph && prev.end === t.start;

  const placeAfter = (prev, prevTop, t, y, M) =>
    isDoubled(prev, t) ? prevTop + M.doubleStep * Math.min(heightOf(prev, M), M.standardHeight)
      : Math.max(prevTop, y + gapBetween(prev, t, M) - raiseOf(prev, t));

  // Spine shown above a run's first sign: none above a consonant.
  const topOverhang = (t, M) => (kindOf(t) === 'spine' && t.type !== 'consonant' ? M.overhang : 0);

  function runHeight(tokens, i, M) {
    const kind = kindOf(tokens[i]);
    const over = kind === 'spine' ? M.overhang : 0;
    let y = topOverhang(tokens[i], M), ink = 0, prev = null, prevTop = 0, cut = 0;
    for (; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.type === 'break') continue;
      if (kindOf(t) !== kind) {
        // A mark right after the run moves to the next column with it.
        if (t.type === 'punct') cut = kind === 'spine' ? M.punctSpace + marksHeight(tokens, i, M) - attachOf(t, M) : M.runGap + M.punctSpace + marksHeight(tokens, i, M);
        break;
      }
      const top = prev ? placeAfter(prev, prevTop, t, y, M) : y;
      y = Math.max(y, top + advanceOf(t, M));
      ink = Math.max(ink, top + heightOf(t, M));
      prev = t;
      prevTop = top;
    }
    return Math.max(y, ink) + over + cut;
  }

  // Height of the mark at tokens[i] with any marks stuck under it.
  function marksHeight(tokens, i, M) {
    let h = heightOf(tokens[i], M);
    for (let j = i + 1; j < tokens.length && tokens[j].mark && tokens[j].mark.stick !== undefined; j++) {
      h += tokens[j].mark.stick + markShape(tokens[j].mark).height;
    }
    return h;
  }

  // Index of the next token that isn't a break mark, or -1.
  function nextIndex(tokens, i) {
    for (let j = i + 1; j < tokens.length; j++) if (tokens[j].type !== 'break') return j;
    return -1;
  }

  function layout(tokens, columnHeight, textLength, metrics) {
    const M = Object.assign({}, METRICS, metrics);
    const H = Math.max(columnHeight, 1);
    const items = [], spines = [], slots = [];
    let col = 0, y = 0, run = null, lastKind = null;
    let join = null; // { index, y0, below }: a joinNext mark waiting for the letter at tokens[index]

    function endRun() {
      if (run) y = Math.max(y, run.ink);
      if (run && run.spine) { y += M.overhang; run.spine.y1 = y; }
      run = null;
    }
    function newColumn() { col++; y = 0; lastKind = null; }
    // joinY0: the spine starts higher up, at the bottom of a joinNext mark.
    function startRun(t, joinY0) {
      const kind = kindOf(t), offset = t.start;
      run = { kind, prev: null, prevTop: 0, ink: 0, spine: null };
      if (kind === 'spine') {
        run.spine = joinY0 === undefined ? { col, y0: y, y1: y } : { col, y0: joinY0, y1: y, joined: true };
        spines.push(run.spine);
        const over = joinY0 === undefined ? topOverhang(t, M) : M.quoteGap;
        y += over;
        slots.push({ offset, col, y: y - over / 2 });
      } else {
        slots.push({ offset, col, y: y - M.plainGap / 2 });
      }
      return y;
    }

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      const kind = kindOf(t);

      if (kind === 'break') continue;
      const joining = join && join.index === i ? join : null;
      join = null;
      if (kind === 'newline') {
        endRun();
        slots.push({ offset: t.start, col, y });
        newColumn();
        continue;
      }
      if (kind === 'punct') {
        const h = heightOf(t, M);
        let top;
        const prevItem = items[items.length - 1];
        if (t.mark.stick !== undefined && prevItem && prevItem.token === i - 1) {
          // Right under the mark before it, in the same column.
          const prevBottom = prevItem.y + M.punct / 2 + markShape(tokens[i - 1].mark).height;
          top = prevBottom + t.mark.stick - M.punct / 2;
          slots.push({ offset: t.start, col, y: prevBottom + t.mark.stick / 2 });
        } else if (run && run.spine) {
          // The spine runs on a little past its usual end and stops in the bar.
          const end = Math.max(y, run.ink);
          slots.push({ offset: t.start, col, y: end + (M.overhang + M.punctSpace) * 0.4 });
          run.spine.y1 = end + M.overhang + M.punctSpace;
          run.spine.cut = true;
          run = null;
          top = end + M.overhang + M.punctSpace - attachOf(t, M);
        } else {
          endRun();
          if (lastKind && lastKind !== 'space') y += M.runGap + M.punctSpace;
          let need = marksHeight(tokens, i, M);
          const next = nextIndex(tokens, i);
          if (t.mark.joinNext && next >= 0 && kindOf(tokens[next]) === 'spine') need += M.quoteGap + runHeight(tokens, next, M);
          if (y > 0 && y + need > H) newColumn();
          slots.push({ offset: t.start, col, y });
          top = y;
        }
        items.push({ token: i, col, y: top, h });
        y = top + h;
        lastKind = 'punct';
        const next = nextIndex(tokens, i);
        if (t.mark.joinNext && next >= 0 && kindOf(tokens[next]) === 'spine') {
          join = { index: next, y0: top + M.punct / 2 + markShape(t.mark).bottom, below: y + M.quoteGap };
        }
        continue;
      }
      if (kind === 'space') {
        endRun();
        slots.push({ offset: t.start, col, y });
        y += M.wordGap;
        lastKind = 'space';
        continue;
      }

      const h = heightOf(t, M);
      let top;
      if (joining && joining.below + runHeight(tokens, i, M) <= H) {
        // Hang from the mark above: the spine starts at its bottom, and the
        // letter quoteGap below the mark (startRun adds it).
        y = joining.below - M.quoteGap;
        top = startRun(t, joining.y0);
      } else if (!run || run.kind !== kind) {
        endRun();
        if (lastKind && lastKind !== 'space') y += M.runGap;
        if (y > 0 && y + runHeight(tokens, i, M) > H) newColumn();
        top = startRun(t);
      } else {
        top = placeAfter(run.prev, run.prevTop, t, y, M);
        const tail = kind === 'spine' ? M.overhang : 0;
        if (Math.max(y, run.ink, top + h) + tail > H) {
          endRun();
          newColumn();
          top = startRun(t);
        } else {
          slots.push({ offset: t.start, col, y: top < y ? top : (y + top) / 2 });
        }
      }
      items.push({ token: i, col, y: top, h });
      y = Math.max(y, top + advanceOf(t, M));
      run.ink = Math.max(run.ink, top + h);
      run.prev = t;
      run.prevTop = top;
      lastKind = kind;
    }

    endRun();
    slots.push({ offset: textLength, col, y });
    return { items, spines, slots, columns: col + 1 };
  }

  return { layout, markShape, METRICS };
});
