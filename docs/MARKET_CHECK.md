# Market Check: the rules a model must pass before the app says "Edge"

Rules version **market-check-v1**, locked Fri Dec 18 2026, 5:58 PM ET, before any
forward game. These rules are locked. A later change becomes **market-check-v2** with
its own lock time and a fresh forward window; v1 results stay as they are.

Lab measurement, not a bet. Nothing here places, sizes or suggests a bet.

## Why it exists

The app has called model picks "Edge" whenever the model disagreed with the
sportsbook by enough. The record says disagreement alone is not an edge: football
totals carried Edge or Best tiers on every saved pick and lost heavily. The question
that matters is not "who wins" but "did the sportsbook misprice this", and the cleanest
early sign of that is beating the later line (closing line value, CLV).

## What is measured

Units: every league × market (NFL, CFB, NBA, CBB, MLB × moneyline, spread, total). All
five leagues are scored the same way, every night.

Picks: the official model version per league (`nfl-football-v1`, `nba-v1`, `cbb-v1`,
`v239` for CFB and MLB), one pick per game per market (earliest capture), saved before
the start. Research cohorts, challengers and voids are excluded.

Closing quote: the last DraftKings quote saved in `betting_quote_snapshots` before the
start, for the same event and market. It counts only if it was saved within **180
minutes** of the start. These are "last saved quotes", not certified closing lines.

Per pick:

| Measure | Spread | Total | Moneyline |
|---|---|---|---|
| CLV | pick number minus closing number, bettor's seat, points | same, over wants the total to rise, under to fall | closing no-vig chance of the picked side minus the no-vig chance at the saved price, points of probability |
| Baseline side | the underdog at pick time | the over | the underdog at pick time (lower no-vig chance) |
| Disagreement | abs(projected home margin + home spread) | abs(projected total − line) | model chance − no-vig chance at the saved price |

**Same-mix baseline (the key comparison).** For each unit, the average CLV of the
baseline side across the same games is B. A strategy that picks the baseline side as
often as the model does, but at random, expects `share × B − (1 − share) × B`. Each
pick's **excess CLV** is its CLV minus B (when it took the baseline side) or minus −B
(when it took the other side). Comparing the model to "always take the underdog" is
only fair when the model always takes the underdog; this baseline removes the
underdog-or-over lean so only selection skill is left.

**Expected return from CLV.** Spreads and totals: the closing no-vig chance of the
picked side, plus CLV × the normal density at zero, using the standard deviation of
(result − line) across that league's saved games. Then expected return = chance ×
decimal price − 1. Moneyline: closing no-vig chance × decimal price − 1.

**Realized return.** 1 unit per priced pick at the saved price; win pays the price,
loss −1, push 0; pushes stay in the denominator.

Uncertainty: mean ± 1.96 standard errors (sample standard deviation / √n).

Gate inputs are computed over forward picks that have a usable closing quote (CLV needs
no final score). Realized return uses the settled, priced picks among them. The
standard deviation of (result − line) uses every settled official pick in the unit and
is not shown under 30 games.

Disagreement buckets (context only, never part of the gate): spreads split at 2 points
(NFL) or 3 points (CFB, NBA, CBB); totals at 4 points; moneylines by whether the saved
pick carried a tier (Lean, Edge, Best or Alert).

## Forward window

Only games that **start at or after 2026-12-19 00:00 ET (05:00 UTC)** count toward the
gate. No closing line or result for those games existed when these rules were written.
Everything earlier is history: shown for context, marked "looked at after the fact",
and never used to promote a unit.

## Status ladder

Every league × market carries one status: **Edge**, **Watch**, **Forecast** or **Pass**.

**1. Starting status, from history, frozen in `data/market-check-lock.json`.**

| History (games before the lock) | Tier | Starts at |
|---|---|---|
| 100+ picks with a closing quote, mean CLV > 0 and the lower bound of excess CLV > 0 | lead | Watch |
| 100+ decided picks and the upper bound of the win rate under 50%, or 100+ picks with a closing quote and the upper bound of excess CLV under 0 | losing | Pass |
| anything else | none | Forecast |

History can never produce Edge. It was looked at after the fact, across many units.

**2. Forward picks take over** once a unit has 50 forward picks with a closing quote
(100 if it started at Pass). From then on the forward table alone decides, n = forward
picks with a closing quote:

| Status | Rule |
|---|---|
| **Edge** | n ≥ 150, lower bound of CLV > 0, lower bound of excess CLV > 0, mean expected return > 0, realized return ≥ 0, and the latest 100 picks' mean excess CLV > 0 |
| **Pass** | n ≥ 100 and the upper bound of CLV < 0 or of excess CLV < 0; or 100+ decided forward picks with the upper bound of the win rate under 50% |
| **Watch** | n ≥ 50, mean CLV > 0 and mean excess CLV > 0 |
| **Forecast** | everything else |

A unit that fails its rule on a later run moves by the same table. No manual promotion.

**3. No closing data** (CBB and MLB today): none of the unit's picks has a usable closing
quote, so only the win-rate Pass rule can apply. The unit stays at Forecast or Pass and
cannot reach Watch or Edge until closing quotes are saved.

