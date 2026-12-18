/*
 * Stylised letters: turns a letter's strokes into filled outlines whose
 * width varies along each line.
 *
 *   - Free line ends (touching nothing) taper to a sharp point over the last
 *     `taper` units.
 *   - Bends, crossings, and places where a line meets or crosses the spine
 *     swell to `joint` times the normal width, easing back over `jointRadius`.
 *   - Closed loops (like "o") are thick where they run up and down and thin
 *     where they run across, like a broad pen.
 *
 * Used by tools/build-letters.js (the outlines are computed once, at build
 * time) and tools/check-letters.js (clearance with the thicker strokes).
 * All units are letter units: 100 = the font size, spine at x = 50.
 */
'use strict';

const DEFAULT_STYLE = {
  width: 7,          // normal line width (same as the plain stroke width)
  taper: 14,         // length over which a free end narrows to a point
  joint: 1.3,        // width at bends and crossings, as a multiple of `width`
  jointRadius: 12,   // how far along the line the swelling reaches
  ringThin: 0.45,    // closed loops: width where the line runs across ...
  ringThick: 1.1,    // ... and where it runs up and down (multiples of `width`)
  cornerAngle: 30,   // a turn sharper than this (degrees) counts as a bend
  spine: { width: 6, taper: 20, joint: 1.3, jointRadius: 14 },
};
const SPINE_X = 50;

// ---- Geometry helpers ----------------------------------------------------------

const IDENTITY = [1, 0, 0, 1, 0, 0];
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function parseTransform(text) {
  let m = IDENTITY;
  if (!text) return m;
  for (const [, fn, args] of text.matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g)) {
    const a = args.split(/[\s,]+/).filter(Boolean).map(Number);
    const rad = (d) => (d * Math.PI) / 180;
    let t = IDENTITY;
    if (fn === 'translate') t = [1, 0, 0, 1, a[0] || 0, a[1] || 0];
    else if (fn === 'scale') t = [a[0], 0, 0, a.length > 1 ? a[1] : a[0], 0, 0];
    else if (fn === 'rotate') {
      const c = Math.cos(rad(a[0])), s = Math.sin(rad(a[0]));
      t = [c, s, -s, c, 0, 0];
      if (a.length === 3) t = mul(mul([1, 0, 0, 1, a[1], a[2]], t), [1, 0, 0, 1, -a[1], -a[2]]);
    } else if (fn === 'matrix' && a.length === 6) t = a;
    else if (fn === 'skewX') t = [1, 0, Math.tan(rad(a[0])), 1, 0, 0];
    else if (fn === 'skewY') t = [1, Math.tan(rad(a[0])), 0, 1, 0, 0];
    m = mul(m, t);
  }
  return m;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);
const norm = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l]; };

// Points on an SVG elliptical arc (SVG spec, appendix F.6.5), excluding the start.
function arcPoints(x1, y1, rx, ry, phi, large, sweep, x2, y2) {
  if (!rx || !ry) return [[x2, y2]];
  rx = Math.abs(rx); ry = Math.abs(ry);
  const p = (phi * Math.PI) / 180, cp = Math.cos(p), sp = Math.sin(p);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let co = Math.sqrt(Math.max(0, num / den));
  if (large === sweep) co = -co;
  const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const ux = (x1p - cxp) / rx, uy = (y1p - cyp) / ry, vx = (-x1p - cxp) / rx, vy = (-y1p - cyp) / ry;
  const t1 = ang(1, 0, ux, uy);
  let dt = ang(ux, uy, vx, vy);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  else if (sweep && dt < 0) dt += 2 * Math.PI;
  const n = Math.max(2, Math.ceil(Math.abs(dt) / (Math.PI / 36)));
  const pts = [];
  for (let k = 1; k <= n; k++) {
    const t = t1 + (dt * k) / n, c = Math.cos(t), s = Math.sin(t);
    pts.push([cx + rx * c * cp - ry * s * sp, cy + rx * c * sp + ry * s * cp]);
  }
  return pts;
}

