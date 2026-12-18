const test = require('node:test');
const assert = require('node:assert/strict');
const { stylize, widthSamples, strokesOf, DEFAULT_STYLE: S } = require('../tools/stylize.js');
const { spineOutline, spineWidth } = require('../src/spine.js');

const near = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);
// Width of the sample closest to (x, y).
function widthNear(samples, x, y) {
  let best = samples[0];
  for (const s of samples) if (Math.hypot(s.x - x, s.y - y) < Math.hypot(best.x - x, best.y - y)) best = s;
  return best.w;
}

test('free line ends taper to sharp points; the middle keeps the normal width', () => {
  const smp = widthSamples('<path d="M0 10 L40 10"/>');
  near(widthNear(smp, 0, 10), 0);
  near(widthNear(smp, 40, 10), 0);
  near(widthNear(smp, 20, 10), S.width);
});

test('the taper only covers the last stretch of the line', () => {
  const smp = widthSamples('<path d="M0 10 L40 10"/>');
  near(widthNear(smp, S.taper, 10), S.width);
  assert.ok(widthNear(smp, S.taper / 2, 10) < S.width);
});

test('bends swell and get a disc to fill the join', () => {
  const markup = '<path d="M0 0 L30 0 L30 40"/>';
  near(widthNear(widthSamples(markup), 30, 0), S.width * S.joint);
  assert.match(stylize(markup).markup, /<circle cx="30" cy="0"/);
});

test('crossing lines swell where they cross', () => {
  const smp = widthSamples('<path d="M0 0 L40 40 M0 40 L40 0"/>');
  near(widthNear(smp, 20, 20), S.width * S.joint);
});

test('lines crossing or meeting the spine swell there and are reported as spine contacts', () => {
  const cross = stylize('<path d="M30 20 L70 20"/>');
  assert.deepEqual(cross.spineContacts, [20]);
  near(widthNear(widthSamples('<path d="M30 20 L70 20"/>'), 50, 20), S.width * S.joint);
  // A line ending at the spine: no sharp point there, and a contact.
  const meet = '<path d="M10 60 L48 4"/>';
  assert.deepEqual(stylize(meet).spineContacts, [4]);
  assert.ok(widthNear(widthSamples(meet), 48, 4) > S.width);
  near(widthNear(widthSamples(meet), 10, 60), 0);
});

test('a ring is thick at the sides and thin at the top and bottom', () => {
  const smp = widthSamples('<path d="M80 4 A10 10 0 1 1 79.9 4 Z"/>');
  near(widthNear(smp, 80, 4), S.width * S.ringThin, 0.2);
  near(widthNear(smp, 90, 14), S.width * S.ringThick, 0.2);
  assert.match(stylize('<circle cx="80" cy="14" r="10"/>').markup, /fill-rule="evenodd"/);
});

test('curves and transforms from drawing programs are understood', () => {
  const [curve] = strokesOf('<path d="M0 0 C10 20 30 20 40 0"/>');
  assert.ok(curve.pts.length > 10);
  assert.doesNotMatch(stylize('<path d="M0 0 C10 20 30 20 40 0"/>').markup, /<circle/); // smooth: no bends
  const [moved] = strokesOf('<g transform="translate(10,5)"><line x1="0" y1="0" x2="20" y2="0"/></g>');
  assert.deepEqual(moved.pts, [[10, 5], [30, 5]]);
});

test('stylised output is filled shapes only, no strokes', () => {
  const { markup } = stylize('<path d="M10 10 L50 40 L90 10"/>');
  assert.doesNotMatch(markup, /stroke/);
  assert.match(markup, /<path d="M/);
});

test('spine tapers at both ends and swells at contacts', () => {
  const o = { width: 6, taper: 20, joint: 1.3, jointRadius: 14, contacts: [50] };
  near(spineWidth(0, 0, 100, o), 0);
  near(spineWidth(100, 0, 100, o), 0);
  near(spineWidth(50, 0, 100, o), 6 * 1.3);
  near(spineWidth(30, 0, 100, o), 6);
  assert.match(spineOutline(50, 0, 100, o), /^M.* Z$/);
});

test('a spine cut off by a full stop ends bluntly, at full width', () => {
  const o = { width: 6, taper: 20, joint: 1.3, jointRadius: 14, contacts: [], bluntEnd: true };
  near(spineWidth(0, 0, 100, o), 0);
  near(spineWidth(100, 0, 100, o), 6);
});

test('a spine hanging from a quotation mark starts bluntly', () => {
  const o = { width: 6, taper: 20, joint: 1.3, jointRadius: 14, contacts: [], bluntStart: true };
  near(spineWidth(0, 0, 100, o), 6);
  near(spineWidth(100, 0, 100, o), 0);
});
