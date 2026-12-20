ran_at: 2026-12-19T23:05:00-05:00

Sports Hub lab, Dec 19: winner picks now get a closing-line grade too

| Lab measurement, not a bet | tonight (was) |
|---|---|
| Winner picks with a closing-line grade | 619 of 797 NFL/CFB/NBA (was 0 in the app) |
| Winner picks vs the last pregame price, avg | NFL +0.25 chance pts, n=152 · CFB -0.19, n=171 · NBA -0.37, n=296 (was not shown) |
| Spread/total picks with a closing line | 81.7%, 1230 of 1505 (was 81.6%) |
| NFL winners since Dec 1, miss score model vs market | 0.617 vs 0.567, n=30 (was 0.627 vs 0.580, n=29) |

Kept: Performance → Closing line value now grades winner picks (did the market move toward the pick after it was saved), adds college basketball, and hides any average under 30 picks. The app's numbers match the lab's own recount.

Test it: https://claude.ai/artifact/GZyFiUkx22paRzbvbtFW3x → Models → Performance → Closing line value; Models → Game history → open a game → winner pick. That link was not updated by this run; the 7:37 AM refresh rebuilds it. Checks: lab/clv-ui-check.cjs passed at 5 screen sizes; 524 of 524 tests.

Not in your real app yet. Say 'ship it' for the Sports Hub lab in a Claude chat to put it live.

No grade possible (out of your control): 60 CFB winner picks (no winner price posted or no book saved) and 118 NBA games from before NBA quotes were collected.
College basketball: 12 graded so far, shown at 30.
No score row tonight: Model Watch saved none for Dec 18 or Dec 19.
