# Sports Hub: testing reality and architecture

> **ARCHIVE / REFERENCE — not default context.** Moved word for word from the repo-root `CLAUDE.md` (69dbbd6) on December 23, 2026. Where this text and the root `CLAUDE.md` disagree, the root page wins.

> Open it when: you touch data loading, caching, `sportsDate()`, weekly slates, navigation or the live NFL engine. Search first (`grep -n "word" docs/claude/architecture.md`), then read those lines (`sed -n 120,160p`).

<!-- original lines 8497-8657 -->
## Testing reality

- The sandbox **cannot reach ESPN** (network blocked / not in allowlist), and
  `WebFetch` is 403'd. So you **cannot test live data from here** — code
  defensively with graceful fallbacks, and have the user verify via screenshots.
  Several data-shape assumptions (e.g. standings hierarchy) were tuned from the
  user's screenshots, not from live calls.

## Architecture notes

- The desk exposes a read-only view of already loaded schedules and official
  pregame rows plus the existing bookmark action via `hubSnapshot()`.
  Schedule snapshots stay dated and never supply live status. The underlying
  reports, full-screen Matchup Lab and server APIs remain responsible for their
  data. Team comparisons and replay are presentation views. The saved quote
  chart separates providers, markets and schedule instances and breaks on gaps.
  The existing Duo layout engine owns automatic, Book, stacked and off modes.

- **v276 live NFL football engine:** `supabase/functions/_shared/nfl-football.js`
  is the shared feature engine; its config is a frozen chronological fit.
  `nfl-evidence.js` normalizes current context; `nfl-validation.js` compares
  prospective paired observations without automatic promotion.
  `scripts/nfl-data.py` and the GitHub workflow refresh public aggregates;
  `nfl-football-ui.js` adds compact football explanations, validation and
  the `sportshub:nfl-evidence:v1` source notebook. `nfl-live.js` and
  `nfl-live-client.js` route the unchanged v4 fit into official NFL forecasts as
  `nfl-football-v1`; CFB/MLB retain v239. Old model rows are preserved, cloud
  evaluation filters versions per sport, and forecast recovery checks identity.
  v4 comparison snapshots continue against the previous NFL baseline.

- **v232 AI pipeline:** `predictGame` computes forecasts and explicit
  `blockedReasons`; display retains blocked reads, qualification refuses them.
  `commitRow` checks pregame state AND kickoff time, freezes first observations
  with `q`, and never grades reconstructed forecasts. `gradePending` alone grades
  saved entries. CFB/MLB weights remain experimental; NFL keeps separate fits.
  Common math is in `ai-model-utils.js`, loaded before `app.js`.

- **ESPN endpoints used** (`SITE = site.api.espn.com/apis/site/v2/sports`,
  `CORE = site.api.espn.com/apis/v2/sports`, plus core stat hosts
  `sports.core.api.espn.com/...` aliased `FBCORE` (football) / `BBCORE` (baseball)):
  `/{path}/scoreboard`, `/summary?event=`, `/teams`, `/{id}/roster`,
  `/{id}/schedule`, `/news`, `/standings?level=3`, athlete gamelogs, team
  statistics/leaders/depthcharts.
  Sport paths: `football/nfl`, `football/college-football`, `baseball/mlb`,
  `basketball/nba`, `golf/pga`. College football also uses `/rankings` (AP /
  Coaches / CFP polls) and needs `?groups=80&limit=300` on its scoreboard —
  see `LEAGUES.cfb.sbQuery`; the bare call returns a small curated subset.
  (Soccer / FIFA World Cup was removed in v125 once the 2026 Cup ended — the app
  no longer tracks any soccer competition.)
