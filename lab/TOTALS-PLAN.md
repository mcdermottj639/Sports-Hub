# Football totals: test plan (written before any new model was fitted)

Lab measurement, not a bet. Branch `claude/football-totals`. Written Wed Dec 23 2026, ET.
The git commit that adds this file comes before any rebuilt model is fitted and before any
sealed number is opened. Later edits go under "Changes after the plan" and nowhere else.

## The question

The official total (over/under) picks lose in both sports. Why, can the projection be
rebuilt to do better, and is it good enough to pick sides against the betting line?

The betting line is the bar every time, for error (how far the projected total lands from
the final) and for win rate (52.4% breaks even at −110).

## What was already seen when this was written

- The records in the task: NFL 68–91, college 73–104, PPP challenger 67–74, with average
  projections, lines and finals, through Dec 22. Subtracting the fit-window records below
  gives the official models' records since Dec 1 (NFL 18–27, college 6–4). No other number
  about a game since Dec 1 has been computed.
- Official picks on games before Dec 1 2026, in detail (NFL 50–64, college 67–100).
- The two official formulas replayed on seasons through 2024 against the line (NFL n=4,612,
  college n=11,789). Both come out at 50–51%.
- Integrity checks on all saved rows (side, line, price, grade, final score, timing). These
  count errors; they do not score the model.
- Season 2025 has not been summarised in any way. The docs publish the official NFL
  engine's 2025 error (10.59 points), which is the one 2025 number known.

## Splits (time order, never shuffled)

| | NFL | College (FBS v FBS) |
|---|---|---|
| Warm-up only | 2006–2009 | 2005–2011 |
| Fit | 2010–2021 | 2012–2021 |
| Choose | 2022–2024 | 2022–2024 |
| Test 1, opened once | season 2025 | season 2025 |
| Test 2, opened once | 2026 games before Dec 1 (UTC) | 2026 games before Dec 1 (UTC) |
| Test 3, opened once (the lab's fixed held-out window) | 2026 games from Dec 1 (UTC) | same |

Test 2 is unseen for every rebuilt model, but the official picks in it were already
examined, so it counts as weaker evidence than Tests 1 and 3. After choosing, weights are
refitted on fit + choose seasons with the chosen settings, frozen, committed, and only then
are the tests opened, all in one run.

## Information allowed

Only what was known before kickoff. Team numbers use games that ended before the cutoff.
The main cutoff is five days before kickoff, because the app freezes most picks 5 to 9 days
early. The past NFL line (nflverse) and the past college closing line are near-kickoff
lines, a harder bar than the early line the app saw. College also has opening lines, the
closest match to the app's timing; both are reported.

Observed wind and temperature are what happened at kickoff, not a forecast. They may only be
used in a clearly marked "what if we had weather" entrant, never in the deployable one. The
app saves a temperature but has never received wind (0 of 174 NFL rows).

## Hypotheses about the cause

- C1 Plumbing: wrong side, line, price, grade, score, duplicate, stale history, late capture.
- C2 No information: the gap between model and line says nothing about the result
  (slope of final − line on model − line is not above zero).
- C3 Bad luck on top of C2: a 50% picker lands this low by chance. Judged with the replays,
  counting how many league × market records the app tracks.
- C4 Lean: the projection sits too low or too high overall, so picks pile up on one side.
- C5 Timing: picks frozen early miss later news, so the line moves away from them.

## Entrants

1. **Line**: the betting line itself. The bar.
2. **Official**: the live formula, unchanged. NFL also: the PPP challenger.
3. **Rebuilt, no line used**: ridge regression on pregame team numbers.
   - NFL family A: the live engine's eight sum inputs (pass, rush, quarterback, accuracy,
     sacks, success, explosive, pace). B: A + league scoring level + opponent-adjusted
     points + PPP. C: B + indoor stadium, neutral site, division game, both teams on short
     rest, playoffs, first four weeks. D (what-if only): C + observed wind and temperature.
   - College family A: opponent-adjusted points. B: A + opponent-adjusted yards per play,
     expected points per play, plays per game + league scoring level. C: B + neutral,
     conference game, postseason, first four weeks.
   - Penalties tried: 30, 100, 300, 1000, 3000.
   - Team ratings: ridge with prior weight 3, 6 or 12 games, carry-over from last season
     0.4 or 0.7, recency half-life none or 45 days. Picked on the fit seasons only.
4. **Line-anchored**: line + a small fitted correction from (rebuilt − line), how far the
   line sits from the league average, and the family C situations. Penalties 100, 300, 1000,
   3000, 10000, plus "gap only" and "no correction at all". Winner on the choose seasons by
   squared error; if it does not beat "no correction" by at least 0.02 points of RMSE, "no
   correction" wins, which means the line is the best projection we have.

Because the line behaves like a middle value and an average is pulled up by high-scoring
games, sides are picked from the projected middle value (projection plus the median error on
the fit seasons), not the average.

## Pick rules allowed

For each sport, at most one rule goes to the tests. Options: pick when the projection
differs from the line by at least 0, 1, 2, 3 or 4 points, for the rebuilt or the
line-anchored model. A rule qualifies only if, on the choose seasons, it has 100+ graded
picks, wins at least 52.4%, and the low end of its 95% range is above 50%. If none
qualifies, the answer is **no pick rule: show the projection only**, and the tests report
win rates for information.

Single-factor signals, checked on the fit seasons first. A signal goes on only if it has
100+ games and |t| ≥ 2.5 on the fit seasons, then wins 52.4%+ in the same direction on the
choose seasons: wind of 15 mph or more (under), 25°F or colder (under), division game,
playoffs, both teams on short rest, first four weeks, very high and very low lines (outer
tenths), college conference and postseason games, and **taking the opposite side of the
official pick**.

## Scores and ranges

- Main: average miss in points (MAE), entrant minus line and entrant minus official, on the
  same games. Also RMSE and bias.
- Win rate against the line with a Wilson 95% range. Pushes are left out of the rate.
- Ranges on error differences: 4,000 bootstrap resamples of whole weeks, so games in one
  week count as related.
- 2026 only: closing line value, the points the line moved toward the pick.
- n beside every number. Under 30 graded picks a number is "not shown yet".

## What counts as better

- **Better projection**: lower MAE than the official model on Tests 1–3 pooled, with the
  whole 95% range below zero.
- **Beats the line**: lower MAE than the line on Tests 1–3 pooled, whole 95% range below zero.
- **Good enough to pick sides**: a qualifying rule wins 52.4%+ on Test 1 with the low end
  above 50%, is at 50%+ on Test 2 and Test 3, and its 2026 closing line value is not
  negative. Anything less means no picks.
- A tie or a near miss is reported as no improvement.

## Guards

Check for games counted twice, a target game inside its own inputs, home/away flips, neutral
sites, overtime points (they count in both the line's grading and the final), pushes, and
lines outside 25–100. The JavaScript challenger must match the Python fit to 0.05 points.

## Sources

nflverse/nfldata `games.csv` (lines, results, roof, weather; no licence file in that repo);
nflverse/nflverse-data play-by-play (CC BY 4.0); sportsdataverse/cfbfastR-data schedules and
lines (CC BY 4.0); sportsdataverse/sportsdataverse-data team game logs and ESPN lines
(CC BY 4.0, which says it does not cover betting lines). Raw files stay out of this repo;
only totals and averages are committed. The app's own saved picks and quotes: Supabase,
read only.

## Changes after the plan

None yet.
