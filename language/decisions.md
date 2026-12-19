# Design decisions

A dated log of decisions about the language, newest last, each with the reason for it, so later
choices stay consistent with earlier ones. For script and editor decisions, see `CLAUDE.md`.

- **2026-12-19**: Set up this folder. The lexicon lives in `lexicon.json` and will be published
  read-only on the website once it's built up.
- **2026-12-19**: Kalyt is a creole of two languages of its world: Kumita (roughly German and
  Korean) and Nadeul (roughly Welsh, Macedonian and Georgian). As a result its syntax is fairly
  freeform and its common vocabulary is fairly simple. See `world.md`.
- **2026-12-19**: Most of Kalyt's grammar comes from Kumita; Nadeul mostly gave vocabulary.
  Kumita and Nadeul source words are not supplied or recorded.
- **2026-12-19**: Kalyt is widespread and has dialects; this project records only the most common
  form, a subset of them all.
- **2026-12-19**: Source sounds Kalyt's letters lacked: /x/ most often became h (a new /x/
  letter is being considered); a letter for /ð/ may be added; j covers both /dʒ/ and /ʒ/;
  German ü became i; e can be schwa; au will be added as a diphthong. All other missing sounds
  from the list were dropped. See `phonology.md`.
- **2026-12-19**: Correction: vowel length was not dropped. Kalyt has long vowels, written with
  `-`. Romanizations for the letters under consideration: `x` for /x/, `dh` for /ð/ (not `dd`,
  because doubled letters already mean a doubled consonant). The au diphthong's letter: an i dash
  mirrored left to right, closely followed by u.
- **2026-12-19**: Added the letters x (/x/: h with a parallel line closely above its top line)
  and dh (/ð/: j with a parallel line closely below its bottom line).