function bezier(p0, p1, p2, p3, steps = 16) {
  const pts = [];
  for (let k = 1; k <= steps; k++) {
    const t = k / steps, u = 1 - t;
    pts.push(p3 ? [
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ] : [
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return pts;
}

// ---- Markup -> strokes ---------------------------------------------------------
// A stroke is { pts: [[x, y], ...], closed }, in letter coordinates.

function pathStrokes(d) {
  const toks = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
  const subs = [];
  let i = 0, cmd = null, x = 0, y = 0, sx = 0, sy = 0, cur = null, lastC = null, lastQ = null;
  const num = () => Number(toks[i++]);
  const start = (px, py) => { cur = { pts: [[px, py]], closed: false }; subs.push(cur); };
  const add = (pts) => { if (!cur) start(x, y); cur.pts.push(...pts); };
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    else if (!cmd || /z/i.test(cmd)) { i++; continue; }
    const rel = cmd !== cmd.toUpperCase();
    const C = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    let c1 = null, q1 = null;
    switch (C) {
      case 'Z': if (cur) cur.closed = true; x = sx; y = sy; cur = null; break;
      case 'M': x = num() + ox; y = num() + oy; sx = x; sy = y; start(x, y); cmd = rel ? 'l' : 'L'; break;
      case 'L': x = num() + ox; y = num() + oy; add([[x, y]]); break;
      case 'H': x = num() + ox; add([[x, y]]); break;
      case 'V': y = num() + oy; add([[x, y]]); break;
      case 'C': case 'S': {
        const p1 = C === 'C' ? [num() + ox, num() + oy] : lastC ? [2 * x - lastC[0], 2 * y - lastC[1]] : [x, y];
        const p2 = [num() + ox, num() + oy], p3 = [num() + ox, num() + oy];
        add(bezier([x, y], p1, p2, p3));
        [x, y] = p3; c1 = p2;
        break;
      }
      case 'Q': case 'T': {
        const p1 = C === 'Q' ? [num() + ox, num() + oy] : lastQ ? [2 * x - lastQ[0], 2 * y - lastQ[1]] : [x, y];
        const p2 = [num() + ox, num() + oy];
        add(bezier([x, y], p1, p2));
        [x, y] = p2; q1 = p1;
        break;
      }
      case 'A': {
        const rx = num(), ry = num(), rot = num(), large = num(), sweep = num();
        const nx = num() + ox, ny = num() + oy;
        add(arcPoints(x, y, rx, ry, rot, large, sweep, nx, ny));
        x = nx; y = ny;
        break;
      }
      default: i = toks.length;
    }
    lastC = c1; lastQ = q1;
  }
  return subs;
}

function ellipsePts(cx, cy, rx, ry) {
  return Array.from({ length: 72 }, (_, k) => [cx + rx * Math.cos((k * Math.PI) / 36), cy + ry * Math.sin((k * Math.PI) / 36)]);
}

function elementStrokes(tag, a) {
  const n = (k) => Number(a[k] || 0);
  const pointList = (s) => { const v = (s || '').split(/[\s,]+/).filter(Boolean).map(Number); const out = []; for (let k = 0; k + 1 < v.length; k += 2) out.push([v[k], v[k + 1]]); return out; };
  switch (tag) {
    case 'path': return pathStrokes(a.d || '');
    case 'line': return [{ pts: [[n('x1'), n('y1')], [n('x2'), n('y2')]], closed: false }];
    case 'polyline': return [{ pts: pointList(a.points), closed: false }];
    case 'polygon': return [{ pts: pointList(a.points), closed: true }];
    case 'rect': { const x = n('x'), y = n('y'), w = n('width'), h = n('height'); return [{ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true }]; }
    case 'circle': return [{ pts: ellipsePts(n('cx'), n('cy'), n('r'), n('r')), closed: true }];
    case 'ellipse': return [{ pts: ellipsePts(n('cx'), n('cy'), n('rx'), n('ry')), closed: true }];
    default: return [];
  }
}

function strokesOf(markup) {
  const strokes = [];
  const stack = [IDENTITY];
  for (const [, close, tag, attrText, self] of markup.matchAll(/<(\/?)([\w:-]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g)) {
    if (close) { if (tag === 'g' && stack.length > 1) stack.pop(); continue; }
    const attrs = Object.fromEntries([...attrText.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    const m = mul(stack[stack.length - 1], parseTransform(attrs.transform));
    if (tag === 'g') { if (!self) stack.push(m); continue; }
    for (const s of elementStrokes(tag, attrs)) {
      let pts = s.pts.map((p) => apply(m, p));
      pts = pts.filter((p, k) => k === 0 || len(sub(p, pts[k - 1])) > 0.05);
      if (s.closed && pts.length > 2 && len(sub(pts[0], pts[pts.length - 1])) < 0.5) pts.pop();
      if (pts.length >= 2) strokes.push({ pts, closed: s.closed && pts.length > 2 });
    }
  }
  return strokes;
}

// ---- Analysis: lengths, bends, crossings, spine contacts ----------------------

function segIntersect(a, b, c, d) {
  const r = sub(b, a), s = sub(d, c), den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const q = sub(c, a);
  const t = (q[0] * s[1] - q[1] * s[0]) / den, u = (q[0] * r[1] - q[1] * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}

function closestOnSeg(p, a, b) {
  const v = sub(b, a), l2 = v[0] * v[0] + v[1] * v[1];
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / l2)) : 0;
  return { t, dist: Math.hypot(p[0] - a[0] - t * v[0], p[1] - a[1] - t * v[1]) };
}

function analyse(strokes, style) {
  const tol = style.width * 0.8;
  const cos = Math.cos((style.cornerAngle * Math.PI) / 180);
  const contacts = [];
  const segs = [];
  for (const [si, st] of strokes.entries()) {
    const n = st.pts.length, count = st.closed ? n : n - 1;
    st.s = [0];
    for (let k = 1; k <= count; k++) st.s.push(st.s[k - 1] + len(sub(st.pts[k % n], st.pts[k - 1])));
    st.length = st.s[count];
    st.events = [];
    st.corners = new Set();
    st.startFree = !st.closed;
    st.endFree = !st.closed;
    for (let k = 0; k < count; k++) segs.push({ si, k, a: st.pts[k], b: st.pts[(k + 1) % n], s0: st.s[k], len: st.s[k + 1] - st.s[k] });
    // Bends.
    for (let k = st.closed ? 0 : 1; k < (st.closed ? n : n - 1); k++) {
      const din = norm(sub(st.pts[k], st.pts[(k - 1 + n) % n])), dout = norm(sub(st.pts[(k + 1) % n], st.pts[k]));
      if (din[0] * dout[0] + din[1] * dout[1] < cos) { st.corners.add(k); st.events.push(st.s[k]); }
    }
  }
  const adjacent = (A, B) => {
    if (A.si !== B.si) return false;
    const st = strokes[A.si], count = st.closed ? st.pts.length : st.pts.length - 1;
    const d = Math.abs(A.k - B.k);
    return d <= 1 || (st.closed && d === count - 1);
  };
  // Crossings between lines.
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const A = segs[i], B = segs[j];
      if (adjacent(A, B)) continue;
      const hit = segIntersect(A.a, A.b, B.a, B.b);
      if (!hit) continue;
      strokes[A.si].events.push(A.s0 + hit[0] * A.len);
      strokes[B.si].events.push(B.s0 + hit[1] * B.len);
    }
  }
  // Line ends that touch another line or the spine are junctions, not points.
  for (const [si, st] of strokes.entries()) {
    if (st.closed) continue;
    for (const end of [0, 1]) {
      const p = end ? st.pts[st.pts.length - 1] : st.pts[0];
      const k = end ? st.pts.length - 2 : 0;
      let touches = false;
      for (const B of segs) {
        if (B.si === si && Math.abs(B.k - k) <= 1) continue;
        const c = closestOnSeg(p, B.a, B.b);
        if (c.dist < tol) { touches = true; strokes[B.si].events.push(B.s0 + c.t * B.len); }
      }
      if (Math.abs(p[0] - SPINE_X) < tol) { touches = true; contacts.push(p[1]); }
      if (touches) {
        st.events.push(end ? st.length : 0);
        if (end) st.endFree = false; else st.startFree = false;
      }
    }
  }
  // The spine: lines crossing it, and bends sitting on it.
  for (const A of segs) {
    const fa = A.a[0] - SPINE_X, fb = A.b[0] - SPINE_X;
    if (fa * fb < 0 && Math.abs(fa) > 1 && Math.abs(fb) > 1) {
      const t = fa / (fa - fb);
      strokes[A.si].events.push(A.s0 + t * A.len);
      contacts.push(A.a[1] + t * (A.b[1] - A.a[1]));
    }
  }
  for (const st of strokes) {
    for (const k of st.corners) if (Math.abs(st.pts[k][0] - SPINE_X) <= 1) contacts.push(st.pts[k][1]);
    // A loop or line that just grazes the spine at a vertex.
    st.pts.forEach((p, k) => {
      const isEnd = !st.closed && (k === 0 || k === st.pts.length - 1);
      if (!isEnd && !st.corners.has(k) && Math.abs(p[0] - SPINE_X) <= 1) { st.events.push(st.s[k]); contacts.push(p[1]); }
    });
  }
  contacts.sort((a, b) => a - b);
  const merged = contacts.filter((y, k) => k === 0 || y - contacts[k - 1] > 2);
  return { strokes, contacts: merged.map((y) => Math.round(y * 10) / 10) };
}

// ---- Width along a stroke -------------------------------------------------------

const ease = (u) => (u >= 1 ? 1 : u <= 0 ? 0 : 1 - (1 - u) * (1 - u));

function widthAt(st, s, tangent, S) {
  let w = S.width;
  if (st.closed) w *= S.ringThin + (S.ringThick - S.ringThin) * Math.abs(tangent[1]);
  let bump = 0;
  for (const e of st.events) {
    let d = Math.abs(s - e);
    if (st.closed) d = Math.min(d, st.length - d);
    if (d < S.jointRadius) bump = Math.max(bump, (1 + Math.cos((Math.PI * d) / S.jointRadius)) / 2);
  }
  w *= 1 + (S.joint - 1) * bump;
  if (st.startFree) w *= ease(s / S.taper);
  if (st.endFree) w *= ease((st.length - s) / S.taper);
  return w;
}

// Samples along a stroke: every vertex plus points every `step` units, each
// with position, unit tangent, normal, width and the vertex index if any.
function sampleStroke(st, S, step) {
  const n = st.pts.length, count = st.closed ? n : n - 1, out = [];
  for (let k = 0; k < count; k++) {
    const a = st.pts[k], b = st.pts[(k + 1) % n], segLen = st.s[k + 1] - st.s[k];
    const dir = norm(sub(b, a));
    const pieces = Math.max(1, Math.ceil(segLen / step));
    for (let j = 0; j < pieces; j++) {
      const t = j / pieces;
      out.push({ p: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], s: st.s[k] + t * segLen, dir, vertex: j === 0 ? k : -1 });
    }
  }
  if (!st.closed) out.push({ p: st.pts[n - 1], s: st.length, dir: norm(sub(st.pts[n - 1], st.pts[n - 2])), vertex: n - 1 });
  // At a smooth vertex, use the average direction of the two lines meeting there.
  for (const smp of out) {
    if (smp.vertex < 0 || st.corners.has(smp.vertex)) continue;
    const k = smp.vertex;
    if (!st.closed && (k === 0 || k === n - 1)) continue;
    const din = norm(sub(st.pts[k], st.pts[(k - 1 + n) % n])), dout = norm(sub(st.pts[(k + 1) % n], st.pts[k]));
    smp.dir = norm([din[0] + dout[0], din[1] + dout[1]]);
  }
  for (const smp of out) {
    smp.normal = [-smp.dir[1], smp.dir[0]];
    smp.w = widthAt(st, smp.s, smp.dir, S);
  }
  return out;
}

// ---- Outline markup -------------------------------------------------------------

const f = (v) => String(Math.round(v * 100) / 100);
const pt = (p) => `${f(p[0])} ${f(p[1])}`;

// Drop samples where nothing changes (same width, same direction, collinear).
function simplify(run) {
  return run.filter((smp, k) => {
    if (k === 0 || k === run.length - 1) return true;
    const a = run[k - 1], b = run[k + 1];
    return !(Math.abs(a.w - smp.w) < 0.02 && Math.abs(b.w - smp.w) < 0.02 && a.dir === smp.dir && b.dir === smp.dir);
  });
}

function runPath(run) {
  run = simplify(run);
  const left = run.map((s) => [s.p[0] + (s.normal[0] * s.w) / 2, s.p[1] + (s.normal[1] * s.w) / 2]);
  const right = run.map((s) => [s.p[0] - (s.normal[0] * s.w) / 2, s.p[1] - (s.normal[1] * s.w) / 2]).reverse();
  return `<path d="M${[...left, ...right].map(pt).join(' L')} Z"/>`;
}

const disc = (p, w) => (w > 0.05 ? `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(w / 2)}"/>` : '');

function strokeMarkup(st, S) {
  const smp = sampleStroke(st, S, 1.5);
  const corners = [...st.corners].sort((a, b) => a - b);
  const out = [];
  if (st.closed && !corners.length) {
    const ring = simplify([...smp, smp[0]]).slice(0, -1);
    const outer = ring.map((s) => [s.p[0] + (s.normal[0] * s.w) / 2, s.p[1] + (s.normal[1] * s.w) / 2]);
    const inner = ring.map((s) => [s.p[0] - (s.normal[0] * s.w) / 2, s.p[1] - (s.normal[1] * s.w) / 2]);
    out.push(`<path fill-rule="evenodd" d="M${outer.map(pt).join(' L')} Z M${inner.map(pt).join(' L')} Z"/>`);
    return out.join('');
  }
  // Split into runs at bends; each bend gets a disc to fill the join.
  const cornerIdx = smp.map((s, i) => (s.vertex >= 0 && st.corners.has(s.vertex) ? i : -1)).filter((i) => i >= 0);
  let rotated = smp;
  if (st.closed) {
    rotated = [...smp.slice(cornerIdx[0]), ...smp.slice(0, cornerIdx[0]), smp[cornerIdx[0]]];
  }
  let run = [];
  rotated.forEach((s, i) => {
    run.push(s);
    const isCorner = s.vertex >= 0 && st.corners.has(s.vertex);
    if (isCorner && run.length > 1) {
      out.push(runPath(run));
      out.push(disc(s.p, s.w));
      run = [s];
    }
    if (i === rotated.length - 1 && run.length > 1) out.push(runPath(run));
  });
  if (!st.closed) {
    if (!st.startFree) out.push(disc(smp[0].p, smp[0].w));
    if (!st.endFree) out.push(disc(smp[smp.length - 1].p, smp[smp.length - 1].w));
  }
  return out.join('');
}

function resolveStyle(style) {
  return Object.assign({}, DEFAULT_STYLE, style, { spine: Object.assign({}, DEFAULT_STYLE.spine, style && style.spine) });
}

// The stylised version of a letter: filled outline markup, plus the heights
// at which the letter meets the spine (for the spine's own swellings).
function stylize(markup, style) {
  const S = resolveStyle(style);
  const { strokes, contacts } = analyse(strokesOf(markup), S);
  return { markup: strokes.map((st) => strokeMarkup(st, S)).join(''), spineContacts: contacts };
}

// Dense samples { x, y, w } along every stroke, for clearance checks.
function widthSamples(markup, style) {
  const S = resolveStyle(style);
  const { strokes } = analyse(strokesOf(markup), S);
  return strokes.flatMap((st) => sampleStroke(st, S, 1).map((s) => ({ x: s.p[0], y: s.p[1], w: s.w })));
}

module.exports = { DEFAULT_STYLE, resolveStyle, stylize, widthSamples, strokesOf };
