# Proposal (not applied): close picks whose game never got a final

Lab measurement, not a bet. Waiting on Jack. Nothing here is deployed.

**What was found (27 Dec 2026, read-only).** 14 official MLB picks (v239) on 12 games that
started between Sep 22 and Oct 31 are still `pending`. No other league has one. The list is in
`lab/results/2026-12-27-ungraded.json`. Why each game has no final is unconfirmed: this lab
cannot reach ESPN. The dates fit postponed regular-season games and playoff games that were
scheduled "if necessary" and never played. One game (event 401908026, TB @ CLE) holds two
picks saved with different start times.

**Why it matters.**
- Performance lists them as "Awaiting result" and counts them as pending, two months on.
- `gradePending` in `supabase/functions/sports-hub-ai/index.ts` reads every pending row on
  each run and fetches the scoreboard for each of their dates, so their dates (12 games) are fetched
  again every half hour and can never grade: `gradeGame` returns early on a cancelled or
  postponed game and on a game that is not final.

**Smallest change.** In `gradePending`, after the scoreboard loop: for a pending row whose
`starts_at` is more than 7 days old and whose event was either absent from its date's
scoreboard or marked cancelled or postponed there, set `result` to `void`, set `graded_at`,
and add `snapshot.voidReason` ("no final recorded"). Forecast, line, price and capture time
stay as saved. A void row already counts in no record (the two NFL ties are void today).

**Guards.** Only rows older than 7 days. Only when the scoreboard fetch for that date
succeeded. Never a row whose game is live or final. One test with a cancelled game, an
absent game, a 6-day-old row and a failed fetch.

**Display half (needs `performance-ui.js`, a shared file, claim first).** Until the rows are
closed, a pending pick more than 7 days past its start should read "No result recorded"
in place of "Awaiting result".

**Lab's read.** Low risk, small gain. The 14 rows change no record. Fine to leave until MLB
resumes; worth doing before then so the pending count is honest.
