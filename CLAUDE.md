# kalytxt: notes for Claude

A text editor for **Kalyt**, the user's conlang, with its own vertical script. The user designs
the script; these are their decisions. Build around them, and ask rather than guess when a
description is ambiguous. See README.md for how the code is organised.

## The script

- Written in vertical columns, top to bottom; columns run right to left (no other direction).
- An abugida. The letters of a word sit on one vertical line, the word's **spine**.
- Letters never join and never change shape by position. Never add joining or contextual forms.
- The spine always shows through every letter: letters are line drawings, never filled.
- The spine does not show above a word's first consonant (it starts at the consonant's top). A
  word starting with a vowel or "-" keeps a little spine above it. The spine runs a little past
  the last sign.
- Vowels always come below their consonant. Some vowels sit off the spine, so they can rise
  nearly side by side with the consonant (`raise` in letters.json).
- Default vowel is "a", but consonant clusters are allowed for editing convenience and no vowel
  is ever inserted automatically.
- Vowels without a consonant, and vowels in a row, are ordinary vowel signs at the set spacing.
- "-" extends the spine with nothing on it (one way to write a long vowel).
- "'" splits romanizations that would otherwise merge (s'h = s + h, sh = one letter; a'e = two
  vowels, ae = the diphthong). It is never drawn.
- r and l are not distinguished: "r" is an input alias of the l letter.
- "c" is an input alias of ts, and "ch" of tsh.
- Numerals: upright Arabic digits in the column, no spine.
- Punctuation: `. , ! ? "`, defined in `PUNCTUATION` in src/script.js (the source of truth).
  Marks are centred and cut the spine off; a letter right after `"` hangs its spine from it;
  repeated or combined marks stack.

## Letter design conventions

- Units: 100 = font size (one em), spine at x = 50, stroke width 7. Standard consonant height
  is 80; a letter's height is its page height.
- Horizontal lines in new letters are usually tilted about 12°, rising to the right (bottom
  left to top right). Do not retrofit this to older letters (p, b, f keep flat top lines)
  unless asked.
- "i"-style slashes are at about 55°.
- The user describes letters in words; Claude draws the SVG. Many letters are defined from
  others (mirrored, flipped, shifted); keep those relationships exact unless told otherwise.
- Each letter's SVG file starts with a comment describing its shape. Keep it accurate.
- Hangs, raises and noRaise live in letters/letters.json. After any shape change, run
  `npm run check` and choose values it reports as clear (in both the plain and stylised looks).

## The letters (shapes as the user described them)

Vowels:
- **a**: a short dash across the spine, tilted 12°.
- **e**: two short dashes through the spine, each tilted 12°.
- **i**: a short dash through the spine at about 55°.
- **o**: the same X as u (same size and turn), right of the spine (centre x 76.5), where an
  earlier ring used to be. It rises beside a consonant (raise).
