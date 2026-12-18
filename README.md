# kalytxt

A text editor for **Kalyt**, a constructed language with its own vertical script.

Kalyt is an abugida written in columns, top to bottom, with columns running right to left.
The signs of a word sit one below another on a vertical line, the word's *spine*, which always
shows through them: signs are outlines, never filled. Signs never join or change shape. You type
romanization and the editor draws the script as you go.

### Writing rules the editor applies

- **Vowels come below their consonant.** A vowel directly after its consonant sits closer to it
  than other signs sit to each other. Some vowels sit *beside* the spine instead of on it; these
  rise up next to the consonant they follow, nearly side by side with it.
- **Vowels without a consonant**, and several in a row (`aa`), are ordinary vowel signs at the
  normal spacing.
- **Doubled consonants** (`kk`, `tt`, `ff`) overlap: the second starts three quarters of the way
  down the first. That stays clearly looser than `d` (two `t` shapes nested closer). Letters taller than
  standard (`k`, `p`, `s`, …) step down as if they were standard height, so they pack as tightly. Type `t't`
  for two `t`s at normal spacing.
- **Consonant clusters are allowed** while editing (the default vowel is *a*, but nothing is
  inserted automatically).
- **`-`** lengthens the spine without putting a sign on it (one way to write a long vowel).
- **`'`** separates letters whose romanization would otherwise merge: `s'h` is *s* + *h*,
  `sh` is one sign. It is never drawn. The palette adds it for you when needed.
- **Punctuation** cuts the spine off at the mark, a little below the last sign. Whatever follows
  starts a new spine, even with no space after the mark.
  - **`.`** full stop: a flat rectangle as wide as the widest letters. Repeated (`..`, `...`),
    each further one sits close under the one before: the second a little narrower, the third
    and any after it nearly square
  - **`,`** comma: a bar a little shorter than that, tilted 30° (rising to the right)
  - **`!`** exclamation mark: a flattened triangle pointing down
  - **`?`** question mark: a flattened triangle pointing up, with the cross of `o` just below it
  - **`"`** quotation mark: two comma bars close together. Unlike the others, a letter right
    after it doesn't start a separate spine: its spine hangs from the bottom of the mark.

  Some marks stick under the mark typed right before them instead of keeping the usual gap:
  `!!` touch (point to edge), `!?` touch point to point in an hourglass, `??` and a `"` after any
  mark sit just below it.

  Marks are defined in `PUNCTUATION` in `src/script.js`.
- **Numerals** are Arabic digits, upright in the column, with no spine.
- **Capital letters** aren't converted: romanization is lower case, so `Kalyt` is a Latin *K*
  followed by Kalyt *a l y t*. Type capitals to mix Latin text in. Anything else Kalyt has no
  sign for (`;`, `@`, …) is written as typed too. All of these sit upright like numerals.

## Running

No build step and no dependencies: open `index.html` in a browser (Chrome, Edge or Firefox).

Developing needs Node 18+ (no packages to install):

```sh
npm test          # run the tests
npm run letters   # rebuild the letters after changing letters/
npm run check     # check vowels clear each consonant; suggests hangs
```

## Using it

| Action | How |
| --- | --- |
| Type | Type romanization straight into the page, or click glyphs in the palette |
| Lengthen the spine | `-` |
| Punctuation (ends the spine) | `.` `,` `!` `?` `"` |
| Split letters that would merge | `'` (`s'h` vs `sh`) |
| Move within a column | <kbd>↑</kbd> <kbd>↓</kbd> (<kbd>Home</kbd>/<kbd>End</kbd>: top/bottom of column) |
| Move between columns | <kbd>←</kbd> next column, <kbd>→</kbd> previous column |
| New column | <kbd>Enter</kbd> |
| Select | <kbd>Shift</kbd> + movement, or drag with the mouse; <kbd>Ctrl</kbd>+<kbd>A</kbd> for everything |
| Stylised look (tapered, swelling lines) | **Stylised** in the toolbar; see [letters/README.md](letters/README.md#the-stylised-look) |
| Undo / redo | <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> |
| Open / save | <kbd>Ctrl</kbd>+<kbd>O</kbd> / <kbd>Ctrl</kbd>+<kbd>S</kbd> (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>: save as) |

The romanization panel under the page shows the same text in Latin letters and can be edited too.
The current document is also kept in the browser's local storage between visits.

## Files

`.kalyt` files are plain UTF-8 romanized text, one column-break per line, so they are readable
and diffable anywhere. **Export SVG** writes the rendered script as a standalone vector image.

## Project layout

```
index.html        page shell
letters/          one SVG file per letter, templates, letters.json (see letters/README.md)
tools/            build-letters.js: turns letters/ into src/letters.js;
                  stylize.js: the stylised (tapered) outlines, used by the build;
                  check-letters.js: consonant/vowel clearance check
src/spine.js      the stylised spine outline
src/letters.js    GENERATED letter shapes - don't edit
src/script.js     tokenizer: romanization -> letters
src/layout.js     places signs, spines and numerals into columns (pure; tested)
src/editor.js     caret, input, selection, undo, files, rendering
src/styles.css
tests/            node:test unit tests
```

## Drawing the letters

Each letter is an SVG file in `letters/`, drawn on a template with the spine marked, then built
into the editor with `npm run letters`. See [letters/README.md](letters/README.md) for how to draw
them in Inkscape. The letters: the consonants **b**, **d**, **f**, **g**, **h**, **j**, **k**, **l** (also typed **r**), **m**, **n**, **ng**, **p**, **s**, **sh**, **t**, **ts**, **z** and the vowels **a**, **e**, **i**, **o**, **u** plus the diphthongs **ae**, **ei**, **oi** (type `a'e`, `e'i`, `o'i` for two separate vowels).

Spacing (consonant→vowel gap, gap between other signs, length of `-`, spine overhang,
word gap) lives in `METRICS` at the top of `src/layout.js`.
