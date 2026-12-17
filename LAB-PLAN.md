# Sports Hub lab plan (branch lab/nightly — never live)

## Rules (short)
- Lab measurement, not a bet. Grades and display only.
- Only lab/nightly. No main, no PR, no deploy, no Supabase writes, no workflow edits.
- Official model versions only (nfl-football-v1, v239 CFB/MLB, nba-v1, CBB official), one pick per game per market (earliest capture).
- n beside every number; nothing called real under n = 30.
- (Superseded 17 Dec by Jack's operating update below: no one-change limit.) Each change is still kept only if all tests pass and the score does not drop.
- JACK, 17 Dec 2026 — operating update ("aggressive experiments, disciplined validation, selective releases"):
  - Budget: aim ~$3, up to $5 when the night's work justifies it.
  - No one-change limit. Run several independent experiments a night; each is measured, kept or reverted on its own.
  - Each night advances as many of these four as budget allows: (1) Model intelligence: alternative weights, calibration, new predictive factors, each its own hypothesis; (2) Analytics and visuals: upgrade the app's existing probability-accuracy tables and model-gap breakdowns into interactive comparisons (confidence bands, history, model vs market); (3) Data integrity: auto-investigate suspicious odds (e.g. backlog 5), missing data, stale feeds, scoring failures; (4) Competition: keep a leaderboard (lab/leaderboard.json + an app view on lab/nightly) of experimental models vs the current model vs the no-vig market on held-out games only.
  - At least one app-visible improvement each night stays the goal.
  - Validation stays strict: held-out only, n shown, nothing called real under n = 30. NEVER label anything a "profitable edge" from a historical bucket; build the visualisation, and require independent validation on later unseen games first. The market beating the model on the tested sample does not prove the model can't beat it, and nothing has shown profitability.
  - Scope: sports intelligence. Jack's separate GPT Sports Hub task owns general design/engineering; don't duplicate it.
  - Lab before production and Jack's "ship it" before anything goes live: unchanged.
- STEP 0 FIX (17 Dec): the claude-artifacts db tool is not available in this environment, but ArtifactData is. Read the score rows with ArtifactData get, url https://claude.ai/artifact/1rWeHSBKA2BJ1kiesa81sQ (Task storage), collection "os", doc_id "labscore-sportshub-daily" → data.rows[{date,row}]. The lab runs after midnight ET, so copy any row whose date is not yet under "== Sports Hub ==" (newest on top), not only today's date.
- JACK, 17 Dec 2026 (live chat): EVERY run must ship an app-visible change on lab/nightly — a measurement alone does not count as the night's step (measure first, then put the result on screen). A pure-measurement night counts as "no kept change".
- JACK, 17 Dec 2026: every run updates the EXISTING pinned "Sports Hub LAB" artifact so he can test: https://claude.ai/artifact/8JeboM9Bws5FK3MCy8FmA5 (NOT the duplicate GZyFiUkx22paRzbvbtFW3x I published by mistake). It runs offline: lab-shim.js + lab-data/ (ESPN snapshot "Dec 3 2026", lab-data/sample-data.json for Supabase rows) + its own index.html and badge. Its app files are an older build (no CLV_SPORTS). Before republishing: read it (`action: read`), keep index.html/lab-shim/lab-meta/lab-data, swap in lab/nightly's app files as ONE consistent set (not single files into the old build), then check in Playwright that it renders with no page errors at the four sizes. If tonight's change needs data the snapshot lacks (e.g. CLV needs betting_quote_snapshots), add that data under lab-data/ and the shim route, or say in REPORT.md it can't be tested there. Put the link and what to tap in lab/REPORT.md.

## Held-out split (written once, 17 Dec 2026 — do not re-pick)
- Fit / explore: games starting before 2026-12-01 00:00 UTC.
- Held-out: games starting on or after 2026-12-01 00:00 UTC. Never tune on these.

## Scorecard
| date | main SHA | daily score row | CLV-valued settled picks (NFL/CFB/NBA, all mkts) | spread+total CLV coverage | notes |
|---|---|---|---|---|---|
| 2026-12-17 before | 05ce901 | none (Step 0 tool missing) | 626 of 2221 (28.2%) | 626 of 1451 (43.1%) | app CLV = NFL+CFB spread/total only |
| 2026-12-17 after | 05ce901 | none | 1176 of 2221 (52.9%) | 1176 of 1451 (81.0%) | +NBA spread/total (kept) |
| 2026-12-17 run 2 | 05ce901 | none (Step 0 tool missing) | 1176 of 2221 (unchanged) | 81.0% (unchanged) | held-out ML log loss NBA model .690 / market .656 / blend .657 (n=100); NFL .644 / .594 / .594 (n=28) |

## Best build so far
- 2026-12-17: Performance → Closing line value covers NBA spreads/totals (CLV_SPORTS).
- 2026-12-17 run 2: lab/calibration_contest.py — moneyline calibration bands + held-out model vs no-vig market vs blend (measurement only).

## Backlog (ranked)
1. Moneyline CLV (no-vig implied prob, picked side, pick vs last pregame quote). Data supports it: NFL 139 of 150, CFB 125 of 227 valued. NBA only 15 of 393 because nba-v1 snapshots lack hML/aML — needs pick-time price from `price` column instead. lastPregameQuotes must also select moneyline + prices.
2. CBB/MLB closing quotes: 0 rows in betting_quote_snapshots. Proposal in lab/proposals/cbb-mlb-closing-quotes.md — WAITING ON JACK.
3. DONE (run 2) as a measurement: the no-vig market beats the model on held-out moneylines; the fitted blend weight on the model is 0.00 (NFL) / 0.05 (NBA), i.e. blending adds nothing. Re-run as held-out grows (CBB has 47 held-out priced but 0 fit-period games, so no blend weight yet; MLB 0 held-out; CFB 4).
4. Edge visual (app-visible): ROI and win rate by model-vs-market gap bucket, fit vs held-out side by side, labelled "not validated". No "profitable edge" label until later unseen games confirm a bucket.
6. Leaderboard: model / market / blend / calibrated-model (e.g. NBA shrink toward 50% above 65%) on held-out log loss + Brier, as an app view.
7. NBA calibration: 65-70% band wins 54.7% (n=53) — test a recalibration on fit games, score on held-out.
5. Data-quality lead (unconfirmed): 3 same-day pairs of different NBA held-out games share an identical price and no-vig prob (-970/0.870272 on 12-17, -253 on 12-15, -569 on 12-03). Could be coincidence or a price fill reused across events. Check the pairs' snapshot quotes before trusting NBA prices.

## Nights without a kept change: 0 (run 2 kept a measurement, no app change)

## Log (newest first)
- 2026-12-17 (live with Jack): Step 0 fixed via ArtifactData; copied the 2026-12-16 and 2026-12-13 Sports Hub rows into LAB daily scores (section was empty). Operating update recorded above. Note: the routine prompt itself still says "one measured change" and "$2/$3" — only Jack can edit it.
- 2026-12-17 (live with Jack): rules added above (app change every night + lab artifact). Published a duplicate artifact (GZyFiUkx22paRzbvbtFW3x) by mistake; Jack pointed to the existing Sports Hub LAB (8JeboM9Bws5FK3MCy8FmA5, Dec 3 snapshot, updated Dec 11). Nightly now targets that one; it was NOT updated tonight because swapping only two files into its older build risks breaking it.
- 2026-12-17 run 2 (manual; main 05ce901, unchanged since run 1). Step 0: claude-artifacts db tool still unavailable (2 ToolSearch tries) → no score row. 493/493 tests before and after. Built lab/calibration_contest.py + lab/test_calibration_contest.py (results lab/results/2026-12-17-calibration.json). Held-out moneyline (lab measurement, not a bet): NBA model log loss .690 / Brier .244 vs market .656 / .232, blend .657 (n=100); NFL model .644 / .227 vs market .594 / .205 (n=28, thin). Fit-period blend weight on the model: NFL 0.00, NBA 0.05. Calibration bands (all games): NBA 65-70% band wins 54.7% (n=53), 70-80% wins 66.7% (n=99) → overconfident above 65%; NFL 55-60% wins 40.7% (n=27). Decision: KEPT as measurement only; do NOT ship a blend (the market alone wins). No UI change, so no browser run needed. Next test: edge gate (backlog 4).
- 2026-12-17 (first run; main 05ce901). Step 0: claude-artifacts db tool not available (ToolSearch twice) → no score row copied. Branch lab/nightly did not exist → created from main. Baseline 492/492 tests. Measured CLV reach from Supabase (lab/clv_measure.py, results lab/results/2026-12-17-clv.json): last pregame quotes exist for NFL/CFB/NBA, none for CBB/MLB. CLV (lab measurement, n): NBA spread +0.32 pts avg (n=275, beat 130 / worse 79), NBA total +0.04 (n=275), NFL spread +0.15 (n=144), CFB spread +0.30 (n=174), NFL total -0.15 (n=143), CFB total -0.28 (n=165); moneyline no-vig: NFL +0.40 prob pts (n=139), CFB -0.29 (n=125). Change: extended app CLV to NBA → KEPT. 493/493 tests; duo-posture-browser pass; lab/clv-ui-check.cjs PASS at 320x690, 466x677, 960x676, 1280x800, 390x844 (0 page errors, no overflow). Next test: moneyline CLV (backlog 1).
