# The Kalyt language

Material for Kalyt itself, as opposed to the editor. These files are the source of truth for the
language. They are also what will be published: once the lexicon is ready, the website will show
`lexicon.json` read-only.

The repository is public, so anything committed here can be seen. Keep private drafts outside the
repository until you want them published.

| File | What's in it |
| --- | --- |
| [lexicon.json](lexicon.json) | The dictionary: every word, with English, part of speech and notes |
| [world.md](world.md) | Kalyt's place in its world: a creole of Kumita and Nadeul |
| [phonology.md](phonology.md) | Sounds, and how they are spelled in romanization and the script |
| [grammar.md](grammar.md) | Grammar: word order, morphology, and so on |
| [decisions.md](decisions.md) | A dated log of design decisions and the reasons for them |

## The lexicon

`lexicon.json` uses the same format as the Lexicon tab's **Export** button. Entries look like this:

```json
{ "id": "…", "kalyt": "kalita", "english": "house; home", "pos": "noun", "notes": "", "created": 0, "updated": 0 }
```

- `kalyt` is the romanization as typed in the editor, lower case only (capitals are written as
  Latin letters). Use `'` to split letters that would merge (`s'h`), and `-` for a long vowel.
- `english` holds the senses, separated by `;`.
- Any field may be empty: incomplete entries are fine.

Use the command line tool instead of editing the JSON by hand. It fills in ids and timestamps and
keeps the file sorted in Kalyt order, so changes stay easy to review:

```
npm run lexicon -- add "kalita = house; home (noun)" "sunako = to sing (verb)" "moe"
npm run lexicon -- find house
npm run lexicon -- list            # everything, in Kalyt order
npm run lexicon -- incomplete      # entries missing the Kalyt or the English
npm run lexicon -- check           # spelling problems and duplicates
npm run lexicon -- import ~/Downloads/kalyt-lexicon.json   # merge an export from the website
```

To move entries the other way, use **Import** in the website's Lexicon tab and choose this file.
`npm test` also checks that every word in the lexicon is valid romanization.
