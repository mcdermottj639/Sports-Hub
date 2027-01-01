ran_at: 2026-12-31T22:56:47-05:00

Sports Hub lab, Dec 31: no change; nothing in the lab is waiting to ship.

| Measure (lab measurement, not a bet) | tonight (was) |
|---|---|
| Picks with a closing line, NFL/CFB/NBA | 2235 of 2688, 83.1% (was 2193 of 2646, 82.9%) |
| NBA winner miss score since Dec 1, model / market | .643 / .625, n=208 (was .648 / .631, n=198) |
| NFL winner miss score since Dec 1, model / market | .640 / .597, n=55 (was the same, no new games) |
| College basketball, model / market | .393 / .385, n=92 (was .393 / .386, n=91) |

Nothing kept or reverted: measurement only, no app file changed.
No kept change in 5 nights — want to pause this lab?

Open:
- Your "ship the lab" note (HQ-992190f4): this branch holds no app change that v405 does not already have (it differs from main only in the plan and lab/ files). What is unshipped is ChatGPT's private grid patch, which is not on this branch. Waiting on the release owner in a Claude chat; this lab cannot release.
- Waiting on Jack: the pause question above (seventh quiet night); 14 old MLB picks still read pending (lab/proposals/stuck-pending-picks.md, low priority).
- Out of his control: NBA shrink re-read needs 120 games since Dec 18 (about 108 now); college basketball needs 100 priced games (92 now).
- No score row tonight (Model Watch is paused).

Tests: node --test tests/*.test.js 625 of 625, lab/test_calibration_contest.py ok. No browser run (no page changed). The pinned preview did not change.
