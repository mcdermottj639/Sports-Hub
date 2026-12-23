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

All made on Dec 23 2026 before season 2025 or any rebuilt-model number for 2026 was opened.

1. **Cutoffs match the app.** NFL inputs stop at Tuesday 12:00 UTC before the game, college
   at Sunday 10:00 UTC. That is when the app freezes most picks. "Five days before" would
   have dropped Sunday's game from a Thursday pick, which the app does see.
2. **College 2026 covers all FBS games, not only ranked ones.** ESPN's per-game total equals
   the app's last pregame quote in 79% of ranked games (0.28 points apart on average).
   Order of use: the app's last quote inside three hours, else ESPN's number. ESPN writes
   55.5 when it has no line, so its 55.5 rows are dropped unless the app has a quote.
3. **Early lines got their own check.** The plan had college openers only. An archive of NFL
   opening totals for 2011–2021 was found (no licence stated, used locally, not committed).
   It sits inside the NFL fit seasons, so it was split in time: fit 2011–2018, choose
   2019–2021. There are no NFL openers for 2022–2025; the 2026 early line is the one the app
   saved.
4. **What the fit and choose seasons said.**

   | | NFL | College |
   |---|---|---|
   | Rebuilt family and penalty | C, 1000 | C, 1000 |
   | Average miss on 2022–2024: line / official / rebuilt | 10.11 / 10.48 / 10.38 (n=854) | 12.50 / 12.95 / 12.82 (n=2,324) |
   | Weight on "rebuilt minus closing line" | +0.003 | +0.10 |
   | Weight on "rebuilt minus early line" | +0.32 (2011–2018) | +0.35 (2012–2021) |
   | Pick rules that qualify against the closing line | none | gap 1, 2 or 3+ (53–54%), leaning over 68–72% |
   | Pick rules that qualify against the early line | none (best 53.5%, low end 49.8%, n=724) | several |

5. **Which college rule goes to the test.** The plan did not say how to choose among several
   that qualify. The first idea was the highest low end of the 95% range on the choose
   seasons, which gave "line-anchored, correction of 1 point or more" (55.2%, n=875). A
   walk-forward (each season 2015–2024 predicted only from earlier seasons, against early
   lines) then showed that rule is 91% unders, a lean more than a skill. So the choice is the
   highest low end in the walk-forward: **pick when the rebuilt middle value is 4 or more
   points from the early line.**

   | College, walk-forward, early lines | Record | Win rate (95% range) | Line later moved toward the pick |
   |---|---|---|---|
   | Rebuilt, 4+ points apart (goes to the test) | 827–642 | 56.3% (53.7–58.8%) | +1.24 |
   | Rebuilt, 3+ | 1,261–1,030 | 55.0% (53.0–57.1%) | +1.04 |
   | Rebuilt, every game | 3,412–3,092 | 52.5% (51.2–53.7%) | +0.56 |
   | Line-anchored, 1+ | 1,513–1,289 | 54.0% (52.1–55.8%) | +0.91 |
   | Always under | 3,371–3,133 | 51.8% (50.6–53.0%) | +0.34 |
   | Official formula, every game | 3,304–3,159 | 51.1% (49.9–52.3%) | +0.12 |

6. **No NFL rule goes to the test.** On its choose seasons (2019–2021) no rule had a low end
   above 50%. The longer walk-forward (2014–2021) looks better, 3+ points apart 279–228,
   55.0% (50.7–59.3%), but recent seasons are weak and there are no openers to check
   2022–2025. NFL win rates against the 2026 early lines are reported for information, as a
   lead to follow, not as a pass.
7. **Single signals.** None passed. Wind of 15+ mph went under 54.3% on the fit seasons
   (n=291, t=1.6). Taking the opposite side of the official NFL pick won 48.8% (n=3,154) and
   49.7% (n=839). Extra looks beyond the plan's list, also not used: wind 10–14 mph, indoor
   games, neutral sites, college results by bookmaker, with and without expected points.
8. **Rehearsal.** The test code was run on seasons 2021 and 2024 with weights fitted through
   2020. That caught a naming bug (the early line overwrote the "first four weeks" flag).
9. The college schedule archive has no bowl games for 2020–2023, so bowls are thin in the
   choose seasons.

## Result (sealed games opened once, Dec 23 2026, 2:23 PM ET)

Weights were frozen in commit `82e3096`; the test ran after `46eadc8`. Full numbers:
`lab/results/2026-12-23-football-totals.json`.

| Average miss, points | n | Line | Official | Rebuilt | Rebuilt − official (95% range) | Rebuilt − line (95% range) |
|---|---|---|---|---|---|---|
| NFL 2025 | 285 | 10.42 | 10.61 | 10.45 | −0.16 (−0.30 to −0.04) | +0.02 (−0.20 to +0.25) |
| NFL 2026 before Dec 1 | 178 | 10.43 | 11.30 | 11.12 | −0.18 (−0.40 to +0.05) | +0.68 (+0.39 to +1.03) |
| NFL 2026 from Dec 1 | 46 | 10.22 | 11.60 | 11.13 | −0.47 (−1.06 to +0.05) | +0.91 (+0.49 to +1.29) |
| **NFL, all three** | 509 | 10.41 | 10.94 | 10.74 | **−0.20 (−0.32 to −0.07)** | **+0.33 (+0.12 to +0.54)** |
| College 2025 | 807 | 12.52 | 12.79 | 12.76 | −0.03 (−0.31 to +0.23) | +0.24 (−0.01 to +0.52) |
| College 2026 before Dec 1 | 720 | 12.17 | 12.61 | 12.71 | +0.10 (−0.23 to +0.46) | +0.55 (+0.26 to +0.82) |
| College 2026 from Dec 1 | 24 | not shown yet (under 30) | | | | |
| **College, all three** | 1,551 | 12.35 | 12.67 | 12.69 | +0.02 (−0.19 to +0.23) | **+0.34 (+0.13 to +0.54)** |

Judged by the rules above:

- **Better projection than the official model:** NFL yes, by 0.20 points. College no.
- **Beats the line:** no, in either sport.
- **Good enough to pick sides:** no. The one college rule went 74–57 on 2025 (56.5%, range
  47.9–64.7%, low end not above 50%), then 11–24 on the app's own early lines before Dec 1.
  All three tests together: 88–81, 52.1% (44.6–59.5%).
- **The early-line lead did not carry over.** In 2026 the line moved 0.2 points against the
  rule's picks on average (n=30), after moving 1.2 points toward them in 2015–2024.

After the test, for explanation only: 78% of official NFL sides and 65% of college sides are
simply "under when the line is above average, over when it is below" (2008–2025). That rule
wins 50.4% (n=4,838) and 50.8% (n=11,876). This season the official college formula went
294–274 on the 568 games the app did not save and 72–103 on the ones it did.

The JavaScript challenger matches the Python fit to 0.0000 points on all 224 NFL games of
2026 with the same history. With the app's three-season file, two week 1 games differ by up
to 0.06, just over the 0.05 limit set above; every other game is inside it. After the run,
empty records in the results file were changed from `NaN` to `null` so it is valid JSON; no
number changed.
