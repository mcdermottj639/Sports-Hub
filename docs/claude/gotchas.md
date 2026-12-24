# Sports Hub: what does not work, Pages, and working style

> **ARCHIVE / REFERENCE — not default context.** Moved word for word from the repo-root `CLAUDE.md` (69dbbd6) on December 23, 2026. Where this text and the root `CLAUDE.md` disagree, the root page wins.

> Open it when: you want a new data source or an embed, a link gives a 404, or you touch the NFL points-per-play shadow test. Search first (`grep -n "word" docs/claude/gotchas.md`), then read those lines (`sed -n 120,160p`).

<!-- original lines 9382-9394 -->
## Things we tried that DON'T work (don't re-attempt without a backend)

- **API-Sports** — blocks browser CORS. (Why we use ESPN at all.)
- **X / Twitter embeds** — widgets hang/throttle, especially in PWAs; removed.
- **Reddit "Buzz" feeds** — Reddit sends no CORS header; even free CORS proxies
  (allorigins, corsproxy.io) didn't pull through reliably. Removed in v60.
- **FantasyPros (and fantasy-advice sites generally)** — no CORS header, so the
  browser can't read their article pages or feeds. Going through the backend
  scrape is the only route (v155's `/api/articles/nfl`), and even server-side the
  exact feed URL is a guess until it's checked on device.
- General rule: **social/highlight feeds need a server.** Not viable in this
  no-backend app. ESPN is the one source that allows direct browser reads.


<!-- original lines 9445-9487 -->
## GitHub Pages gotcha

- Pages must be enabled manually (Settings → Pages → Deploy from branch → `main`
  / root). A bot cannot enable it. If links 404, that's the first thing to check.

## Style of work the owner expects

- Be honest about platform limits (CORS, paid APIs, caching) instead of shipping
  something flaky. When something can't work client-side, say so and offer the
  real options (incl. "do nothing").
- Ship small, verifiable increments; bump the version each time so the owner can
  confirm. They verify on iPhone (Safari + home-screen PWA) and a desktop app.

### v281 — Forecast evaluation separate from bets
All saved cloud winner rows already carry the full forecast and pregame odds in
`snapshot.forecast`/`snapshot.odds`; settlement adds final scores. Results now
grade those immutable forecasts separately for winner/spread/total, including
nonqualifying reads, and report margin/total absolute error even without lines.
The existing betting ledger is unchanged. Qualifying-bet ROI excludes watch-only
winners and research-only CFB totals. Missing evidence, no edge, quality blocks,
research-only markets, missing qualifying picks and pending results are distinct.
Device snapshots now retain margin/total for every sport. No postgame model
recomputation or database migration; the existing scheduled collector continues
saving full cloud forecasts with the app closed.

## NFL PPP shadow test (October 12, 2026; backend only)

The collector now saves the separate `football-research-nfl-ppp-v1` totals cohort:
75% current engine + 25% matchup PPP using last 16 games and four prior games.
Official weights, picks, UI and version remain unchanged. The source aggregate
adds unfiltered `rawPlays` without changing existing EPA aggregates. Read
`docs/NFL_FOOTBALL_ENGINE.md` for definitions and paired evaluation. Preserve
same-time baseline/PPP snapshots, first-capture immutability, kickoff gates and
research-only separation. `scripts/validate-nfl-ppp-shadow.js` evaluates future
settled rows; do not promote based merely on reaching 150 games. Deploy the
collector with `_shared/nfl-ppp-shadow.js` and preserve JWT verification.

### v324 — College football live situation
NFL and CFB game details share the football situation renderer (possession, down/distance, field strip, red-zone tag and last play when provided by ESPN). CFB previously fell through to generic last-play text. Summary and scoreboard fallback regression tests cover both leagues. Frontend/cache release only; model math, saved forecasts and collector untouched.

### v325 — Readable Fantasy rooting guide

Rooting guide uses full-width kickoff groups on phones and top-aligned wider groups on desktop. Each game keeps matchup, live/final status, score or odds together, followed by labeled Yours/Opponent player rows. Names wrap independently with higher contrast; no stretched empty space between games. Display only; roster sync, projections, saved data and backend unchanged.