What the app may show: the word **Edge** only for a pick in a unit whose status is
Edge. A Watch unit may say Watch. A Pass unit shows no pick label at all. Everything
else shows the forecast with no betting label.

## Starting point at the lock (Dec 18 2026, 5:58 PM ET)

| Unit | History | Starts at |
|---|---|---|
| NBA spreads | 281 picks with a closing quote, CLV +0.30 points, +0.30 over the same-mix baseline (lower bound +0.07) | Watch |
| NFL totals | 60–84, 41.7%, upper bound 49.7% | Pass |
| College football totals | 69–102, 40.4%, upper bound 47.7% | Pass |
| every other unit | no lead and no losing record by the rules above | Forecast |

Nine units with closing data were examined to find one lead, so NBA spreads is a lead
to test, not evidence. Even if it holds, +0.30 points is about one extra cover per 100
picks: expected return at the saved prices was −3.0%, against −4.5% for no skill.

## Known limits

- CBB and MLB have no saved closing quotes, so they show "No closing data" until the
  quote collector covers them (proposal: `lab/proposals/cbb-mlb-closing-quotes.md`).
- One sportsbook only (DraftKings via ESPN). Price shopping across books is not
  measured yet.
- NBA picks are saved about a day before tip and NBA quotes only within three hours
  of tip, so NBA CLV covers the final day of line movement.
- Positive CLV can still lose money at standard prices: about +0.3 points on an NBA
  spread is roughly one extra cover per 100 picks.

## Files

- `market-check-core.js`: the calculations (browser and Node), tested by
  `tests/market-check.test.js`.
- `scripts/market-check.mjs`: reads Supabase with the public read-only key, writes
  `data/market-check.json` and keeps closing quotes in `data/market-check-close.json`.
- `data/market-check-lock.json`: the frozen starting tiers. Never regenerated.
- `market-check.html`, `market-check.js`, `market-check.css`: the page.

## Updates since the lock

The rules above are unchanged. These are facts and tooling added afterwards.

- Dec 18 2026, 6:37 PM ET: the collector began saving DraftKings quotes for college
  basketball inside three hours of the start (MLB uses the same path in season). Jack
  approved it; `sports-hub-ai` is pinned to main `99b23a1`. CBB and MLB units now fall
  under the same forward gate as every other unit once their games have closing quotes.
  The page reads no number from fewer than 30 picks with a closing line.
- `data/market-check.json` keeps every label change since the lock in `changes`
  (unit, from, to, date), and `coverage`: games started in the last 3 days and how many
  have a closing quote. A league with 6 or more such games and under 60% saved is listed
  in `gaps`; `scripts/market-check.mjs` prints a line starting `PROBLEM:` the first run
  it appears (`STILL:` after that), and the page says the league is not being checked.
- `scripts/market-check-preview.mjs <out-dir>` builds a self-contained copy of the page
  (numbers written into the page) for Jack's private preview link.
- Daily refresh: `.github/workflows/market-check-data.yml` on main, 11:23 UTC. It commits only
  the two data files. The Claude task that refreshed `lab/nightly` at 6:23 AM ET was turned off
  on Dec 23 2026 (Jack), so the lab gets new numbers when it merges main. The private preview
  page is no longer updated. The app has the same page.
- Dec 18 2026, 11:05 PM ET (lab, not live): the app's pick displays now read these
  statuses through one shared source, `market-check-status.js`. It loads
  `data/market-check.json`, accepts it only when the schema and rules version match and
  the snapshot is under 48 hours old, and answers `status(league, market)`. Nothing is
  calculated from a model gap. Wired so far: the ticker's Model picks (Edge and Watch
  lead and carry a badge, Pass picks are not listed), Today's game rows (chips, points
  badge, the count strip and its "Marked only" filter; a Pass market reads "off"), the
  Home board card badge and bottom-bar count ("model gap", never "edge"), and a
  Market Check table at the top of Models → Performance. A missing, stale or invalid
  snapshot marks nothing. A league listed in `gaps` cannot hold Edge or Watch. Saved
  tiers, picks, grades and thresholds are unchanged and still feed the by-tier record.
  Not wired yet: the Models board section headings and league slate cards (still grouped
  by saved gap size), game reports, and the duo Today hub. Tests:
  `tests/market-check-status.test.js`, `lab/market-status-ui-check.cjs`.
- Dec 23 2026 (v398, live): the wiring above ships on main after Jack said "Ship it"
  on Dec 19 and approved the push again on Dec 23. `.github/workflows/market-check-data.yml`
  reruns the script on main daily at 11:23 UTC (6:23 AM ET in winter), tests the new
  snapshot and commits only the two data files. The locked starting tiers are the same
  file as on lab/nightly.
- v401: NFL and college totals show a projection beside the line and no side, whatever
  their label here. That is a fixed list, `projectionOnly` in `market-check-status.js`,
  separate from the statuses. `market-check.js` repeats it because the page loads alone;
  `tests/football-totals-projection.test.js` keeps the two equal. The rules, the labels
  and the scored record do not change.
- v402: the page's Upcoming games list leaves out a game saved before both teams were known
  ("TBD", "CLE/CHW"). Display only: `market-check.js` repeats the name rule of
  `known-teams.js`, and `tests/known-teams.test.js` keeps the two equal.
