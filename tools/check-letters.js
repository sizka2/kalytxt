#!/usr/bin/env node
/*
 * Clearance check: for every consonant followed by every vowel, measures the
 * smallest gap between their strokes as the editor lays them out, and the
 * largest `hang` each consonant could have while every vowel stays clear.
 *
 *   node tools/check-letters.js            report every consonant
 *   node tools/check-letters.js p f b      report only these
 *
 * Checks both looks: plain (even strokes) and stylised (tapered strokes
 * that swell at joints; see tools/stylize.js). A hang is only "clear" if it
 * is clear in both. Plain shapes: path commands M, L, H, V, Z and circular
 * arcs (A); stylised: anything tools/stylize.js understands.
 * Distances are in letter units (100 = font size) between stroke edges.
 */
'use strict';

const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const { METRICS: M } = require(path.join(ROOT, 'src', 'layout.js'));
const { widthSamples } = require('./stylize.js');

const MIN_GAP = 2; // units of clear space wanted between strokes

function loadLetters() {
  const file = path.join(ROOT, 'src', 'letters.js');
  delete require.cache[require.resolve(file)];
  return require(file);
}

// Line segments [x1, y1, x2, y2] for a letter's markup.
function segments(markup, notes) {
  const segs = [];
  if (/<(rect|circle|ellipse|polyline|polygon|line)\b|transform=/.test(markup)) notes.add('has shapes or transforms this check skips');
  for (const [, d] of markup.matchAll(/\sd="([^"]*)"/g)) {
    const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
    let i = 0, cmd = null, x = 0, y = 0, sx = 0, sy = 0;
    const num = () => Number(tokens[i++]);
    while (i < tokens.length) {
      if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
      const rel = cmd === cmd.toLowerCase();
      const C = cmd.toUpperCase();
      if (C === 'Z') { segs.push([x, y, sx, sy]); x = sx; y = sy; continue; }
      if (C === 'M') { x = num() + (rel ? x : 0); y = num() + (rel ? y : 0); sx = x; sy = y; cmd = rel ? 'l' : 'L'; continue; }
      if (C === 'L' || C === 'H' || C === 'V') {
        const nx = C === 'V' ? x : num() + (rel ? x : 0);
        const ny = C === 'H' ? y : num() + (rel ? y : 0);
        segs.push([x, y, nx, ny]); x = nx; y = ny; continue;
      }
      if (C === 'A') {
        const r = num(); num(); num(); num(); num();
        const nx = num() + (rel ? x : 0), ny = num() + (rel ? y : 0);
        // Treat a near-closed arc as a full circle through (x, y) with its centre below.
        const cx = (x + nx) / 2, cy = y + r;
        const pts = Array.from({ length: 37 }, (_, k) => [cx + r * Math.sin(k * Math.PI / 18), cy - r * Math.cos(k * Math.PI / 18)]);
        for (let k = 0; k < 36; k++) segs.push([...pts[k], ...pts[k + 1]]);
        x = nx; y = ny; continue;
      }
      notes.add(`uses path command "${cmd}", which this check skips`);
      i = tokens.length;
    }
  }
  return segs;
}

function pointSeg(px, py, [x1, y1, x2, y2]) {
  const vx = x2 - x1, vy = y2 - y1, len = vx * vx + vy * vy;
  const t = len ? Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len)) : 0;
  return Math.hypot(px - x1 - t * vx, py - y1 - t * vy);
}
function segDist(a, b) {
  return Math.min(pointSeg(a[0], a[1], b), pointSeg(a[2], a[3], b), pointSeg(b[0], b[1], a), pointSeg(b[2], b[3], a));
}

// Top of vowel v (letter units) when it follows consonant c (at y = 0) with hang h (ems).
function vowelTop(c, v, h) {
  const raise = v.raise && !c.noRaise ? v.raise : 0;
  return Math.max(0, c.box[3] / 100 - h + M.gapCV - raise) * 100;
}

// Plain look: gap between even strokes.
function gap(c, v, h, stroke, cSegs, vSegs) {
  const top = vowelTop(c, v, h);
  let min = Infinity;
  for (const a of cSegs) for (const b of vSegs) min = Math.min(min, segDist(a, [b[0], b[1] + top, b[2], b[3] + top]));
  return min - stroke;
}

// Stylised look: gap between width samples (each a disc of its local width).
function styledGap(c, v, h, cSmp, vSmp) {
  const top = vowelTop(c, v, h);
  let min = Infinity;
  for (const a of cSmp) {
    for (const b of vSmp) {
      const d = Math.hypot(a.x - b.x, a.y - b.y - top) - (a.w + b.w) / 2;
      if (d < min) min = d;
    }
  }
  return min;
}

function main() {
  const L = loadLetters();
  const only = process.argv.slice(2).map((s) => s.toLowerCase());
  const stroke = L.strokeWidth;
  const vowels = L.vowels.map((v) => ({ v, segs: segments(v.markup, new Set()), smp: widthSamples(v.markup, L.style) }));
  for (const c of L.consonants.filter((c) => !only.length || only.includes(c.roman))) {
    const notes = new Set();
    const cSegs = segments(c.markup, notes);
    const cSmp = widthSamples(c.markup, L.style);
    const h = c.hang || 0;
    const worst = (v, segs, smp, t) => Math.min(gap(c, v, t, stroke, cSegs, segs), styledGap(c, v, t, cSmp, smp));
    const tight = vowels.map(({ v, segs, smp }) => [v.roman, gap(c, v, h, stroke, cSegs, segs), styledGap(c, v, h, cSmp, smp)])
      .filter(([, g, sg]) => Math.min(g, sg) < MIN_GAP);
    let maxHang = 0;
    for (let t = 0; t <= c.box[3] / 100 + 1e-9; t += 0.01) {
      if (vowels.every(({ v, segs, smp }) => worst(v, segs, smp, t) >= MIN_GAP)) maxHang = +t.toFixed(2);
      else break;
    }
    const status = tight.length ? 'TOO CLOSE: ' + tight.map(([r, g, sg]) => `${r} (plain ${g.toFixed(1)}, stylised ${sg.toFixed(1)})`).join(', ') : 'ok';
    console.log(`${c.roman.padEnd(3)} hang ${h.toFixed(2)}  largest clear hang ${maxHang.toFixed(2)}  ${status}` +
      (notes.size ? `  [${[...notes].join('; ')}]` : ''));
  }
}

module.exports = { segments, gap };
if (require.main === module) main();
