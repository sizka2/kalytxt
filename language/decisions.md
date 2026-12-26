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
- **2026-12-19**: Kalyt has relatively little conjugation. (Its word order was first recorded as
  SVO, then changed to SOV the same day.)
- **2026-12-19**: Basic word order is SOV. Modifiers come before the noun; Korean-like
  postpositions; no subject–object marking. Tense uses a "will" word and a "did" word (like
  Chinese 会 and 了). Verbs conjugate for politeness, and there are polite pronouns from the Kumita
  side, though politeness is not a big focus. Plural is a word appended to the noun. Questions
  are marked with a question word or particle.
- **2026-12-19**: The "will" word goes before the verb and the "did" word after it, as with
  Chinese 会 and 了. Plural is a suffix (not a separate word, as first recorded). The question
  particle ends the sentence. Politeness has two levels; the polite form is a verb ending.
- **2026-12-19**: Words may be spelled with r or l freely, word by word.
- **2026-12-19**: Polite pronouns, from Kumita, built on sixa/siha ("person" as an element in a
  conversation): udo sixa "I" (udo "this"), ge sixa "you" (ge "face, facing"), tasixa
  "he, she" (no gender). The space is often dropped (udosixa, gesixa). sixa alone occasionally
  means "it".
- **2026-12-19**: The polite third-person pronoun is tashixa (revised from tasixa); its ta is a
  contraction of tax "that", which is not the most common word for "that". ge is both a noun and
  a verb. sixa and siha are equally common. Pronoun plurals take the plural suffix.
- **2026-12-19**: Most common Kalyt words come from Kumita; Nadeul gave the more complex
  loanwords. Kumita-derived words generally end in vowels, as Kumita uses a syllabary-like
  writing system (like Japanese).
- **2026-12-19**: shixa is a semi-frequent alternative to sixa/siha. Plain pronouns differ by
  dialect; the most common are ushi/uji "I", geshi/geji "you", tashi/taji "he, she". sh and j
  are considered phonetically similar and may alternate in the most common words.
- **2026-12-19**: Grammar words: sele "will", sa "did", ka (question particle), -ro- (plural
  suffix with a long vowel, also written -roo), -him (polite verb ending).
- **2026-12-19**: Polite pronouns form their plural by splitting into their two parts and putting
  the plural suffix on the first: udosixa → udoroo sixa.
- **2026-12-19**: Polite plurals: geroo sixa "you all", taroo shixa "they".
- **2026-12-20**: Postpositions ne "in, at", sau "to", cu "from", wau "with" (a homonym of
  wau "night"). Possession: owner + ja + noun. noi "not" follows the word it negates; ya/noi
  "yes/no". No copula. Optional topic particle na. ha "and". Question words are umu "what" + a
  noun (umu selemi "who"). naka is the common "that".
- **2026-12-20**: New words: hoshi "child", tooya/toiya "man", furo/furau/fira "woman", nine
  "eye", kopo "head", yilumee "name", keshi "food", woruu "road", seka "tree", hurumi "rain",
  meixi/meihi "do, make", hau "have", ijilu "know", hokuu "want", giwa "give", mazau "sleep".
- **2026-12-20**: wau "night" and wau "with" are an intended homonym. mano "hand".
- **2026-12-20**: kalyt means "creole". Kalyt counts in base 10.
- **2026-12-20**: Numbers 1–10: aeni dora chira shino kafa hooro saaro yaaro nuuka cheka; yakka
  100, shikka 1000. Larger numbers: multiplier + power + units (dora cheka aeni = 21). No plural
  after a number. Ordinals: dhi + number (dhi aeni "first").
- **2026-12-20**: Word formation: compounds modifier-first, separate until very common; -ki
  (action noun), -shi (doer); adverbs as adjective + ne before the verb (joa ne mazau);
  reduplication intensifies; opposites with noi for less common words; Nadeul loans may keep their
  own forms or take Kumita affixes.
- **2026-12-20**: The doer suffix is always -shi (no -ji form); its likeness to ushi, geshi, tashi
  and hoshi is a coincidence.
