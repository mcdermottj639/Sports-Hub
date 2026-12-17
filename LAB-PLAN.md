# Sports Hub lab plan (branch lab/nightly — never live)

## Rules (short)
- Lab measurement, not a bet. Grades and display only.
- Only lab/nightly. No main, no PR, no deploy, no Supabase writes, no workflow edits.
- Official model versions only (nfl-football-v1, v239 CFB/MLB, nba-v1, CBB official), one pick per game per market (earliest capture).
- n beside every number; nothing called real under n = 30.
- One measured change a night; keep only if all tests pass and the score does not drop.

## Held-out split (written once, 17 Dec 2026 — do not re-pick)
- Fit / explore: games starting before 2026-12-01 00:00 UTC.
- Held-out: games starting on or after 2026-12-01 00:00 UTC. Never tune on these.

## Scorecard
| date | main SHA | daily score row | CLV-valued settled picks (NFL/CFB/NBA, all mkts) | spread+total CLV coverage | notes |
|---|---|---|---|---|---|
| 2026-12-17 before | 05ce901 | none (Step 0 tool missing) | 626 of 2221 (28.2%) | 626 of 1451 (43.1%) | app CLV = NFL+CFB spread/total only |
| 2026-12-17 after | 05ce901 | none | 1176 of 2221 (52.9%) | 1176 of 1451 (81.0%) | +NBA spread/total (kept) |

## Best build so far
- 2026-12-17: Performance → Closing line value covers NBA spreads/totals (CLV_SPORTS).

## Backlog (ranked)
1. Moneyline CLV (no-vig implied prob, picked side, pick vs last pregame quote). Data supports it: NFL 139 of 150, CFB 125 of 227 valued. NBA only 15 of 393 because nba-v1 snapshots lack hML/aML — needs pick-time price from `price` column instead. lastPregameQuotes must also select moneyline + prices.
2. CBB/MLB closing quotes: 0 rows in betting_quote_snapshots. Proposal in lab/proposals/cbb-mlb-closing-quotes.md — WAITING ON JACK.
3. Calibration bands per sport + held-out contest: model vs model blended with no-vig line (log loss, Brier) on held-out split above.
4. Show "edge" only for edge sizes that made money after the cut on held-out games.

## Nights without a kept change: 0

## Log (newest first)
- 2026-12-17 (first run; main 05ce901). Step 0: claude-artifacts db tool not available (ToolSearch twice) → no score row copied. Branch lab/nightly did not exist → created from main. Baseline 492/492 tests. Measured CLV reach from Supabase (lab/clv_measure.py, results lab/results/2026-12-17-clv.json): last pregame quotes exist for NFL/CFB/NBA, none for CBB/MLB. CLV (lab measurement, n): NBA spread +0.32 pts avg (n=275, beat 130 / worse 79), NBA total +0.04 (n=275), NFL spread +0.15 (n=144), CFB spread +0.30 (n=174), NFL total -0.15 (n=143), CFB total -0.28 (n=165); moneyline no-vig: NFL +0.40 prob pts (n=139), CFB -0.29 (n=125). Change: extended app CLV to NBA → KEPT. 493/493 tests; duo-posture-browser pass; lab/clv-ui-check.cjs PASS at 320x690, 466x677, 960x676, 1280x800, 390x844 (0 page errors, no overflow). Next test: moneyline CLV (backlog 1).
