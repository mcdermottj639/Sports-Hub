ran_at: 2026-12-23T23:20:00-05:00

Sports Hub lab, Dec 23: data flags now show beside gaps in Market Check

| Lab measurement, not a bet | tonight (was) |
|---|---|
| Flagged picks whose gap prints with no flag (Market Check list, widget file) | 0 of 4 waiting NFL games (was 4 of 4) |
| Picks with a closing line to compare, spreads and totals | 1,332 of 1,607, 82.9% (was 1,230 of 1,505, 81.7%) |
| NBA winner miss score since Dec 1, model vs market | .673 vs .648, n=153 (was .692 vs .665, n=118) |
| College basketball spreads vs the closing line | +0.41 pts, n=44 (was not shown, n under 30) |

Kept: a pick saved with "Provisional forecast" now says so under its gap in Market Check, and the widget file carries the same flag. No model beat the market on unseen games tonight.

Test path: Models → Market Check → Upcoming games → open a game. Tests: 563 of 563, plus lab/market-check-flag-ui-check.cjs at five sizes in light and dark. The test page was not updated by this run; the 7:37 AM refresh rebuilds it. The flag reaches the real data file only after this ships.

No score row tonight: the model watch saved none for Dec 23 (it is paused).

Not in your real app yet. Say 'ship it' for the Sports Hub lab in a Claude chat to put it live.
