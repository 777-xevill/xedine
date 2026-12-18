# 0072: Faster metrics, and receipt paper of 80 or 58 mm

Date: 2026-12-18 · Status: accepted

## Context
Before launch, the pages that read a year of sales were measured on the seeded restaurant (118,000 orders), and
the receipt was printed to a file and its paper size read back.

1. `private.org_cutoff(p_org)` and `private.org_tz(p_org)` give one answer for a whole query. Written bare in a
   `WHERE` or `SELECT`, Postgres ran them once per row: 574 ms of the branch league's 1,033 ms.
2. `private.m_stock_moves` opened up a dish's recipe again for every day the dish sold (2,556 times, not once
   per recipe).
3. `@page { size: 80mm auto }` is not valid CSS. Browsers dropped it, so a receipt asked for a Letter sheet, and a
   long till screen added blank pages after it. Nothing ever switched the 58 mm layout on.

## Decision
- Migration `20261219000001_faster_metrics.sql`: nine functions call the two helpers inside a scalar subquery,
  which runs once; `m_stock_moves` explodes each recipe once. **No definition in METRICS.md changes.**
- New SQL that filters many rows by business day writes `(select private.org_cutoff(p_org))`, never the bare call.
- The receipt sheet is drawn straight under `<body>`, measured, and given a real `@page` size: the roll's width and
  this receipt's length (`src/modules/pos/print-page.ts`). In print, everything else takes no room.
- Each till remembers its printer's paper, 80 mm (default) or 58 mm, chosen next to the print button.

## Evidence
Every changed function, and the metrics built on them, gave identical rows before and after for the restaurants in
the database (350 comparisons over three periods, 3 not runnable: a restaurant with no owner), inside a
transaction that was rolled back.

## Limits
**The pages of a restaurant with a year of data are still slow on the free database.** Timed in a browser after this
change, one page at a time: Stock 3–18 s (one error), Branches 5–11 s, Benchmarks 3–12 s, Food safety 3–9 s, Home
2–6 s, Sales 1–2 s. The same call takes 0.3 s when repeated and 2.7–3.7 s after about half a minute unused, with no
disk reads, and four at once take three times as long each: the pattern of a server short of memory and processor.
More SQL work cannot cure that. No physical printer was available, so the paper size is proven with print-to-PDF only.
