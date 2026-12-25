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
