ran_at: 2026-12-18T23:06:00-05:00

Sports Hub lab, Dec 18: pick badges now come only from Market Check

| Lab measurement, not a bet | tonight (was) |
|---|---|
| Markets allowed a badge | 0 Edge, 1 Watch (NBA spreads) of 15 (was: any big model gap got one) |
| Football totals (losing record) | no pick shown in ticker, "off" on Today (was Edge / Largest gap) |
| NBA winners since Dec 1, miss score model vs market | 0.695 vs 0.670, n=115 (was 0.688 vs 0.654, n=102) |
| Spread/total picks with a closing line | 81.6%, 1216 of 1491 (was 81.2%) |

Kept: ticker, Today game rows, Home board badge and a new Market Check table on Performance all read one status file. If that file is missing or over two days old, nothing gets a badge.

Test it: https://claude.ai/artifact/GZyFiUkx22paRzbvbtFW3x → Today → The games ahead; ticker → Model picks; Models → Performance → Market Check. That link was not updated by this run; the 7:37 AM refresh rebuilds it. Checks: lab/market-status-ui-check.cjs, 15 of 15 passed.

Not in your real app yet. Say 'ship it' for the Sports Hub lab in a Claude chat to put it live.

Not done yet (lab, next run): Models board headings, league slate cards and game reports still group by old gap size.
No score row tonight: Model Watch saved none for Dec 18 (out of your control).