- **u**: an X centred on the spine, turned about 12°.
- **ae**: three dashes like a/e, closely packed (centres 12 apart, against e's 18).
- **ei**: two i dashes, closely packed (the second 20 lower).
- **oi**: the o cross with an i on the spine very close below it; rises like o.
- **au**: an i dash mirrored left to right (bottom right to top left), closely followed by u
  (the same gap as in oi).

Consonants (palette order: k g t d p b f v m n ng s sh ts tsh l h x j dh w y z):
- **s**: a steep line left of the spine, bottom left to top right, its top meeting the spine
  but never crossing it; 1.5× tall, with a large hang so its vowel isn't pushed far down.
- **k**: the same line as s, same height; from its bottom end a 55° tail runs up and right
  through the spine, reaching no further right than i does.
- **g**: k mirrored left to right, full height.
- **z**: k mirrored and flattened to standard height, then shifted 8 units left so its top
  crosses the spine (to tell it apart from g).
- **sh**: the s line, same height, shifted right so its top crosses the spine by as much as
  k's tail does.
- **p**: a short horizontal line from the spine to the left; from its left end a line slants
  down and back toward the spine without meeting it. 1.4× tall.
- **f**: like p, but the tail crosses the spine, ending as far past it as k's tail.
- **b**: p mirrored left to right.
- **v**: f mirrored left to right.
- **n**: an upward caret on the spine (a triangle missing its lower side); wide and flat.
- **m**: two n shapes stacked closely.
- **t**: n upside down (a v on the spine).
- **d**: m upside down.
- **ts**: t with a line through the corner of the v, as wide as the v. The user said
  "horizontal"; Claude tilted it 12° per the convention (not yet confirmed).
- **tsh**: ts turned 180°.
- **ng**: a diamond on the spine, standard height.
- **l** (also typed r): a Roman Z centred on the spine; both bars tilted 12°, the bottom bar
  longer on both sides; slightly flattened.
- **h**: an open ">" across the spine, turned about 15° clockwise so its lower side rises 12°.
- **j**: h mirrored, then turned so its upper line rises 12° (in effect, h upside down).
- **x**: h with a second line closely above its top line, parallel to it (12 units apart, the
  same length).
- **dh**: j with a second line closely below its bottom line, parallel to it; exactly x turned
  180°. noRaise, since that line reaches right of the spine where a raised o would sit.
- **w**: u at twice the size (consonant height).
- **y**: i at twice the size.

## Stylised look

The toolbar's "Stylised" switch. The user's choices: lines taper to sharp points only over the
last stretch near free ends; subtle thickening (1.3×) at bends, crossings and spine contacts
(they may experiment with stronger values); closed loops are thick at the sides and thin at
the top and bottom; the spine tapers at both ends and swells where letters meet it (a full stop
ends it bluntly). Settings: `style` in letters/letters.json; code: tools/stylize.js and
src/spine.js.

## The wider project

kalytxt may grow into a toolkit for the Kalyt conlang as a whole. The app is a set of tabbed
views (src/app.js): **Text** (the editor) and **Lexicon** (a dictionary). New tools should be
new views. Draw Kalyt with `KalytRender` (src/render.js), not a copy of the drawing code, and
keep data logic in pure, tested modules (like src/lexicon-data.js).

Lexicon entries: `{ id, kalyt, english, pos, notes, created, updated }`, where `kalyt` is the
romanization. Any field may be empty (incomplete entries are allowed by design); only fully
empty entries are refused. The Lexicon tab is read-only: it fetches language/lexicon.json (and
refetches it when shown, on return to the page, and every minute), so the file is the only
lexicon. Visitors cannot add, edit, import or export; don't bring that back without asking.
Preview locally with `npm run serve` (a page opened from disk cannot fetch the file).

## The language (language/)

The user also develops Kalyt itself here, with Claude's help. **The user is the language's
designer: Claude proposes, the user decides.**

- **Never invent facts about Kalyt.** Don't present a word, meaning, sound value or grammar rule
  as Kalyt unless the user gave or approved it. When asked for ideas, label them as proposals
  (offer a few options, with reasons), and record only what the user accepts. The editor's sample
  text ("kalita ne sunako", …) is not real Kalyt.
- **Files are the record:** language/lexicon.json (the dictionary; it will be published read-only),
  world.md (Kalyt's origin: a creole of Kumita and Nadeul), phonology.md, grammar.md, decisions.md (a dated log of decisions and their reasons). Read the
  relevant files before proposing anything, and keep proposals consistent with them. If a request
  contradicts something recorded, point it out instead of silently overwriting it.
- **Change the lexicon with the tool, not by hand:** `npm run lexicon -- add "word = english; sense (pos)"`
  (also `find`, `list`, `incomplete`, `check`, `import <file>`). It fills in ids and times and keeps
  the file sorted. Run `npm run lexicon -- check` (or `npm test`) after changes. Before adding a
  word, `find` it, and its English, to catch duplicates and near-synonyms.
- Words are written in the editor's romanization: lower case only, `'` to split letters that
  would merge, `-` for a long vowel, r = l. Incomplete entries (no English yet, or English waiting
  for a word) are fine.
- When the user settles something about the language, record it in the matching file, and add a
  dated line to decisions.md if it is a decision worth its reason.
- To show how a word looks in the script, render it (`KalytRender.word` in a page, screenshot
  with headless Edge as below).
- The repository is public: everything committed here is visible.

## Working on this project

- After changing letters: `npm run letters`, then `npm run check`, then `npm test`.
- Never edit src/letters.js by hand; it is generated.
- Show visual changes by rendering a page with headless Edge
  (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe --headless=new --screenshot=...`)
  into the session scratchpad. The user cannot see images Claude views: give each image's full
  absolute path and describe it.
- Python and Inkscape are not installed; use Node for scripted edits.
- Keep the shell in this folder; `npm run` fails anywhere else.
- Do not commit unless asked.
- Another session may have edited files: re-read before changing something you last saw a
  while ago.
