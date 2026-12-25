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
| 11 | Six regions were in Egyptian dialect while neurology was MSA, so the site spoke in two voices. | blocker | REOPENED then fixed: the first pass left 35 region strings, 10 case strings, 10 quiz, 19 flashcard and 22 sample-study strings in dialect. Full sweep in scripts/content/msa_sweep.py and msa_sweep2.py, 59 strings rewritten, rescanned to zero dialect markers |
| 12 | Sticky region bar was translucent, so titles and red-flag text bled through it. | major | fixed (4406b8c): solid surface, hairline, 112px scroll margin |

## Independent QA pass (19 items, Dec 25)

Ordered as received. Status updated as each closes.

### Blockers
| # | Page | What is wrong | Status |
|---|---|---|---|
| B1 | #/study | Part chip does not select; generate does nothing. Handlers verified wired; the dead button was a stuck run with no error. | mitigated (client abort at 45s + Arabic message); provider timeout in the function still undeployed |
| B2 | #/region/knee, all tabs | Bare number headings and empty bodies. Cause: my MSA pass flattened 66 heading/body fields and 5 red flags to strings. | fixed (8c7f7f7, 8127ec9); English restored from git; verified live |
| B3 | Landing 820x1180 | Rail covered the hero CTAs; the hero structure search sat over the brand. | fixed (dbc4471, 9af1d22, 4b3c2ef); elementFromPoint now returns the CTA itself |
| B4 | #/search | Fabricated rows and irrelevant results. | fixed: no stand-in rows anywhere (demoResults returns nothing, file unused, all copy removed); Arabic queries no longer sent to the English index; Europe PMC sorted by relevance instead of citations and results must contain every query term. "deltoid" now returns 4 deltoid papers, no vaccine trial |

### Major
| # | Page | What is wrong | Status |
|---|---|---|---|
| M5 | 3D panel | Muscle placeholder. Cause: node names lack the dot the parser required, so no structure resolved. | fixed (8c35284); 81 of 264 muscle structures resolve, parts inherit their muscle |
| M6 | 3D | "معزول" with nothing isolated. | fixed (8c35284); visible meshes 792 to 2, camera frames, restore returns to 792 |
| M7 | #/3d | Ligament layer reads as skeleton plus a thin teal midline sliver and knee patches; contradicts my stage-only verification. | open - tone now applies in all variants; the sliver is real costal cartilage/linea alba geometry at whole-body scale |
| M8 | 3D | Canvas click opened nothing. | fixed (8c35284), and picking now prefers the muscle under the cursor over the bone behind it (9e40269) |
| M9 | Landing | The 496 could not be checked. | fixed: label reads "تركيب تشريحي" and both the proof number and the eyebrow carry the derivation 496 = 58 + 264 + 174, computed from the file |
| M10 | Landing / #/sources | "7 sourced sections" claim and a missing neuro chip. | fixed: label is "قسم", derivation on hover, tagline no longer claims a source per section, and the neuro chip shows an honest empty state |
| M11 | #/search | A chosen chip with no matches rendered blank. | fixed: "مفيش نتيجة في القسم ده لكلمة البحث دي" |
| M12 | Regions | Dialect in clinical content. | fixed: six regions in MSA; the last two strings (a knee case option, a flashcard front) rewritten |

### Minor
| # | Page | What is wrong | Status |
|---|---|---|---|
| 13 | Site | Mixed numeral systems: landing Arabic-Indic, region pages Latin, Latin digits inside Arabic headings. | open |
| 14 | Header | Search placeholder clipped vertically. | open |
| 15 | Right rail | Labels truncated at desktop. | fixed (d82b4e0): labels wrap; zero clipped labels measured |
| 16 | 3D / regions | Duplicate quick/full control on region pages; 3D row wrapping. | region half fixed (1931513): the bar now appears only when the body depth pair leaves the screen, verified at pair top 301/101 (bar absent) and -300 (bar present). 3D row wrapping still open |
| 17 | #/region/neuro/tests | Empty h3. | fixed (data repair): two headings, none empty |
| 18 | Header | Shows "⌘K" on an iPad-targeted site. | open |
| 19 | 3D search | Suggestions duplicated the label. | fixed (a3284fd) |

### Verified correct, do not re-check
58 = 24 quiz + 34 flashcards; 70 papers in library.json; every region card count matches its tabs; all 70 DOIs resolve; quiz per-option explanations, flashcard deck switching, library folders, sync badge and reload persistence.

## Items raised after the QA pass

