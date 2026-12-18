#!/usr/bin/env node
/*
 * Builds src/letters.js from the SVG files in letters/.
 *
 *   letters/consonants/<romanization>.svg
 *   letters/vowels/<romanization>.svg
 *   letters/letters.json      order, stroke width, per-letter settings,
 *                             aliases (other romanizations for a letter),
 *                             style (the stylised look; see tools/stylize.js)
 *
 * Drawings use one scale: 100 units = the font size, with the spine at
 * x = 50. A page (viewBox) may extend past 0-100 sideways, e.g. for a vowel
 * drawn beside the spine; its height is the letter's height.
 *
 * Each drawing keeps its own shapes, but all colour
 * and stroke styling is removed and replaced by one uniform style: stroked
 * outlines, never filled, so the spine always shows through. The "guide"
 * layer from the templates is dropped, along with editor metadata.
 *
 * Run:  node tools/build-letters.js   (or: npm run letters)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { stylize, resolveStyle } = require('./stylize.js');

const ROOT = path.resolve(__dirname, '..');
const LETTERS = path.join(ROOT, 'letters');
const OUT = path.join(ROOT, 'src', 'letters.js');
const KINDS = ['consonants', 'vowels'];

// Styling the build controls; any of these in a drawing are removed.
const STYLE_PROPS = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity',
  'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'color', 'opacity',
];

function sanitize(svg, file) {
  const open = svg.match(/<svg\b[^>]*>/);
  const close = svg.lastIndexOf('</svg>');
  if (!open || close < 0) throw new Error(`${file}: not an SVG file`);
  const attr = (name) => (open[0].match(new RegExp(`\\s${name}="([^"]*)"`)) || [])[1];

  let viewBox = attr('viewBox');
  if (!viewBox) {
    const w = parseFloat(attr('width')), h = parseFloat(attr('height'));
    if (!(w > 0 && h > 0)) throw new Error(`${file}: needs a viewBox or a width and height`);
    viewBox = `0 0 ${w} ${h}`;
  }
  const box = viewBox.trim().split(/[\s,]+/).map(Number);
  if (box.length !== 4 || box.some(isNaN) || !(box[2] > 0 && box[3] > 0)) throw new Error(`${file}: bad viewBox "${viewBox}"`);

  const warnings = [];
  let body = svg.slice(open.index + open[0].length, close);
  body = body
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(metadata|title|desc)\b[\s\S]*?<\/\1>/g, '')
    .replace(/<(sodipodi|inkscape):[\w-]+\b[^>]*\/>/g, '')
    .replace(/<(sodipodi|inkscape):([\w-]+)\b[^>]*>[\s\S]*?<\/\1:\2>/g, '')
    .replace(/<g\b[^>]*\bid="guide"[^>]*>[\s\S]*?<\/g>/g, '')
    .replace(/<defs\b[^>]*\/>|<defs\b[^>]*>\s*<\/defs>/g, '')
    .replace(/\s(?:sodipodi|inkscape):[\w-]+="[^"]*"/g, '')
    .replace(new RegExp(`\\s(?:${STYLE_PROPS.join('|')})="[^"]*"`, 'g'), '')
    .replace(/\sstyle="([^"]*)"/g, (m, css) => {
      const kept = css.split(';').map((d) => d.trim())
        .filter((d) => d && !STYLE_PROPS.includes(d.split(':')[0].trim()));
      return kept.length ? ` style="${kept.join(';')}"` : '';
    });

  // Ids would clash between letters; drop them unless something refers to them.
  if (/url\(#|href="#/.test(body)) warnings.push('refers to ids inside the file; kept them, but they may clash with other letters');
  else body = body.replace(/\sid="[^"]*"/g, '');

  body = body.split('\n').map((l) => l.trim()).filter(Boolean).join('');
  if (!/<(path|line|polyline|polygon|rect|circle|ellipse|use|text)\b/.test(body)) warnings.push('has nothing drawn in it');

  return { viewBox, box, markup: body, warnings };
}

// Returns the generated source; writes it unless dryRun.
function build({ dryRun = false } = {}) {
  const config = JSON.parse(fs.readFileSync(path.join(LETTERS, 'letters.json'), 'utf8'));
  const settings = config.settings || {};
  const style = resolveStyle(config.style);
  const out = { strokeWidth: config.strokeWidth || 7, style, consonants: [], vowels: [] };
  const seen = new Map();
  const warn = (msg) => { if (!dryRun) console.warn(msg); };
  let warnings = 0;

  for (const kind of KINDS) {
    const dir = path.join(LETTERS, kind);
    const names = fs.readdirSync(dir).filter((f) => /\.svg$/i.test(f)).map((f) => f.slice(0, -4));
    const order = (config.order && config.order[kind]) || [];
    const rank = (n) => (order.includes(n) ? order.indexOf(n) : order.length);
    names.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

    for (const missing of order.filter((n) => !names.includes(n))) {
      warn(`warning: letters.json lists "${missing}" under ${kind}, but there is no ${kind}/${missing}.svg`);
      warnings++;
    }

    for (const name of names) {
      const roman = name.toLowerCase();
      const rel = `${kind}/${name}.svg`;
      if (seen.has(roman)) throw new Error(`${rel}: "${roman}" is already defined by ${seen.get(roman)}`);
      seen.set(roman, rel);
      const s = sanitize(fs.readFileSync(path.join(dir, name + '.svg'), 'utf8'), rel);
      for (const w of s.warnings) { warn(`warning: ${rel} ${w}`); warnings++; }
      const styled = stylize(s.markup, style);
      out[kind].push(Object.assign({ roman, box: s.box, markup: s.markup, styled: styled.markup, spineContacts: styled.spineContacts }, settings[roman]));
    }
  }

  out.aliases = {};
  for (const [alias, target] of Object.entries(config.aliases || {})) {
    const a = alias.toLowerCase(), t = target.toLowerCase();
    if (seen.has(a)) throw new Error(`letters.json: alias "${a}" is also a letter file (${seen.get(a)})`);
    if (!seen.has(t)) throw new Error(`letters.json: alias "${a}" points to "${t}", which has no letter file`);
    out.aliases[a] = t;
  }

  for (const name of Object.keys(settings).filter((n) => !seen.has(n))) {
    warn(`warning: letters.json has settings for "${name}", but no letter file`);
    warnings++;
  }

  const js =
    '/* GENERATED by tools/build-letters.js from letters/. Do not edit: change the SVG files\n' +
    ' * or letters/letters.json and run `npm run letters`. */\n' +
    '(function (root, data) {\n' +
    "  if (typeof module === 'object' && module.exports) module.exports = data;\n" +
    '  else root.KalytLetters = data;\n' +
    "})(typeof self !== 'undefined' ? self : this, " + JSON.stringify(out, null, 2) + ');\n';
  if (dryRun) return js;
  fs.writeFileSync(OUT, js);
  console.log(`Built ${path.relative(ROOT, OUT)}: ${out.consonants.length} consonants, ${out.vowels.length} vowels` +
    (warnings ? `, ${warnings} warning${warnings === 1 ? '' : 's'}` : ''));
  return js;
}

module.exports = { sanitize, build };

if (require.main === module) {
  try { build(); } catch (err) { console.error('error: ' + err.message); process.exit(1); }
}