- `fetchJSON(url, ttl)` — **two cache layers plus stale-while-revalidate**
  (v210, fixed in v212). In-memory `Map` by URL with TTL, then an on-device
  **disk cache** (`sportshub:dc2:*`) that survives a reload: on a memory miss a saved copy is
  returned INSTANTLY and the network runs behind it, and the fresh payload
  fires `sportshub:fresh`. 9s abort (45s for `FANTASY_API`). **One in-flight
  request per URL** — `cache` stores a result, not a promise, so before v210
  every concurrent caller for the same URL opened its own fetch (the bug v200
  had to fix by hand for the betting report). All 36 request sites go through
  it, so all of them got this at once.
  - ⚠️ The disk layer is an **allow-list** (`DISK_RULES`), not a blanket, and
    that is a storage decision: localStorage is ~5 MB for the whole origin and
    `sportshub:aitally` grows without bound in there, so caching everything
    would eventually evict the graded record to store a scoreboard. Entry cap
    `DC_MAX_ENTRY` 500 KB, total `DC_BUDGET` 2 MB, **in real UTF-16 bytes** —
    localStorage charges 2 bytes a character, so v210's "1.6 MB" was really
    ~3.2 MB of a ~5 MB origin quota. A quota failure sheds the cheapest half
    and retries before it ever clears the whole cache.
  - ⚠️ **Eviction is by keep-CLASS first, age second** (`dcFit`), and having it
    the other way round is what made v210's cache useless for the thing it was
    built for. Each `DISK_RULES` row carries a class: **3** = expensive (the
    backend, behind a 30-60s cold start), **2** = reference, **1** = cheap and
    constantly re-fetched (scoreboards, summaries, news). A backend payload is
    written ONCE a session; the rail rewrites each scoreboard every 60s — so
    under oldest-first the scoreboards were permanently the youngest and the
    fantasy roster permanently the oldest, and every session threw away the
    expensive answer to keep the cheap one. **A least-recently-WRITTEN policy
    measures how often a thing is re-fetched, which is the opposite of how
    much it is worth caching.**
  - ⚠️ `DC_MIN_REWRITE` (2 min) stops the 60s rail refresh re-serialising a
    ~200 KB scoreboard all day — a real main-thread cost on a phone, and it
    was also half of what defeated the eviction order.
  - ⚠️ **A bumped namespace must take its predecessor with it** —
    `dcPurgeLegacy()` at boot, or the old entries are unreachable and still
    charged against the quota forever.
  - ⚠️ **A cache-busted URL (`_=<now>`) is never stored.** The 🔄 Refresh button
    adds it precisely to bypass both layers, so such an entry could never be
    read back — but it would still be written, and each forced refresh would
    deposit six permanent entries under keys nothing asks for again.
  - ⚠️ A payload served from disk is marked **`__stale`/`__at`**, defined
    **non-enumerable** so it can never survive a JSON round-trip, appear in an
    `Object.keys` walk over a payload, or be mistaken for an ESPN field.
  - ⚠️ **The page-wide saved-copy banner and the mode badge speak for ESPN
    only** (`globalFeed`, v220). Backend URLs are still cached and still marked
    `__stale`, but they never enter `staleServed`/`staleFailed` — the Render
    free tier is EXPECTED to be asleep, and every feature that reads it already
    reports that in place. Whether the app is offline is answered by
    `netDead()` (`netOKAt` vs `netFailAt`, stamped on real fetch outcomes),
    never by counting cache entries: a successful revalidate removes itself
    from `staleServed`, so any count-based test degenerates into "at least one
    failed". See v220.
- **`weekSlate(sport)` / `WEEK_SPORTS`** (v214) — NFL and CFB are **weekly**, so
  asking for a single date returns nothing Monday–Wednesday. The bare
  `scoreboard()` call (no `dates=`) returns the current week's whole slate;
  `weekSlate` wraps it and re-applies the two things `getGames` does that a raw
  call would drop — the **Top-25 gate** and **`trackLines`** for the games in
  the week that are today's. It also returns a `label` (`weekLabelOf` → "Week
  2" / "Preseason · Week 3" / "Playoffs"). Used by the AI Picks board and by
  `aiSlateCounts`. ⚠️ **Anything that RECORDS off a week slate must commit each
  game under its own `slateDateFor(g)`**, or `gradePending` can never find it
  again — and must not record games that are not today's; see the v214 entry.
