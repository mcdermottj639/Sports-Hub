# NBA comparison • December 16, 2026

**No clear winner.** Elo had lower average loss in the historical replay. The interval includes both an Elo advantage and a live-model advantage. Independent Claude review is pending.

| ET games | Pairs | Live Brier | Elo Brier | Elo − live | 95% paired day interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| Nov 16–Dec 15 | 186 across 28 days | 0.24984 | 0.24289 | −0.00695 | −0.02001 to +0.00822 |
| Dec 16–27 | 0 settled | — | — | — | Insufficient evidence |

Lower loss is better. The challenger used the same recorded pregame cutoffs as the official nba-v1 forecasts. These results apply to games in the saved feed. They do not establish coverage of all NBA games or a benefit from switching models.

## Evidence

The source contained 399 distinct games. Of these, 197 trained the initial ratings and 186 of 186 historical fixtures qualified. There were no missing or conflicting historical pairs. All 16 available holdout fixtures were pending at 9:11:32 am ET. The [first commitment](2026-12-16.json) binds both forecasts for those games ahead of the first recorded tip at 7 pm ET. Recheck publication time and the commitment before grading. Append later reports without overwriting this one.

[Locked code and protocol](https://github.com/mcdermottj639/Sports-Hub/tree/4d60d78066c6d8fdfe8405137013a5b34864a9e0/research/nba-elo-pilot) preceded scoring. Follow the [private extraction instructions](README.md), then run:

```sh
node compare.mjs "$PRIVATE_NDJSON" 2026-12-16T14:11:32.000Z | diff - 2026-12-16.json
```

Builder checks on Node 24.24.0 passed both syntax checks, nine synthetic tests, identical rerun output and a same-input commitment replay. These are offline checks on the experiment only. No production suite, release or independent model validation is claimed.
