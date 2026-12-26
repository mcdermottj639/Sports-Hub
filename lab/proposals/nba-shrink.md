# Proposal (not applied): pull NBA winner chances 10% toward 50%

Lab measurement, not a bet. Waiting on Jack. Lab's own read: **wait, do not apply yet.**

**What it is.** One constant: shown chance = 50% + 0.9 × (model chance − 50%). The factor 0.9
was chosen once, on games before Dec 1 2026 (n=295 priced), and frozen on Dec 17. Picks, sides
and grades would not change; only the stated NBA winner percentage would.

**Evidence (25 Dec 2026, read-only; official nba-v1, first capture per game, winner market).**

| Window (start time, UTC) | n | Model log loss / Brier | Shrunk 0.9 | No-vig market |
|---|---|---|---|---|
| Since Dec 1 (held-out) | 161 | .6796 / .2409 | .6707 / .2380 | .6531 / .2305 |
| Since Dec 18 (never seen when 0.9 was frozen) | 61 | .6630 / .2358 | .6583 / .2337 | .6478 / .2288 |

**Why wait.** On the Dec 18 window the shrunk model beats the raw model by .0047 per game, but the
game-by-game spread of that difference is ±.0062 (one standard error), so the gain is inside the
noise. Both stay behind the market. The pre-set test ("still ahead at n ≥ 60 new games") passed in
sign only. Next read: n ≥ 120 new games (about mid-January), same 0.9, no refit.

**If Jack says yes anyway.** The change is one factor in the NBA model's shared file under
`supabase/functions/_shared/` plus a new model version name, so old and new rows never mix.
It needs a collector release (push main, repin the shim). Nothing is drafted in code.
