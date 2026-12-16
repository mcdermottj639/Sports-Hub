# NBA home-win comparison

This offline pilot compares one Elo challenger with Sports Hub’s actual saved probabilities. It has no app imports, production writes or scheduled jobs. The Dec 16 scope and design were recorded in the Sports Hub handoff at 09:07:33 ET before scoring. The code commit precedes the results.

## Design

- Source at main 33b36c224c6d534466c617f101df3290118bd5b4. The [NBA engine](../../supabase/functions/_shared/nba-model.js) returns a home probability. The [collector](../../supabase/functions/sports-hub-ai/index.ts) saves the selected side’s probability in public.ai_predictions and grades that row with the final scores. Use only nba-v1 moneyline, engine scheduled-nba-v1, researchOnly false. Convert away selections to 1 − p. No odds, live-model reconstruction, labSample rows or win filters. Active collector sports-hub-ai v40 observed Dec 16. The row's engine tag identifies its forecast, not a historical deployment audit.
- Universe is saved events, not every league fixture. ET slates Oct 20–Nov 15, 2026 warm up the ratings. Nov 16–Dec 15 is historical walk-forward. Dec 16–27 is a separate fixed-rule forward holdout. Do not retune after either window. Report all eligible forward pairs and the subset committed before tip separately. Do not describe an uncommitted replay as a pregame publication.
- Require a single official valid capture per event. Duplicate IDs stop the run. Check team order, ET date, capture ≤ creation < scheduled start, selected side and probability. Use the same row for the outcome. Require non-tied finals consistent with win/loss, graded after tip, with last update and grade by the cutoff. Pending or invalid outcomes contribute no loss. This relies on the collector's recorded start and immutable first forecast, not an independent actual-tip feed.
- At each capture replay earlier ET slates by start then row ID, including only finals whose grade and last update strictly precede capture. This conservative cutoff may drop corrections. Elo starts every team at 1500. For home minus away rating D, p = 1 / (1 + 10^(-(D + H)/400)), H = 65 or 0 at neutral venues. Add 20 × (home win − p) to home and subtract it from away. No team features beyond prior results and site. Previously settled games may inform later dates, including within the forward window.
- Primary loss is the game-weighted mean of (home probability − home win indicator)². Difference is Elo minus live, so negative favors Elo. Resample paired ET days with replacement 10,000 times, preserving games per day and dividing by resampled game count. Fixed seed 20261216, percentile 95% interval, null below two days. This describes day-to-day variation and does not account for all cross-day dependence or retraining uncertainty.

## Reproduce privately

Use Node 22+ and a read-only SQL session on the Sports Hub project. From this directory, run extract.sql and save just the game arrays, one JSON array per line, outside the checkout. With an existing authorized psql session, use unaligned tuples-only output (-XAt). A connector can page the same SELECT by id, checking counts and uniqueness. Do not commit input, credentials, database logs or game-level outputs.

```sh
node --test compare.test.mjs
node compare.mjs "$PRIVATE_NDJSON" "$UTC_CUTOFF" 
# At later checkpoints pass the last saved report as the third argument
node compare.mjs "$PRIVATE_NDJSON" "$NEW_UTC_CUTOFF" "$PREVIOUS_REPORT"
```

Use the exact asOf value in the corresponding report. Preserve earlier reports unchanged. The CLI emits aggregate scores and SHA-256 digests only. The first run commits all saved future holdout games still before tip. Later runs recompute each prior batch, fail on drift, and add only newly eligible uncommitted future games. A batch binds ordered identity, timestamps, teams, neutral status and both probabilities rounded to eight decimal places. Git publication time must also precede tip to count as a public precommitment. No result fields enter the lock. The historical digest also binds the outcome. Later source corrections can prevent exact replay. Investigate differences without replacing the earlier lock.

Tests use synthetic fixtures. Independent review of the exact code, source semantics, counts, commitments and results belongs to regular Claude. This experiment does not authorize a live change.
