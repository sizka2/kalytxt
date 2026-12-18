/*
 * Draws laid-out Kalyt text as SVG markup. Shared by the editor (the page and
 * SVG export) and the lexicon (each entry's word).
 *
 *   markup(view, range) -> SVG elements (no <svg> wrapper) for view's text.
 *     view = { text, tokens, lay, em, colW, pad, width, styled }
 *       tokens / lay: KalytScript.tokenize(text) and KalytLayout.layout(...)
 *       em: px per font size; colW: column width; pad: margin;
 *       width: drawing width (columns run right to left from width - pad)
 *     range = [start, end] of a selection to highlight, or null.
 *
 *   word(text, { em, styled }) -> { svg, width, height }: a complete, tightly
 *     sized <svg> of text set in one column (a newline starts another). Letters
 *     are drawn with <use href="#kg-…"/"#ks-…">, so the page must hold
 *     KalytScript.defsMarkup() somewhere.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./script.js'), require('./layout.js'), require('./spine.js'));
  } else {
    root.KalytRender = factory(root.KalytScript, root.KalytLayout, root.KalytSpine);
  }
})(typeof self !== 'undefined' ? self : this, function (S, L, Spine) {
  'use strict';

  const escapeXml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // Left edge of column c; column 0 is the rightmost.
  const colX = (v, c) => v.width - v.pad - (c + 1) * v.colW;
  const toPx = (v, yEm) => v.pad + yEm * v.em;

  // A word's spine: a plain line, or (stylised) a tapered outline that swells
  // where the word's letters meet it.
  function spineMarkup(v, sp) {
    const { em, colW } = v;
    const cx = colX(v, sp.col) + colW / 2;
    if (!v.styled) {
      return `<line x1="${cx}" y1="${toPx(v, sp.y0)}" x2="${cx}" y2="${toPx(v, sp.y1)}" stroke="currentColor" stroke-width="${(em * 0.06).toFixed(2)}" stroke-linecap="butt"/>`;
    }
    const st = S.STYLE.spine, k = em / 100;
    const contacts = [];
    for (const it of v.lay.items) {
      const g = v.tokens[it.token].glyph;
      if (!g || it.col !== sp.col || it.y < sp.y0 - 1e-6 || it.y > sp.y1 + 1e-6) continue;
      for (const c of g.spineContacts) contacts.push(toPx(v, it.y) + (c - g.box[1]) * k);
    }
    if (sp.cut) contacts.push(toPx(v, sp.y1));
    if (sp.joined) contacts.push(toPx(v, sp.y0));
    const d = Spine.spineOutline(cx, toPx(v, sp.y0), toPx(v, sp.y1), {
      width: st.width * k, taper: st.taper * k, joint: st.joint, jointRadius: st.jointRadius * k, contacts, bluntStart: !!sp.joined, bluntEnd: !!sp.cut,
    });
    return `<path d="${d}" fill="currentColor"/>`;
  }

  // A closed outline as a filled ring, its width set per edge like the loop
  // of "o": thin where the edge runs across, thick where it runs up and down.
  function ringPath(pts, st, k) {
    const n = pts.length;
    const c = pts.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
    const edges = pts.map((p, i) => {
      const q = pts[(i + 1) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len;
      let nx = uy, ny = -ux; // flipped below if it points inward
      if (nx * ((p[0] + q[0]) / 2 - c[0]) + ny * ((p[1] + q[1]) / 2 - c[1]) < 0) { nx = -nx; ny = -ny; }
      return { p, ux, uy, nx, ny, w: st.width * k * (st.ringThin + (st.ringThick - st.ringThin) * Math.abs(uy)) };
    });
    // Corner i: where edge i-1 and edge i, each moved out (side +1) or in (-1) by half its width, meet.
    const corner = (i, side) => {
      const a = edges[(i + n - 1) % n], b = edges[i];
      const p1 = [a.p[0] + (a.nx * a.w * side) / 2, a.p[1] + (a.ny * a.w * side) / 2];
      const p2 = [b.p[0] + (b.nx * b.w * side) / 2, b.p[1] + (b.ny * b.w * side) / 2];
      const s = ((p2[0] - p1[0]) * b.uy - (p2[1] - p1[1]) * b.ux) / (a.ux * b.uy - a.uy * b.ux);
      return [p1[0] + a.ux * s, p1[1] + a.uy * s].map((x) => Math.round(x * 100) / 100).join(' ');
    };
    const loop = (side) => 'M' + edges.map((_, i) => corner(i, side)).join(' L') + ' Z';
    return loop(1) + ' ' + loop(-1);
  }

  // A punctuation mark (see KalytScript.PUNCTUATION and KalytLayout.markShape),
  // centred on the column. Stylised, outlines are drawn by ringPath and lines
  // taper like letter lines, swelling where a spine meets them.
  function punctMarkup(v, it, cx, mark) {
    const { em } = v;
    const shape = L.markShape(mark);
    const top = toPx(v, it.y + L.METRICS.punct / 2);
    const P = ([x, y]) => [cx + x * em, top + y * em];
    const sw = (S.STROKE_WIDTH * em) / 100;
    const out = [];
    if (!v.styled) {
      for (const poly of shape.polys) out.push(`<polygon points="${poly.map(P).join(' ')}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linejoin="round"/>`);
      for (const [x1, y1, x2, y2] of shape.lines) {
        const [a, b] = P([x1, y1]), [c, d] = P([x2, y2]);
        out.push(`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round"/>`);
      }
      return out.join('');
    }
    const st = S.STYLE, k = em / 100;
    for (const poly of shape.polys) out.push(`<path d="${ringPath(poly.map(P), st, k)}" fill="currentColor" fill-rule="evenodd"/>`);
    for (const [x1, y1, x2, y2] of shape.lines) {
      const yc = top + ((y1 + y2) / 2) * em, half = (Math.hypot(x2 - x1, y2 - y1) * em) / 2;
      const touches = v.lay.spines.some((sp) => sp.col === it.col &&
        ((sp.cut && Math.abs(toPx(v, sp.y1) - yc) < 0.5) || (sp.joined && Math.abs(toPx(v, sp.y0) - yc) < 0.5))) ||
        // or another line crosses it there (the cross of "?")
        shape.lines.some((o) => o[0] !== x1 && Math.abs((o[1] + o[3]) / 2 - (y1 + y2) / 2) < 1e-9 && Math.abs(o[0] + o[2]) < 1e-9);
      // Drawn as a spine outline running along x, mirrored across the diagonal, then tilted.
      const d = Spine.spineOutline(yc, cx - half, cx + half, {
        width: st.width * k, taper: st.taper * k, joint: st.joint, jointRadius: st.jointRadius * k, contacts: touches ? [cx] : [],
      });
      const angle = (Math.atan2(y1 - y2, x2 - x1) * 180) / Math.PI;
      out.push(`<path d="${d}" transform="rotate(${-angle} ${cx} ${yc}) matrix(0 1 1 0 0 0)" fill="currentColor"/>`);
    }
    return out.join('');
  }

  function markup(v, range) {
    const { em, colW } = v;
    const prefix = v.styled ? 'ks-' : 'kg-';
    const out = [];
    const [s0, s1] = range || [0, 0];
    if (s0 !== s1) {
      for (const it of v.lay.items) {
        const t = v.tokens[it.token];
        if (t.start >= s0 && t.end <= s1) {
          out.push(`<rect class="sel" x="${colX(v, it.col)}" y="${toPx(v, it.y) - em * 0.06}" width="${colW}" height="${it.h * em + em * 0.12}"/>`);
        }
      }
    }
    for (const sp of v.lay.spines) out.push(spineMarkup(v, sp));
    for (const it of v.lay.items) {
      const t = v.tokens[it.token];
      const cx = colX(v, it.col) + colW / 2;
      const y = toPx(v, it.y);
      const h = it.h * em;
      if (t.glyph) {
        const [bx, , bw] = t.glyph.box;
        out.push(`<use href="#${prefix}${t.glyph.id}" x="${cx + ((bx - 50) * em) / 100}" y="${y}" width="${(bw * em) / 100}" height="${h}"/>`);
      } else if (t.type === 'punct') {
        out.push(punctMarkup(v, it, cx, t.mark));
      } else if (t.type === 'digit' || t.type === 'text') {
        // Numerals, capital letters and anything else Kalyt has no sign for: upright, as typed.
        out.push(`<text x="${cx}" y="${y + h / 2}" font-size="${h}" fill="currentColor" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI, Helvetica, Arial, sans-serif">${escapeXml(v.text.slice(t.start, t.end))}</text>`);
      }
    }
    return out.join('');
  }

  // Lowest point anything in a layout reaches, in ems.
  function extent(lay) {
    let bottom = 0;
    for (const it of lay.items) bottom = Math.max(bottom, it.y + it.h);
    for (const sp of lay.spines) bottom = Math.max(bottom, sp.y1);
    return bottom;
  }

  function word(text, opts) {
    const o = Object.assign({ em: 32, styled: false }, opts);
    const em = o.em, colW = Math.round(em * 1.4), pad = Math.round(em * 0.3);
    const tokens = S.tokenize(text);
    const lay = L.layout(tokens, 1e6, text.length);
    const columns = lay.items.length ? Math.max(...lay.items.map((it) => it.col)) + 1 : 1;
    const width = columns * colW + 2 * pad;
    const height = Math.ceil(extent(lay) * em + 2 * pad);
    const v = { text, tokens, lay, em, colW, pad, width, styled: !!o.styled };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${markup(v, null)}</svg>`;
    return { svg, width, height };
  }

  return { markup, word, colX, toPx, escapeXml };
});
