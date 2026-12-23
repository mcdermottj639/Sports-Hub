# Proposal (not applied): bowl and playoff picks should use this season's games

Waiting on Jack. The fix is `lab/proposals/football-postseason-history.patch` (collector,
browser copy and a test). Nothing official was changed.

**What is wrong.** Once college bowls start, ESPN's default team schedule lists only
postseason games. The team profile then finds zero or one game, decides it is "early season"
and fills in last season's averages. It hits winner, spread and total picks, and what the app
shows for those games. The live NFL engine is not affected (it reads play-by-play), but the
old NFL comparison model would be from the wild-card round on.

**Seen in the saved rows (read only, Dec 23 2026).** Every college pick saved from Dec 18 on
used 0 or 1 games from this season. Three quarterfinals carry official picks built that way:

| Game | Games used / should be | Total saved → should be (line) | Home margin saved → should be |
|---|---|---|---|
| BYU @ UGA, Jan 1 | 0 and 1 / 13 and 13 | 47.0 → 50.3 (48.5) | UGA by 0.0 → UGA by 14.7 |
| IOWA @ ND, Jan 1 | 0 and 1 / 12 and 13 | 50.2 → 44.1 (44.5) | ND by 9.0 → ND by 9.4 |
| MIA @ UTAH, Dec 30 | 0 and 1 / 13 and 14 | 55.0 → 58.2 (59.5) | UTAH by 4.9 → MIA by 0.4 |

Two of the three totals would switch sides. This did not cause the season's losing totals
record: none of those games has been played yet.

**The fix.** From December through February, ask ESPN for both parts of the right season
(regular and postseason), the way MLB already works, and count January games as last fall's
season. September to November requests stay exactly as they are.

**Checked.** The new test fails on today's code and passes with the patch, in the collector
and the browser copy; the whole suite passes with it applied (539 of 539).

**Not checked.** ESPN cannot be reached from the lab machine. Before deploying, fetch one
team with `?season=2026&seasontype=2` and confirm 12 or 13 finished games come back.

**Shipping it** means applying the patch, merging, and redeploying the collector. Saved picks
are never rewritten, so the rows above stay as they are; it helps the Texas–Wake Forest
spread and total, the semifinals, the final, and every bowl number the app shows.
