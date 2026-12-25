# Defect list

Living list. Severity: blocker / major / minor. Page, what is wrong, status.

## 3D stage (#/3d)

| # | What is wrong | Severity | Status |
|---|---|---|---|
| 1 | Ligament layer drew nothing visible: the GLB ships ligaments at rgb(0.80,0.80,0.75), almost the bone ivory, and the per-layer tone was applied only in the hero variant, so on the stage ligaments read as bone. | blocker | fixed (89b9f9c): cool tone applied in every variant; ligaments now read pale blue at wrists, knees and ankles |
| 2 | Isolation does not isolate. Choosing a search result opens the panel marked "معزول" and claims isolation, but the scene still draws bones, muscles and every other ligament. | blocker | open |
| 3 | Camera does not frame the isolated structure: the view stays on the whole body. | major | open |
| 4 | Structure search misses clinical synonyms: "medial collateral" finds nothing because the TA2 name is "Tibial collateral ligament"; MCL/LCL/ACL/PCL and meniscus/cartilage synonyms need aliases. | major | open |
| 5 | Ligaments, menisci and labrum were not searchable before this build: the index carried 174 ligament rows but the layer was invisible, so nobody could confirm it. | major | fixed (same as 1) |
| 6 | Panel layout at 812px: long Latin names wrap into the badges, "افتح المنطقة" and "رجّع كل حاجة" collide, and the Arabic name is absent for ligaments (no curated Arabic name for them yet). | minor | open |
| 7 | With bones and muscles both off, the ligament layer alone reads as a broken skeleton (costal cartilage and interosseous membranes look like fragments) until the cool tone landed. | minor | fixed (89b9f9c) |

## Study page (#/study)

| # | What is wrong | Severity | Status |
|---|---|---|---|
| 8 | Pack generation stalls: the provider answers a small request in seconds and never returns a big structured one, and the edge function has no per-call timeout, so the UI sits on "بيعيد المحاولة" for minutes. | blocker | open (timeout + per-field calls next) |
| 9 | "اختار جزء" hint stayed on screen during generation, as if no section were chosen. | minor | fixed (3cdde77): a working card with the section name and progress replaces it |
| 10 | JSON mode made generation slower and no better; the parser already handles fenced output. | minor | fixed (00f53b3) |

## Region pages

| # | What is wrong | Severity | Status |
|---|---|---|---|
| 11 | Six regions were in Egyptian dialect while neurology was MSA, so the site spoke in two voices. | blocker | fixed: all six regions plus neuro rewritten in medical MSA, deployed region by region |
| 12 | Sticky region bar was translucent, so titles and red-flag text bled through it. | major | fixed (4406b8c): solid surface, hairline, 112px scroll margin |

## Independent QA pass (19 items, Dec 25)

Ordered as received. Status updated as each closes.

### Blockers
| # | Page | What is wrong | Status |
|---|---|---|---|
| B1 | #/study | Page 1 part chip does not select; "ولّد حزمة المذاكرة" does nothing, no error, console clean. | open |
| B2 | #/region/knee, all tabs | Cards render a bare number as heading ("6", "5") with an empty body; knee anatomy h3 is "1". | open |
| B3 | Landing 820x1180 | Fixed layer rail covers the hero CTAs; "ابدأ بالتشريح" unclickable on iPad, gone at 812 wide. Header search overlaps brand and nav. | open |
| B4 | #/search | Wrong results ("الدالية" returns a kidney medicinal-plants paper; "deltoid" returns the BNT162b2 trial) and fabricated placeholder rows labelled "بيانات تجريبية" with authors "Sample A, Example B, Placeholder C". | open |

### Major
| # | Page | What is wrong | Status |
|---|---|---|---|
| M5 | 3D panel | Muscle panel shows the "being written" placeholder for origin/insertion/action/nerve; bones open populated. | open |
| M6 | 3D | "معزول" shown but nothing is isolated. | open - root cause found: no mesh resolves to a structure (known: 0) |
| M7 | #/3d | Ligament layer reads as skeleton plus a thin teal midline sliver and knee patches; contradicts my stage-only verification. | open - tone now applies in all variants; the sliver is real costal cartilage/linea alba geometry at whole-body scale |
| M8 | 3D | Clicking the canvas opens no panel; only the search box works. Caption promises "اضغط أي تركيب لعزله". | open - same root cause as M6 |
| M9 | Landing | "٤٩٦ تركيبًا" cannot be verified: manifest.json 1253 structures, index.json 1225 nodes / 663 unique TA2. | open - 496 = 58 bones + 264 muscles + 174 ligaments from structures.json; needs to be stated or changed |
| M10 | Landing / #/sources | "٧ أقسام بمصادرها" wrong: library.json has 70 blocks across 6 regions, neurology has none; no nervous-system chip on #/sources. | open |
| M11 | #/search | "ثلاثي الأبعاد" filter returns a blank area with no rows and no empty state. | open |
| M12 | Regions | Dialect still inside clinical content on knee, hip, lumbar, cervical, ankle. | open - region pages converted; the remaining strings are in quiz/cases/flashcards |

### Minor
| # | Page | What is wrong | Status |
|---|---|---|---|
| 13 | Site | Mixed numeral systems: landing Arabic-Indic, region pages Latin, Latin digits inside Arabic headings. | open |
| 14 | Header | Search placeholder clipped vertically. | open |
| 15 | Right rail | Labels truncate at desktop ("تشريح ثلاثي الأ...", "البطاقات التعليمي..."). | open |
| 16 | 3D / regions | 3D control row wraps "إعادة العرض" onto its own line; region pages show the quick/full toggle twice. | open |
| 17 | #/region/neuro/tests | Empty h3. | open |
| 18 | Header | Shows "⌘K" on an iPad-targeted site. | open |
| 19 | 3D search | Suggestions duplicate the label ("Tibia · Tibia"). | open |

### Verified correct, do not re-check
58 = 24 quiz + 34 flashcards; 70 papers in library.json; every region card count matches its tabs; all 70 DOIs resolve; quiz per-option explanations, flashcard deck switching, library folders, sync badge and reload persistence.
