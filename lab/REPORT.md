ran_at: 2027-01-01T22:58:30-05:00

Sports Hub lab, Jan 1: no change; nothing in the lab is waiting to ship.

| Measure (lab measurement, not a bet) | tonight (was) |
|---|---|
| Picks with a closing line, NFL/CFB/NBA | 2262 of 2715, 83.3% (was 2235 of 2688, 83.1%) |
| NBA winner miss score since Dec 1, model / market | .636 / .618, n=214 (was .643 / .625, n=208) |
| NFL winner miss score since Dec 1, model / market | .635 / .591, n=56 (was .640 / .597, n=55) |
| College basketball, model / market | .393 / .385, n=92 (was the same, no new games) |

Nothing kept or reverted: measurement only, no app file changed.
No kept change in 5 nights — want to pause this lab?

Open:
- Your "ship the lab" note (HQ-992190f4): unchanged. This branch holds no app change that v405 does not already have (it differs from main only in the plan and lab/ files). What is unshipped is ChatGPT's private patch, which is not on this branch. Waiting on the release owner in a Claude chat; this lab cannot release.
- Waiting on Jack: the pause question above (eighth quiet night); 14 old MLB picks still read pending (lab/proposals/stuck-pending-picks.md, low priority).
- Out of his control: NBA shrink re-read needs 120 games since Dec 18 (about 114 now); college basketball needs 100 priced games (92 now).
- No score row tonight (Model Watch is paused).

Tests: node --test tests/*.test.js 625 of 625, lab/test_calibration_contest.py ok. No browser run (no page changed). The pinned preview did not change.