- `LEAGUES` — per-sport config (label, emoji, espnPath, `fav` favorite teams, type).
  **Favorites are Eagles + Red Sox only** (NOT Phillies/Sixers).
- Mobile navigation includes Today, Models, Research, Leagues, Fantasy and
  More. Today also links directly to Saved games and Results.
  Desktop adds direct Watchlist, Pick’em, Eagles,
  Red Sox, NFL, CFB, NBA, News & scores, Tools, and About links. `showTab()` / `renderers` still own rendering.
  `SportsHubDesk` owns URL routing. The requested model sport/subview is applied
  after `TAB_ENTER`, so explicit deep links survive the normal entry reset.
  - **`TAB_ENTER` (v216) — anything that must happen once per tab OPENING goes
    here, never in a renderer.** 🚨 `renderers[currentTab]()` has TWO callers:
    `showTab`, which is a real entry, and v210's stale-while-revalidate repaint,
    which re-runs the current tab's renderer ~400ms after fresh data lands
    behind a saved copy. v215 put AI Picks' "open on Overview" reset inside
    `renderPredictions` on the assumption that it meant "entry", and the repaint
    threw the owner out of whatever league they had just tapped, a few seconds
    in. `showTab` calls `TAB_ENTER[name]?.()` before the renderer; a renderer
    should hold only work that is safe to repeat on any repaint. (**Labs** — its own top-level tab as of
  v107, holding the Labs experiments: the standalone `draft.html`/`trivia.html`/
  `workout.html` links, a link OUT to the Power Rankings Lab (which moved to
  `mcdermottj639/League-History` in v226), plus the in-app **Fantasy Mock
  Draft** rendered into `#labs-mock`; its
  renderer is a no-op since the content is static + launched on demand.) (**Scores** and **Standings** tabs were
  removed in v78 — the owner gets those better elsewhere; Home is now the daily
  daily decision brief in v272. In v79 the Home slate was made view-only; **v89 reversed
  that** — cards open the detail modal again, since the modal now leads with
  the Game Report the owner wants one tap away.)
- **`sportsDate()`** — "today" doesn't roll to the next day until **4 AM ET**, so
  late/live games stay on the current slate overnight. Use this (not `new Date()`)
  for default game dates.
- UX rules the owner cares about: scannable views with **tap-to-expand**
  accordions (`makeAccordion`); jump-nav chip rows that **wrap** (all visible, no
  horizontal scroll); compact rows; `–` for not-yet-played scores.
- **Shell v272:** `desk.css` is the final visual layer. Desktop has a fixed
  vertical sidebar and a fluid content workspace; below 761px the sidebar is
  hidden and the five-button mobile dock uses the existing `mobile-chrome.js`
  visual-viewport positioning. Header search is a native modal dialog; Escape
  closes it and returns focus. Navigation updates the page title and heading
  focus. The score rail remains optional and remembers the device preference.
  Use opaque backgrounds without backdrop filters on fixed navigation.
  Existing `.ctl-row`, jump links and collapse-all controls remain in detailed
  model, fantasy, league and team views; they are not injected into the new
  Today, Research, Watchlist or More landing pages.
- **v257 compact weekly slate:** NFL/CFB use `compactMarketsHTML()` with winner, spread and total in three columns; full `marketRowsHTML()` analysis and provenance live in the game report. Scores, ranks, TV, dates and keyboard access remain visible/available. Model capture and calculations are unchanged.
- **Compact summaries on game lists** — `compactMarketsHTML()` shows supported markets on board cards, ladders and weekly slates; `marketRowsHTML()` keeps the full breakdown inside game reports, heat-ramped, with a stated reason where there is no play. It reads the
  RAW reads (`atsR`/`totR`) that `buildBoard` carries beside the qualifying
  `ats`/`tot` — **what records is still gated on the bar.**
- **Live/Offline mode badge** — describes whether the ESPN feeds answered.
  The new radar and news page never substitute demo scores. Unavailable feeds
  show a notice with a retry, and cached records remain available. Cloud
  collection health is displayed independently on Today; it is not inferred
  from the ESPN badge.

