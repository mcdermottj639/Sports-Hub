ran_at: 2026-12-29T22:58:08-05:00

Sports Hub lab, Dec 29: no change; model still trails the market line everywhere measured.

| Measure (lab measurement, not a bet) | tonight (was) |
|---|---|
| Picks with a closing line, NFL/CFB/NBA | 2163 of 2616, 82.7% (was 2136 of 2589, 82.5%) |
| NBA winner miss score since Dec 1, model / market | .657 / .638, n=191 (was .666 / .646, n=183) |
| NFL winner miss score since Dec 1, model / market | .640 / .597, n=55 (was .647 / .602, n=54) |
| College basketball, model / market | .389 / .386, n=86 (was .400 / .397, n=83) |

Nothing kept or reverted: measurement only, no app file changed.
No kept change in 5 nights — want to pause this lab?

Open:
- Waiting on Jack: the pause question above; 14 old MLB picks still read pending (lab/proposals/stuck-pending-picks.md, low priority).
- Out of his control: NBA shrink re-read needs 120 games since Dec 18 (91 now); college basketball needs 100 priced games (86 now).
- No score row tonight (Model Watch is paused).

Tests: node --test tests/*.test.js 625 of 625, lab/test_calibration_contest.py ok. No browser run (no page changed). The pinned preview did not change.
