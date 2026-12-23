# Proposal (not applied): football totals show a projection, not an over or under

Waiting on Jack. Lab measurement, not a bet.

**Why.** No total model here beats the betting line, for the NFL or college. Details:
`lab/TOTALS-PLAN.md` (written first) and `lab/results/2026-12-23-football-totals.json`.

| Average miss on unseen games, points | NFL (n=509) | College (n=1,551) |
|---|---|---|
| Betting line | 10.41 | 12.35 |
| Today's model | 10.94 | 12.67 |
| Rebuilt model | 10.74 | 12.69 |

Over 2008–2025 today's formulas pick the right side 50.9% of the time in the NFL (n=4,791)
and 49.8% in college (n=11,876). Break-even is 52.4%. Taking the opposite side would not have
worked either.

**What shipping would change**

1. `totalRead` in `app.js` returns the projected total and the line for NFL and college
   football, with no side. Those totals stop counting as qualifying picks, so they leave the
   Models board, Home and the bottom-bar count.
2. The places that print the side show "Model 46.1 · line 44.5" instead: the game report's
   Total card and pill, the pick header, the compact market cells, Today's game rows
   (`desk-core.js`), and the foldable's hub and models tables (`duo-hub.js`, `duo-models.js`).
3. The "Football totals test" block in Models → Performance goes live as the explanation.

**What would not change**: winner and spread picks, NBA, college basketball and MLB totals,
saved rows and grades, the Market Check rules (both football totals already read Pass there),
and the collector, which keeps saving the same rows so the record can still be checked.

**Not recommended now**: swapping the rebuilt NFL number into the live engine. It is 0.20
points closer per game (95% range 0.07 to 0.32) and still 0.33 behind the line. It keeps
running in the lab as `nfl-totals-lab-v1`; the next 15 games are saved ahead of time in
`lab/results/nfl-totals-lab-v1-upcoming.json`.

**What would reopen this**: a rule that wins 52.4% or more on at least 100 new games with the
low end of its range above 50%, against the line the app actually saves.
