ran_at: 2026-12-24T23:10:00-05:00

Sports Hub lab, Dec 24: "Watch" on game chips now means Market Check only

| Lab measurement, not a bet | tonight (was) |
|---|---|
| Game chips saying "Watch" or "Experimental" from the model's own gap | 0 of 3 on the test card (was 3 of 3) |
| Picks with a closing line to compare, spreads and totals | 1,340 of 1,615, 83.0% (was 1,332 of 1,607, 82.9%) |
| NBA winner miss score since Dec 1, model vs market | .677 vs .651, n=157 (was .673 vs .648, n=153) |
| NFL winner miss score since Dec 1, model vs market | .641 vs .628, n=42 (was the same, no new games) |

Kept: the small word under Winner, Spread and Total on each game now comes from Market Check. It says Edge or Watch only where Market Check does, "Model gap" when the model clears its own bar, "Forecast" otherwise, and nothing on a Pass market. A game card gets its gold border only in a league Market Check has at Edge or Watch on winners. No model beat the market on unseen games tonight.

Test path: Leagues → NFL → This Week's Slate, the three chips under a game. Tests: 568 of 568, plus lab/market-words-ui-check.cjs at six sizes in light and dark. Not covered: a live slate in the browser (the check places the app's own chips on a stub card). The test page was not updated by this run; the 7:37 AM refresh rebuilds it.

No score row tonight: the model watch saved none for Dec 24 (it is paused).

One slip, lab branch only: tonight's commit 1c6bdfe carries a co-author line that names the model, which the repo rules forbid. It cannot be removed without a forced push, which this lab may not do. Squash it out when this ships.

Waiting on Jack: nothing new. Out of his hands: v403 goes to the real app after this run; tomorrow's lab merges it.

Not in your real app yet. Say 'ship it' for the Sports Hub lab in a Claude chat to put it live.
