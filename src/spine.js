/*
 * The stylised spine: a filled outline that tapers to a point at both ends
 * and swells where letters meet it. Works in whatever units it is given
 * (the editor passes pixels).
 *
 *   spineOutline(cx, y0, y1, { width, taper, joint, jointRadius, contacts, bluntStart, bluntEnd })
 *     -> SVG path data. bluntStart / bluntEnd: no taper at y0 / y1 (a spine
 *     hanging from, or cut off by, a punctuation mark).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KalytSpine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ease = (u) => (u >= 1 ? 1 : u <= 0 ? 0 : 1 - (1 - u) * (1 - u));

  function spineWidth(y, y0, y1, o) {
    let bump = 0;
    for (const c of o.contacts || []) {
      const d = Math.abs(y - c);
      if (d < o.jointRadius) bump = Math.max(bump, (1 + Math.cos((Math.PI * d) / o.jointRadius)) / 2);
    }
    return o.width * (1 + (o.joint - 1) * bump) * (o.bluntStart ? 1 : ease((y - y0) / o.taper)) * (o.bluntEnd ? 1 : ease((y1 - y) / o.taper));
  }

  function spineOutline(cx, y0, y1, o) {
    // Sample finely where the width changes (ends and swellings), coarsely elsewhere.
    const ys = new Set([y0, y1]);
    const fine = (a, b) => { for (let y = Math.max(y0, a); y <= Math.min(y1, b); y += o.taper / 12) ys.add(y); };
    if (!o.bluntStart) fine(y0, y0 + o.taper);
    if (!o.bluntEnd) fine(y1 - o.taper, y1);
    for (const c of o.contacts || []) fine(c - o.jointRadius, c + o.jointRadius);
    for (let y = y0; y < y1; y += Math.max(o.taper, 1) * 2) ys.add(y);
    const sorted = [...ys].sort((a, b) => a - b);
    const r = (v) => Math.round(v * 100) / 100;
    const left = sorted.map((y) => `${r(cx - spineWidth(y, y0, y1, o) / 2)} ${r(y)}`);
    const right = sorted.map((y) => `${r(cx + spineWidth(y, y0, y1, o) / 2)} ${r(y)}`).reverse();
    return `M${[...left, ...right].join(' L')} Z`;
  }

  return { spineOutline, spineWidth };
});