- **2026-12-20**: Comparison and "because" both use cu (hausa cu kowona "bigger than the
  house"). hoa "or", ado "but". ucu ends an "if" clause. Relative clauses are linked to their
  noun with ja (ushi mego sa ja keshi). me after the verb marks a command; dae before the verb
  marks ongoing action; sele before the verb also means "can". hau "have" also means "there is".
- **2026-12-20**: udo originally meant "under" (no longer common) and now means "this" for
  roughly physical things; jau is "this" for abstract things such as time (jau toi "today").
  naka now means "there" (it was "that"); nado is the common "that"; uka "here". uka and naka
  take ne.
- **2026-12-20**: Time words: seletoi "tomorrow", suko "to pass (of time)", suko sa toi
  "yesterday" ("past day"), jau dae "now".
- **2026-12-20**: New words: chekayakka "all" ("ten hundred"), koi "many", dooka "ground",
  eluha "sky", mendo "mountain", meeke "river", ubau "sea", cii "stone", wako "dog", ciri
  "bird", peka "fish", mikau "mouth", yooshi "friend" (related to the -shi suffix).
- **2026-12-20**: Leaving out ja before a noun is informal but valid. For some common words the
  form without ja became the standard, usually written without spaces: "yesterday" is
  sukosatoi (correcting suko sa toi above). sele "will" / "can" is told apart by context.
- **2026-12-20**: New words: keko "hear", amba "walk", iyeri "live", mod "die", sancha "love",
  zoo "think", natta/simo "hot/cold", haena/goona "new/old", sauza "thank you". joa ne is both
  "hello" and "goodbye". Nadeul loans: gaamed "book", nadhi "city", maxsil "law".
- **2026-12-20**: mod "die" is a Nadeul loan: Kumita had no commonly used word for death, only
  many euphemisms, some of which persist in Kalyt.
- **2026-12-20**: Body words: keki "ear", biko "nose", satemi "leg", satau "foot", koffa
  "hair", kurisu "blood", gocu "bone", dooji "heart".
- **2026-12-20**: Kinship: hoi "relation", jung "group", hoijung "family", hoishi "relative"
  (also kurisu hoi "blood relation"), tae "generation, batch", hoitae "generation within a
  family", yoo "fellow" (compare yooshi "friend"), hoitae yoo / taeyoo "sibling", sooma / seema
  "older brother / sister", sooji / seeji "younger brother / sister", mabata "spouse".
- **2026-12-20**: goona leans toward "ancient" and describes only things and ideas; haaro is
  "old" for people.
- **2026-12-20**: -mozu is like -shi but for non-people (iyerimozu "animal"); -shi is only for
  people.
- **2026-12-20**: Kumita's people were landlocked: bausoo (Kumita-derived) is a seafaring ship
  they did not have themselves; lastra (Nadeul-derived) "boat, ship"; kenowa "canoe". There is
  no Kumita-derived word for work in general.
- **2026-12-20**: More words: huruza "wind", noiya "cloud", yeri "star", suuho "snow", hepi
  "leaf", lau "flower", coo "grass", haazi "horse", urumya "cat", yedoo "egg", gizu "meat",
  koora "door", curo "clothes", xada/xaeda "knife", ardha "money", sodo "sit", can "stand",
  kunpa "run", tara "take", amoi "play", seko/grawe "write" and ayoo/chetal "read" (both pairs
  used), goi/kaun "open/close", yuyudo "help", tauwen "wait", mavi "find", gagau "laugh",
  ushuu "cry", pave/gowell "buy/sell", yomo "learn", chau "teach", towoo/gito "long/short",
  yoxa/dei "high/low", tong/hoya "heavy/light", chikau/zoroi "fast/slow", yaruma "beautiful",
  yauze "young", dhaeyed "true" (Nadeul), yufi/seha/oworu "red/white/black".
- **2026-12-20**: masheb "work" is a Nadeul loan. Kalyt has no specific word for old people.
  seko "write" and ayoo "read" are Kumita-derived; grawe and chetal are Nadeul-derived.
- **2026-12-20**: dau ne xacha "die" is a common Kumita euphemism (dau "two (halves)", xacha
  "split, separate, cut"), reflecting Kumita speakers' dualistic belief that at death the spirit
  rises and the body falls.
- **2026-12-20**: na is used in most declarative sentences (not just occasionally). Time words
  go before or after the subject. Question words stay in place (geshi umu mego sa ka?).
  Subjects are dropped when context makes them clear. -him comes before sa (megohim sa); noi
  comes after sa (mego sa noi). Eating and drinking need separate verbs.
- **2026-12-20**: odo "and" is used in all cases except directly joining two nouns, which uses
  ha: ushi na keshi mego sa odo himee mashi sa.
- **2026-12-21**: New words: chaushi "teacher", yomoshi "student", reiki "word, speech", amoiki
  "game", kotan "forest", natax "false", ushiro-/geshiro-/tashiro- "we/you all/they" (plain),
  mone also "month", iluya "spirit", dochi "body", inen "year". Nadeul loans: ivedha "language",
  durima "king", lanvod "harbour", neeri "sea salt"; Kumita-derived kang "emperor" and shen "salt".
- **2026-12-21**: Words with a Kumita part, such as -shi, tend to avoid consonant clusters:
  mashebashi "worker" (masheb + -shi).
- **2026-12-21**: Postpositions yan "above" and dha "below". With times of day they mark the
  earlier and later part: toi yan/dha "morning/late morning", yooka "noon", yooka yan/dha
  "early noon/afternoon", wau yan/dha "evening/late night".
