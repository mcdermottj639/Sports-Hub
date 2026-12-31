ran_at: 2026-12-30T22:56:40-05:00

Sports Hub lab, Dec 30: no change; model still trails the market line everywhere measured.

| Measure (lab measurement, not a bet) | tonight (was) |
|---|---|
| Picks with a closing line, NFL/CFB/NBA | 2193 of 2646, 82.9% (was 2163 of 2616, 82.7%) |
| NBA winner miss score since Dec 1, model / market | .648 / .631, n=198 (was .657 / .638, n=191) |
| NFL winner miss score since Dec 1, model / market | .640 / .597, n=55 (was the same, no new games) |
| College basketball, model / market | .393 / .386, n=91 (was .389 / .386, n=86) |

Nothing kept or reverted: measurement only, no app file changed.
No kept change in 5 nights — want to pause this lab?

Open:
- Waiting on Jack: the pause question above (sixth quiet night); 14 old MLB picks still read pending (lab/proposals/stuck-pending-picks.md, low priority).
- Out of his control: NBA shrink re-read needs 120 games since Dec 18 (98 now); college basketball needs 100 priced games (91 now).
- No score row tonight (Model Watch is paused).

Tests: node --test tests/*.test.js 625 of 625, lab/test_calibration_contest.py ok. No browser run (no page changed). The pinned preview did not change.
