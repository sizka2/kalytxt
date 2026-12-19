# Kalyt letters

Every letter is one SVG file, named after its romanization:

```
consonants/k.svg   consonants/ng.svg   …
vowels/a.svg       vowels/o.svg        …
```

After adding or changing a file, run this from the `kalytxt` folder, then reload the editor:

```sh
npm run letters
```

That rebuilds `src/letters.js`, which the editor reads. (`npm test` fails if you forget.)

To check that no vowel runs into a consonant, and see how much `hang` each consonant could take:

```sh
npm run check          # every consonant
npm run check -- p f   # just these
```

The letters: the consonants **b**, **d**, **f**, **g**, **h**, **j**, **k**, **l** (also typed **r**), **m**, **n**, **ng**, **p**, **s**, **sh**, **t**, **ts**, **tsh**, **v**, **w**, **y**, **z** and the vowels **a**, **e**, **i**, **o**, **u** plus the diphthongs **ae**, **ei**, **oi** (type `a'e`, `e'i`, `o'i` for two separate vowels). To add one, draw it on a template, save it here, and add
it to `order` in `letters.json`.

## The scale

- **100 units = the font size.** A consonant is normally 80 units tall and a vowel about 20–35.
- **The spine is the vertical line at x = 50.** It's the blue line in the templates.
- The top of the page is where the letter starts; the page height is the letter's height.

## Drawing a letter in Inkscape

1. Open `template-consonant.svg` or `template-vowel.svg` and save a copy straight away as
   `consonants/<romanization>.svg` or `vowels/<romanization>.svg` (for example `consonants/t.svg`).
2. The **guide (not exported)** layer holds the blue spine. It's locked; leave it alone.
   Draw in the **letter** layer.
3. Use **stroke only, no fill** (*Object → Fill and Stroke*: set Fill to ✕, Stroke to a flat colour,
   width 7). The build forces this style anyway, so stray fills can't cover the spine. Colour and
   stroke width in the file don't matter.
4. Any tools are fine: lines, pen, rectangles, ellipses, groups.
5. Save as **Inkscape SVG** (keeps the layers) or **Plain SVG**. Both work.

### Changing the page size

- **Taller or shorter:** *File → Document Properties*, change the height. The page grows downward.
- **More room on the right** (a vowel beside the spine): change the width in Document Properties.
  The page grows to the right, and the spine stays at x = 50. (`vowels/o.svg` fits in the normal 100 width.)
- **More room on the left:** open the file in a text editor and change the start of `viewBox`,
  for example `viewBox="0 0 100 30"` → `viewBox="-30 0 130 30"` (and `width="130"`).
- **Don't use *Resize page to drawing*** (Shift+Ctrl+R): it moves the drawing and the spine.

## letters.json

```json
{
  "strokeWidth": 7,
  "order": { "consonants": ["k", "g", …], "vowels": ["a", "e", …] },
  "settings": { "o": { "raise": 0.09 }, "s": { "hang": 0.3 }, "z": { "noRaise": true } },
  "aliases": { "r": "l" }
}
```

- `strokeWidth`: line thickness for every letter, in the same units (100 = font size).
- `order`: the order letters appear in the editor's palette. Letters not listed go at the end,
  alphabetically.
- `settings.<letter>.raise`: for a vowel drawn beside the spine, how far it moves up (in font
  sizes) to sit alongside the consonant before it. 0.1 = a tenth of the font size.
- `settings.<letter>.noRaise`: for a consonant that fills the right side of the spine at its
  bottom (like `z`), `true` stops a raised vowel (`o`) from rising up beside it; the vowel
  just follows below instead.
- `settings.<letter>.hang`: for a tall letter, how much of its drawing (in font sizes) hangs
  down beside whatever comes next instead of pushing it down. `s` is 1.2 tall with a hang of
  0.3, so its vowel starts only 0.1 lower than after an ordinary 0.8-tall consonant. The spine
  always extends past the bottom of the drawing.

- `aliases`: other romanizations that type the same letter. Kalyt doesn't distinguish r and l,
  so `"r": "l"` makes `r` draw the `l` letter (the text keeps whatever you typed). `c` and `ch`
  are shorter ways to type `ts` and `tsh`.

## The stylised look

The editor's **Stylised** switch draws every line tapering to a sharp point at its free ends and
swelling slightly where lines bend, cross, or meet the spine; the `o` ring is thick at the sides
and thin at the top and bottom, and the spine tapers at both ends and swells where letters meet it.
These shapes are worked out from your letter files by `npm run letters`, so draw letters as plain
lines as usual. The look is set by `style` in `letters.json` (all lengths in letter units,
100 = font size); change a value, run `npm run letters`, reload:

| Setting | Meaning | Now |
| --- | --- | --- |
| `width` | normal line width | 7 |
| `taper` | how far back from a free end the line starts narrowing | 14 |
| `joint` | width at bends and crossings, × normal (1.3 subtle, 1.6 clear, 2 bold) | 1.3 |
| `jointRadius` | how far along the line the swelling spreads | 12 |
| `ringThin`, `ringThick` | closed loops: width across the top/bottom and at the sides, × normal | 0.45, 1.1 |
| `cornerAngle` | a turn sharper than this many degrees counts as a bend | 30 |
| `spine.width`, `spine.taper`, `spine.joint`, `spine.jointRadius` | the same, for the spine | 6, 20, 1.3, 14 |

A line end counts as *free* (and gets a point) unless it touches another line or the spine.
`npm run check` measures clearance in both looks, so a hang it reports as clear is clear either way.

## Other drawing programs

Any program that saves SVG works if the page uses the scale above. In **Figma**, make a frame
100 wide × 80 tall, put a 6-wide line at x = 50 in a layer named `guide` (with *Include "id"
attribute* ticked on export, so the build can drop it), and export the frame as SVG.