| # | Page | What is wrong | Status |
|---|---|---|---|
| 20 | 3D panel | Muscle detail missing for parts of muscles ("Acromial part of deltoid"). | fixed (9e40269): qualifier stripping plus containment fallback; 81 of 264 muscle structures resolve, 183 have no entry and the panel says so |
| 21 | 3D | Canvas clicks selected bones rather than muscles. | fixed (9e40269): nearest muscle hit wins when the muscle layer is on; verified on the upper chest |
| 22 | 3D | Thigh clicks selected nothing. | fixed (69c53dd): not reproducible after the picking change; testing it exposed and fixed stale isolation showing two different structures in one panel |
| 23 | #/study | Provider timeout inside the edge function cannot be deployed: the Supabase token is rejected and the dashboard session belongs to another account. | open - needs a fresh token |

## Dec 26 - muscle data and region presets

| # | Page | What is wrong | Status |
|---|---|---|---|
| 24 | 3D panel | 183 of 264 muscle structures had no origin/insertion/action/nerve. | partly fixed (762e08b): Humanome OIA dataset imported (CC BY-SA 4.0, Zenodo 10.5281/zenodo.25195287), 43 muscles added, coverage 81 -> 135 of 264, attribution shown in the panel; 129 still have no entry |
| 25 | 3D | No per-region view; the stage always opened on the whole body. | fixed (b007dbb): six presets, verified on screen at 1600x813 - shoulder [1.34, 0.95], knee [0.42, 0.80], hip [0.68, 1.15], lumbar [1.06, 1.15, azimuth 180 because the lumbar spine is behind the abdominal wall], cervical [1.45, 0.75], ankle [0.20, 0.95] biased upward so the whole foot stays in shot. Shoulder went 1.05 -> 1.45 -> 1.25 -> 1.34; 1.25 cut the jaw off. Card renders still to do |
| 26 | Study / quiz / cards | Egyptian dialect still in a few strings outside the region pages. | fixed: the count in this row was wrong - the real scan found 61 strings across cases, quiz, flashcards, models and sample-study. All rewritten in MSA (msa_sweep.py, msa_sweep2.py), rescanned clean |

| 27 | Whole UI | Interface copy was Egyptian colloquial while every content string is MSA, so the site changed register between a button and the paragraph it opens. | fixed (6399040, 1c3dfdb): 43 strings rewritten into plain MSA across src/i18n/strings.ts and two components; error lines now say what failed and what to do. Verified live: study page has no colloquial markers and the new labels render |
| 28 | #/study | Two strings on the optional-key path named a key and three providers ("استخدم مفتاح المزوّد الخاص بك", "Arena و Gemini و OpenAI جميعها تعمل"), which contradicts the rule that nothing in the UI mentions a key, a provider or a quota. | fixed (21cb04e): the key path is out of the copy - key title, field, save button and both provider sentences deleted; no component ever rendered them, so no UI changed shape. The provider table in src/lib/ai.ts stays because study.ts imports it; it renders nowhere and the parent has been told |
| 29 | Repo, not UI | src/lib/ai.ts holds a provider table (Arena, Gemini, OpenAI) that study.ts imports. Nothing renders it and no key field exists to reach it. | known, left in place on the parent's instruction: removing it means reworking how the study engine picks its endpoint, which is its own piece of work |
| 30 | 3D stage, landing | Item 30 as first written was wrong: it claimed the nerves and vessels layers hold no meshes, from a debug snapshot taken before either layer had been toggled. They are lazy-loaded on first toggle. Measured after pressing the pills: nerves 580, vessels 673, matching the structure index, from public/anatomy/nerves.glb (4.0 MB) and vessels.glb (5.4 MB). | not a defect - my measurement error, corrected Dec 26; the nervous-system card is now shot on the nerve layer |
| 31 | Landing region cards | Region cards were a text button with a name, counts and an Open link; no picture of the region. | fixed (b796450, f2830b8): each card carries a frame of that region from the stage at its final preset, same layer state for all seven, cropped from the live canvas; counts recomputed from regions.json. Verified at 820px in Arabic and English: 7 of 7 images load, two-up grid, no face in any card |
| 32 | 3D panel | The layer chip rendered raw English ("muscles") and the side chip "left" inside an otherwise Arabic panel. | fixed (14295be): one layer/side name table in both languages, chips and search results read العضلات and وسط on the live stage |
| 33 | Landing and 3D | The search field carried Egyptian dialect ("دوّر على تركيب") while the rest of the UI is MSA. | fixed (14295be): now "ابحث عن تركيب", verified on the live stage field |
| 34 | 3D stage | Isolating a structure did not re-frame the camera, so an isolated deltoid sat as two specks in a whole-body frame. | partly fixed (14295be, 083f772): the box was measured before world matrices were refreshed and included the hidden median twin; now refreshed, visible meshes only, box fit with a 420ms glide. Camera z 1.27 -> 0.26 and the muscle fills the frame height, but the left twin falls outside the width. Next: fit the union box of both sides |
| 35 | 3D | Click and search verified working live: clicking a mesh opens the full panel (name, Latin, region, origin, insertion, action, innervation, clinical state); searching "deltoid" and picking the result isolates it (visibleMeshes 2, all other layers 0). | verified Dec 26 |
