# CLAUDE.md — Sports-Hub

Guidance for Claude (and humans) working on this repo. Read this first.

> # 📦 Family Survivor has MOVED OUT (3 Sep 2026)
> It used to live here at `survivor/` — a completely separate app for ~20
> relatives — and it now has its own repo and its own origin:
> **`mcdermottj639/family-survivor`** → https://mcdermottj639.github.io/family-survivor/
>
> **Nothing in this repo depends on it and nothing here should recreate it.**
> It never shared code, CSS, a service worker, storage keys or a release
> ritual with Sports-Hub; the only thing they ever shared was a git remote.
>
> ⚠️ **Why it left, because the reasons would come straight back if anything
> like it were ever added under this repo again:**
> 1. **Path deletion.** From `/Sports-Hub/survivor/` any relative could delete
>    one path segment and land on the owner's personal betting model and
>    fantasy team. That is the one with a deadline on it.
> 2. **One origin, one localStorage bucket.** localStorage is per-ORIGIN, not
>    per-path, so both apps shared one ~5 MB quota in Safari — and
>    `sportshub:aitally` is the key here that grows without bound.
> 3. **Service-worker scope.** This repo's `sw.js` is scoped to `/Sports-Hub/`,
>    which contained it. Its own worker was more specific and won, but this
>    cache is keyed to `APP_VERSION`, so every Sports-Hub release churned the
>    cache covering a 95-year-old's page.
>
> ⚠️ **This file is Sports-Hub only.** Anything about Survivor lives in that
> repo's own `CLAUDE.md`. Do not add a second application to this one.

> # 📦 League History + the Power Rankings Lab have MOVED OUT (10 Sep 2026)
> The **Nectars Bolonga** archive (13 seasons, 2013-2025) shipped inside the
> Fantasy tab as v225, and the **Power Rankings Lab** lived in Labs from v208.
> Both now have their own repo and their own origin:
> **`mcdermottj639/League-History`** → https://mcdermottj639.github.io/League-History/
>
> **Nothing in this repo depends on them and nothing here should recreate them.**
> `history.js` is deleted, the `.fh-` CSS layer is deleted, `power.*` is gone,
> and the Fantasy tab's two-level bar went with them. Labs and Fantasy each
> carry a link out.
>
> ⚠️ **Why it left, and the reason would come straight back:** Sports-Hub is
> ONE person's app at a URL whose sibling paths carry a betting model and a
> fantasy team. League History is a link handed to **eleven other people**.
> Same reasoning as Family Survivor, and the same rule follows from it — **do
> not add a second application to this repo.**
>
> ⚠️ **And a 13-season archive must exist exactly ONCE.** Two copies diverge,
> and then neither can be trusted. If something here ever needs league history,
> link to that app; do not copy the data back.

> ## ⚠️ Standing rule: keep this file current
> Whenever you change the architecture, build/deploy pipeline, data model, or
> add/remove a feature, **update the relevant section of this file in the SAME
> change** (same commit). Future sessions rely on this file being accurate —
> don't wait to be asked. When you bump `APP_VERSION`, also update the
> "Current version" line below if it's drifted.
>
> **Two kinds of section, and they are maintained differently:**
> - **Current-state sections** (What this is · Hard constraints · Files ·
>   Architecture notes · Features built · localStorage keys) describe the app as
>   it is TODAY. Rewrite them in place. They must never describe a past build.
> - **The changelog** under "Current version" is a record of decisions and the
>   reasoning behind them, so entries are NOT rewritten — but they are written
>   in the present tense ("`.tabs` is now ONE line that scrolls sideways"), which
>   means a stale one reads as current to anyone who greps. So when a change
>   invalidates an older entry, **add an inline `⚠️ SUPERSEDED in vN` marker to
>   that entry** naming what replaced it. Both halves are required: the new
>   entry explains what you did, the marker stops the old one lying. (v187 broke
>   this rule for a version — the v163/v166/v172/v175 entries went on describing
>   a scrolling tab rail and a league-filter row after both were gone. v190
>   added the markers.)

> ## 🧮 Before you touch ANY model constant
> Several model fixes are shipped but not yet verified against results. There
> is a checklist of exactly what to read, where, and what "it worked" looks
> like — search this file for **"⏳ Open measurements"** (it sits below the
> "Current version" line and the changelog entries under it). The rule that section enforces is the
> one this repo has followed since v126: **measure, then fit — and never refit
> on a sample the change itself produced.**

## What this is

**Sports-Hub** is a personal sports decision workspace for the owner (a Philadelphia
Eagles superfan; also follows Red Sox, NFL, **college football (Top 25)**, MLB,
NBA, men’s Division I college basketball, and golf). The UI is a **static browser app** — HTML/CSS/vanilla JS, no
build step or framework — shipped from this repo via **GitHub Pages**. Two
scoped services sit behind it: Render for private fantasy-league sync and
Supabase for durable, scheduled AI-pick capture and grading.

The experience complements score/news apps with a daily brief, model
forecasts and results, research, league-aware fantasy decisions, and a personal
watchlist. Desktop uses a sidebar; mobile uses Today / Models / Research /
Leagues / Fantasy / More. Fantasy is one tap away in the persistent phone dock. The
Leagues hub opens NFL, CFB, NBA, CBB or the MLB model board, and NFL/CFB/NBA/CBB pages
have a direct league switch. Research also opens via More → Go deeper and the
desktop sidebar. More groups every existing destination by purpose, and global
search finds features, current games and saved notes. News/team/golf content
remains available in News & scores and the dedicated team pages.

The v397 shell uses navy, blue and white, optional dark appearance, local fonts
and ESPN team crests. In Full, Today leads with a score strip and the selected
game across the whole canvas, then featured coverage, Your board, the agenda
and the complete brief. The theme extends through all main routes. Book
pairs the games and shortcuts with the selected matchup on the right.
Top · bottom keeps the ticker and game above the original scrollable agenda.
Model forecasts put the game ladder immediately after a compact play count;
guidance, challenger summaries and tracking notes share a closed-by-default
Board details disclosure. Game-specific cautions and past-slate notices stay visible.
Football read and QB, personnel & conditions remain inside the collapsed
model comparison, restoring the compact main cards from v278.

Live URL: **https://mcdermottj639.github.io/Sports-Hub/**

> ### Supabase (`supabase/`) — LIVE, powers automatic AI Picks history
> Project `sports-hub` (`oqrfdhoyyogjmiqmjhnp`, us-east-2) is deliberately
> separate from `family-survivor`. `sports-hub-ai` is a JWT-protected Edge
> Function invoked by pg_cron at minutes 7 and 37 every hour. Since 24 Oct 2026
> the deployed entrypoint is a one-line shim importing the collector from this
> repo at a pinned commit (see the collector-fix entry under Current version). It reads ESPN,
> saves immutable first pregame NFL/Top-25-CFB/MLB/NBA/CBB observations in
> `public.ai_predictions`, grades finals, and audits each run in
> `public.ai_job_runs`. v244 adds an independent `sports-hub-odds` job and
> normalized permanent NFL history; see `BETTING_SIGNALS.md`. The first verified run on 15 Sep 2026 completed in 15s
> and inserted 99 market rows with zero post-kickoff observations. Project URL
> and invocation token live in Vault; the Edge Function's service-role key is
> automatic and never enters git. The browser carries only the project's
> publishable key in `supabase-config.js`: RLS and grants allow anonymous SELECT
> and deny anonymous writes. `cloud-ai.js` reads the entire durable history in pages. Official model
> performance uses cloud rows only; older device records remain available separately.
> Missing prices can be filled only before kickoff at the frozen line, side and
> provider, with a separate price observation timestamp; forecasts stay immutable.
> A winner pick saved before any line existed (provider null — CFB is often saved
> a week early) may take the first DraftKings pregame price for its side instead;
> its provider column stays null and `snapshot.priceSource` says
> `espn_first_draftkings_pregame`. Capture therefore does not require opening the app.

> ### Player props — independent model and permanent record (v297)
> NFL, Top-25 CFB, NBA and MLB have `#/models/{sport}/props` with up to two
> different-player selections per game, exact posted lines/prices, saved player
> history and a separate W/L/push/void, paper-profit and ROI record. Picks also
> appear in game reports and league slate cards. Since v353 the experimental
> `props-v2` baseline starts from the no-vig posted price and leans toward the
> last-20 same-team hit rate (market = 80 games), picking within 24 h of the
> start; retired `props-v1` picks keep grading under their own record. It does
> not claim demonstrated betting value. Missing lines,
> insufficient history and source failures remain explicit coverage states.
> `sports-hub-props` discovers games every 15 minutes, with two isolated game
> workers per minute. `prop_games`, `prop_picks` and `prop_runs` are read-only
> publicly; a trigger protects original captures. Collection and final-stat
> grading run without opening the app. Delayed or unavailable game logs fall
> back to confirmed final box scores matched by event, team and athlete (v299).
> MLB total bases can use linked final at-bat results checked against hit totals;
> missing or inconsistent data stays pending. Source errors back off (15 min doubling
> to 6 h, never past kickoff); a Source 404 or a game over a day old stops polling, and
> pending picks stop waiting 3 days after the game (Nov 2026 Supabase egress cut).
> See `docs/PLAYER_PROPS.md` for markets,
> source/role gates, immutable snapshots, paper settlement rules and validation.

> ### Optional backend (`server/`) — LIVE, powers the Fantasy tab
> The owner evolved past pure-static for ONE capability: syncing their **real
> ESPN fantasy leagues**, which is impossible client-side (private-league
> endpoints are CORS- and cookie-gated). `server/` is a small **Python FastAPI**
> service wrapping the `cwendt94/espn-api` library. **HOST (v134): Render free
> tier** — `render.yaml` blueprint at the repo root, service
> `sports-hub-fantasy-api`, URL **`https://sports-hub-fantasy-api.onrender.com`**
> (set in `app.js` as `FANTASY_API`, overridable via localStorage `sportshub:api`);
> see **`server/RENDER.md`** for the deploy steps. ⚠️ **Render free-tier cold
> start:** the service sleeps after ~15 min idle and takes ~30–60s to wake, so the
> frontend uses a 60s timeout (v312; was 45s) on backend calls, defers the health check off the
> Football view, and shows a "🔄 Wake backend & retry" button (see v134). The
> service isn't live until the owner runs the RENDER.md steps (create Blueprint +
> paste `ESPN_S2`/`SWID`). **(History: was on Railway free tier at
> `sports-hub-production.up.railway.app` until its trial expired in v134 — that URL
> is dead. The old Railway "Branch connected to production must be `main`" gotcha no
> longer applies.)** After any backend change, confirm the live build via
> `GET /api/health` → `version` (`SERVER_VERSION` in `main.py`, bump it on backend
> changes). Config (league IDs, ESPN `espn_s2`/`SWID` cookies, team id) lives ONLY
> in the host's env vars — never in the repo; see `server/.env.example`,
> `render.yaml` + `server/README.md`. Endpoints: `/api/health`, `/api/fantasy/{sport}/roster`,
> `/api/fantasy/{sport}/matchup`, `/api/fantasy/{sport}/standings`,
> `/api/fantasy/{sport}/opponent`, `/api/fantasy/{sport}/freeagents`,
> `/api/fantasy/{sport}/catranks` (per-team season category totals + league rank,
> powers the opponent comparison), `/api/fantasy/{sport}/playoffs` (Monte-Carlo
> playoff odds — **baseball only**; football gets ESPN's OWN `Team.playoff_pct`
> via `/season`, so do NOT build a second simulator),
> `/api/fantasy/{sport}/season` (v195 — per-team weekly `scores`/`outcomes`/
> `schedule`, `pointsFor`, `playoffPct`, plus a derived **all-play** record;
> reads off the cached League snapshot, so it costs no extra ESPN call), `/api/draft/prospects?year=&limit=` (real NFL draft class as a
> ranked board **plus that year's real round-1 pick order** for the Labs
> mock-draft sim — pulled from ESPN's core API server-side since the browser
> can't read it; **defaults to `year=2026`**, the most recent draft; cached
> `DRAFT_TTL_SECONDS`/24h, stdlib-only), `/api/fantasy/football/rankings`
> (real ESPN fantasy **draft ranks**, positionally tiered — powers the Fantasy
> tab's auto-filled "My Draft Board"; cookie-less server-side pull of ESPN's
> fantasy game API the browser can't read, `year=2026`/`scoring=PPR` defaults,
> prior-season fallback, cached `RANKINGS_TTL_SECONDS`/12h, stdlib-only),
> `/api/betting/{sport}/report`
> (mlb/nfl/nba; powers the v88 **Game Report** view — bundles (a) **DraftKings
> betting splits scraped from VSiN's public page** (`_vsin_splits`, stdlib
> `_TableGrab` HTML-table parser, tries several URLs, cached
> `VSIN_TTL_SECONDS`/10m, self-diagnosing: returns `ok/error/attempts`, add
> `?debug=1` for header rows + per-URL statuses + `forensics` (table row
> counts, sample rows, ajax-URL candidates) — a VSiN redesign shows as
> "unavailable + reason", never wrong numbers. b7 rewrote the parser for the
> LIVE page layout confirmed via debug: **one row per game** with away/home
> stacked inside each cell (line breaks preserved from `<br>/<div>`), 6
> percent cells per row ordered `_SIX_COL` = spread/total/ML × handle/bets,
> decimals rounded, logo/time cells skipped; a legacy two-rows-per-game path
> is kept) and (b) **ESPN line movement** — a daemon thread (`_lines_loop`,
> `LINES_POLL_SECONDS`/15m) snapshots each scoreboard game's ML/spread/O-U on
> change, keyed by ESPN event id, **in-memory only** (resets on redeploy —
> intraday movement is the product, so that's fine). NOTE: ESPN's MLB
> scoreboard sends NO raw moneylines — only the favorite string ("SEA -231")
> + O/U — so snapshots often have `hML/aML: null` and only `details`),
> `/api/articles/{sport}` (nfl → **FantasyPros articles**, see v155 — server-side
> scrape because fantasypros.com sends no CORS headers; cached
> `ARTICLES_TTL_SECONDS`/30m, stdlib-only, self-diagnosing with `?debug=1`),
> `/api/refresh` (also clears the VSiN + articles caches).
> **Baseball is live** (league `42353353`, team "Duran Duran" id `2`) but
> SHELVED in the UI since v147; **football is now the configured league** —
> `FOOTBALL_LEAGUE_ID` **`993612`**, `FOOTBALL_TEAM_ID` **`7`**, `FOOTBALL_YEAR`
> **`2026`**, all in `render.yaml`. **Football is turned on by CONFIG ALONE — no
> code change**: v135's `renderFootballLive` renders whenever `/api/health`
> reports `configured.football === true`, otherwise the tab shows the draft-prep
> view. ⚠️ A **live** Render service may not pick up repo-side env changes unless
> the Blueprint auto-syncs — if `/api/health` still says `football: false`, add
> the three vars in the dashboard's Environment tab. ⚠️ Both `YEAR` (fallback is
> 2025 → last season's league, silently) and `TEAM_ID` (fallback is the league's
> FIRST team → someone else's roster shown as yours) look optional and are not.
> Steps: `server/RENDER.md`. The app calls the API
> once per session (`syncFromLeague`), overwrites the saved roster with the real
> one, shows a team/record/matchup header (`#fantasy-league`, `renderLeagueHeader`)
> with a **🔄 Refresh from ESPN** button + "synced Xm ago" timestamp,
> then runs the existing stat pipeline. **⚠️ That sync starts at BOOT, not on
> the tab tap** (`warmFantasy()`, v207 — gated on the device's remembered
> config), so the cold start overlaps the app's own load; the tab's own call
> shares the in-flight promise (`syncInFlight`) rather than starting a second
> one. Inside a sync the **roster is awaited alone and the other endpoints
> then fan out in parallel** — one call warms `_build_league`, which is an
> unlocked `lru_cache`, so fanning out on a cold cache would hit ESPN six times.
> **Freshness/caching:** it is NOT real-time —
> two cache layers sit in front of ESPN. (a) The backend caches each League object
> for `LEAGUE_TTL_SECONDS` (default 300s, env-tunable; `_build_league` time-bucketed
> `lru_cache`) and auto-expires after that, plus `/api/refresh` clears it on demand.
> (b) Football v321 paints the last assembled snapshot immediately, including
> during manual refresh. `fantasy-sync.js` reads fresh network responses through
> `fetchLive`; roster warms the server first, then matchup/opponent must BOTH
> succeed before replacing the saved core. Supplemental league details finish
> independently and can carry labeled copies for up to three days. All overlapping
> refreshes share one promise, including manual taps; an idle manual refresh calls
> `/api/refresh` with a 10s timeout. Reopening Fantasy or returning/reconnecting to
> it refreshes a snapshot older than five minutes. Failures/partial details retry
> at most twice, 20s apart, while Fantasy is visible and online. Baseball retains
> the older once-per-session `syncLeagueOnce` path.
> If the backend is unreachable it falls back
> to the locally-saved/manual roster, so the app never looks broken. The constraints
> below still govern the **frontend**; the backend is the deliberate, scoped
> exception. Cookies expire periodically — if the league stops loading, re-grab
> `espn_s2`/`SWID` and update the Railway vars.

## Hard constraints (do not break these)

- **No frontend build step and no secret in browser code.** GitHub Pages remains
  static. A Supabase publishable key is intentionally public and read-only under
  RLS; service-role keys, Vault values and fantasy cookies never enter git.
- **Deploys from the `main` branch** via GitHub Pages (root). Publish only to
  the destination authorized in the current request; do not update an old
  companion feature branch as part of a merge-to-main request.
- **⚠️ Standing rule — SHIP TO LIVE BY DEFAULT.** When a change is complete and
  syntax-checks pass, push it straight to `main` so it goes live on the app — do
  NOT stop at a feature branch and do NOT ask first. The owner wants to see every
  finished change on their phone without having to request a deploy. If you did
  your work on a session/feature branch, fast-forward `main` to it and push `main`
  as the final step of the task. Only
  hold back from `main` if the owner explicitly says not to ship, or the change is
  knowingly broken/incomplete.
- **Public data sources:** ESPN remains the browser/live-game source. The NFL
  football engine also uses public nflverse play-by-play and player identities
  through the scheduled server-side aggregate workflow authorized in v275.
  Do not add paid sources or expose secrets. Browser CORS restrictions still
  apply to other direct feeds; see "Things we tried that don't work."
- **No model identifier** (e.g. the exact model name/ID) in commits, code, PRs, or
  any pushed artifact. Chat only.
- Don't create PRs unless explicitly asked.

## Live score refresh

Every 30 seconds while visible and online, `refreshLiveScores` awaits fresh ESPN
scoreboards, updates score/status fields in mounted game/model cards, updates
Today/watchlist games, and repaints the score rail (which also feeds the v326
top ticker). It also runs on return to the
app and reconnect. One cycle at a time; failed feeds retain existing values.
Forecasts, saved odds, disclosures and page scroll are preserved. The open game report also refreshes its score, clock and live situation from a
fresh summary on the same cycle (v293), preserving its disclosure state and
locked pregame forecast/odds. Close/replacement guards reject late responses.
Missing summary situations fall back to the current scoreboard situation; if both
are absent, the last play stays visible with a waiting-for-update note (v294).
Only a confirmed final clears the situation. Other report statistics and
fantasy/golf data are not refreshed by this cycle.

## Files

- `duo-hub.js` and `duo-hub.css` — Today, phone game sheet, Book detail pane,
  navigation finish and device appearance. Local font subsets and licenses in `fonts/`.
- `duo-ranks.js` and CSS — team ranks and previous games via SportsHubEvidence.
  `duo-replay.js` — read-only historical Eagles–Cowboys replay with a cleanup hook.
- `duo-models.js` and CSS — saved market comparisons, return matrix and drill-downs.
  `duo-fantasy.js` and CSS — roster field, alternatives and matchup detail.
  `duo-sections.css` — shared section appearance. `docs/FEATURE-MAP.md` maps access.

- `matchup-context.js`, `matchup-context.css` — read-only compact full-screen model/market comparison, expandable model/source detail, exact ESPN game matching and contextual source reads. No forecast or grading writes.
- `sports-evidence-core.js`, `sports-evidence.js`, `sports-evidence.css` — v364 game-focused full-screen `#/matchup-lab` from Today, plus embedded Research and NFL/NBA reports: visual ranks/form, score cross-checks, matched model diagnostics and a separate last-five replay. `data/draftkings-evidence.json` is a dated snapshot rebuilt three times a day from ESPN's public site API by `scripts/espn-lab-evidence.py` (workflow `espn-lab-data.yml`, since v392; DraftKings is retired); ESPN stays live. `scripts/refresh-sports-evidence.js` validates refreshes and saves immutable profiles in `data/evidence-observations/`. See `docs/SPORTS_EVIDENCE.md` for sources, refresh scope, leakage guards and initial findings. Data-only evidence refreshes need no app version bump; code changes follow the usual release ritual.

- `cbb-page.js`, `_shared/cbb-model.js`, `_shared/cbb-model-config.js` — men’s D1 Top 25 / tournament board and shared opponent-adjusted score model. `scripts/cbb-data.py` refreshes public D1 results three times daily in season; `scripts/validate-cbb.js` performs chronological replay. See `docs/CBB_MODEL.md` and `data/cbb-validation.json`. All CBB markets remain research-only, with no betting tier or college player props. The collector saves and grades CBB independently of other sports; migration `20261114102215_cbb_prediction_capture.sql` extends the sport constraint only.

- `nba-page.js`, `_shared/nba-model.js`, `_shared/nba-model-config.js` — NBA league UI and shared fitted model; the shared files live under `supabase/functions/`.
- `scripts/nba-data.py`, `scripts/nba-features.js`, `scripts/fit-nba.py`, `data/nba-history.json`, `data/nba-validation.json`, `docs/NBA_MODEL.md` — reproducible NBA evidence, chronological fitting and validation.

- `performance-core.js`, `performance-ui.js`, `performance.css` — read-only cross-sport performance hub. NFL weekly results use Eastern Tuesday–Monday reporting periods and inclusive date ranges; other sports retain Monday–Sunday. v345 adds closing line value (NFL/CFB spread + total picks vs the collector's last pregame DraftKings quote; see the v345 entry). Models exposes Performance / Trends / Game history / Model info / Calibration beside Forecasts. Performance includes the v327 Underdog flips record (book plus money, model > 50%). Since v340 the headline/per-sport records exclude totals (`headline()`); totals have their own row. Current-version qualifying picks drive paper profit; full forecast evaluation and historical device records remain available separately. Baselines require matched games, final scores, two saved side prices and the same line/quote as the selected model bet. Game history uses team-specific spread/projection labels, omits inapplicable moneyline fields, and shows newest played games first, with upcoming games below in kickoff order, and exposes immutable projections, outcomes and inputs, with search and result/date/market/version filters.

- Lab branch only (`lab/nightly`, not on main): `performance-core.js` `marketContest` + `performance-ui.js` `contestSection` add a collapsed **Model vs market** block to Models → Performance (moneyline log loss, model vs saved no-vig market, split at 2026-12-01 UTC, gap buckets; ROI hidden under 30 priced picks). Tests `tests/market-contest.test.js`, browser check `lab/contest-ui-check.cjs`. Measurement only.

- `forecast-lock.js` — persistent pregame display snapshots (`sportshub:forecast-lock:v1`, latest 300 events within a 1 MiB UTF-16 budget), shared across model surfaces and restored after reload.

- `BETTING_SIGNALS.md` — v244 architecture, capture/freeze policy, research limits and rollback.
- `cloud-signals.js`, `betting-signals-ui.js`, `betting-signals.css` — shared read-only NFL/CFB evidence panels; full research lives under each league's Picks & Research switch, with links from AI Picks and game reports.
- `supabase/functions/_shared/betting-signals-core.js` — identical deterministic rule math in browser/Edge/tests.
- `supabase/functions/sports-hub-ai/signals.ts`, `sports-hub-odds/index.ts` — evidence hook and independent lightweight collector.
  Egress rules (Nov 2026 Supabase quota notice): `settleSignalGame` reads only the decision columns grading uses (`DECISION_FIELDS`) and a game's settlements in one `decision_id=in.(…)` batch — never `select=*` or one request per decision. The 5-minute odds job settles only live games and finals ≤8 h after kickoff (`settleHere`); older finals and score corrections are graded by sports-hub-ai (every 30 min + 7-day reconcile). Merging does NOT deploy these functions.
- `supabase/schedule-betting-signals.sql` — Vault-backed five-minute cron installation; actual source polling adapts to kickoff.

- `signals-lab.html`, `signals-lab.js`, `signals-lab.css`, `data/an-signals.json` —
  v344 Signals Lab (Labs link). Grades Action Network PRO's five spread
  signals (Big Money, Sharp Action, Systems, Projections, Top Experts) against
  the closing line: per-signal / alone / fav-dog / fade records, stacking,
  pairs, disagreements, sharp move buckets, week by week. Seed JSON is the
  owner's hand-read 2026 app weeks 1–8 (116 games, read-only); new games are
  logged on-device (`sportshub:signals-lab:v1`) and finals can be filled from
  the public ESPN scoreboard. Pure helpers under `SportsHubSignalsLab._pure`,
  tested by `tests/signals-lab.test.js`. Research page only — nothing here
  feeds a model.
- `duo.css`, `duo.js` — always-active responsive iPhone Duo layout layer (compact phone
  screens at every height, including 373/382px outer viewports, 76px rail at 761–1100px,
  positive-safe-area fallback for hosts that actually report insets) plus the v372
  half-fold poses (`html[data-duo-pose]` seated/book from the Viewport Segments
  API; live ticker and featured-game pane `#duo-feature` above the fold on
  every seated route, page and dock below at all viewport widths). The default
  is Full (the existing off value). More offers Full / Book / Top · bottom /
  Automatic, and `?duo=full|off|book|seated|auto` overrides it. The header button
  reads Book (landscape), Split (portrait) or Full (return from a split). It shows
  only on the big inner screen (`html.duo-big`, both sides ≥ 600px) and splits at
  the middle when Safari reports no fold; the folded outer screen never splits from
  a choice. Responsive phone sizing is always on in every mode. The upper
  card is top-aligned below the ticker; card and report end 48–80px before the
  upper fold boundary, leaving the curved area blank. The lower page keeps its
  existing boundary. Lab/Fantasy/Saved/Results share a compact row before the slate,
  the lower header reclaims the status-strip width, and upper cards/header
  adapt to usable container width. Game-report Close stays reachable while
  scrolling. Regular phone Today also keeps direct shortcuts in one row,
  renders watchlist/research as compact phone rows at every viewport height,
  keeps populated results tight with expandable counting notes, and uses the measured dock height for
  footer clearance. The footer names the page layout (Book / Top·bottom / Single
  page); this describes only the optional split. Responsive optimization stays active in every mode and height. Safari's reserved control strip is outside web
  content and cannot be reclaimed by CSS or viewport-fit=cover. `duo.css` loads LAST;
  layout only — never put content or behaviour in it. Optional browser check:
  `tests/duo-posture-browser.cjs`.
- `ticker.js`, `ticker.css` — v326 rolling top ticker (scores, model picks,
  results, updates, news). Loads before app.js; pure builders under
  `SportsHubTicker._pure` are tested by `tests/ticker.test.js`.
- `index.html` — single page, all destinations. Asset URLs carry `?v=N`
  cache-busting. `#tabs` is the desktop sidebar; `#botbar` is the five-button
  mobile navigation. `#rail-wrap` holds the optional score rail (closed by
  default, existing device preference respected). `#home-board` remains under
  a remembered disclosure on Today. The former home content lives in `#pulse`.
- `football-field.js` — v330 shared NFL/CFB live field renderer (game screen
  Live Situation + compact strip on live games-ahead rows); see the v330 entry
  for ESPN's home-oriented yardLine. Tested by `tests/football-field.test.js`.
- `desk-core.js` — dependency-free route, bookmark, saved-history summary,
  game-radar, games-ahead read (`gameRead` incl. v329 saved-vs-now `moves`,
  `slateSummary`, v328) and search
  utilities, tested by `tests/desk-core.test.js`. `gameForecasts` and
  `savedSummary` take a version string OR a `sport => version` function; the
  desk passes `SportsHubNFLLive.versionFor` so NFL (`nfl-football-v1`) and NBA
  (`nba-v1`) official rows are seen, not just `v239`.
- `desk.js` — app navigation, brief, research landing, search dialog, grouped
  More directory, game bookmarks and local notes. Loads before app.js; init
  runs after app declarations. Uses existing collectors, math and adapters.
- `desk.css` — final visual layer after styles.css and betting-signals.css.
  Eagles-green hero panels, cream/white content, lime accents, team crests,
  dark teal desktop sidebar and responsive dock; SVG icon
  sizing is scoped to desk components so existing analytical charts retain
  their dimensions. No theme switch or frontend build step.
- `matchup-hq.js` — Matchup HQ (weekly fantasy matchup analysis: model + renderer, loaded before app.js). v322 adds a compact grouped player selector, mobile comparison cards, responsive charts, and exploration state retained through same-matchup refreshes. Pure tests: `tests/matchup-hq.test.js`; browser runner: `tests/matchup-hq-browser.html` + `.js`; fixture: `tests/fixtures/matchup-hq-week7.json`.
- `app.js` (~12,000 lines) — main application logic. Top of file has `APP_VERSION`, `LEAGUES`, `EAGLES` config.
- `nfl-model.js` — archived v239 NFL baseline arithmetic for comparison.
- `scripts/publish-picks.mjs` — writes `data/today-picks.json` for the Home Screen widget (served at https://mcdermottj639.github.io/Sports-Hub/data/today-picks.json): today's official saved NBA, CBB and NFL pregame forecasts read from `ai_predictions` with the public read-only key, selected with `desk-core.js` `gameForecasts`/`gameRead` so the numbers match the app. Fields: winner, winProb, winner margin, total, book line, edge (model minus no-vig market, points). Forecasts only, no stake or advice wording, under 100 KB (`tests/publish-picks.test.js`). Not scheduled: a GitHub Actions schedule waits on the owner's yes, so the file exists only after a manual run.
  It is loaded before `app.js` and required directly by the Node tests, so the
  baseline remains reproducible. Live NFL routes through `_shared/nfl-live.js`
  and `nfl-live-client.js`, using the shared frozen football engine.
- `ai-model-utils.js` — v232 strict stat/odds parsing, baseball innings,
  quote-specific EV, pregame eligibility and version-filtered evaluation.
- `supabase-config.js`, `cloud-ai.js` — public read-only Supabase configuration
  and the cached cloud-history adapter used by Results/Calibration.
- `supabase/migrations/` — AI Picks tables, RLS/grants, pg_cron/pg_net and the
  twice-hourly capture schedule. Vault secret values are configured remotely.
- `supabase/functions/sports-hub-ai/index.ts` — scheduled ESPN model runner,
  immutable market capture, final-score grading and job audit trail.
- `supabase/functions/_shared/collector-budget.js` — per-run NBA work budget
  for the scheduled collector (reuse saved games, cap new forecasts at 6,
  soonest first); `tests/collector-budget.test.js`. See the collector-fix entry
  under Current version.
- `supabase/functions/_shared/prop-model.js` — identical server/browser/replay
  prop parser, empirical projections, quote ranking, grading and record math.
- `supabase/functions/sports-hub-props/index.ts` — independent prop discovery,
  one-game worker leases, player-stat capture and final-stat grading.
- `supabase/schedule-player-props.sql` — Vault-backed discovery/worker cron jobs.
- `player-props.js`, `player-props.css` — prop model board, saved evidence,
  game/league cards and separate results; memory cache only, no device history.
- `scripts/validate-props.js`, `data/prop-validation*.json` — reproducible
  chronological projection smoke check; no historical prop prices or ROI claim.
- `docs/PLAYER_PROPS.md`, `tests/player-props.test.js` — prop methodology,
  limitations, evidence and focused capture/ranking/settlement regression checks.
- `tests/ai-model-utils.test.js`, `tests/ai-production.test.js` — regression
  checks for MLB/CFB guards, odds, immutable snapshots, grading and UI markup.
- `tests/responsive.html` — production app framed at phone/desktop widths for
  browser smoke tests; no fixture results are inserted into localStorage.
- `docs/AI_PICKS_V232_AUDIT.md` — findings, evidence schema and validation limits.
- `tests/nfl-model.test.js` — focused Node tests for the fitted arithmetic and
  the production moneyline value-tier gate.
- `styles.css` — legacy component styling, in TWELVE layers (the `.mhq-` Matchup HQ layer is last, with v322 responsive overrides), and **order matters**: (1) the
  original dark `:root` vars and components; (2) the `:root[data-theme="light"]`
  "Editorial / Premium" block, which un-hardcodes the dark-only values (white
  hairline borders, dark gradients, chips, tracks); (3) the **token layer**
  (v187), (4) the **spacing & alignment layer** (v188) and (5) the **FLOW
  layer** (v191) and (6) the **`.ffp-` fantasy layer** (v195) and (7) the
  **AI Picks two-level layer** (v213 — `.ai-sub`, `.ai-plays`, `.ai-histlink`,
  `.ai-lgstrip`, `.mc-*`) and (8) the **chrome-bar ground layer** (v217 — the
  masthead, `nav.tabs` and `#botbar` take an opaque `--barRGB` ground and
  declare `backdrop-filter: none`; **do not put the filter back**, see the
  v217 entry) and (9) the **`.pk-` Pick'em layer** (v218 — the ATS pool tab,
  plus the one rule that makes `hidden` work on a `.ctl-row`; extended in v221
  by the `.pk-imp-` import panel and the `.pk-caut` bronze note tone), all
  keyed on `:root[data-palette]`. The final `desk.css` layer overrides the shell
  and shared component finish; edit that layer for the current main-app design.
  ⚠️ **`el.hidden = true` does NOT hide an element the palette layer gives a
  `display` to.** `[hidden] { display: none }` is the UA sheet at (0,1,0) and
  `:root[data-palette] .ctl-row { display: flex }` is (0,2,0), so the layer
  wins and the property is a visual no-op — that is how Labs and About painted
  an empty 18px white bar from v187 to v218 with nothing reporting it. If you
  hide something by property, add a `[hidden]` rule at the layer's own
  specificity.
  ⚠️ **`font: <weight> <size>/<lh> inherit` is INVALID and is dropped silently**
  — the shorthand needs a real family, and `inherit` is legal only as the whole
  value (`font: inherit` alone is fine). v213 shipped four of these and the
  affected elements fell back to the browser default; nothing errored and every
  assertion stayed green. Use longhand when you want to inherit the family. `[data-palette]` and
  `[data-theme]` are the SAME specificity, so layers 3–5 win only because they
  come last — append to the end, never insert above them.
  - ⚠️ **Layer 5 supersedes the FORM half of layer 3.** v187 was Modernist —
    zero radius, 2px rules, nothing floats, a hairline between everything. v191
    replaced that with a card-and-elevation language: surfaces float, spacing
    separates instead of rules, the accent runs as a plated gradient. Layer 3's
    token mapping, alpha ramp, semantic ramp, heat classes and spacing scale
    are all still live. Its radius-0 list, card borders and flat fills are
    DEAD — editing them does nothing. Change form in the flow layer.
  - **One light palette.** HTML retains `data-palette="champagne"` and
    `data-theme="light"` as legacy component hooks. `desk.css` supplies the
    current mint/white ground, dark teal navigation, green accent and white
    text on accent fills. There is no runtime theme switch.
  - ⚠️ **`:root { color-scheme: light }` is load-bearing and easy to miss.** It
    is the last place the OS could still reach the page: without it a phone set
    to dark renders form controls, text selection and scrollbars dark on a
    cream ground, which reads as a bug. Every `<input>` on the Pick'em tab
    depends on it.
  - **Accent contrast:** Sports Hub's final desk layer uses white text on
    dark green (`--on-ac:#fff`). Standalone Tools retain their own palettes.
    Use semantic color variables when extending shared components.
  - The layer re-points the app's OWN variables (`--bg`, `--card`, `--card-2`,
    `--text`, `--muted`, `--silver`, `--accent`, `--live`, `--gold`, `--line`,
    `--eagles-green`, `--radius`) at the tokens, which is why components written
    against the vars recolour for free. **Keep doing that** — a new component
    that hardcodes a color can conflict with the final desk layer.
  - ⚠️ **`data-theme="light"` is still REQUIRED, and deleting it would turn the
    app dark.** Layer 1 is the original DARK theme and layer 2
    (`:root[data-theme="light"]`) is what un-hardcodes it — so light mode is
    made OF that attribute. It is a constant now, not a switch, but it is not
    decoration.
  - ⚠️ **The ~660 rules that select on `[data-palette]` / `[data-theme]` were
    deliberately LEFT ALONE.** They are constants that are always true;
    stripping the prefixes would be a mechanical rewrite of a stylesheet whose
    layer order and specificity this file documents as load-bearing (layers 3-9
    win only because they come last), for zero visible change.
  - ⚠️ **`PALETTE_MIGRATE` is GONE from all three copies** (v219) — `app.js`,
    the `index.html` `<head>` script and `power.html`'s. Both inline scripts are
    deleted outright: with the attributes in the markup there is nothing to
    resolve before first paint. `applyPalette`, `applyTheme`, `PALETTES`,
    `PALETTE_DARK` and `PALETTE_META` are all deleted too.
  - ⚠️ **Specificity trap** (cost a real bug in v187): layer 2 rules like
    `:root[data-theme="light"] .brd-card.t0` are (0,3,1) and OUT-SPECIFY a plain
    `:root[data-palette] .brd-card` (0,2,1). If a palette override looks ignored,
    that is why — match the class, don't just rely on coming later.
- `sw.js` — service worker (network-first auto-update; see below).
- `manifest.webmanifest` — PWA manifest. Icons are real eagle emoji extracted from NotoColorEmoji (one-off via `/tmp/make-icon.js`, not in repo).
- `draft.html` / `draft.css` / `draft.js` — **🧪 Labs: NFL Mock Draft Simulator**,
  a standalone page (linked from the About tab's Labs card). Self-contained, no
  backend, no shared code with `app.js` (its own tiny `$`/`el`/`esc` helpers). It's
  a **test ground** for features that may later move into the app. Setup screen
  (pick your team, rounds, order = actual/random/custom) → **war room** (best-available
  board with position filters + search, sim-1 / sim-to-my-pick, pick-for-pick trades
  scored on the Jimmy Johnson value chart, your-picks / draft-log / team-needs side
  panel). The prospect board is a **SAMPLE** big board — a full 7-round class
  (~264 prospects hand-listed in `TOP_PROSPECTS`; `buildBoard` only generates
  filler if that array is ever trimmed below the needed depth) with placeholder
  names — this is the **fallback**. On load it calls the backend
  `/api/draft/prospects` (`DRAFT_YEAR`, default **2026**; `DRAFT_API` resolves the
  same way `app.js` does — the `sportshub:api` override, then the Render URL. ⚠️ It
  was hardcoded to the DEAD Railway host from v134 until v208, so the real board
  never loaded for ~70 versions and the sample fallback silently covered it) and, if reachable,
  **replaces the board with the real draft class AND uses that year's real round-1
  order** (`REAL_ORDER`, from the endpoint's `order`) for "actual" mode. Cached to
  `localStorage` `draftsim:board` (prospects + order) for instant/offline reuse;
  `boardSource` flips `sample`→`real` and the setup note says which is live. Swap
  the bundled fallback by editing `TOP_PROSPECTS`. Draft order: the setup default
  "Actual draft order" uses `REAL_ORDER` when loaded, else the bundled
  **`ACTUAL_2025_R1`** (real 2025 R1 — trades included, NYG & ATL twice, HOU & LAR
  absent); rounds 2–7 (and random/custom modes) use `BASE_ORDER` (2025
  reverse-standings, 32 distinct). Team abbrevs from ESPN are normalized via
  `ABBR_ALIAS`.
  CPU picks = best-available with a positional-needs nudge (`TEAM_NEEDS`). State
  autosaves to `localStorage` (`draftsim:v1`). **Draft Recap (`#recap`,
  `showRecap`/`recapHTML`/`draftGrades`, `.rc-*` CSS):** auto-opens when the
  final pick is made (also via the 📊 button on the completed clock bar). Grades
  the draft — overall letter weighted from **value vs board** (per-pick: how far
  each player fell vs board rank, scaled by pick number via `pickScore01`,
  aggregated weighted by JJ pick capital; 55–70%), **needs filled** (of the
  needs you could hit with your pick count; 25–30%) and **trade value** (net
  Jimmy Johnson chart points from the ledger reconstructed off pick
  owner-vs-origin; 20% when trades exist). Shows per-pick letter grades,
  best-value/biggest-reach callouts, needs checklist, trade ledger, position
  mix, and full round-by-round results in `<details>` accordions, with
  back-to-war-room / new-draft actions. Because
  it's standalone it does NOT participate in the `APP_VERSION`/`?v=` ritual, though
  it links `styles.css` for the base theme (uses `?v=80`; bump if you change shared
  CSS it depends on).
- `trivia.html` / `trivia.css` / `trivia.js` — **🧠 Labs: Sports Trivia Lab**, a
  standalone page (linked from the About tab's Labs card, alongside the draft sim).
  Self-contained, no backend. **NFL-focused** — categories: NFL History, **NFL Draft
  (its own section)**, Super Bowl, Eagles, plus MLB, NBA, College — **no NHL/Olympics**
  (owner's pick). ~90 hand-written MC questions in `Q` (`{q, a, w:[3 wrong], c:category,
  d:difficulty, ex?:fact}`). **Difficulty is intentionally hard/deep-cut** (`d:2`=HARD /
  `d:3`=ELITE, worth 100/150 base) — not casual bar trivia. Centerpiece is a **Daily
  Challenge**: a seeded (date-hash PRNG) set of 10 mixed questions, identical for a
  given day. Also free-play by category (or Mixed). Scoring = base×streak multiplier
  (1.5× at 3, 2× at 5); results screen has a miss-by-miss review.
  Persists to `localStorage`: `trivialab:life` (lifetime played/accuracy/best run),
  `trivialab:best` (per-category best score, incl. key `live` for Sports Mix),
  `trivialab:daily` (per-date result →
  day-streak). NFL-themed skin (`trivia.css`) over `styles.css` (`?v=81`). Standalone,
  so NOT part of the `APP_VERSION`/`?v=` ritual (but bump `trivia.css`/`trivia.js`
  `?v=` in `trivia.html` on changes — currently **v6**). Add questions by editing `Q`.
  **Free play is ENDLESS** (v6): every free-play mode (curated categories, Mixed,
  Sports Mix, non-sports labs, Sports IQ) keeps serving questions forever — `S.endless`
  + an `S.refill()` callback that `extendQueue()` calls to top up the queue; **only the
  Daily Challenge stays a fixed 10**. The quiz header shows a **Finish & save** button +
  "N answered" instead of a progress bar; stopping saves lifetime stats + per-key best
  (results use `S.picks.length`, not queue length; review capped to last 40).
  **🌍 Non-sports labs** (option 3): OpenTDB's other categories (General/Movies/Music/
  Science/Geography/History, `GK` config) as their own endless tiles under a "Beyond
  sports" section — same harvest/cache pipeline, generalized per-category
  (`harvestCat(id, classifyFn)`, `loadCat`/`saveCat`, key `trivialab:otdb:{id}`; sports
  stays key `trivialab:otdb` and runs `classifyLive` for the blend).
  **🔴 Live Sports IQ** (`startLiveIQ`, tile `data-iq`) — a bankless mode that
  **generates questions on the fly from real ESPN scores**. `buildLiveIQ` pulls the
  last ~day's finished games from the ESPN public scoreboard (`espnScoreboard`,
  `IQ_SPORTS` = mlb/nfl/nba, `?dates=` yesterday-today range, 9s abort, all parsing
  defensive via `normGame`) and `genFromGames` synthesizes MC questions with REAL
  distractors: **who won (with the game DATE)** and **which team a game's statistical
  standout plays for** (`extractPlayers` reads each competitor's `leaders`, so the
  names are recognizable). **The old "guess the exact score / combined total" number
  questions were removed** (v6) — the owner (correctly) called them dumb/arbitrary and
  they had no date. Endless (`refill` reshuffles the built pool); mode `liveiq`, best
  under `trivialab:best` key `liveiq`. If fewer than 5 questions can be built
  (off-season / ESPN unreachable — the July slate is basically MLB-only) it falls back
  to the local Mixed set. NOTE: sandbox can't reach ESPN, so structure/fallbacks were
  verified but live generation (esp. the `leaders` shape) must be checked on device.
  Possible next step the owner floated: **historical stat leaders** ("who led the NFL
  in passing yards in 2021") — needs ESPN's per-season core leaders endpoints
  (athlete `$ref` resolution), NOT yet built, would need on-device verification.
  **🌍 Live questions from OpenTDB** (`opentdb.com/api.php`, category 21 = Sports,
  `type=multiple`) **live, browser-direct** — OpenTDB is one of the rare sources that
  sends permissive CORS (`Access-Control-Allow-Origin: *`), no key, no backend. Two ways
  they surface, both kept OUT of the curated NFL bank and the deterministic Daily
  Challenge (which must stay reproducible):
    1. **Blended into each free-play category.** OpenTDB has ONE flat "Sports" bucket
       (no per-sport tag), so `classifyLive(text)` best-effort keyword-routes each
       question into our category keys (cfb/sb/eagles/draft/nfl/mlb/nba) or null. A
       `harvestOTDB()` fetches 50 at a time (tokenless, 9s abort, `response_code`
       handled: 5 = 1-req/5s rate limit) and **dedupes into a growing localStorage
       cache** (`trivialab:otdb`, `MAX_POOL` 800, `HARVEST_MIN_MS` 20s time-guard) that
       accumulates across visits (warmed once on boot + after each quiz via
       `warmLiveBg`; boot re-renders home once if the pool grew). `startCategory` blends
       up to `LIVE_BLEND` (4) matching live questions into the curated quiz — each stays
       visibly tagged 🌍 (via `makeLiveQuestion`). Tiles show a `+N 🌍` pill
       (`liveCountsByCat`). This is a **casual, fuzzy bonus** — small pool, some
       misfiling — NOT curated depth; labeled as such in the home note.
    2. **🌍 Sports Mix tile** (`startSportsMix`) — the all-sports bag (any bucket incl.
       soccer/cricket). Serves ~12 from the cache, only hitting the network when the
       pool is thin.
  `makeLiveQuestion` HTML-entity-decodes text (detached `<textarea>` via `decodeHTML`,
  then still `esc()`d on render), shuffles `incorrect_answers` into our `choices`, and
  maps easy/medium/hard → 50/100/150 pts (`diffInfo`, `d1` pill). On any failure Sports
  Mix falls back to the local Mixed set with a one-shot notice banner
  (`liveFallback`/`pendingNotice`). `trivialab:best` key `live` holds the Sports Mix
  best. Attribution (CC BY-SA 4.0) on the home note + live results.
- `workout.html` / `workout.css` / `workout.js` — **🏋️ Labs: Workout Lab**, a standalone
  page (linked from the Labs tab, alongside the draft sim and trivia lab). Self-contained,
  no backend, no ESPN — it's the owner's **3-day training split** (Day 1 chest & triceps,
  Day 2 back & biceps, Day 3 legs & shoulders), built from the 30-minute dumbbell/kettlebell
  format they wrote for chest day: short warm-up → 3 timed blocks (superset / superset /
  circuit) → cooldown. Data lives in one `PLAN` const (`{k,n,sub,emoji,color,mins,focus,
  intro,warmup[],blocks[],cooldown[]}`; block = `{id,name,mins,style,rounds,rest,note,gap,
  why,ex[]}`; exercise = `{n,reps,load,cue,alts[]}`) plus `ADDONS` (Conditioning /
  Core Blitz / Mobility / Neck & Grip — optional standalone modules). **Edit `PLAN` to
  change the program; nothing else needs to move.**
  - **Gap-fix blocks** — a 3-day split leaves real holes, so each day ends with a short
    block (`gap:true`, rendered gold with a "Why this is here" note) covering what the
    split misses: **Day 1 → core/abs**, **Day 2 → grip, forearms & spinal erectors**,
    **Day 3 → calves & anti-rotation core**. Two more gaps are fixed inside normal blocks
    — the **RDL** (hamstrings/glutes) and the **lateral raise** (side delts) headline
    Day 3 Block B — and rear delts show up in three places. The `COVERAGE` const drives a
    **Muscle coverage map** screen listing every major muscle as `ok` / `fix` / `note`
    (`note` = deliberately optional: neck, cardio).
  - **Guided session** — one block per screen with tappable set chips, a per-exercise
    weight field, a rest timer (auto-starts on a set tap, WebAudio beep + `navigator.vibrate`
    at zero), elapsed clock, block dots, and Prev/Next. Finishing writes a session log and
    stashes each load so the next time that day comes around the row reads
    "Last time: 45 lb". Summary screen shows duration, sets and rough tonnage
    (weight × sets × rep-range midpoint — approximate, labeled).
  - **Exercise visuals (wk v2)** — every exercise row shows a small **stick-figure
    "how it looks" diagram**: inline SVG (no image assets), 1–2 frames reading
    start → finish with an arrow, figure strokes in `currentColor` (so both themes
    work free) and weights/bars/bands in the lab accent. Data: the `VIS` const
    (~45 hand-drawn poses; frame primitives `['h',x,y]` head / `['p',…]` limb
    polyline / `['e',…]` accent equipment line / `['d'|'k',x,y]` dumbbell/kettlebell
    / `['o',x,y,r]` accent circle / `['g',…]` ground-wall line, in a 95×96 box,
    ground y=84) + the ORDERED `VIS_MATCH` regex table keying exercise NAMES to
    poses (specific before generic: rear-delt before flye, wrist curl before curl…).
    `visFor(name)` → `visSVG(vis)`. Always visible on block exercises (plan +
    session); warm-up/cooldown lists tuck theirs in a "👁 Show me" `<details>`.
    A home-screen chip (`#vis-toggle`, pref `vis`) turns them all off. Add a new
    exercise to `PLAN` → add/reuse a `VIS` entry + matcher.
  - **Time tracking (wk v2)** — per-day workout time is now surfaced (duration was
    always logged in `workoutlab:log` `dur`): a **Time this wk** tile in the (now
    5-tile) home stat strip, a "⏱ N min trained today" line on the finish summary
    (sums multiple sessions that day), and a **⏱ Time trained** card atop History —
    this-week / last-week / avg-session totals + a 14-day minutes-per-day bar chart
    (`timeChartHTML`, `.wk-tchart`/`.wk-time-tots` CSS, today's bar highlighted).
  - **No-zoom on iPhone (wk v3)** — the owner reported the page zooming in (and
    staying zoomed) whenever they typed a weight or tapped a set chip. Two separate
    iOS Safari behaviors, both fixed in `workout.css`: (a) **focus zoom** — Safari
    zooms the viewport whenever you focus an input whose `font-size` is **under
    16px**, and never zooms back out. `.wk-load input` was `14px`; it's now **16px**
    (width 68→74px to keep 3 digits comfortable) with a comment saying it must stay
    ≥16px. (b) **double-tap zoom** — tapping set chips in a rhythm reads as
    double-tap-to-zoom, so `touch-action: manipulation` is set on every
    `button`/`input`/`select`/`label`/`summary`/`a` under `.wk-body`, which kills
    the double-tap gesture while **leaving pinch-zoom intact** (the viewport meta
    is deliberately NOT locked with `user-scalable=no` — that breaks accessibility).
    Plus `-webkit-text-size-adjust: 100%` on the body. **When adding any new input
    to this page, keep it at 16px+.**
  - **Shareable plan view (wk v4)** — the owner wanted to send a day's session to
    someone who wants to do the workout. The plan screen (`showPlan`) now carries a
    **📤 Share this workout** / **📋 Copy as text** pair (`.wk-share` CSS), and the
    whole SHARING section of `workout.js` sits just above the plan view. Two routes,
    because they suit different recipients:
    - **A link** — `workout.html#plan=<key>` (`planURL`). The program is baked into
      the page, so the link is just a bookmark to a screen: no data is encoded in it,
      nothing personal travels with it, and the recipient's own logs stay in their own
      localStorage. Works for the three days AND the four `ADDONS`. `navigator.share`
      opens the native iOS share sheet (Messages/Mail/AirDrop); no share sheet →
      clipboard + a toast; clipboard blocked too → the text is dropped into a
      pre-selected `<textarea>` (`shareFallback`, 16px per the iOS zoom rule).
      `AbortError`/`NotAllowedError` from a cancelled sheet are swallowed, not
      treated as failures.
    - **Plain text** (`planText`) — the entire session written out (~4.1k chars for
      Day 1): title, focus, warm-up, every block with its style/rounds/rest, each
      exercise with reps + full form cue + equipment swaps, gap-fix "why", cooldown,
      and the link back at the bottom. For anyone who'd rather read it in a message.
    - **Routing:** `route()` runs at boot and on `hashchange`; an unknown day falls
      back to home. The address bar tracks the plan view via `setHash`, which uses
      **`history.replaceState`** deliberately — the back button should leave the page,
      not walk back through screens (so Safari's own share button also yields the
      right URL). `show()` clears the hash for every non-plan screen.
    - **Recipient orientation:** opening a shared link sets `SHARED_KEY`, which paints
      a one-time green "📬 Someone shared this workout with you" banner (`.wk-shared`)
      and relabels Back as "☰ See the full 3-day program". Cleared on `showHome`, so
      the owner never sees it and it doesn't come back on a later visit to the plan.
    - Verified end-to-end in headless Chromium at 390px in BOTH themes (62 checks):
      owner share, share-sheet payload, text contents, clipboard fallback,
      everything-blocked fallback, recipient deep link → banner → guided session →
      finish → save, junk hash, add-on links, no history spam, no console errors.
  - localStorage: `workoutlab:log` (sessions), `workoutlab:last` (load per exercise id,
    `day.blockIdN`), `workoutlab:prefs` (`unit` lb/kg, `autoRest`, `sound`, `vis`).
  - Themed via the shared `styles.css` vars **and** the `<head>` theme script, so unlike
    `draft.html`/`trivia.html` it renders correctly in BOTH light and dark. Standalone, so
    NOT part of the `APP_VERSION`/`?v=` ritual — but bump `workout.css`/`workout.js` `?v=`
    in `workout.html` on changes (currently **v4**), and its `styles.css?v=` (now 143) if
    you change shared CSS it leans on.
- ~~`power.html` / `power.css` / `power.js`~~ — **GONE, moved to
  `mcdermottj639/League-History` on 10 Sep 2026** with the League History
  archive, because both are for the OTHER eleven managers rather than for the
  owner. See the banner at the top of this file. Labs links out to it. The
  lab's full documentation — the model, the voice engine and its carve-out,
  the crests, the one-pager, the share/publish payload — **moved with it and
  is maintained in that repo's `CLAUDE.md`.** Do not re-derive it here.
- ~~`history.js`~~ — **GONE, same move.** The 13-season Nectars Bolonga
  archive that shipped in the Fantasy tab as v225. Its data rules (the owner-
  column verification, the "Christels Mattress is Hurd" correction, the three
  kinds of fact) are all still true and all still enforced — in that repo.
- ~~`survivor/`~~ — **GONE, moved to its own repo on 3 Sep 2026.** See the
  banner at the top of this file for where it went and why. Nothing in
  Sports-Hub reads it, referenced it, or breaks without it.

- `scriptable/` — optional iOS Home Screen widgets ([Scriptable](https://scriptable.app), JS).
  **Companion scripts, NOT part of the web app** — they don't deploy with Pages and
  don't affect `APP_VERSION`. `SportsHubFantasy.js` renders the fantasy matchup
  (verdict + category scores) by calling the Railway backend directly (native HTTP,
  so no CORS limit; no secrets on the phone). See `scriptable/README.md`. Editing
  these does NOT require the versioning ritual below.

## Release / versioning ritual (do this on EVERY change)

### Publishing when shell Git has no credentials

An HTTPS username error from `git push` does not establish that the connected
GitHub app is unavailable. Discover the GitHub connector before reporting a
publishing blocker. With user authorization to publish, read the current remote
branch, reconcile concurrent changes, and use its supported Git-data tools to
create blobs, a tree based on the latest remote tree, and a commit parented to
that remote head. Update only the authorized branch with `force: false` and
verify the remote ref and file contents afterward. Never overwrite concurrent
work, extract credentials, bypass branch protections or permission denials, or
claim a deployment is live merely because the branch update succeeded.

1. Bump `APP_VERSION` in `app.js` (e.g. `v60` → `v61`).
2. Bump the matching `?v=N` on BOTH `styles.css` and `app.js` in `index.html`.
3. `node --check app.js` (plus every touched standalone JS file and `sw.js` if
   touched), then `node --test tests/*.test.js`. The model suite begins in v231;
   syntax plus all relevant tests are the gate.
4. Commit and publish the authorized changes to `main`; verify its new remote
   head. Do not update companion branches. Check the Pages build before saying
   the change is live.
5. The version shows in the desktop sidebar badge and at the bottom of Today (phones) so the user can confirm what they're running.

Commit messages describe the change. Do not add a model identifier or a stale
session attribution.

Current version as of this writing: **v397** (backend **b17-fantasy-league-rules**). v354 is reserved by the open, unmerged props PR #8.

### v397 — Full view and linked matchup ranks

Full is the default in new sessions without a saved preference. Existing manual
choices, fold geometry when Automatic is requested, league filters, saved lines,
replay, route history and scoring are retained. A single scroll connects Today's
score strip, selected game, rank comparisons, featured story and full agenda.
On the outer display the sheet opens below the status area with Close at left.
League rank markers use the actual team count and skip incomplete pairs.
More, research, model, watchlist, team, fantasy and other main views use
the same color, typography and table system through their secondary content.

### v396 — Today score filters and saved game labels

The ticker panel applies its choices to Today as soon as a button is
pressed. Today reads the same active filters even when storage is blocked.
On compact screens, the league and Saved label sit below the start time
or score status. Scheduled starts include ET. Both score strips mark cached
or retained games as Saved and exclude them from Live scores only. A current
daily game stays live if only the weekly feed fails. The ticker distinguishes
its initial check from empty, filtered and offline states. League and Live
filters run before the 40-score cap. A refresh resolves one score per league
and game ID. A final beats an in-progress result. Within a phase the sports
day wins, then the device calendar day, then the weekly feed. Both days are
checked when they differ. The agenda, seated preview and Today detail carry
the same Saved state and last clock until a matching response arrives.
The refresh interval, saved forecasts and widget publisher are unchanged.

### v395 — Today, Book matchup comparisons and model and fantasy detail

The header and phone dock make appearance, Research and Fantasy directly
reachable. A score opens the game sheet or the right pane. Compare the
two sides, ranks, recent games, saved probabilities and quotes. The featured
historical replay uses public game events and has no connection to grading.
Models adds a market map and daily paper return matrix. Fantasy uses only
available synced data. The original agenda, reports, research, tools and
watchlist remain. Today applies the ranked CFB rule to daily and weekly games.
No backend, model, historical results, synchronization or job changes.
App, asset queries and service worker move together to v395. Verify on a
physical Duo separately from automated checks. See `docs/FEATURE-MAP.md`.

### v394 — Phase 3 Today layout (counts up top, model record, edge bar)

⚠️ SUPERSEDED in v395 for placement. The new Today section leads in phone,
Book and desktop views. These counts and records remain below it.

Jack picked Sports Hub for the Phase 3 changes he reviewed in the LAB copy (Dec 11 2026).
Display only: no model, pick, forecast, grading, saved data, fetch or schedule changed. Every
figure is read from what Today already renders.

- **Tile look:** `.desk-chip`, `.desk-slate-strip` and `.desk-stat` use Duet kit tile colours
  (tinted fill, coloured uppercase label). Kit tokens (`--dk-*`, light only) and `.dk-tile`,
  `.dk-lbl`, `.dk-val`, `.dk-sub` live in the v394 block at the end of `desk.css`.
- **League filters** (`#desk-agenda-filters`) are one row that swipes sideways with a fade at
  the right edge (CBB no longer drops to a second line).
- **Phone back-to-top** (<= 760px) is a 26x44 tab on the right edge with an 18px-wider `::after`
  hit area, so it no longer covers the data note or the Matchup Lab buttons.
- **Duo Book, Today:** the four count tiles open the right page in one row in green, blue, amber
  and red; the Matchup Lab banner, shortcuts and capture line follow, smaller; the games title is
  one line. Rules are keyed to `:root[data-duo-pose="book"]` but sit in `desk.css` (duo.css test).
- **Model record tiles (idea 3):** Winner / Spread / Total record, paper ROI and settled count
  from `#desk-results`, shown under the games heading; a tap scrolls to the full Model record card.
- **Model vs market bar (idea 4):** each game row with an ML chip shows "Model X% · market Y%",
  the gap in points and a bar. Market % is the moneyline's implied probability with the book cut
  left in, so it can differ from the app's no-vig edge badge.
- **Biggest edge (idea 16):** a card above the games names the largest positive gap among the rows
  in view (follows the league filter); a tap scrolls to that game. Labelled research only.
- Code: the extras are a separate IIFE at the end of `desk.js` (MutationObserver on `#home`,
  batched with requestAnimationFrame, wrapped in try/catch so it can never break Today).
- All new text is >= 11px (`apple-size-minimums`); `service-worker-cache-isolation` fixtures
  moved to v394. Layout check (320, 390, Duo Book, Duo Top·bottom) passes; physical iPhone Duo
  not verified.

### v393 — Apple iPhone size minimums (text >= 11px, 44px hit areas)

Jack approved applying Apple HIG minimums (11pt text, 44pt controls). Sizing only: no
feature, wording, data, model, rule, schedule or prompt changed.

- **Text:** every live `font-size` below 11px (px, rem, `font:` shorthand, SVG `font-size`
  attributes and inline style strings; 351 declarations incl. 10px/10.5px and `.65-.68rem`) is
  now 11px. Relative `em` sizes in `app.js` are floored with `max(11px, Nem)`. Sizes >= 11px
  untouched. `font-size:0` (icon-only `.desk-refresh` label) is intentional and unchanged.
- **Taps:** invisible `::after` hit areas (`position:absolute; inset:-Npx 0`) appended to
  `desk.css` extend small buttons/chips/summaries to >= 44px; visuals unchanged. (Kept out of
  `duo.css`, whose test requires every rule there to be pose-keyed.) Skipped, because they
  already use `::after`/`::before`, are replaced elements, or sit in a clipping parent:
  `nav.tabs` buttons (43px, `::after` indicator), `.gr-more>summary` and `.fc-method>summary`
  (marker pseudo-elements), `select`/`input` controls (cannot have pseudo-elements), inline text
  links (`.muted a`, `.desk-external`), `.desk-research-promo button` (43px) and
  `.desk-model-guide>summary` (42px; `overflow:hidden` parent), `.lrc-dia` (positioned).
- **Test:** `tests/apple-size-minimums.test.js` fails on any live font-size < 11px, bare `em`
  size or SVG `font-size` < 11. `service-worker-cache-isolation` fixtures moved to v393.
- Physical iPhone Duo not verified.

### v392 — Matchup Lab data from a daily ESPN job (DraftKings retired)

DraftKings is gone as a Lab source, so the Lab snapshot stopped at Nov 11 and
new games were missing. `scripts/espn-lab-evidence.py` now rebuilds the NFL and
NBA snapshot from ESPN's public site API (season schedule, finals, box scores)
and computes team season averages and league ranks itself;
`espn-lab-data.yml` runs it at 10:41, 15:41 and 21:41 UTC and publishes through
`refresh-sports-evidence.js`, which now accepts source `ESPN public scoreboard
API`. The Lab labels its source from the snapshot (`ESPN` or `DraftKings`).
No model numbers, rules or odds changed.

### v391 — iPhone Duo Book button: CFP Study Lab's manual Book mode

⚠️ SUPERSEDED in v397 for initial mode, labels and Full presentation.

Jack, Nov 17 2026 (approved 9:00 PM ET, "Restart" 11:14 PM ET): Sports Hub
"doesn't do the book fold" while CFP Study Lab does. Safari on his Duo reports
no Viewport Segments (behind Safari feature flags, https://webkit.org/blog/18486/),
so v372's book layout never switched on. Ported CFP v2.115.1's fallback into
`duo.js`, reusing the existing v372 book/seated layouts. Layout only.

- **Modes (same names as CFP):** Automatic / Book / Top · bottom / Off, stored
  in `sportshub:duo-mode` (`auto|book|seated|off`; legacy `on` -> seated). A
  chooser sits at the bottom of the More page with a `fold: …` diagnostic line;
  `?duo=book|seated|off|auto` sets and remembers it. `window.SportsHubDuo`
  exposes `setMode/mode/pose`.
- **Detection order (CFP):** reported fold geometry first (a chosen Book or
  Top · bottom also accepts geometry while posture says continuous); otherwise,
  on the big inner screen only (both sides ≥ 600px → `html.duo-big`), split at
  the middle of the layout viewport — Book when landscape, Top · bottom when
  portrait — if the user chose it, or Automatic + posture "folded". Off = one
  page even if sensors report a fold. The folded outer screen never splits from
  a choice (Automatic with real stacked geometry still splits, as before).
- **Button:** the existing header `#duo-toggle` now reads 📖 Book / ⬒ Split /
  ✕ Single page and is hidden on the outer screen unless a split is active.
  One tap = Book (landscape) or Top · bottom (portrait); tap again = Off.
- **Persistence:** mode survives reloads; route (hash) and agenda filters were
  already persistent and are untouched by a mode switch. duo.js now records the
  current scroll into `history.state.deskScroll` while reading (debounced, and
  on pagehide), so desk.js's existing `restoreRoute` brings the reading position
  back after a reload. Mode switches keep the scroll (seated↔document transfer
  unchanged).
- **Book layout is unchanged:** Today puts The games ahead on the left page (own
  scroll) and everything else on the right page; game reports open on the right
  page on any route. Other routes keep the wide layout in Book.
- Supersedes the v380/v389 contract that the button only toggles the mid-fold
  split and that OFF keeps side-by-side fold avoidance (Jack asked for CFP's
  behaviour, where Off is one page).
- Tests: `tests/duo-detection.test.js` rewritten for the four modes (folded
  outer screen never splits, middle-split geometry, legacy values, Off over
  sensors); `tests/duo-posture-browser.cjs` adds 960×676 / 951×676 Book via the
  button with no fold reported (halves at the middle, left page scrolls inside
  itself, right page scrolls with the document, scrollWidth == innerWidth),
  676×951 Top · bottom, ✕ Single page + reload, the More-page chooser, `?duo=`,
  and route/filter/scroll persistence across a switch and reload; outer-screen
  checks now assert no button and no split. Both the manual (CI) and automatic
  (CDP displayFeature: book 951×676 @475, seated 466×677 @339) suites pass.
- Physical iPhone Duo not verified.

### v390 — College basketball model merged onto the v389 Duo build

Jack, Nov 17 2026: "Merge cbb model." The v384 CBB review branch (`feature/cbb-model`) is merged into main
on top of v385–v389. Only version tags conflicted; all v385–v389 Duo layout work and every CBB file
are kept as they were. Release also needs the CBB migration applied and the `sports-hub-ai` shim
repinned (merging does not deploy Edge functions).

### v384 — College basketball Top 25 and D1 tournaments

Adds CBB to Leagues, Today, Models, Results, search, watchlists and the score
rail. The college board filters Top 25 / all D1 tournaments / combined and
includes unranked tournament participants, neutral-court labels and date browsing.
One shared opponent-adjusted model produces winner, margin and total forecasts
from public D1 scores. Early-season priors shrink the previous season; stale or
sparse evidence withholds a forecast. The historical 2025–26 holdout contains
1,310 covered games, 74.9% winner accuracy, 9.87-point margin MAE and 13.57-point
total MAE. It is retrospective evidence, not betting profitability.

The existing half-hour collector captures immutable pre-tipoff CBB rows, grades
finals even after a ranking drops, and keeps every CBB market research-only.
Data refreshes at 10:17 / 16:17 / 22:17 UTC in November–April without refitting.
CBB has its own 30-new-game run budget; NBA/CFB protections, other engines,
existing histories, fantasy and v383 Duo geometry are preserved. No college
player props. Method, limitations and open measurements: `docs/CBB_MODEL.md`.

⚠️ v390: this CBB work is now merged and live; earlier notes calling it a separate unmerged branch are superseded.

### v389 — Duo optimization always; Duo mode only for mid-fold

⚠️ SUPERSEDED in v391 for the button and OFF: the header button is now CFP's 📖 Book / ⬒ Split / ✕ Single page with four modes, and Off means one page even when sensors report a book fold. “Always Duo optimized” still holds.

Jack's correction: “Duo mode is for when the duo is like mid fold view ...
But its always gotta be duo optimized.” This supersedes any interpretation of
Duo OFF as disabling device optimization, and the prior assumption that
“folded view” specifically meant an outer display. Adapt to the actual viewport
and reported geometry; do not infer physical posture from a screenshot alone.

All existing compact phone chrome, dock, grids, shortcuts and game rows now
apply at every phone height, not only below 720px. Turning the mid-fold split
on/off, browser-toolbar height changes and tall phone viewports retain these
styles. Phone summaries include the v388 compact cards and counting disclosure.
The stored Duo OFF preference suppresses only the seated top/bottom split;
valid side-by-side segments still receive fold avoidance. ON still enables the
mid-fold layout without sensors. The button remains “Duo,” with an accessible
“Duo mode: mid-fold split” label and explanatory title. Footer status now says
“Mid-fold on/off”; raw sensor diagnostics move to its title.

Regressions cover the 719/721px boundary, 844px height, ON/OFF card/dock sizing,
reload persistence and synthetic side-by-side geometry with mid-fold OFF,
in addition to existing curve, routing, populated results and safe-area checks.
The raised curve clearance, scroll preservation, all models/results and the
separate unpublished CBB branch are unchanged. Physical-device acceptance is
not inferred from automated browser results; release evidence goes in Claudex.

### v388 — Folded-screen Today density, independent of split mode

⚠️ Superseded terminology in v389: “folded view” does not identify an outer display. Duo optimization always applies; Duo mode means the optional mid-fold split. This was a review candidate, not a deployed release.

Jack clarified that the v387 screenshot is the folded Duo view with split OFF.
Treat this as the normal narrow viewport, separately from the seated half-fold
layout. Live v387 measured at a 373×677 frame: populated results card 456.7px,
research promo 164.6px (desktop scrollbar reduces usable width to 358px).
The previous 190px promo allowance and empty-record fixture did not express
Jack's compactness requirement.

Phone Today now uses a single 60px research action with a short subtitle, a
single-row model watchlist, and tighter populated record rows. Counting rules
expand in a native disclosure and keep their open state through refresh;
football totals' research-only label remains visible. All record arithmetic,
ROI, saved quotes, historical data and model/backend code are unchanged. Compact
bottom rows apply at every phone height so toolbar/viewport changes cannot
restore the tall banner. Desktop keeps its existing research presentation.
Split geometry, raised curve clearance and the manual split preference stay intact.

Regression coverage populates all three markets, checks visible W/L/push/ROI,
opens the counting explanation and refreshes it without changing records,
verifies research/Back and watchlist expansion, and enforces ≤76px research,
≤60px watchlist and ≤340px results at 320/373/382px, including 760px height.
Local Node tests: 458/458. Local browser launch is unavailable in this workspace;
GitHub UI CI and the deployed page are the browser verification path, with exact
release results recorded in Claudex. A browser frame is not physical-device
acceptance. Preserve v387 game-row/grid improvements and the separate CBB branch.

### v387 — Folded Duo optimized again at its real 373px width

⚠️ v389 removes the short-height condition from these compact phone rules; tall phones now use them too. v388 replaces the tall phone research promo and spacious result rows. The v387 game-row/grid changes remain.

Jack, Nov 14 2026 (screenshot): "They made some good changes, so you don't have to remove all they did, but just I wanted it optimized for the duo again." His screenshot measures the folded Duo's Safari page at about 373×677 CSS px; the clock/Wi-Fi strip sits outside the page. The older Duo grids were keyed to `min-width:420px`, so they had stopped applying on his phone. duo.css now also applies those extras to short screens 340px and wider (`max-height:720px`), keeping the stat tiles 2×2 under 420px so their labels stay readable. A new short-screen slate block tightens the Today game rows (filters, count strip, meta row, team marks, Matchup Lab button) so two or more games show on the first screen. All v386 changes are kept. Layout only: same rows, data and controls. Verified in Chromium at 373×677, 382×618, 466×677, 320×568, 390×844 and 960×676, with no sideways overflow. The 390×844 tall-phone and desktop layouts are unchanged. Physical iPhone Duo not verified.

### v386 — Fit the actual outer Safari viewport with split view off

⚠️ v388 strengthens bottom-card compactness and tests populated results; the v386 190px research allowance was too loose.

Jack's v385 physical screenshot showed oversized Today watchlist/research
cards beside the system-control strip. Earlier tests assumed a 466px viewport
plus a forced 100px inset. That does not represent the current outer Safari
viewport. WebKit documents 382×580/618 and says the control strip is outside
web content; viewport-fit=cover cannot reclaim it. Sources checked Nov 14:
https://webkit.org/blog/18486/ (Viewport sizes / Web content under the controls),
https://webkit.org/blog/18515/webkit-features-for-safari-27-2/ (no announced change
to that behavior). 373×677 is an additional conservative screenshot estimate,
not an observed CSS viewport or a native-device simulator.

Short phone layouts now keep Lab/Fantasy/Saved/Results in one row even with
split OFF. Watchlist loses double card/summary padding; research retains its
copy and 44px action with compact heading/spacing and no decorative bars.
The bottom spacing follows the measured dock so final content stays reachable.
The footer says “Duo split off/on” to distinguish the toggle from responsive
styling. Normal taller phones, wide rail, raised split boundary, source rows,
saved models/results, backend and separate CBB remain preserved.

Browser checks now exercise the three narrow outer cases without forced
insets: shortcut position, watchlist/research/footer visibility above the dock,
expand/collapse, Research/Back and split on/off. Two extra split dimensions
exercise 382×618 and 373×677. Hypothetical 100px inset coverage remains labeled
as such. The responsive fixture includes actual outer presets. Native Safari
and physical bend behavior remain separate from Chromium browser evidence.

### v385 — Restore compact Duo navigation and usable controls

⚠️ SUPERSEDED in v386 for physical viewport assumptions: 466px with a forced
100px inset is a synthetic host fixture, not Safari's reserved-control layout.

The seated slate's `order:-1` had buried the v367 Matchup Lab and daily
shortcuts below every game. They now share one 44px row ahead of the slate.
Compact slate spacing retains filters, refresh, source scope and all rows.
The lower header reclaims the top-only status-strip margin; the header and
featured card use available container width, including a 100px right inset,
instead of assuming that viewport width equals usable width. Narrow previews
retain team marks, scores, live field and ML/Spread/Total with compact type;
extremely narrow previews stack the score to keep long abbreviations readable.
Game-report Close stays visible when its short upper scrollport is scrolled
and respects the right status strip. The ticker, curve clearance, On/Off
persistence, independent lower scrolling, ordinary 76px open-screen rail,
folded grids, saved results and model/backend data are preserved.
The full-screen Matchup Lab keeps its own Back control in the lower page;
its chrome-hiding rule no longer removes the upper screen's live ticker.

Browser regressions cover quick-entry ordering and actual route entry,
Close after scrolling, 100px status-inset controls and long abbreviations.
`tests/responsive.html` has an explicitly labeled status-inset simulation;
it is a layout fixture, not proof of physical Safari behavior. The existing
UI workflow now runs on main UI changes as well as PRs. The local Chromium
runner cannot launch in this environment (socket EPERM); Node/syntax checks
are local, rendered checks use the browser, and CI results must be checked
separately before claiming the browser suite passed. No second-agent review.

### v383 — Fit the preview within the raised boundary

Live v382 inspection confirmed Duke/Miami names at y99–128 on 466×677,
with preview/report ending at y259 (about 80px above the midpoint). Tightened
only the upper clone's row margins/padding so all three market chips and the
report hint fit without a tiny extra scroll. Text sizes and the raised curve
boundary are unchanged; long live-game details still scroll inside the pane.

### v382 — Raise Duo content clear of the phone curve

The compact v381 preview still sat too low on Jack's physical phone. The
featured card now starts directly below the ticker instead of being vertically
centered. Both preview and report stop an additional `clamp(48px,10dvh,80px)`
before `--fold-top`; the lower page remains below `--fold-bottom`. On the
677px-tall layout, the upper boundary moves up about 68px. Long cards/reports
scroll inside that smaller upper area. This corrects placement without hiding
team names, changing model data, or moving lower controls into the curve.

Browser coverage includes 466×677 and 390×677 in addition to wide/tall Duo,
top alignment, at least 72px from the fold centre, oversized card scrolling,
and report containment. `tests/responsive.html` includes exact short/wide Duo
presets for live browser inspection. Physical curve placement still requires
the user's phone; a desktop viewport does not establish device acceptance.

### v381 — Compact upper game preview

⚠️ SUPERSEDED in v385 for narrow preview sizing: cards now use their usable
container width, preserving the compact preview and complete source row.

Preserved from main 564e406: line-change history, saved projection footer and
source footer are omitted from the upper clone only. The full source row and
game report remain available; the preview says “Tap for full game report.”
⚠️ SUPERSEDED in v382 for vertical fit: compacting content alone did not give
Jack's curved screen enough clearance; the card is now top-aligned and bounded
well above the crease.

### v380 — Manual Duo button, independent of fold sensors

⚠️ SUPERSEDED in v391: the manual split no longer applies on the folded outer screen (big inner screen only), and the button offers Book as well as Top · bottom.

Jack's v379 screenshot shows `fold: n/a · ? seg · flat · M css`: the page is
current, but the browser supplies no usable fold geometry. A visible **Duo**
toggle beside Ticker now forces the approved top/bottom split. The ticker and
featured game/report remain above, all routes and the dock below. Tap again to
return to the ordinary layout. Pressed styling and `aria-pressed` expose its
state; the choice survives reloads in device-only `sportshub:duo-mode`.

ON takes precedence over absent or continuous sensors, uses valid stacked
geometry when available, and otherwise divides the layout viewport in half
with a 24px gutter. ⚠️ SUPERSEDED in v382 for upper content: an additional
48–80px curve margin sits above that gutter. Rotation recomputes the split; keyboard-only visual-viewport
changes do not move the divider. OFF suppresses later sensor/poll/pageshow
reactivation. With no saved choice, automatic seated/book detection remains.
Storage failures still allow toggling in memory. Entering/exiting transfers
the current page scroll between document and main; route and Back handling
continue to use the active scroller. The header remains reachable while the
lower page scrolls, with a compact wordmark at very narrow widths.

Validation: 457/457 Node tests pass, including six manual-mode behavioral
regressions, plus changed-JS syntax, diff checks and independent source review.
Native phone fold/Safari behavior is separate from these checks. No backend,
model, collector, stored forecasts/results, or other app changes.

### v379 — Half Fold across screen widths, with the live ticker above

⚠️ SUPERSEDED in v380 for activation: the manual Duo toggle works even when
the browser reports no fold geometry, as in Jack's v379 screenshot.

The seated detector already ran at every width, but its CSS stopped at 760px.
On a wider stacked viewport it intercepted games-ahead taps while the featured
pane remained hidden. Seated layout now follows the detected pose at all
widths: the live scrolling ticker and featured game stay above the fold,
every route scrolls below it, and the normal five-button dock stays reachable.
⚠️ SUPERSEDED in v385 for Today ordering: the games-first CSS had buried the
existing quick entries; Lab/Fantasy/Saved/Results now precede the slate.
The desktop sidebar/offsets are suppressed only while seated. Reports begin
below the ticker in the top half. Main remains the only page scroller; body
stays overflow-visible to preserve fixed descendants on Safari.

The detector validates and orders segment rectangles, falls back to CSS for
incomplete JS geometry, watches both rectangles for silent changes, and
rechecks on pageshow. Missing sensors/continuous posture still use the normal
layout. Desk navigation saves, resets and restores the active page scroller
(main while seated, window otherwise), so switching routes starts at the top
and Back returns to the saved lower-pane position. Node behavioral tests cover detector transitions; browser regression
coverage now includes seated 960px/1280px in addition to the existing 676px,
with top ticker, dock, game/report clicks and route checks. Validation: 451/451
Node tests, changed-JS syntax checks and independent source review pass. The
expanded browser suite was not run in this environment: isolated Chromium
launch and local-file browser preview were blocked. Physical-phone validation
remains outstanding. The width mismatch is confirmed
in code; Jack's exact device-side trigger has not been observed.

### v378 — Seated pose: the split view on every route

⚠️ SUPERSEDED in v379 for width coverage: the same split now works above 760px too.

Jack on v377: "I asked u to make the half fold view we created for the whole
app". v377 misread him (full screen off Today). Now every route in the seated
pose is the Today arrangement: featured game (`#duo-feature`) in the top
half, the page scrolling in the bottom half above the normal dock, game
reports in the top half. `duo.js` shows the pane on any route and fires
`sportshub:duo-agenda` when the games list has no rows; `desk.js` answers
with `loadAgenda()` and repaints the (hidden) list on live-score cycles while
seated, so the featured copy stays current off Today. 440 Node tests + fold
browser suite. Not yet seen on the phone.

### v377 — Seated pose: every route except Today gets the whole screen back

⚠️ SUPERSEDED in v378: every route uses the split view (featured game on top, page below).

Jack on v376: "It's good now, but you [cut] off most the whole app for this
fold view", then picked "Full screen" when asked. Outside Today the page was
confined to the top half with a five-button nav deck filling the bottom half.
Now those routes scroll across both halves above the normal slim dock, and
game reports open full screen there. Today is unchanged (featured game on
top, list scrolling below, report in the top half). Same v375 mechanics:
`<main>` scrolls, document locked. The deck rules are deleted. 440 Node tests
+ fold browser suite. Not yet seen on the phone.

### v376 — Seated Today flipped back: featured game on top, list scrolls below

Jack, after using v375: "the bottom half is the scrolling half. I was wrong,
so reverse it to how you had it originally." Today in the seated pose is the
v372 arrangement again — featured game in the top half, the page (The games
ahead first) scrolling in the bottom half above the normal dock, report in
the top half — but on the v375 mechanics: document locked, `<main>` is the
scroller, no fixed bar under a scrolling ancestor, report edge to edge.
Other routes unchanged (page on top, dock deck below; ⚠️ SUPERSEDED in v378: they use the same split as Today). 440 Node tests + fold
browser suite. Not yet seen on the phone.

### v375 — Seated pose: `<main>` scrolls, not body (Safari clipped every fixed bar)

Jack's v374 screenshots: top half showed the page, but the ticker, dock,
featured game and the bottom of the report were all missing. v374 made
`body` a fixed `overflow:auto` scroller; **Safari clips `position:fixed`
descendants to a scrolling ancestor** (Chrome does not, so the headless suite
passed), and the ticker, `#botbar`, `#duo-feature` and `#game-modal` are all
children of body. Now body is a non-scrolling flex column sized to the top
half (`overflow:visible`), the topbar/heading are fixed-size rows and
`<main>` is the scroller. No fixed element lives inside `<main>`. The footer
and back-to-top button are hidden in this pose only.
- ⚠️ Rule: **never put overflow on an ancestor of a fixed bar.** The browser
  suite now asserts that for the four fixed elements, because Chrome cannot
  reproduce the clipping itself.
- 440 Node tests + fold browser suite. Not yet seen on the phone.

### v374 — Seated pose flipped: scroll on top, glance below; the document no longer scrolls

Jack on the real phone (v373 detected the fold): "they're probably reversed…
the scrolling stuff should be the top", the game report "only got half the
way there", and scrolling the scrolling half "bugs out and glitches".
- ⚠️ SUPERSEDED in v376: Jack reversed this; featured game is back on top and the list scrolls in the bottom half.
- **Halves swapped.** Today: the page (The games ahead first) and the slim
  dock live in the TOP half; the featured game is in the bottom half. Tapping
  a list row still swaps the featured game; tapping the featured card opens
  its report. Other routes: page on top, big dock deck below (unchanged).
- **The glitch:** the document scrolled, so Safari resized its viewport as
  its toolbar moved, which moved the fold's coordinates under a layout keyed
  to them. In the seated pose `html` is now locked and `body` is a fixed
  scroller sized to the top half (⚠️ SUPERSEDED in v375: `<main>` scrolls; a
  scrolling body made Safari clip every fixed bar); nothing in this pose depends on document
  scroll. `feature()` also re-clones the featured row only when its HTML
  changed (it used to rebuild on every viewport event).
- **Game report** fills the whole top half edge to edge and scrolls inside
  itself (it was a floating card cut off at the fold).
- Tests: browser suite asserts the pane is below the fold, the list/dock
  above it, `window.scrollY` stays 0 while the top half scrolls, and the
  report spans the width and scrolls. 440 Node tests. Book pose unchanged
  (it still uses document scroll; same glitch is possible there — not yet
  reported). Physical Duo not re-verified.

### v373 — Half-fold detection that survives a silent fold, plus a fold readout

Jack on v372, with both Safari flags on: "nothing happens when I fold". Three
changes in `duo.js`, layout untouched:
- **Folding often does not resize the viewport** (flat-open → book keeps the
  same width and height), so v372's `resize`-only re-check could miss it and
  its `segmentschange` listener is not a standard event. Now: `change`
  listeners on `(vertical|horizontal)-viewport-segments: 2` and
  `(device-posture: folded|continuous)`, `devicePosture` change,
  `visualViewport` resize, visibility change, and a 1s signature poll while
  visible (only when any fold API exists). Reading segments is cheap.
- **CSS-only fallback.** If Safari exposes the media queries / `env()` but not
  `window.viewport.segments`, geometry comes from `env(viewport-segment-*)`
  probes. v372 required the JS list and would stay flat — the browser suite
  reproduces that case against v372 (fails) and v373 (passes).
- **Posture rule:** a pose applies unless posture reads `continuous`
  (was: required `folded` when the API existed). Same for the two-value API.
- **`#duo-diag`** (⚠️ v389 moves raw diagnostics to its title; visible text is “Mid-fold on/off”) after the Today version label: `fold: <posture> · <n> seg ·
  <pose> · <APIs>` (S = segments list, P = posture, M = media queries,
  `css` = fallback used) or `fold sensors off`. Diagnostic, so a screenshot
  answers what Safari reports.
- ⚠️ Chrome's CDP fold emulation fires a resize, so a truly silent fold cannot
  be reproduced headlessly; the poll is the guarantee. Physical Duo still not
  verified; whether the flags reach the home-screen app still unknown.

### v372 — iPhone Duo half-fold poses (layout only)

Jack (Nov 12 2026), after seeing mockups of the seated and book poses: "Go."
Same cards, numbers and copy, apart from one placeholder line in the empty
featured pane. Safari 27.1 reports the fold
through the Viewport Segments API and Device Posture API, both behind Safari
feature flags (Settings › Apps › Safari › Advanced › Feature Flags). `duo.js`
sets `html[data-duo-pose]` only with exactly two segments (and, where the
Device Posture API exists, posture `folded`); the fold edges arrive as px
vars with a ≥24px gutter centred on the crease. No segments → every rule is
inert, so flat folded/open/phone/desktop layouts are unchanged.
- ⚠️ v374 swapped Today's halves and v376 swapped them back to this arrangement; since v375 `<main>` scrolls (not the document) and the report fills the top half.
- **Seated** (laptop pose, segments stacked): every route except Today reads
  in the top half; the phone dock becomes a 3-column deck filling the bottom
  half (⚠️ SUPERSEDED in v378: every route uses Today's split, slim dock) (deck starts at the crease, so the gutter is its padding). Today: a
  copy of one games-ahead row (live first, then next to start, then first)
  fills the top half in `#duo-feature`; The games ahead leads the bottom half
  (CSS `order`). Tapping a list row swaps the featured game instead of
  opening the report; tapping the featured copy forwards the tap to the
  matching element in the real row (report, bookmark, Matchup Lab). The copy
  rebuilds on every list repaint (MutationObserver), so live scores follow.
  The game report opens in the top half.
- **Book** (held sideways, segments side by side): Today puts The games
  ahead on the left page (own scroll, sticky) and everything else on the
  right page, columns snapped to the fold; the left page uses the phone's
  compact matchup row. The game report opens on the right page on every
  route and the left page stays tappable, so another game swaps the report.
- Verified in headless Chrome with CDP fold emulation
  (`setDeviceMetricsOverride` displayFeature + `setDevicePostureOverride`),
  which drives the same `window.viewport.segments` API:
  `tests/duo-posture-browser.cjs` (stub NFL slate; 22 checks incl. folded,
  open and 390px phone unchanged, no overflow, no page errors) and
  `tests/duo-posture.test.js` (selectors scoped to the pose). Playwright's
  screenshot emulation drops the CDP override; the script re-applies it.
  Physical iPhone Duo not verified; whether the flags reach a home-screen web
  app (vs Safari) not verified.

### v371 — iPhone Duo layout pass (layout only)

⚠️ SUPERSEDED in v386: the following 466px/100px-right-inset assumption came
from interpreting screenshots, not measuring Safari's web viewport. Its outer
viewport is documented as 382px, and its reserved control column stays outside
web content. The old reclaim rules only act on a host reporting actual insets.

Jack (Nov 12 2026): "optimize sports hub for iPhone duo and merge." Same cards,
numbers and copy; CSS plus one inset probe. New `duo.css` (loaded LAST, after
matchup-context.css) and `duo.js` (loaded first, defer). Measured Duo
viewports: folded ≈466×677, open ≈960×676, both under 720px tall.
- **Slim chrome** `(max-width:760px),(max-height:720px)`: topbar 64–68 → 50px;
  the dark page banner (181–248px on phones, 190–219px on the open screen) is a
  one-row title + refresh (≈45px); eyebrow, description, team art and date
  hidden. First content now starts ≈160px from the top instead of 320–390px.
  The ticker keeps its v337 size. This also applies to ordinary phones and
  landscape phones (short screens), by design.
- **Folded dock** `(max-width:760px) and (max-height:720px)`: 66 → 56px, tap
  targets ≥46px (mobile-chrome.js measures it, so padding follows).
- **Folded extras** `(min-width:420px) and (max-width:760px)`: stat tiles 4-up,
  More tiles and Leagues cards 3-up, Research jump 3-up.
- **Open** `(min-width:761px) and (max-width:1100px)`: the 192px sidebar
  becomes a 76px scrolling icon-over-label rail (`--desk-sidebar:76px`, no
  wrap — it used to wrap into a hidden second column at 676px tall); Today's
  home grid is two-up again; More 4-up, Leagues 3-up, research paths /
  comparisons / watch cards 2-up, method links 3-up. 761 (not 740) because
  760/761 is this app's own phone/desktop breakpoint. iPad portrait also gets
  the rail.
- **Side status strip:** `viewport-fit=cover` is now on the viewport meta.
  `duo.js` probes `env(safe-area-inset-right/left)`; only right ≥ 60 and
  left < 20 sets `html.pf-side-status` + `--duo-r`, and then only the ticker,
  topbar, page banner and stale note stay clear of the icons — cards run full
  width (a card's right edge passes under the icons in the top ~100–160px
  while scrolling). Any other device with side insets gets body padding equal
  to the insets, matching Safari's pre-cover letterboxing.
- Verified: every route at 960×676 and 466×677 with the inset forced
  (scrollWidth = innerWidth, nothing past the right edge, no page errors);
  sweep at 320/390/739/760/761/768/844×390/1024/1100/1101/1280 — no overflow,
  desktop ≥1101 unchanged. 437/437 Node tests. ESPN/Supabase are unreachable
  from the sandbox, so pages were checked with empty/failed feeds, not live
  cards. `tests/fantasy-refresh-browser.cjs` already fails on main (it clicks a
  Fantasy dock button removed in v351); not touched here. Physical iPhone Duo
  not verified.

### v370 — Remove obsolete clipboard record export

Removed the Copy my record data button, oversized clipboard payload and paste instructions at the owner’s request. Existing device records, archive views, cloud history and scheduled capture/grading are preserved. No storage keys, data migrations or backend changes. Historical instructions below recommending this button are superseded by v370; ongoing official model analysis uses cloud history.

### v369 — Normalize football comparisons for unequal playing time

Football detail puts fourth-down attempts/opportunities, late-close EPA/play
and cold-weather defensive EPA/rush in a compact comparison table. Games and
play counts are labeled as samples; missing denominators stay unavailable.
Coach names are labeled current only when confirmed, otherwise last recorded;
the rates describe team history, not a verified coach-tenure sample. QB EPA per
dropback leads its sample count. This reads existing frozen evidence without
changing weights, collector code or historical picks. Regression checks cover
equal rates with unequal exposure, missing versus zero, coach attribution,
pregame coaching evidence, and player per-game means with different game counts.
Player props already use last-20 same-team per-game history; additional games
change probability evidence weight, not the per-game production unit.

### v368 — Compact Matchup Lab, all details accessible

The full-screen lab uses one shared comparison header and compact ML / Spread /
Total rows. Saved selections, prices, model probabilities/line gaps, projections,
final scores and cautions stay visible. Model explanations, saved price/source
timestamps, DraftKings ranks/form/history and ESPN context use labeled
expanders. Open details survive data refresh for the same game; switching
games starts with the compact overview. Phone header, scoreboard, projection
and section spacing are tighter. No source fields, model calculations, saved
picks or results were removed or changed. Preserves v367 exact-game navigation,
return behavior and remembered filters.

### v367 — Remembered daily journeys and exact-game Lab entry

Today now has direct Fantasy, Saved games and Results shortcuts. Radar league
and Edges-only choices persist on the device. NFL/NBA rows and game reports
open the exact matching Lab game; a missing/rescheduled game stays on its
source with an explanation instead of opening a different matchup.

The Lab remembers league, period and per-league game selections across
reloads; embedded Research also remembers its evidence view. Full-screen
entry always opens the matchup comparison, preserving the v364 direction. Its URL carries that context, with previous/next matchup controls.
A stale explicit game link shows an unavailable state. Lab controls replace
one history entry, so Back returns to the source scroll position and reopens
the same game report when appropriate. Late feed/render completions cannot
navigate or scroll a newer destination. Previous-games and Research disclosures survive
feed updates. Hidden Lab instances cannot overwrite active preferences.

Daily actions and report close have 44px touch targets; narrow radar filters
stay balanced, and desktop slate summaries span both game columns. Navigation
regression coverage includes refresh/Back/Forward, source return, unavailable
identity, connection failures and delayed loading. No models, saved forecasts,
settlements, collectors or backend configuration change in this release.

### v366 — Compact Models spacing

Models places section shortcuts and Expand/Collapse all on the same row, tightens heading/record/details gaps, and replaces the decorative phone hero with a compact title and refresh control. All seven model views remain visible in two rows on phones and one row on wide screens. Removed conflicting navigation grid rules from performance.css; desk.css owns the layout. No forecast, record, selection or model changes.

### v365 — Consistent section navigation

Shared control rows use compact title-case tabs, the clubhouse green active state and separate league/section rows instead of an oversized tinted box. Models has five equal league tabs (All/NFL/CFB/NBA/MLB, in the existing league order), no emoji labels, readable section shortcuts and explicit Expand all / Collapse all actions. League selection exposes aria-pressed; focus outlines and wrapping retain keyboard and narrow-screen access. Navigation destinations, saved selections and model calculations are unchanged.

### v364 — Game-focused Matchup Lab and clear completed scores

⚠️ SUPERSEDED in v368 (layout only): markets share a compact comparison header;
DraftKings stats/form and ESPN context are expandable, with saved timestamps
under source details. All underlying information remains available.

Today’s full-screen lab now compares saved ML / Spread / Total selections and
prices with ESPN’s available market quotes, while keeping DraftKings season
ranks and recent form visible. `matchup-context.js/.css` loads read-only ESPN
summary context (records, predictor, injuries, venue/weather and final team
stats) plus exact-event saved picks. Original model projections, probabilities,
drivers and cautions are kept separate from current source evidence. Each pick
and price has its own capture time; missing picks/quotes remain unavailable.
Completed games put large scores with their teams, highlight the winner, and
show final margin/total beside the first saved projection and saved grading.
No current quotes, predictor or injury report is presented as pregame evidence
for a completed game. Score audit / Model check remain in embedded Research;
they are removed from the full-screen view. Game identity requires exact
kickoff and oriented teams, and delayed responses cannot repaint a changed
game. 426 tests; phone/desktop, completed/upcoming and expanded detail checks.
No model, grading, collector, history or external-app changes.

### v363 — Full-width Games Ahead cards

Game details now span the full card width. The bookmark sits in the upper-right header with a 44px tap target; only the metadata row reserves room for it and wraps when needed. Teams, market chips and line changes no longer lose an entire side column. Existing Save behavior and model data are unchanged.

### v362 — Full-screen Matchup Lab

⚠️ SUPERSEDED in v364: the full-screen route is matchup-only, with saved picks
versus source context and a team-aligned final scoreboard. Research retains
Model check and Score audit.

Today opens `#/matchup-lab`, a dedicated lab-only route with its own sticky
Today return/header, NFL/NBA filters, Upcoming/Completed/All periods, game
selector and Matchup / Model check / Score audit views. Controls retain focus
and each league's selected game as feeds update or views switch. Research
keeps the embedded lab plus a full-screen entry. Desktop places forecasts
beside season ranks; phones stack the comparison with readable score pairs.
Prior opponents and scores are available under Last five games. Missing form
data no longer hides an available frozen official forecast. Data sources,
models and saved results are unchanged. See docs/SPORTS_EVIDENCE.md.

### v361 — Compact Today line changes

Condensed ML / Spread / Total movement rows: shared Saved → Now labels, reduced padding and shorter interpretation text. Full explanations retained in title attributes; prices and calculations unchanged. Includes the v360 Monday-night week fix.

### v360 — Keep Monday Night Football in its reporting week

NFL performance tables group kickoff dates into Tuesday–Monday periods in America/New_York, so Thursday, Sunday and Monday night results stay together. Inclusive date ranges replace ambiguous “Week of” labels for NFL. Daily profit remains on the actual Eastern game date; other sports retain Monday–Sunday periods. Saved forecasts, grades, prices, model logic and cumulative totals are untouched. Regression coverage includes both Monday games, all three markets, DST, year rollover, next-week boundaries and displayed labels.

### v359 — Clear research markets and line changes

Research comparisons now use ML / Spread / Total controls in that order, with plain-language saved-window labels, paired model result cards and collapsed methodology. CFB Total remains explicitly unavailable as a challenger comparison. Today uses ML / Spread / Total consistently and separates Saved / Now prices from the model interpretation, with point or percentage-point units. Calculations and historical records are unchanged.

### v358 — Matchup Lab first on Today

Moved the Matchup Lab shortcut above The games ahead, directly below the Today header, for faster access on phones. ⚠️ SUPERSEDED in v362: the shortcut now opens the dedicated full-screen lab. Research calculations remain unchanged.

### v357 — Visual Matchup Lab and DraftKings research evidence

Jack authorized visual upgrades, stronger model/research evidence and release.
- New NFL/NBA rank comparisons, last-five result/margin charts, calendar rest,
  frozen model versus descriptive recent-form baseline, and final-score audit.
- Research has Matchups / Model check / Score audit; ⚠️ SUPERSEDED in v362: Today opens the dedicated lab route instead,
  league Research includes it, game reports get a compact version. Mobile
  Research header and navigation tiles are shortened to reach the evidence.
- DraftKings is a dated snapshot, not a live API/odds feed. ESPN remains live.
  36h stale labels, source timestamps, exact team/start matching, one game per
  sample, disagreement exclusion and missing-line coverage are explicit.
- Historical replay never uses today’s season ranks; prior finals only, last
  five each. Snapshot profiles are retained for future prospective research.
  Official weights/forecasts/settlements and Edge deployments are unchanged.
- Initial audit: 84 NFL + 160 NBA finals agree, zero disagreements. NBA total
  bias +4.7 pts across 160 is a forward-validation lead, not a fitted live fix.
  Full methodology and refresh contract: docs/SPORTS_EVIDENCE.md.

### v356 — TNF / SNF / MNF situational trends

Jack: "Start tracking TNF, SNF and MNF as well to see if we can find trends."
Three NFL game-wide situations in `_shared/research-situations.js` (Research →
Situational trends, category Matchups & market): **Thursday / Sunday / Monday
Night Football** = that Eastern weekday with a 7 PM ET or later kickoff, from a
new `night` dimension (`tnf|snf|mnf|other|day`). The existing Primetime
situation stays (it also covers Saturday and holiday nights). Thanksgiving
afternoon games are not TNF.
- Read-only over the six research sides the collector already freezes
  (`scheduled_start_at` is in every row), so the trends cover every saved game
  since collection began (Oct 1) — a filter over existing observations, not a
  backfill. No collector, schema or rule change; no redeploy (signals.ts
  imports the file for `scheduleContext` only).
- First read, 9 Nov 2026 (settled research sides): MNF road ATS 5-0 (home
  0-5), MNF over 4-1; SNF home ATS 4-2, O/U 3-3; TNF home ATS 4-2, O/U 3-3.
  5-6 games per window: a direction to watch, not a system.
- Test: `tests/research-situations.test.js` (+1).


### v355 — Full-season NFL systems replace the early-season / one-week rules

Jack, on the v346 cards (all three empty in Week 10): "I don't want the early or
one week systems. I want u to make them better for full season analysis." The
v346 windows (weeks 1–4, 2–6, week 3) could not collect before Sept 2027 and
nothing is backfilled, so they were useless for in-season analysis.
- `betting-signals-core.js` `RULES` 6 → 7. RETIRED (no longer evaluated or shown):
  `nfl_early_season_dog_ml`, `nfl_early_winless_team`, `nfl_week3_dog`, listed in
  `RETIRED_RULES` / `isRetired()`. Their saved rows stay in Supabase untouched;
  `cloud-signals.js` and `systemCards` filter them out.
- NEW, all regular-season weeks, thresholds fixed at v1:
  `nfl_dog_ml` (underdog by the frozen spread, moneyline);
  `nfl_struggling_team` (exactly one team with ≤1 win after 3+ games, spread on it);
  `nfl_off_bye` (exactly one team with verified `*_post_bye`, spread on it);
  `nfl_short_week_under` (both teams ≤4 New York days of rest, under the saved total).
  All use inputs the collector already freezes; no schema or collector input change.
- Collector writes 13 decision rows per game (7 rules + 6 research sides) instead
  of 12. Release = push main + repin the `sports-hub-ai` shim to this commit.
- Tests: v355 block in `tests/betting-signals-core.test.js` replaces the v346 block;
  rule count 7; collector counts 12 → 13 (24 → 26 across a reschedule).
  Checked at 390px: seven cards, retired ones gone, no sideways overflow.


### v353 — Player props v2: odds-anchored probabilities, picked within 24 h
- Why: props-v1 showed raw hit rates as win chances. 380 graded v1 picks (Oct 7 – Nov 7) averaged a 67.4% model probability and won 49.5%; the book's no-vig price averaged 48.8% (Brier: v1 .290, market .252). NFL picks were saved ~104 h before kickoff, so their prices were days stale (NFL 46–58, −15.9u).
- `prop-model.js` VERSION `props-v2` (LEGACY `['props-v1']`). P(win) = (hits + 80 × no-vig market) / (decided games + 80), times (1 − push mass). No-vig uses the opposite side at the same player/market/line/provider (`opposite()`), else own price ÷ 1.045. Features save `market_probability`, `book_probability`, `hit_rate`, `market_weight`, `opposite_price`.
- `captureOpen()`: no capture until 24 h before the start. The worker returns `queued` with one wake-up at start − 24 h and does not fetch the odds page before then (also cuts egress).
- Worker grades pending picks of every version; captures only the current version. Games that already hold v1 picks keep them (no live data edited); v2 starts with games picked after deploy.
- UI: cards show Book % beside Model %; v1 cards say `v1` instead of +EV/Lean; a game with v2 picks shows only those; the record headline is v2 with a separate "Retired v1" line.
- Deploy = merge + Pages + redeploy `sports-hub-props` (no migration; no schema change).

### v352 — Research for every league: CFB Top 25 situations + NBA research
- CFB (Top 25 only) gets the Situational trends scope (18 situations incl. conference/nonconference, ranked-vs-ranked, ranked-vs-unranked, rest, road/home dog). No fixed rules for CFB/NBA.
- NBA: new Games | Research switch on the NBA panel (`#/nba/research`), Research desk jump card. Market sides + 13 situations (back-to-back, 3-in-4, opponent on a B2B, rest edge/deficit, road/home dog, after win/loss/blowout). Situations come from `SportsHubSituations.forSport(sport)`.
- Collector (sports-hub-ai): watches NBA too, quotes only within 3h of tip (`NBA_QUOTE_WINDOW_MS`) to cap cost; freezes `nba_research_*` sides only; records second-previous game time for 3-in-4. Fixes the v346 gap: ESPN event now carries week number and team W-L, so week/winless fixed rules stop freezing as insufficient_data.
- Migration `20261105010000_nba_betting_research.sql` widens sport checks to nfl/cfb/nba (applied 2026-11-05).
- Follow-up fix: NBA games whose forecast is reused/deferred by the budget planner left the loop before `saveSignalDecision`, so research sides never froze. The skip branch now freezes sides (model_context availability `reused`) when quotes were captured this run; the 30–60 min window is still enforced in `saveSignalDecision`.

### v351 — Research takes the bottom-bar slot; Fantasy leads a rebuilt More

⚠️ SUPERSEDED in v395. Research and Fantasy now both have phone dock buttons. More still includes Fantasy.

Jack: "Move research back to tab where fantasy is but make sure fantasy is an
option at top of more. Also optimize the whole more app."
- Bottom bar (phones): Today · Models · **Research** · Leagues · More.
  `desk-core.js` `group()` now returns `'research'` for `#/research`,
  `#/nfl/research` and `#/cfb/research`, and `'explore'` (More) for every
  `#/fantasy…` route, so the right button lights up. The desktop sidebar is
  unchanged (it already had both).
- More (`desk.js` `renderExplore`): a dark **Fantasy HQ** hero first (opens
  `#/fantasy`) with four quick chips — Matchup, Start / sit, Waivers & trades,
  Season — then three sections of compact two-column tiles (one-line
  labels, 4 columns on desktop): Models, Teams & leagues, Your stuff (incl.
  Signals Lab). 19 tiles instead of 25 paragraph tiles; research tiles moved
  to the Research tab. On phones the page banner is slimmed on More only
  (`body[data-desk-panel="explore"]`) so Fantasy + all of Models sit on the
  first screen.
- Research panel gets a 4-tile quick-jump row at the top: NFL research,
  College research, Model trends, Signals Lab (the duplicate "Model trends →"
  shortcut was dropped).
Tests: desk-core group expectations and the dock test updated.


### v350 — Sort and filter situational trends

Jack: "allow me to sort these trends by performance and other things."
Situational trends gets two selects above the list: **Sort** (By category —
the default grouped view — ATS ROI best/worst first, ATS win %, ML win %,
Over/under win %, Most games, A–Z) and **Min games** (Any, 5+, 10+, 20+).
Each card carries `data-sort-*` attributes from its own per-market quick
record (ATS sorts use the spread record even when the card's headline is
another market; missing values sink to the bottom). `applySituationView`
in app.js MOVES the existing `<details>` rows into a flat list (or back to
their category, original order) instead of re-rendering, so built bodies and
open state survive a re-sort; search applies on top. The choice is kept in
`sportshub:sit-sort:v1` and re-applied when a situations list paints.
Small-sample situations (3–4 games) top the ROI sorts; Min games is the
answer to that, not a hidden threshold.


### v349 — Situation card stats name their market

Jack asked whether the big numbers on a situation card were ATS and ML
combined. They never were: they are the headline record only (spread, else
moneyline, else total). The labels now say so — "ATS WIN / ATS ROI" (or
"ML …" / "O/U …") — and the sub-line drops the trailing "· ATS" (totals
keep "· Over/Under" so the side is clear). Label-only change.


### v348 — Situational trends rows are compact cards

Jack: "Do that" (after asking for the collapsed situation rows to show the
card look too). Each row in Research → Situational trends is now a small card:
name, games count + headline market, **win % and ROI** top right, the quick
ML/ATS/Total chips kept underneath, and a sparkline. Headline = the spread
record (else moneyline, else total) from the same largest sample
`quickRecords` already picks; `quickRecords` now also carries units/risk (for
ROI), the sides counted and the sample key. `sitSeries()` builds the
sparkline from that sample's own decisions only, using ONE settlement map
built per render (not per situation), so the v339 "list paints at once" rule
holds: the tables/games inside a situation are still built only when it is
opened. Measured headless at 390px: 25 cards, ~1.8 s from tap to painted
list, no sideways overflow.


### v347 — System cards everywhere a record is shown

Jack, on the v346 Systems cards: "Beautiful now. Can u use this for the other
research tabs or where ever. In model info it's appropriate." One card layout
(title + sub-line, win % and ROI top right, active/pending picks, W-L record,
cumulative-units sparkline) now carries every record list:
- Research → Market sides and each Situational trend body:
  `betting-signals-ui.js` `sysCard()` replaces the per-side table rows
  (`pairedResults`); the sparkline uses only that side's own cohort
  (`decisionKey(d) === g.key`). Situation quick chips on the collapsed list are
  unchanged. Rules still use `resultCard` → `sysCard`.
- Models → Performance: `performance-ui.js` `sysCard()` replaces the By
  sport / By market rows (same tap targets), the Underdog-flip sport and
  model-price tables, and the Trends "Where the model wins and loses" split
  tables (`splitCards`). Sparklines are `C.series` cumulative units. The
  top stat tiles, profit chart, week-by-week, baseline comparison and
  calibration tables stay as tables (time series / paired comparisons).
`sportRow` is deleted. Same numbers as before — layout only; win % excludes
pushes, ROI is paper ROI on priced picks. Tests: situation labels now assert
card titles (`<h4>`), not table headers.


### v346 — Four more frozen NFL rules + Action Network-style system cards
⚠️ SUPERSEDED in v355: the three early-season / week-3 rules are retired and replaced by four full-season rules; the blowout-dog rule and the system cards remain.

Jack, after comparing Action Network PRO's Systems screen with our research:
"Yes add the rules we don't have as frozen rules we can keep tracking and I
like how they have it looking with %win and roi so use that too."
`betting-signals-core.js` `RULES` grows from 2 to 6: `nfl_dog_after_blowout`
(underdog by the frozen spread whose previous game was a loss by 14+, spread),
`nfl_early_season_dog_ml` (weeks 1–4 underdog, moneyline),
`nfl_early_winless_team` (weeks 2–6, exactly one team at 0 wins with ≥1 game,
spread on the winless team) and `nfl_week3_dog` (week 3 underdog, spread).
Thresholds are OURS (AN publishes none) and fixed at v1 — change one only by
adding a v2, never by editing v1. "Underdog" is always read from the frozen
SPREAD quote (home line > 0 → home), so it means the same thing in every rule;
pick'em is not_matched, a missing spread is insufficient_data. These rules
resolve `selection_side` per game (`side:'dog'|'winless'` in RULES), so
`grade()` and `performance()` needed no change. `signals.ts` now carries
`week` (ESPN `ev.week.number`) and each team's overall W-L-T from the
scoreboard competitor `records` into the frozen inputs (`home_wins`,
`home_games`, …); the previous-game margin was already there. Same freeze
window, same idempotent upsert; per game the collector now writes 12 decision
rows (6 rules + 6 research sides) instead of 8. Nothing is backfilled: three
of the four new rules are early-season only and will first collect in Sept
2027; blowout-dog collects from Week 10. Not added (we lack the inputs):
AN's public-betting, playoff, wind and prior-season systems.
UI: `resultCard` is now a system card — win % and ROI in the top right,
active (pending) picks, record, and a cumulative-units sparkline from settled
entries in kickoff order; every fixed rule shows a card even before its first
match. The scope button reads "Systems (fixed rules)". Collector shim
repinned to this commit. Tests: `tests/betting-signals-core.test.js` (v346
block), collector decision counts 8 → 12.


### v345 — Closing line value for the app's own picks

Jack, after the Signals Lab review: "If u think we should then build it."
Models → Performance now shows closing line value (CLV) for NFL and CFB
spread and total picks: each saved pick line vs the odds collector's LAST
PREGAME DraftKings quote for that event (`betting_quote_snapshots`, public
SELECT, since 30 Sep 2026). Points are from the bettor's seat (+0.5 = the pick
had a half-point better number than the market closed at); totals: over
wants lower, under wants higher. `performance-core.js` `closingValue` /
`clvSummary` are pure and tested (`tests/clv.test.js`). `cloud-ai.js`
`lastPregameQuotes(sport, id, startsAt, provider)` makes ONE narrow request
per event (≤6 rows, newest first, same book only); `performance-ui.js`
reads settled events the device hasn't seen yet in batches of 20 after each
paint and keeps the answer in `sportshub:clv:v1`, so every settled event is
read once (misses retry after 24 h). Labelled "last pregame quote", never
"closing" — BETTING_SIGNALS.md's rule stands — and quotes more than 60 min
before kickoff are flagged "early quote" (CFB often is). Moneyline is not
measured (price-based). The old "closing-line value is not available"
coverage sentence is replaced. No schema, collector or Edge change; no model
constant touched. ⚠️ SUPERSEDED in v345: the v240-era note that CLV cannot be
shown because no closing quote is saved.


### v344 — Signals Lab: Action Network PRO signals graded against the close

Jack spent Nov 4 reading the PRO Signals screen for app weeks 1–8 and asked
for the review to live in the app instead of chat. `signals-lab.html` is a
standalone Labs page (same pattern as trivia/workout). Grading rule, one for
every signal: the side a signal sits on "wins" when it covers the closing
spread; pushes excluded; break-even 52.4% at -110. Seed result on 116 games:
Big Money 25-27-2, Sharp 41-44-2, Systems 18-14-1, Projections 9-16-1,
Experts 44-44-1; sides with zero signals 33-21-1; the side with more signals
39-52-2. The page says in its method notes why none of this is proof
(closing-line grading, ~40 cuts on a small sample). Sharp move counts and
Strong/Good only exist for weeks 4–8 (read from game pages). Four Week 1
games and IND@WAS (no line) are not in the seed. The seed test pins these
records so a data edit that changes them fails loudly. No model constant,
collector or Supabase table is touched; the ESPN call is the same public
scoreboard the app already reads, on demand only.


### v343 — Owner-override QBs project from a small sample

Jack: "Use the 20 plays." An owner-confirmed QB (v342 override, not a backup
swap) now needs `OWNER_QB_MIN` = 10 measured plays instead of 25
(`nfl-football.js` `candidate()`). Below 25 it adds a `lowSample` assumption,
so the forecast is Provisional and the card foot reads "low sample, NAME has N
measured plays (your QB override; usual minimum 25)". Same qbPrior shrinkage;
no weight changes; ESPN-listed QBs still need 25. Week 9 check on current
data: JAX @ BAL with Fagnano projects JAX 61.6% (JAX by 3.7) vs 59.9% with
Huntley. Collector shim repinned. Tests: `tests/nfl-live.test.js`.

### v342 — Owner QB override for the NFL model

Jack follows lineups closer than ESPN's depth chart (Week 9: ESPN still listed
Huntley for BAL; Jack: emergency QB Fagnano starts). New
`data/nfl-qb-overrides.json`: each entry (season, team abbr, optional eventId,
name, ESPN athleteId, setAt, until) replaces the listed starter in
`SportsHubNFLLive.evidence()` as an owner-confirmed QB (`source: 'Owner QB
override'`, `confirmedStarter: true`, original listing kept under `override`).
If the override names the listed backup, the listed QB becomes the backup.
It changes WHO starts, never a weight: the 25-play QB-history minimum still
applies, so a thin-history starter (Fagnano: 20 plays) withholds the forecast
instead of projecting with the wrong QB. Entries expire at `until`. The
collector reads the file from `main` via raw.githubusercontent (5-min cache), so
a new override is a data-only commit with no redeploy; the browser reads
`data/nfl-qb-overrides.json` and the source check says "your override".
Immutable first-pregame `ai_predictions` rows are never rewritten.
Collector shim repinned to this release. Tests: `tests/nfl-live.test.js` (+2).

### v341 — Games Ahead Today option

⚠️ SUPERSEDED in v395. Daily college football games also require a Top 25 team.

Games Ahead now has Today beside All. Today uses explicit date scoreboards for
NFL, FBS CFB (including unranked teams), MLB and NBA, filtered by the device
calendar day. Scheduled, live and final games are included; all rows are shown
and selecting Today clears Edges only. All and league views retain their weekly
football scope and compact pagination. Feed failures remain visible. This is a
frontend-only release; collector deployment pins remain unchanged.

### v340 — Totals out of the headline records

Jack: "totals are awful … remove totals from the overall performance. You can
still track that as an individual stat but I don't like that it brings down
the numbers for each sport model."
- `SportsHubPerformance.headline(rows, market)` drops `market === 'total'`
  unless a market filter is set (`HEADLINE_MARKETS` = moneyline, spread).
  Models → Performance (all-markets view): the top tiles, profit chart and
  By-sport rows count winner + spread only, plus a separate "Totals · all
  sports · Tracked separately" row. A single sport's By-market list still
  shows Totals (marked "Not in headline"). Trends: the all-sport tiles/chart
  and each sport's summary line exclude totals; each sport's own Totals
  trends section is unchanged. Market: Totals still shows totals alone.
- Ticker UPDATES: the 24h MODEL record is winner + spread; totals get their
  own "TOTALS Last 24h" line.
- Unchanged: capture, grading, Game history, flips (moneyline only), the
  per-market evidence cards (already separate), and forecast error tables.
- Effect on 3 Nov 2026 current cohorts: NFL 98-91-2 → 74-54-2 (−15.40u →
  −0.15u); CFB 194-139-2 → 164-87-2; MLB 162-116-5 → 130-84; NBA 184-137 →
  133-81 (+4.26u → +13.81u). Totals alone 137-177-5, −76.06u.
- Tests: performance-core +1, ticker +1.

### v339 — Research screen: results first, and the situations freeze fixed

Jack: "clean up all the slop … the real info is far down, and this screen seems
to freeze the app while it loads".
- 🚨 **Freeze:** `SportsHubSituations.coverage` ran `dimensions()` twice per row
  per situation, and every call built a new `Intl.DateTimeFormat` — 25 × 2 ×
  420 rows ≈ 21k formatter constructions, one ~10 s main-thread block on a
  phone (measured 45.8 s at 4× CPU throttle). Now one shared formatter,
  `dimensions` memoized per row object (WeakMap), and coverage is a single
  pass. Same results; the expanded tables were checked against v338's.
- **Lazy situation bodies:** rows render collapsed with only the quick-view
  chips; tables + matching games are built on first open
  (`SportsHubSignalsUI.situationBodyHTML(id)`, filled by a capture-phase
  `toggle` listener in app.js). DOM for the view 13,130 → 470 nodes.
  Measured after: under 1 s of main-thread work at 4× throttle.
- **Cleanup (all three research views):** heading + view buttons, then one
  line "70 games · Oct 2 – Nov 1 · N filters on", then a collapsed
  "Filters & dates" fold (auto-open when filters are active), then results.
  The intro paragraph, research-not-strategy note, saved-dates note, "too
  early" note, "What the numbers mean" and the model-page shortcuts all moved
  into one closing "About these numbers" fold. Situational trends drops the
  "25 situations" heading/paragraph and the raw "Inspect saved test entries"
  table; the v338 key is now a two-chip legend. Opened situations drop the
  "Bets on the … only" subline (the row label says it) and fold the matching
  games list behind "N matching games".
- Tests updated (betting-research, performance-core, research-situations);
  371/371. Checked at 390/1280px, no overflow, no page errors.

### v338 — Situational trends rows show record + win %

Jack: "put record and % for these as a quick view so I can see which ones are
worth looking at" (NFL Picks & Research → Situational trends). Each situation's
collapsed row now carries one chip per market under its name — `ML 8-2 80%`,
`ATS 5-5 50%` (game-wide rows add `Over`/`Under`) — replacing "· Results ready".
- `quickRecords(groups, def)` in betting-signals-ui.js, over the same
  `C.performance` groups the expanded tables use, so chips always equal the
  tables. Team situations (`def.bet`) sum that team's home + road rows (same
  bet). Game-wide situations show the LEADING side per market (Road ML, Home
  ATS, Under…) because the two sides are the same games mirrored. If a market
  ever holds more than one sample, the largest settled sample is shown —
  samples are never added together (one sample per market as of 1 Nov 2026).
- Win % excludes pushes. Tone: green ≥55%, red ≤45%, only with 5+ decided
  bets. A one-line key above the list says moneyline % ignores price.
  ⚠️ SUPERSEDED in v339: the key is a two-chip legend; bodies render lazily.
- CSS: v338 block at the end of betting-signals.css. Display-only.
- Test: `tests/research-situations.test.js` (+1). Checked at 390/1280px on
  live data; chips matched every expanded table checked.

### v337 — Bigger ticker

Jack: "enlarge the ticker". ticker.css v337 block (last in the file, so it
wins): phones `--tk-h` 30 → 42px and type 14 → 18px; desktop 34 → 44px and
15 → 19px; section badges, league tags, clock/status, tier and result chips
and the live dot all scaled ~1.3×. Page padding and the desktop sidebar
already follow `--tk-h`. Checked at 390px (ticker 42px, header starts at
42px, no sideways overflow) and 1280px (44px, sidebar top 44px).

### v336 — Model history cache moves to IndexedDB (storage full fix)

Jack: saving a game showed "Could not save: this browser's storage is full or
unavailable." Measured 1 Nov 2026 after a normal session: localStorage held
~10 MB (UTF-16) — `sportshub:cloud-ai:v1` alone was 1,271 `ai_predictions`
rows ≈ 4.0M characters (`snapshot.features` ≈ 70% of each row). Safari allows
~5 MB per origin, so EVERY other write failed (bookmarks, forecast locks, the
ESPN disk cache, `sportshub:aitally`).
- cloud-ai.js now persists the history to IndexedDB (db `sportshub`, store
  `kv`, key `sportshub:cloud-ai:v1`). `cached()` stays synchronous via
  `memory`, filled from IndexedDB at boot (then `sportshub:cloud-ai` fires so
  screens repaint) and by every `sync()`. A legacy localStorage copy is read
  once, written to IndexedDB, then deleted — the delete frees the quota on the
  first load of v336. No IndexedDB (tests, odd browsers) → old behaviour.
- desk.js `saveWatch`: on a quota error it clears the ESPN disk cache
  (`dcClear`, refills on the next fetch) and retries once before showing the
  toast — your saved games outrank throwaway payloads.
- ⚠️ Do NOT put the history (or anything row-shaped from Supabase) back into
  localStorage.
- Test: `tests/cloud-ai.test.js` (fake IndexedDB: migrate, delete, sync never
  rewrites the key). Browser check: a 4.09M-char legacy key was migrated
  (1,271 rows in IndexedDB), removed from localStorage, and a watchlist save
  then succeeded.

### v335 — Today drops the clubhouse banner; Eagles / Red Sox move to Leagues

Jack: "remove your clubhouse too — I can get to those through the league tab,
or at least I should be able to". He couldn't: the Leagues grid only had
NFL / CFB / NBA / MLB.
- Today: `.desk-page-heading` is visually hidden on `body[data-desk-panel="home"]`
  (kept in the DOM so Today still has its h1 and the route focus target).
  `#desk-follow-teams` markup removed (`paintClubs` already returns without it).
  Page title is now "Today" (desk.js `meta.home`, index.html h1).
- The heading's Refresh button is hidden with it, so The Games Ahead header
  gets its own `.desk-agenda-refresh[data-desk-refresh]` (same delegated
  `refresh()`).
- Leagues grid: Eagles and Red Sox cards first (`data-desk-route="eagles"` /
  `"redsox"`), in club colours.
- Test in `tests/desk-core.test.js`. Checked at 390px: Today starts with The
  Games Ahead at 94px from the top; both new Leagues cards route correctly.

### v334 — Live score rail removed; the ticker gets its own filter

Jack: "remove these live scores since we have games ahead and the ticker now"
… "still give me filter options for the ticker".
- Gone: the rail cards (`liveRailCard`, `mgcBaseball/mgcFootball/mgcGeneric`),
  the league bubbles (`paintRailLeagues`, `sportshub:railoff`), the SCORES
  toggle (`paintRailToggle`, `sportshub:railhidden`) and the `#rail-wrap` /
  `#live-rail` / `#rail-toggle` markup. Rail CSS (`.lrc*`, `.rail-*`) is now
  dead weight and safe to delete.
- Kept: `renderLiveRail()` — same name, same callers — is now a data-only 30s
  slate refresh. It hands EVERY followed league's games to
  `SportsHubTicker.setScores(all)` (unfiltered) and drives `paintLivePips` /
  `liveFavSports`. The ticker owns all filtering now.
- Ticker filter (ticker.js, `#ticker-filter` header button → `#tk-filter`
  panel): Leagues (NFL/CFB/MLB/NBA), Show (Scores, Model picks, Results,
  Updates, News) and "Live scores only". Saved in
  `sportshub:ticker:filter:v1`; first run migrates `sportshub:railoff` leagues.
  Updates have no league so a league filter never hides them; news items now
  carry `sport`. The button reads "Ticker · N" when N filters are on. Changes
  rebuild the strip immediately. Pure `applyFilter/normFilter/filterCount` are
  exported in `_pure` and tested.
- 🚨 The panel re-renders on each toggle, which detaches the clicked button —
  `onPanelClick` stops propagation so the document "click outside" handler
  doesn't close the panel.
- Tests: `tests/live-rail.test.js` rewritten for the data-only refresh;
  `tests/ticker.test.js` +2; the rail case in `possession-label.test.js` removed.

### v333 — Box score moves above the Game Report, live/final only

Jack: move the box score above the Game Report, and show it only once a game
goes live. `#md-boxscore` now renders right after `#md-live-situation` /
`#md-live-note` and before the Game Report, filled only when the summary
status is `in` or `post` (the empty slot is always present). In
`refreshOpenGameDetail` the box-score refresh now runs before the
"no live situation" early return, so a modal opened pregame fills in at
kickoff and between-plays polls still update it. Test in
`tests/boxscore.test.js` locks the order and the gate. Checked at 390px:
live BAL @ BUF shows Live Situation → Box Score → Game Report; pregame
LAC @ LAR shows no box score.

### v332 — Condensed Game Report cards and player prop cards

Jack: props and the game report "take up far too much room". Measured at 390px
on live BAL @ BUF: Game Report 630 → 426 px, Top player props 680 → 328 px.
Nothing was removed — it moved behind a tap.
- Game Report `card()` (gameReportHTML): still `class="gr-mkt"` (tests count
  it) plus `data-mkt="moneyline|spread|total"`. Model / Book each sit on one
  line; money-lean `.gr-flag` lines stay visible; every other extra (break-even
  math, money bars, under-the-play-bar and NFL no-bet reasons, experimental
  probabilities) folds into a per-card `<details class="gr-more">Details`. The
  spread/total second lines ("projects BUF by 5.3", "model total → Under")
  are hidden — the pill already says it. The standalone "Incomplete model
  inputs — grades withheld." line moved into the notes toggle (the Moneyline
  pill already says "grades withheld"). Locked line shortened to "Locked
  pregame forecast · saved …".
- Prop `card()` (player-props.js, used in the game screen AND the props page):
  name + "#1 · NYJ" and status on one line, the pick, then one numbers line
  (Proj · L5 · Hit · Model % · +EV/Lean chip). Model-estimate sentence, book
  and saved time moved inside "Why this prop".
- CSS in desk.css (v332 blocks). Display-only.

### v331 — Player box score replaces Key Players on the game screen

Jack asked to remove NFL "Key Players" and add a box score for every game.
- `nflKeyHTML` is deleted (it read scoreboard season leaders and showed
  "Season stats appear once the season starts" on live games). Top Performers
  stays skipped for NFL (v316) — the box score carries those leaders in full.
- `boxScoreHTML(sport, data, id, side)` (app.js) renders ESPN summary
  `boxscore.players` for NFL, CFB, NBA and MLB inside
  `#md-boxscore[data-acc-boundary]` (⚠️ SUPERSEDED in v333: now directly under
  Live Situation, above the Game Report, live/final only). Away team first even when
  ESPN lists home first. CSS-only radio toggle (away/home) shows one team at a
  time. Football: Passing/Rushing/Receiving up front, everything else in a
  "Defense, kicking and returns" fold; MLB Batting + Pitching (subs indented);
  NBA one Players table plus a "Did not play" line. Groups with no players are
  skipped; team totals as a tfoot. Names use ESPN `shortName`, else
  "R. Bateman" from displayName. Wide tables scroll inside `.bx-scroll` with the
  player column sticky — the page itself never scrolls sideways.
- `refreshOpenGameDetail` re-renders the box score on each live poll, keeping
  the chosen team and an opened fold. Pregame: nothing renders.
- Tests: `tests/boxscore.test.js` on trimmed real ESPN summaries in
  `tests/fixtures/boxscore-2026-11.json` (NFL BAL@BUF, NBA POR@UTAH, MLB PHI@NYM).

### v330 — Football live field (game screen + live games-ahead rows)

Jack shared ESPN's gamecast field and asked for something like it on Today and
in the game screen's Live Situation. New `football-field.js`
(`SportsHubFootballField`: `build`, `fullHTML`, `stripHTML`; tests in
`tests/football-field.test.js`) is the ONE renderer for both:
- 🚨 **Orientation.** ESPN `yardLine` (situation, play start/end, drive
  start/end) is yards from the **HOME** goal line — verified 1 Nov 2026 on
  LV @ NYJ (LV 16 → 84), MIN @ DET (DET 35 → 35) and a DET drive ending in the
  MIN end zone (→ 100). We draw away LEFT / home RIGHT, so x = 100 − yardLine.
  Pre-v330 the modal bar and the score-rail strip (`mgcFootball`) used
  yardLine as the left % with both ends labelled "EZ", which put the ball on
  the correct spot but drawn mirrored relative to every team-labelled view. The
  rail strip now uses the same x = 100 − yardLine.
- Game screen (`footballSituation(sit, comp, data, g, sport)` in app.js):
  Down / Ball on / Drive tiles; field with team-color end zones (`teamObj`
  now carries `color`), yard numbers, ball marker with possession abbr and
  direction arrow, blue line of scrimmage, gold line to gain (goal line on
  "& Goal"), drive line from `data.drives.current` (summary) or the
  scoreboard `lastPlay.drive` ("Last drive · Touchdown" when it has a result,
  else "This drive"), red-zone shading, last play, and **ESPN live win %**
  (summary `winprobability` last entry, else scoreboard
  `lastPlay.probability`) beside the saved pregame model pick
  (`savedPregamePick`, official version per league).
- Games ahead: live NFL/CFB rows get `stripHTML` — "BUF ball · 2nd & Goal at
  BAL 5 · Red zone", a mini field, and "Live win (ESPN) BUF 88% · Model
  pregame BUF 69%" — above the model chips.
- ESPN flags kickoffs/timeouts `isRedZone: true` with `down: −1`; red zone is
  only shaded on a real down (that is why the old bar turned all maroon).
- No possession id → no team label and no direction (v304 rule kept).
- `tests/possession-label.test.js` updated to the new markup; still asserts
  the team WITH the ball is labelled, never the side of the field.
- Display-only. No collector, model, capture or grading change.

### v329 — Games ahead: saved vs now

Jack checked v328 on his phone: every number matched the saved records, but the
chips are the SAVED pregame read (BAL@BUF etc. saved 26 Oct ET) while the line
row is TODAY's ESPN line, and nothing said so — TEN@CIN showed a `CIN −10`
chip beside a `CIN −13.5` line. Now:
- Foot line reads `Model saved <date ET>` (earliest `captured_at` of the
  game's official rows) before the projected score.
- `gameRead().moves` — one note per market whose saved line differs from
  today's: Spread `CIN −10 → −13.5 now · still covers by 1.5` (cushion =
  saved projected margin vs today's spread, picked side), Total `U 46.5 →
  44.5 now · still under by …`, ML `BUF −192 → −162 now · edge now +9.6`
  (model probability vs TODAY's no-vig price). Green rule = still clears /
  positive, red = now short / negative. No note when the line is unchanged.
- The points badge stays the saved-price edge (tooltip + read note say so).
- Projected score always shows one decimal (`DAL 26.0`, was `DAL 26`).
- Files: `desk-core.js`, `desk.js`, `desk.css`, `tests/desk-core.test.js` (+1).
  Display-only; no collector, model, capture or grading change.

### v328 — "The games ahead" rows carry lines and the model read

Jack asked for more lines and model info on Today → The games ahead, and picked
items 1–5 + 8 from a menu. Each non-final row now shows, all display-only:
- **Book line** — ESPN spread (favorite-oriented, e.g. `BUF −3.5`) and O/U,
  plus each side's moneyline under the team abbreviation. A started game uses
  this device's pregame snapshot (`shownOdds`) and is labelled "pregame line".
- **Model chips** — Winner (abbr + confidence %), Spread (saved selection),
  Total (O/U + saved line) from the OFFICIAL saved pregame `ai_predictions`
  rows. Green = that row's tier is Edge/Best/Alert. No saved row → "No saved
  forecast for this game yet"; nothing is recomputed here.
- **Edge badge** in the meta line — moneyline `model_probability −
  market_probability` in points, prefixed with the tier name when tiered.
- **Dog flip** badge (tooltip + read note explain it) — identical rule to v327 `isFlip` (saved
  price ≥ +100 and model probability > 50%).
- **Projected score** from the saved `snapshot.forecast` margin (home-oriented)
  and total; |margin| < 1 reads "Proj. about even · N total" so it never
  contradicts a coin-flip winner chip.
- **Slate strip** above the list: games (non-final, current filter) · edges
  (moneyline tier Edge/Best/Alert — same definition as the board's `isEdge`) ·
  dog flips, and an **Edges only** toggle (edge OR flip; in-memory, resets on
  reload). A collapsed "How to read these rows" note explains every number.
- 🚨 **Bug fixed on the way:** the desk called `gameForecasts(rows, 'v239')`,
  so NFL (`nfl-football-v1`) and NBA (`nba-v1`) official rows never reached
  the radar or the brief's stat tiles. Both now pass `officialVersion`
  (`SportsHubNFLLive.versionFor`). The brief's "Upcoming games / Saved
  forecasts / Awaiting grading" counts rise accordingly — they were
  undercounting, not the new numbers overcounting.
- Files: `desk-core.js`, `desk.js`, `desk.css`, `tests/desk-core.test.js` (+2).
  No collector, model, capture, grading or schema change.

### v327 — Underdog-flip record on Performance

Jack asked to track the record when the model picks a team the book has as the
underdog (book +140, model −150). Models → Performance now has a **🐶 Underdog
flips** section (`#ph-flips`, after the by-sport/by-market list):
- **Definition** (`SportsHubPerformance.isFlip`): a saved pregame **moneyline**
  pick whose saved `price` is plus money (≥ +100) while its saved
  `model_probability` for that same side is **> 50%**. A row with no saved
  probability is NOT a flip — it can't be shown the model favored them.
- `C.flips(rows)` → overall `summary`, `bySport`, `byStrength` (model's fair
  price: Lean −101 to −124 · Solid −125 to −149 · Strong −150 or shorter;
  edges are p = .5556 and .6), `upcoming` (pending, kickoff order) and `latest`
  (settled, newest first). `C.fairAmerican(p)` turns 60% into −150.
- UI: stats tiles, the two tables, an Upcoming flips list and a collapsed
  Latest settled flips list. Each row shows Book vs Model price and the result
  in units. Hidden when the market filter is Spread/Totals; follows the same
  window and model-version filters as the rest of the page.
- Read-only over existing `ai_predictions` rows. No collector, model, capture,
  grading or schema change. Starting record (current cohorts, 31 Oct 2026):
  46 flips, 19-21 with 6 pending, +3.80u. Tests in `tests/performance-core.test.js` (+2).

### v326 — Rolling top ticker: scores, model picks, results, updates, news

Jack asked for the scores to become a rolling ticker fixed to the top of the
screen, with sports news, model picks and updates in it. `#ticker` is the first
element in `<body>`, `position: fixed` at the top of every screen (34px desktop,
30px phone, `--tk-h`); `ticker.css` pads the body and moves the desktop sidebar
down by that height. z-index 49: above the sidebar (48), below the game modal
(50). It scrolls continuously (CSS translate loop over a duplicated run, ~55
px/s), pauses on hover/touch, and goes static/swipeable under
`prefers-reduced-motion` or when everything fits.
- **Sections, in order:** SCORES (live → upcoming → final, your teams first,
  max 40; respects the rail's league filter) · MODEL PICKS (pending official
  cloud picks starting within 30h, tiered first, max 14) · RESULTS (current-version
  picks graded in the last 24h, ✓/✗/=) · UPDATES (24h W-L-P and the last
  `ai_job_runs` row) · NEWS (ESPN league headlines, deduped, newest first, links
  open ESPN). Empty sections are dropped.
- **Sources:** scores come from `renderLiveRail` (`SportsHubTicker.setScores(shown)`)
  on the existing 30s cycle, so the ticker makes no scoreboard calls of its own.
  Picks/results/run are three small windowed read-only Supabase queries every
  5 min (current cohorts only: `nfl-football-v1`, `nba-v1`, `v239` for CFB/MLB).
  News uses `fetchJSON` with the same 10-min cache as Home headlines.
- **No mid-read jumps:** same item set → text updated in place; a changed set
  rebuilds at the end of the current loop (immediately during the first 20s
  after launch, and at most 4 min later otherwise).
- Tapping a score, pick or result opens that game's report.
- The existing Scores button and detailed rail cards are unchanged.
- Display only: no model, collector, grading or storage change.
  Tests: `tests/ticker.test.js`.

### Collector fix (no app release) — sports-hub-ai NBA work budget (collector label v323)
From 20 Oct 2026 (the day the NBA pass went live) `sports-hub-ai` died at the Edge
Function's **2 s CPU cap** (HTTP 546 "CPU Time exceeded", 23–31 s in) on 33% of
runs, then 67%, then **72% on 23 Oct (31 of 43)**. Nothing was lost — every NFL
Week 7 and Top-25 CFB game was saved in all three markets and priced, finals
graded — because the stalls landed in the LAST pass (NBA, run 1805 saved NBA
rows at +25 s before dying). Cause, measured by profiling the deployed index.ts
under Node with real payloads: the NBA pass re-forecast EVERY eligible game on
EVERY run (`SportsHubNBA.load` pulls four full-season team schedules per game;
~80 downloads, ~91 MB JSON for 20 games, 0.86–1.05 s CPU) although
`ai_predictions` is first-write-wins, so the work wrote nothing after the first
observation. Fix, NBA only: new `supabase/functions/_shared/collector-budget.js`
— one query reads the saved `nba-v1` markets for the eligible slate; a game
whose needed markets are saved (or whose moneyline carries quality flags, so
spread/total can never be written) is **reused** with no download or model run;
the rest are forecast **soonest tip-off first, at most 6 per run**
(`DEFAULT_CAP`), and the remainder **defer** to the next half-hourly run.
`enrichPrices` still runs for every eligible game. The eligibility predicate is
extracted verbatim as `pregameEligible` (tested) and `details.nba` gains
`reused`/`deferred`/`cap`. **No change to any forecast, line, price, freeze
rule, grading or any NFL/CFB/MLB path.** Local measurement before deploy: 2.2–2.7 s
CPU per run → 1.50–1.60 s with nothing saved, 1.25–1.33 s once saved.
**Live result (24 Oct 02:39 UTC, run 1851):** ok in 30 s, 1,466 ms CPU vs
1,587 ms for the old build's run two minutes earlier — NBA 8 eligible / 8 reused
/ 0 forecasts. That saving was small because a quiet night has little NBA work;
the ~1.45 s floor is the NFL evidence build + CFB passes, so the **same reuse
rule was extended to CFB in the same release**: a ranked game is reused when its
official v239 markets AND its `football-research-v2-early` row are saved, with
NO cap, and **never inside 90 minutes of kickoff** (`CFB_PROTECT_MS`) — the
research near window and the betting-signals decision window need a fresh
forecast there. `details.cfb` records eligible/forecasts/reused. ⚠️ Side effect:
for a reused CFB game more than 90 min out, `betting_signal_current` (the live
match-state card) is not re-upserted that run; quotes are still captured, and
decision rows are unaffected because they only exist inside the protected window.
NFL is deliberately untouched — its per-run evidence feeds live signals.
Tests: `tests/collector-budget.test.js` (+9). Watch: `ai_job_runs`
status='running' with no `finished_at` by ET day should fall under ~10%.

⚠️ **Deploy mechanism changed in this release.** The MCP deploy cannot carry the
~160 KB bundle in one call, so the deployed `sports-hub-ai` entrypoint is a
**one-line shim** that imports
`https://raw.githubusercontent.com/mcdermottj639/Sports-Hub/<commit>/supabase/functions/sports-hub-ai/index.ts`
at a PINNED commit; Deno resolves the collector's relative `../_shared/*` imports
against that URL, so the bundled bytes are exactly the repository's at that
commit (stronger provenance than hand-pasted files). **To release the collector:
push `main`, then redeploy the shim with the new commit hash, JWT verification
on.** `get_edge_function` readback shows only the shim; verify a release by the
hash in it plus `details.app` on the next `ai_job_runs` row.

### v322 — Compact Matchup HQ and a complete mobile review

The phone's wall of player-name pills is now one native selector, grouped into
your/opponent starters, bench and reserve, with previous/next controls. Full names
stay visible in the selected profile. Players without an athlete ID still show
their roster and matchup details. Logs clear while loading; late responses cannot
replace the current player, and failed loads offer retry. Targets + carries are
labeled opportunities, not touches. The full game log is a disclosure.

All four tabs remain in one row with keyboard navigation and visible focus.
Overview uses a side-by-side phone scoreboard, explicit scored/projected labels,
and paired slot comparisons instead of a wide table. Spotlight opens Player
Intel. Lineup Lab separates your/opponent sliders, retains exploration through
same-matchup refreshes, and updates the percentile ranges with each input. Live
slider defaults agree with the existing outlook heuristic; refreshed scored
points bound retained scenarios. New season/week/opponent resets exploration.
Bench suggestions exclude live/finished/bye/reserve/out and missing projections,
and explain that slots are evaluated independently. History adds last-three
scoring context, a compact rivalry panel, and wrapping standings team names.
Charts redraw to their actual column width on resize. Shared shell font rules
cannot expand the tab labels. Forecast methodology sits in a disclosure and
identifies the estimate as uncalibrated, without player correlations.

Verified: 332 Node tests and 37 browser checks at each of 320, 390, 768 and 1280px,
using the saved Week 7 fixture and explicitly stubbed logs/rivalry. Coverage
includes tab/label fit, compact selector, all roster players, reserve/no-ID state,
player and scenario retention, live-score bounds, slider/reset/range agreement,
late/failed log responses, keyboard navigation, repeated-mount refresh, and the
missing-opponent guard. Actual iPhone interaction remains for Jack. The v321
sync core, saved league data, backend, collectors and forecast math are unchanged.

### v321 — Keep the complete fantasy matchup while ESPN refreshes

Jack's phone showed an 18-day-old league, no opponent roster and a false 100%
win chance. The previous assembler could replace the matchup/opponent with null
after a partial success, and raw-response caching could rebuild old data. Matchup
HQ also accumulated click listeners on every repaint, so one refresh tap could
invoke several callbacks. The saved league's first paint awaited the separate
NFL scoreboard request.

`fantasy-sync.js` now owns football sync: warm roster first, fetch real network
matchup and opponent, validate their team identities and scores, and publish the
complete core before waiting for free agents/season/standings/rosters. A failed
core leaves the previous assembled snapshot and its timestamp untouched. The
same pending promise covers ordinary and forced refreshes. `coreSyncedAt` is
the time the network core succeeded; supplemental carried copies keep their own
age. Raw football revalidation events no longer start a second assembly. Saved
league/config and cached NFL slate paint immediately, with clear refresh/failure
status; NFL slate refreshes independently. Returning/reconnecting and reopening
Fantasy refresh a core older than five minutes. Two bounded 20s retries remain.

Matchup HQ aborts old event listeners before mounting again. Refresh is a real
disabled-while-busy button, page selection survives updates, and missing opponent,
scores, starter projections or NFL slate suppress the forecast. A previous-week
snapshot is explicitly labeled and cannot claim this week's win chance (Tuesday
4 AM Eastern rollover, DST aware). The classic This Week card uses the same core
guard. The v320 Fantasy dock shortcut is preserved.

Verified locally: 331/331 Node tests; browser regression at 320/390/1280px with
gated network responses, partial failures, five repeated mounts, one request per
refresh tap, slow details, missing/18-day-old opponent cache, and offline reload.
No horizontal overflow or page errors. Read-only live API check on 23 Oct 2026
took about 17s for roster then matchup/opponent; this frontend change does not
remove that backend latency. No backend, collector or model changes. Actual
iPhone interaction remains to be checked by Jack.

### v320 — One-tap Fantasy access

The phone dock is Today / Models / Fantasy / Leagues / More. Fantasy replaces
Research in the center slot and opens the existing Fantasy HQ directly;
Fantasy section links also keep that tab selected. Research desk moves into
More → Go deeper and remains in the desktop sidebar, search and Today promo.
The five roomy touch targets, league shortcuts, Matchup HQ, saved league
snapshot and background sync are preserved. This changes navigation only;
there is no backend, model, collection or app-data change.

### v319 — Matchup HQ: the weekly matchup, analysed, inside the Fantasy tab
⚠️ SUPERSEDED for presentation and exploration behavior in v322: compact player selector, paired slot comparisons, grouped scenario controls, responsive charts, and retained same-matchup exploration. Usage is labeled opportunities; game logs and methodology are disclosures. The source adapters and forecast math remain.
The owner asked for the fantasy matchup dashboard he had been iterating on in chat (and a GPT mockup of it) to live in Sports Hub, where it reads the league live instead of from a snapshot. New `matchup-hq.js` (one global, `SportsHubMatchupHQ`: a PURE `.model` under `tests/matchup-hq.test.js`, plus `.render(box, ctx)`), reached from the live football page's "📊 Matchup HQ" buttons (hero and This Week card); `fanState.footballView = 'hq'`, and `paintFootballView()` now routes every post-sync repaint so a refresh never drops the owner out of the view he was on. Four tabs, all off the league object the tab already holds (`rosterFull`, `opponent.roster`, `matchup`, `season`) plus the NFL week slate with its ESPN lines (`scoreboard('nfl')`, the same read the NFL tab makes):
- **Overview** — scoreboard with records, banked vs projected-to-come bars, win chance; **paths to victory** (both finals' likelihood curves); **what decides the week** (each side's anchor, the game carrying most of your remaining points, the opponent's lowest Vegas team total, injury tags); slot-by-slot edges; spotlight; a **rooting guide** of every game with a starter on either side, by kickoff window (Eastern), with the line and O/U.
- **Lineup lab** — scenario sliders for every unfinished starter on both sides; finals and win chance recompute live. Floor/projection/ceiling (P10/P50/P90). Starter-vs-bench by slot (bye and IR players are never offered).
- **Player intel** — ESPN athlete game logs, read **browser-direct** from `site.web.api.espn.com/apis/common/v3/.../athletes/{id}/gamelog` (verified 23 Oct 2026 to send CORS for the app's origin; the v310 `/teams/{id}` block is site.api.espn.com and does not apply), cached 1h via `fetchJSON`. Touches/yards/TD by week, last-3 trend, matchup notes with the Vegas total and ESPN's `prk`, injury status as of the sync.
- **History** — the rivalry panel reads **League History's own `history.js` + `espn.js`, loaded as `<script>` on demand** (`loadLeagueHistory`, `LeagueHistory._stats.PAIRS` / `.career`, `LeagueESPN.mgrFor`). ⚠️ **LINKED, NOT COPIED** — the banner at the top of this file says the archive exists exactly once, so nothing from it is stored here; a load failure says so. Plus weekly trend vs league average, consistency bands, playoff outlook (ESPN's own `playoffPct`; win/loss record placed against the current standings, other results not included), standings.
- **Win chance method** (shared with the scenario lab and the P10/P90): projected margin over the combined spread of both teams' remaining points; each team's spread is the league's week-to-week scoring swing (SD of every team's scores around its own average, `leagueSd`) scaled by `sqrt(remaining/full projection)`. In-progress players count their points so far plus half of what is left of their projection. An estimate built on ESPN's projections, never ESPN's number — the page says so. It is NOT `footballWinProb` (the logistic heuristic on the This Week card); the two can disagree, and the HQ one is the documented one.
- Styling is the new `.mhq-` layer (12) at the END of `styles.css`: a deliberately dark board inside the light app (owner's call), every colour scoped under `.mhq` so the shell's tokens and the board's never meet. Green = you, orange = opponent throughout.
- Verified: 320/320 Node tests (`tests/matchup-hq.test.js` +12 against a real Week 7 fixture, `tests/fixtures/matchup-hq-week7.json`); headless Chromium at 390px drove all four tabs, a slider move (CMC to 30 → win chance 46.5% → 29.6%) and reset, the intel fetch and the rivalry load with stubs: no horizontal overflow, no console errors. Not yet checked on the owner's phone.

### v318 — CFB projected total loses its OVER lean (−2.6 pts)
Jarvis model-watch flag, fix plan approved by the owner 21 Oct. The CFB total is the two teams' raw season PF/PA averaged (`(h.ppg+h.papg+a.ppg+a.papg)/2`) with no opponent adjustment. On all 64 `v239` CFB total rows saved before this change it sat **+2.58 above the book line** (SE 0.39) and 57 of 64 picks were OVER; the 45 graded went 19-26 (OVER 19-21, UNDER 0-5), projection minus final **+3.98** (SE 2.30) vs the book's +1.14.
- **Fitted to the BOOK, not the finals.** Model-minus-line has an SE of 0.39 on 64 rows; model-minus-final has 2.30 on 45. The gap to the line was **stable** (+3.10 before 9 Oct, +2.77 after, +1.98 on the pending 24 Oct slate) — the plan's "+1.4 early → +6.4 late" vs-final growth is the slate's scoring moving (the book's own error went −5.9 → +2.7 over the same split), not the model drifting.
- **Option A (flat offset), not B (opponent adjustment).** Out-of-time check (fit before 17 Oct, test 17 + 24 Oct, n=37): flat −2.82 → mean |model − line| 1.87, OVER 14/37; a scaled fit (line ≈ a + b·proj) → 2.00, 19/37; uncorrected 2.63, 35/37. The gap does grow with the projection (top quartile +4.3, bottom +1.4), which is the no-opponent-adjustment signature, so B remains the real fix — but it needs opponent schedules the sandbox cannot reach and cannot be validated on 45 games. A is the measurable step.
- `CFB_TOTAL_OFFSET = 2.6` in BOTH `app.js` and `sports-hub-ai/index.ts`; `tests/cfb-total-offset.test.js` asserts they match and that only the CFB path subtracts it. The collector stores `features.cfbTotal = {raw, offset, cal:'cfb-total-offset-v1'}` on every new CFB row (official and research rows both carry `features`), **which is how a re-read splits pre/post** — `model_version` stays `v239`, deliberately: bumping it would restart the CFB moneyline and spread cohorts too.
- **Replayed on the 45 graded games** (in-sample, so read loosely): OVER 40/45 → 23/45, bias vs final +3.98 → +1.38, MAE 12.91 → 12.78 (book 11.77), record 19-26 → ~20-25. **This removes the lean; it does not make CFB totals beat the number.** They stay research-only.
- New rows only: saved rows are first-write-wins and nothing is rewritten. A scheduled game already saved (the 24 Oct slate) shows the adjusted total in the browser beside the original saved pick, which the saved-pick strip already labels as a flip.
- ⚠️ **Not changed, and pushing the same direction:** `market-probability-config.js` `cfb_total` (residual-t, n=6, Sept) centres at projection **+4.67**, i.e. it adds an OVER lean of its own to the experimental CFB total percentages. Refit is manual (`scripts/fit-market-probability.js`) and was not in the approved plan.
- **Void condition:** if the next two model-watch reads (rows with `features.cfbTotal` only) show projection − final under 1.5 points *without* this offset, drop it. Never refit the offset on rows it produced.

### v317 — "Read only" means not a play, not "not saved"; no live note before kickoff
The owner asked why a CFB spread (IU −7, model IU −8.5) said "read only". The pill is right: a 1.5-pt edge is under `ATS_EDGE_MIN.cfb` (3; NFL 2), so it is a read, not a play. The sentence under it was wrong: it said "shown, not recorded", but since v288 the `sports-hub-ai` collector saves every unblocked spread and total selection regardless of edge (`rowBase` pushes spread/total when the projection is finite and not quality-blocked). The under-bar lines now read "N pts is under the X-pt play bar — still tracked, not a play" (spread and total), and the soft-read note says "not counted as a play". Display text only — `atsRead`/`totalRead` gating, tiers, the collector and grading are unchanged.
- **🐛 "Waiting for a live situation update." showed on scheduled games.** `refreshOpenGameDetail` (30s cycle) showed the note for any state other than `post`, so a pregame modal picked it up on the first refresh. A `pre` state now hides the note and returns. Test: `tests/live-detail-refresh.test.js` (+1). Node 302/302.

### v316 — Game modal: one place per number, and pre/live/post each say what they are
The owner's screen recording of the whole WSH @ SF modal, after v315: the three market cards were followed by a Betting Odds grid, a "model agrees with the line" banner, a Model breakdown of the same three markets, a Saved pregame report repeating the same three picks, two separate notes toggles, three "not matched" signal cards with a methodology note, and NFL Key Players beside Top Performers carrying identical stats. *"Want the visuals good for all and no repeating info."*
- **Removed, because the cards already carry it:** `oddsSectionHTML` and `marketCompare` (deleted), the `Model breakdown` + `marketRowsHTML` block in the modal (`marketRowsHTML` still serves the slate cards), the separate `Why — Factor Breakdown` section, and `Top Performers` for NFL games (`nflKeyHTML` reads the same scoreboard leaders). What those sections carried that the cards did NOT is folded in: the break-even/EV line sits on the Moneyline card; the v252 experimental cover/hit chance sits on the Spread/Total card when `marketProbabilityFor` has one; `aiFactors` rows ride inside the report's one toggle, now titled **"Why this read · inputs & movement"**.
- **One caveat line per card.** An NFL total that is both a no-bet and under the 4-pt bar used to show "(read only)" in the pill AND a separate "No-bet" row. The pill says `· no-bet` (or `· read only`) and one sentence carries both reasons.
- **The money % name their source** (`.gr-src` over the cards: "DraftKings only, via VSiN · updated 7:24 PM · multi-book apps (Action, etc.) will show different %") — the owner compared our total bet % to Action Network's 77/23 and asked whether ours was right. It is right for DraftKings; Action is a multi-book blend. `splits.fetched` (epoch seconds, backend b7+) gives the time. ⚠️ Over/Under row mapping is still the VSiN convention (away row = Over), unverifiable from the page itself.
- **`saved-game-report.js` is a strip, not a report.** Official cloud picks render as one `.gr-saved` block — market · selection (price) · result when settled — with a `now reads …` flip note when the live read has moved off a saved side (total/winner/spread, computed from `pred` + the odds `mount` now receives; never after a final). Inputs JSON, previous-model/research windows, the official-pick detail and the raw archive live behind one `Saved pregame archive · N snapshots` fold. The projection sentence the labelling test checks (`tests/team-labels.test.js`) is inside that fold. Props mount under the strip, so model → saved pick → props read in one run.
- **Signals fold to one line** (`#md-signals-fold`, `details.md-fold`): `paintSignalDetail` → `signalFoldLabel` writes "Betting signals · 1 of 3 systems match" (green when any match) or "history collecting"; a `focusSignals` deep link opens the fold. Disabled config hides it.
- **Finals grade their cards.** `gameReportHTML` adds `✓ HIT / ✗ MISS / PUSH` (`.gr-res`) beside each pill when `g.state === 'post'` and both scores are present — moneyline by winner, spread by `homeMargin + homeSpread` against `ats.home`, total by final vs line. Display only; grading of the record is unchanged (`gradePending`/Supabase).
- 🚨 **Live bug fixed in passing:** the report's late repaint (`reportP.then`) rebuilt the cards with `shownOdds(...)` and not `pred.lockedOdds`, so on an in-progress game the Book column blanked the moment the splits feed answered. Both renders now prefer the locked odds.
- Verified in headless Chromium against the real `index.html` at 390px with ESPN scoreboard/summary, the Render report and Supabase rows stubbed, `predictGame`/`restoreForecast` stubbed with a fixture forecast (the NFL engine needs the depth-chart relay the sandbox can't reach): pregame (cards + splits + moves + saved strip with the Over 50.5 → Under 51.5 flip), live (🔴 situation on top, locked label, Book column intact after the report lands), final (HIT/HIT/HIT on 27-17 vs SF −7.5 / 51.5, no flip note). No horizontal overflow, no console errors. Node: 301/301 (`tests/game-report.test.js` +2, `tests/saved-game-report.test.js` +1).

### v315 — Game Report: one card per market, and the spread/total money splits finally show
The owner's screenshot of WSH @ SF: the report was a model-vs-book table, two prose lines (total, spread), a 📈 ticker, an "Observed line movement" bar chart of 0-vs-1 moves, and a 💰 moneyline-only money block — five visual languages for three markets. `gameReportHTML` now renders **three identical cards** (Moneyline · Spread · Total): header label + one edge/grade pill, a Model | Book pair of cells with the observed move tucked under the book number (`-380 → -410 (4h ago)`), then that market's DK **money% bar with bets% beside it**, and a 💰 flag on any side whose dollars run 7+ points ahead of its tickets. The 0/1-move bars, the duplicate ticker and the separate disclaimers are gone; the move counts, book consensus and model caveats live in one collapsed "Model inputs, limitations & movement notes" toggle at the bottom.
- **The spread and total splits were never a data gap.** `server/main.py` has parsed all six VSiN columns (`_SIX_COL` = spread/total/ML × handle/bets) since backend b7; the frontend only ever read `ml_handle`/`ml_bets`. Verified against the live `/api/betting/nfl/report?debug=1` (19 Oct 2026): WSH spread 57/38 · total 57/54 · ML 27/11, SF 43/62 · 43/46 · 73/89, which matches the owner's screenshot. **VSiN prints the total group on the away row as Over and the home row as Under** — the Total card maps them that way. No backend change.
- ⚠️ `sharpSignals` and the v160 "folded into the model" line stay on the Moneyline card only — the sharp factor is still moneyline-based. Spread/total flags are display-only divergence reads (same 7-pt deadband), never a model input.
- Display only: nothing about `buildBoard`, `commitRow`, `atsRead`/`totalRead` gating, locks or grading changed. `tests/game-report.test.js` adds three cases (six-column splits per card, ML-only degradation, movement under each book number) — 298/298 pass. Rendered at 390px against the real stylesheet: no overflow, nothing clipped. New CSS is a `.gr-mkt`/`.gr-pill`/`.gr-mrow` block appended at the end of `styles.css`; the older `.gr-head`/`.gr-row`/`.gr-money-row`/`.sa-*` rules are now unused by this card.

### v314 — Situational trend cards name the team being bet
The owner read "10+ days of rest → Moneyline · home vs away · Home team / Away team" as every home and away team in those games. It never was: `S.select` keeps only the observations whose selected team matches the situation, so the rows were "the rested team, when at home" and "the rested team, on the road". The cards now say so. Each team situation carries a display-only `bet`/`betSide` label in `research-situations.js`; `pairedResults` takes the situation definition instead of `true` and titles rows "Rested team (10+ days) · home / · road" (or just "Road underdog" etc. when the situation fixes the side), heads the column "Bet on", and replaces "Matching team sides only" with "Bets on the … only · split home and road". Game-wide situations say "Both teams in every matching game". "N priced results" is now "N priced bet(s)". Market-sides view wording is unchanged. Display text only: no selection, grading, ROI, model or edge-function logic changed, so no function redeploy is needed (the label table rides along in the shared file but nothing server-side reads it).

### v312–v313 — Fantasy no longer sticks on an old saved league
⚠️ SUPERSEDED for football sync in v321: fresh network core publishes atomically;
raw endpoint refresh events do not reassemble football, and manual refreshes share
the active promise. The bounded retry policy and baseball path remain.
After a reload, the owner's phone showed the GM page with record 0-3 (a
week-old copy; live was 0-4), PTS/WK and Points For blank, and "Couldn't load
free agents", while the backend answered every endpoint normally. Two causes.
(1) The `sportshub:fresh` handler returned early unless `sawStale` was set, and
since v220 that only tracks ESPN feeds. So when the only stale copies were
fantasy ones, the fresh roster landed and the tab never re-synced. Backend
(`/api/fantasy/`) payloads now always trigger the re-sync. (2) A roster served
from disk lets the fan-out hit a still-cold container at once, and sections with
no saved copy came back null with nothing older than 3 days to carry.
`syncLeagueOnce` now re-syncs on its own after 20s when free agents, standings,
season or rosters are missing (at most twice, reset by a complete sync).
(3) Reproduced live: the cold fan-out made all seven calls take ~43s, just under
the 45s timeout. A stale (disk) roster is now followed by awaiting the live
roster (`fetchLive`, which shares the in-flight revalidate) before fanning out,
and the backend timeout is 60s.

### v311 — Version label on Today
The header-badge claim in the release ritual had been false on phones since
v272: `#app-version` lives in the desktop sidebar, which is hidden below 761px,
so the only phone-visible version was three taps deep inside Models → Board
details → How to read this board. Today now ends with "Sports Hub vN"
(`#home-version`, set beside `#app-version`). Display only.

### v310 — ESPN team endpoints go through a relay
Settles the v307/v309 question. ESPN now refuses BROWSER requests to
`site.api.espn.com/.../teams/{id}/...` (depth charts, rosters, schedules, team
info) while `/scoreboard`, `/summary` and `/injuries` still answer; server-side
requests are unaffected. The owner's phone source check read "BUF/LAR depth
chart: request failed", so no QB → forecast withheld. New Supabase Edge Function
`espn-teams` (`supabase/functions/espn-teams/index.ts`, `verify_jwt: false`) is a
locked-down read-only relay: GET only, upstream pinned to site.api.espn.com, a
path allowlist for `/teams[/{id}[/depthcharts|roster|schedule|statistics]]` on
nfl/cfb/mlb/nba, query keys limited to season/seasontype/enable/limit, CORS for
the app's origin, 5-minute memo. `supabase-config.js` exports
`SportsHubEspnRelay.fetch`, which routes matching URLs through the relay and
falls back to the direct request if the relay fails (never after an abort);
`fetchLive` and `nfl-live-client.js` `source()` both use it. Any other URL is
untouched. ⚠️ WebFetch's summarizer reported BUF/LAR depth charts dated Aug 20 /
Sep 2; the relay returned BUF's chart updated 12 Oct with Josh Allen QB1 — do
not trust summarized fetches for exact values.

### v309 — NFL QB source check
"Current QB evidence unavailable" covered three different faults. New
`SportsHubNFLLiveClient.diagnostic(g)` reads the evidence this device built and
says, per team, whether the ESPN depth-chart request failed, loaded but was
older than the 2-day freshness rule (with its age), or named a QB, plus whether
the injury report loaded. It is appended to the withheld reason and to the
v307 "Saved pregame forecast" note. Opened to settle the BUF @ LAR question:
the desktop pane failed every `/teams/{id}` request, while a web fetch reported
BUF/LAR depth charts dated Aug 20 / Sep 2 — conflicting with the collector,
which used the same rule and forecast every Week 5 game. Read the source check
on the owner's phone before changing the freshness rule. Tests:
`tests/nfl-source-check.test.js`.

### v308 — Bug-echo follow-ups to v306
A bug-echo sweep for v306's "failed fetch saved over good data" pattern found
two siblings. (1) `syncLeagueOnce` still saved null `standings`/`season` over
the last good copy, blanking the League table, ESPN playoff odds and Luck &
All-Play; both are now carried like free agents/rosters and the League section
labels a saved copy. (2) `baseballPlayerIndex` cached a partial or empty
player→team index for 24h when roster fetches failed; it now caches (and pins in
memory) only a complete 30-team index. The sweep found no siblings of v307's
pattern: every pregame forecast goes through `predictGame`, so its saved-forecast
fallback already covers all sports.

### v307 — Show the saved forecast when the live NFL recompute fails
BUF @ LAR (MNF, 12 Oct) read "Forecast withheld" with every QB reason firing,
while Supabase held the official `nfl-football-v1` forecast saved by the
collector on 6 Oct (LAR 58.4%, LAR by 3.4, total 50.2). Before kickoff,
`predictGame` recomputed NFL in the browser, and that path needs ESPN
`/teams/{id}/depthcharts` — a request the browser could not complete (the
desktop pane got "Failed to fetch" on every `/teams/{id}` path while
`/scoreboard` and `/injuries` answered). No QB identity meant no projection,
so the card said withheld. `restoreForecast` was only used after kickoff.
Now, when the pregame recompute returns null, `predictGame` restores the saved
forecast (device lock, pending/tally, or cloud event rows) flagged
`savedFallback`. The card labels it "Saved pregame forecast … today's live inputs
couldn't be loaded", and `commitRow` never records it as a new device pick. ⚠️
The `/teams/{id}` browser fetch failure is unexplained (CORS vs pane-level
block) and is NOT fixed here; it also blocks other browser-side team reads.

### v306 — A failed fantasy sync no longer blanks the GM page
⚠️ SUPERSEDED for football's matchup/opponent handling in v321: preserve the
entire last complete core on a failed refresh, label its age, and suppress an
old-week forecast. Supplemental data still uses labeled copies for up to 3 days.
The owner's phone showed "ESPN free-agent data is not available" and "Trade
market loading … after the backend deploys" while the backend was answering
normally (80 free agents, 11 rosters) and the desktop rendered the full Waiver
Plan. Cause: `syncLeagueOnce`'s `soft()` turned any failed secondary call into
`null`, and that null was saved into `sportshub:league:football` over the last
good copy, so one dropped request (usually a cold Render start) blanked both GM
sections until a manual refresh. Fixes: `soft()` retries once after 1.5s;
`freeAgents` and `rosters` are carried forward from the previous league object
for up to 3 days when the fresh call fails, with their age recorded in
`built.carried` (matchup/opponent are deliberately NOT carried — a stale one
describes the wrong week); `fbGMHTML` takes a `meta` arg and distinguishes
"couldn't load" (with a 🔄 retry button) from "loaded, nothing qualifies", and
labels a carried copy "Saved copy from Xh ago". The two stale empty-state
strings are gone. `syncedAt` still means the age of the fresh data; the carried
age is shown per section. Tests: `tests/fantasy-gm.test.js`.

### Collector fix (no app release) — CFB winner picks saved before a line get priced
`sports-hub-ai` only. Since Oct 1, 18 of 57 official CFB winner rows had no price;
all 16 saved with `provider` null (forecast captured ~6 days before kickoff, before
any line) were never priced, because `enrichPrices` skipped `!r.provider`. NFL was
43 of 43 priced. Such a row may now take the **first DraftKings pregame price** for
its frozen side, moneyline only, under the same pregame guards (`state==='pre'`,
kickoff in the future, `starts_at=gt.now` on the PATCH, `price=is.null` so it is
first-write). The forecast, `captured_at`, `selection` and the `provider` column are
untouched; the snapshot records `priceSource: espn_first_draftkings_pregame`,
`priceProvider` and `priceCapturedAt`. It also fills a null `market_probability`
from the same observation so model-vs-market is measurable. Settled rows are never
backfilled. Two DraftKings-provider rows that were also unpriced (STAN @ ND,
MD @ OSU) have a different cause and are not addressed here.
Regression: `tests/ai-roi-capture.test.js`.

### Collector fix (no app release) — TBD kickoffs, and why huge favourites stay unpriced
Two more causes of unpriced CFB winner picks, found 12 Oct 2026:
- **TBD kickoff placeholder.** A forecast saved while ESPN still listed the kickoff
  as TBD freezes ESPN's placeholder (midnight Eastern on the game date). When ESPN
  later posts the real time, `enrichPrices`/`enrichProbabilities` required an EXACT
  start-time match and skipped the row forever (WIS @ UCLA, NEB @ ORE). New
  `sameKickoff(rowStart, gameDate)` also accepts a row frozen at exactly midnight
  Eastern when the game is on that same Eastern date and later than it. Any other
  time change, or a different date (postponement), still blocks. `starts_at` is NOT
  rewritten; the snapshot records `priceKickoff`. The PATCH guard still uses the
  stored placeholder, so such a row can be priced only until midnight of game day.
- **No moneyline offered.** STAN @ ND (−37.5) and MD @ OSU (−35.5) carried
  DraftKings spreads and totals but no moneyline in ANY observation, spread rows
  included. That is the book not offering one, not a collector fault, and nothing
  here can price it. Priced CFB favourites in October went up to −2800 at −26.5.
- ⚠️ Not changed: `football-research-*` rows with a TBD placeholder still grade
  **void** in `gradeGame`, because its reschedule test is the same exact-time match.

### v305 — Team records (and CFB rank) on the game screen
The game screen header now shows every team's overall record under its name,
and college teams in the Top 25 get their rank before the name (#9 LSU).
`overallRecord(c)` reads ESPN's scoreboard `records` and summary-header
`record` arrays (overall/total entry first) and returns '' when none is sent,
so the header never shows an invented 0-0. Scoreboard games now carry
`team.record`; the header prefers the summary's own record/rank and falls back
to the scoreboard game (which has the poll rank `onlyRanked` stamps). Rank is
CFB-only by owner request. Covered by `tests/team-record-header.test.js`.
Record field shapes were coded from ESPN's documented responses, not a live
call (sandbox can't reach ESPN) — confirm on the phone.

### v304 — Possession label comes from the team id, not the ball spot
The live situation line ("XXX ball · 3rd & 5") in the game report and the
football score-rail card read the first word of ESPN's `possessionText`. That
field is the ball SPOT ("BAL 45" = on Baltimore's side of the field), not the
team with the ball, so whenever the offense was past midfield the defense was
named as having the ball (caught live: ATL ball at the BAL 45 showed "BAL
ball"). `possessionAbbr(sit, teams)` in `app.js` now maps ESPN's `possession`
team id to an abbreviation and both renderers use it. No id → no team shown,
never a guess from the spot. Covered by `tests/possession-label.test.js`.

### v303 — NFL no-bet labels from the October calibration read

Display-only. `nflNoBet(sport, market, p)` labels NFL winner picks under 60%
confidence and every NFL total as **No-bet** on compact slate cards and in the
game-report market rows, with the record that justifies it. Nothing about what
is computed, saved, recorded or graded changes, and **no model constant moved**
— the read (open measurements rows 8-9) is a filter, not a refit, per the
measure-then-fit rule. The label is removed if the Nov 1 re-read shows the
under-60% bucket at 50% or better; the NFL moneyline calibration is refit only
if that bucket is still under 40% at n ≥ 40.

### v302 — Track every available provisional NFL market

The collector now treats the NFL engine's evidenced `Provisional forecast` label
as an assumption warning rather than a spread/total capture blocker. Every saved
market retains its original quality label and football assumptions. Other quality
failures, missing lines, invalid projections and kickoff gates remain enforced.
Regression coverage reproduces TB @ DAL and tests those blocking cases.
`scripts/repair-provisional-nfl.sql` restores only missing markets from immutable
pregame moneyline snapshots with original projections, odds and observation time;
it records the source row and actual restoration time without replacing picks.
The live collector is redeployed with JWT verification preserved.

### v301 — Clarify team direction throughout model reports

Spread and margin displays name the referenced team; the shared game-report
presentation and direction labels are retained unchanged by v302.

### v300 — Keep forecasts visible through routine uncertainty

NFL candidate availability now separates missing essential evidence from lineup,
personnel, weather and coaching uncertainty. Valid projections remain visible
and are saved by the same cloud collector with provisional status, warnings and
explicit QB assumptions (`availabilityPolicy: provisional-v1`). Questionable QBs
use the listed starter; ruled-out QBs use a fresh depth-chart backup only when
its current injury status and measured history support it. Missing backup,
identity/history, stale core sources, invalid projections and kickoff still block.
Compact cards show Provisional and a short caveat; full reports retain scenarios.
No fitted coefficients, historical picks or completed results are rewritten.
This supersedes the v276 policy of withholding every uncertain forecast.
⚠️ Spread/total capture of these provisional forecasts is corrected in v302.

### v299 — Settle props when player game logs lag

The prop worker falls back to confirmed final box scores when athlete game logs
are delayed or unavailable. It verifies event, team, player and final status,
normalizes the supported football/NBA/baseball stat formats, and records the
settlement source. Baseball total bases use explicit components or linked final
at-bat results reconciled to hit/home-run counts. Missing evidence stays pending.
Only result fields change; saved picks, odds, projections and model cohorts stay
fixed. The saved game snapshot now reflects the latest checked status. Regression
fixtures cover all four leagues and the original two MLB RBI picks, plus a worker
run with failed player-log requests and a safe repeat run.

### v298 — Close the game report when opening prop results

Live browser checks verified saved prop cards, their exact history, separate
results and the 390px layout. The report-to-props link now closes the game
report before opening the model page, so the destination is visible.

### v297 — Player props across NFL, Top-25 CFB, NBA and MLB

Player props is a model sub-tab and direct league-page link. Each game can save
up to two ranked selections from different players, showing the original line,
price, projection, recent averages, hit count and expandable exact input games.
Game reports and league cards surface the same saved picks. Performance/history
links lead to a separate prop record with W/L, pushes, voids, paper profit and
ROI; no prop results are mixed into the existing winner/spread/total cohorts.
The old MLB-only unpriced "props to watch" suggestions are replaced.

The shared `props-v1` baseline uses the last 20 completed same-team games and
actual public ESPN player-prop quotes. It requires verified player identity,
8 games (15 for MLB hitters), current probable starters for pitcher markets,
pregame/fresh observations, and excludes unavailable players/preseason.
NBA/MLB include coarse workload-drop gates. Ranking uses smoothed empirical
hit rates and the actual offered payout; a negative estimate is labeled a lean.
These are experimental estimates, with no validated betting-edge claim.
`docs/PLAYER_PROPS.md` records fixed assumptions, unsupported factors and a
reproducible selected-player chronological projection check. Archived prop
quotes were unavailable, so validation does not claim historical betting ROI.

The independent JWT-protected `sports-hub-props` collector discovers slates
every 15 minutes; two one-game workers run each minute, prioritizing the next
start time. First-issued inputs/lines/prices are permanently frozen by a DB
trigger. Only result fields may change. Final exact-event player stats grade
picks; missing stats stay pending, exact-line ties push, explicit DNP and
cancelled/rescheduled games void under stated paper-tracking rules. Public
clients can only read. Live launch verification saved real NFL and MLB props before
start and confirmed immutable snapshots, no future inputs and no public
write/claim permissions. All 260 Node tests and touched-file syntax checks pass.
No existing game-model constants were retuned.

### v296 — Label regular-season NBA standings

Live browser verification caught the default ESPN standings feed showing
preseason records. The NBA page now explicitly requests regular-season
standings and labels their season, including an empty-season explanation.
NBA game reports also distinguish an upcoming game awaiting scheduled capture
from a finished game without a cloud snapshot, and make clear that the spread
display filter does not remove forecasts from tracking. Live checks confirm
mobile/desktop navigation and three opening-night model forecasts; collector
run 1035 completed successfully after one CPU-limited attempt and correctly
excluded 11 preseason events.

### v295 — Live NBA model, league page and faster league navigation

NBA has a daily league page with date browsing, scores, all three forecast
markets, conference standings, headlines, model weights and saved-game links.
⚠️ SUPERSEDED in v320 for mobile navigation: Fantasy returns in Research's
dock slot; Leagues stays in the dock, and Research desk moves into More.
Originally, the mobile dock replaced Fantasy with Leagues; NFL/CFB/NBA also
share a direct league switch.
`nba-page.js` renders the page and NBA Model info. `_shared/nba-model.js` and
`nba-model-config.js` are the identical browser/Edge/replay engine. The model
uses season scoring, margin, win rate, recent form, rest, back-to-backs and home
court; no lineup/injury adjustment or possession-based pace is claimed.
Training uses 2022–24, parameter selection 2024–25, refits through 2024–25,
and evaluates once on 1,231 untouched 2025–26 games including the Cup final.
Holdout: 68.4% winner accuracy, .2061 Brier, 11.42 margin MAE, 15.29 total MAE.
These are prediction checks, not betting ROI. See `docs/NBA_MODEL.md`.

Official NBA history is its own `nba-v1` cohort; cloud history reads it alongside
existing NFL/CFB/MLB versions. The additive sport constraint permits NBA without
changing any rows, RLS or grants. The existing twice-hourly collector includes
NBA today/tomorrow, skips preseason and freezes original inputs/projections.
All available forecasts enter tracking irrespective of edge thresholds; saved
reports recover through the same pregame archive used by football. Unavailable
history yields no forecast. NBA spread/total residual probabilities remain
unavailable rather than borrowing another sport's calibration.

### v291 — Preserve postgame football reports

⚠️ EXTENDED in v295: the same immutable report archive also covers NBA.

NFL/CFB game details read per-event cloud snapshots (including archived research) through saved-game-report.js. Show saved inputs, markets, prices, capture times and NFL withheld reasons/conditional evidence without adding archived picks to current performance. Forecast locks retain full features and available device-observed pregame splits/movement (frozen after kickoff), restore college ratings, and can recover official rows through a direct event query. Cloud sync retains an in-memory copy when device storage is full and allows retry after failures. Game Report renders independently of the optional betting feed and survives its failure. Existing pregame evidence is never reconstructed from postgame data. No model or backend changes.

### v290 — NFL model weights

NFL Model info renders all 17 coefficients and the intercept directly from the live football configuration for winner, margin and total. Winner is expanded initially; each market has plain-language factor definitions and output units. Coefficients are displayed to four decimals, not presented as importance percentages. This is display-only; no fitting or model parameters change.

### v289 — Readable NFL calibration

NFL calibration uses a single full-width flow: all-forecast record cards, a semantic probability comparison table, then collapsed historical diagnostics. Responsive cards wrap before becoming narrow columns. The qualifying-bet ROI block is omitted from calibration; forecast grading and model coefficients are unchanged.

### v288 — Track every saved model pick

Performance records, trends, weekly tables, splits, calibration and matched baselines count all saved pregame model picks regardless of value tier. Missing odds do not exclude a pick from W/L; profit and ROI use only actual saved prices. Game history labels every selection Model pick. The scheduled collector now saves spread and total selections at every finite supported projection and available line, without minimum-edge thresholds; unavailable/invalid model inputs remain withheld. Existing completed history is not reconstructed. This supersedes the v282 qualifying-only reporting policy. No model weights change.

### v287 — Situational research and compact original tests

NFL research has three views: Market sides, Situational trends, and Original rule tests. The searchable situations catalog contains 25 rest/bye, travel/venue, matchup/market, and previous-result definitions in `_shared/research-situations.js`. It reads the six existing research-side observations, not fixed-rule evaluations, and retains market/provider/version/quality separation. Team situations evaluate only that team's moneyline and spread; game-wide situations also evaluate totals. Each collapsed situation row shows a record + win % chip per market (v338). Each situation with a `bet` label (20 of 25; set in `research-situations.js`) titles its result rows by the team being bet (e.g. "Rested team (10+ days) · home / · road", or just "Road underdog" when the situation fixes the side); the five game-wide situations (international, neutral, division, non-division, primetime) keep Home team / Away team / Over / Under. Expanded rows show matching games newest first, actual saved-price records and ROI, plus explicit missing-context coverage. No strategy coefficients, picks, grading, or historical inputs change. Current collection is the default on all NFL views; legacy remains explicitly selectable.

The existing `sports-hub-ai` collector now freezes venue country/state, home-base geography, verified bye status, prior game's venue-country classification, home/away status, and final margin into the existing JSON inputs. Prior games must be completed before both capture and kickoff. Missing facts remain null. Coast-to-coast research can use frozen matchup identities for historical non-neutral NFL games; it describes home-base-to-venue geography, not actual travel itinerary. International, return-trip, previous-result and road-sequence facts collect forward only. The function must be deployed with its new shared dependency and existing JWT verification preserved. No schema migration is needed.

### v286 — Retire the one-game legacy NFL research sample

⚠️ Extended in v287 to original rule tests and situational research.

Default NFL market-side research excludes `scheduled-v239` observations and groups, including visible game counts and entry lists. Explicit cohort selection retains access to saved legacy history; CFB and fixed-rule tests are unchanged.

### v285 — Market results clearly separated from model performance

⚠️ Default legacy NFL sample visibility superseded in v286; the one-game old collection is hidden by default.

Exploratory research is titled Market-side research and explains that it tests
backing every market side regardless of the model pick. One full-width card per
market groups separate samples with dates and game counts. Model-version labels
and collector details are only inside Sample details. Existing cohort accounting
is preserved. A direct Performance link opens the actual model record.

### v284 — Team-specific history evidence

Game history displays saved spreads from the selected team's perspective and
projects the winning team by name (e.g. KC −4.5; Model: KC by 6.5). Moneyline
cards omit the inapplicable line/projection fields. Missing tiers render no label.
Original stored home-oriented values, grading and returns remain unchanged.

### v283 — Clearer model labels and newest-first history

Results is now labeled Performance, and Recent games is labeled Game history.
Matching shortcuts use the same names; existing routes remain unchanged.
Game history lists the newest played games first, followed by upcoming games
in kickoff order.

### v282 — Accessible performance trends and recent games

⚠️ LABELS SUPERSEDED in v283: Results → Performance; Recent games → Game history.

Models now has six direct destinations: Forecasts, Results, Trends, Recent games,
Model info and Calibration. Results leads with compact qualifying-pick summaries,
a date-scaled cumulative profit chart, sport/market rows and latest settled games.
Trends adds observed weekly results, matched home/favorite/over/under benchmarks,
side/gap splits, probability calibration and per-game forecast error. No assumed
prices or fitted weights are introduced. Current and historical model versions
are separately selectable. Recent games group markets by event, show outcomes
and scores, and expand to original saved lines, inputs and timestamps. All views
read existing cached scheduled history and use shareable routes. Full forecast
and device diagnostics remain accessible; existing history is unchanged.

Research groups home/away or over/under into one market card with dated samples,
keeps collector diagnostics collapsed, and exposes recent research outcomes.
The former large opposing-side headline cards are retained only inside details.
Raw observations and original independent cohort accounting are unchanged.

Validation: numerical tests cover duplicate captures, version isolation, matched
benchmarks, missing prices, pushes, voids, delayed price enrichment, probability
provenance, sparse dates, forecast error and navigation routes.

### v280 — Restore compact NFL cards

Revert the v279 main-card football context placement at the owner's request.
Football read and QB details remain in the existing comparison disclosure.
Model calculations, saved forecasts and backend behavior are unchanged.

### v279 — Football context on the main model cards

⚠️ SUPERSEDED in v280: main-card placement reverted to v278.

Football read and the QB/personnel/conditions disclosure now appear directly
on NFL model cards under the live picks. They use `p.football`, including its
frozen evidence when restored after kickoff. They do not depend on comparison
records loading. Missing live evidence is not replaced with historical evidence.
Previous model remains collapsed with its explicitly saved historical context.
No model inputs, coefficients, locks, saved forecasts or backend changes.
Validation: 199 existing Node tests and 3 main-card context tests pass. A
synthetic browser check confirms direct QB access while Previous model stays
closed and checks layout at 320, 390 and 1280px. No live data writes.

### v278 — Live formula first, previous model tucked away

⚠️ SUPERSEDED in v280 (v278 layout restored). EXTENDED in v279: live football context is now also directly accessible on
the main cards; only historical comparisons remain under Previous model.

NFL per-game comparisons and comparison records now start collapsed behind a
muted Previous model disclosure. Missing comparison snapshots render no empty
comparison panel. Live forecasts remain primary; CFB presentation is unchanged.
Restricted-QB messages explain that the depth chart has not resolved who will
play and backup forecasts are conditional. No eligibility gates or coefficients
changed, and saved comparison observations remain intact.

### v277 — Stop mobile page-edge stretching

`desk.css` disables vertical document overscroll. `mobile-chrome.js` adds a
single-touch boundary guard for iOS webviews: outward drags at the document
edges cannot expose blank space. Native page scrolling, nested scroll panels,
horizontal swipes and pinch zoom remain available. The existing visual-viewport
bottom-control positioning and keyboard handling are retained.

### v276 — ⚠️ Availability policy superseded in v300

### Original v276 — Promote the football engine to live NFL

- Owner explicitly selects the v4 football challenger as the live NFL model.
  The frozen coefficients are unchanged; this is not a statistical-gate pass.
  `nfl-football-v1` starts a new official winner/spread/total record; CFB and MLB
  keep v239. Historical cloud rows are never rewritten.
- `_shared/nfl-live.js` unifies evidence construction and forecast mapping for
  the browser and Edge collector. `nfl-live-client.js` loads current ESPN inputs
  and the public aggregate snapshot. Missing/uncertain evidence withholds the
  forecast without silently falling back to v239. The scheduled collector keeps
  the old NFL model solely as the v4 comparison baseline.
- Home field, rest, recency and team strength are already in the football model;
  no arbitrary averaging of the two predictions or duplicate bonuses. Coaching,
  clutch, weather and non-QB injury point weights remain zero.
- NFL totals can now qualify for the main board at existing thresholds. New NFL
  spread/total probabilities do not reuse the old engine's residual calibration.
  Moneyline uses the football fit's own probability, bounded 2–98%.
- Official cloud views select current versions per league. Old pending NFL
  rows cannot fill missing new-engine markets; old records remain available in
  the previous-version archive. Kickoff recovery checks model identity.
- Main cards, comparison headings, How it works and validation describe the
  promotion consistently. The comparison cohort remains v4 and its older
  observations do not become new official results retroactively.

### v275 — Football evidence and validated challenger

⚠️ SUPERSEDED in v276: the owner promotes the unchanged v4 fit to the live
NFL engine. Official NFL now uses nfl-football-v1, while v239 is the comparison.
The statistical gate remains unpassed; data collection and frozen fits persist.

- Adds `nfl-football.js`, frozen fitted config, `nfl-evidence.js` and
  `nfl-validation.js` plus `nfl-football-ui.js`. The v4 research cohort uses
  opponent-adjusted play-level passing/rushing, QB changes, accuracy, protection,
  explosive plays and pace. Official v239 calculations and locks stay unchanged.
- Public nflverse history is reduced by `scripts/nfl-data.py` to a compact
  three-season `data/nfl-football-live.json`. A repository workflow refreshes
  it at 10:23, 16:23 and 22:23 UTC; weights are NEVER refit on this schedule.
  Edge collection reads the raw snapshot, fails closed on stale/missing data,
  and stores small per-game evidence with existing immutable early/near rows.
- QB uncertainty has conditional backup scenarios and withholding, not guessed
  playing probabilities. ESPN personnel, weather, coaching tendencies and
  late/cold samples are visible; clutch/coaching/weather/non-QB injury bonuses
  remain zero until prospective validation. The source notebook is browser-local,
  dated, expiring and exportable; it has no automatic prediction weight.
- Historical totals error improves modestly, margin is roughly level and winner
  probabilities are worse. No automatic promotion. Separate prospective gates
  compare the current model, challenger, same-time book and fixed market blend.
  See `docs/NFL_FOOTBALL_ENGINE.md` and `data/nfl-football-validation.json` for
  reproducibility, exact historical limitations and feature ablations.

### v274 — Teams first, games next

- Moves the existing Eagles and Red Sox cards into the Today page’s “Your
  clubhouse” banner, with the game radar directly below it. Stats, focus,
  results and research follow; all existing behavior and data scopes remain.
- The team cards are no longer repeated at the bottom. Other pages retain
  their existing team links and navigation.
- Model forecasts consolidate the guide, saved-research links, challenger
  summaries, development reviews and tracking/record notes in one native
  Board details disclosure, closed on entry. Play counts and mobile view tabs
  are compact; the mobile model banner is shorter. Game-specific evidence,
  experimental labels, missing-line warnings and past-date notices remain
  with their games. No model, logging, grading or Results behavior changes.

### v273 — Clubhouse visual identity

- Adds Eagles-green hero panels, lime accents, condensed sports typography,
  tighter page gutters and stronger card surfaces. All main sections inherit
  the new finish; desktop uses available width and wide radars use two columns.
- ESPN team logos now appear in the page banner, Eagles/Red Sox sidebar links,
  team tiles, game radar, current saved-game cards and richer favorite-team
  cards. Matchup logos come from the existing feed. Favorite crests use ESPN's
  team-logo assets; unavailable images fall back to team abbreviations.
- Favorite-team cards use the already-loaded schedule for matchup context;
  no additional scoring source, projection, collection or storage changes.

### v272 — A personal sports decision workspace

- Replaces the crowded top tab grid and model-read bottom bar with a desktop
  sidebar and a five-destination phone dock. Today separates upcoming games,
  forecast counts, pending grades, official market records and personal saves.
  Missing history is shown as unavailable, not a zero-game assertion.
- Adds global keyboard-accessible search (Cmd/Ctrl+K or /), hash routes with
  Back/Forward and reload support, and fantasy section links that open the
  requested accordion after async league rendering. Long pages start compact
  and section choices survive relaunches. `#pk=` import links retain
  their existing handling. Existing collapse and detailed data views remain.
- Adds a bounded 80-game watchlist with 800-character per-game notes, shared
  across same-origin tabs, retained offline, and undo for removal. These are
  browser-local reminders, never logged bets. Storage failure is disclosed;
  adding a game never evicts a saved note. Saving does not alter forecasts.
- Radar reuses ESPN week/day feeds and annotates actual saved pregame markets
  and TV information. Unavailable feeds retain their last known schedule with
  a notice. A bookmark outside the current slate resolves the real summary;
  it never invents a completed state. Game reports also offer bookmarks and
  protect against an older request replacing a newer report.
- Research provides distinct entry points for situational systems and
  experimental model challengers. Today and Models use the same versioned
  cloud-only official record; price coverage remains explicit. Results leads
  with official market cards, expandable probability evidence and a separate
  full-history/device disclosure; experimental comparisons live in Research. No model
  coefficients, evaluation cohort, scheduled capture, odds freeze, fantasy
  league settings, Pick'em data or external-app URLs change.
- Refresh updates the current destination and saved-history status. New
  pure-function tests cover routing, watchlist boundaries, missing data,
  market deduplication, radar ordering and search. Browser verification covers
  phone/tablet/desktop navigation, note persistence, search, history and
  layout. GitHub Pages, Render and existing collection services remain.

### v271 — League-aware fantasy recommendations

- Football roster responses carry exact ESPN lineup slot counts, cached with the League snapshot. The free-agent endpoint preserves provider acquisition status and waiver clearing timestamps from the same player query (espn-api 0.46.0 drops these fields). Unknown fields remain unavailable; no guessed waiver dates.
- GM depth targets allocate actual starting and bench capacity, with disclosed standard assumptions if settings are unavailable. League-eligible flex includes TE; cross-position cuts preserve required position coverage. Unavailable players are excluded from pickup candidates.
- Past scoring averages and projections are labeled separately; past-average differences are not projected lineup gains. Trade leads check the other manager’s needs against the user's surplus and disclose when no complementary fit exists. These are conversation starters, not trade valuations.
- Backend remains on the existing Render service; Flaim is a read-only audit source in ChatGPT, not a new runtime dependency. Verify `/api/health` reports `b17-fantasy-league-rules` after deployment. Tests: `node --test tests/fantasy-gm.test.js` and `python tests/test_fantasy_metadata.py`.

### v270 — Visible projections beneath comparison picks

- Compact NFL/CFB comparison rows show each saved projected margin beneath its spread selection; NFL totals show each projected total. Identical selections can now visibly retain different forecasts. Withheld challengers stay unavailable. Agreement still compares sides against the same saved line; calculations and data collection are unchanged.

### v269 — Automatic latest comparison

- Aggregate NFL/CFB summaries default to one latest saved paired window per game: near kickoff if saved, otherwise early. Withheld near candidates remain withheld; no fallback to eligible early candidates. Latest/Early/Near kickoff filters sit inside detailed results and keep that disclosure open when switched. Collection and game-card window selection are unchanged.

### v268 — Concise expanded model comparison

- NFL/CFB expanded comparison rows show a compact Current/Challenger projection table, short saved timestamp and experimental status. Saved-line explanations, methodology, source coverage and QB evidence remain under a closed Model details disclosure. CFB totals remain explicitly without a separate challenger. Model calculations and saved records are unchanged.

### v267 — Compact league comparison summary

- NFL and CFB aggregate challenger summaries now use an integrated divider, compact gold window selector and three aligned saved/available/withheld counts. Results and validation remain in one native disclosure; pending pairs display Collecting results. League hero headings appear before the comparison. AI Picks shares the same renderer. No forecast, cohort, odds or grading changes.

### v266 — Integrated compact challenger rows

- Supersedes the nested comparison boxes in v264/v265. Each NFL/CFB game card now has a thin-divider Model comparison footer: Current and Challenger/FPI selections at the SAME saved handicap/total, agreement badge and native expandable market rows. CFB shows spread only; NFL shows spread and total. Projected margins, total limitations, frozen timestamp, methodology and availability evidence remain inside the disclosure.
- Football cards use one accessible report chevron in the matchup header instead of duplicate tap hints and large report buttons. Comparison disclosures do not trigger the parent report action. No forecast, price, cohort or grading changes.

### v265 — CFB front-line FPI comparison

- Extends v264's front-line game/report comparisons and results summaries to CFB Top 25 and AI Picks. Current vs FPI challenger uses the existing CFB v2 immutable cohort, saved FPI margin, source time and rating-availability reasons. The latest near window stays authoritative even if withheld. NFL v3 remains separate; neither model nor collector changed.
- CFB compares margin errors, spread W/L and common-priced spread paper ROI only. Its total is explicitly baseline-only, never presented as an independent challenger forecast, total agreement, or paired totals performance. NFL retains its independent margin and total comparisons. Shared caches and result hosts are scoped by sport.

### v264 — Front-line NFL model comparison

- NFL slate and AI Picks game cards now show compact Current vs Challenger margin/total columns. Game reports repeat the same comparison above Why; expandable details show saved lines, early/near timestamp, QB restrictions and coverage. Both columns are from the SAME frozen research observation, explicitly distinct from the potentially newer main pregame read. Prefer the near window, even when withheld; never silently substitute an earlier eligible candidate. No post-kickoff calculation or fabricated probabilities.
- NFL main view, NFL Picks & Research, AI Picks overview/NFL board and Results show a visible paired-results summary, with separate Early/Near controls, eligible/withheld counts, margin/total mean absolute errors and book-line benchmark. Expanded records and flat-risk paper ROI use the existing matched-price metrics. Empty samples say collecting. Detailed methodology/human reviews remain in Football development (v263 placement is superseded for front-line comparisons).
- Shared one-minute read cache coalesces all card and summary requests; failures are retryable. UI-only release: baseline v239, challenger NFL v3 and backend collection are unchanged.

### v263 — Isolated NFL efficiency challenger

⚠️ SUPERSEDED in v275: v4 play-level research replaces v3 for new captures;
old v3 observations remain immutable and archived. The old module is retained
for reproducibility and regression tests.

- Official v239 coefficients and predictions are unchanged. NFL research uses `football-research-nfl-v3-early/near`; CFB stays on `football-research-v2-early/near`. Old NFL v2 rows remain archived, never relabeled or rewritten. New records begin prospectively, not retroactively.
- `nfl-challenger.js` fits opponent-adjusted team points per offensive drive (including defensive/special-teams scoring, explicitly NOT EPA or pure offensive PPD) from ESPN completed regular-season boxscores. Current season only, exact season/event checks, final status and a six-hour post-start cutoff. Alternating ridge estimates separate offense/defense effects with 30 pseudo-drives of zero-effect shrinkage. These are fixed unvalidated research assumptions, not weights optimized on the existing pick log. Forecast possession count is pooled team pace shrunk by six league-average team-games; home margin reuses the existing NFL fitted 1.595353-point term, removed before fitting and restored for non-neutral forecasts. No invented QB point adjustment or challenger probabilities.
- Require >=90% league-game coverage, >=3 games and >=20 offensive drives for each team. Missing depth/injury evidence, restricted listed QB, missing recent passer, or a changed listed QB withholds the candidate. Depth charts remain explicitly unconfirmed. QB gating is a data/availability restriction, not a quantified player-value model. Yards/play is saved only as context. Weather, line-play adjustments and EPA are not implemented.
- Scheduled collection shares one NFL fit, bounded to six parallel ESPN requests, and reuses frozen completed-game observations from the latest research snapshot. Source inputs, coefficients, sample coverage and gate reasons are retained for audit. Early and final-90-minute rows remain immutable at their first observed lines/prices; no retrospective price filling. Missing candidates are baseline-only and excluded from paired study results.
- Football development shows shared-game W/L, shared-priced flat-risk paper ROI, baseline/challenger/book-line mean absolute error, and baseline/no-vig market Brier error. Challenger probability calibration is explicitly withheld. Early/near windows stay separate. Mobile reads project only needed JSON fields rather than downloading repeated full-league observations. Human reviews are keyed by cohort; legacy CFB v2 reviews remain readable.
- The game-detail Why section now labels the winner-model inputs and distinguishes separate spread/total calculations, QB context and the isolated challenger. Promotion requires future validation; no live-model replacement or betting/stake recommendation is made.

- **v262 — Betting signal scan rows:** Game-detail signals and odds history start collapsed. Signal names, match states and tracking/frozen labels stay visible; tap or keyboard activation reveals all original criteria, model context and chart controls. Open rows survive asynchronous refreshes and market/provider changes. Model logic and stored evidence are unchanged.

- **v261 — Compact game-report markets:** Model breakdown uses short native expandable rows with the selection, status and chevron. Unsupported spread rows are omitted. Full market calculations, source notes and experimental probabilities remain inside the disclosures; moneyline status uses the same tier gate as the board when no tier is supplied.

- **v260 — Compact scan cards across the app:** Home Board and every AI Picks board/ladder/watchlist use the shared compact market summary. ⚠️ SUPERSEDED in v295 for NBA: NBA now has a fitted spread model; MLB omits unsupported spread columns; total and moneyline statuses retain their actual gates. Full market analysis is available in the game report for every modeled sport. Betting-signal previews are collapsed on cards, and news/headline/schedule/stat/fantasy summary spacing is tighter. Detail reports and input controls retain their usable sizes. Forecast locks and model calculations are unchanged.

- **v259 — Honest movement and model comparisons:** Game Report labels sampled prices as Observed line movement, not sharp action. Moneyline counts track each quoted side's probability increase independently; invalid prices, equal +100/-100 prices, and favorite-only team flips do not create moves. No net change is distinct from intermediate moves. Model/market probabilities are visible, input-blocked grades are withheld, and collapsed provenance explains pitcher inputs, cached stats and unconfirmed lineups. Model weights/cohort are unchanged; no refit to another provider's single forecast. `tests/game-report.test.js` covers these paths.

- **v258 — Lock all modeled sports at kickoff:** `forecast-lock.js` saves the latest complete pregame display forecast with its odds and market probabilities. `predictGame()` refuses live/final recalculation, including requests crossing kickoff. It restores that snapshot or timestamp-validated cloud/device ledger evidence. Missing forecasts/projections remain unavailable. All model comparisons use saved odds after kickoff, never live prices. The display cache is separate from first-write performance history and does not rewrite results.

- **v257 — Compact NFL/CFB slate cards:** Three-column winner/spread/total summaries replace nested analysis blocks. Matchups, start times, TV, ranks and live/final scores remain on the cards; tap or keyboard activation opens the full market breakdown. Sources and coverage are collapsed once above the slate. No model, capture or grading changes.

- **v250 — Mobile sideways-scroll guard:** Clip document-level horizontal overflow
  (hidden fallback) without disabling zoom or nested score/table scrolling. Bound
  research controls to their grid cells, including Safari native date inputs.
  No research, model, data or navigation changes.

- **v249 — Research belongs to its league:** NFL and CFB have Games (default)
  and Picks & Research views. Full condition filters, frozen entries, paper ROI
  and game history are available in the league view now, alongside collapsible
  model picks and model performance. One movable results host and shared renderer
  retain independent league filters and prevent duplicate IDs/stale responses.
  AI Picks keeps cross-sport forecasts/performance and links to league research;
  Labs no longer contains betting research. Existing collectors, model constants,
  data and refresh cadence are unchanged. CFB stays Top 25 only.

### v256 — Game-detail order and mobile results readability

- The complete Betting signals section, including View system results, appears after the AI pick and factor breakdown, immediately before NFL Key Players. It stays independent of the factor accordion. Model calculations and signal behavior are unchanged.
- Football development comparisons use labeled market cards on phones and a scrollable table on wider screens. Records stay on one line; all original comparisons remain visible.

### v254 — Prospective football development
- ⚠️ NFL v2 study behavior is superseded by the separate v263 NFL v3 challenger described above. CFB v2 and the original historical rows are preserved.
- Football totals continue to be recorded and graded, but are research-only: no best/edge tier or promoted totals board. This supersedes older totals-promotion descriptions below. Existing historical rows are not rewritten.
- `football-research.ts` and shared `football-research-core.js` add independent `football-research-v2-early` and `football-research-v2-near` rows to `ai_predictions`. Public read-only RLS is unchanged. The official cloud record remains filtered to v239. Freeze first observation per game/market/window, including exact line, nullable side price, odds observation time, source evidence and a same-time v239 baseline. Never enrich/reprice research rows later or backfill past windows. Near = final 90 minutes, early = before that. Pending saved games remain eligible near kickoff even if a college team drops out of Top 25; rescheduled study entries grade void.
- College research uses ESPN's working `site.web.api.espn.com/apis/fitt/v3/sports/football/college-football/powerindex?season=YEAR`. Parse category `names` against `values`; reject wrong season, future timestamps, or updates older than eight days. Candidate = FPI home minus away plus existing 3 home points (zero neutral), without an extra form term. Require BOTH ratings; otherwise mark baseline-only and exclude from paired candidate results. Do not mix tier/FPI scales. No fitted candidate probability. Schedule-adjusted custom fallback is deferred while FPI is available.
- The initial v1 live verification records retained unknown QB sources; v2 adds the standard ESPN request headers and HTTP source diagnostics. Keep v1 as an audit cohort, excluded from the active study.
- NFL depth-chart QB and injury-feed evidence is timestamped, season/team checked, and explicitly unconfirmed. Empty/stale feeds never imply healthy or confirmed. QB information is for review and prospective stratification; no invented automatic QB weight. Existing NFL coefficients stay unchanged.
- `football-development.js` is available in NFL/CFB Picks & Research and the individual AI league board. Separate window/market results, baseline winner-confidence buckets, reviewed-game baseline, human and fixed 50/50 blend. One immutable pregame human review per game/window in device-local storage, with reasons and factor tags; JSON export. Human reviews do NOT sync to cloud. No claimed ROI without prices or calibrated improvement from tiny samples.
- MLB browser and collector explicitly merge current-year regular season and postseason schedules by event ID, still excluding future games. A failed regular-season fetch returns unavailable instead of silently substituting last year. New snapshots identify `current-season-regular-plus-post-v1`; prior saved forecasts stay frozen.
- Deploy `sports-hub-ai/index.ts`, `signals.ts`, `football-research.ts` and all imported shared JS files together with JWT verification ON. Existing 7/37-minute cron remains. Tests include FPI schema/freshness, QB unknown status, window guards, side-specific prices, human locking/grade alignment and real browser profile regression. New candidates require prospective evaluation before promotion.
### v255 — Research availability and loading errors

Research shows the actual saved game-date bounds for each league and research scope. Date inputs are bounded (disabled when no entries exist); prior seasons are explicitly not imported. Invalid ranges render errors instead of leaving the loading state stuck. Reads time out through body parsing and complete operations have a 45-second deadline; failed/partial reads never become result totals.

### v253 — Mobile bottom controls
`mobile-chrome.js` anchors the action bar and back-to-top button to the visual viewport on scroll, browser-toolbar resize, rotation and restored pages. The dock has automatic height and safe-area padding; measured height reserves room after the content. Controls hide during pinch zoom and while a software keyboard takes most of the view. CSS retains a viewport fallback without VisualViewport. Model and collectors remain unchanged.

### v252 — Spread/total probability layer (residual-t-v1)
`supabase/functions/_shared/market-probability.js` and its generated config are shared by the browser, collector and chronological validation script. Qualified NFL/CFB spreads and NFL/CFB/MLB totals now have **experimental** win probabilities excluding pushes, with separate push probability. The existing point forecast/selection model stays v239.

The live pipeline saves probability method, sample size, training cutoff and its own pregame timestamp, including newly estimated pending forecasts. Final history is never backfilled. These percentages do not alter recommendation ranking or stakes. Tests found totals below a 50/50 baseline and sparse football samples; do not call them calibrated. Read `docs/MARKET_PROBABILITY_VALIDATION.md` and the reproducible JSON report before refitting. `node scripts/fit-market-probability.js` rebuilds from the committed source sample; refitting is not automatic. Deploy both new shared modules with the collector and include them before app.js.


### v248 — automatic odds and honest probability coverage
- AI Picks browser and scheduled collector reuse the tested ESPN nested-odds normalizer. Actual payout prices stay paired to their exact spread/total line.
- Pending unpriced cloud forecasts receive the first available same-line, same-provider pregame price without changing their selection, model probability or capture time. Settled history is never repriced from current odds.
- Official evidence uses cloud results only, paginated beyond REST row limits. Snapshot metadata cannot override canonical filled prices/probabilities.
- Results show hit rate, one-unit paper ROI and coverage, average saved model probability, and separately labeled odds-implied probability. Spread/total remain projection models without calibrated model probabilities; no new fitted constants or fabricated historical forecasts.
- Deploy `sports-hub-ai` along with the Pages release. Check a live collector run and actual priced pending rows.

- **v247 — CFB Top 25 research:** Shared collectors add ranked college games;
  research freezes ranks and conference/rest inputs, isolates leagues, and grades
  saved games even if rankings change later. CFB has no NFL-only fixed rules.
  Existing cadence, RLS and prices-only ROI remain. See BETTING_SIGNALS.md.

- **v246 — Broad NFL research:** All six market/side observations freeze before
  kickoff separately from the two fixed tests. Results default to Explore all
  games, with collapsible condition filters and separate fixed-rule tests. Existing
  Supabase workers/table security/schedules remain intact; see BETTING_SIGNALS.md.

- **v245 — Compact market cards:** Moneyline, Spread and Total share collapsed,
  keyboard-accessible analysis panels across every league. Picks and status stay
  visible; charts, explanations and price comparisons expand on tap.

- **v244 — Betting signals and permanent odds history:** NFL-only evidence inside
  ⚠️ Navigation SUPERSEDED in v249: full research is in NFL/CFB, not Labs or AI Results.
  Picks, Game Report and Results, with a Labs shortcut. A lightweight Supabase odds
  job supplements the existing AI worker; snapshots and rule decisions are immutable,
  settlements audited, and actual-price ROI stays separate from model results.
  No model constant changes, paid feed or Railway subscription. Details and rollback:
  `BETTING_SIGNALS.md`. Current cards recompute rule matches from fresh saved quotes.


- **v243 — score rail recovery:** The score toggle stays available with zero cards.
  All-hidden filters retain their recovery controls, including on single-league
  days. Empty schedules and failed feeds show explicit status instead of silently
  removing scores. Saved collapse preferences remain respected. This supersedes
  older rail behavior that hid the wrapper/toggle based only on card count.


- **Waiver Plan is one offer plus flex (v242):** ⚠️ SUPERSEDED in v271 for flex eligibility (now league-derived, including TE), depth targets, and scoring labels. the football GM waiver list
  no longer ranks raw pts/g, which made every slot a quarterback copy and
  paired each of them with the same bench WR. It now prints one primary add
  (a QB/TE only when that position is an actual need), then RB/WR flex
  options, mixed so the list is not five of the same position. Drops are
  same-position or flex-for-flex — a quarterback is never compared to a
  receiver. Football free-agent pull grows from 40 to 80 so those flex names
  are actually in the pool. `tests/fantasy-gm.test.js` locks the composition.

- **Fantasy GM command center (v241 / b16):** the live football page now leads
  with a decision layer rather than only reporting league state. It ranks QB,
  RB, WR and TE needs from real roster depth, injuries and ESPN league-scored
  production versus the available replacement level; turns the free-agent
  feed into a need-aware waiver plan with conservative add/drop suggestions;
  ⚠️ SUPERSEDED in v242 for the waiver-list ranking itself (raw pts/g stacked
  QB copies and compared them to a WR drop); the need cards and trade-lead
  scan are superseded in v271 by league-aware targets and reciprocal trade-fit checks. New `/api/fantasy/{sport}/rosters` reads the already
  cached League object and exposes no credentials. The legacy top-available
  waiver list remains below for full context.

- **Finished-result scan rows (v240):** the AI Picks finished-game fold no
  longer renders Winner, Spread and Total as one dense right-column paragraph.
  Each market is now its own compact result row with a green check for a win,
  red miss for a loss, gold equals for a push and a neutral dash when no pick
  was logged. This is presentation-only; saved picks, grading and the v239
  evaluation cohort are unchanged.

- **Automatic cloud capture (v239):** a separate Free-plan Supabase project now
  runs the NFL, Top-25 CFB and MLB collector every 30 minutes whether the site
  is open or closed. First pregame observations are immutable, each market is
  stored separately, finals grade server-side, and every run is audited. The
  public page has read-only access under RLS, merges Supabase results with the
  older device history, and shows the last cloud-run state in plain language.
  The browser never receives a service-role key. This supersedes v237's
  browser-only coverage limitation for future games; old missing games remain
  missing rather than being reconstructed after the fact. `AI_MODEL_VERSION`
  advances to v239 so this clean server-captured cohort never mixes with older
  v232 device observations. DraftKings dollars-vs-tickets is monitor-only in
  every league until it has adequate live, graded coverage; an intermittently
  missing scrape cannot make the browser and scheduled collector disagree.

- **Finished-week rollover (v238):** ESPN's bare NFL/CFB scoreboard can remain
  on a fully final week on Tuesday. `weekSlate` now requests the next numbered
  week for preseason/regular season and advances only when ESPN returns an open
  slate. This makes v237's weekly recorder capture the next week immediately,
  while retaining the finished slate at phase boundaries.

- **Weekly pregame capture and visible coverage (v237):** opening Home or a
  league board saves every still-upcoming NFL/CFB game in ESPN's current-week
  payload, not only games kicking off on that calendar day. The board states
  how many upcoming winner snapshots this browser holds. Finished rows match
  exact ids first and safe sport/date/matchup metadata second, and explicitly
  explain that browser/PWA/device storage is separate. Finished games are never
  backfilled; the v232 model/evaluation cohort is unchanged.

- **Explanation aligned with the gate (v236):** both the all-league and league
  How it works pages name the two-quote, positive actual-price EV and data-quality
  checks, use non-overlapping gap ranges and call large gaps experimental.
  Removes the leftover "best bet" wording in that explainer; no model change.

- **Final navigation and wording check (v235):** explicitly enables the phone
  sub-tab grid (the earlier flex display prevented the v234 column rule from
  applying). League changes clear stale cards while loading. Home's watch-only
  count excludes spread/total signals and never equates missing quotes with
  market agreement. The v232 model/evaluation cohort is unchanged.

- **Phone labels and stable evaluation cohort (v234):** the AI sub-tabs use a
  2×2 phone grid so no label is clipped. **⚠️ SUPERSEDED layout fix in v235:**
  the missing grid display is now explicit. `AI_MODEL_VERSION` stays v232 through
  UI-only releases; snapshot `q.v` identifies that cohort and `q.app` identifies
  the observing UI build. Bump the model version when forecast/eligibility
  logic changes, not for a CSS edit. **SUPERSEDES app-version-only grouping in
  v232/v233.** The 390px browser check also confirmed Results reads the queue.

- **Live visual follow-through (v233):** full-width game cards on desktop give
  the three market panels readable columns. Footer counts spread/total signals,
  and missing moneyline prices no longer read as "agrees with the book."
  **SUPERSEDES the v232 two-across card layout.** No model coefficients changed.

- **AI Picks clarity and CFB/MLB correctness (v232).** Fixes neutral-site
  home advantage, unknown/mixed college ratings, baseball innings/stat parsing,
  missing-starter signal eligibility, one-sided odds and display-only probability
  caps. No CFB/MLB coefficient refit or improved betting ROI is claimed.
  - Picks / Results / Calibration / How it works, three-market comparison
    graphics, both moneyline prices and break-even rates, data-quality warnings,
    one card per game and watch-only detail. Advanced reports/trends remain.
  - Immutable pregame-only `q` snapshots; live/cached-after-kickoff/final reads
    cannot manufacture records. Pushes retained; slow grading preserves new
    queue writes. Unresolved older games retained instead of deleted.
  - Current-build evidence separates priced one-unit paper ROI and probability
    scores from legacy history. No invented -110 prices or closing-line values.
  - **SUPERSEDES v200 late-write upgrades, v203 reconstructed finished W–L,
    v205 missing-team-as-FCS fallback, and v231 label-only probability caps.**
    See the audit document for deterministic before/after checks and limits.

- **🏈 NFL gets three chronologically fitted market paths (v231 candidate)** —
  - **⚠️ SUPERSEDED status in v232:** v231 was approved and merged to main;
    it is no longer a local-only candidate. v232 replaces its recording/UI
    behavior and aligns probability caps; the historical metrics below refer
    to the v231 experiment, not a fresh v232 validation.
  the owner supplied the first real NFL record (5–9 ATS; 0–4 totals in the
  visible export) and asked for a code-level audit before anything was pushed.
  This candidate remains local on `audit/nfl-model-v1` until the findings are
  approved.
  - Reproduced the browser's pregame-only feature pipeline across 2,493 NFL
    games: train 2017–2023 (1,922), select on 2024 (286), one untouched test on
    2025 (285). ESPN finals carry no archived wager price here, so this measures
    probability/margin/total error—not ROI or closing-line value.
  - On untouched 2025: Brier **.2336 → .2178**, log loss **.7126 → .6245**,
    projected-margin MAE **12.48 → 10.17**, margin RMSE **16.01 → 12.97**.
    Winner accuracy is intentionally not sold as a gain (**66.32% → 65.96%**):
    the material improvement is calibrated probability and point error.
  - NFL moneyline, spread and total are separate fitted paths in
    `nfl-model.js`; the existing cards and grading remain unchanged. Recent
    form falls nearly to zero, the home/road split is heavily reduced, and
    ordinary home field remains instead of disappearing as split games accrue.
  - **🚨 `pickTier` used to discard every favorite value.** It returned null
    whenever the model and sportsbook agreed on the likely winner, even if the
    model made that favorite 60% and the market only 53%. It now tiers any
    positive pick-side gap; Red Alert remains restricted to a +150-or-longer
    underdog the model picks outright. The play-count header now includes Red
    Alerts too; it previously omitted its own strongest tier.
  - NFL sharp money is monitor-only. Feed coverage is still recorded, but the
    split cannot move an NFL pick after being live for 0 of 15 graded calls and
    having no historical validation.
  - Added the repo's first repeatable model suite: **10 Node tests**, plus syntax
    and whitespace checks. Full findings: `docs/NFL_MODEL_AUDIT.md`.

- **📐 A completed Pick'em game keeps the model's NUMBERS, not just its side
  (v230)** — v229 restored which team the model was on; the margin and the edge
  were still gone, because they had been priced against a number that no longer
  exists. The owner: *"Yes I want it"*. So the read is now snapshotted onto the
  pick the same way the spread already was.
  - **Two numbers, not five.** `mp` (the projected margin) and `msp` (the
    home-oriented number the model priced it against) go on the pick beside
    `md`. **Everything else in an `atsRead` derives from those two** — the side,
    the edge, that side's own spread, the ticket label — so `pkStoredRead`
    rebuilds them through **atsRead's own arithmetic** instead of keeping a
    second copy that can drift (the v177 rule). `mq` is the one stored
    derivative, because `qualifies` also depends on the v178 saturation guard,
    which reads `marginSat` off a prediction that cannot be recovered later.
    - Verified as a **round trip**: six proj/spread combinations through the
      real `atsRead`, stored, rebuilt, and compared field by field — side,
      edge, spread, label, abbr, qualifies. Hand-written expectations got the
      sign of `edge` and the orientation of `spread` wrong three different
      ways before this; **a derivation test must round-trip the real function,
      not restate its arithmetic.**
  - **🚨 The three model fields are written as ONE unit and never re-written.**
    Separately, a side snapshotted on Wednesday could end up carrying Sunday's
    numbers — which is the single way this could lie, since the whole point is
    that it records what the model thought *then*. A half-written snapshot is
    also refused outright (all the numbers or none): `pkStoredRead` cannot
    rebuild one, so it would be a read that silently disappears forever.
    - ⚠️ **`Number(null)` is `0`, not `NaN`** — so an `isFinite` check alone
      would have rebuilt a confident read of exactly zero from a blob carrying
      `mp: null`, and ⚙️ Setup's **♻️ Restore** takes arbitrary JSON. The null
      check in front of it is load-bearing; such a pick correctly falls back to
      the side-only sentence instead.
  - **🚨 The stored read now WINS over the live one, and that is the same rule
    the number already follows.** The pool locks its spread on Wednesday and
    this card grades on the copy stored with the pick, never the live quote
    (v218) — the model's read is locked the same way. Getting it backwards is
    exactly what v229 had to fix: the sentence was priced off the live read
    while the badge and the Season tab counted the stored side, so a card could
    say the model liked LAR directly above a badge saying you went against it.
    A live read stands in only for a game with nothing stored, or one whose
    stored side it still agrees with — where the two cannot contradict.
  - **📈 So the card gained the model-side twin of `pkDrift`.** Showing the
    pick-time read as primary would otherwise let a still-pickable game
    silently hide that the model has **changed its mind** — which is precisely
    the information a pick is still worth changing over. Side changes only: a
    shift in magnitude is not news, same as the 0.5-point floor on the number's
    own drift. And an agreement badge is a pick-time fact, so it goes past
    tense the moment the model moves off it, not only when the game is graded.
  - **ONE renderer for both reads**, so the stored and live paths cannot phrase
    the same read two different ways — tense is the only thing that varies,
    and the v179 margin-side-is-not-the-ATS-side rule is inherited rather than
    re-derived.
  - **🚨 The provenance LEADS the sentence.** The first cut trailed it —
    *"…so it liked SF +3.5 by 5.2 pts when you picked"* — where a clause that
    qualifies every number before it reads as a footnote. It is
    *"when you picked, the model made it SF by 1.7, so it liked SF +3.5 by 5.2
    pts — it covered."* now. The v224 lesson, on the same tab this time, and
    only the render showed it.
  - ⚠️ **This is additive and cannot reach back.** Picks made before v230 carry
    `md` alone and still render the v229 side-only sentence; they are never
    back-filled from a later read, because a number the model produced today is
    not what it thought when the pick was made (the v199 look-ahead rule).
    **The full read starts from this build forward.**
  - Verified by driving the **shipped** `pkSetPick` / `pkStoredRead` /
    `pkGameHTML` / `pkScoreWeek` / `atsRead` in headless Chromium — **85
    checks**, the v229 suite included: the owner's finished card carrying the
    label, the margin, the edge and a heated chip; past tense throughout with
    the provenance first and the grade last; the stored read beating a live one
    that has flipped while the badge still matches the Season tab; the flip
    notice and its past-tense badge; a sub-bar read still saying "a read not a
    play"; the write being atomic, frozen against a later read, and refusing to
    back-fill a v229-era pick; and the round trip above. Rendered at 390px and
    1280px against the real stylesheet: no horizontal overflow, nothing
    spilling its card, nothing clipped, nothing under the 9px type floor, no
    console errors.

- **🤖 A finished Pick'em game says which side the model was on (v229)** — the
  owner, on a screenshot of SF @ LAR reading `No spread posted, so the model has
  no read here.` over a 27-7 final: *"For competed games it should still show
  what side the model was on here"*. It should, and the answer was already on
  the device.
  - **Why it went blank.** The card reads `row.atsR`, which `buildBoard` prices
    off `shownOdds` — and **that is the LIVE feed plus this device's pregame
    snapshot, both of which are gone by the next day.** ESPN drops `odds` at
    kickoff (v224), and `lineRec` only ever reads `sportshub:lines:{TODAY}`
    because `trackLines` purges every older day on write. So a game played
    earlier in the week has no number left to price, and every completed card
    on the tab went silent about the model.
  - **🚨 Nothing needed fetching, and nothing needed re-predicting.** The pick
    already carries **`md`** — the model's side AT PICK TIME (v230 added `mp`
    and `msp` beside it, so a finished game now keeps the margin and the edge
    as well), stored by
    `pkSetPick` since v218 and the fact the Season tab's you-vs-model split is
    built on. The opinion was never lost; the card just never looked at it.
    New **`pkModelSide(pick, ar)`** is the one door: the stored side wins, the
    live read is the fallback.
  - ⚠️ **Re-deriving the model on a finished game would have been the wrong fix
    and is the v199 look-ahead rule.** `md` is a snapshot of what the model
    thought *before* the game, which is the only honest thing to show after it.
  - **🚨 And the two sources could already contradict each other.** The card's
    ✅/⚔️ badge was computed from `ar` (the live read) while `pkScoreWeek`
    counts from `md` — and the model's read moves all week as lines and
    injuries land, so a pick could read *"you are on the model's side"* on the
    card while the Season tab counted it **against**. Both read `pkModelSide`
    now. Asserted directly: a fixture where the live read has flipped since the
    pick renders "went against the model" on the card **and** `vsModel 0-1` in
    the week's score.
  - **It also says whether the model was right**, derived rather than stored:
    the model's side and yours are graded on the SAME number, so agreeing means
    the same result and disagreeing means the opposite one. That is exactly
    `pkScoreWeek`'s rule, extracted as `pkModelRes(res, agree)` so the card and
    the record cannot drift.
  - **🚨 The first cut blamed the wrong thing, which is the v228 lesson one card
    over.** `No spread posted` is true of a scheduled game and false of a
    finished one — the spread was posted all week, it is simply gone now — so
    the empty state is state-aware, and the reason clause on a stored side only
    appears **before** kickoff (where "why is there no fresher read" is a live
    question). After kickoff it is dropped entirely: it would otherwise print
    two lines of feed mechanics under every completed game for the rest of the
    season. **The provenance that has to survive is three words — "when you
    picked" — not the explanation.**
  - ⚠️ **The stored-side chip is deliberately UNHEATED.** `heatCls` sizes an
    edge against the bar and a stored side has no edge to size, so a heat colour
    there would be invented precision — and neutral is also what tells a stored
    side apart from a live read at a glance.
    ⚠️ **SUPERSEDED in v230 for picks made from that build on** — they store the
    margin too, so there IS an edge to size and the chip is heated from it. The
    reasoning is unchanged and still governs a **v229-era pick**, which carries
    a side and no numbers: its chip stays plain, precisely because inventing a
    heat for it would be inventing precision.
  - **The header's "spread read on N of M games" counts what the card can
    actually show**, not what has a live read, or it under-reports the model on
    exactly the games it still has an answer for.
  - **🚨 A pre-existing bug the rewire surfaced: the card claimed a position on
    a game the owner had not picked.** `pkWireWeek` creates an entry with
    **`side: null`** when a number is typed before a side is chosen (the league
    locks spreads days before picks are due) — and `'home' === null` is false,
    so the badge read **"⚔️ You are against the model"** over a blank game.
    Every surface here now requires a real `pick.side`, and the stored-side
    sentence drops "when you picked" rather than asserting a pick that has not
    happened.
  - ⚠️ **`pkModelSide` returns the SIDE and nothing else.** The first cut also
    returned `{ ar, stored }`, which nothing read — the v206 dead-output shape,
    written fresh.
  - Verified by driving the **shipped** `pkGameHTML` / `pkScoreWeek` in headless
    Chromium — **41 checks** reproducing the owner's card: the final naming SF,
    saying it covered (SF +3.5, won by 20), the badge rendering at all and in
    past tense, the Loss tag and the stored number untouched; the mirror case
    (agree + lose → the model did not cover); an unpicked final saying the line
    is gone rather than blaming a missing spread; a scheduled game keeping the
    original message when nothing is stored and naming the reason correctly when
    something is; the live read still rendering in full with no duplicate
    sentence; a `side: null` entry naming the model's side while claiming no
    position and grading nobody; and the divergence case above. Rendered at 390px and 1280px
    against the real stylesheet: no horizontal overflow, nothing spilling its
    card, nothing clipped, nothing under the 9px type floor, no console errors.
  - ⚠️ **Test-fixture note:** `gameState` reads a **flat `g.state`**
    (`'pre'`/`'in'`/`'post'`), not `g.status.type.state` — a fixture built with
    the raw ESPN shape makes every game read as scheduled, and every
    completed-game assertion then passes or fails for the wrong reason. It is
    also a `const` arrow, so unlike `pkGameHTML` it is **not on `window`** (the
    v201 trap).

- **🏁 The game modal says when a game is already over (v228)** — the owner, on
  a screenshot of the NE @ SEA card the morning after it was played: *"Why can't
  u log last nights"*. A fair question to have to ask, because the card gave no
  sign the game was finished.
  - **What it looked like.** The modal painted the full live treatment on a game
    that had ended hours earlier — C / C+ price grades, `MONEYLINE Seattle
    Seahawks 61%`, a spread and a total, a confidence bar. Nothing on it said
    "final".
  - **🚨 And the one line that mentioned recording blamed the wrong thing.**
    *"🌡️ Cold = under the bar: the spread and total reads are shown but not
    recorded as a play"* — which reads as *the heat bar is why nothing was
    logged*. On a finished game the bar is irrelevant: **nothing is recorded
    because the game is over**, and the MONEYLINE is not recorded either, which
    that sentence does not cover at all. A true sentence, pointing at the wrong
    cause, is worse than no sentence.
  - **The fix is one line, and it LEADS the block** — before the market rows,
    not after them — because it says what every number under it *is*. That is
    the v224 lesson about sentence order, applied to the same card. The
    look-back slate has carried this banner since v199; the modal never got one.
  - **⚠️ SUPERSEDED in v258: live reads are now restored, never recomputed. The read itself is untouched, deliberately.** v224 built the
    pregame-line restore precisely so a game keeps its numbers through kickoff
    and after — the owner references them. So the fix is a LABEL, not a
    removal: every row, the model total and the model margin still render.
  - **Why the game genuinely cannot be logged now**, since that was the actual
    question: `recordSlate` skips any game in `final` state, and the week board
    passes `record: false` for any game not dated today (v214). Underneath both
    is the v138 look-ahead rule. **The pick that mattered was made legitimately
    pregame and was destroyed by the v227 purge bug** — that is a different
    fault from this one, and re-creating it now would be the look-ahead rule.
    Told to the owner rather than quietly backfilled.
  - ⚠️ **Live games are NOT labelled**, and that is the point of the check being
    `gameState(g) === 'final'` rather than "not scheduled": a live game IS still
    recorded (`recordSlate` takes pregame and live), so a banner there would be
    a lie in the other direction.
  - Verified by driving the **shipped** `aiPickHead` — **14 checks**: a final
    carrying the banner, stating that nothing is recorded, and the banner
    landing before the first market row AND before the cold-read line it
    disambiguates; the moneyline, spread, total, model total and model margin
    all still rendering on that same final; and a live game, a scheduled game
    and a null game object all correctly unlabelled while still rendering their
    reads. The v227 purge suite (14) passes.

- **🚨 The season opener was DELETED from the record on every launch — kickoff
  was a Wednesday and the constant said Thursday (v227)** — the owner, the
  morning after NE @ SEA: *"Why didn't ai picks log the nfl game from last
  night in record"*. It did log it. Then it threw it away, repeatedly.
  - **`NFL_KICKOFF` was `'2026-09-10'`.** The 2026 season actually opened
    **Wednesday 9 Sep** — Patriots at Seahawks, the Super Bowl LX rematch, the
    league's first Wednesday opener since 2012. The constant was set on the
    reasonable assumption that Week 1 always opens on a Thursday.
  - **🚨 That constant is not a display value — it is the boundary a DELETE
    runs on.** `clearNflPreseason()` drops every NFL entry dated
    `>= July 1 && < NFL_KICKOFF`, from the tally AND the pending queue, **at
    every boot**. The opener's slate date is `20260909`, one day inside that
    window, so the pick was purged the next time the app opened and every time
    after — and because the pending entry went with it, the game could never
    grade either. Nothing errored; the record simply had no NFL row in it.
  - ⚠️ **The failure is silent by construction and had two layers of cover.**
    The purge is documented as "surgical and idempotent … can never touch an
    in-season result", which is true only if the date is right; and the app is
    *supposed* to have no NFL record before kickoff, so an empty NFL row on
    9 Sep looked exactly like correct behaviour. **A hand-maintained constant
    that gates a deletion has no failure mode that looks like a failure.**
  - **Fixed in two places, and the second is the one that matters.** The date
    is `'2026-09-09'`; and picks now store **`st`** — ESPN's own `seasonType`
    (1 pre / 2 regular / 3 post) — which `clearNflPreseason` checks FIRST. An
    entry ESPN labelled regular season or playoffs is never deleted, whatever
    the calendar constant says. The date rule survives only as the fallback
    for entries written before `st` existed. **ESPN already knew this was a
    regular-season game; nothing was asking it.**
    - `st` rides the same path every other meta field does — `recordPick` /
      `recordAtsPick` / `recordTotalPick` → `sportshub:pending` → both grading
      paths → `sportshub:aitally` — so all three markets carry it, and
      `stOf(entry, g)` prefers the stored value and falls back to the
      re-fetched game at grade time.
  - **The NFL hero's hardcoded `Thu Sep 10` is derived now** (`kickoffLabel()`).
    It sat beside a countdown computed from `NFL_KICKOFF`, so the two could
    disagree — and did. Both countdown call sites already degrade correctly on
    a past date ("Season underway", no chip), so nothing else moved.
  - ⚠️ **Last night's pick is NOT recoverable and was not re-created.** It was
    deleted from the owner's localStorage; and re-predicting a finished game to
    put a result in the record is the v138 look-ahead rule, which is the one
    thing this record's honesty rests on. **The NFL sample starts from Week 1's
    Thursday slate.** Say so rather than quietly backfilling a row.
  - ⚠️ **This is also why the v170 entry warns that NFL test fixtures must be
    seeded IN season** — the purge runs at boot and rewrites localStorage, so a
    suite seeding an August NFL result watches its own fixture disappear. Same
    mechanism, pointed at a test instead of at the season opener.
  - ⚠️ **Read this before the row-8 NFL calibration read** (the 1 Oct run). That
    row says to filter `d >= 20260910`; the season opened on the **9th**, so
    that filter would silently drop opening night. It should read `>= 20260909`
    — and this year that game is missing from the record anyway, for the reason
    above.
  - Verified by driving the **shipped** `clearNflPreseason` against a stubbed
    `localStorage` at both dates — **14 checks**. The v226 function reproduces
    the owner's case exactly (the graded opener, its ATS row and the pending
    pick all DELETED, 5 entries dropped); v227 drops only the 2 genuine
    preseason rows and keeps the opener, its ATS row, the pending pick,
    Thursday's slate, last season and MLB. Plus the guard on its own: with the
    kickoff date deliberately set wrong again, `st: 2` still protects the
    opener while `st: 1` is still purged and legacy rows still fall back to the
    date. Idempotent.

- **📦 League History and the Power Rankings Lab moved to their own repo
  (v226)** — the owner: *"I started a repo called league history and it's gonna
  be so that I can send it out to all the members of the league… Move all this
  league history to that repo the new one and the power ranking one."*
  - **What left this repo:** `history.js`, the `.fh-` CSS layer 10, the Fantasy
    tab's `#fan-sub` two-level bar and `#fantasy-history` panel, `fanBar` /
    `renderLeagueHistory` / `TAB_ENTER.fantasy`, and all four `power.*` files.
    The Fantasy tab is back to exactly what it was at v224, and Labs and
    Fantasy each carry one link out.
  - **What STAYED, deliberately:** the `wireSectionToggle` visibility filter
    from v225. It fixed a **pre-existing** bug — the Fantasy collapse-all
    button read "ALL 16" over the 14 sections you could actually see — and has
    nothing to do with the archive. **When you revert a feature, keep the bug
    fixes it happened to surface.**
  - ⚠️ **The v225 entry below is now a record of something that lives
    elsewhere.** Its data rules (the ~144 owner-column confirmations, the
    "Christels Mattress is Hurd" correction, the three-kinds-of-fact badges,
    the top-6-seed finding) are all still true — they are just true in
    `mcdermottj639/League-History` now, and that repo's own `CLAUDE.md` is
    where they are maintained. Do not act on them here.

- **📜 LEAGUE HISTORY — 13 seasons of Nectars Bolonga, inside the Fantasy tab
  (v225)** ⚠️ **MOVED OUT in v226 — see the banner at the top of this file.** — the owner: *"I want the fantasy page to have a current year tab
  showing all that we already have and then a history tab within fantasy
  showing the history of our league nectars bolgna."* Then, over a dozen
  messages, they fed in the source data and corrected it as we went, and
  finished with two asks that shaped the result: *"Head to head stats would be
  cool too"* and **"make sure it's clear when the stats are only based on
  playoffs."**
  - **The shape.** Level 1 on the Fantasy tab is **📅 This Season | 📜 League
    History** (`#fan-sub`, `fanBar`). Inside History, level 2 is
    **Honours · Seasons · Records · Cum Bowl · You**, and every name on every
    screen opens that manager's career profile. This Season is byte-for-byte
    what the tab did in v223 — everything it had is inside `#fantasy-now`,
    which History simply hides.
  - **It lives in its own file, `history.js`**, loaded before `app.js` and
    exposing ONE global: `LeagueHistory.SUBS / .view(k) / .profile(m)`.
    Everything in `app.js` is routing. A fixed 13-season archive that never
    changes at runtime does not belong in a 10,750-line file, and a season's
    worth of corrections should not mean re-reading that file.
  - **🚨 It is PURE: zero network requests, zero writes.** Measured — entering
    History fires **0** fetches, and it touches no localStorage at all. So it
    cannot slow the tab down, and it cannot reach `sportshub:aitally`: the v213
    "no second writer" rule, obeyed by having no writer.
  - **🚨 THE DATA WAS VERIFIED, NOT TRANSCRIBED, and one mapping was wrong.**
    All 156 team-seasons are mapped to PEOPLE, cross-checked against ESPN's own
    owner-name column on the seasons that carry it: ~144 confirmations, **one
    correction**, zero unresolved conflicts. The correction is the lesson —
    **"Christels Mattress" is Will Hurd**, a team named AT Christel rather than
    by him, exactly like "Slemp The Man Whore" and "Buley is Greek", which are
    both McD's. **Never map a fantasy team to a person by name similarity.**
  - **Two structural findings unlocked most of the tab.** A **top-6 seed always
    finishes top 6** in this format — verified on every bracket on file — which
    is what makes playoff appearances knowable for all 13 seasons rather than
    the 7 with brackets. And the **rank is the playoff finish while the record
    beside it is the regular season**; they disagree constantly (2023's champion
    went 7-7, 2021's 11-3 team finished 3rd), and that gap is the history worth
    showing.
  - **⚑ SAYING WHICH POOL EACH NUMBER COMES FROM IS A FEATURE, NOT A FOOTNOTE.**
    The archive holds three different kinds of fact and conflating them would
    make the whole tab untrustworthy: **regular season** (every W-L and points
    total — ESPN's standings are regular-season standings), **playoffs only**
    (119 bracket games from 7 of 13 seasons, plus 13 Cum Bowls), and **final
    placing** (1st-12th). A `SRC` table + `tag()` / `dot()` put a badge on
    every heading and, in the record book, on every ROW — because that card is
    the one place a regular-season scoring record sits directly above a single
    playoff game, and a card-level caption reads as covering everything above
    it (the v203 "label smaller than the thing it labels" fault). A **How to
    read this** card states the three once, at the top.
    - ⚠️ **There is NO regular-season schedule anywhere in this data.** So
      nothing here is a career head-to-head however much it looks like one, and
      every h2h surface says so. **If you add a stat, tag it.**
    - ⚠️ **Colour alone was not enough, and it was measured.** Plain `--wm` on
      `--gy` is `rgb(138,122,88)` beside `rgb(138,130,114)` — a difference
      nobody spots mid-page, which would have made the badge decorative. It is
      darkened a step AND carries a **⚑**, so it is distinguishable by shape
      too. Still never red: this is a caveat, not an error (the v189 rule).
  - **⚔️ Head-to-head**, over **126 meetings** — the 119 bracket games plus the
    six Cum Bowls that live outside the brackets (2013-17, 2025) and the 2025
    final. 56 of 66 possible pairs have met; most-played is Gotch v Zach 3-2 in
    five; the perfect records are You 4-0 over Hyman (two of them finals),
    Buley 3-0 over CC, Woods 3-0 over Riz. A full 12×12 grid sits behind a fold.
  - **🚨 Four faults only the RENDER caught, and the first two are general.**
    - **The grid named the same twelve people two different ways** — 3-letter
      codes across the top, CSS-truncated full names down the side — and the
      truncation collapsed **Woods/Wolff to `W…`** and **Hyman/Hurd to `H…`**.
      A label that cannot identify its own row is the "CC CC" fault (v208).
      One shared abbreviation set on both axes now.
    - **⚠️ The clip audit was a hand-written selector list, and the grid was not
      on it** — a green audit over a visibly broken label. It now sweeps
      **every element the stylesheet has told to ellipsize**, which is the app
      declaring "this may be too narrow" and therefore exactly the set worth
      measuring. That generic check then caught the next two on its own.
    - **⚠️ `width` on a `tbody` cell is INERT under `table-layout: fixed`** —
      only the first row sets column widths, which is why widening the label
      column did nothing twice in a row. It has to go on the header row.
    - **Five sub-tabs at 390px: "Cum Bowl" clipped by 4px** — clipped, not
      wrapped, so a wrap check was blind to it (the v218 lesson again).
  - **⚠️ 🥊 in the Rivalries heading crashed headless Chromium, reproducibly.**
    The Records view SIGILLed the renderer 3/3 while every other view rendered;
    bisecting the five emoji showed removing **only** 🥊 fixed it 3/3, and the
    crash needed the whole view (that emoji alone in a chip is fine). It is
    almost certainly a font-shaping bug in the sandbox's headless build rather
    than anything an iPhone would hit — but **a view I cannot render is a view
    I cannot audit**, and the emoji is arbitrary, so it is **⚔️** now. If a
    future view goes dark in the harness for no reason, suspect an emoji.
  - **🚨 Two pre-existing app bugs the integration exposed.**
    - **`wireSectionToggle` counted HIDDEN sections.** `injectJumpNav` has had
      an `offsetParent` filter since the Football prep view started hiding the
      baseball half; this function never got it, so the Fantasy button already
      read **"⌄ ALL 16" over the 14 sections you could see**. With History
      hiding all of `#fantasy-now` it would have been far worse: one tap would
      fold 14 sections nobody was looking at and relabel itself as though
      nothing happened. Fixed; the sweep asserts the count matches the visible
      headings on every tab.
    - The jump-nav label strip had to learn `.fh-src`, or every provenance
      badge would have been read into a one-word chip.
  - **An untracked manager on the podium says "not tracked", not their team
    name.** The owner asked for two managers out of the stats; printing the
    franchise there would put them straight back in, while deleting the row
    would make a real silver medal vanish — the older and worse fault.
  - `TAB_ENTER.fantasy` opens on **This Season** every time and drops any
    manager profile, for the v215/v216 reason: the tab exists to answer "how is
    my team doing", and a 13-year archive is not that question on arrival.
    Which sub-view of the archive you were reading does persist.
  - **CSS is a new namespaced layer 10** (`.fh-`, plus one `#fantasy-history`
    scope), appended last — the v195 `.ffp-` precedent, which is why the
    v187/v189 specificity trap cannot bite it. Every colour is a token.
  - Verified in headless Chromium against the REAL `index.html` — the five
    sub-tabs, a manager profile and the level-1 round trip, at 390px: no
    clipping, nothing under the 9px type floor, no sub-tab label clipped, no
    horizontal overflow, every crest loading, **0 network requests on entry**,
    the collapse-all count matching the visible headings, and History leaving
    no trace when you switch back. Plus **7 conservation laws run against the
    shipped `history.js` itself** (150 season-finishes · 24 Cum Bowl
    appearances · 11 losses · 238 bracket game-slots · 13 titles · 76 playoff
    berths · h2h games == meetings), a per-season W==L and all-play closure
    check, and a template-hole sweep of every view and all twelve profiles.
    ⚠️ The `.sec-chev` 28px tap target the audit flags is **app-wide since
    v165** and not from this change — the whole heading row is tappable.
  - ⚠️ **This shipped as v225, not v224, because another session took v224
    while it was being built** (the live-game pregame-line fix below). The
    merge is a real merge — both changes touch `app.js`, `styles.css`,
    `index.html` and `sw.js` — and the whole suite above plus the ten-tab
    sweep was re-run on the merged tree, not just on mine. **When a version
    number collides, bump YOURS and re-verify against the other change; do not
    rewrite the shipped one.**

- **⚠️ SUPERSEDED in v258: all live model displays restore pregame forecasts AND odds; no live recomputation. 📊 A live game keeps its PREGAME line on the card (v224)** — the owner, on
  the NFL slate with NE @ SEA in the 2nd quarter reading `SPREAD no line
  posted` / `TOTAL no total posted`: *"This game went live but it should still
  show the model picks vs the pregame lines here. I like to reference that
  during a game."*
  - **ESPN's scoreboard stops carrying `odds` at kickoff.** Spread, total and
    both moneylines go null the moment a game starts, so the card that read
    `SEA -3.5 · O/U 43.5` all week blanked at exactly the moment the owner was
    watching the game — and with `info` null the moneyline row also lost its
    `vs market` number and read as a bare percentage.
  - **🚨 Nothing needed fetching. The numbers were already on the phone.**
    `trackLines` has snapshotted every line this device saw while a game was
    still SCHEDULED since v88 (`sportshub:lines:{date}`) — that store is what
    the 🔪 Sharp Action move counter reads. The card just never looked at it.
    New `pregameOdds` reads the **last** pregame snapshot (the closest thing
    the device has to a CLOSING line, which is what "the pregame line" means;
    `first` is the fallback), and `shownOdds` is the one door both card
    renderers go through.
  - **⚠️ The pregame numbers REPLACE the live ones wholesale rather than
    filling gaps in them**, and that is the design rather than a shortcut. A
    book's in-game price tracks the score — v169's rule, that is the game
    happening, not money moving on it — so pricing a pregame model read against
    it would compare the model to a number that already knows what the model
    didn't. Merging would also produce a row labelled "pregame" carrying a live
    number. If the snapshot never captured a total the row still says **"no
    total posted"**, because that is true *of the pregame market*.
  - **🚨 DISPLAY ONLY, and this is the whole safety of it.** `buildBoard` keeps
    `info` / `gap` / `tier` / `ats` / `tot` / `isEdge` on the LIVE feed — those
    are what `commitRow` writes — and the restore feeds only `shownInfo` /
    `shownGap` plus `atsR` / `totR`, **which were already the display-only pair
    by design since v187**. Letting it through would let a FINISHED game acquire
    a spread or totals pick it never had, i.e. a fresh prediction of a completed
    game — the v199 look-ahead rule exactly. Asserted: after the live render the
    pending queue holds no `:s` and no `:t` for the game whose card is showing
    both, and `sportshub:aitally` is byte-identical.
  - **It says what it is showing.** The `📊` line reads `· pregame 7:12 PM` and
    the card's note leads with where the numbers came from. An unlabelled
    number on an in-progress game would read as the current market, which is
    the one thing it is not.
    - ⚠️ **The render is what put that sentence FIRST.** It was written last in
      the note list and read as a footnote after two "shown, not recorded"
      caveats — when it is the sentence that tells you what every number above
      it *is*.
  - **The game modal gap-FILLS instead**, and the difference is which feed each
    one reads: `pickcenter` normally keeps the close through a game, and it is
    the scoreboard's `odds` that goes null. So the modal substitutes only when
    nothing usable came back at all — otherwise it would show a stored copy in
    place of the book's own closing number, which is strictly worse.
  - **Found while wiring it: the NFL and CFB tabs never tracked lines at all.**
    They read the slate through `scoreboard()` directly, which — unlike
    `getGames` and `weekSlate` — does no tracking, so this tab depended on Home
    or AI Picks having been rendered first for the pregame line to ever reach
    the device. `enrichSlate` now tracks its own slate, same today-only filter
    `weekSlate` uses.
  - `lineRec` consolidates the three copies of the key-building and
    `JSON.parse` that `lineMoves`, `moveHistory` and now `pregameOdds` each
    carried (the v177 rule).
  - Verified in headless Chromium at 390px — **20 checks** in a **persistent**
    context, because the whole feature lives in localStorage that has to survive
    the reload between "scheduled" and "live" (the v216 lesson). The suite
    drives the owner's exact case: the line is posted and snapshotted while the
    game is scheduled, then ESPN's payload flips to live **with `odds` removed**.
    Against v223 it reproduces the screenshot verbatim (`MONEYLINE Seattle
    Seahawks · 57% —`, `SPREAD no line posted`, `TOTAL no total posted`) and
    fails 9; after the fix all three markets are priced against `-3.5` / `43.5`,
    labelled pregame. Controls: a scheduled card still uses the LIVE feed and is
    not labelled, a live game the device never saw priced still says "no line
    posted", and the record is untouched. The v223 suites (14 + 14) and the
    24-check ten-tab sweep pass.
  - ⚠️ **Test-fixture note, and it produced two FALSE PASSES:** the first cut
    stubbed `/teams/*/schedule` with nothing, so every `teamProfile` was null,
    `projTotal` was null, and the TOTAL row rendered **"no model read"** — which
    contains the word "model", so an assertion of `/TOTAL/ && /model/` passed
    against a row that proved nothing. **Match the NUMBER, not a word that
    appears in the failure string.** The schedule fixture also has to echo the
    team id it was asked for and send scores as `{value, displayValue}` (the
    v205 note).

- **🚨 A player on IR was being counted as a STARTER — the backend's slot table
  was written for baseball (v223, backend `b15-ir-slot`)** — the owner, on a
  screenshot of the This Week card reading `18.6 · Love · Holani · Henderson`:
  *"Henderson is on my IR. Why is that not reflected here? They think he's
  still starting"*. They did, and the reason is one word.
  - **🚨 ESPN's football reserve slot is `IR`. Baseball's is `IL`.** The backend
    derives every player's `status` in `_derive`, and its test was
    `"il" if slot == "IL" else "bench" if slot in ("BE","BENCH") else "active"`
    — a **baseball** vocabulary, written when baseball was the only live
    league. espn_api's football `POSITION_MAP` puts injured reserve at slot
    **21 → `IR`** (baseball's 17 → `IL`), so `IR` matched neither test and fell
    through to **`active`**. The frontend's football views then all filter on
    `status === 'active'`, so an IR player was in the lineup everywhere at
    once: the position-group totals on the This Week card, the projected total,
    the **Proj wk** tile, the win probability, the bye/injury alerts, Start/Sit
    and the Starters list.
  - ⚠️ **Nothing errored and every number was individually plausible**, which is
    why it went unreported through v195–v222: the RB row simply listed three
    names where two were playing, and 18.6 is a perfectly believable RB total.
    **The same shape as v195's `nflBucket` bug** — a football payload read
    through a baseball assumption, silently.
  - **Fixed in BOTH places, and the second one is not belt-and-braces.**
    `_RESERVE_SLOTS = {IL, IR, NA, ER}` / `_BENCH_SLOTS = {BE, BENCH}` at the
    source (also applied to the `eligibleSlots` strip, which had the same
    baseball-only pair hardcoded); and the frontend now reads the **slot**
    itself through one predicate — `isStarting` / `isBenched` / `isReserve`
    (`slotOf`). **The slot is the fact; `status` is somebody's reading of it.**
    GitHub Pages ships in seconds and Render only picks the fix up on a
    redeploy, so for some window the app will be running the new frontend
    against a **b14** backend still calling IR players active — the suite drives
    exactly that payload, and it is the case that had to work.
  - **⚠️ Reserve and bench are NOT the same and the difference is load-bearing.**
    A bench player CAN be started; a reserve player cannot. So Start/Sit
    excludes reserve from **both** sides: an IR player must never be
    recommended, and must never be the *sit* either — he is the
    lowest-projected name on the roster, so he became the `worst` starter in
    every bucket and the one recommendation the fixture produces read
    **"start Tony Pollard over TreVeyon Henderson"**, i.e. over a man who is
    not playing. After the fix it correctly reads "over Pomare Holani".
  - **The roster list gained its own `Injured reserve — not in your lineup`
    group** rather than folding IR into Bench or dropping it. Dropping it would
    make the list silently shorter than the roster (this file's own oldest
    lesson); folding it into Bench would claim a player who cannot be started
    is startable. **The heading is what answers the owner's actual question** —
    why he is not in the totals above.
  - **🚨 Three things only the RENDER caught, again:**
    - **The flex starter sorted below the kicker.** `NFL_SLOT_ORDER` listed
      `FLEX`, `RB/WR` and `WR/TE` but not **`RB/WR/TE`** — which is the slot
      ESPN actually sends for a three-way flex (POSITION_MAP 23); `FLEX` is our
      own label and never arrives. `posRank` falls back to 90 for an unlisted
      slot, so every flex starter went to the bottom of the list.
    - **The most severe injury status wore the amber tone.** `injCls` tested
      `/OUT|IR|SUSPEND/` and ESPN spells it **`INJURY_RESERVE`**, which
      contains no `IR` substring — so a plain OUT went red while IR read as a
      soft warning. The v189 semantic-colour rule, inverted.
    - **And it truncated to `INJU`.** `inj.slice(0,4)` is fine for QUES / DOUB
      / SUSP and meaningless for this one; it renders `IR`, with the full
      status on the `title`.
  - **The correction runs BOTH ways.** The opponent's roster goes through the
    same `player_dict`, so their IR players were inflating their side too — the
    fixture's opponent drops 112.5 → 108.1 while the owner's drops 92.3 → 89.3.
    A matchup card can be wrong in your favour.
  - Verified in headless Chromium at 390px — **14 checks**, run in three
    contexts. The first reproduces the owner's screenshot **byte-identically**
    against v222 (`18.6 | Love · Holani · Henderson`, projected total `92.3`)
    and fails 9 of them; the second runs the same suite against v223 with a
    **b14-shaped payload** (the un-redeployed backend) and passes 14/14; the
    third runs it with the b15 shape and passes 14/14, proving the two agree.
    Plus **9 unit checks** on `_derive` itself — football IR and ER, baseball
    IL, bench and starter slots on both sports, and an empty slot — and a
    24-check sweep of all ten tabs at 390px and 1280px with no overflow and no
    console errors.
  - ⚠️ **On-device check after the Render redeploy:** `/api/health` → `version`
    should read **`b15-ir-slot`**. The frontend fix does not need it.

- **🔗 A week of picks can arrive as a LINK — one tap, no typing (v222)** —
  the owner sent two screenshots of their league's app and asked, fairly:
  *"ur telling me u can't take the picks from these pics and add them to the
  app so I don't have to do this stupid pasting?"*
  - **The v220/v221 answer was right about the wrong half.** No session can
    write to the owner's device — that part is true and unchanged. But
    *reading* the picks is something a session can do perfectly well from a
    screenshot, and pasting was never the point; it was the cost. So the
    session reads the screenshot and hands back
    **`index.html#pk=<base64url>`**. The owner taps it, the app opens on
    Pick'em with the week loaded and previewed, and they tap Import. Zero
    typing, zero clipboard.
  - ⚠️ **The link carries TEXT, not a parsed payload**, deliberately:
    `pkParsePicks` stays the single parse path, so a link and a paste can
    never disagree about what a line means (the v177 one-implementation
    rule). The whole feature is ~40 lines on top of v221 for that reason.
  - **🚨 It never imports on its own.** A URL that silently rewrote a week of
    picks would be the worst thing on this tab. The link fills the box and
    runs the preview — the same preview, stating the same consequences — and
    the owner still taps Import. Asserted: after the link loads and before
    the tap, `sportshub:pickem` holds nothing.
  - **The hash is read BEFORE the first `showTab` and cleared immediately**
    (`history.replaceState`), so the link lands on Pick'em rather than Home,
    and a reload cannot re-offer an import already dealt with. A junk `#pk=`
    falls through to Home rather than stranding the owner on an empty panel.
  - **The link names its own week and SWITCHES to it**, rather than warning
    about a mismatch the owner had no part in — a `Week N` header is what the
    paste box already understood, so the link just uses it.
  - ⚠️ **`atob` is Latin-1 and the text is full of ⭐**, so the payload is
    decoded as UTF-8 bytes rather than trusting character values — the power-
    lab encoding lesson, run in reverse.
  - **What a screenshot does NOT carry: the spreads.** The league's list shows
    the picked team and the opponent, no numbers — so an imported week falls
    back to the book's current number on every game, exactly as an unnumbered
    paste line does, and the preview says so per row. **If the owner wants
    their pool's locked numbers stored (which is the v218 correctness rule and
    the reason `sp` exists), the spreads have to come from a screen that shows
    them.** Said to the owner rather than papered over.
  - Verified in headless Chromium at 390px — **14 checks** driving the owner's
    REAL Week 1 (all 16 games off the two screenshots, with the picked team
    home on half the slate and away on the other half so the orientation rule
    is exercised both ways): the link landing on Pick'em, the hash cleared,
    all 16 names resolving with nothing unread, both ⭐ read, **nothing
    written until the tap**, all 16 stored on the right team and
    home-oriented, the two key games coming out CHI and DAL, the model's
    record byte-identical, a reload not re-offering, and a junk hash falling
    through. The v221 (56), v220 (9) and ten-tab (24) suites pass.


- **📥 Pick'em picks can be PASTED in — the tab stopped being tap-only (v221)**
  — the owner had sent a week of picks in chat and asked whether they were on
  the tab. They were not and could not be: `sportshub:pickem` was written only
  by tapping, no session can write to the owner's device, and Setup had an
  export with no matching import. Two ways in now.
  - **📋 This Week → 📥 Paste my picks.** One pick a line —
    `NE +3` · `Seahawks -3.5 ⭐` · `KC PK` · `Tiebreaker 45`. Parsed by
    **`pkParsePicks`**, previewed, and only then written.
  - **🚨 THE PASTED NUMBER IS THE LEAGUE'S NUMBER, and that is the point of
    the feature rather than a detail of it.** A line carrying a spread stores
    it as `sp`, which is what grading reads — so a paste taken off the pool's
    own locked sheet is **more correct than tapping the buttons here**, which
    snapshot whatever ESPN happens to be quoting at the moment of the tap
    (the v218 rule, finally usable). A line with no number falls back to the
    feed exactly as a tap does.
  - **🚨 ORIENTATION is the one line that could silently wreck a season.**
    `sp` is HOME-oriented (negative = home favoured) while a pasted number is
    written from the PICKED team's side, so **an away pick is stored
    NEGATED**. Get it backwards and roughly half of every imported week grades
    inverted while every count on the page still looks right. Asserted in both
    directions: `NE +3` (away) → `sp −3`, `SEA −3.5` (home) → `sp −3.5`.
  - **The write goes through `pkSetPick`** — the one write path — so an
    imported pick carries the same `md` (the model's side at pick time), `at`
    and `m` a tapped one does, and only the NUMBER is overridden afterwards,
    and only when the paste actually gave one. **Nothing reaches
    `sportshub:aitally`**; the suite asserts that key AND `sportshub:pending`
    are byte-identical across an import.
  - **Team matching: the MOST SPECIFIC match wins, and a genuine tie is
    refused rather than guessed.** `New York Giants` hits the Giants' full
    name (15 chars) and also the Jets' city (8), so a plain candidate-count
    would call it ambiguous and reject a perfectly clear line; only a real tie
    — bare `New York`, bare `LA` — is ambiguous, and it is reported **naming
    both candidates**. This is the v178 `vsinMatches` lesson pointed the other
    way. Abbreviation, full name, nickname and city all come off the slate
    itself; `PK_ABBR_ALIAS` adds only what pools write and ESPN does not
    (`WAS`, `JAC`, `NWE`, `LVR`…).
  - ⚠️ **The tiebreaker needs a KEYWORD, because `TB` is Tampa Bay.**
    `TB -1` is a pick; `Tiebreaker 45` / `Tiebreak: 45` is the total. A bare
    `TB 45` is deliberately read as a team line and then flagged as an
    implausible spread rather than silently eaten.
  - **Nothing is written until a preview has been read.** The preview states
    every consequence before the button that causes it: how many picks matched,
    how many **replace a pick you already have**, that the stars replace the
    week's current ones, that a 3rd ⭐ is dropped for the pool's cap, which
    games have already finished (so they grade on import), and every line it
    could not read **with the reason**. A paste that silently replaced a week
    would be the worst button on this tab.
  - ⚠️ **SUPERSEDED in v222 for the DELIVERY, not the parsing** — a week can
    arrive as a `#pk=` link now, so the owner taps rather than pastes. The
    parser, the preview and every rule above are unchanged and are what the
    link runs through.
  - **⚙️ Setup also gained ♻️ Restore**, beside the existing export — which is
    how a season moves between Safari and the home-screen app, since
    localStorage is per browser AND per device. It **replaces** rather than
    merges (two devices both picked on have no reconcilable truth and a silent
    merge would invent one), it reports the pick and week count and arms on
    the first tap, and junk changes nothing.
  - **🚨 Two faults only the RENDER caught, which is this file's oldest lesson
    landing yet again:**
    - **Every preview note came out RED.** They all used `.pk-warn`, which is
      `--neg` — so *"the pool allows 2, so the first 2 are taken"*, the app
      doing exactly its job, read as an error. Three tones now: red for a
      hazard (wrong week, picks being overwritten), the new **`.pk-caut`**
      bronze `--wm` for the app declining part of the input, plain muted for
      information. The v189 semantic-colour rule.
    - **A row with no number rendered as `NE PK`** — because `pkSpTxt(null)`
      returns `'PK'`, i.e. a definite ZERO spread, when what would actually be
      stored is the book's current number. It shows the book's own number
      oriented to the picked side now, and says where it came from.
  - Verified in headless Chromium at 390px — **56 checks**: the orientation
    both ways, every name form (abbr / alias / nickname / city / full name),
    the shared-city rules in both directions, `PK`, an unsigned number flagged,
    an en-dash minus, `Week N` headers, `AWAY @ HOME: PICK` lines, comments,
    the three star forms, duplicate and opposite-side lines collapsing to the
    later one, the whole paste end to end into storage with each `sp` checked,
    the star cap, the tiebreaker, a finished game grading off the STORED number,
    the model's record untouched, no overflow, no field under 16px (the iOS
    zoom rule), and the restore's arm / replace / junk paths. The v220 suite (9)
    and the ten-tab sweep (24) pass.
  - ⚠️ **Test-fixture note, and it produced SIX false failures:** the first cut
    pasted `NE +3` and `SEA -3.5` — **two sides of ONE game** — then asserted
    two picks. The parser was right to collapse them (a correction, not two
    picks) and every dependent assertion fell over behind it. **A fixture for a
    slate-matching parser must name one team per game.** A seventh failure was
    also the test: it asserted `sportshub:pending` was *empty*, but v184's
    recorder logs every posted game at boot — the right question is whether the
    import changed it, so it snapshots before and compares after.


- **🚨 The app said OFFLINE with today's live scores on screen — one sleeping
  backend call was speaking for the whole app (v220)** — the owner, with a
  screenshot of `💾 Offline — showing your last saved copy (20h ago).` above a
  rail full of tonight's real MLB slate: *"Why's it saying I'm offline when I'm
  not"*. Two faults, and the first is a counting bug worth remembering.
  - **🚨 The denominator shrank on success, so "everything failed" degenerated
    into "anything failed".** The verdict was
    `staleFailed.size >= staleServed.size` — but a SUCCESSFUL revalidate does
    `staleServed.delete(url)`, so each good refresh removed itself from the
    comparison while a failed one stayed in **both** maps. Nine ESPN feeds
    refreshing perfectly and one dead endpoint left `1 >= 1`, and the app
    declared a total outage. The intent ("every URL we are showing stale failed
    to refresh") was reasonable; the instrument could not express it, because
    the successes were gone from the sample by the time it was read.
    - Fixed by asking the network directly instead of counting cache entries:
      **`netOKAt` / `netFailAt`**, stamped in `fetchLive` on each outcome, with
      `netDead()` = the most recent outcome was a failure. ⚠️ **A count of
      what is still in a cache cannot tell you whether a network is up — only
      the network can.**
  - **🚨 And the endpoint doing it is the one that is SUPPOSED to be
    unreachable.** The Render backend sleeps after 15 min idle, `warmFantasy()`
    pokes it at every boot, and `DISK_RULES` caches its payloads for **7 days
    at the highest keep class** — so a device that opened the app yesterday
    reliably carries a day-old backend copy that fails to refresh today. That
    is the "20h ago" in the screenshot, exactly. New **`globalFeed(url)`**:
    the page-wide banner and the mode badge are scoped to **ESPN**, the app's
    actual data source, and backend URLs no longer enter `staleServed` /
    `staleFailed` at all.
    - **It is not silenced, it is reported in the right place.** Every feature
      that reads the backend already says so where it lives — "League sync
      offline", "splits feed asleep or unreachable", the Fantasy tab's saved-copy
      age line. The payload is still marked `__stale`/`__at`, so a view that
      wants to speak for its own data still can. What changed is that an
      optional, expected-to-be-asleep service stopped speaking for the whole app.
  - ⚠️ **The general shape: a page-wide honesty banner must be scoped to the
    source that page is actually made of.** Anything else and the most flaky
    dependency in the app becomes the one that describes it.
  - Verified in headless Chromium at 390px — **9 checks** in two contexts, and
    the first one reproduces the owner's screenshot **verbatim** against v219
    (`💾 Offline — showing your last saved copy (20h ago).`, badge SAVED) while
    ESPN answers and the rail paints three live cards: after the fix the banner
    is gone entirely, the badge reads LIVE and the rail is unchanged. The
    second context is a **persistent** browser context with a warm first load
    and then a dead network — the real outage still reads
    `💾 Offline — showing your last saved copy`, badge SAVED, and does not
    promise a refresh that already died. ⚠️ **A suite that starts from empty
    storage exercises only the cold path** (the v210/v216 lesson) — the stale
    banner exists only on the warm one, which is why that half needs a
    persistent profile. Plus a 24-check sweep: all ten tabs at 390px and
    1280px, no horizontal overflow, no console errors.
  - ⚠️ **Test-harness note:** a suite that deliberately aborts the backend gets
    a browser *"Failed to load resource"* console line — the fixture working,
    not the app erroring. Filter it (this file already says so twice).

- **🎯 Pick'em picks are on the DEVICE and nowhere else — there is no import
  (v220 note, no code change)** — the owner asked whether the picks they had
  sent in chat were reflected on the tab. They were not, and could not be.
  `sportshub:pickem` is written only by tapping the buttons on 📋 This Week or
  the 🤖 Fill from the model button; the Setup tab has **📋 Copy my pick data**
  (export) and no matching import, and nothing in this repo or any session can
  write to the owner's localStorage. **A session that is handed a week of picks
  cannot put them in the app** — say so rather than implying they landed.
  Building a paste-in importer beside the existing export is the obvious fix
  and is NOT built; it was offered, not assumed.
  ⚠️ **SUPERSEDED in v221 — the owner said ship it, and both halves exist
  now**: a text paste on 📋 This Week and a JSON restore in ⚙️ Setup. The
  reasoning above is still why they had to be built, and the "no session can
  write to the owner's device" half is still true — the owner does the paste.

- **🌞 Dark mode REMOVED — one ground, and nothing can change it (v219)** — ⚠️ SUPERSEDED in v395 by the optional device appearance in the header. — ⚠️ SUPERSEDED in v272 for Sports Hub colors only: desk.css supplies the mint/white ground; the light-only rule remains. the
  owner: *"Remove dark mode completely it's a waste of time I never use it."*
  Gone, not merely defaulted off.
  - **What was deleted:** the Onyx token block, the masthead LIGHT/DARK toggle,
    `PALETTES` / `PALETTE_DARK` / `PALETTE_META` / `PALETTE_MIGRATE` /
    `effectivePalette` / `effectiveTheme` / `applyPalette` / `applyTheme`, the
    `prefers-color-scheme` listener in `app.js`, and **all three inline
    `<head>` palette scripts** — `index.html`, `power.html` and `workout.html`.
    `<html>` carries `data-palette="champagne" data-theme="light"` in the
    markup instead: with nothing decided at runtime there is nothing to decide
    before first paint, so the anti-flash script had no job left.
  - **🚨 Three things that would have silently regressed, none of them obvious
    from the ask:**
    - **`theme-color` had to move to the markup.** `applyPalette` used to
      OVERWRITE that meta with the palette's own ground, so deleting the
      function while leaving the tag at its authored `#004c54` would have
      changed the iOS status bar from cream to Eagles green. It carries
      `#f3f1ec` now — asserted.
    - **`color-scheme: light` is the last door the OS could come through.**
      Attribute-pinning fixes what the stylesheet paints, but native form
      controls, text selection and scrollbars still follow the OS — so a phone
      set to dark would render every Pick'em `<input>` dark on a cream card.
      One rule on `:root`, and the suite checks the computed value rather than
      trusting the declaration.
    - **`workout.html` was pinned too.** It read `sportshub:theme` and the OS
      independently of the palette system, so it would have gone on flipping to
      dark by itself after every other surface stopped.
  - **⚠️ What was deliberately NOT done, and why it is the right call.**
    `styles.css` still SELECTS on `:root[data-palette]` and
    `:root[data-theme="light"]` in ~660 rules. Those are now constants that are
    always true. Stripping them would be a mechanical rewrite of a stylesheet
    whose layer order and specificity this file documents as load-bearing —
    layers 3-9 win *only* because they come last, and the v187/v189 specificity
    trap is exactly this hazard — for zero visible change and a real chance of
    subtle breakage. **And `data-theme="light"` is not decoration: layer 1 is
    still the original DARK theme and layer 2 is what un-hardcodes it, so light
    mode is made OF that attribute. Removing it would turn the app dark.**
  - **`sportshub:palette` and `sportshub:theme` are dead keys.** Nothing reads
    them, so a device that saved `'onyx'` cannot resurrect a palette whose
    tokens no longer exist — driven as a test, because that device is the
    owner's own.
  - **`draft.html` and `trivia.html` are untouched, and that is not an
    oversight.** They set no `data-theme` and never did, so they inherit layer
    1 and have always been dark-SKINNED Labs pages with their own CSS built for
    a dark ground (`draft.css`/`trivia.css` hardcode `rgba(255,255,255,.08)`
    hairlines). That is a design, not a mode — relighting them would be a
    redesign of two pages the owner did not ask about. Flagged rather than
    guessed at.
  - Verified in headless Chromium — **32 checks**, the important ones driven
    with the **browser reporting a DARK OS preference**, which is the condition
    that used to flip the app: palette, theme, body luminance, computed
    `color-scheme` and `theme-color` all correct; a device with `'onyx'` saved
    ignoring it; the toggle gone while the rail toggle and mode badge survive;
    the masthead not spilling with one fewer button; all ten tabs rendering
    with no overflow; and `power.html` / `workout.html` pinned light while
    `draft.html` / `trivia.html` keep their own skins. The v218 Pick'em suite
    (73) and the tab regression sweep (12) pass with the Onyx dimension
    dropped.
  - ⚠️ **Suite note:** the v218 suites iterated `['champagne','onyx']`, so they
    would have failed against perfectly correct code the moment Onyx stopped
    existing. **When a palette is deleted, the suites that loop over palettes
    are part of the change.**

- **🎯 Pick'em — the owner's ATS pool, tracked against the model (v218)** — ⚠️ SUPERSEDED in v272 for navigation only: the ten-tab grid is replaced; Pick’em functionality remains.
  the owner: *"Im in a nfl pick em league with my friends where u pick every
  game ats. 2 key games which are worth double and score mnf tiebreaker. How
  can we add this to the app so I can see my stats as I go and cross reference
  the ai model and other info we already have"*. A tenth tab, 🎯 **Pick'em**.
  - **It is a TRACKER and a READ, not a replacement.** The picks are made in
    the league's own app; what was missing here is the running record and the
    cross-reference. Three sub-tabs on the AI Picks `.ai-sub` pattern —
    **📋 This Week · 📊 Season · ⚙️ Setup**.
  - **🚨 THE LEAGUE'S SPREAD IS THE SOURCE OF TRUTH, NOT ESPN'S**, and this is
    the one decision the whole tab's correctness rests on. The league locks
    its spreads on Wednesday (the owner's own screenshot says so on the week
    header) and never moves them; ESPN's number is a LIVE quote that keeps
    moving all week. Grading a Wednesday pick against Sunday's number would
    mark picks wrong that the pool scored as wins. So the number is
    **snapshotted onto the pick** (`sp`) when it is made, it is editable — the
    pool's number may never have matched ESPN's — and grading reads the stored
    copy and never the feed. `pkDrift` shows how far the book has moved since,
    because a stale snapshot must be visible rather than silent.
    Verified by assertion: editing your own number to −10.5 turns a graded win
    into a loss, and landing exactly on it is a push.
  - **Why it lives in `app.js` and not as a standalone Labs page.** The whole
    ask is the cross-reference, so it needs `weekSlate` → `buildBoard` →
    `atsRead` plus the sharp-money splits — and a standalone page would have
    had to re-implement the model, which is a second answer to the same
    question (the v177/v183 lesson). Every number the model shows here comes
    through the same door the AI Picks board uses.
  - **🚨 It records NOTHING to the model's own tally.** `buildBoard` is pure
    and `commitRow` is simply never called: the owner's pool is not model
    calibration data, and a second writer at this leash would re-create the
    v200 blind-write bug. A suite check asserts `sportshub:aitally` and
    `sportshub:pending` are byte-identical after filling a whole week.
  - **`md` — the model's side AT PICK TIME — is stored beside the pick**, and
    that is what makes the Season tab's *"you vs the model"* split honest. The
    model's read moves all week as lines and injuries land, so re-deriving it
    at grade time would compare the pick against an opinion the model did not
    hold when the pick was made.
  - **🤖 Fill from the model** takes the model's side on every SCHEDULED game
    (never a final — that would be predicting a finished game) and stars its
    two biggest qualifying edges, which is the only defensible automatic
    choice. The stars move afterwards.
  - **The key-game cap is enforced, not warned about** — it is the league's
    rule — but a silently refused tap reads as a broken button, so the third
    star says which one to drop first.
  - **The tiebreaker game is the LAST kickoff of the week, not "the Monday
    one"**: a week can end on a Saturday and can carry two Monday games, and
    "the last game" is what a pool means in every one of those cases.
  - **Scoring is configurable** (1 / 2 / push / key-miss) rather than constant,
    because a pool's fine print varies and the owner should not need a deploy
    to correct it. Every stat recomputes from it, including already-graded
    weeks — asserted.
  - **🚨 Two faults only the RENDER caught, which is this file's oldest lesson
    and it landed twice in one version:**
    - **The model line named the wrong team.** `ar.proj` is the HOME-oriented
      projected margin; `ar.abbr` is the side the model likes AGAINST THE
      SPREAD, and they are routinely opposite. On ATL @ PIT with PIT −3.5 the
      model had **PIT by 2.4** — a PIT win and an ATL cover — and the card
      rendered *"model has it ATL by 2.4"*, i.e. the wrong team winning. This
      is the v179 confusion exactly (a moneyline read and a spread read are two
      different bets off one projection) and it is written the way v179 settled
      it: *"model makes it PIT by 2.4, so it likes ATL +3.5 by 1.1 pts."*
      Every assertion was green.
    - **👻 An empty `.ctl-row`, and it was NOT new — Labs and About had been
      painting it since v187.** `buildControlRow` builds the row for every tab
      unconditionally, and those two have no sport chips, no jump nav and fewer
      than two sections, so the row rendered as an 18px empty white bar under
      the tab grid. The v217 ghost class of fault: chrome with no content still
      occupying a bar's worth of space. `syncCtlRow` now hides a row with
      nothing in it, called from `buildControlRow` AND from the end of
      `applySections` — `wireSectionToggle` is what decides whether `.sec-all`
      is visible, so the row's emptiness can only be settled after it runs.
  - **⚠️ And the first fix of that ghost did nothing, while its test PASSED.**
    `[hidden] { display: none }` is the UA sheet at (0,1,0); `:root[data-palette]
    .ctl-row { display: flex }` is (0,2,0) and wins — so `el.hidden = true` was
    a **visual no-op** and the bar kept painting. The check passed because it
    asked the element whether it was `hidden`, which is the property the code
    had just set, instead of measuring the box. **Assert the pixels, not the
    flag** — the suite reads `getComputedStyle(...).display` and the bounding
    rect now, and layer 9 carries the `[hidden]` rule that actually bites.
  - Verified in headless Chromium — **89 checks** across nine contexts: the
    slate and the model read on all 16 games, grading (win / loss / push) and
    the double-scoring ⭐, the snapshot rule above, fill-from-model touching
    only scheduled games, the season tiles and the you-vs-model split calling a
    2-pick sample thin rather than giving it a percentage, persistence across a
    reload, the tab re-entering on the CURRENT week, the model's record left
    untouched, and **both palettes at 390px and 1280px** — no overflow, nothing
    spilling its container, no clipped labels, every control over the touch
    floor, no input under 16px (the iOS zoom rule) and no console errors.
  - ⚠️ **Test-fixture note:** the fixture stubs `/teams/*/schedule` empty, so
    every `teamProfile` is null and the model returns the SAME margin for all
    16 games — fine for wiring and layout, but it means the suite proves the
    read is plumbed, never that it is varied. The v205 note says the same
    thing about its own fixture. Live behaviour verifies on device.
  - ⚠️ **Unverified live:** the sandbox reaches neither ESPN nor Render, so the
    look-back week fetch (`?week=N&seasontype=2&dates=<season>`) is coded
    against the documented shape but confirmed only against the fixture.
    **First on-device check: open Pick'em, step back a week, and see whether
    the slate loads.**

- **👻 The white shape under the ⌃ RAIL button — the chrome bars were 96%
  transparent (v217)** — ⚠️ SUPERSEDED in v272 for layout: the bottom bar now carries navigation; opaque backgrounds remain. The owner, twice: a screenshot of a white rounded
  shape hanging below the masthead's ⌃ RAIL button, then *"Nvm it's still
  there u need to fix it… only stays for like 10 seconds but it's annoying."*
  - **What was wrong.** `.topbar`, `nav.tabs` and `#botbar` were each
    `rgba(var(--base), .04)` — 4% ink and nothing else — plus
    `backdrop-filter: saturate(180%) blur(14px)`. **The filter was doing 100%
    of the work of making them look like bars.** A bar that is only legible
    while its filter is working is a bar that will occasionally not be legible,
    and iOS Safari is where that bites: a `backdrop-filter` layer sampled from
    a stale or offset rect while the compositor is still settling paints the
    thing behind it in the wrong place.
  - **Which is exactly the shape the owner photographed.** `.tabs` is
    `position: sticky` and sits **directly under** `.topbar`, so what its
    filter samples is the masthead — and the only white rounded shapes
    anywhere near there are the `LIGHT` / `⌃ RAIL` pills. A misaligned sample
    repeats one of those pills just below where it really is, and it clears on
    the next real composite: a scroll, or the end of load. That is the ghost,
    its position, and both of the owner's observations (*"cleared on scroll"*,
    *"only stays for like 10 seconds"*) in one mechanism.
  - **`.topbar`'s filter was pure cost** — the bar is **static**, so nothing
    ever passes behind it. It bought no frost at all and only forced a
    compositing layer for the ghost to hang off.
  - **The fix is one rule and one token.** New **`--barRGB`** per palette (the
    ground with that 4% ink baked flat: champagne `234, 232, 227`, onyx
    `29, 28, 24`), and a **layer 8** at the end of `styles.css` giving all
    three bars `background-color: rgba(var(--barRGB), 1)`,
    `background-image: none` and `backdrop-filter: none`. One token, not three,
    so the whole chrome reads as one ground.
  - **At the top of the page this is pixel-identical to v216** — 4% ink over
    the ground *is* that colour when the ground is what's behind it, which for
    a static masthead it always is. The only real change is **mid-scroll**,
    where content no longer shows faintly through the sticky nav. That is what
    a sticky nav should do anyway, and it is why the bottom bar was included:
    same construction, same fixed-over-content job, same risk.
  - ⚠️ **The general rule, and it is what the v192/v209 audits kept missing
    because it is not a layout fault at all: give a bar a real ground FIRST and
    treat the blur as an enhancement.** An element whose only opacity comes
    from a compositing effect has no defined appearance when that effect is
    degraded — and the browser degrades it under memory pressure, in low-power
    mode, and during load.
  - Verified in headless Chromium at 390px in **both palettes** — **36
    checks**: each of the three bars fully opaque, painting no gradient and
    declaring no filter; all three sharing one ground; the sticky rail still
    the element hit at its own midpoint with 527px of content scrolled behind
    it; nine tabs; no horizontal overflow; no console errors. Screenshotted at
    the masthead in both palettes and compared against v216.
  - ⚠️ **Test-harness note:** a suite that deliberately serves the backend a
    503 gets a browser *"Failed to load resource"* console line — that is the
    fixture working, not the app erroring. The power-lab entry already says
    this; filter it, don't chase it.

- **🚨 Tapping a league kicked you back to Overview a few seconds later (v216)**
  — the owner, the same day v215 shipped: *"I'm clicking nfl or another league
  and it kicks me back to overview after a few seconds."* Mine, and the cause is
  a rule worth writing down.
  - **A RENDERER IS NOT AN ENTRY SIGNAL.** v215 put the "open on Overview" reset
    inside `renderPredictions`, on the assumption that it runs when you open the
    tab. It does — but `renderers[currentTab]()` has a **second** caller: v210's
    stale-while-revalidate repaint, which fires ~400ms after the fresh payload
    lands behind a saved copy. So a few seconds after tapping NFL the repaint
    re-ran `renderPredictions`, which re-asserted `aiSport = 'all'` and threw the
    owner out of the league they had just chosen. Every v215 assertion was green,
    because they all switched tabs by hand with an empty cache and no repaint
    ever fired.
  - **Fixed with a `TAB_ENTER` map called from `showTab`**, which is the real
    entry. `renderPredictions` keeps only what is safe on *any* run (clearing
    the board cache — a repaint SHOULD pick up new data). **Anything that must
    happen once per tab opening goes in `TAB_ENTER`, never in a renderer.**
  - **The repro is the point.** The test needed a **persistent browser context**
    so localStorage — and therefore the v210 disk cache — survives a reload,
    plus a deliberately **slow network**, so the second load serves a saved copy
    and then fires `sportshub:fresh` while the owner sits on NFL. It asserts the
    repaint actually fired (25 events) *before* asserting the league held, so a
    future regression can't pass by simply not triggering the bug. ⚠️ **A suite
    that starts from empty storage exercises only the cold path** — the v210
    entry says this about its own suite, and v215 walked straight into it.
  - **Found while writing that test: the chips waited on the slate sweep.**
    `renderPredictions` awaited `aiSweep()` before `buildAiChips()` — necessary
    until v215, when the sweep still *chose* the landing league, and pointless
    after. On a slow network it left the tab with no controls at all for over a
    second. Chips are built first now; a tap during the wait is safe because
    `paintAiView` reads the CURRENT state and `aiViewToken` retires whichever
    paint is no longer wanted.
  - Verified — **10 checks** in the repro above plus the v213 (62), v214 (34) and
    v215 (14) suites.

- **🌐 AI Picks opens on Overview, every time (v215)** — the owner: *"Have ai
  picks open to overview everytime from now on not the live games like before."*
  - **What it replaces.** v199's `aiRoute` swept today's slates and PICKED a
    league that had games, because the tab used to land on the first in-season
    sport in `BASE_ORDER` and then say *"No games today for this sport"*. 🌐
    Overview answers that problem better than routing does: it prices every
    in-season league at once instead of guessing which one the owner meant. So
    the routing is gone and `aiSweep` is what survives — it fills
    `state.aiSlates` and picks nothing, because those counts still have two
    readers (the Overview per-league strip and the empty-state jump chips).
  - **`state.aiPinned` is gone with it.** It existed so routing could not fight
    an explicit chip tap; with nothing routing there is nothing to fight.
  - **The reset is on ENTRY, not on render**, and that distinction is the whole
    behaviour: `renderPredictions` runs when you open the tab and sets
    `aiSport = 'all'`, while a chip tap goes through `setAiSport` → `paintAiView`
    and never re-enters it. So a league you pick sticks for as long as you stay
    on the tab — through sub-tab switches and repaints — and coming back to the
    tab is what returns you home.
  - **`aiSub` deliberately does NOT reset.** Which LEAGUE resets; which QUESTION
    you were asking persists. Leaving on 🧪 Backtest and coming back gives you
    the cumulative Backtest, which is a coherent answer; forcing Board would
    throw away a choice the owner just made for no stated reason.
  - **The day-by-day LOOKBACK went with the routing, and that is a small win.**
    It only ever ran when nothing was on anywhere, and it cost up to 7 scoreboard
    reads *per league* on exactly the days the app has least to say. The 📅
    "Last {league} slate" button in a league's empty state still does it, on tap
    — which is where v199 already put the expensive version. Verified: zero
    past-dated reads on entry with every feed empty.
  - **The Overview board gained the three history pointers** (`historyLinks`,
    extracted so both boards share one implementation). They were a league-board
    thing in v213; now that Overview is the front door, that is where "the record
    should not be hard to reach" — the whole v213 ask — actually matters.
  - Verified — **14 new checks**: the first open landing on Overview, a chip tap
    sticking through a sub-tab switch, leaving and re-entering returning to
    Overview *with the sub-tab preserved*, an all-empty day still landing on
    Overview and saying so, no lookback sweep on entry, and the bottom bar still
    landing on Overview → Board. The v213 (62) and v214 (34) suites pass.
  - ⚠️ **Four assertions in the older suites asserted the OLD routing** — "routes
    to a league with games, not Overview", the plays line and the history
    pointers on the landing board, and "routes to a football league on a day it
    has no games". They were re-pointed at the new intended behaviour rather
    than deleted: the landing is Overview, a *league* board still has the plays
    line, and the Overview strip must still offer the football week on a day
    that league is idle. **When a suite fails right after a deliberate behaviour
    change, check whether it was asserting the behaviour you just replaced.**

- **🗓️ AI Picks shows the WEEK for NFL and CFB (v214)** — the owner: *"Inside ai
  picks for cfb and nfl make it show that weeks games. Since those aren't daily
  like mlb or nba."* Right, and the board was asking ESPN the wrong question.
  - **The mechanism.** `getGames(sport, date)` asks for one DATE, which on a
    Tuesday or a Wednesday returns nothing at all — so the board sat empty for
    most of the week on the two leagues the owner most wants to read *ahead*
    of. The **bare scoreboard call (no `dates=`) returns the current week's full
    slate**, which is what the NFL and CFB tabs have used since v145/v161. New
    `WEEK_SPORTS` + **`weekSlate(sport)`** is that same read, and it keeps the
    two things `getGames` does that a raw `scoreboard()` call would have
    silently dropped: **the Top-25 gate** (or CFB shows all ~70 games) and
    **`trackLines`** for the games in the week that are actually today's (or the
    device line-movement history stops building on exactly the two sports whose
    lines move most).
  - **🚨 The display widened; the RECORD did not, and that is the whole
    correctness of the change.** Two rules, both already in force, and the code
    now says why:
    - **Each game commits under ITS OWN slate date** (`slateDateFor(g)`), never
      the week's. `gradePending` re-fetches `getGames(sport, date)` to find a
      game again, so a Thursday game filed under Sunday would never grade and
      would be purged in silence at the 14-day cutoff — the exact v183 shape.
    - **Only TODAY's games are recorded.** A pick logged Wednesday for Sunday is
      made without the injury news, line movement and DK splits that will exist
      on Sunday — and `recordPick` is first-write-wins, so the week board would
      permanently freeze a *staler* read than the app already gets. And a game
      earlier in the week that is already final had its pick recorded on its own
      day and graded by `gradePending`; committing it again would be freshly
      predicting a finished game (v138 look-ahead). It still **grades for
      display** — `commitRow` returns the ✅/❌ under `record:false` — it just
      writes nothing. Verified by assertion: today's games recorded, a game
      three days out shown and not recorded, Thursday's final shown and not
      written, and every recorded pick carrying today's date.
  - **Routing had to move with it, or the change would fight itself.**
    `aiSlateCounts` counts the WEEK for football on the today sweep — otherwise
    `aiRoute` would see an empty Tuesday and route the tab *away* from the NFL,
    which is the opposite of showing the week. A look-back date still uses the
    day query: a look-back is about one slate.
    (⚠️ v215 removed that routing, so the *reason* this matters changed one
    version later: the counts now feed the Overview per-league strip and the
    empty-state jump chips. Counting the week is still required, or a Tuesday
    reports the NFL as having no games at all.)
  - **The Overview board stays DAILY**, deliberately: it is the cross-sport read
    for today, and pricing a whole football week there would flood it and cost
    ~40 model runs on a view that records nothing. But its **per-league strip is
    week-aware** — a league is listed if it has games in *either* window, and
    football rows read "16 games this week" — so a Tuesday no longer shows
    "nothing on anywhere" while the NFL has a full slate one tap away. That is
    the v199 dead-end rule applied to the new axis.
  - **A finished game is a result, not a play.** In week mode the 📐 spread and
    🎯 totals lists are built from `upcoming` rather than every row, because
    across a week the Thursday game would otherwise sit in those lists AND in
    📋 Finished with its grade — the two-near-identical-lists problem this app
    has now fixed four times (v176, v187, v213, here). **Day mode is unchanged.**
    📋 Finished also opens itself once nothing is left to play, which covers both
    a look-back slate and the end of a football week.
  - Wording follows the period everywhere it used to hardcode a day: the header
    names the real week off the payload (`weekLabelOf` → "Week 2" / "Preseason ·
    Week 3" / "Playoffs"), the plays line says "plays this week", the empty
    state says "on this week's slate", and the empty-league jump chips say which
    window they mean. **MLB and NBA are untouched and still daily** — asserted.
  - Verified in headless Chromium — **33 checks** in six contexts: a week whose
    Thursday is final, two games today and two on Sunday, all rendering on one
    board; the record containing only today's, with each pick carrying its own
    slate date; routing staying on football on a day it has no games; CFB
    getting the week with the Top-25 gate intact; MLB still fetched by date and
    still saying "today"; and both palettes at 390px and 1280px. The v213 suite
    (61) still passes.
  - ⚠️ **Test-harness note, the EIGHTH time, and this one had two heads:**
    `#ai-head` and `.lad-sec` are uppercased by CSS so `innerText` returns
    "WEEK 2", **and `innerText` omits the contents of a closed `<details>`** —
    so three assertions about games that were rendering perfectly failed
    because those games sat in the collapsed "model agrees with the book" fold.
    Read `innerHTML` (or `textContent`) for anything inside a fold, and compare
    headings case-insensitively. All four initial failures were the test.

- **🗂️ AI Picks split into two levels — a league, then a question (v213)** — the
  owner: *"Too hard to see the records and analysis and back testing. I want it
  sorted by sport — when you click each sport it goes to only the stats for that
  sport… one AI Picks overview like the homepage that's cumulative, and then each
  tab inside really explains what the model is for that sport, then records,
  research and back testing. I like all the stuff we have so don't lose
  anything."* All of it shipped, and nothing was deleted — every element of the
  old tab is on one of four sub-tabs.
  - **The shape.** Level 1 is the league (`#ai-sport`, now carrying a **🌐
    Overview** chip for the cumulative view); level 2 is **📋 Board · 📈 Record ·
    🧪 Backtest · 🧠 Model** (`#ai-sub`, `state.aiSub`). Board is the old
    conviction ladder, untouched. `aiRoute()` still picks the landing league
    (v199), so the tab still opens on a league that has games — Overview is one
    tap away and is never the forced landing.
    - ⚠️ **SUPERSEDED in v215: Overview IS the landing now**, on every entry,
      and the v199 routing that this sentence describes is gone. Everything
      else in this entry — the four sub-tabs, the per-league filtering, the
      Model card, the Overview board recording nothing — is unchanged.
  - **🚨 The sport chip only ever changed the LADDER, and that was the real
    complaint.** `tallyStats`/`tallyDetails`/`pendingSummary` took no sport
    argument, so every record, chart, bucket and instrument on the tab was
    all-sport. Only two things were per-league: the "By sport" rows and the
    *sort* of Recent results. **So "how is the MLB model calibrated" had no
    answer anywhere in the app** — the MLB chart did not exist. All three
    functions now take an optional sport, and the panels read them.
    - ⚠️ **Pre-v83 entries carry no `s` and are dropped from every filtered
      view.** That is correct — they cannot be attributed — but a panel that
      silently shrinks is the v203 class of bug, so `det.unlabelled` counts them
      and the Backtest panel says how many were left out.
  - **🚨 The history was buried twice over.** It sat at the BOTTOM of the ladder
    (twenty-plus cards down on a college Saturday) and then behind a collapsed
    "Model Report Card" button holding nine stacked sub-sections. `reportCard`
    is gone; its contents are split across `recordPanel` and a widened
    `backtestPanel`, and **not one string was rewritten** — the thin-sample bar,
    the moneyline-sweep caveat, the v186 "every in-season league gets a row"
    rule, the v200 splits-coverage rows, the v204 instruments and the export all
    moved as they were.
  - **🧠 The Model card is the genuinely new screen, and it is GENERATED from
    the constants.** Weights, shrink, cap, thresholds, the tier ladder, the CFB
    rating path — all read live from `MODEL_W`, `MODEL_SHRINK`, `CONF_CAP`,
    `EDGE_BAR`, `PD_SD`, `CFB_TIER_PTS` and friends, because a hand-written
    description of a model is wrong the first time somebody tunes it. Only the
    prose — what was fitted, when, and the open measurement — is kept by hand,
    in `MODEL_NOTES`, mirroring this file's "⏳ Open measurements" table.
    - **`MLB_MATCH_W` was hoisted out of `matchupFactor`** for the same reason:
      a weight living as a literal inside a function is invisible to the screen
      that exists to explain the model, and the two would drift.
    - It answers the v206 question directly — the CFB card probes `cfbFpi()` and
      says **which rating source is live right now**, instead of making the
      owner open a game modal and expand a factor breakdown.
    - **It states what is NOT fitted**, per league. The NFL card says plainly
      that nothing is fitted and it is the only sport with no calibration
      shrink.
  - **🚨 The Overview board prices every league and records NOTHING**, and that
    is deliberate: Home's `renderHomeBoard` already logs the full slate through
    `recordSlate` at the **full** sharp-money leash, and a second writer at the
    board's short leash would re-create the exact v200 bug — picks written blind
    and then frozen by first-write-wins. A suite check asserts the tally and the
    queue are byte-identical after rendering it.
  - **Sub-tab switching costs nothing.** Record / Backtest / Model read only
    localStorage — measured at **zero network requests** — and the board is
    cached per `sport|date` in `state.aiBoard`, cleared on tab entry, so
    flipping to the record and back re-fetches nothing and re-runs no model.
  - **Six stat tiles, not five.** Five wrap **3 + 2** on a 390px phone and the
    orphan row reads as broken — the v196 fantasy-strip lesson. The sixth is
    "This week"; "Plays today" left the strip because it is a Board fact, not a
    record fact, and it is a line on the Board now.
  - **🚨 Three things only the RENDER caught**, which is this file's oldest
    lesson pointed at its own new code:
    - **Every `font:` shorthand I wrote with `inherit` as the family was
      silently dropped by the parser.** `font: 800 10.5px/1 inherit` is invalid
      — the shorthand needs a real family, and `inherit` is legal only as the
      entire value. So the Model headings rendered at **16px/400** instead of
      10.5px/800 and the sub-tab buttons fell all the way back to **13.3px
      Arial**. Every assertion was green. ⚠️ **`font: inherit` alone is fine;
      `font: <weight> <size> inherit` is not — use longhand.**
    - **The Overview board drew one game twice**, under Red Alert and again
      under Against the Spread. Every card names all three markets, so this is
      the two-near-identical-lists problem this app has now fixed three times
      (v176 on the slates, v187 on Home, here). Home's `seen`-set pattern was
      the fix and I simply hadn't carried it over.
    - **A percentage on a sample of one.** The header line and the tile
      subtitles printed "1-0 (100%)". They were all-sport before v213 and
      therefore rarely thin; **scoped to one league they are thin constantly.**
      Same `THIN_N` bar as everything else now. ⚠️ The general shape: *narrowing
      a display's scope multiplies how often its small-sample paths run.*
  - Verified in headless Chromium — **61 checks** in five contexts: the shell
    and a full inventory sweep of the old tab's elements; per-league filtering
    cross-checked against `tallyStats(sport)` (CFB 22-0 beside MLB 23-17, the
    cumulative view equal to their sum plus the 8 unattributable legacy picks,
    each league's instruments present and the other league's absent, a by-league
    row jumping into that league); the Overview board writing nothing and
    drawing each game once; the sport board still logging pregame picks; and
    both palettes at 390px and 1280px with no overflow, no clipping, no sub-tab
    label wrapping and no console errors.
  - ⚠️ **Test-harness note, the SEVENTH time:** `.chip` is uppercased by CSS and
    `innerText` reflects `text-transform`, so matching a chip by `'Overview'`
    silently never clicked and four assertions failed against perfectly correct
    code. Match case-insensitively. Two more failures were also the test's:
    a fixture whose final the model got *wrong* turned a seeded 21-0 sweep into
    21-1 and stopped the caveat it existed to exercise (**the model picks the
    HOME side when it has no profile data — put the winner at home**), and a
    wrap check that flagged the buttons' own `min-height` as wrapped text.

- **🚨 The disk cache was throwing away the one thing it was built for (v212)**
  - ⚠️ v321 extends the assembled football snapshot to manual refresh too;
    its first paint no longer awaits the separate NFL scoreboard request.
  — the owner, on a screenshot of the Fantasy tab sitting on *"Loading your
  league…"* one version after v210 shipped: *"Why's it seem like we're
  reloading everything again each time"*. Because it was. Three faults, and
  the first is a whole class of bug.
  - **🚨 Eviction was oldest-WRITTEN first, and that is backwards.** The
    payloads worth caching — the backend's, behind a 30-60s Render cold start
    — are written **once per session**. The ones that evicted them —
    scoreboards — are rewritten by the rail **every 60 seconds**. So the
    scoreboards were permanently the youngest entries and the fantasy roster
    was permanently the oldest, and the moment the budget bit, the cache threw
    away the expensive answer to keep the cheap one. Replayed against a
    realistic session: v210 kept **0 of 6** fantasy payloads and all three
    scoreboards. The rail therefore painted instantly and Fantasy cold-started
    every launch, which is exactly the screenshot.
    - Each `DISK_RULES` row now carries a **keep class** (3 backend · 2
      reference · 1 scoreboard/summary/news) and `dcFit` sorts by class first,
      age second. Same replay: **6 of 6** survive.
    - ⚠️ **The general shape, worth applying anywhere something is cached: a
      least-recently-WRITTEN policy measures how often a thing is re-fetched,
      which is the inverse of how much it is worth keeping.** LRU is about
      reads for a reason; I wrote it against writes.
  - **🚨 The budget was counted in characters and charged in bytes.**
    localStorage stores UTF-16, so v210's "1.6 MB" ceiling was really ~3.2 MB
    of a ~5 MB origin quota that `sportshub:aitally` — the graded record,
    which grows without bound — also lives in. Now measured in real bytes
    (`dcBytes`), 2 MB total / 500 KB an entry. And a quota failure **sheds the
    cheapest half and retries** instead of `dcClear()`ing everything: v210
    handed the user a fully cold launch to make room for one scoreboard.
  - **🚨 And even with the data on disk, the tab still WAITED for the network.**
    `renderFantasy`'s football branch `await`ed `syncFromLeague` before
    rendering anything, so a device with a perfectly good saved copy sat on
    *"Loading your league…"* for the whole cold start regardless. **A cache
    that is not allowed to answer is not a cache.** The view now paints from a
    saved copy immediately and the sync repaints behind it. Measured: **84 ms
    to a full page with a 20-second cold start still running.** A forced 🔄
    refresh is the one path that still waits — bypassing the saved copy is the
    entire point of that button.
  - **`sportshub:league:{sport}`** — the ASSEMBLED league object, saved on its
    own. The generic cache stores raw responses on a shared evictable budget,
    and this view does not read raw responses; it reads what `syncLeagueOnce`
    builds out of six of them. Same pattern `powerlab:season` and
    `sportshub:fparticles` already use for their own payloads.
  - **🚨 `synced` was computed and never rendered — the v206 dead-output bug,
    again**, dropped by the v195 rebuild. `grep` confirms it: the string was
    built and had no reader. That was survivable while the page was always
    live; it is not now, because the page routinely paints a saved copy and
    the age line is the one place the owner would find that out.
    - ⚠️ **And the first fix was itself a lie, caught only by looking at the
      render.** `syncedAt` was `Date.now()` — the age of the ASSEMBLY. Since
      v210 any of the six responses can come back off disk, so a league built
      entirely from saved copies announced itself as *"synced just now"*. It
      is now the oldest `__at` among the payloads it was built from. A copy
      deliberately aged nine hours read as fresh with every assertion green.
  - **A bumped namespace has to take its predecessor with it** —
    `dcPurgeLegacy()` at boot, or v210's `dc1` entries stay unreachable and
    keep charging the quota forever.
  - Verified — **18 new checks**: the reopen painting in 84 ms against a 20 s
    cold start with no loading card, a dead backend still rendering the
    league, the fresh sync repainting behind the saved copy, the 9-hour copy
    saying so, the backend payloads surviving a scoreboard flood that v210
    dropped them in, the budget held in real bytes, the rewrite throttle, and
    the legacy namespace reclaimed. The v210 suite (23), v211 (20), v209 (14),
    v207 (27), Labs (7) and the power lab (142) all still pass — 250 total.

- **🗂️ Every card on every page starts expanded (v211)** — ⚠️ SUPERSEDED in v272: the redesign uses compact page defaults and preserves section choices across launches. The earlier request was:
  *"Start with every card on every page expanded instead of collapsed."* This
  reverses v166's collapse-by-default; both entries above now carry markers.
  - **Two lines of behaviour, and the second is the one that makes it real.**
    `SEC_OPEN_DEFAULT` becomes `{}` with an `Infinity` fallback, which reads
    straight through `idx < openCount` in `makeAccordion`. But **a saved state
    beats the default by design** — that is what makes a collapse survive a
    repaint — so on the owner's own device every section they had ever
    collapsed would have stayed collapsed and the change would have looked like
    it hadn't taken. `SEC_RESET_ALL` widens v177's nfl/cfb launch reset to
    every tab.
  - **Why a launch reset rather than a one-time migration of the saved keys:**
    "start expanded" then means it on EVERY launch, not just the next one, and
    there is no stale state left to migrate — the v166-era keys simply stop
    mattering. The v177 reasoning carries over untouched: the reset is at
    launch and not per-render because these tabs repaint constantly (async
    news, power board, playoff picture) and a section that re-opened itself
    mid-scroll would be worse than the drift v177 was fixing. **A tap still
    sticks while the app is open.**
  - **The game modal was included too** — its `makeAccordion` calls passed
    `0`, so only `acc-open` sections opened. That is what made v206's
    *"Why — Factor Breakdown"* (where the 🎓 FPI answer lives) one tap in;
    it is open on arrival now.
  - `acc-open` and the sections carrying it (My Teams, 🎲 The Board, 🔥 Best
    Bets, Red Alert) are now redundant rather than wrong — left in place so
    a future opt-out has something to key on.
  - Verified — **20 checks**: all six tabs that have sections opening every
    one of them (home 2, eagles 10, nfl 4, cfb 4, redsox 10, fantasy 11); a tap
    still collapsing and **surviving a tab switch** (the repaint-safety v177
    protects); the next launch starting it expanded again; and a device seeded
    with nine v166-era collapsed keys ignoring all of them. The v210 suites
    (23 + 27 + 14 + 7 + 142) still pass.
  - ⚠️ **Test-fixture note:** the first cut asserted on the AI Picks ladder,
    which is built from live games — with ESPN stubbed empty that tab has no
    sections at all, so the check failed against perfectly correct code.
    **A fixture with no data cannot test a view that is made of data.**

- **💾 The last load is still there when you reopen (v210)** — the owner:
  *"when it loads once, can the app capture that so when I reopen it has the
  previous load in there and then once the new refresh hits it updates but then
  the info is still there for me to look at so I don't have to wait for it to
  load every time."* Stale-while-revalidate, put under the one door every
  request already goes through.
  - **Why this was the missing half.** `fetchJSON`'s cache is a `Map`, so it
    died with the page: every launch re-fetched everything from zero. v198 and
    v207 both attacked the same complaint and both moved the **wait** earlier
    without ever keeping the **answer** — the Render backend still cold-starts
    30-60s after 15 min idle, and the owner opens the app once a day, so that
    was essentially every launch. Three features already did this by hand for
    one payload each (`sportshub:fparticles`, `powerlab:season`,
    `draftsim:board`); this generalises it, and all **36** request sites got it
    at once.
  - **Measured:** a reload with the network **completely dead** now paints the
    full Fantasy page — team, record, tiles, sections — from disk. That is the
    assertion the suite leads with, because it is the actual ask.
  - **🚨 It is an ALLOW-LIST, and that is a storage decision, not caution.**
    localStorage is ~5 MB for the whole origin and `sportshub:aitally` — the
    graded record every model constant is fitted against — grows without bound
    in the same bucket. Blanket-caching would eventually evict the record to
    store a scoreboard. So: `DISK_RULES` by URL pattern, 320 KB per entry,
    1.6 MB total, oldest-first eviction, and **a quota failure drops the whole
    cache rather than half-writing it**. A suite check hammers the cache with
    80 MB of writes and asserts `sportshub:aitally` is still there afterwards.
    ⚠️ **SUPERSEDED in v212 — three of those four numbers were wrong and the
    eviction order was backwards**, which is why the Fantasy tab still cold-
    started every launch. Eviction is by keep-CLASS first, the sizes are real
    UTF-16 bytes, and a quota failure sheds the cheapest half instead of
    wiping the cache. The allow-list reasoning above is unchanged and correct.
  - **🚨 The honesty problem this creates, and it is the real design work.**
    A cache whose whole purpose is surviving a dead network will, by
    construction, show you old data while the network is gone — which is the
    v202/v203 class of bug (a display that reads as current when it isn't).
    Three guards:
    - Payloads served from disk are marked `__stale`/`__at`, **non-enumerable**
      so the flag cannot survive a JSON round-trip or be counted as an ESPN
      field.
    - A `#stale-note` line under the masthead says *"Showing your last saved
      copy (Xm ago) — refreshing…"*, and it is removed the moment fresh data
      lands. ⚠️ **SUPERSEDED in v220 for WHICH FEEDS IT SPEAKS FOR** — the
      banner and the badge are scoped to ESPN now (`globalFeed`), because the
      sleeping Render backend was pinning a page-wide "Offline" over a screen
      full of live scores. The honesty reasoning here is unchanged, and is
      exactly why the backend's own staleness is still reported by the views
      that read it.
    - ⚠️ **That line becomes a lie the instant the refresh fails**, so a failed
      revalidate is recorded (`staleFailed`) and the note switches to
      *"Offline — showing your last saved copy."* A view promising an update
      that already died is worse than one admitting the network is gone.
      ⚠️ **SUPERSEDED in v220:** the test for "the refresh failed" was
      `staleFailed.size >= staleServed.size`, and a SUCCESSFUL revalidate
      deletes itself from `staleServed` — so the denominator shrank and one
      dead endpoint read as a total outage. It is `netDead()` now, off real
      network outcomes.
  - **🚨 The mode badge contradicted the note, and only the render showed it.**
    `setMode(true)` fires when "a feed loads" — but a feed loading is no longer
    proof we reached the network, so the badge read **LIVE** directly above a
    line reading *"Offline — showing your last saved copy"*. Two pieces of
    chrome disagreeing on one screen. **SAVED** is now its own badge state: we
    have data, it is honest data, we just did not get it from ESPN just now.
  - **🚨 A repaint is NOT enough for a view that copies the payload into its
    own state — the subtle one.** Fantasy derives `fanState.league[sport]` from
    the roster call and then guards on `fanState.synced[sport]`, so re-running
    the renderer re-drew the *stale-derived* state while the fresh payload sat
    unused in the cache. The test caught it: the view repainted and still
    showed the old team name. The fresh handler clears that guard, so the next
    render re-syncs off the memory cache at no network cost. **Anything else
    caching derived state needs the same treatment — a raw-payload cache
    cannot see it.**
  - **In-flight dedupe, for free and everywhere.** `cache` stores a RESULT, not
    a promise, so every concurrent caller for one URL opened its own fetch —
    exactly the bug v200 fixed by hand for the betting report. Now one request
    per URL, app-wide. Measured: 4 concurrent callers → **1** request.
  - The About tab reports what the cache holds and offers **🗑️ Clear saved
    data** — a cache you cannot see the size of, or empty, is one that gets
    blamed for every stale-looking number.
  - ⚠️ **A behaviour change worth knowing:** paths that detected failure by
    `fetchJSON` **throwing** may now resolve from disk instead. The v133
    "League sync offline" notice is the main one — with a cached `/api/health`
    the app shows your league plus the saved-copy line rather than the offline
    card. That is the trade the feature exists to make, and the note is what
    keeps it honest.
  - Verified — **23 checks**, and note what the *existing* 190 do and don't
    prove: every prior suite starts with empty localStorage, so they exercise
    the COLD path and confirm it is unchanged; only this suite drives the warm
    one. It covers the dead-network reload, fresh data replacing the saved copy
    and clearing the note, the note refusing to promise a dead refresh, the
    badge not contradicting it, the allow-list, cache-busted URLs never being
    stored, oversized payloads skipped, eviction holding the budget, the record
    surviving, `__stale` staying non-enumerable, and one request per URL.
  - ⚠️ **Test-label note, and it is this repo's own lesson pointed inward:** my
    eviction check printed *"1601KB ≤ 1600KB"* and PASSED — it compared bytes
    correctly but rendered the budget in the wrong unit, so a true assertion
    read like a contradiction. **A number in a test label is a display too.**

- **📐 The Fantasy hero sat FLUSH on the stat strip — a 0px seam (v209)** —
  the owner, circling the top of the live football page: *"Don't like how these
  overlap here clean it up."* Measured: the gap between the hero card's bottom
  edge and the first tile row was **exactly 0px**, in both palettes.
  - **Why it looked broken rather than merely tight.** Both surfaces are the
    same white and take the same `--e1` elevation (measured), so with no gap
    they stop reading as *two* cards and start reading as *one* card with a
    seam cut through it — and the radius change at the join (16px hero → 10px
    tile) is exactly where a broken card would show. `.setup-card` carries
    `margin: 0` and `.ffp-strip` opens with `margin-top: 0`; **every other
    block in that view (`.ffp-card`, `.ffp-strip`) already had `0 0 12px`, so
    the hero was the only surface in the view with no bottom margin at all.**
  - **The fix is one rule, and margin COLLAPSING is what makes it safe to
    write generally** rather than scoping it to the live view: `.pp-hero` is
    also the prep-view and draft-recap hero, and both of those are followed by
    an `h2.section-title` whose larger top margin already wins. Measured both
    ways: hero→heading **24px before and 24px after** (unchanged), hero→strip
    **0px → 12px**. One rule, one place it bites.
  - **Two content faults inside the same circled card, both only visible in the
    render:**
    - **The record was printed twice, one line apart** — `🏈 DEATH DONT HURTS
      VERY LONG · 0-0` in the kicker with a `0-0 / RECORD` tile directly
      beneath it. The tile is the *labelled* one, so the kicker dropped its
      copy. That duplication is a real part of why the block read as things
      piled on each other.
    - **Nested parentheses**: `points scoring (${NFL_SCORING})` where
      `NFL_SCORING` is itself `'Half-PPR (0.5 per reception)'`, so the line
      closed on `))`. It reads `points scoring, Half-PPR (0.5 per reception).`
      now.
  - ⚠️ **The general shape, worth checking on any new section:** a container
    with `margin: 0` is invisible until something else with `margin-top: 0`
    lands underneath it. Neither element is wrong on its own; the bug only
    exists at the join. **Assert the GAP between adjacent blocks, not the
    properties of either one** — the new suite measures the seam and also
    sweeps every pair of blocks in the view for real geometric overlap.
  - Verified in headless Chromium at 390px in **both palettes** — **14 checks**:
    the seam at 12px (it asserts ≥10, so a regression to flush fails), hero and
    strip left/right edges aligned, no pair of blocks in the view overlapping,
    no horizontal overflow, no console errors. The v207 fantasy-load suite (27),
    the power lab (142) and the Labs wiring (7) still pass.
  - ⚠️ **Test-harness note:** the Labs suite pinned the version badge to a
    string literal (`v208`), so it failed on the bump against perfectly correct
    code. It reads `APP_VERSION` out of `app.js` now — **a literal that has to
    be edited on every release teaches you to ignore the suite that carries
    it.**

- **⛑️ The league's real logos, and the trending column corrected against the
  owner's own published table (v208, power lab v5)** — the owner sent a
  screenshot of the actual **Week 12, 2023** rankings: *"Here's some old logos
  u can use."* Two changes came out of it, and only one of them was the ask.
  - **All twelve logos ship**, cut out of that sheet at 144px and keyed by
    manager. See Files for the mechanics and the fallback rule.
    - ⚠️ **The first cut shipped only nine, and that was my error.** Three were
      held back on the writing carve-out — but that carve-out governs what the
      **template engine generates**, not the league's own historical artefacts,
      which the owner made and every manager has had since 2023. The owner:
      *"U don't get to leave stuff out. Add it all"*. **A rule written for one
      surface does not automatically govern another** — check what the rule was
      actually about before extending it, especially when extending it means
      silently dropping the user's own material.
    - **The render caught what the assertions could not, for the third time on
      this page.** Squaring a wide crop by widening the SOURCE window pulled in
      the table's white background, so six of them drew as a thin band floating
      in a white box — worst on Onyx. They are cropped tight now and padded
      with each logo's **own median border colour**, so the square reads as a
      badge on both grounds. Every check was green before and after; only
      looking at it said which one was right.
    - ⚠️ And the first render came out with **no logos at all**, because the
      screenshot harness called `onePager()` without handing it the decoded
      map. `drawCrest` reads `CREST_READY` as well now — a caller that forgets
      the preload gets helmets and no error, which is exactly how this hid.
  - **🚨 The screenshot also says v208 got the trending column wrong.** v208
    rendered *nothing* for a team that held its spot, on the reasoning that a
    bare "—" reads as a glitch (the v196 stray-dash lesson). The owner's own
    published table prints the dash — **and a "Last Week: N" beside every
    mark**. That second half is what makes the first legible, and v208 shipped
    the dash's absence instead of its context. Both render now (`—` plus
    `LW 7`) on the editor, the shared view and the one-pager.
    - ⚠️ **The general lesson: when a design decision has a real precedent,
      read the precedent.** The v196 reasoning was sound about a dash ALONE and
      was applied to a column that was never going to be alone.
  - **What else the screenshot confirmed, so nobody re-derives it:** the twelve
    owner cards in `OWNERS` match the real sheet exactly, and several v208
    templates already reproduce the owner's real Week 12 lines nearly verbatim
    (*"You're the tallest midget right now. Take solace in that"*, the SELF
    MOTIVATION callback, *"I anoint you as top 2 and that's the dud you give
    me??"*). The voice engine is closer than the last read suggested.
  - Verified — **142 checks** (11 new): all twelve rows carrying a `logos/`
    src with nobody left on a helmet, an **unknown** manager still getting a
    generated crest (the fallback has no subject in this league now, so it
    needs its own check), **CC specifically getting its logo despite the
    suppressed manager label**, a dead logo file still
    exporting, a reorder asking for no new files, every row carrying a mark
    once a week is published, every mark being a held dash when nothing moved,
    and each dash carrying its own last-week rank. Both palettes at 390px and
    1280px, no overflow, nothing spilling the viewport, no console errors.

- **🏆 Power Rankings Lab — the league's weekly rankings, pre-built then argued
  with (v208)** ⚠️ **MOVED OUT in v226 to `mcdermottj639/League-History`, and
  the working documentation went with it — this entry is the record of how it
  was built, not a description of anything in this repo.** — the owner: *"I want a weekly power rankings lab for the
  fantasy league where I can change peoples ranking and add comments. U
  pre-build the rankings each week tho and needs to be shareable to the
  league."* All four halves shipped as a standalone Labs page
  (`power.html`/`power.css`/`power.js`).
  - **The shape, because it drives every decision in the file:** the model
    pre-builds a ranking each week → the owner overrides it (reorder anyone,
    write a take on anyone) → it ships to the league as a link or as text. **The
    model is the starting point, never the answer.** A power ranking is an
    opinion column; the numbers exist so the opinion has something to argue
    with — which is why a row the owner moved says *"Model had them 3rd — you
    moved them down."* That line is the feature.
  - **One endpoint, no new backend work.** `/api/fantasy/football/season`
    (v195) already carries per-team `scores`, `outcomes`, W-L, `pointsFor` and
    the derived **all-play** record, off the League snapshot the backend has
    already cached — so the whole lab costs one request and zero extra ESPN
    calls.
  - **The model, and its weights are a JUDGMENT CALL, not a measurement:**
    all-play win% **40%** · points per game **25%** · last 3 weeks **25%** ·
    actual record **10%**. The three continuous inputs are z-normalised across
    the league first so they are commensurable before weighting (the v195
    Roster Shape lesson — an unnormalised sum measures the wrong thing).
    - **All-play is heaviest because it is the one input immune to schedule
      luck** — it scores every team against the WHOLE league each week, so a
      1-3 team that outscored nine opponents reads as good. That is the entire
      difference between a power ranking and a copy of the standings.
      **Verified as a behaviour, not an intention:** on a fixture where the
      league's highest scorer is 0-4 and its lowest is 4-0, the 0-4 team ranks
      **1st** and the 4-0 team sinks.
    - Record is lightest for the mirror reason — most luck-contaminated — but
      not zero, because a league argues about records.
    - ⚠️ **Nothing here is fitted and nothing can be.** A power ranking has no
      graded outcome, so the repo's measure-then-fit rule has nothing to bite
      on — which means this must never be presented as validated the way the
      betting model is, and must never be "tuned" as though a sample existed.
      The card says so in the app, not just here.
  - **🚨 Preseason invents NOTHING, and that is the state the owner sees
    first.** Today is 7 Sep 2026 and kickoff is the 10th, so zero games are
    played and the model has no input at all. It does not guess an order from
    draft grades or team names — it hands over the twelve teams, says why, and
    lets the owner make the call. **Rows carry no records and no ppg in that
    state**, because a fabricated 0-0 · 0.0 ppg beside a name is the v203 lie
    in miniature. Verified: 12 teams listed, **zero** stat lines rendered.
  - **Reordering is a rank PICKER, not just ▲▼.** Twelve teams means moving
    someone from 12th to 1st is eleven ▲ taps. Each rank number has an
    invisible `<select>` over it, so tapping the number opens the native iOS
    list and the move is one gesture. ▲▼ stay for nudges. (Deliberately not
    HTML5 drag: it does not work under iOS touch, and a pointer-events drag is
    a lot of code to get wrong on the one device this is used on.)
  - **Sharing: a link AND plain text**, the v-wk4 Workout Lab split, because
    they suit different moments — the link is the artefact, the text is what
    actually gets pasted into the league chat.
    - **The link is SELF-CONTAINED** (`power.html#r=<base64url>`): names,
      records, ppg, every take, the model's own rank and the ▲▼ movement all
      travel in the payload. **A recipient makes no backend call** — verified.
      That is deliberate twice over: it survives a sleeping free-tier backend,
      and a link re-derived from a live feed would show a *different* ranking a
      week after it was sent, which is not what "I shared my rankings" means.
    - ⚠️ **`btoa` is Latin-1 only** and the takes will be full of emoji, so the
      payload is UTF-8 encoded first, walked in 32KB chunks (`fromCharCode(...)`
      on the whole array blows the call stack) and made base64url-safe.
      Verified end to end with an emoji in a take.
    - Measured: a realistic full slate of takes lands at **~750 chars** of URL.
      Past 8,000 the page says so and points at the text copy.
  - **🚨 Sharing is what PUBLISHES the week, and the button says so.** ▲▼
    movement is measured against the last set the owner actually shared, never
    against the model's own previous guess — movement the league never saw is
    not movement. With no published prior week the card says *"no movement
    arrows yet"* rather than showing flat dashes that look like real data.
  - **A new week pre-builds; it does not restore.** The draft autosaves
    continuously and is restored only for the *same* week key (= weeks played).
    When new results land the key moves and the model builds fresh — that is
    the "pre-built each week" behaviour, and it can't eat edits, because last
    week's edits belong to a week that is already published. Verified both
    ways.
  - **Degradation, all three states:** backend down with a cached copy → ranks
    anyway with an explicit *"last league data this device saved"* banner;
    backend down with no cache → names the problem, explains the free-tier
    cold start and offers a retry; a junk `#r=` hash → falls back to the
    editor and clears the hash instead of stranding the reader on a blank page.
  - **It rides the app's own token layer.** `power.html` mirrors index.html's
    inline palette script (setting BOTH `data-palette` and `data-theme`), so
    the page gets layers 3–5 for free and looks like the app in Champagne and
    Onyx alike. ⚠️ **That script is now a THIRD copy of `PALETTE_MIGRATE`** —
    app.js, index.html and here. Change all three together.
    - Every colour is a token, and the two rules that bite in this file
      specifically: an accent fill takes `--on-ac` (measured dark in both
      palettes by the suite, never `#fff`), and ▲/▼ are `--pos`/`--neg`, never
      the accent — the v189 rule.
  - **🖼️ The one-pager** (`onePager` / `saveOnePager`) — a single PNG drawn on
    a `<canvas>`, offered in BOTH the editor and the shared view. **The link is
    what you send; the image is what you post.** A fantasy league does not
    share a scrolling web page — it drops a picture in the group chat — and a
    real PNG is the only form that survives that trip: saveable to Photos,
    inline in every messaging app, needing no browser, no backend and no link.
    - Drawn by hand, **no library**. It takes the same payload the share link
      carries, so the image and the link can never disagree about what was
      published.
    - **Colours are read from the LIVE palette** (`paletteInk`, via
      `getComputedStyle` on `:root`), so it matches the app the maker is
      looking at and the token rules still hold. ⚠️ Never hardcode a colour in
      here — it would be wrong in one of the two palettes, and a canvas is
      invisible to the stylesheet that would otherwise have fixed it.
    - **Rows size themselves to their take** (measure pass → wrap to 2 lines →
      compute the canvas height). Truncating every take to one line threw away
      the content the page exists to carry.
    - **Saving, in the order each platform actually allows:** a `File` through
      `navigator.share` first (iOS gives no reliable `<a download>` for a blob,
      and the share sheet is also the shortest path into the league chat), then
      a real download on desktop, then the image on screen — on iOS a
      long-press → Save to Photos, which is still a save.
  - **⛑️ Team crests are GENERATED from the team name, never fetched**
    (`drawHelmet` / `helmetCanvas` / `helmetURL`). A profile football helmet
    with its own colour kit, crown stripe and monogram, derived from an
    FNV-1a hash of the name — so the same team gets the same crest forever, on
    every device, with no asset to ship and nothing to fail offline.
    - ⚠️ **Why generated rather than ESPN's real `Team.logo_url`, and it is not
      laziness:** drawing a remote image onto a canvas **taints** it unless the
      host sends CORS headers, and a tainted canvas makes `toBlob`/`toDataURL`
      **throw** — which would break the one-pager export at save time, on a
      feed that cannot be tested from the sandbox. If the real logo is ever
      wired up it belongs BESIDE this as an enhancement with this as the
      fallback, never instead of it. A suite check asserts the export still
      works, precisely so that stays true.
    - **ONE implementation** serves both surfaces: the web rows use the
      canvas's data URL as an `<img>`, the one-pager `drawImage`s the same
      canvas. A hand-kept SVG copy alongside a canvas copy would drift.
      Memoised by name+size, because the editor repaints on every reorder.
    - Crests ride **inline before the team name** on both web views. A separate
      column cost 58px of a 334px phone row and squeezed every take to four or
      five lines.
    - The name lives in its own **`.pr-tn`** span. Reading it off `.pr-team`'s
      first child node broke the instant a crest was prepended.
  - **✍️ Takes are PRE-WRITTEN in the owner's voice** (`writeWeek` /
    `takeFacts` / the `OPEN`/`MID`/`CLOSE` part tables), from their own
    documented style spec. The owner opens the lab to twelve drafts with the
    numbers already right and edits, instead of twelve blank boxes.
    - **The entry is ASSEMBLED from parts** — opener → evidence → optional
      meta → closer — not written as whole templates. Four slots multiply into
      far more variety than a flat list of finished lines, and the **25-45
      word, 3-4 sentence** budget can then be hit by adding or dropping a
      part.
    - **`OWNERS` is keyed by MANAGER, not by team name**, because team names
      change every year and the people don't. Real name when describing a
      matchup, team name when describing the team. Each card carries the
      running bits.
    - **Meta-commentary is the signature move** — Jack is a character in his
      own rankings, takes credit, cites his own past weeks. 2-3 a week, and
      **allocated rather than left to chance**, with a guaranteed second pass:
      as a probability it spent zero on some weeks.
    - **Exactly ONE short entry a week** (6-12 words) for contrast, placed
      mid-table by preference — the spec puts it at a team he has run out of
      things to say about.
    - **Jack's own slot has its own register and never takes a generic
      opener.** At #1 the praise goes in the league's mouth, never his own;
      losing, it is first-person-plural with a ring reference. Never
      self-insult, never grovel. A suite check asserts the abuse lines can
      never land on his own team.
    - **The cum bowl** (consolation bracket) has its own lexicon, gated to
      **week 8+**, 2-4 a week, concentrated in the bottom third and on the
      cummish.
    - ⚠️ **THIS IS A TEMPLATE ENGINE, NOT A LANGUAGE MODEL.** There is no LLM
      in this app and no backend to host one, so the voice lives in the
      templates themselves — written in-voice, with real facts dropped in.
      **Rewriting a template is how you change the writing; there is no prompt
      to tune.** Consequence: it cannot be funny about anything it has no
      input for. The spec's *blame one player* shape wants a
      benching/injury/trade event and `/season` carries none, so it only
      generates the weak generic form — **the first thing to improve if the
      backend ever serves a roster-event feed.**
    - **🚫 The carve-out is implemented, not just documented**: no slurs, no
      racial, ethnic or religious material, nothing about rape or the
      Holocaust. **The owner's own spec is explicit that the historical
      rankings contain these and that they must not be reproduced, while the
      crudeness, meanness and profanity stay** — so this is a scalpel, not a
      blanket. The ethnic nickname and the closer built on it are ABSENT from
      the tables, Wolff's owner card carries a no-religious-material flag, and
      nothing in the generator can assemble one. **A suite check sweeps
      thousands of generated lines against a banned-term list.** Do not add
      them back.
    - ⚠️ **The profanity toggle gates on the RENDERED TEXT, not on a per-part
      flag.** A flag has to be remembered on every new fragment and the second
      spec's rewrite proved it: the new tables only gated the cum-bowl lines,
      so the crude closers walked straight past a toggle that promised to turn
      them off. A regex over the output cannot be forgotten.
    - **Week-level rules need a week-level writer.** No shape more than 3x, at
      most one emoji, ~2-3 profane lines — none of which a per-team function
      could enforce, which is why `writeWeek` takes the whole league at once.
    - ⚠️ **Profanity is a RATE, not a ceiling.** Treated as a pure cap it was
      never spent: the shape cap fills from rank 1 downward, so by the time the
      pass reached the basement every spicy template's shape was exhausted —
      the register the spec puts at the BOTTOM of the table was being starved
      by the teams at the top. The budget is now allocated in a **first pass,
      lowest ranks first**, before the general pass runs. Killable entirely
      with the toggle (`powerlab:spice`).
    - **Two sentences in one entry may not cite the same fact** (`dedupeFacts`,
      tagging each sentence by the facts it mentions). The assembler could open
      on *"10 straight Ws at 132.5 PPG"* and then evidence with *"132.5 PPG and
      I didnt even feel like setting a lineup"*, or state the all-play record
      twice running — which reads as a machine instantly.
    - **Every part closes itself** (`endStop`). Several fragments carried no
      terminal mark and ran into the next sentence — *"…I hand out weekly
      jewels Prime time spot this week…"*. Joining is not the place to notice
      that.
    - **Callbacks quote the ACTUAL prior take** from `powerlab:pub`, or fall
      back to the prior RANK. A generic *"Said u were a fringe team last week"*
      was cut: it claims the owner wrote something they may never have written,
      and the spec is explicit that a callback references the real prior
      comment.
    - Seeded per team+week, so a repaint never reshuffles the writing;
      **🎲 rewrites one line, ✍️ rewrites the week.** An edited take is never
      overwritten — same rule as the ranking.
  - **Standalone**, so NOT part of the `APP_VERSION`/`?v=` ritual — but bump
    `power.css`/`power.js` `?v=` in `power.html` on changes (currently **v6**)
    and its `styles.css?v=` (now 208) if you change shared CSS it leans on.
  - Verified in headless Chromium — **86 checks** (79 + 7): the luck-detector
    ranking, preseason inventing nothing, reorder by ▲▼ and by picker with the
    "model had them Nth" marker, takes counted/capped/persisted across a
    reload, the share link round-tripping into a read-only view with no
    backend call and no edit controls, movement arrows against a published
    week, a new week rebuilding, all three degradation states, the junk hash,
    the Labs link navigating, and **both palettes at 390px and 1280px** with no
    overflow, nothing spilling the viewport and no console errors.
  - **🖼️ Four things only a RENDER could have caught (same version).** The
    owner asked to see the shared view before trusting it, and screenshotting
    it at 390px in both palettes found what 79 green assertions had not:
    a raw ISO date (`2026-09-07`) reading like a database field; *"Someone
    shared their power rankings"* — useless in a twelve-person league, so
    there is now a **byline**; a bare `—` under every unmoved rank, which
    reads as a glitch rather than as "held" (**the v196 stray-dash lesson,
    exactly**) so only real movement renders now; and `CC CC` where the
    manager label repeated the team name. The top three also got weight,
    because the #1 spot is the headline of a power ranking.
    - ⚠️ **And the screenshot itself was wrong in a way worth remembering: the
      Onyx shot came out IDENTICAL to Champagne.** The palette was set on the
      editor's browser context but the shared link opens in a *fresh* one, so
      it fell through to the OS preference. The suite had only ever checked
      palettes against `#pr-rank`, never `#pr-shared` — **so the read-only view
      had never actually been seen in dark at all.** A passing colour assertion
      on one screen says nothing about another.
    - ⚠️ **The general lesson, and it is the v206 one from the other side:** a
      suite asserts what you thought to ask. Every one of these four was
      *visible* and none was *assertable* without knowing to look. Render a new
      surface and look at it before believing the checkmarks.
  - **🖼️ And a one-pager, because a league posts a picture (same version).**
    The owner: *"if we had one version like that and one where it fit on one
    page to download and save, what would the one pager look like."* Built as
    a canvas-drawn PNG rather than a print view — see Files for the mechanics
    and the save-path order.
    - **Two more things only the render caught**, and the first is the same
      class of bug as the stray dash: **the footer's method note and its
      attribution overprinted each other** — two `fillText` calls, one left,
      one right, and no measurement between them. Canvas has no layout engine,
      so nothing was going to catch that but looking. It measures now and drops
      the mark to its own line when they would collide.
    - And every take was truncated to one line, which cut the actual jokes off
      (*"The schedule has been a…"*). Rows now measure and wrap to two lines
      and the canvas height is computed from the result, so nothing is clipped.
      A movement arrow was also anchored to the row's BOTTOM, so on a two-line
      row it drifted away from the number it belongs to; it rides under its own
      numeral now.
    - Verified with **pixel assertions**, which is the only honest way to test
      a canvas: the bottom and right edge strips must be untouched background
      (nothing ran off), the height must grow when takes are added (the wrap
      really reflows), the footer's two strings must fit, a preseason payload
      with no records still draws, and the background pixel must differ between
      Champagne and Onyx — proving it reads the live palette rather than a
      hardcoded look.
  - **⛑️ Team helmets (same version).** The owner: *"improve the visuals if
    possible. Create a helmet and logo based on the team name."* Each team now
    has a generated profile helmet — colour kit, crown stripe and monogram off
    a hash of its name — on the one-pager and on both web views. See Files for
    the mechanics and for why it is generated rather than pulled from ESPN.
    - **It took four passes, and every fault was only visible in a render** —
      a contact sheet of all twelve, which is the right way to check a
      generated set. (1) The facemask was drawn under a shell reaching x=86,
      so the whole cage was buried and read as a blob. (2) The crown stripe
      hugged the outline at width 9 and read as a fat coloured rim. (3) The
      plain FNV hash clustered twelve similar-length names onto a handful of
      kits — **five near-identical greens** — fixed with a finalising
      avalanche. (4) The shell was 54 wide by 77 tall and looked like a shoe;
      a helmet needs to be about as wide as it is tall.
    - Then two layout faults the row render caught: two-digit ranks **collided
      with the crest** on the one-pager (10, 11, 12 all touching), fixed by
      narrowing the numeral rather than moving the column so the ranks keep a
      straight edge; and the crest as its own column squeezed the shared
      view's takes to four or five lines, so it went inline.
  - **✍️ Pre-written takes in the owner's voice (same version).** The owner
    supplied their own analysed style spec — *"pre write everything each week
    so I can come in and edit"* — and it is now implemented as a template
    engine. See Files for the mechanics, the carve-out and the limits.
    - **Reading the output is the only way to test writing**, so a harness
      prints three whole weeks. It found what assertions never would: **two
      identical lines side by side** (the shape cap cannot catch a repeated
      TEMPLATE, since two uses of one template are the same shape — a used-set
      fixes it); a **fabricated callback** claiming the owner had written
      something they hadn't; *"winners of 2"*, which is not how anyone says
      it; and a **4-0 team drawing "is there a floor here???"**, a line
      arguing with its own numbers.
    - ⚠️ **And the fixture was lying.** It generated nine weeks of scores
      against a fixed four-win record, so the generator was handed *"8 straight
      Ls"* for a 3-1 team. Every guard looked broken when the DATA was
      incoherent. **A fixture for a generator must be internally consistent or
      it tests nothing** — outcomes now drive the record.
    - **One real bug found by a failing assertion**, and it was mine: wrapping
      the character counter to make room for the 🎲 button meant
      `.pr-count span` matched the WRAPPER, so the first keystroke overwrote
      "22/240" with "22" — the suffix destroyed itself. A structural selector
      broke the moment the structure changed; it targets `.pr-cnum` now.
    - Take boxes **auto-grow**: at 390px a 15-word draft clipped inside a
      fixed two-row box, and you cannot edit what you cannot see.
  - **✍️ The voice engine rebuilt to the owner's fuller spec (same version).**
    They supplied a complete generator system prompt — owner cards with real
    names and running bits, meta-commentary as the signature move, the cum-bowl
    lexicon, Jack's own slot as a separate register, and a **25-45 word /
    3-4 sentence** default in place of the earlier 6-25. That is a rewrite of
    the engine, not a tweak. See Files for the mechanics.
    - **Length ripples further than it looks.** `MAX_COMMENT` was 240 and a
      45-word entry is ~260 chars, so the cap would have truncated the spec's
      own default; the one-pager wrapped to 2 lines and clipped most entries —
      the exact fault the 2-line wrap had been added to fix one version
      earlier. Both raised (420 chars, 4 lines).
    - **Reading three whole weeks caught four faults no assertion would have:**
      fragments with no terminal punctuation running into the next sentence;
      two sentences citing the SAME fact (*"10 straight Ws at 132.5 PPG. 132.5
      PPG and I didnt…"*); *"Huge matchup with Gotch's next opponent"*, which
      named the team's own owner as its opponent; and Jack's slot taking a
      generic opener when the whole point of the card is a separate register.
    - ⚠️ **A python edit script asserted mid-way and never wrote the file, so
      every one-pager change silently did not happen** — and the suite stayed
      green, because it had no assertion about wrap width. The RENDER is what
      exposed it. **A batch edit that validates at the end is all-or-nothing;
      check the file, not the exit code.**
  - ⚠️ **Test-harness note, the SIXTH time:** `.pr-week` is uppercased by CSS
    and `innerText` reflects `text-transform`, so two assertions on the week
    label failed against perfectly correct markup. Assert headings
    case-insensitively. Two more failures were also the test's fault, not the
    code's: an emoji is **2 UTF-16 units** so `'…🔥…'.length` is 22 not 21
    (the counter and `maxlength` agree with each other, which is what matters),
    and a suite that deliberately serves a 500 gets a browser
    *"Failed to load resource"* console line that is the network failing on
    purpose, not the app erroring. **All five initial failures were the test.**

- **🚨 The Labs mock draft has been on a dead host since v134 (v208)** — found
  while wiring the new lab's API resolution. `draft.js` had
  `DRAFT_API = 'https://sports-hub-production.up.railway.app'` — the **Railway**
  URL, whose trial expired in v134 and which this file has documented as dead
  ever since. So `/api/draft/prospects` has failed on every single load for ~70
  versions and the sim has quietly been running on its bundled **SAMPLE** board,
  never the real draft class or the real round-1 order.
  - **Nothing looked broken, which is exactly why it survived:** the fallback
    did its job and the setup note honestly said `sample`. A silent, correct
    degradation path hides the outage it is degrading from.
  - Now uses the same resolution `app.js` and `power.js` do — the
    `sportshub:api` localStorage override, then the Render URL. **On-device
    check: open the draft sim and look at the setup note — it should now say
    the real class is live rather than `sample`.**
  - ⚠️ **The general shape, worth a grep when a host moves:** a hardcoded base
    URL in a standalone page is invisible to a change made in `app.js`. All
    three pages that call a backend now resolve it the same way.

- **🚨 The Fantasy tab started loading when you TAPPED it, not when the app
  opened (v207)** — the owner: *"Takes a long time for the Fantasy page to
  load — is it set up so that when I open the app it starts loading that
  information, or doesn't start loading until I click the Fantasy button?"*
  The second one. Nothing fantasy-side was fetched until the tab was pressed,
  so the entire chain began at the moment the owner was already looking at it.
  - **The chain, and why it was as slow as it felt.** `/api/health` (which the
    football branch needs before it knows which view to render) → the roster →
    then **matchup, standings, freeagents, opponent and season one at a time**,
    each `await`ed before the next was even requested. Six serial round trips
    behind a seventh, all starting from zero on the tap. On a **cold Render
    container** (~30-60s, and it sleeps after 15 min idle, so essentially every
    launch) the health check alone could outlast the owner's patience.
  - **Fixed in two places, and the pair is the point** — one moves the wait
    earlier, the other makes it shorter:
    1. **`warmFantasy()` at boot**, beside v200's `wakeBettingFeeds()` and for
       the same reason: overlap the cold start with the app's own load instead
       of starting it fresh when something finally needs it. Fire-and-forget —
       paints nothing, blocks nothing, never awaited. v198 cached the CONFIG on
       the device so the right view paints at once; this caches nothing new, it
       just starts the data moving ~a full app-load earlier.
       - ⚠️ **Gated on `cachedCfg()`**, so a device that has never had a league
         configured doesn't pull a roster it will never show. On a first-ever
         launch the health check alone still runs, which both caches the answer
         and means the tab's own check is already resolved when it opens.
    2. **The five secondary calls fan out** (`Promise.all`) instead of running
       serially. Measured on the harness at 300ms/call: **301ms instead of
       ~1500ms.** Each still degrades on its own — a `soft()` wrapper resolves
       to `null` rather than rejecting, so one dead endpoint can't take the
       sync down, exactly as the per-call `try/catch` it replaces did.
  - **🚨 The roster call is still awaited ALONE, deliberately, and this is the
    subtle part.** Every fantasy endpoint reads the backend's cached League
    object, and **`_build_league` is a plain `lru_cache` with no lock**
    (`server/main.py`). FastAPI runs those sync handlers in a threadpool, so
    six requests arriving together on a cold cache would each build their own
    League and hit **ESPN six times** — slower than the serial version it
    replaced, and six logins against ESPN for one page. One call warms the
    cache; the other five then hit it warm, in parallel. **Anything new that
    fans out over these endpoints must keep that shape.**
  - **In-flight dedupe on `syncFromLeague`** (`syncInFlight`), the same fix
    `reportInFlight` got in v200 and necessary for the same reason: the boot
    warm and a tab tap can now overlap, and two concurrent syncs would be two
    full sets of ESPN pulls with the loser's work thrown away. Sharing the
    promise makes the boot pass's wait the tab's wait, so tapping Fantasy
    mid-warm costs nothing extra. A **forced** refresh never joins an in-flight
    ordinary sync — bypassing both cache layers is the entire point of the
    button.
  - **Nothing about what is fetched changed**, only when and in what order, so
    no view, no stored roster and no record is affected.
  - Verified in headless Chromium at 390px with ESPN and the backend stubbed —
    **27 checks** across five contexts: the roster and all five secondary calls
    firing at boot with the Fantasy tab never opened (their starts **1ms**
    apart, all done in **301ms**, and every one of them waiting for the roster
    to land first); tapping Fantasy mid-warm fetching the roster and matchup
    **exactly once** each and still painting the live view; opening the tab
    after the warm finished making **zero** further fantasy requests; the
    🔄 Refresh button still clearing the backend cache, cache-busting and
    genuinely re-pulling; and a device with no remembered league pulling no
    roster at all. No console errors in any of them.

- **🚨 `pred.notes` was dead output — the model wrote its own explanation and
  threw it away (v206)** — the owner asked *"how do I do the fpi check"*, and
  the honest answer was that they couldn't: v205's `🎓 Rating:` line, which says
  whether ESPN FPI or the conference-tier fallback priced a college game, went
  into `pred.notes`, and **nothing in the app rendered that array**. Verified by
  grep — `\.notes` had exactly ONE reference in the whole file, the one that
  builds it.
  - **It had been dead for a long time and took real content with it.** The
    array carries the starting-pitcher line (`SP: … 3.20 ERA, 1.10 WHIP …`), the
    `SP form (L3)` comparison, `Team OPS`, the NFL/CFB QB leader line, v145's
    **"Early season — blended with last season (damped)"** honesty note and
    v160's **"Sharp money: N% of dollars vs M% of bets on X"** line. This file
    documents several of those as user-visible; they were not. The v179 rewrite
    of the pick head (`aiPickHead`) replaced the block that had been printing
    them and nothing noticed, because an unrendered array throws no error.
  - **Now rendered in `aiFactors`** — the "Why — Factor Breakdown" section of
    the game modal, which is the section that exists to explain the number.
    `esc()`d, one `.ai-why` line each.
  - ⚠️ **The section is COLLAPSED by default** (`md-section-title` without
    `acc-open`), so the note is one tap in, not on the card face. That is the
    right home for an explanation and it is where to look for the FPI answer;
    it also means a card-face check will never show it.
  - ⚠️ **The general shape, and it is worth grepping for: a value that is
    computed, returned, and never read is invisible to every test that checks
    behaviour.** Nothing was broken, no error was thrown, and the changelog went
    on describing a note the app had stopped printing. When a version entry
    claims something is user-visible, the assertion should be that a user can
    SEE it, not that the string was built.
  - **How to read the FPI answer on device:** open any 🎓 CFB game → **Why —
    Factor Breakdown** → the first line. `🎓 Rating: ESPN FPI` means the probe
    over `CFB_FPI_URLS` answered and the ratings are opponent-adjusted;
    `conference tier + own margin` means it did not and the v205 fallback is
    live. **A second tell: tier mode prints P4 / G5 / FCS beside each team and
    FPI mode does not.** If it reads tier through October, the raw-`pdpg`
    limitation stands (the tier prior contributes nothing once both sides are
    P4) and an opponent-adjusted SRS is the next real build.
  - Verified in headless Chromium — **15 checks**: the note rendering in the
    modal in tier mode with its P4/FCS labels, swapping to `ESPN FPI` when the
    probe answers (and dropping the tier labels), the closing explainer
    surviving, NFL untouched, and no console errors in either mode.
  - ⚠️ **Test-harness note, the FIFTH time:** `.md-section-title` is uppercased
    by CSS and `innerText` reflects `text-transform` — and because the section
    is collapsed, `innerText` does not contain its body at all. Assert the note
    against `innerHTML`, and any heading case-insensitively.

- **🎓 CFB team rating, and the margin becomes primary (v205)** — the second
  half of the approved model pass. The owner's ask was *"a conference power
  ranking for small schools vs big schools"*; the export said why: **all 19
  CFB spread picks were the underdog** and the model priced *Tennessee by 5
  over Furman* (FCS). Two models reviewed the plan — Opus 5 proposed
  ratings + fixing the 33.9-point ceiling; Fable 5.1 re-tested and changed
  it in three places, which is what shipped:
  - **The ceiling was NOT the cause.** Inside the ceiling the model went 3-8;
    beyond it 3-5. On games it could price freely it under-projected the
    favourite by **11.8 points** (`ECU @ ALA` book 28.5, model 5.0). The model
    has no input that separates a 9-3 built against FCS opponents from an 8-4
    built in the SEC; in week 1 the prior-season blend is all it has. So the
    rating is the whole fix, and the ceiling is a downstream consequence.
  - **It's a TEAM rating, not a conference one.** `MIA @ STAN` (both ACC) lost
    too — a conference tier cannot separate Miami from Stanford. Conference is
    the *prior* for a team with no data; the team's own scoring margin does
    the rest.
  - **Margin is PRIMARY for CFB, probability is derived.** `margin = R_home −
    R_away + CFB_HFA (3) + form + sharp`, then `pHome = Φ(margin / PD_SD.cfb)`
    (`normCdf`, the forward direction of `invNorm`). The reverse of
    `projMarginFor` — unbounded, so the **33.9 ceiling no longer exists for
    CFB** (`marginSat` is always false in rating mode) and `MODEL_SHRINK` never
    touches the margin. The moneyline, spread and breakdown all come off ONE
    number (the v164 rule, kept); the breakdown is rebuilt in **points**
    (`Team rating · Home field · Recent form · Sharp money`) with `z` set to
    the logit that produces `pHome` so attribution still adds up, and
    `sharp.pts` still records. **NFL is untouched** — it stays on the log-odds
    path (its spreads never reached the ceiling).
  - **Rating source, in order:** (1) **ESPN FPI** via `cfbFpi()` — a probe over
    `CFB_FPI_URLS`, parsed generically (any object with a team id and a stat
    named FPI), accepted only when ≥50 teams parse; ⚠️ **the URLs are guesses
    — unverified from the sandbox.** The card note says which source is live
    (`🎓 Rating: ESPN FPI` / `conference tier + own margin`). (2) **Conference
    tier + own margin**: `cfbConfMap()` = ONE CFB standings pull (`level=3`,
    cached 6h; `normStandings` rows now carry the team `id`) → conference
    name → `cfbTierFromName` regex (SEC/B1G/ACC/Big 12 + Notre Dame = P4; any
    other FBS conference = G5; **absent from FBS standings = FCS**). `teamObj`
    also keeps `conf` (ESPN's `conferenceId`) for later use. Rating =
    `CFB_TIER_PTS[tier]` (P4 +12 · G5 0 · FCS −12) + `CFB_MARGIN_K` × the
    team's `pdpg` (0.6 FBS · **0.3 FCS**, because an FCS margin was earned
    against FCS competition).
    - ⚠️ **"Absent = FCS" fires only when the standings map actually loaded**
      (`cm.ok`); with the feed down every team would otherwise read as FCS.
      Verified: feed 500 → both sides G5, still prices from own margins.
  - **⚠️ THE CONSTANTS ARE MATCHED TO THE MARKET, NOT FITTED TO RESULTS.** Tier
    gaps were set so the margin lands near the book on the owner's 19 games by
    matchup type (P4–FCS 44.7 n=5 · P4–G5 33.1 n=11 · P4–P4 17.5 n=2). That
    makes a cupcake price like a cupcake; whether the model beats the number
    is what the ATS record will say. **Refit from `sportshub:marginbias` (the
    v204 instrument) at the 1 Oct read. Never refit on the ATS picks this
    produces.** `CFB_SHARP_PTS` (3/unit) and `CFB_FORM_K` (0.25) are guesses.
  - **Measured on fixtures:** `TNST @ UGA` book 46.5 → model **42.6** (was 5);
    `ECU @ ALA` book 28.5 → **31.2**, and the spread read takes the
    **favourite** (was the dog, every time); `MIA @ STAN` → Miami by 14 on the
    road; the v204 instrument's errors fell from **23–41 to 3–10 points**.
  - **Fixed in passing:** `atsCard` printed *"model projects STAN by −14"* — a
    negative "by". It names the side the number favours now (*"MIA by 14"*).
    v205 produces away-favoured margins far more often, so this would have
    been on every P4 road favourite.
  - Verified in headless Chromium — **39 checks** across five contexts: tier
    mode (tiers, margins, ceiling gone, pHome past the old clamp, favourite
    side taken, NFL untouched, instrument errors small), FPI mode (source
    swaps, values used, note), standings-down guard, sharp money moving the
    margin by exactly `sharpPts` and clamped, and the AI tab in both palettes.
    v204's 22 and the prior suites still pass.
  - ⚠️ **Test-fixture note, and it cost a false diagnosis:** `teamProfile`
    reads `score.value`/`score.displayValue` — an OBJECT, ESPN's schedule
    shape — and silently drops a game whose score is a string. Both the v204
    and first v205 fixtures sent strings, so every profile was **null** and
    the tier prior alone produced the margins (27, not 42.6). A schedule
    fixture must use `score: {value, displayValue}`. Also: with the rating
    working the model *agrees* with the book on cupcakes, so they are folded
    passes — assert the rating on the SPREAD card ("model +42.6"), not on a
    moneyline card that no longer exists for that game.

- **📏 Measure before fitting: the spread-side instrument, ERA shrinkage, and a
  sanity bar on totals (v204)** — the first half of the model-improvement pass
  the owner approved after reviewing their full export (the second half, the
  CFB team rating, is v205). Nothing here changes which side the model picks
  on a moneyline. **Two models reviewed the plan** — Opus 5 wrote it, then
  Fable 5.1 was switched in for an independent read and changed three things
  (below). Both agreed on this version's contents.
  - **🚨 `pm` was a threshold-truncated sample, the exact bug v171 fixed for
    totals.** The model's projected margin was stored ONLY on graded ATS picks,
    and a pick only exists once |edge| already cleared `ATS_EDGE_MIN` — so the
    −11.8-point CFB under-projection measured in v203 was read off 11 picks
    the threshold had already selected. **`recordMarginBias`** now samples
    EVERY priced NFL/CFB game (`sportshub:marginbias`, one row per game,
    scheduled only, 30-day purge), mirroring `recordTotalBias`. Stored
    home-oriented (`x = projMargin + spread`, identical to `atsRead.edge`) with
    the spread beside it, so `marginBiasStats()` can orient to the FAVOURITE at
    read time: **negative = the model makes favourites smaller than the book
    does**, whichever side that is. It also reports how often the model's
    number sat on the DOG side — the 19-of-19 signature as a live percentage.
    Surfaced in the Report Card's ATS section per sport; the old picks-only
    row is relabelled "graded picks only", as the totals row was in v171.
    **This is the number v205 is fitted against. Do not fit the rating to the
    picks-only figure.**
  - **🚨 A 17.3-run MLB total against a line of 7 was tagged a best bet.** The
    tier ladder read a blown starter ERA as conviction. Two fixes, both guards:
    - **`shrinkERA`** — each probable's ERA is shrunk toward `MLB_SP_ERA` by
      innings pitched (`SP_ERA_PRIOR_IP` = 60, ≈ ten starts), with W+L × 6 as
      the proxy when the feed carries no IP and the anchor alone when it
      carries nothing. Applied to BOTH the starter factor and the total nudge;
      the raw ERA stays in the note so the card still shows what ESPN says.
      Measured: 13.50 on 12 IP → **5.83**; 2.80 on 180 IP → 3.18.
    - **`TOT_MAX_DIFF`** (mlb 4 · nfl 14 · cfb 21 · nba 20, ~3× the recording
      floor) — past it a total is **broken, not bold**: `totalRead` carries
      `broken`, never qualifies, `buildBoard` refuses to tier it, and the card
      says "data hole, not a play". `recordTotalBias` still records it (it IS
      what the model said) but flags `b:1`, and `totalBiasStats` excludes
      flagged rows from the mean while counting them — so one blown ERA can't
      masquerade as a 2-run systematic lean, and can't be hidden either.
  - ⚠️ **What the on-device shape may still change:** whether ESPN's MLB
    probables `statistics` array carries IP at all is unverified from the
    sandbox — the W+L proxy is the fallback for exactly that case.
  - Verified in headless Chromium — **22 checks**: the shrink unit (blown /
    ace / proxy / no-stats), a broken total refused and a sane one played, the
    flag surviving into storage and out of the mean, the instrument sampling
    all three priced CFB games exactly once with a negative favourite-oriented
    mean and 100% dog-side, an away-favourite game orienting correctly, a
    repaint not re-sampling, and the card rows rendering with no overflow or
    console errors. Prior suites (14 + 19 + 33 + 24 + 31) still pass.

- **🔍 Audit: two more places the display was misleading the same way, and a
  percentage on a sample of two (v203)** — the owner, after v202: *"Are there
  other spots where the display could be misleading like that?"* Yes — the same
  bug had two more instances, both of the *"an aggregate wearing a label bigger
  than itself"* shape rather than v202's biased-window shape.
  - **🚨 "By sport" was the MONEYLINE record wearing the league's name.** The
    row was `row(nm, det.sports[s])` — moneyline only — so CFB renders **"21-0
    (100%)"** while the identical games went 6-13 against the number. Byte for
    byte the lie v202 fixed in Recent results, one section up the same card.
    (The **Backtesting panel's** By-sport has shown all three markets since
    v164 — so the card contradicted itself, and the flattering one was the one
    without a market label.) It now reads **"ML 21-0 · spread 6-13 · totals
    2-5"**.
  - **🚨 The 📋 Finished section said "model 21-0"** on a CFB Saturday whose
    spreads went 0-3. `rows` already carries the `ats` and `tot` calls, so all
    three results were sitting right there and only the flattering one was
    reported. Header now reads **"ML 3-0 · spread 0-3"** and each row shows its
    spread/total mark (📐❌ / 🎯✅) beside the moneyline tick. Grading matches
    `commitRow` exactly, pushes included.
    - ⚠️ A market the model did NOT play is **omitted, never printed as 0-0** —
      a phantom record is the same lie pointing the other way.
  - **🚨 A percentage on a sample of two.** `pct()` printed `(100%)` for a 2-0
    record. The confidence buckets have said **"thin"** below 10 graded picks
    since v138; every other record on the card was still dressing noise as
    precision. One `THIN_N = 10` bar now, on every row the card prints.
  - **What was checked and is FINE, so the next audit doesn't redo it:** the
    ladder sections and Home's Board are capped *recommendation* lists sorted
    by conviction — the sort is the product, not a sample claim; the `Last 10`
    hero chip is a defined chronological window that relabels itself "Last N"
    when short; waiver/free-agent lists are rankings; the AI header line
    (`#ai-score`) already names all four markets; and the all-time headline's
    130 unlabelled legacy entries are already disclosed in the card.
  - ⚠️ **The rule this audit produced, worth applying to anything new: a number
    labelled with a NOUN must cover everything that noun covers.** "CFB" means
    CFB's three markets, not its best one. "Finished" means all of what
    finished. If a display can only carry one market, the label has to name
    that market — `ML 21-0`, never `21-0`.
  - Verified — **14 checks** against the owner's real export plus a synthetic
    slate reproducing the exact shape (favourite covers, so the model's
    moneyline sweeps while its spread picks lose): both headers naming every
    market, per-row spread marks, no phantom totals row, the thin tag replacing
    a small-n percentage, no overflow/clipping/console errors. Prior suites
    (31 + 24 + 33 + 19) still pass — 121 total.
  - ⚠️ **Test-harness notes, both cost a false failure:** `.lad-sec` is
    uppercased by CSS and `innerText` reflects `text-transform` (the v185 /
    v195 / v199 trap — **fourth** time), and `.rep-l`/`.rep-v` are separate
    flex spans so `innerText` concatenates them with **no space** ("CFBML
    24-0"). Also: a fixture built to make the model's spread pick lose must let
    the FAVOURITE cover — `atsCall` takes the dog on a big number, so a
    blowout that stays inside the spread makes the model *right*, not wrong.

- **🚨 Recent results was a highlight reel — the capped window was sorted by
  MARKET, not by game (v202)** — the owner, on a Report Card showing fifteen
  straight ✅: *"We've gotten every recent pick correct? Are u sure."* Every
  row was true. The window was not.
  - **The mechanism.** `recent.sort()` ordered by **date alone**, and
    `Array.prototype.sort` is **stable** — so within a date the order fell back
    to `localStorage` insertion order, which is **market-grouped**, because
    `commitRow` writes the moneyline first and the spread/total after. With a
    15-row cap and 21 CFB games on one Saturday, the window filled with **13
    consecutive moneylines** and pushed every spread and total off the bottom.
    Not one row was wrong; the *sample* was, and it was biased toward the one
    market the model happens to sweep.
  - **Measured against the owner's real export, which reproduces the
    screenshot exactly:** CFB **moneyline 21-0**, **against the spread 6-13
    (32%)**, **totals 2-5**. The old window showed **15 wins, 0 losses**. It
    now shows **8-7** over the same record.
  - **Fixed by sorting date → game → market**, so all three markets of one
    game sit together (moneyline, spread, total). That is what makes a capped
    list an honest sample: you see that Georgia *won*, *failed to cover* and
    went *under*, instead of fifteen moneylines in a row. `tallyDetails` now
    keeps the tally KEY (`Object.entries`, copied — never mutated) because the
    `:t`/`:s` suffix is what identifies the game and the market.
  - **🚨 And 21-0 is not the achievement it looks like, so the card says so.**
    It is 21-0 *because of the Top-25 gate*: in week 1 a ranked team is playing
    an FCS opponent, and picking Georgia over Tennessee State is not skill —
    the same games went 6-13 against the number. Each league's rows now carry
    its three market records above them (**"Moneyline 21-0 · spread 6-13 ·
    totals 2-5"**), and a clean moneyline sweep of 5+ adds: *"a clean moneyline
    sweep usually means big favourites, not a hot model; the spread row is the
    one that pays."*
  - ⚠️ **The general shape, and it is the most dangerous class of bug in this
    app: every individual number was correct and the display still lied.** A
    capped list is a SAMPLE, and a sample is only honest if what fills it is
    independent of the outcome. Ordering by market is not — it correlates
    directly with win rate. **Any future capped list must sort on something
    uncorrelated with the thing being measured.**
  - ⚠️ **A stable sort is not a neutral one.** Leaving ties to fall back on
    insertion order means the storage layer silently decides what the user
    sees. If a list is capped, the tiebreak has to be deliberate.
  - Verified against the owner's actual 47-entry CFB export — **19 checks**:
    the window no longer all-wins, each game's markets adjacent, no pending
    rows, the three market records rendering, the sweep caveat present, and
    both palettes at 390px and 1280px with no overflow, no clipped rows,
    nothing spilling the card and no console errors. The v200/v201 suites
    (31 + 24 + 33) still pass.

- **📋 Recent picks is results only, and it follows the league you're in
  (v201)** — the owner: *"On recent picks I don't want to see games that are
  scheduled and not finished. Recent picks should be completed games and sorted
  by whatever league I'm inside for ai picks."* Both halves shipped.
  - **The ⏳ rows moved back to 📥 Logged, awaiting results.** v186 had put them
    at the top of Recent picks; the reasoning was right (a list of only
    finished games is days stale in football) but the placement was wrong.
    "What has the model gone ?-?" and "did you store tonight's games" are two
    questions, and one list answering both answered neither cleanly.
  - ⚠️ **They were MOVED, not deleted, and that distinction matters.** v185
    added the named ⏳ list precisely because *"22 picks"* is not the same
    reassurance as *"SJSU @ USC · USC Trojans 90%"*. Simply dropping them from
    Recent picks would have taken the named games out of the card entirely and
    regressed the v185 fix, leaving the 📥 section as bare counts again. The
    📥 section now carries the 8 newest, named, where a game that hasn't
    finished actually belongs. Heading renamed to **Recent results** and the
    "⏳ = not graded yet" legend dropped, since nothing there is pending.
  - **Sorted by league, NOT filtered to it — deliberately.** `reportCard(det,
    sport)` now takes `state.aiSport`: the current league's results lead, the
    rest follow under an "Other leagues" divider. A hard filter would render
    the section **empty on the NFL chip today**, because every NFL pick in the
    record is still pending — and v186's lesson is that a missing row reads as
    "not tracked" rather than "nothing has finished yet". So a league with
    nothing graded says which of the two it is: *"No finished 🏈 NFL games in
    the record yet — 5 logged and waiting on final scores (see 📥 above)."*
  - ⚠️ **SUPERSEDED in v213 for the SPORT view only.** `tallyDetails(sport)`
    now really does filter, because a league has its own Record sub-tab where
    an all-league list would be wrong. The reasoning above still governs the
    🌐 **Overview** Record, which shows every league — and the empty-league
    sentence it introduced is still what a filtered view prints when that
    league has nothing graded.
  - ⚠️ **`tallyDetails` had to keep a DEEPER pool** (15 → 60). It sliced to 15
    by date before the card ever saw it, so a league with a few older results
    could be sorted to the front of a list it had already been cut out of. The
    card still shows 15; the pool is what the sort runs over.
  - Verified in headless Chromium — **33 checks**: no ⏳ row anywhere under
    Recent results while they still render under 📥; the same seeded record
    re-sorting when the chip changes (MLB leads on MLB, CFB leads on CFB);
    the owner's real NFL state (5 pending, 0 graded) showing the honest
    empty-league line while other leagues' results still render; the pending
    games still NAMED; and both palettes at 390px and 1280px with no overflow,
    no clipped rows, nothing spilling the card and no console errors. The v200
    suites (31 + 24) still pass — 88 total.
  - ⚠️ **Test-harness note:** `state` is a module-level `const`, so it is **not
    on `window`** — a test that sets `window.state.aiSport` silently does
    nothing and every case runs on the boot default. Drive the real sport chip
    instead. One assertion passed for the wrong reason before this was caught.
    (`showTab` IS global — it's a top-level `function` declaration. Same trap as
    the v178 `projMarginFor` note.)

- **🚨 The sharp-money record was never going to build — an 8-second leash
  against a 30-60 second cold start (v200)** — the owner, on a Report Card
  showing 6 graded sharp picks beside a 400+ pick record: *"Why is sharp money
  not tracking results? That record should be built up for the ai model now?"*
  It should have been, and it could not have been.
  - **The mechanism, and it is a whole class of bug.** Every `SHARP_WAIT` value
    is a **display budget** — something is on screen waiting for the model, so
    v157's rule says the backend's cold start must never become the render
    time. `recordSlate` borrowed one (`picks`, 8s). But recordSlate paints
    nothing: it is a detached background pass with no pixel and no render
    behind it, so it was paying a cost it did not owe — and **8s cannot beat a
    Render free-tier wake-up of 30-60s**. The backend sleeps after 15 min idle
    and the owner opens the app once a day, so on essentially every launch the
    entire day's slate, across every sport, was logged within a few seconds of
    boot with the splits feed still booting.
  - **And `recordPick` is first-write-wins** (`if (p[id]) return`), so those
    picks could never gain the read later no matter how warm the backend got
    afterwards. v184 made the recorder log EVERY posted game, which multiplied
    the problem: the dominant writer of the record was also the earliest and
    the blindest. 6 of 400+ is what that arithmetic produces.
  - **Fixed in two phases, because one leash cannot do both jobs.** Pass 1
    still logs at 8s — *a pick that is never written is worse than a pick
    written without its sharp read*, and a session can easily end before the
    container is up. Pass 2 fires only when pass 1 went in blind: it waits the
    full `SHARP_WAIT.record` (45s) window and, if the splits feed then answers,
    re-runs the model and **upgrades the entry in place** (`meta.up`).
    - ⚠️ **The upgrade is allowed ONLY while the pick is pregame/live and
      ungraded**, and only ever upward — an entry that already carries a live
      read is never overwritten by one that doesn't. So this is a forecast
      being updated with information that arrived *before kickoff*, never a
      finished game being re-predicted (the v138 look-ahead rule).
  - **The backend now starts waking at boot** (`wakeBettingFeeds`), so the cold
    start runs in parallel with the app's own load instead of beginning the
    first time something needs it.
  - **In-flight dedupe** (`reportInFlight`). `fetchJSON` caches a RESULT, not
    an in-flight promise, so while a container was waking every caller for the
    same sport opened its own 45s request — Home's board race, the recorder,
    the modal, the slate strips — and the one that finally answered only filled
    the cache for whoever asked next. Measured: 4 requests → **1 per sport**.
  - **🚨 The card could not answer the question, which is why it had to be
    asked.** A pick with no `sh` meant either "the money was balanced" or "the
    feed never answered", and those are opposite facts. New **`sr`** flag =
    the splits feed was READABLE when this pick was made, regardless of whether
    that game cleared the 7-point deadband. The Report Card now carries a
    **"Splits feed live at pick time — N of M"** row on both the graded record
    and the pending queue (the queue is the fast read: it says whether the
    factor is reaching the recorder *today*, days before anything grades), and
    a persistent 0 now says in the card that the factor is **dead weight, not
    unproven**.
  - ⚠️ **`sr` is absent when the backend answered but VSiN could not be
    scraped** — reaching the backend is not coverage; reading the splits is.
  - ⚠️ **Read this before the next sharp-money calibration:** the sample
    changes composition at v200, exactly like v184. Everything before it is 6
    picks that happened to catch a warm backend; everything after is the real
    rate. **Split by date at the v200 ship** and do not pool them.
  - Verified in headless Chromium with ESPN and the backend stubbed — **55
    checks**: the owner's exact case reproduced (a 20s cold start) showing the
    slate safely logged at 8s and honestly blind, then upgraded with a real
    `sh` once the feed woke; a game inside the 7-pt deadband correctly getting
    `sr` but no `sh`; one request per sport instead of four; a warm backend
    unchanged (gp/tr/ATS spread all still written); a scrape-down backend
    setting neither flag; a dead backend still logging every pick and still
    painting Home; `sr` surviving deferred grading into the tally; and the card
    rows in **both palettes at 390px and 1280px** with no overflow, no clipped
    rows, nothing spilling the card and no console errors.
  - ⚠️ **Test-fixture note, the v170 trap again:** today is 6 Sep 2026 and NFL
    kickoff is 10 Sep, so **any past-dated NFL fixture sits inside
    `clearNflPreseason`'s purge window and deletes itself at boot**. Two suites
    failed against perfectly correct code before the seeds moved to MLB. A
    graded-NFL fixture is impossible before kickoff — use MLB.

- **🚦 AI Picks opens on a league that actually has games (v199)** — the owner:
  *"When u click ai picks it should to to any league that has games that day or
  games most recent."* The tab opened on `sortedSports({teamOnly:true})[0]` —
  the first in-season sport in `BASE_ORDER` — and then said **"No games today
  for this sport."** In early September that was EVERY visit: the NFL is in
  season by `SEASON_MONTHS` from August, but the 2026 season doesn't kick off
  until **10 Sep**, so the tab landed on an empty NFL board while MLB and CFB
  had full slates one chip away. The model had plenty to say; the tab wasn't
  looking at it.
  - ⚠️ **SUPERSEDED in v215 — the routing described in this entry is GONE.**
    The tab opens on 🌐 **Overview** instead, which answers the same problem
    better: it prices every in-season league at once rather than guessing which
    one the owner meant. `aiRoute` is now `aiSweep` — it fills `state.aiSlates`
    (the Overview strip and the empty-state chips still read those counts) and
    selects nothing, and the day-by-day lookback below runs only from the
    on-tap 📅 button. The **read-only look-back rule** and the **empty-state
    dead-end rule** in this entry are both still live and still correct.
  - **`aiRoute()`** sweeps today's slates across every in-season team sport
    before the first render and selects one that has games — preferring a
    league with something **still to play** over one whose day is already
    final, then season order (so football leads once football is on).
  - **Nothing on anywhere → the most recent slate**, walked back day by day up
    to `AI_LOOKBACK_DAYS` (7). The header stops saying "Today" and names the
    date instead (`#ai-head`, `aiDateLabel`).
  - **🚨 A look-back slate is READ-ONLY, and this is the part that matters.**
    Every game on it is already final, so freshly predicting one and grading it
    is **look-ahead** — the v138 lesson: `teamProfile` cuts at `g.date`, but
    the season-stat feeds it leans on cannot be rewound. `commitRow` therefore
    took an `opts.record` flag; with `record:false` it renders the read and its
    ✅/❌ and writes **nothing** — no `recordResult`, no `recordPick`, no totals
    or ATS row. The banner on the slate says so in the app, not just here.
    Verified by asserting `sportshub:aitally` and `sportshub:pending` are both
    **empty** after a look-back render. Today's finals still grade inline
    exactly as before.
  - **It never fights an explicit choice.** Tapping a sport chip sets
    `state.aiPinned` and routing sits out until the next launch — so tapping
    NFL on an empty day shows the empty state, not a redirect. The slate sweep
    still runs while pinned, because the empty state uses those counts.
    (⚠️ `state.aiPinned` was **removed in v215** along with the routing: with
    nothing choosing a league there is nothing for a tap to fight. A chip tap
    now holds until you leave the tab — see v215/v216.)
  - **The empty state stopped being a dead end.** It names the league ("No NFL
    games today"), then offers the leagues that DO have a slate with their game
    counts, plus a **📅 Last {league} slate** button. That button runs its
    lookback **on tap**, not on render — it is up to 7 scoreboard reads and
    almost no visit needs them.
  - **📋 Finished section (found while verifying, and it was a real hole).**
    The ladder is built entirely from `upcoming`, so a game that had already
    ended **fell off this tab completely** — which made the look-back slate
    render as a banner over nothing, and had been quietly hiding today's
    finished games all along. There is now a Finished section with the model's
    record for that slate: folded on today's board where the plays are the
    point, open on a look-back slate where the results ARE the point.
  - ⚠️ **Test-harness note, the v185/v195 lesson again:** `.lad-sec` is
    uppercased by CSS and Chromium's `innerText` reflects `text-transform`, so
    a case-sensitive assertion on the new heading failed against perfectly
    correct markup.
  - Verified in headless Chromium with ESPN stubbed — **44 checks**: the
    owner's exact case (empty NFL, MLB + CFB playing) routing off NFL; the
    look-back path with nothing written to the record; a pinned empty league
    keeping its chip and offering the jumps; a finals-only day still counting
    as today and still grading; plus both palettes at 390px and 1280px with no
    horizontal overflow, nothing spilling the AI column and no console errors.

- **🏈 Family Survivor League built (2 Sep 2026)** — ⚠️ **SUPERSEDED on
  3 Sep 2026: it MOVED to its own repo, `mcdermottj639/family-survivor`,
  and is no longer in this one.** It was a separate app under `survivor/`,
  no `APP_VERSION` bump, nothing in Sports-Hub touched. **Its history and its
  lessons went with it**, into that repo's own `CLAUDE.md`.

- **🚨 Fantasy opened on the DRAFT-PREP view for up to a minute, every launch
  (v198)** — the owner: *"why when I open the app and click fantasy it shows
  the draft prep first"*. `fanState.cfg` is **in-memory only**, so every cold
  start began not knowing whether a football league exists, and the football
  branch renders the prep view while it finds out. The answer comes from
  `/api/health` on Render's free tier — a **30-60s cold start** — so the owner
  sat on draft-board tools until it returned, then the view swapped under them.
  - Now cached on the device (`sportshub:cfg`, written by `leagueConfig`) and
    read synchronously by `cachedCfg()`, so the live view paints immediately.
    **The real check still runs**, and if it comes back saying the league is
    gone the view drops back to prep — the cache is an optimistic head start,
    not the source of truth.
  - The live branch also awaits `syncFromLeague`, which waits out the same cold
    start, so it now paints **"Loading your league… the free-tier backend takes
    ~30s after it has been idle"** instead of leaving the tab blank.
  - ⚠️ **The general shape:** any state that decides WHICH view renders must
    survive a reload, or the app spends every launch showing the wrong one
    while it re-derives something that changes once a year.

- **The group total still carried one player's name (v198)** — v197's
  "A.J. Brown +2" was better than "A.J. Brown" but still put a single player's
  name beside a number that was three players'. Multi-player rows now list
  every surname — **"Brown · Harrison · Sutton"**.
  - ⚠️ `surname()` must skip generational suffixes: the last token of "Marvin
    Harrison Jr." is **"Jr."**, which is what the first cut rendered. Verified
    against 8 cases incl. "Robert Griffin III" and "Amon-Ra St. Brown".

- **🚨 "ESPN is not projecting 30 points for AJ Brown" — correct, and it wasn't
  (v197)** — the owner read the This Week card as a per-player projection. It
  is a **position-group total**: `sumB()` sums every starter in the bucket, so
  WR `30.7` was Brown + Harrison + Sutton. But the row printed only the top
  player's NAME beside it, so it read as that one player's number. The
  single-player rows (QB, TE, K, DST) were honest, which is exactly why the
  stacked ones stood out as wrong.
  - Multi-player groups now read **"A.J. Brown +2"**, and the caption says each
    row is the combined projection for the group.
  - **The projections themselves were never in question and are league-correct.**
    espn-api reads **`appliedTotal`** (`football/player.py:56`) — ESPN's number
    AFTER your league's scoring config is applied, so half-PPR is already baked
    in by ESPN, not by us. `statSourceId` 0 = actual, 1 = projected. **The app
    never computes a fantasy point itself**; `NFL_SCORING` is display text only.
  - ⚠️ **One place that is NOT half-PPR:** `/api/fantasy/football/rankings`
    defaults to `scoring=PPR` (full), the closest rank type ESPN publishes.
    Preseason draft ranks only — nothing on the live page.
  - **Lesson: a number that aggregates must never be labelled with one member's
    name.** The label is what makes an aggregate readable or a lie.

- **📐 Football page — first on-device pass, and the bug the screenshots caught
  (v196)** — the owner opened v195 on their phone: *"Some formatting alignment
  errors to fix at first glance."* Three were alignment. One was not.
  - **🚨 The matchup read `0 | TOTAL | 0` above rows full of real projections,
    and called itself LIVE.** `meScore != null` was the test for "has this
    game started" — but **ESPN sends `0`, not `null`, for a matchup that hasn't
    kicked off**, so `fpts(0)` → `0`, which is not null, so the card took the
    live branch and printed a zero total. Now gated on `started` =
    *somebody has actually scored*; until then the projected totals are shown
    and the header says **PROJ**. ⚠️ **The general trap: an ESPN numeric field
    that is absent and one that is genuinely zero look identical through a
    `!= null` test.** Ask whether the EVENT happened, not whether the field
    exists.
  - **The collapse-all button was an 80×177px empty column.** `.ctl-row` is
    `align-items: stretch`, so `.sec-all` inherits the height of the whole
    wrapped chip block — fine when the chips fit one line, but the Fantasy tab
    now has **11 sections**, so on a phone they wrap to three rows and the
    button becomes a tall blank panel with a full-height divider beside it.
    Below 700px it now takes its own line under the chips with a top rule:
    measured **80×177 → 358×27**, and the whole row got shorter.
  - **The state label truncated to "LI…".** The matchup header was a
    `space-between` flex, so the middle cell got squeezed between two long team
    names. It is a `1fr auto 1fr` grid now — the four-character state label is
    never the thing that truncates; the team names are.
  - **The mirrored bars read as two stray dashes.** They mirrored around an
    invisible centre, and the JS emitted a width as a % of the FULL track while
    each side only owns half of it. Track widened 40→56px, a centre tick drawn,
    and the scale halved so the leader fills its half exactly. The opponent bar
    also moved `--tr`→`--mu2` so it reads as a mark rather than as track.
  - **Stat strip: 5 tiles wrapped 4+1**, and the orphan read as broken. Six
    tiles in a 3×2 grid (added **Proj wk**), 6-across above 700px.
  - Verified: **56 checks** in both palettes (the v195 suite plus five new
    alignment assertions — even tile rows, the button's height, the label not
    clipping, totals not reading 0-0, the bar meeting the centre line) and a
    dedicated **4-check pregame suite** reproducing the owner's exact state:
    matchup posted, both scores `0`, players carrying projections.
  - ⚠️ **Test-assertion note:** the tile-row check first failed against correct
    markup because `fbLuckHTML` also emits `.ffp-tile`, so the selector counted
    10 tiles across two different strips. Scope a layout assertion to the
    container you mean, not to a class that appears twice.

- **🏈 The Fantasy Football page rebuilt — and the three bugs that made it worth
  rebuilding (v195, backend `b14-football-boxplayer`)** — the owner, the day
  after their draft: *"I hate the look right now of our fantasy page… Fantasy
  baseball page had a lot more it seems but I want even more than that."* Four
  Sonnet subagents scoped it (metrics research, feature audit vs baseball,
  visual design). The look was the smaller half of the problem.
  - **🚨 The roster endpoint could NEVER have shown a point, all season.**
    `points`/`projected_points` exist ONLY on espn-api's **`BoxPlayer`**
    (`football/box_player.py:61-64`); a plain **`Player`** never assigns them —
    `football/player.py` sets only `total_points`/`avg_points` and the per-week
    `stats` dict. `Team._fetch_roster` builds `team.roster` from plain
    `Player`s (`team.py:54`), so `main.py`'s
    `getattr(p, "points", None)` returned `None` **permanently**, not just
    preseason. ⚠️ **This session initially told the owner the nulls were
    "expected, the season hasn't started" — that was WRONG**, and it is exactly
    the kind of claim to verify against library source before making.
    Downstream it meant: Start/Sit printed "✅ lineup optimal" having compared
    nothing, every Opponent Scouting bucket read `0` for the owner's side while
    the opponent's showed real numbers, and the win% meter could say **8%**
    directly under a card saying **"Leading"** (the verdict reads team-level
    `BoxScore` totals, which were never broken). Fixed with `_box_lineup()`:
    `roster()` now pulls the current week's lineup out of `league.box_scores()`
    and only falls back to `team.roster`. `player_dict` also gained `_wk_stat`
    (reads the latest scoring period out of `Player.stats` when the BoxPlayer
    attribute is absent) so the fallback path degrades to real numbers too.
  - **🚨 `nflBucket` counted 13 of the owner's 16 players as running backs.**
    It scanned a CONCATENATED string of `pos + lineupSlot + eligibleSlots`, and
    every WR's eligibility list contains **`"RB/WR"`** — so `\bRB\b` matched
    inside it and won, before the `WR` test ever ran. Measured on the owner's
    real payload: A.J. Brown, Marvin Harrison Jr., Sutton, Pittman, **McBride**,
    Likely and Keenan Allen all bucketed **RB**. Opponent Scouting has therefore
    been one meaningless RB row since v137. It now matches an **exact
    single-position slot** (`NFL_EXACT`) from `lineupSlot`, then from
    `eligibleSlots`, and only falls back to the old scan. ⚠️ **`pos` is no help
    and must not be trusted here** — ESPN's real payload sends `"UTIL"` for
    every player. Verified: all 16 real players correct (WR 7 · RB 3 · TE 3 ·
    QB 1 · DST 1 · K 1).
  - **🚨 An ESPN hiccup flagged the whole roster as on bye.** `nflWeekGames()`
    returns `{}` on failure, and bye detection was `week[abbr] === undefined` —
    so a failed scoreboard call read as "all 32 teams are on bye". New `weekOK`
    gates every bye read, and the alerts card says the feed failed rather than
    implying an all-clear.
  - **🎨 Why it looked cheap, specifically.** `.lg-card` — the wrapper on every
    football section — carried `box-shadow: … rgba(58,210,159,.15) inset`, the
    **dead pre-v187 dark-theme mint accent**, tracking neither Champagne nor
    Onyx: a third orphaned colour ringing every card in BOTH palettes. The view
    had also never been given the v191 FLOW treatment (flat hairline rows while
    the rest of the app floats on elevated surfaces) and was 100% inline styles,
    so no design layer could reach it. Two more shipped alongside:
    `.mk-draft:hover` was `#fff` on an accent fill (~1.9:1) and
    `.mk-pk-val.neg` used `--live` (the brand accent), painting a NEGATIVE draft
    value the same gold as a positive one.
  - **New `.ffp-` CSS layer (layer 6), appended last.** Namespaced so the
    v187/v189 specificity trap can't bite — nothing above targets that prefix.
    Every colour is a token. The palette corrections above ride at the end of it
    as `:root[data-palette]` rules rather than in-place edits, because the
    originals sit in layer 1 and are out-specified by layer 2.
  - **What the page shows now:** a 5-tile stat strip · a **mirrored
    position-by-position matchup** with a win-probability meter (which now
    renders only when BOTH sides carry numbers, so it can never contradict the
    verdict above it) · lineup alerts · Start/Sit that says *"no projections
    yet"* instead of falsely claiming optimal · a roster row carrying
    **sparkline, hot/cold trend, ESPN's PRK matchup badge, injury and bye** ·
    **Roster Shape** · **Scoring by Week** · **Luck & All-Play** · a league
    table with **ESPN's own playoff odds** · waiver wire.
  - **⚠️ Roster Shape must divide by PLAYER COUNT.** The first cut summed each
    position group's points, which made WR read **+108%** purely because the
    owner rosters seven of them and one QB — it measured roster counts, not
    strength. Per-player it reads QB +93% / RB −22% / WR +18%, which is a real
    signal. Depth count is reported separately, because "thin at RB" and "weak
    at RB" are different problems and only the count one gets you eliminated.
  - **Two findings that saved real work.** ESPN publishes **`Team.playoff_pct`**
    (its OWN simulation, `team.py:24`) — so football needs **no Monte-Carlo
    simulator**, unlike baseball's `/playoffs`, which exists only because ESPN
    publishes nothing for it. And **`BoxPlayer.pro_pos_rank`** is ESPN's PRK
    (how a defense ranks against a position) — free, per-player, per-week.
    New backend endpoint **`/api/fantasy/{sport}/season`** carries `Team.scores`
    / `outcomes` / `schedule` / `points_for` / `playoff_pct` plus a derived
    **all-play record**, off the already-cached League snapshot — no extra ESPN
    request.
  - **⚠️ Deliberately NOT built: snap share, target share, YPRR, air yards,
    WOPR.** These are the best predictors in the literature and **none are
    obtainable from ESPN's free feeds** — they come from PFF/FTN charting. A
    "YPRR" faked from box-score yards/target would be worse than showing
    nothing. Target/touch share IS derivable from `receivingTargets`(58) /
    `rushingAttempts`(23) if the backend ever serializes the stat `breakdown`;
    that is the next real step, not a fake version of the others.
  - Verified in headless Chromium at 390px in **both palettes** — **46 checks**
    (sections present, real points rendering, 12 sparklines, 6 diverging bars,
    mirrored matchup rows, 12 playoff-odds bars, the PRK badges, zero horizontal
    overflow, nothing spilling the viewport, no dead mint ring on any card,
    `--pos ≠ --neg ≠ --accent`, no console errors) plus **16 checks** driving
    the real `nflBucket` against the owner's actual ESPN payload.
  - ⚠️ **Test-harness note, the v185 lesson again:** section headings are
    uppercased by CSS AND most sections start collapsed, so `innerText`
    assertions must expand the accordions first and compare
    case-insensitively. Eight checks failed against perfectly correct markup
    before that was fixed.
  - ⚠️ **Unverified live:** the sandbox reaches neither ESPN nor the Render
    backend, so `_box_lineup`'s box-score shape, `pro_pos_rank`'s real range and
    `playoff_pct` being non-zero are coded defensively but must be confirmed on
    device. First check: `/api/health` → `version` should read
    **`b14-football-boxplayer`**, then `/api/fantasy/football/roster` → `live`
    and a non-null `points` on a played week.

- **🔍 Draft-night audit — four subagents, four real findings (v194)** — the
  owner's fantasy draft was that night and asked for the draft plan to be
  independently verified. Four Sonnet subagents each attacked a different
  failure mode. **The sim ENGINE came back clean** — `mockOverallFor`/
  `mockTeamOnClock` verified exact (userIdx 9 → #10, #15, #34 … #130, matching
  every `TURN_ROUNDS.pick`, no off-by-one), 4,400 keeper-placement checks with
  0 errors and 0 pool leaks, `m.pool` never out of rank order, and 50 drafts
  produced 50 distinct outcomes (no determinism bug). What was wrong was the
  DATA and the reporting around it:
  - **🐛 `#cw-add` had no keeper guard.** The turn-plan merge got
    `if (keptEntry(pl.n))` in v148; the **Contract Angle** button never did, so
    tapping "⭐ Add contract targets" silently added **four undraftable kept
    players** (JSN, Achane, Puka, Chase Brown) to the board. Now guarded and
    reports the skip count, matching `#tp-add`. **Lesson: when adding a guard,
    grep for every button that does the same kind of merge.**
  - **James Conner opens 2026 on IR** (out 4+, zero camp 11-on-11 reps, HIGH
    confidence). He was an R4 plan target and read "100% available" in the sim.
    Removed from the plan group (replaced with Tony Pollard) and sunk to the
    back of `MOCK_POOL_RAW`.
  - **Stale R9 prose** recommended Judkins and Skattebo "at an injury discount"
    — both are KEPT (GMDD R5, Morning Woods R6) and can never be drafted. The
    UI struck them through but the note still argued for them. Rewritten.
    Chris Olave (kept, Samrizz) is still listed in R8 and renders struck —
    that's the documented treatment for a group with alternatives.
  - **Three ADP outliers fixed** against 2026 consensus (multi-source):
    **Omarion Hampton 45 → 12** (real ADP ~14-22), **Mike Evans 38 → 57**
    (~53-65), **Marvin Harrison Jr. 32 → 70** (~64-83 — the board hadn't
    priced in his injury-marred 2025). Left alone deliberately: Rashee Rice and
    Kenneth Walker III, where sources disagreed widely and a camp injury
    muddied the read — flagged to the owner verbally instead of guessed at.
  - ⚠️ **Hampton's move shifted the R1 numbers ~20 points, and that is a REAL
    effect, not a bug** — verified by A/B running the identical script against
    the pre- and post-edit boards. Saquon went 54-61% → 73-79% available at
    #10 **because adding a second elite RB in the same tier splits RB demand**,
    so each individual back survives more often (Hampton's own availability
    fell 100% → 44%, i.e. he became genuinely contested). Jeanty, unchanged at
    6 draftable-above, stayed ~25% on both boards.
  - ⚠️ **Monte-Carlo precision was overstated.** Re-running the 400-sim method
    15 times gave Saquon **58.4% ± 2.7** (range 53-62) on the old board — the
    single run quoted as "63%" was ~1.7 SD high. **Quote these as ±5-point
    bands, never as point estimates.**
  - ⚠️ **A causal claim was WRONG and is corrected here:** "Kittle is
    best-available at R3 because your keepers lock those positions" is not the
    mechanism. `mockPendingKeepers` only ever fires for `teamIdx === m.userIdx`
    and cannot influence rival logic. Kittle floats up purely because **McBride
    being kept removes the best TE from the whole league's supply** — it would
    happen identically if any other team kept him. The *advice* (don't spend R3
    on a position your keepers already fill) still stands; the reasoning
    behind it did not.
  - **Verified robust, and worth keeping:** forcing the user to SKIP them,
    Love / Jeanty / Saquon still survive #10 → #15 in **0%** of 400 sims —
    only two CPU teams pick in that window and one always takes the top RB. So
    *if an elite back is there at 1.10, he will not be there at 2.15.*

- **⛳ Golf SHELVED for the off-season (v193)** — owner: *"Remove golf for now
  the season is over."* The PGA season ends with the Tour Championship in late
  August, and `SEASON_MONTHS.golf` ran through August (month index 7), so on
  31 Aug the card was still trying to render a finished season.
  - **This is a SHELF, not a removal** — the v147 fantasy-baseball pattern, not
    the v125 soccer one. Soccer was deleted because the World Cup was over for
    good; golf comes back every January, so `LEAGUES.golf`, `renderGolfHome`,
    `getGolfEvent` and the `.golf-*` CSS are all intact and dormant.
  - **One edit, and it is the only one: `SEASON_MONTHS.golf` is now `[]`.**
    `renderGolfHome` checks that list before it does anything else, so an empty
    one means it paints nothing, `#home-golf` stays empty, no `.section-title`
    is emitted and therefore no jump-nav chip is generated either.
    **TO REVIVE in January: put the months back — `[0,1,2,3,4,5,6,7]`.**
  - **Why nothing else needed touching**, checked rather than assumed: every
    `sortedSports()` caller passes `{teamOnly:true}`, which filters on
    `type === 'team'` and has always excluded golf; the one caller that could
    have used the unfiltered default (`buildChips`) is passed an explicit
    team-only list by its single call site; and `recordSlate`/`commitRow`
    already guard on `type === 'golf'`.
  - **It also stops a network call** — the season gate short-circuits before
    `getGolfEvent()`, so the PGA scoreboard is no longer fetched at all.
  - Fixed in passing: `README.md` claimed golf *"isn't included yet"*, which has
    been wrong since the feature shipped. It now says built-but-shelved and
    names the constant to flip.
  - Verified: zero golf network calls, `#home-golf` empty, no "golf"/⛳ anywhere
    in the rendered app, no golf chip on Home or in the AI Picks sport chips, no
    console errors, and both sweeps still clean — collisions on nine tabs at
    320/360/390/430/768/1280 and the clip-and-gutter audit at four widths.

- **🔍 A collision detector, and the three things it found (v192)** — the owner,
  on a screenshot of the masthead with `v191` rendering underneath the palette
  pill: *"U can see v191 getting cut off too that's more formatting things u
  missed. Probably more."* Right on both counts, and the second part is the
  important one.
  - **Why the audits kept missing these.** The v188 audit asked "does an element
    clip its OWN box?" (`scrollWidth > clientWidth`). It has no opinion about an
    element **colliding with a sibling** or **spilling outside its parent**,
    which is a different failure and the one the owner kept seeing. A new sweep
    checks both, across nine tabs × six widths down to **320px**.
    - ⚠️ **Two artefacts to filter or it cries wolf:** a `display: contents`
      parent has no box, so its children legitimately sit "outside" it (that is
      every `.jump-nav` in the control row), and a **wrapped inline** occupies
      several line boxes whose union rect overlaps its neighbour's by design.
      Unfiltered these produced ~30 false hits and buried the one real bug.
  - **The real bug: `#app-version` spilled 22px out of `.brand`, on every tab.**
    `.brand` is `min-width: 0` so it may shrink, but the `<h1>` inside is
    `white-space: nowrap` and cannot — so the version badge rendered outside its
    own parent, underneath the palette pill. `overflow: hidden` on `.brand` is
    the structural guarantee: it clips instead of colliding, at any width.
  - **And the pressure that caused it is gone too.** 22px of deficit means the
    masthead had NO margin, so any font-rendering variance tips it over — which
    is why the owner saw it and a 430px fixture did not. The palette button now
    reads **LIGHT / DARK** rather than CHAMPAGNE / ONYX: with two palettes it is
    a light/dark switch and that is what a toggle's label should say, it is a
    stable width, and it frees ~55px. The palette's real name stays on the
    button's `aria-label`/`title`.
  - **🚨 The rail rows are top-aligned again — v191's own fix broke them.** v191
    spread each card's content over its full height (`justify-content:
    space-between`) to kill dead space. But cards hold different numbers of
    lines, so they spread differently: the MLB card's team rows landed at
    y=113/185 while the NFL card's landed at y=143/243. **A rail is scanned
    HORIZONTALLY** — rows at matching heights matter far more than a few px of
    trailing space on a shorter card, and the single-column change had already
    cut that gap from ~87px to ~28px. Content is top-aligned; rows now share one
    y across every card.
  - **💰 dropped.** The masthead toggle that hid the sharp-money read app-wide is
    gone — the owner asked what it was for, which was the answer. It was an
    unlabelled emoji competing with two text buttons, and because it only ever
    REMOVED content there was no feedback that it was on; the app just looked
    normal. The sharp read always shows now, as it did before v187. **Nothing
    about what is fetched, recorded or graded ever depended on it**, so no
    record is affected. `sportshub:sharp` is dead, and the `.mkt-sharp` marker
    class went with it.
  - Verified: the collision sweep clean on all nine tabs at **320 / 360 / 390 /
    430 / 768 / 1280**, the v188 clip-and-gutter audit still clean, rail rows
    measured to a single shared y, and the grade ramp plus every win/loss pair
    still distinct in both palettes. `node --check` clean.

- **🥇 Plated gold, and the app stops being boxy (v191)** — the owner, after
  reviewing three accent candidates: *"Harbor is good but how can we not make
  everything so boxy... more futuristic and flowing"*, then *"make it plated
  gold"*, then *"Champagne gold is the winner"* with Onyx as the dark.
  - **This is a STRUCTURAL change, not a palette swap.** v187's Modernist system
    — zero radius, 2px rules, nothing floats, a hairline between everything —
    is replaced by a card-and-elevation language: surfaces float on the ground,
    spacing separates instead of rules, chips and toggles are pills, sticky bars
    are frosted, and the accent runs as a plated gradient. It ships as a **new
    layer appended after the Modernist one**, which therefore wins every form
    rule; see Files → styles.css for what is still live up there and what is
    dead. Deleting the dead half is a follow-up, not this change.
  - **Four palettes → two.** Champagne (light, default) and Onyx (dark), the
    same design on two grounds. Saved v187–v190 preferences migrate.
    - ⚠️ **SUPERSEDED in v219: there is ONE palette now.** Onyx, the toggle and
      the whole migration path are deleted; Champagne is pinned in the markup.
      Everything else in this entry — the flow layer, the dark-type-on-gold
      rule, `--wm`, the alignment work — is unchanged and still current.
  - **Two things gold forces that blue did not**, both now written into Files:
    accent fills take **dark** type (white on gold is ~1.9:1; `--on-ac` measures
    7.8:1), and `--wm` moves off amber to a bronze-taupe, because gold occupies
    the amber slot and a C grade tinted amber reads as brand.
  - **🚨 The rail is one column now, live cards included.** The owner: *"U gotta
    fix the rail formatting. Used to look better."* Correct — and the cause was
    v188's own decision. A live card was TWO columns (scores | gamecast), which
    left the name column ~55% of the card, so "New England Patriots" and "New
    York Yankees" truncated mid-word while the scheduled cards beside them —
    single-column, same width — showed their names in full. That inconsistency
    is what read as broken. The gamecast is a ROW underneath the scores now, so
    every card has the same structure and the name always gets the full width.
    Cards are a uniform 216px; only genuinely long names (Arizona Diamondbacks,
    San Jose State Spartans) still ellipsis.
  - **Alignment, measured rather than eyeballed.** The first flow cut had THREE
    competing gutters — tabs at 8, rail at 10, bottom-bar text at 0, content at
    16. All six now sit at 16. The last tab's 2-cell span was also dropped: with
    no cell borders left an empty slot is invisible, and the span pushed that tab
    out of line with the column above it.
  - **Two bugs the pass surfaced:** rail cards were locked to the tallest card's
    height (~70px of dead space under the short ones) — sizing to content instead
    traded that for a ragged bottom edge, so cards stay uniform and short ones
    *spread* their content; dead space is now 11px, which is padding.
    ⚠️ That needed `align-items: stretch` on `.lrc-live` — v188 pins it to
    `flex-start`, so `justify-content: space-between` had nothing to spread
    against. And `.mkt-row`'s label column was 56px while "MONEYLINE" needs 60,
    so it clipped its own label at every width.
  - Verified in Chromium at **390 / 430 / 768 / 1280**: zero horizontal overflow
    and zero clipped elements on all nine tabs at all four widths, the grade ramp
    and every win/loss pair still distinct in BOTH palettes, dark-on-gold at
    7.8:1, and both migration paths (sand → champagne/light, dusk → onyx/dark)
    resolving on first paint. `node --check` clean.

- **📄 The changelog was lying about the app, and the active tab wasn't wearing
  the accent (v190)** — the owner: *"why would u keep old things in the CLAUDE.md
  as current? Wont that be confusing."* Yes, and the defence given at the time
  ("history is a log, leave it") was wrong **for this file**, which already had
  the opposite convention: the v161 and v159 entries carry inline SUPERSEDED
  markers. v187 simply didn't follow it.
  - **The mechanism that makes stale history dangerous here:** changelog entries
    are written in the **present tense**. "`.tabs` is now ONE line that scrolls
    sideways" (v163) reads as a statement about the app, not about 2026-08. Four
    entries — v163, v166, v172, v175 — went on describing a scrolling tab rail
    and a league-filter row under the rail for three versions after both were
    gone. Each now carries a `⚠️ SUPERSEDED in v187` marker naming the
    replacement; the v180 `.t0` bullet got one for v188/v189. The reasoning in
    those entries is still worth reading, which is why they are annotated rather
    than rewritten.
  - **The rule is now written down** in the standing rule at the top of this
    file, including which sections get rewritten in place and which get markers.
  - **The bigger miss was the CURRENT-state sections.** Fixing Files and the
    localStorage keys in v189 was not enough: **Architecture notes** and
    **Features built** still described a v186 shell, so the control row, the
    palette cycler, the 💰 and rail toggles, scroll-spy, the bottom bar and the
    three-market card existed ONLY inside changelog entries. Anyone reading the
    current-state sections got the wrong app. Architecture notes now carries a
    "The shell, as of v187–v189" bullet describing all three bars, the control
    row and the card.
  - **Also corrected: the mode badge never said "DEMO".** `setMode(false)` has
    written **OFFLINE** for many versions while this file claimed DEMO — a
    pre-existing error, found by reading the code instead of the file.
  - **One real CSS bug, found while rendering colour-scheme candidates:** the
    active tab's underline was **amber, not the accent**. The Editorial light
    block paints it with `box-shadow: inset 0 -3px 0 var(--gold)` at (0,3,1),
    which out-specifies a plain `:root[data-palette]` rule at (0,2,1) — the exact
    trap documented in **Files → styles.css** in v189, live in Sand the whole
    time and invisible until the accent stopped being red. Fixed by adding
    `[data-theme]` to the selector to win specificity, and killing the shadow.

- **🟢 Semantic colour restored — a win and a loss are different colours again
  (v189)** — the owner, with a photo of the Game Report: *"This used to be
  color coordinated. Bring that back."* An **A** grade and an **F** grade were
  both rendering red.
  - **Root cause, and it is worth understanding because it is a whole class of
    bug:** the original dark theme's `--accent` was **GREEN** (#3ad29f) and
    `--live` was **RED**. So the app, entirely reasonably, spent 180 versions
    writing `var(--accent)` for every good state and `var(--live)` for every bad
    one — wins, covers, top ranks, category wins, "in the field", A grades.
    v187's palette layer pointed **both of them at the Modernist red**. Nothing
    errored and nothing looked obviously broken; the semantics just silently
    collapsed. Every win/loss pair in the app became one colour.
  - **`--accent` now means brand and heat only.** Good/bad is its own five-step
    ramp — `--pos --pos2 --wm --neg2 --neg` — defined per palette so the green
    on a warm paper ground is a warm green and not something that arrived from
    another design system. Dusk gets lighter steps so they read on the dark.
  - **`gradeHue()` had to change in JS, not CSS.** The grade badge is written
    with an INLINE `style="color:…;border-color:…"`, so no stylesheet can
    correct it. It returned `var(--accent)` for an A (green when it was
    written), a hardcoded `#8fd14f` lime for a B and `#ff5a5a` for an F. It
    returns palette tokens now: A `--pos` → B `--pos2` → C `--wm` → D `--neg2`
    → F `--neg`. **Anything drawn with an inline colour is invisible to the
    palette layer — put a token in it or it will be wrong in three palettes.**
  - Retargeted with it: `.ai-result`, `.pred-outcome`, `.sched-row .res`,
    `.hero-chip .hc-v`, `.trend .pill`, `.stat-row .rank`, `.cat.win/.loss`,
    `.pj-verdict`, `.mu-legend`, `.gr-diff.up`, `.po-card.in/.out`. The filled
    states also needed their label colour fixed — `#fff` and `#06241b` were only
    ever safe on the dark theme's green.
  - **Hot/cold is a temperature, not a verdict**, so it rides the same ramp the
    edge heat uses (accent for hot, `--mu2` for cold). The old `#5fb0ff` was the
    one genuinely cold-blue thing on a warm paper ground.
  - Verified by measuring computed colour in all four palettes: every grade
    A–F distinct from its neighbours and from the ground, and `win !== loss`
    across all five pair types. The v188 layout audit re-run clean at
    390/430/768/1280 on all nine tabs. `node --check` clean.

- **📐 Spacing and alignment — one gutter, one vertical scale, and a rail that
  fits its own text (v188)** — the owner, with a photo of the live app: *"Look
  how cramped it is at the top and everywhere. We need better formatting and
  alignment. Not so squeezed."* Correct on every count.
  - **The rail was broken, not just tight.** v187 kept the 402px prototype's
    **146px** card while feeding it ESPN's real strings — `"8/31 - 6:45 PM EDT"`,
    `"MLB.TV, Mariners.TV, NESN"`, `"BOS -162"`, all `white-space: nowrap`. Every
    card on an all-MLB slate held **199px of content in a 145px box**, so the
    team names, the scores and the gamecast all collided and clipped mid-word.
    Three causes, all fixed:
    - `.lrc-gc` was `flex: 0 0 82px`. **A fixed basis still grows to
      max-content** when the children can't wrap — that is the whole overflow.
      It is `flex: 0 0 auto; min-width: 0` now, with ellipsis on the text lines.
    - **A scheduled card is three lines of text, not a graphic.** The card
      stacks now (184px) and only a LIVE card keeps two columns (232px),
      because only a live card has a diamond or a field to draw. ⚠️ The
      `width: 100%` the stacked variant needs has to be undone for
      `.lrc-live .lrc-gc` or the league tag wraps onto a second line.
    - **Trimmed at the source, not with CSS.** New `railWhen()` drops the date
      prefix and the timezone (the rail is today's games, on the owner's own
      phone), and the TV list is capped at two networks. `scheduledLabel()` is
      untouched — the modal and the slate have room for the full string.
  - **One left edge.** Everything on a tab — headings, cards, notes, hero copy
    — now starts on the same 16px gutter at every width. The hero's accent rule
    hangs in the gutter (`margin-left: -16px`) so the hero's TEXT aligns with
    the headings instead of sitting 15px inside them. The control row went
    full-bleed to match the bars above it rather than floating in the text
    column with its own margin.
  - **One vertical scale**: 30px above every section heading, 12px under its
    rule, before uniform card and row padding. `.brd-head` was a flex box, so
    The Board's 2px underline stopped wherever its title happened to end —
    it's `display: block` now and the rule spans the column.
  - **Three latent bugs the pass surfaced**, all from rules the palette layer
    never reset:
    - `.sec-all`'s base rule is `width: 100%; border-radius: 10px`. In the
      control row that made the collapse control take **40% of the bar with a
      rounded corner on it**. It hugs its label now — the scattered
      `[data-palette] .sec-all` patches are consolidated into one block.
    - `.brd-card.alert` **never matched anything**: the tier classes are `t0`
      (Red Alert) and `t1` (Best Bet); `alert` is the TIER_META key. So the top
      tier's emphasis came only from the pre-palette rules underneath — a
      hardcoded `#c0392b` ring on the light themes and `#ff5a5a` on Dusk.
      **Terracotta was showing a red that isn't its red.** Both tiers now take
      a `var(--ac)` left edge, so each palette uses its own accent.
    - The nine-tab grid left an orphan cell on the second row; the last tab
      spans it, so the row reads as a row.
  - Verified in Chromium at **390 / 430 / 768 / 1280** against two fixtures —
    the owner's actual case (all-MLB scheduled, long TV strings) and a mixed
    live/scheduled slate: **zero horizontal overflow, zero clipped elements**
    on all nine tabs at all four widths, rail cards non-overflowing in both
    states, the tag no longer wrapping, and the Red Alert edge on-palette in
    all four palettes. `node --check` clean.

- **🎨 Four palettes, three bars of chrome, and all three markets on every card
  (v187)** — ⚠️ SUPERSEDED in v272: desktop sidebar, five-button mobile navigation and personal brief replace the old shell. The following records the earlier design. The feel-and-function pass from the Claude Design handoff. The
  owner's brief was explicit: *"i dont want u changing the content, i want u
  improving the feel and functionality."* So every tab, section, heading and
  string is where it was; what changed is the form and the mechanics.
  - **Palettes replace light/dark.** ⚠️ **SUPERSEDED — twice: v191 cut these
    four to Champagne + Onyx, and v219 removed dark mode entirely, leaving
    Champagne alone with no switch of any kind.** `data-palette` = `sand`
    (default, warm paper) · `terracotta` · `paper` · `dusk`. Each is 14 colours plus one
    `--base` ink triple that generates the whole alpha ramp (`--l07` … `--l4`),
    and the block re-points the app's OWN variables (`--bg`, `--card`,
    `--text`, `--muted`, `--accent`, `--line`, `--radius`) at them — so every
    component written against the vars, per the rule above, recolours for free.
    `data-theme` still rides alongside (light for the three papers, dark for
    Dusk) so the Editorial light block keeps un-hardcoding the dark-only
    values underneath. **Dusk IS dark mode** — the 🌙/☀️ toggle wasn't dropped,
    it was absorbed into the palette cycler, and `applyTheme('light'|'dark')`
    survives as an alias so a pre-v187 saved preference still resolves.
  - **The system is Modernist**: Archivo, zero radius, 2px section rules, flat
    grounds, no gradients or drop shadows, labels flush left. Structure is
    drawn rather than floated.
  - **Five stacked bars → three.** The league filter moved INSIDE the rail as a
    narrow column (`#rail-wrap`); the per-tab sport chips, the section jump
    rail and collapse-all merged into one `.ctl-row` per tab. Nothing was
    dropped — the same controls do the same jobs without a strip each.
  - **Nine tabs, all visible.** The one-line sideways scroller was hiding
    Fantasy, Labs and About past the right edge with no visual hint — which is
    exactly how a tab goes missing. It's a 5×2 grid on a phone and 9-across on
    a desktop, and a grid can't cut off. The live pip moved to the label since
    the icon it hung off is gone.
  - **⚠️ SUPERSEDED in v257 for NFL/CFB weekly slates: compact summaries replace full blocks. Every card names all three markets, every time.** `marketRowsHTML()`
    prints MONEYLINE / SPREAD / TOTAL on board cards, ladder cards and the
    NFL/CFB slate strips, with the heat ramp on each edge and an explicit
    reason where there's no play ("no line posted", "model tops out near 33.9",
    "under the 2-pt bar — shown, not recorded"). `buildBoard` now carries the
    RAW reads (`atsR`/`totR`) beside the qualifying ones — **what records is
    unchanged**, `ats`/`tot` still gate on the bar.
  - **Home's Board is one card per game.** With all three markets on the card,
    the separate ATS and totals cards listed the same games a second time —
    the two-near-identical-lists problem v176 took off the NFL/CFB slates.
  - **Model vs market on the bar.** A confidence bar alone says "68% — of
    what?"; a tick now marks the book's own implied number for the same side.
  - **New controls**: 💰 takes the sharp-money read off every surface at once
    (display only — splits are still fetched and still recorded, so the record
    can't drift with the switch); ⌃ RAIL folds the rail and says how many games
    it's holding; the palette name cycles; a persistent bottom bar states the
    day's read ("1 red alert · 2 edges · sharp agrees on 3") with one tap to
    AI Picks. The rail cards carry the model's tier badge and pick, read from
    what The Board already priced — no second model run, no extra ESPN calls.
  - **Scroll-spy** on the jump rail: it flags the section you're in, not just
    the ones you can jump to. AI Picks got a rail at all for the first time —
    it builds from `.lad-sec`, which `injectJumpNav` didn't look at.
  - **Three bugs found while verifying, worth remembering:** `buildControlRow`
    made a second collapse-all button on every rebuild (it looked for one as a
    direct child of the panel, after the first call had already moved it into
    the row) — Home, which rebuilds when the async board lands, always had two.
    A **negative** moneyline gap was heat-scaled off its magnitude, so "the
    book likes this 40 points more than the model does" came out blazing red;
    heat is how far past the bar an EDGE is, and there is no edge on the wrong
    side of zero. And the sport chips re-render AI Picks without going through
    `showTab`, so the jump rail kept listing the previous sport's ladder.
  - Verified in Chromium at 390 / 768 / 1280 against ESPN-shaped fixtures (the
    session's network policy blocks ESPN): all four palettes swap cleanly, no
    horizontal overflow at any width, nine tabs reachable everywhere, all nine
    tabs render with a control row, the 💰 and rail toggles bite, the league
    column filters, and the ladder's rail tracks the selected sport. `node
    --check` clean.

- **🎓 CFB has a ROW in By sport now, whether or not it has graded games
  (v186)** — the owner, on the third ask: *"What did u do. I just wanted cfb to
  show here. Why can't I see recent model results."* Fair. Each previous version
  explained the absence instead of removing it.
  - **`By sport` only listed sports with a graded W-L**, so a sport the app was
    actively tracking was simply **missing from the list** — and a missing row
    reads as "not tracked", not as "tracked, nothing finished yet". That is the
    whole reason the question got asked three times. It now lists **every
    in-season sport** (`sortedSports({teamOnly:true})`) unioned with everything
    graded and everything pending, so CFB is on the card from the moment the
    season starts:

    ```
    ⚾ MLB    148-115 (56%)
    🎓 CFB    4 logged · awaiting first result
    🏈 NFL    no finished games yet
    ```

    A zero-graded sport states which of the two it is — logged and waiting, or
    genuinely nothing yet — rather than leaving a hole for the reader to
    interpret.
  - **Pending picks moved into Recent picks**, marked ⏳, above the graded rows.
    "Recent model results" is where the owner looks for recent model ACTIVITY,
    and a list that only ever shows *finished* games is days stale in football
    by construction. v185's separate 8-game list was dropped as redundant; the
    📥 section keeps the per-sport counts and now points at the ⏳ rows.
    - ⚠️ **SUPERSEDED in v201 — the owner reversed this half.** Recent picks is
      GRADED GAMES ONLY now, and the named ⏳ list went back into the 📥
      section where v185 had it. The *reasoning* above was sound and is the
      reason the rows were not simply deleted; it just put them in the wrong
      section. "Recent results" and "logged, awaiting results" are two
      questions, and one list answering both answered neither cleanly.
  - **Lesson worth keeping:** v183, v184 and v185 each answered the question
    correctly and none of them *removed* it. When a user asks the same thing
    three times, the fix is almost never another explanation — it is to change
    the thing that made the question necessary.
  - Verified in both themes — **38 checks** (12 new): the CFB row present with
    zero graded picks and reading "4 logged · awaiting first result", NFL/NBA
    listed as "no finished games yet", the graded MLB row still a real W-L,
    ⏳ rows under Recent picks with a legend that explains them, and By sport
    still listing in-season sports when nothing at all is pending. The
    v183/v184 suites (30/7/19/8) still pass — 102 checks total.

- **📥 "Logged, awaiting results" — the card can finally answer "did you store
  my game?" (v185)** — the owner, on the Report Card after v183/v184 shipped:
  *"And I still see no cfb games in v183 just mlb and soccer."* Correct, and the
  app had no way to tell them why.
  - **Every section of the Report Card reads the TALLY, i.e. GRADED results
    only** (`tallyDetails` → `getTally()`). A pick logged an hour ago lives in
    `sportshub:pending` and appears **nowhere** until its game finishes and
    `gradePending` folds it in. So a slate that had just been logged looked
    byte-for-byte identical to one that was never logged at all — which is why
    the question got asked twice. That is the app failing to report its own
    state, not a bug in the logging.
  - **`pendingSummary()`** + a **📥 Logged, awaiting results** section at the TOP
    of the card: per-sport counts broken out by market ("🎓 CFB — 4 · 2 moneyline
    · 1 spread · 1 total"), the 8 most recent picks **named** (⏳ SJSU @ USC ·
    USC Trojans 90%), and a sentence saying they join the record automatically
    once the games finish. The count also rides the collapsed header
    (`· 5 awaiting`) so it's visible without expanding anything.
  - **Naming the games needed a schema addition:** pending entries stored no
    matchup (grading re-derives it from the game), so the queue could only ever
    have said "22 picks". `m` is now written by all three recorders via
    `commitRow`. "22 picks" and "SJSU @ USC · USC Trojans 90%" are very
    different kinds of reassurance.
  - **The note explains the actual confusion**, in the card rather than only
    here: a sport appears in this section the moment its slate is logged, and in
    **By sport** only once it has *graded* results. CFB has zero graded picks
    ever — the model has never had a completed college game to be judged on —
    so it correctly shows in one and not the other.
  - **Why CFB was empty on the day, and it isn't a fault:** the AI tab, Home and
    the CFB tab all had nothing to log. Saturday's games were already **final**
    (v183's rule: never manufacture a retroactive pick), and Monday's slate was
    empty. The first real test is the next scheduled college slate.
  - **The empty state is honest too** — "Nothing waiting … only games that
    haven't started yet can be picked, so a slate that has already finished logs
    nothing" — which is the one sentence that would have answered the original
    question.
  - Verified in headless Chromium at 390px in **both themes** — **26 checks**:
    the header count, the section, CFB listed with zero graded picks, the
    per-market breakdown, MLB counted separately, the games named with pick and
    confidence, spread/total rows marked, **By sport** still showing only the
    graded MLB row, the empty state, and the header count disappearing with it.
    The v183/v184 suites (30/7/19/8) still pass — 90 checks total.
  - ⚠️ **Test note:** `.rep-sec` uppercases via CSS and Chromium's `innerText`
    reflects `text-transform`, so a case-sensitive assertion on a section
    heading fails against markup that is perfectly correct.

- **📈 EVERY posted game is logged now, not just the ones the owner taps
  (v184)** — the follow-up to v183, in the owner's words: *"every posted game is
  logged and saved for optimizing in the future. Not just ones I click."*
  - **Why this is the right instinct and not just more data.** The record is
    what every constant in `app.js` gets fitted against (see **⏳ Open
    measurements**), and a record built only from games the owner tapped is a
    **selected sample** — interesting games get tapped, boring ones don't.
    Fitting on the interesting half produces a number that looks good and
    predicts nothing. Logging the whole slate makes the sample unselected.
  - **`recordSlate(sport, games)`** walks a slate and writes a pick for every
    eligible game, through the same `buildBoard` → `commitRow` path as the tab
    and the modal, so a game logged here is identical to one logged anywhere
    else. Wired into exactly two places:
    1. **`enrichSlate`** (the NFL/CFB week slate) — over the FULL list, not the
       `BB_MAX_GAMES` (16) the strips cover. **That cap is a display-cost cap
       and the record has no reason to inherit it**: a record that stops at the
       16th game of a college Saturday is a sample selected by kickoff time.
       The display is still capped (verified: 22 games logged, 16 strips drawn).
    2. **`renderHomeBoard`** — the one surface that sees EVERY in-season sport,
       so the day's full cross-sport slate is logged with no tab visit at all.
       It gets the uncapped list (`BOARD_SPORT_CAP` trims what's *displayed*).
  - **It re-runs the model at the full `SHARP_WAIT.picks` leash even when its
    caller displayed at a shorter one** (Home's board shows at 3s). `sh` has to
    mean "the sharp factor moved this pick N points", never "we didn't wait", or
    open measurement #7 is quietly corrupted. Team schedules are in fetchJSON's
    cache by then, so the second pass costs CPU, not requests.
  - **Pregame and live only**, same rule as v183 — never a final, because
    freshly predicting a finished game is look-ahead (v138) and a game picked
    pregame is graded by `gradePending` on boot anyway.
  - **🚨 `slateLogged` marks a game done only once its LINE was posted.** The
    moneyline pick needs no odds, but the ATS and totals picks cannot exist
    without a number — so a game seen before the book posts is retried on the
    next render instead of being silently written off with only its moneyline.
    Getting this backwards would have quietly lost the spread pick on every
    game the owner happened to look at early.
  - Passes are **serialized** (`slateLogQueue`): Home builds a board for every
    in-season sport at once and the NFL/CFB tabs fire their own, so running them
    concurrently would stack dozens of `predictGame` calls behind whatever the
    user is waiting for. `SLATE_LOG_MAX` (60) is a **runaway guard, not a
    policy** — after the Top-25 gate a CFB Saturday is ~25 games and the NFL is
    16, so it never bites; it exists so a feed that suddenly returns everything
    can't fan out into hundreds of profile fetches.
  - **⚠️ READ THIS BEFORE THE NEXT CALIBRATION PASS: the record changes
    composition at v184.** Everything before it was picks the owner's own
    browsing surfaced; everything after is the full slate. Both are honest, but
    they are **not the same population** — the new sample carries far more
    near-even and low-interest games, so a raw before/after comparison of win%
    will look like the model got worse when it only got a fuller test. Split by
    date at the v184 ship when reading any of the open measurements, exactly as
    v159/v170 split at v127/v138.
  - Verified in headless Chromium with ESPN and the backend stubbed — **27 new
    checks** across two suites (plus v183's 37 still green, 64 total): all 24
    games of an oversized slate logged with their spread picks while the total
    correctly stays unlogged under the 6-pt bar, finals and preseason skipped,
    **a game with no line yet logged and then RETRIED once the line posts**, an
    already-logged slate firing zero new fetches on a repaint, the runaway
    ceiling, overlapping passes logging each game exactly once, golf skipped,
    and end to end: opening the CFB tab logging all 22 posted games while
    drawing only 16 strips, and Home logging a whole 9-game MLB slate with no
    tab visit and no taps (totals logged, no ATS since baseball isn't an ATS
    sport). No console errors.
  - ⚠️ **Test-fixture note:** the first cut stubbed every `/teams/*/schedule`
    with a hardcoded team id, so `teamProfile` matched nothing, every profile
    came back empty and `projTotal` was null — which made the "no total logged"
    assertion **pass for the wrong reason**. A schedule fixture must echo the
    team id it was asked for.

- **🚨 A game you LOOK at is now a game the model is held to (v183)** — the
  owner opened the CFB tab, tapped SJSU @ USC, read all three markets on the
  card (ML USC 90% · spread SJSU +37.5 · total UNDER 61.5), and asked whether it
  was being tracked. **It wasn't, and it never could have been.**
  - **`recordPick` lived ONLY in `renderPredictions`.** The game modal — which
    is where the owner actually reads a pick, since every slate card on Home,
    NFL and CFB opens it — computed the full model read and wrote nothing. And
    the AI Picks tab renders **only today's slate** (`ymd(sportsDate())`), so a
    Saturday game was unreachable from it by Monday. Confirmed on device: the
    tab said "No games today for this sport" and the **Spread tile read "new —
    collecting"**, i.e. zero graded ATS picks ever.
  - **The write path is now ONE function, `commitRow(r, dateStr)`**, extracted
    (not copied) from `renderPredictions` and called by both it and the modal.
    v177 is the standing lesson: two identical copies of the slate-grouping code
    meant one tab could be fixed while the other stayed broken. One function,
    one set of keys, one meta shape — the tab's behaviour is byte-for-byte
    unchanged (it just reads back `{graded, hit}` for its counters).
  - **`recordFromModal(sport, g)`** goes through **`buildBoard` on a one-game
    slate**, not its own copy of the tier/edge/totals math, so a pick recorded
    from the modal is identical to the one the tab would have recorded.
  - **It waits the full `SHARP_WAIT.picks` (8s) leash, not the modal's 1.2s
    display leash.** `sh` means "the sharp factor moved this pick N points", and
    an absent `sh` means "no qualifying split" — writing that when the truth is
    "we didn't wait" would quietly corrupt open measurement #7, the one thing
    the sharp factor is waiting on. It runs **after paint and is never awaited**,
    so v157's rule is untouched (measured: modal still paints in **50 ms** with
    a backend that never answers).
  - **🚨 PREGAME AND LIVE ONLY — never a final.** The tab grades finals it meets
    on today's slate, but the modal can open a game from any date, and freshly
    predicting a game that already ended is look-ahead (the v138 lesson):
    `teamProfile` cuts at `g.date`, but the season-stat feeds it leans on can't
    be rewound. A game picked pregame is already handled by `gradePending` on
    boot. **So the owner's USC game is NOT recoverable — that record starts from
    this build forward, and manufacturing it retroactively would inflate the
    tally the repo spends every other version trying to keep honest.**
  - **🚨 `slateDateFor(g)` is the subtle part.** `gradePending` re-fetches
    `getGames(sport, date)` to find a game again, so a date that doesn't match
    the scoreboard the game is listed on means the pick **never grades and is
    silently purged at the 14-day cutoff** — the exact shape of the v171 `:s`
    bug. It applies the **same 4 AM ET rule `sportsDate()` uses**, so a 7:30pm
    PT Saturday kickoff (10:30pm ET) and a game running past midnight ET both
    land on Saturday's slate. `ymd(new Date(g.date))` would have been wrong for
    every West Coast night game.
  - **Deliberately NOT done: recording the whole NFL/CFB slate.** `enrichSlate`
    already computes identical board rows for up to `BB_MAX_GAMES` games, so
    wiring it in is nearly free — but it changes what the record MEANS (every
    game on the slate, vs games the owner engaged with) and `BB_MAX_GAMES`
    would truncate a big Saturday. That's a product call, not a bug fix.
  - Verified in headless Chromium at 390px with ESPN and the backend fully
    stubbed — **37 checks** across two suites. The owner's card reproduced
    end-to-end (fixtures tuned so the model lands at ~93% / USC by ~24.7 /
    total ~56.5, deliberately NOT pinned so the v178 saturation guard stays out
    of the way): ML + ATS written, **the total correctly NOT written** because
    5.0 is under the 6-pt CFB bar, `hsp` stored as −37.5, the away side taken,
    and the stored ATS entry grading to a **WIN** at the real 42-26 final.
    Plus: all six `slateDateFor` cases incl. the midnight rollover and junk
    input, `sh` surviving a 2.5s backend (proving the full leash), preseason
    and finals writing nothing, re-opening a game not overwriting its stored
    pick, an already-graded game not being re-added, a total that DOES clear
    the bar being recorded, the modal's 50ms paint with the backend asleep, and
    the AI Picks tab still recording pregame + grading finals inline with no
    console errors.

- **🌡️ Heat-coloured edge numbers (v182)** — the owner, on v181's grey/gold
  pills: *"I saw how you just withheld smaller than two points. It's not a bad
  call — maybe you should colour code these numbers based on cold leads and
  increasingly hot."* The binary said only "play / not a play" and threw the
  magnitude away.
  - **Heat is measured in units of the BAR that market has to clear**, never in
    raw points. 0.6 points of spread, 2.1 of total and a 9-point moneyline gap
    are different units against different thresholds (`ATS_EDGE_MIN` 2/3,
    `TOT_EDGE_MIN` 1.5–6, `EDGE_BAR.edge` 5), so a shared points scale would be
    meaningless. `heatCls(edge, bar)` keys off the **ratio**, which makes
    **1.0× exactly the recording bar** — so the colour can never disagree with
    whether the model records the play, and it keeps working if a bar is
    re-fitted.
  - Five steps: **h0 cold** (<0.5×) · **h1 cool** (<1×) · **h2 warm** (<1.75×)
    · **h3 hot** (<3×) · **h4 blazing**. The two cold steps are **ringless** —
    only a pill that clears the bar wears the gold/orange/red ring, so a read
    can't be mistaken for a play at a glance.
  - **The moneyline is coloured by its market GAP, not its confidence.** A 59%
    pick against a book at 50% is a real disagreement; the same 59% against a
    book at 64% is not. The number shown stays the confidence (that's what it
    means); only the colour carries the gap.
  - **The light theme needs its own ramp** — the dark blues and oranges wash
    out on paper (`#1f7fa3`, `#c26a00`, `#c0392b`). Gold is a theme var and is
    shared.
  - The v181 explanation shrank from three lines to one ("🌡️ Cold = under the
    bar…") because the colour now carries the rest.
  - Verified — **25 checks**: the ramp flipping exactly at 1.0×, the same ratio
    giving the same colour across four different market/sport combinations,
    sign-independence, junk input falling back to cold, five distinct colours
    actually painting in **both themes**, cold/cool ringless while warm+ are
    ringed, and the owner's real card reading cold spread / cool total / a
    gap-coloured moneyline. Fourteen suites green.
  - ⚠️ **Test-expectation note:** five assertions across `three.js`/`plays.js`
    keyed off v181's `.under` class, which the ramp replaced — "soft" is now
    "h0 or h1". And one new assertion of mine was simply wrong: 2.1 against a
    4-point floor is **0.53×**, i.e. *cool*, not cold. The ramp was right and
    the test wasn't.

- **🤖 AI Pick lists ML · Spread · Total every time (v181)** — the owner, on a
  SEA/NE card: *"Where it says AI Picks here, I want ML spread and total. U
  noted the spread line but it should say the model picks the Pats by 0.6 pts
  since that difference."*
  - **The read was computed and thrown away.** v179 named each market but only
    listed one when it produced a **qualifying play**, and `atsCall` returns
    null below `ATS_EDGE_MIN`. So model SEA −2.9 against a book asking SEA −3.5
    showed **no Spread row at all** — even though the read (NE +3.5 by 0.6)
    existed. The Game Report said "inside the 2-pt noise band, no play", which
    discards the one thing the owner wanted to see.
  - **The rule now: show everything, record only what clears the bar.** New
    **`atsRead(sport, g, pred, info)`** returns the raw read whenever the book
    posted a number, carrying `qualifies` and `pinned`; **`atsCall` is now a
    thin wrapper returning it only when it qualifies**, so *every* path that
    records, grades or ranks a pick is byte-for-byte unchanged. Same split for
    totals via **`totalRead(sport, pred, info)`**.
  - Rows under the bar are rendered with a **muted pill** (`.ai-edge.under`,
    `.gr-edge.under`) plus a sentence saying they're a read the model does not
    record (⚠️ SUPERSEDED in v317: since v288 the collector saves these reads; the sentence now says "still tracked, not a play") — a number that looks like a play but never grades would be worse
    than hiding it.
  - The card also degrades honestly rather than silently: "no spread posted"
    (ATS sports with no number), "model lands exactly on 44.5" (a zero
    difference), no spread row at all for non-ATS sports, and the v178 pinned
    explanation kept.
  - **Fixed in passing:** the model-margin line reported the *winner's* abbrev
    rather than reading `projMargin`'s sign. They agree today (both derive from
    `pHome`), but the sign is the actual source of truth.
  - Verified — **27 checks**, including the owner's exact card reproduced
    end-to-end: three rows in order, `NE +3.5` / `0.6 pts`, both soft rows
    marked, the noise-band sentence, the reconciliation line, an under-bar pill
    visually distinct from a qualifying one, a favourite-covers spread NOT
    marked soft, all four degradation states, and — the important one —
    `atsRead` returning the sub-threshold read while `atsCall` still returns
    null so the record is untouched. Thirteen suites green.
  - ⚠️ **Test-expectation note:** four assertions in `plays.js`/`ats.js`
    asserted the *absence* of a sub-threshold row. That absence was the bug, so
    they were inverted deliberately — when a suite fails after a change like
    this, check whether it was asserting the old behaviour before "fixing" the
    code.

- **🚨 RED ALERT tier (v180)** — the owner's rule: *"most of the value will be
  found in spreads for football. If we ever have an underdog on the Vegas DK
  line and our model picks them to win, that's a red alert play moved to the
  top of the board."*
  - **The thing to understand before touching this: EVERY tier was already a
    dog-picked-to-win.** `pickTier` returns null the moment
    `pred.winner.name === info.favName`, so `best`/`edge`/`lean` never differed
    by *side* — only by how big the probability gap was. A new tier is only
    meaningful if it means something stronger, so what separates ALERT is **how
    big a dog**: `ALERT_DOG_ML = +150` (the book giving them ~40% or less)
    on the side the model picked, via the new `pickedPrice(pred, info)`.
  - The gap ladder is **not** bypassed — a long price with only a 4-point gap
    is still a lean. And the arithmetic makes alert a strict subset of what was
    `best`: a 40% book price against a >50% model price is already a 10+ gap.
  - **`isEdge` deliberately still includes `alert`.** It is carved OUT of
    `best`, so leaving it out would silently drop the strongest plays from the
    vs-line record and break comparability with its own history.
  - Sorts above everything on Home (`plays` sorts by tier first, then gap) and
    leads the AI Picks ladder, open by default (`.lad-sec.alert`). Red card
    border — deliberately the only red on the board, and rare enough that red
    never becomes wallpaper. **The light theme needs its own `.t0` rule**: the
    `[data-theme="light"]` block resets `.brd-card`'s border-color after the
    base rule, so without it the alert renders as an ordinary paper card
    (caught by test).
    - ⚠️ **SUPERSEDED in v188/v189.** Those hardcoded rings (`#c0392b` light,
      `#ff5a5a` dark) are gone — both top tiers now take a `var(--ac)` left
      edge, so each palette uses its own accent. The specificity lesson in this
      bullet still holds and is written up in **Files → styles.css**.
  - The Report Card's by-tier row picks it up for free — it iterates
    `TIER_ORDER` — so the tier is tracked from here forward and reads
    "collecting" until it grades.
  - Verified — **25 checks**: +215 → alert, exactly +150 → alert, +145 and
    +110 → best (not alert), model-agrees → no tier, no moneylines posted →
    falls back to edge, a long price with a 4-pt gap → still a lean, and end to
    end in both themes: the alert first on The Board, red in each theme,
    leading and open on the ladder, stored on the pick, and a Red Alert row in
    the by-tier record.

- **"A favourite winning by more than the spread is still an edge" — already
  true, and measured (v180)**. The owner flagged it; `atsCall` has always
  handled it, because `edge = projMargin + spread` and a positive edge means
  the model likes the HOME side to cover. Confirmed against the real function:
  the model projecting PHI by 16.9 against a book asking −9.5 produces
  **PHI −9.5, 7.4 points of value**. The v178 saturation guard cannot suppress
  it either — that only fires when the book's number is *beyond* the model's
  ceiling, which is the dog direction.
  - ⚠️ **The MONEYLINE is asymmetric here and deliberately left alone.** In the
    same game the moneyline gap is **13 points** (the book underprices PHI) and
    `pickTier` still returns **null**, because it refuses any pick on the
    book's favourite. Flipping that would change what the vs-line record has
    always meant, and — more importantly — the model is *measurably
    overconfident* (gap −6.1 at n=109, buckets not ordered; see ⏳ Open
    measurements). An overconfident model would manufacture favourite-side
    "edges" constantly, and they would mostly be that miscalibration rather
    than value. **Fix the calibration first, then revisit.**
  - ⚠️ **Test-expectation note:** two suites asserted on `Best Bets` by name and
    broke when the fixture's +215 dog correctly became an alert — the code was
    right, the assertions were stale. Any new assertion about the top of the
    ladder should accept `Red Alert|Best Bets`.

- **🚨 The AI Pick card looked like it was contradicting itself (v179)** — the
  owner, on USC -37.5: *"this is saying the spread actual is -37 but should be
  -22 and u still pick the favorite. what why isnt this the other way u just
  showed value for the dog"*. Nothing was wrong with the model; the card was
  **unreadable**. It said `Pick: USC Trojans 90%` — no market named — directly
  above a report row saying take SJSU +37.5. Two different bets off ONE
  projection: *USC by about 22* both wins the game and fails to cover 37.5.
  - **Every play now names its market.** `aiPickHead(pred, sport, g, info)`
    renders a row per market — **Moneyline** (…to win), **Spread**, **Total** —
    instead of one unlabelled "Pick:". The spread and total plays used to live
    only in the Game Report, two cards away from the moneyline.
  - **When the two plays land on opposite teams the card reconciles them
    explicitly:** "Both from the same projection: USC Trojans by about 22 —
    enough to win the game, not enough to cover 37.5." That sentence is the
    entire fix for the confusion; without it the reader has to know that a
    moneyline and a spread are different bets.
  - **The odds banner stopped hiding the disagreement.** "✅ Model agrees with
    the line (USC)" was true of the *winner* while the model disagreed by 15.5
    points on the number. `marketCompare` takes optional `sport`/`g` and now
    reads "agrees on the winner … but makes it USC by 22, so it likes SJSU
    +37.5 against the spread". The outright-disagreement (⚡) path is unchanged.
  - **⚠️ Correction to the v178 note:** that entry implied USC -37.5 was the
    saturated case. **It was not.** The real `pHome` is **0.909**, projecting
    22.0 points — well under the 33.9 ceiling — so the 15.5 points of value is
    a genuine read and the guard correctly did **not** fire. The v178 guard is
    still right and still needed; it just does not apply to this game. The
    mistake was inferring saturation from the displayed 90% (which is
    `CONF_CAP.cfb` barely biting on a raw 91) plus the F moneyline grade,
    without computing the margin. **Compute the margin before calling a game
    pinned.**
  - Verified — **22 checks**: the three labelled rows in order, the
    reconciliation sentence appearing only when the plays split, the favourite-
    covers case, the noise band producing no spread row, degradation with no
    odds at all, MLB getting no spread row, all three banner states, and no row
    overflowing. The ten prior suites still pass.

- **📐 The model's spread on the Game Report + a saturation guard, and DK
  splits for college teams (v178)** — the owner asked, looking at USC -37.5 vs
  SJSU, whether the model produces its own ATS line "so we can see the value
  and track how we stand". It has since v164 — and it was being tracked — but
  two things were wrong:
  - **The card never showed it.** `gameReportHTML` printed the model moneyline
    and the model total, and nothing about the spread. On a huge favourite the
    moneyline row can't stand in for it either: model -992 vs book -100000 is
    off the scale and just grades F, which says the price is bad without
    saying the spread is the bet. There is now a **Spread** row beside the
    Total row: the model's own home number, the book's, and the ATS call with
    its points of value.
  - **🚨 The ATS call on a huge spread was an ARTIFACT, and it would have
    polluted the record the owner wants to keep.** `projMarginFor` clamps
    `pHome` to `[0.02, 0.98]`, so the projected margin has a **hard ceiling —
    33.9 points in CFB, 27.7 in the NFL**. Above that the model is *pinned*,
    not measuring: on any CFB spread over 33.9 it takes the underdog on
    **every** game of that shape, having read nothing. USC -37.5 is exactly
    that case. It happened to be right, but one result from a saturated signal
    validates nothing.
    - `predictGame` now returns **`marginSat`**, and `atsCall` refuses the play
      when the margin is pinned AND the book's number is past it. Both callers
      (the Game Report and `buildBoard`, which feeds Home + AI Picks) go
      through `atsCall`, so the guard covers every surface from one place.
    - **A pinned model still plays when the book is INSIDE the ceiling** — the
      guard is about the model being unable to express the number, not about
      confidence being high.
    - The card says so plainly: "no play: the model tops out around 33.9
      points, so it can't price a number this big."
    - **NFL is unaffected in practice** — its ceiling is 27.7 and NFL spreads
      never get there. This is a college-football-shaped bug.
    - ⚠️ **SUPERSEDED for CFB in v205.** College football no longer derives its
      margin from `pHome`, so there is no ceiling to guard and `marginSat` is
      always false there. The guard and the 33.9/27.7 numbers now describe the
      **NFL** path only. And v203/v205 measured that the ceiling was not what
      lost the CFB spread picks — the model under-projected favourites by ~12
      points on games *inside* it.
  - **🚨 `vsinMatches` couldn't match a third of college teams.** It assumed a
    **one-word nickname** — true of every pro team ("New York" + "Giants"),
    false all over college: Fighting Irish, Yellow Jackets, Tar Heels, Demon
    Deacons, Sun Devils, Golden Eagles, Blue Raiders, Ragin' Cajuns. Measured
    against real ESPN names vs the school names VSiN prints, **8 of 18 failed**,
    so those games could never pick up their DK splits — silently. It now walks
    progressively shorter prefixes instead of just all-but-the-last-word, with
    two rules that stop it over-matching:
    1. **whole-phrase only**, so "Louisiana" doesn't match inside "Louisiana
       Tech";
    2. **stop at the first prefix that is present but ambiguous** — a
       `SCHOOL_QUALIFIER` set (state/tech/a&m/southern/…) marks "North
       Carolina" inside "North Carolina State" as a different school, and since
       a *shorter* prefix is strictly less specific, once one is ambiguous
       there is nothing left to learn. Without this rule, "North" matched
       "North Carolina State".
  - **The "no splits" message now says which failure it is.** "No DK splits row
    matched" couldn't distinguish an empty scrape from a page that simply
    doesn't carry this game — opposite responses. It now reads either "N games
    posted, this one isn't among them" or "No DK splits posted for this league
    right now".
  - `projMarginFor` became a function declaration (from a `const` arrow) so the
    harness can reach it on `window` like the other model functions — **module
    consts are not on `window`; only top-level `function` declarations are.**
  - Verified — **62 checks** across two new suites: 40 real ESPN-vs-VSiN name
    pairs including every two-word mascot and six prefix-collision rejections
    (NC vs NC State, Louisiana vs Louisiana Tech, Michigan vs Michigan State),
    `splitsFor` end-to-end with the home/away swap, the three note states, the
    measured ceilings (33.9 / 27.7), the USC -37.5 refusal, a pinned-but-inside
    game still playing, ordinary dog and favourite covers, the noise band, and
    ATS grading including a push. The nine prior suites still pass.
  - ⚠️ **Still unverified live:** the sandbox reaches neither vsin.com nor the
    Render backend, so whether VSiN's `ncaaf` page carries the owner's games at
    all is still unknown. The new message is what will answer it on device.
  - ⚠️ **`rail.js` is timing-flaky on its two reload checks** — it failed those
    once and passed 53/53 on both re-runs, with nothing in the diff touching
    the rail. Re-run before believing a failure there.

- **🚨 Saturday was rendering below Sunday, and the NFL/CFB tabs drifted open
  (v177)** — two owner reports, both about the slate:
  - **The day order was never sorted — it was ESPN's array order.** Both
    `renderNFLWeek` and `renderCFBWeek` built a `byDay` object and walked
    `Object.entries(byDay)`, so the heading order was just the order the feed
    happened to list its games in. On a college week that put **Saturday below
    Sunday**. Games *within* a day were unsorted too. Both are now sorted by
    kickoff in a single shared **`paintSlate(sport, games, box)`** (the two tabs
    had identical copies of the grouping code, which is how one could have been
    fixed without the other): days by their earliest game, games inside a day by
    start time. The grouping key is the **ET calendar date via `en-CA`**
    (`2026-09-12`, which sorts correctly as a string) with the pretty
    `weekday, Mon D` label carried alongside — the label itself is unsortable,
    which is what made the original bug easy to write.
    - ⚠️ **Consequence worth knowing:** `rankScore` (v161) put the marquee
      ranked-vs-ranked game at the top of the CFB slate. Inside a day, kickoff
      time now wins instead. That's the owner's explicit ask ("earliest games
      first"); `rankScore` still orders Home and AI Picks.
    - `enrichSlate` sorts by kickoff too, so when `BB_MAX_GAMES` bites it keeps
      the games that haven't started rather than whichever ESPN listed first.
  - **"Start with the week's slate open and everything else collapsed."** The
    *default* already did that (`SEC_OPEN_DEFAULT` is 1 for both tabs and the
    slate is section 1) — but **a saved open state beats the default**, by
    design since v166, so a section expanded once stayed expanded on every
    future visit and the tab drifted back to fully open. New
    **`SEC_RESET_ON_LOAD = ['nfl', 'cfb']`** + `resetTabSections()`, called at
    boot beside `clearNflPreseason()`, drops those two tabs' saved entries on
    each launch.
    - **Deliberately scoped, not a change to how persistence works.**
      Persistence is still doing a real job *within* a visit: these tabs
      repaint as news / power board / playoff picture land at different times,
      and a section folding itself mid-scroll would be worse than the drift. So
      taps stick while the app is open and the next launch starts clean.
      **Fantasy, AI Picks and the team tabs keep their choices across
      restarts** — only these two reset.
    - ⚠️ **SUPERSEDED again in v272: no launch reset; compact defaults and persistent preferences. Previously superseded in v211: the reset applies to EVERY tab**
      (`SEC_RESET_ALL`), because the owner asked the whole app to start
      expanded. The within-a-visit reasoning above is exactly why it is still a
      launch-time reset and not a per-render one, so it carried over intact —
      only its scope widened.
  - Verified — **127 checks** (14 new): jumbled feeds (Sunday listed first,
    Saturday's late game before its early one) coming out Fri → Sat → Sun with
    the noon game ahead of the 7pm one on BOTH tabs, and the reset seeded with
    the drifted state the owner actually has — NFL and CFB opening slate-only,
    other tabs' saved sections untouched, a tap surviving a repaint within the
    visit, and a reload going back to slate-only. The eight prior suites
    (105/53/44/40/16/10/14/32) still pass.
    - ⚠️ **Test-fixture note:** the CFB half of the ordering test first failed
      with an empty slate — the fixture games were unranked, so the Top-25 gate
      correctly dropped all of them. **Any CFB fixture needs `curatedRank` on
      its competitors or it tests nothing.**

- **📊 The Betting Board is now the slate (v176)** — the owner: *"the betting
  board info, while great, is just a similar this week's slate for NFL and CFB
  right? How can we add the betting board to the slate to make it one without
  losing anything."* Correct, and literally so: `renderNFLWeek` fetched the
  scoreboard once and passed **the same `events` array** to both the day-grouped
  slate and `renderBettingBoard`. Same games, same order, two card shapes, two
  scrolls. `renderBettingBoard` is **deleted**; the gambling read is folded onto
  the slate cards themselves by **`enrichSlate(sport, host, games)`**.
  - **Two things the old board silently LOST came back.** It capped the display
    at `BB_MAX_GAMES` (16) and it **excluded finals entirely**. The slate shows
    **every** game; the cap is now an *enrichment* cap, so on a big college
    Saturday the games past it still appear, just without a model strip. The
    "showing top N" note only fires when the cap actually bit.
  - **It matches cards by game id, never by index.** `gameCard` now stamps
    `data-gid`, and `enrichSlate` looks each card up by it — the read is async,
    so a slate that repainted while it waited (tab switch, refresh) can't get a
    strip attached to the wrong game. It also refuses to double-strip a card.
  - **The v157 rule, twice.** The slate is fully painted **before** `enrichSlate`
    is called (it's deliberately not awaited), and the Render backend is raced
    under `SHARP_WAIT.picks` on top of that. Measured with a backend that never
    answers: all three games on screen with **zero strips**, then the model read
    landing at the 8s timeout with an honest "splits feed asleep or unreachable".
  - **The line comes back on LIVE cards.** `gameCard` prints its odds line only
    on `scheduled` games; the old board printed it on live ones too. The strip
    adds it back, but **only when the card hasn't already got one**, so a
    scheduled game never shows its line twice.
  - The strip inserts **above** `.tap-hint`, so "tap for game report →" stays the
    last line and the whole card still opens the modal. An edge marks the card
    itself (`.game-card.bb-edge-card`) instead of a separate bordered row.
  - Section/nav bookkeeping: the `#nfl-betting`/`#cfb-betting` divs and their
    `-sec-betting` headings are gone, the "Betting" nav chip is gone from both
    tabs, and the slate headings now read "… &amp; Betting Board". The slate is
    section 1 on both tabs, so with `SEC_OPEN_DEFAULT` at 1 it is the section
    that opens by default — the betting read used to be section 2 and therefore
    collapsed.
  - CSS: `.bb-row`/`.bb-top`/`.bb-match`/`.bb-when` are **removed** (they styled
    the standalone row); `.bb-strip`, `.bb-note` and `.game-card.bb-edge-card`
    replace them. `.bb-line`/`.bb-model`/`.bb-gap`/`.bb-sharp`/`.bb-muted` are
    unchanged and still used.
  - Verified in headless Chromium at 390px **and** 1280px in both themes —
    **113 checks**: the standalone section and its chip gone, all three games
    rendering (final included), the strip on the priced and live games but not
    the final, pick/confidence/gap/projected-total/sharp-money content, the
    live-card line restored and the scheduled-card line not duplicated, the
    tap-hint staying last, every card still tappable, the coverage note
    counting "1 of 2" honestly, CFB rank chips surviving, no horizontal
    overflow, the backend-asleep timing above, and the section still
    collapsible and open by default. The eight prior suites
    (105/53/44/40/16/10/14/32) still pass.

- **🚨 Kept players were being auto-filled onto the Draft Board (v174)** — the
  owner asked why Chase Brown, a rival's R6 keeper, was sitting on their draft
  board. **`autoFillNflBoard` had no keeper filter at all.** It shipped in v128,
  ten versions before `LEAGUE_KEEPERS` existed (v148), and was never taught the
  rule that the ⭐ turn-target merge and the player modal's Draft Plans card
  (v158) both already follow. So every auto-fill — live ESPN ranks or the
  built-in fallback alike — seeded **all 22 kept players** onto the board.
  Measured on the fallback path: `kept=22`, i.e. every keeper in the league was
  being added.
  - **The filter goes at the MERGE point, not inside either source.** Both
    `nflFallbackRanks()` and the backend's ranking payload flow through the same
    loop in `autoFillNflBoard`, so one `keptEntry(p.name)` guard covers both and
    the two paths cannot drift apart.
  - **The owner's OWN keepers are filtered too** (McBride, Maye). The board is
    the list of players to DRAFT; a keeper never enters the draft regardless of
    who holds him. This matches what the v158 Draft Plans card already told the
    user at the player level.
  - **`pruneKeptFromBoard()` cleans boards the bug already polluted.** The bad
    names are in the owner's `localStorage`, so fixing the writer alone would
    have left them there forever. It runs from `renderFantasyFootball` (a no-op
    once clean, and it must run on render rather than once at boot because the
    board is also hand-editable), and the board note **names the players it
    removed** — a list that silently shrinks under the owner is worse than the
    bug.
  - **Non-destructive as before:** hand-added names the ranks don't know are
    untouched, and tiers the owner edited are never clobbered.
  - Verified against the real functions with a stubbed `localStorage` —
    **12 checks**: fresh auto-fill adds no keeper while still adding normal
    players, Chase Brown specifically absent, the owner's own keeper excluded,
    prune removing exactly the kept rows and being idempotent, a hand-typed
    name surviving, and an edited tier surviving an auto-fill. The v173
    300-draft sim (54,000 picks) still passes clean.
  - **Lesson for the next keeper-aware feature:** `LEAGUE_KEEPERS` now has FOUR
    consumers (turn-plan strikeouts, the mock sim pool, the Draft Plans card,
    the board auto-fill). Anything new that produces a list of draftable players
    must call `keptEntry` — grep for it before shipping.

- **🔒 Keeper sheet closed + 24 stale pro teams fixed (v173)** — the owner sent
  the commissioner's FINAL keeper sheet and reported (a) kept players still
  showing up in mock drafts and (b) "lots of players on wrong teams".
  - **One keeper was genuinely missing: Chris Olave (Samrizz, R5).** Every other
    row on the sheet already matched `LEAGUE_KEEPERS` exactly — all 11 other
    teams, both slots, every round. `LEAGUE_KEEPERS` is now **22** players.
    That single omission is the whole of the "names still in the pool" report:
    a keeper absent from the list is never pulled off the board, so Olave was
    draftable by any CPU team in every sim.
  - **24 team labels in `MOCK_POOL_RAW` were stale**, verified division by
    division (8 parallel subagents, one per NFL division, working from web
    search since the sandbox can't reach ESPN or any fantasy site). The
    headline moves: **A.J. Brown PHI → NE** (traded for a 2028 1st; he is an R1
    target in `TURN_ROUNDS`), **Rachaad White TB → WSH** (he is a *keeper*, so
    his label was wrong on the keepers card), **Tua Tagovailoa MIA → ATL**,
    **David Montgomery DET → HOU**, **Geno Smith LV → NYJ** with **Justin
    Fields NYJ → KC** (the same trade, cross-checked by two independent
    agents), plus Jakobi Meyers→JAX, Keenan Allen→IND, Najee Harris→NYG,
    Isiah Pacheco→DET, Jonnu Smith→GB, Chig Okonkwo→WSH, Christian Kirk→SF,
    Jauan Jennings→MIN, Jarquez Hunter→MIA, Rashid Shaheed→SEA, Darnell
    Mooney→NYG, Wan'Dale Robinson→TEN, Brian Robinson Jr.→ATL, Romeo Doubs→NE,
    Dontayvion Wicks→PHI, Emanuel Wilson→SEA, Younghoe Koo→NYJ, Jason
    Sanders→NYG.
  - **⚠️ Agent output is a lead, not a fact.** One agent blanket-confirmed
    "Tua Tagovailoa MIA" as correct off a stale depth-chart snippet while
    another agent, working a different division, reported Atlanta had acquired
    him. A direct search settled it (ATL). **When two divisions disagree about
    a player, or an agent confirms by omission rather than by evidence, verify
    it yourself before writing it in.** The A.J. Brown move was likewise
    re-checked directly because it changes an R1 target.
  - **3 players removed from the board** — undraftable, so offering them is
    worse than leaving a stale label: **Nick Chubb** (retired Aug 21 2026),
    **Jayden Higgins** (torn ACL, out for 2026), **Ricky Pearsall**
    (season-ending PCL surgery, Aug 1). Pool 227 → **224**, still well clear of
    the 180 picks a 12×15 draft needs.
  - **4 unsigned free agents relabelled `FA`** rather than deleted — **Stefon
    Diggs, Deebo Samuel, Austin Ekeler, Zach Ertz**. They have no 2026 team but
    could still sign, so they stay draftable with an honest label. The team
    string is display-only, so `FA` is safe (it is already what the generated
    filler players use).
  - **The Draft-Turn Plan's R6 group was stale as a consequence** — it listed
    Deebo Samuel and Brian Robinson Jr. as "100% available" targets. Deebo has
    no team and B-Rob is now Bijan's backup in Atlanta, so both were swapped for
    **Jaylen Warren** and **Jayden Reed** and the note says why. The rest of
    `TURN_ROUNDS` was deliberately left alone: its availability percentages come
    from measured sims (v156) and re-planning was not the ask.
  - Verified by driving the REAL `mockStart`/`mockSimRest` out of `app.js`
    across **300 full 12×15 drafts = 54,000 picks**: **0 duplicate picks, 0
    filler picks, 0 kept players ever drafted**, and all **6,600** keeper
    placements landing at the correct manager AND round.
  - ⚠️ Still unverified live: the sandbox reaches web *search* but not ESPN, so
    these are search-snippet confirmations. Spot-check the board on device.

- **🖥️ Desktop layout + collapse-all + mouse-reachable nav (v175)** — the owner
  uses the app on a PC as well as the phone, and two things were phone-only by
  construction:
  - **The tab rail was a horizontal scroller with no way to scroll it.** v163
    made `.tabs` one `overflow-x: auto` line, which a thumb swipes but a mouse
    cannot. On desktop (`min-width: 700px`) it now **wraps to a centered block**
    — there is room for all nine tabs, so scrolling isn't needed at all. And
    `wheelScrollsSideways('.tabs, .live-rail, .rail-leagues')` maps a plain
    vertical wheel to horizontal scroll on the three rails that still scroll,
    so a trackpad works without holding shift.
    - ⚠️ **SUPERSEDED in v187.** `.tabs` is a GRID now (5×2 on a phone, 9 across
      above 700px) and `.rail-leagues` is a vertical column, so neither scrolls
      sideways any more. `wheelScrollsSideways` is still called on all three
      selectors but only ever does work on `.live-rail` — it no-ops when a rail
      doesn't overflow.
  - **AI Picks and The Board were one 1500px-wide column.** At `min-width:
    860px` both become a **two-column grid** (`.brd-card` children side by
    side; everything else spans `1 / -1`), the backtest cards reflow with
    `auto-fit`, and prose/notes are capped at 760px so a sentence doesn't run
    the whole width. `.ai-flow { display: block }` is the mobile base so the
    grid only ever exists on desktop.
  - **Collapse all / Expand all** button (`.sec-all`) in AI Picks — the ladder
    is long and the owner wanted one control instead of nine chevrons. It
    writes through `setSecState`, so its result persists like a manual toggle.
  - ⚠️ **Layout test lesson:** the first cut asserted every non-card element was
    full *width*, which failed on the deliberately capped prose. The real
    signature of "parked in a column" is the **left-edge offset**, not the
    width — assert the thing you actually mean.
  - Verified in headless Chromium at 390px and 1280px in both themes —
    **32 checks** on the desktop layout plus the existing 105/53/44/40/16/10/14
    suites still green.

## ⏳ Open measurements — read these BEFORE touching model constants

CBB (v384): new research model; prospective validation is collecting. Review
coverage, winner calibration, neutral/home splits, early-season priors and
margin/total bias before promotion. The 2025–26 holdout is already used for
evaluation and must not become a tuning sample. See `docs/CBB_MODEL.md`.

Several fixes are shipped but **unverified against results**, because the data
that would verify them didn't exist when they shipped. The repo's method is
*measure, then fit* — and never refit on a sample the change itself produced.
So: let the games run, hit **📋 Copy my record data** (AI Picks → Model Report
Card), and read the numbers below before changing any weight.

> **⚠️ v184 changed what's IN the record.** From v184 the app logs EVERY
> posted game, not just the ones the owner opened, so the sample after that
> ship carries far more near-even and low-interest games than the sample
> before it. Split by date at the v184 ship before comparing any win% across
> it — a fuller test will otherwise read as a worse model.

**Earliest useful re-read: ~14 September 2026** (two weeks of games after the
v171 fixes shipped on 30 Aug). Sooner than that and every split is noise.
Each row's full reasoning is in the version entry it names — this table is the
index, not the argument.

> **This is already scheduled — nobody has to remember it.** A one-shot Routine
> (`trig_01MpcJyXPQSzJcTiDYL1j9Ns`, "Sports-Hub: re-read the model record
> (v171 fixes)") fires **14 Sep 2026 13:00 UTC** into a fresh session, with
> push + email notification. It carries this checklist in its prompt and knows
> to ask the owner for the export first. **The record lives in localStorage on
> the owner's phone, so no session can read it unaided** — the export button is
> the only way it ever gets off the device. If you re-run this analysis
> earlier, cancel or re-date that Routine so it doesn't ask twice.

> ### 🏈 The football read happens on the 1 OCT monthly run — owner's call
> The first honest NFL + CFB calibration read is **due on the 1 October monthly
> brainstorm run** (`trig_01Lt5NNcSbV45JgMVy4t5DA3`, fires 15:00 UTC). Whichever
> session picks that up: **do rows 8 and 9 below as part of that run** — ask for
> the export first, same as always.
> - ⚠️ **Sample-size caveat the owner accepted knowingly.** NFL kicked off
>   **10 Sep**, so 1 Oct is only ~3 NFL weeks (~40-50 graded picks); the
>   suggested date was 13 Oct (~5 weeks). The owner chose 1 Oct. **So treat the
>   NFL per-bucket splits as directional, not conclusive** — with n that small a
>   single bucket can swing 20 points on noise. CFB is in better shape (~5 weeks
>   by 1 Oct, season opened 29 Aug). **State the n beside every football number
>   and do not refit a constant off a bucket with n < 20.**
> - ⚠️ A leftover one-shot Routine (`trig_01JfgLp1EKrAkRmH3SsxDkT3`, "first NFL
>   + CFB calibration read") is still dated **13 Oct** — it needed owner approval
>   to re-date or delete and did not get it on 1 Sep. If it fires after the work
>   is already done on 1 Oct, that's a duplicate: say so and delete it.

| # | What to read | Where | Ships as fixed? | What "it worked" looks like |
|---|---|---|---|---|
| 1 | **Model total vs the book** | Report Card → Totals (the *all priced games* row, not the picks-only one) | v171 `MLB_SP_ERA` 4.10→4.30 | near **0.00 runs**. Still ~+0.3 → the anchor needs more. |
| 2 | **OVER / UNDER split** | same section | same fix | moves off **74% OVER** toward even. It was 73% at v159 and 74% at v170 — park factors did NOT fix it. |
| 3 | **50–54% bucket, home vs away** | export, split by side | v171 `HR_GAP` + `homeEdge` 0.12→0.24 | away picks stop going **6-14 (30%)**. This is what pointed at both v171 bugs. |
| 4 | **Overall calibration gap** | Report Card → By confidence | v171 | better than **−6.1** at n=109, and the buckets become *ordered* (they are not today: 50–54 wins 27.8%, 55–59 wins 75%). |
| 5 | **Record by tier** | Backtesting → Record by tier | v164 stored `gp`/`tr` | reads a real W-L instead of "collecting". **Do not touch `EDGE_BAR` before this has ~20 graded picks.** |
| 6 | **ATS record** | Backtesting → by sport | v171 fixed grading (`:s` was never stripped, so ATS never graded at all) | any non-zero number. `PD_SD` (13.5/16.5) and `ATS_EDGE_MIN` (2/3) are guesses and are the first things to re-fit. **v204: read the "margin vs the book" row (every priced game) FIRST, never the picks-only row** — CFB read −11.8 on picks, and 19 of 19 spread picks were the dog. That is what v205's rating is fitted against. |
| 7 | **Sharp money split** | Report Card → 💰 Sharp money | v160 stored `sh`; **v200 fixed why it never grew** | **Read the new "Splits feed live at pick time" row FIRST.** Until v200 the recorder logged the whole slate on an 8s leash against a 30-60s cold start, so ~99% of picks were made blind — 6 graded sharp picks at n=400+. It needs 20+ graded picks made with the feed live, and **only picks dated after the v200 ship count**; the 6 before it are a different population. If the coverage row is still near 0 a week after v200, the backend is not answering at all and the factor is dead weight, not unproven. |
| 8 | **🏈 NFL live-market validation** | export, filter `s: 'nfl'` + `d >= 20260910`, then split at v231 | **⚠️ SUPERSEDED in v231:** moneyline/spread/total coefficients were fit chronologically on 2017–2023, selected on 2024 and tested once on untouched 2025 finals | The remaining question is betting performance: ROI and CLV require exact stored prices. Keep n beside every live-season number and do not refit from a thin 2026 bucket. **Every NFL pick before 10 Sep 2026 still predates BOTH the v83 confidence meta AND the v138 leak fix. Exclude it.** **10 Oct 2026 read (v231 cohort, since 16 Sep):** ML 22-22 (50.0%, n=44) vs 62.5% stated; 50–59% bucket 7-15 (31.8%, n=22); 60%+ 15-7 (68.2%, n=22); spread 22-17 (56.4%, n=39); totals 9-14 (39.1%, n=23; overs 6-10); totals pooled across all model versions in Supabase 28-68. Action: v303 no-bet labels, no refit. **Re-read on the 1 Nov run:** refit NFL ML calibration only if 50–59% is still < 40% at n ≥ 40; drop the label if it reads ≥ 50%. |
| 9 | **🎓 CFB calibration + first ATS sample** | export, filter `s: 'cfb'` + `d >= 20260829` | **v205 rebuilt the CFB margin** (team rating, margin-primary) | **Split at the v205 ship** — the 19 picks before it were 19/19 dogs off a model that could not see the FBS/FCS gap; they are a different population. After it: read `sportshub:marginbias` (v204) FIRST — mean favourite-oriented error near 0 and dog-side well under 100% says the rating prices the market; then the ATS W-L says whether it beats it. `CFB_TIER_PTS` / `CFB_MARGIN_K` are the constants to refit, from the instrument, never from the picks. **10 Oct 2026 read (after v205):** ML 69-14 (83.1%, n=83) vs 78.9% stated — slightly under-confident, no action; spread 36-31 (53.7%, n=67), barely above break-even. Re-read on the 1 Nov run. |
| 10 | **🎓 CFB total lean (v318 offset)** | Supabase `ai_predictions`, `sport='cfb'`, `market='total'`, `model_version='v239'`, `snapshot->'features'->'cfbTotal'` IS NOT NULL | v318 `CFB_TOTAL_OFFSET` 2.6 | model − line near **0** (was +2.58), OVER share near half (was 57/64). Compare projection − final to the book's own line − final, never alone. Rows WITHOUT `cfbTotal` are the pre-change sample; never refit on the post-change rows. |

**Known and deliberately NOT fixed:**
- **`MIN_EDGE_GAP`** — edges are **18-21 (46.2%)** all-time, under the 52.4%
  break-even, and that is now two independent samples (v159: 44.7%). Still not
  enough to move the bar on: the fix is to find out *why*, not to raise the
  threshold and hope.
- **CFB carries the same shrink mismatch v171 fixed for MLB** — `homeEdge` 0.42
  × `MODEL_SHRINK.cfb` 0.8 = an effective **58.3%**, not the ~60% its comment
  claims. Left alone because there are **zero graded CFB results**. Fix it the
  same way MLB's was — from a sample, not from the comment.
- **7 soccer entries** (World Cup, league removed in v125) still count toward
  the all-time headline record.
- **⚠️ SUPERSEDED in v231: NFL had no calibration shrink and every weight was
  open.** It no longer uses `MODEL_W.default`; `nfl-model.js` holds the three
  chronologically fitted market paths. `MODEL_SHRINK.default` remains live for
  the archived fallback. ⚠️ SUPERSEDED in v295 for NBA: the fitted shared NBA
  engine bypasses this fallback and has its own historical holdout.

## 🗓️ Monthly brainstorm log

A recurring Routine (`trig_01Lt5NNcSbV45JgMVy4t5DA3`, **1st of each month,
15:00 UTC**, fresh session) runs an improvement brainstorm — the owner's
standing ask: *"once a month brainstorm how we can improve for next year, make
yourself better."* Keep this log to a few lines per run so the next one starts
with continuity instead of rediscovering the same things. **Append, don't
rewrite.**

- **1 Sep 2026** — App had moved **v152 → v193 in a month** (palettes, CFB tab,
  betting board folded into slates, RED ALERT tier, full-slate logging, and the
  v171 model-bug fixes). *Lesson: never trust session memory over the changelog
  — re-read this file first, every time.*
  - **Verified season-readiness for NFL kickoff (8 days out) and found nothing
    broken**: `footballSeason()` → 2026, `NFL_KICKOFF` = a real Thursday
    (10 Sep), `SEASON_MONTHS` correct for nfl/cfb/mlb, preseason purge window
    right. Don't re-check these in October; they're computed, not hardcoded.
  - **Shipped no code, deliberately.** Everything worth doing was either blocked
    by this file's own measure-first rule (model constants — the 14 Sep re-read
    hadn't happened), a real build (QB-status signal), or unverifiable from the
    sandbox (contract signings). Inventing work to look productive is how the
    calibration got wrecked the first time.
  - **Ranked list carried forward** (biggest first): (1) the NFL-shrink open
    decision — see the bullet above; (2) the football calibration read, now
    booked for the 1 Oct run; (3) **QB-status signal for NFL — the single
    biggest known model gap**, since a backup-QB start is the largest line-mover
    the model cannot see (needs depth-chart + injury per game; real build, needs
    on-device verification); (4) `CONTRACT_WATCH` staleness — contract-year guys
    who have since signed should move to the `paid` group (needs web search, and
    v173 is the precedent for *verifying rather than trusting* an agent snippet);
    (5) fantasy-baseball revival prep — **not timely until ~Feb 2027**.
  - **Unanswered question for the owner, still open:** did the fantasy draft
    happen, and did the keeper / draft-turn / mock-draft stack hold up? That
    decides whether the draft tools get more investment or go dormant like
    baseball. Ask again if it's still unanswered.


- **🚨 Desktop layout — AI Picks was scattering itself across columns (v173)** —
  the owner sent a photo of the app on a PC: a narrow strip of content with
  three columns of whitespace beside it. Root cause: **`#ai-picks` carried
  `class="games-grid"`** (`repeat(auto-fill, minmax(250px, 1fr))`), a grid built
  for game cards. That was fine when the tab WAS a grid of cards, but v164 made
  it a ladder — heading, note, cards, panel, read top to bottom — and a
  multi-column grid drops those into whatever cell comes next. A section
  heading landed in column 2 while its cards landed in column 4.
  - `#ai-picks` is now `.ai-flow`: a plain block on phones, and on **≥860px** a
    two-column grid where **only `.brd-card` sits in a column** — everything
    else (`grid-column: 1 / -1`) spans, so a heading can never be separated
    from the cards it introduces. `#home-board` gets the same treatment, which
    turns The Board into an actual two-across board instead of full-width
    strips with one line of text in each.
  - `.bt-wrap` becomes `auto-fit, minmax(300px, 1fr)` on desktop, so the three
    backtest cards sit side by side rather than stacking as wide thin bands.
  - Long prose (`.brd-note`, `.ai-note`) is capped at **760px** — a 940px line
    of body text is past comfortable reading length.
  - **Phone layout is untouched** — every rule is behind `min-width: 860px`,
    and the suite asserts cards stay full width at 390px.
  - ⚠️ **The test that matters checks the LEFT EDGE, not the width.** The first
    version asserted every non-card element was as wide as the container, which
    failed on the deliberately capped prose. What actually indicates the bug is
    an element *parked in a second column*, i.e. offset from the container's
    left edge.
  - Verified — **32 checks** at 1440/1024/760/420/390px: no heading or note
    offset into a column, cards two-across on desktop and full width on a
    phone, the first heading preceding the first card, `#ai-picks` no longer
    carrying `games-grid`, plus the existing desktop-nav checks.

- **Collapse-all + desktop nav (v172)** — two usability gaps the owner hit:
  - **⌄ Expand all / ⌃ Collapse all on AI Picks.** The tab is a long ladder and
    v166 folds most of it by default, so opening (or closing) it a section at a
    time was tedious. `wireSectionToggle(panel)` runs from `applySections`, so
    the label is derived from the CURRENT open/closed count on every render —
    the AI tab rebuilds its sections constantly (async trends, a sport change),
    and a remembered label would go stale. The action is whatever is not
    already true of every section, so one tap always changes something and a
    half-open tab has an unambiguous next step. Each section is set with
    `persist:true`, so a bulk choice survives exactly like an individual tap.
    **A tab opts in just by having a `.sec-all` button in its markup** — there
    is no list to keep in sync. Hidden below 2 sections.
  - **🚨 On a PC the tab rail was partly unreachable.** v163 made it a
    one-line horizontal scroller with `scrollbar-width: none` — fine on a phone
    (swipe), broken with a mouse: no sideways gesture, no visible scrollbar, so
    Fantasy/Labs/About simply could not be reached. ⚠️ **SUPERSEDED in v187 —
    the rail is a grid now and cannot cut off at any width; see that entry.**
    Two fixes: **above 700px
    the rail wraps** (`flex-wrap: wrap`, no overflow) so nothing is ever
    off-screen — wrapping rather than a wider single line means it can't cut
    off whatever the labels or font do — and **`wheelScrollsSideways()`**
    translates a vertical wheel into horizontal scrolling on `.tabs`,
    `.live-rail` and `.rail-leagues` for narrow desktop windows. It only claims
    the gesture while the rail actually overflows AND the scroll actually
    moved, so a trackpad's real horizontal swipe still works and the page keeps
    scrolling once the rail hits its end.
  - Verified — **33 checks**: the toggle (expand → collapse → expand, the label
    flipping, aria-expanded, persistence across a tab switch and a reload, the
    half-open case, and no stray control on other tabs) and desktop nav at
    1280/1024/760px (no overflow, no tab cut off, the LAST tab clickable) plus
    a 420px window where the wheel scrolls the rail and is not swallowed at
    the end.

- **🚨 Two model bugs found by measuring, not guessing (v171)** — the owner
  asked to fix the totals OVER bias and to work out why low-confidence picks
  lose. Both traced to concrete errors, neither to a weight that needed taste:
  - **`MLB_AVG_ERA` was a starter anchor set to the LEAGUE figure.** The comment
    said "league-average starter ERA"; the value 4.10 is the league-wide ERA,
    which includes relievers and runs lower than starters'. So every game got a
    spurious `(0.2 + 0.2) × 0.6 = +0.24` runs. Renamed **`MLB_SP_ERA = 4.30`**.
    Sizing check from the export: 32 of 43 totals picks OVER is **p = 0.0019**
    against 50/50, and inverting that split for a normal proj−line error gives
    a bias of **+0.28 to +0.40 runs** at sd 1.0–1.25 — the same order this
    error produces.
  - **🚨 Home field was broken twice over, and the second one is the lesson.**
    (a) Once both teams had 10+ home/road games `shrink` hit 1 and the generic
    home edge was **dropped entirely**, leaving only `w.split × (homeWP −
    roadWP)`. But that raw difference IS the league's own home/road gap for an
    average pair, so it delivered **51.0%** where MLB home teams win ~53%.
    Fixed with **`HR_GAP`** (mlb 0.06): the split is centred on the typical gap
    so it measures the pairing's deviation, and the home edge always applies.
    (b) The test then showed **51.5%, not 53%** — because **`MODEL_SHRINK.mlb`
    (0.5, v138) multiplies the whole factor sum**, halving a `homeEdge` that
    v126 had calibrated to exactly 53% *before the shrink existed*. Two changes,
    each right on its own, silently cancelling across sessions. `homeEdge` is
    now **0.24** so the POST-shrink figure is the intended 53%.
    **Every weight in `MODEL_W` is a pre-shrink coefficient — a note now says
    so in both places.** CFB has the same mismatch (0.42 → an effective 58.3%,
    not the ~60% its comment claims) and is deliberately left alone: no graded
    CFB results yet.
  - **What the record showed:** in the 50–54% bucket, AWAY picks went **6-14
    (30%)** while home picks went 7-6. That is the signature of an
    under-weighted home edge, and it is what pointed at both bugs.
  - **🚨 ATS picks never graded (v164 regression, mine).** `gradePending`
    stripped only `:t`, so a `:s` ATS entry looked up a game id that doesn't
    exist, silently failed, and was purged at the 14-day cutoff. The live path
    in `renderPredictions` graded them fine, which is exactly why the tests
    missed it — they exercised the wrong path. Now strips `/:(t|s)$/`.
  - **🚨 The bias instrument was measuring the threshold, not the model.**
    v159's `pt` is stored only on graded totals PICKS, and a pick exists only
    when |proj − line| already cleared `TOT_EDGE_MIN` — a truncated sample that
    overstates the skew by construction. New **`recordTotalBias`** samples every
    priced MLB game (one per game id, 30-day purge, `sportshub:totbias`) and
    `totalBiasStats()` feeds an honest row in the report card, with the old
    picks-only figure relabelled beside it. **Next session: read that number to
    see whether `MLB_SP_ERA` fixed it.**
  - Verified — **10 checks**: two identical average teams pricing at 53.0% (the
    quantitative assertion that caught the shrink interaction), the home-field
    factor surviving a full sample, the bias recorder deduping by game and
    ignoring junk, and both market suffixes stripping to a game id.

- **🚨 Record re-read at n=433 — the v159 calibration conclusion did NOT hold
  (v170)** — the owner exported the live tally again. What it says, and the
  correction it forces:
  - **v159 recorded that post-v138 picks were nearly calibrated** (gap −2.2,
    Brier .2311 beating a .2400 base-rate baseline) on **n=80**. At **n=109**
    that is gone: post-v138 MLB is **56.0% actual vs 62.0% claimed (−6.1)**,
    Brier **.2435** against an always-56% baseline of **.2464** — statistically
    indistinguishable from quoting a constant. **The shrink helped (pre-v127
    was −24.6) but the model is still overconfident, and v159's read was an
    artefact of a smaller sample.** Do not cite it.
  - **Confidence is not ordered.** Post-v138, by bucket: 50–54% wins **27.8%**
    (5-13), 55–59% wins **75%**, 60–64% wins **45.5%**, 65–72% wins **68.4%**.
    Higher confidence does not mean more likely to win. Per-bucket n is 18–38 so
    individual rows are noisy, but the least-confident bucket losing 5-13 is a
    real signal that near-even games carry a systematic bias worth finding.
  - **Headline vs reality:** all-time reads 241-149 (61.8%), but **130 of those
    are unlabelled legacy entries** that went 94-36 (72.3%) under the old leaky
    `teamProfile`. The honest MLB number is **143-111 (56.3%)**.
  - **Edges: 18-21 (46.2%)**, still under the 52.4% break-even, consistent with
    v159's 44.7% at a larger n. `MIN_EDGE_GAP` still should not be touched on
    this evidence — but it is now two independent samples saying the same thing.
  - **🚨 The OVER bias is UNFIXED.** Totals are 20-23 with **74% of picks OVER**
    (32 of 43) — essentially unchanged from v159's 73%, so v138's `MLB_PARK`
    did not solve it. The standing hypothesis remains the best lead:
    `MLB_AVG_ERA` is a hardcoded 4.10 league anchor, but the ERAs compared
    against it are STARTERS' ERAs, whose population mean sits above league
    average — so `matchupFactor` adds runs on average instead of centring.
  - **Sharp money: 3 graded picks.** Nothing to conclude; the factor is still
    unmeasured.
  - **NFL: ZERO entries in the whole record**, which is why `clearNflPreseason`
    is preventive rather than corrective — it removes nothing today.
  - **7 soccer entries** still count toward the all-time headline even though
    the league was removed in v125.

- **🏈 NFL preseason cleared from the record (v170)** — owner ask: make sure
  preseason doesn't count before Week 1. Audit first, because most of it was
  already right:
  - **The model was already clean.** `teamProfile` drops preseason games
    (`isPreseasonEv`, v145), AI Picks refuses to pick them, the game modal sits
    them out (v146), and every core stats/leaders URL is `/types/2/` — regular
    season only. Nothing needed fixing there.
  - **The stored RECORD was not.** `sportshub:aitally` still held NFL entries
    from before those guards existed. **`clearNflPreseason()`** drops NFL
    entries — graded and pending, moneyline/ATS/totals alike — dated in the
    **July 1 → kickoff window**, on every load.
  - **Last season is KEPT — the owner's explicit call.** The first cut wiped
    everything before kickoff so the season would open 0-0; asked whether to
    keep prior seasons, the answer was keep. Worth knowing when reading that
    record: every NFL pick in it predates the v138 look-ahead fix and the v83
    confidence meta, which is why `CONF_CAP.nfl` is a flat **85** guess rather
    than a fitted number. It is history, not calibration data.
  - **Surgical and idempotent:** only entries inside that window are ever
    removed, so it can run every load and can never touch an in-season result,
    last season's playoffs, or any other sport. MLB's 400+ graded picks — the
    data the model was actually tuned on — and CFB are untouched.
  - The window is derived from `NFL_KICKOFF`, a hand-maintained constant, so
    each new season clears that season's preseason once the date moves forward.
  - ⚠️ **Test fixtures must seed NFL history IN season.** This runs at boot and
    rewrites localStorage, so a suite seeding NFL results in August watches its
    own fixture disappear — which is exactly what happened while writing it.
  - Verified — **16 checks**: preseason moneyline/ATS/pending entries dropped,
    last season and Week 1 kept, February playoffs and a June stray kept, MLB
    and CFB untouched, the by-sport records reflecting the survivors, and
    idempotency.

- **⚠️ SUPERSEDED in v259: this is Observed line movement, not sharp money. Each quoted side is counted only when its own price shortens; lengthening does not imply a move toward the unquoted opponent. 🔪 Sharp Action — moves per side (v167, backend `b12-move-history`)** — the
  owner sent a screenshot of a paid product showing *"Under: 6 sharp moves ·
  Over: 0"* and asked for the same read. **We cannot reproduce that**: it is
  steam detection across a dozen sportsbooks polled continuously, and this app
  has neither the feed nor the uptime. Two weaker-but-real reads ship instead,
  each labelled for exactly what it is:
  - **Count the moves we actually saw.** `trackLines` already recorded a line
    change per game — but only `first` and `last`, which cannot answer "how many
    times". It now keeps a bounded **`hist`** (`HIST_MAX` 40) of every observed
    change, and **`countMoves(hist)`** tallies direction: total down = toward
    the Under, a shortening moneyline = money on that side, spread by sign.
    Rendered as the per-side bars the screenshot showed.
  - **🚨 Moneylines move in PAIRS**, so reading both sides scored every move
    twice (caught by test: 4/2 where 2/1 was right). `countMoves` counts a
    moneyline move **once**, from the home price, falling back to the away
    price only when ESPN sent no home number — routine on MLB, whose
    scoreboard often carries no raw moneylines at all.
  - **Read the books against each other** (`bookLines`/`bookConsensus`). ESPN's
    summary carries **`pickcenter`, an ARRAY of providers** — the app was taking
    the first entry and discarding the rest. Where 2+ books are listed it now
    reports how many moved each way (when per-book `open` exists) and otherwise
    how the books are split across numbers right now. One book is not a
    consensus, so it returns null and the card falls back to the move counter.
  - **Backend `b12`:** the daemon already kept 50 snapshots per game, but
    `/api/betting/{sport}/report` only exposed `first`/`last`/`n` — the history
    was thrown away at the API boundary. It now sends a trimmed **`hist`**
    (`MOVE_HIST_MAX` 24) plus the numeric **`sp`** spread on each snapshot.
  - **Why the device history matters more than the backend's:** Render's free
    tier stops the container after ~15 min idle and `_LINES` is in-memory, so
    the poller only runs while someone is using the app and every cold start
    wipes it. The device record is the one that persists, and both sources feed
    the same counter via `moveHistory()`.
  - **🚨 Backfill from `first`+`last` (v167.1).** The first cut required
    `hist.length > 1`, and `hist` only starts filling on the NEXT change after
    the upgrade — so a game the app had watched move all day (the owner's
    screenshot: `BOS -116 → -141`, recorded under v166) counted as **zero
    moves**. `moveHistory` now synthesizes a two-point history when a record
    carries only `first`/`last` and they differ, which also covers the backend
    until `b12` is actually deployed. `snapsDiffer` compares a field only when
    **both** snapshots carry it, so a value appearing for the first time (a
    v166 record has no `sp`, a v167 one does) is the app learning something,
    not the line moving.
  - **🚨 PRE-GAME ONLY (v169 / `b13`).** Once a game starts the book posts LIVE
    in-game prices that track the score — that is the game happening, not money
    moving on it, and appending them would bury the pre-game read entirely (a
    late blowout drags the price hundreds of points). Both recorders now stop
    at first pitch: `trackLines` skips anything not `scheduled`, and
    `_snap_lines_once` skips any event whose status state isn't `pre`. What was
    already stored **stays**, so the pre-game history is still there to look at
    during and after the game, and the card says so.
  - **The favourite is now derivable from the details string** (v169). MLB
    often ships no raw moneylines AND no `favorite` flag, leaving `favName`
    null — which silently darkens the de-vigged market probability, the edge
    sizing that keys off it, and the move counter. `normOdds` falls back to the
    abbreviation in the details text ("BOS -141" → BOS is favoured), and
    `moveHistory`'s enricher fills a missing side as well as a missing price.
  - **Honest by construction:** the card says "this undercounts" and names its
    source (server snapshots vs this device). It renders nothing at all when
    neither source has anything.
  - **🚨 The counter was blind on all of MLB (v169).** The reported card read
    *"No line changes seen yet across 2 checks"* directly under the app's own
    `📈 BOS -116 → BOS -141`. Cause: ESPN's MLB scoreboard sends **no raw
    moneylines** — `hML`/`aML` are null and the price exists only inside the
    `details` string. `countMoves` read only `hML`/`aML`/`ou`/`sp`, so the one
    market MLB actually publishes was never examined. Snapshots now store
    **`dML`** (the favourite's price, already dug out by `normOdds`) and
    **`fh`** (which side is favoured), and `countMoves` reads them: a shorter
    price = money on the favourite. A snapshot pair where the favourite
    **flipped** is skipped — the two numbers describe different teams.
    `moveHistory` also **parses `details` at read time** for pre-v169 records
    and for everything the backend sends, using the game object to map the
    abbreviation to a side, so existing records count immediately.
  - **`pickcenter` ANSWERED for MLB (v168/v169): exactly ONE book.** The
    multi-book comparison therefore never renders there, and the v168 note
    saying so was dropped — true once, noise on every card after. The code is
    **kept**: football quotes far more books and whether `pickcenter` carries
    several for NFL/CFB is still unverified. Worth checking in season.
  - ⚠️ **`pickcenter`'s shape beyond MLB is UNVERIFIED** — the sandbox can't reach
    ESPN, so provider count and open/current sub-objects were coded defensively
    against several plausible shapes but never confirmed. **On-device check: set
    localStorage `sportshub:debugbooks` to `'1'` and open any game** — the
    console prints the raw providers and what got parsed out. If ESPN sends one
    provider with no opener, the multi-book half silently doesn't render.
  - Verified in headless Chromium — **40 checks**: the direction counter (both
    ways on all three markets, the pair-counting fix, empty and single-entry
    histories), the consensus reader (moves with openers, the split-across-books
    fallback, single book, absent `pickcenter`, junk providers), the device
    history accumulating, the pre-v167 first+last backfill counting its move,
    a newly-populated field NOT counting as one, the MLB details-only path
    (both directions plus a flipped favourite being skipped), live prices NOT
    being recorded while the pre-game history stays visible mid-game, the card
    naming its source, and the card being absent entirely with no data. No
    console errors.

- **The rail became the slate · league filters · collapse-by-default (v166)** —
  three owner asks in one change, and one of them needed a decision:
  - **🚨 "Remove Today's Games from Home — they're all at the top now."** They
    weren't. The v163 rail was **live games only**, so deleting the Home slate
    would have meant that at 10am, with nothing in progress, the app showed no
    games anywhere. So the rail was widened to carry the **whole day**: live
    first (your teams ahead of the rest), then upcoming by start time, then
    finals — the same live → upcoming → finished order the Home slate used, so
    the reading order didn't change when it moved up. Cards are state-aware
    (`.lrc-live` / `.lrc-scheduled` / `.lrc-final`): live keeps its gamecast,
    upcoming shows start time + TV + the posted line, finals show the result
    with the winner highlighted. The rail now hides only when the day is
    genuinely empty. `RAIL_SPORT_CAP` (30) keeps a college Saturday bounded.
  - **⛳ Golf survived the removal.** It was rendered *inside*
    `renderHomeByLeague`, so deleting that function would have silently removed
    golf from the entire app. A leaderboard has no score line and nothing to
    tap, so it never belonged in a rail of scores — it's now its own
    `#home-golf` section (`renderGolfHome`). `renderHomeByLeague` and
    `addGolfHomeSection` are gone.
  - **🔵 League filter bubbles** (`#rail-leagues`, `paintRailLeagues`) — one
    small pill per league with games today, directly under the rail, with a
    game count. ⚠️ **MOVED in v187:** they are a narrow COLUMN inside
    `#rail-wrap`, to the left of the rail, not a row under it. Everything else
    in this bullet — the filled/hollow semantics, `sportshub:railoff` storing
    only the OFF leagues, the 2+ league gate, the all-off message, pips
    ignoring the filter — is unchanged. Filled = showing, hollow = hidden; state in
    `sportshub:railoff`, storing only the OFF leagues so a league you've never
    touched is on by default. The row **only appears with 2+ leagues playing**
    (with one league it'd just be a button that hides everything). Turning all
    of them off says *"All leagues hidden — tap a league above"* rather than
    going blank, and the row stays put so it's undoable. **Tab pips ignore the
    filter** — hiding a league from the rail is a display choice and shouldn't
    make a live game invisible everywhere.
  - **Collapse-by-default** — `SEC_OPEN_DEFAULT` is now **1** for every tab (was
    2 for the team tabs, Infinity elsewhere): each tab opens its top section as
    the quick view and folds the rest.
    - ⚠️ **SUPERSEDED in v211 — the owner reversed this.** Every section on
      every tab starts EXPANDED again (`SEC_OPEN_DEFAULT` is `{}` with an
      `Infinity` fallback). The `acc-open` class and the sections that carry it
      still exist but no longer distinguish anything. Sections that ARE the summary carry
    `acc-open` and stay open wherever they sit: **My Teams**, **🎲 The Board**,
    **🔥 Best Bets**.
  - **🚨 Section state now stores BOTH open and closed** (`setSecState`, 1/0).
    v165 stored only "closed", which was fine while everything defaulted open —
    but now that most sections default *closed*, "the owner opened this one" is
    a choice that has to persist too. An absent key still means "use the tab's
    default".
  - Verified in headless Chromium at 390px in both themes — **53 checks**: the
    full-day rail (counts per state, live → upcoming → final ordering, favorite
    first, `–` for unplayed, winner highlighted on finals), the filter bubbles
    (one per league, counts, size, hollow/filled, aria-pressed, games actually
    disappearing, surviving a reload, refilling, the all-off message), Today's
    Games gone with The Board and golf intact, and the new collapse defaults
    plus open-state persistence across a reload. The v165 section suite (44)
    and the v164 market suite (98) still pass. No console errors.

- **Every section folds, and remembers (v165)** — the owner noticed the Fantasy
  tab had no way to collapse anything. `makeAccordion` had existed since v60-odd
  but was only ever called on four tabs (Eagles, Red Sox, NFL, CFB); Fantasy —
  the longest tab in the app — plus Home, AI Picks and the trends sections were
  never wired up. Now a single **`applySections(tab)`** runs after every tab
  render (from `showTab`), so nothing can be missed, over `.section-title`,
  `.lad-sec` and `.ai-section-head`.
  - **State persists** (`sportshub:secs`). Fantasy's sections finish rendering
    asynchronously and repaint constantly, so a collapse that pops back open on
    the next repaint isn't a collapse. Only **collapsed** sections are stored,
    so untouched sections follow the tab default and newly added sections
    appear open.
  - **The key is the heading's TEXT, not its id** — `injectJumpNav` assigns
    *positional* ids (`fantasy-sec-3`) to headings that lack one, and those
    shift whenever an async section lands earlier or later, which would
    reattach a saved state to a different section. A real id from the markup is
    used when there is one (`AUTO_ID` tells them apart).
  - **The content walk stops at any sibling that contains its own heading.**
    Several sections render into their own wrapper (`#home-board`,
    `#fantasy-waivers`, `#fantasy-strength`…) — without this, collapsing "My
    Teams" would have taken 🎲 The Board down with it.
  - **Clicks on controls inside a heading don't fold the section** (the League
    heading carries a Standings/Power toggle). The chevron is now a real
    `<button>` with `aria-expanded`, so sections are keyboard-reachable; the
    heading itself stays a heading, because `role="button"` on an element that
    contains a button would be invalid.
  - **`.no-acc`** marks a page title that is not a section: "Fantasy Tracker"
    (its "body" is the sport chip row) and "🤖 AI Picks — Today" (the record
    line). Folding either would hide a control, not content.
  - **Defaults are unchanged** — `SEC_OPEN_DEFAULT` keeps Eagles/Red Sox/NFL/CFB
    at "first two open", and every other tab starts fully expanded, so turning
    this on hides nothing the owner was used to seeing. Labs and About are a
    single short card each with no `.section-title` at all; there is nothing
    there to fold and a chevron on a five-line card is noise.
  - Verified in headless Chromium at 390px — **43 checks**: chevrons on every
    tab that has sections, collapse → persists across a tab switch **and** a
    full reload → re-expanding clears the stored override, the nested-control
    guard, heading-text clicks still toggling, the Eagles default preserved,
    the jump nav surviving collapsed sections, and Labs/About correctly having
    nothing to collapse. No console errors.

- **📐 Three markets, tracked apart — ML · spread · totals (v164)** — the owner
  asked for an against-the-spread record for NFL and CFB ("spread matters a lot
  more in football than it did in baseball"), then for totals to be a first-class
  citizen everywhere too. The model now plays and grades **three separate
  markets**, and they are never blended:
  - **Moneyline** — unchanged. Same pick, same confidence, same `probHome`.
  - **📐 Against the spread** (`atsCall`, football only via `ATS_SPORTS`). The
    projected margin is derived from the model's OWN win probability rather than
    rebuilt from scoring rates — `margin = PD_SD[sport] × Φ⁻¹(pHome)` via
    `projMarginFor`/`invNorm` (Acklam) — **so the ATS call can never contradict
    the moneyline call**. ⚠️ **SUPERSEDED for CFB in v205:** the direction is
    reversed there — a team rating produces the margin and `pHome = Φ(margin /
    PD_SD)` is derived from it. The never-contradict property is kept (both
    still come off one number); only which number is primary changed. NFL
    still works as described here. `PD_SD` (nfl **13.5** / cfb **16.5**) and
    `ATS_EDGE_MIN` (nfl **2** / cfb **3**) are the only new assumptions and are
    the first things to re-fit once there's a sample. Stored `:s` / `a:1`,
    graded by `atsResult` (home covers when `homeMargin + homeSpread > 0`; an
    exact push is dropped ungraded).
  - **🎯 Totals** — now tiered on the same ladder as the moneyline, in units of
    the sport's own floor (2× floor = best bet, 1× = edge), rendered as full
    cards instead of one-line text rows, and split **per sport** in the report.
  - `normOdds` gained a numeric, **home-oriented `spread`** (negative = home
    favored), from ESPN's own `spread` field or parsed out of the details string
    and flipped by abbreviation. Magnitude-gated so an MLB moneyline details
    string ("SEA -231") is never mistaken for a spread.
  - `tallyStats` returns `aw/al/an` (ATS) beside `tw/tl/tn` (totals);
    `tallyDetails` adds `atsBySport` and `totalsBySport`. The AI stat bar is
    **five tiles** (Moneyline · vs the line · Spread · Totals · Plays today) and
    the header line reads `ML … · vs line … · ATS … · totals …`.
  - **Why kept apart:** a model can pick winners well and still lose to the
    number. One blended figure hides exactly which half works.

- **🎲 The Board on Home + the conviction ladder (v164)** — the owner wanted the
  model's plays against the book on the front page, with the deeper read behind
  the AI tab. The model used to emit a **binary** — `isEdge` (disagrees with the
  book AND the de-vigged gap clears 5 points) or nothing — so a 4-point
  disagreement was computed and thrown away. Same math, now graded into tiers:
  - **`EDGE_BAR`** = best **10+** / edge **5–9** / lean **2–5**; `pickTier()`
    returns null when the model is with the book or inside the noise band.
    `MIN_EDGE_GAP` still equals the edge bar, so **the vs-line record means
    exactly what it always meant** — leans are picks but are not edges.
  - **`buildBoard(sport, games, opts)`** is the single shared computation. Home
    and AI Picks both render from it, so the two views can never disagree about
    what the model said for the same game. It is **pure** — renders nothing,
    records nothing. `recordPick` stays in `renderPredictions`, so a pick is
    stored exactly once, by the caller that waited the full sharp-money leash.
  - **Home `#home-board`** (`renderHomeBoard`, cross-sport — AI Picks is
    per-sport by design and a board that only showed MLB wouldn't be a board):
    up to 4 moneyline plays, 2 spreads, 2 totals, then a footer with the lean
    and pass counts linking to the tab. Not awaited, so the slate paints first.
  - **`SHARP_WAIT.board` = 3000** (vs `picks` 8000). The v157 rule applied to
    the front page: a Render cold start is 30–60s so 8s wouldn't catch one
    either — the only case the longer wait wins is a warm-but-slow backend, and
    8s of "crunching…" on the home screen is a bad trade. Home and AI can
    therefore differ on the sharp factor in a narrow window; `reportDownUntil`
    makes that rare, and the tab that *records* is the one that waits longest.
  - **The board states its own record in its header** (`boardNote()`): edges are
    the model's least validated output (44.7% all-time as of v159, under the
    52.4% break-even). Promoting picks to the front page without that number
    would be the app lying to its owner.
  - **AI Picks** is now a ladder: Best Bets → Edges → 👀 Leans (folded) → 📐 ATS
    → 🎯 Totals → ✅ Passes (folded, count only) → 📊 Backtesting → report card
    → trends.
    - ⚠️ **SUPERSEDED in v213 — the ladder is now the 📋 Board SUB-TAB**, and
      the backtesting and report card that used to sit under it are their own
      sub-tabs (📈 Record, 🧪 Backtest), reachable in one tap instead of after
      twenty cards. The ladder's own contents and order are unchanged.
  - **`backtestPanel(det)`** — the visual history: a **calibration chart**
    (claimed vs actual per bucket, the overconfident bar turning red with a
    "discount anything above N%" line), **record by tier**, and **by sport ×
    three markets**.
  - **🚨 Plumbing that makes the ladder measurable:** graded picks used to store
    only a yes/no edge flag, so "did gap-10 picks beat gap-5 picks?" was
    unanswerable about games already played. Picks now store **`gp`** (the gap)
    and **`tr`** (the tier) — through `recordPick` → pending → both grading
    paths → the tally. The by-tier row therefore reads **"collecting"** until
    new picks grade; it is deliberately **never back-filled** from a gap that
    was never saved. **Next session: read that split before touching
    `EDGE_BAR`** — measure, then fit, per the v126/v138/v159 method.

- **📱 Layout: live rail + one-line tab rail (v163)** — the owner's nav was
  "too big": nine `flex-wrap`ped 44px buttons cost **~150px** of chrome on a
  390px phone, three rows deep, before a single score.
  - **`.tabs` is now ONE line that scrolls sideways** (`flex-wrap: nowrap` +
    `overflow-x: auto`), icon over label, ~56px tall. ⚠️ **SUPERSEDED in v187:
    this is exactly the scroller that ended up hiding Fantasy, Labs and About
    past the right edge — it is a 5×2 GRID now, text-only labels, no icons, and
    the live pip moved to `.lb`.** Deliberately **no "More"
    sheet** — the option that inspired this buried Red Sox, AI Picks, Fantasy,
    Labs and About two taps deep, and Red Sox is a favorite team. One swipe
    beats two taps. Buttons now wrap `<span class="ic">`/`<span class="lb">`,
    so the click handler resolves `e.target.closest('button[data-tab]')` — a tap
    lands on the span, not the button.
  - **`#live-rail`** (`renderLiveRail`, above the masthead, chrome not a tab):
    one card per in-progress game across every in-season team sport, your teams
    first. Left half is the score; the right half is that sport's **own
    gamecast** — `mgcBaseball` (bases diamond + count + outs), `mgcFootball`
    (field strip with the ball spot, possession + down & distance, red-zone
    band on the attacking half), `mgcGeneric` (period + clock). Taps open the
    game modal. Refreshes every **60s**, paused while the page is hidden.
  - **It hides ENTIRELY when nothing is live** (element stays `hidden`). A
    permanent 0–0 strip is worse than no strip: chrome is ~186px with live
    games and **~102px without**, vs ~208px before.
  - **🔴 pips** on tabs whose sport has a live game (`paintLivePips`); Eagles
    and Red Sox pip only for THEIR game (`liveFavSports`), Home never pips.
  - Masthead trimmed 58px → ~46px.
  - Verified in headless Chromium at 390px in **both themes** with ESPN and the
    backend fully stubbed — **98 checks**: rail gamecasts (bases lit, count,
    outs, ball yard line, red-zone side, down & distance), rail hidden + chrome
    budget with nothing live, tab pips, one-row/scrollable/height of the tab
    rail, tapping a label span, the Home board in both themes (tiers, ATS card,
    totals card, honest note, no horizontal overflow), the AI ladder, the
    five-tile stat bar, the backtest panel (red overconfidence bar, per-tier
    record, all three markets per sport), and the ATS unit math (cover, push,
    dog covers, spread orientation, MLB moneyline not read as a spread, floor,
    non-ATS sports). No console errors.

- **🚨 The Top-25 gate could have orphaned graded CFB picks (v162)** — found
  while answering "does the model track college football the same way?". It
  does — `recordPick`/`recordResult`/`gradePending`/`tallyDetails` are all
  sport-generic, so a 🎓 CFB row, its confidence buckets, its O/U split, the
  `sh` sharp-money split and the export all worked from day one with no CFB
  code. But **grading went through `getGames`, which applies v161's Top-25
  filter**, and that filter reads the CURRENT poll.
  - **The failure:** you pick #22 Wake Forest on Saturday. They lose (or just
    slide) and the Sunday poll drops them. `gradePending` re-fetches Saturday's
    board on Monday, `onlyRanked` re-filters it against the NEW poll, the game
    is no longer there, and the pick sits unmatched until the 14-day cutoff
    purges it. Silent, and biased: it eats precisely the bubble-team and upset
    picks a calibration sample most needs.
  - Whether it actually fires depends on something unverifiable from here —
    whether ESPN's historical scoreboard keeps `curatedRank` as of kickoff or
    re-stamps it to today's rank. Rather than bet on the answer, the rule is
    now explicit: **the filter decides what to SHOW and what to PICK; it must
    never decide what gets GRADED.** `getGames` takes `opts.allRanks`, and
    `gradePending` — the only caller that passes it — grades against the
    unfiltered board.
  - `renderPredictions` still grades finals inline off the filtered slate, which
    is fine: that's same-day, when the poll can't have moved yet, and anything
    it misses `gradePending` now catches later regardless.
  - Verified with a fixture built to trigger exactly this: a finished game whose
    ranked team is *absent from the current poll* still grades, keeping `cf`,
    `sh`, the edge flag and the sport stamp, and lands in the Report Card's
    by-sport, bucket, totals and sharp-money sections (19 checks). Nothing about
    the pick-side behaviour changed — the earlier 101 checks still pass.

  **What this means for tuning through the season:** CFB accumulates a graded
  record with the same meta every other sport stores, so the v126/v138/v159
  method applies unchanged — let it run, hit **📋 Copy my record data**, and
  read the CFB slice before touching `MODEL_W.cfb`. The constants that will
  want attention first are `CONF_CAP.cfb` (90 is a guess), `MODEL_SHRINK.cfb`
  (0.8, chosen blind) and `TOT_EDGE_MIN.cfb` (6). **Measure, then fit — do not
  refit on a sample the shrink itself produced.**


- **🎓 College Football (Top 25) + NFL flipped to live (v161)** — two owner asks
  in one change: score college football "like the other sports, just the top 25,
  with all the information we have," and get the NFL's stats and gambling data
  off its offseason settings before the regular season starts.

  **The Top-25 gate is one line of config, enforced in one place.** `LEAGUES.cfb`
  (`football/college-football`, emoji 🎓) carries two flags nothing else has:
  `top25: true` and `sbQuery: 'groups=80&limit=300'`. The query matters — ESPN's
  bare CFB scoreboard returns a small curated subset, so without it most of
  Saturday never loads. The filter itself lives in **`getGames`**, which is the
  single door every consumer already goes through, so Home, AI Picks, the trends
  section, line tracking and the betting board are all ranked-only for free and
  can never drift apart. Ranks come from **two independent sources** so one
  failing never empties the slate: the scoreboard's own `curatedRank` (already
  fetched, 99 = unranked → null, stamped onto `teamObj.rank`) and, as backfill,
  the `/rankings` feed. Verified: with the rankings endpoint returning 500, the
  ranked slate still builds correctly from `curatedRank` alone.
  - **Ordering:** `rankScore` puts ranked-vs-ranked games first, then by best
    rank — so the marquee game leads the slate instead of whatever ESPN sent
    first.
  - **`trackLines` runs AFTER the filter.** It used to see the raw list; on a
    college Saturday that would have written ~70 games into the day's
    localStorage key for games the app never shows.
  - **`rankHTML`** puts a gold `#3` chip on every game card. It's generic (reads
    `team.rank`), and the pro leagues never send that field, so nothing else
    changes.

  **The CFB tab** mirrors the NFL tab's shape: hero (season phase + week, and a
  plain statement of the Top-25 rule), **Ranked Games This Week** grouped by day,
  a **Betting Board**, the **Top 25** table (poll name, record, first-place
  votes, and weekly movement computed from each team's `previous` rank), the
  **Playoff Field**, and league headlines with the standard in-app summary popup.
  - **Playoff Field is labelled honestly and is not a bracket.** The 12-team
    field reserves five spots for conference champions, which no free feed
    resolves, so it renders the poll's top 12 with a dashed cut and says exactly
    that. `cfbRankings()` prefers the **CFP committee rankings** when they exist
    (~November) and falls back to the **AP poll**, and the card's wording changes
    to match which one it's reading.

  **📊 Betting Board (new, shared by the NFL and CFB tabs, `renderBettingBoard`
  — SUPERSEDED in v176: this function is gone and the read is folded onto the
  slate cards by `enrichSlate`)**
  — the "gambling info" half of the ask. Everything on it already existed
  *per-game* inside the modal's Game Report; this puts the same three numbers —
  the book's line, the model's price and gap vs the market, and where the money
  is — side by side for a whole slate, so a week reads in one scan. It obeys the
  **v157 rule**: the Render backend is raced under `SHARP_WAIT.picks` and the
  board renders without it, so a sleeping backend costs the 💰 row and nothing
  else. Measured with the backend hanging forever: the slate still painted in
  **1.8s**, and the board came back with lines + model prices and an explicit
  "splits feed asleep or unreachable" note. Capped at `BB_MAX_GAMES` (16) so a
  full college Saturday can't fire 60 profile fetches; finals are excluded
  (their closing numbers are in the modal), and the "showing top N" note only
  appears when the board actually truncated.

  **CFB model constants — principled, NOT fitted, and guarded accordingly.**
  There is zero graded CFB history in this app, so every number is a documented
  first pass: `PD_SCALE.cfb` **14** (double the NFL's 7 — ranked teams routinely
  win by 30, so the same differential gap means much less), `MODEL_W.cfb` with
  **record 1.3** (no parity mechanism; the talent gap is enormous and
  persistent) and **homeEdge 0.42** (CFB home teams really do win ~57-60%, vs
  the NFL's ~55%), `MODEL_SHRINK.cfb` **0.8** and `CONF_CAP.cfb` **90**,
  `TOT_EDGE_MIN.cfb` **6** and `TOTALS.cfb` `[46.5, 62.5]` (college totals sit
  near 55 with far more spread than the NFL's ~45). The shrink is the cheap
  precaution the MLB lesson bought: it is monotonic, so it changes **no pick**,
  only the stated confidence and the edge sizing that keys off `probHome`.
  - ⚠️ **Worth knowing before tuning `homeEdge`:** `predictGame` damps the
    empirical home/road split by `min(homeGP, roadGP)/10` and hands the
    remainder to the generic home edge. A 12-game college season gives a team
    only ~6 home games, so that shrink **maxes out around 0.6** and the generic
    edge always contributes — unlike MLB, where it vanishes by May. Measured on
    two identical teams with matching home and road records: CFB lands at
    **53.4%** vs the NFL's 52.8%. Re-measure from graded results before
    touching any of this.
  - Sharp money (v160) reaches CFB picks like any other sport — verified it
    moves an even game 53% → 58% and that a sub-deadband split is ignored.

  **Backend `b11-cfb-betting`** — `BETTING_SPORTS` gains `cfb`, plus two small
  maps beside it: **`SB_QUERY`** (the same `groups=80&limit=300` the frontend
  needs, so the line-movement daemon snapshots the real board rather than a
  handful of games) and **`VSIN_SLUG`** (VSiN files college football under
  **`ncaaf`**, not `cfb`). Verified the mlb/nfl/nba URLs come out byte-identical
  to before. ⚠️ **The VSiN `ncaaf` path is unverified live** — the sandbox is
  egress-blocked from vsin.com, same as always. **First on-device check:
  `/api/betting/cfb/report?debug=1` → `attempts` + `source`.** The scrape
  already degrades to "unavailable + reason" rather than wrong numbers.

  **NFL flipped to live.** `STAT_SEASON` was **hardcoded to 2025**, which meant
  that on kickoff weekend the Eagles tab and Team Research would still have been
  serving last season's numbers. It is now computed (`footballSeason()` — rolls
  over in July), and every core-stats read goes through new **`fbSeasonData()`**,
  which asks for the live season FIRST and falls back to the last completed one,
  **returning which season answered** so the UI can say so. The Eagles stats
  header now reads `(2026)` when real data exists and `(2025 — last season)`
  when it doesn't — no code change needed on kickoff weekend. `SCHEDULE_SEASON`
  and its `(2026-27)` label are computed too, as are the Power Board's
  prior-season fallback and its three hardcoded "2026"/"2025" strings.
  - The NFL tab also gained the Betting Board (nav chip + section), and
    `renderNFLWeek` now reads the shared `scoreboard()` helper so the board
    reuses the same slate rather than fetching it twice.
  - **Deliberately unchanged:** the AI Picks and game-modal **preseason skips**
    stay. Backups play; those results predict nothing. They self-resolve on
    Sep 10.

  Verified in headless Chromium at 390px in **both themes** with ESPN and the
  backend fully stubbed — **101 checks** across three suites: the Top-25 gate
  (Home, tab, betting board and AI Picks all drop an unranked-vs-unranked game
  while keeping both ranked ones), rank badges, the poll table (movement,
  first-place votes, others receiving votes), the playoff cut line, the betting
  board (line, total, model price, market gap, 💰 row, splits-coverage note, no
  bogus truncation note), the game modal, and four degradation states (rankings
  feed down, backend hanging, every feed down, and both NFL stat-season
  branches). No console errors.


- **💰 Sharp money is now a model input, not just a display (v160)** — the owner
  pointed at the Game Report's Big Money card (COL 45% of dollars on 25% of
  bets) and asked for it to feed the picks. It now does. DraftKings publishes
  bets% (share of TICKETS) and handle% (share of DOLLARS); when dollars run
  ahead of tickets on one side, the average wager there is much larger — a few
  big bettors against a crowd of small ones — and that divergence is the one
  market fact the posted price hasn't necessarily absorbed. Shipped:
  - **`sharpSplit(sp)`** (in the model constants, next to `MODEL_SHRINK`) folds
    a game's DK moneyline splits into a single number oriented toward HOME.
    Deadband **`SHARP_MIN_DIV` = 7** (matches the threshold `sharpSignals` has
    used since v88 — inside it, it's noise), scale `SHARP_DIV_SCALE` = 20 pts
    per unit, clamp `SHARP_MAX_UNITS` = 1.5. Both sides are averaged (each
    column sums to ~100, so they mirror; averaging cancels the scrape's per-cell
    rounding) and a row reporting only one side still works.
  - **A normal `Sharp money` factor in `predictGame`**, weight `MODEL_W.*.sharp`
    (**mlb 0.30 / default 0.20**), added to `z` *before* `MODEL_SHRINK` — a
    signal with no graded history should be shrunk like everything else, not
    exempted, and going in as an ordinary factor keeps the breakdown
    attribution exact. `predictGame` gained an optional 3rd arg
    `opts.splits`; **every caller must work without it.** Measured effect: a
    20-point divergence (the owner's screenshot) moves the pick **2.4 pts in
    MLB / 3.2 in NFL**; the clamp ceiling is 5.6 / 7.5 at a 40-point split,
    which is rare. `pred.sharp` carries `{side, abbr, handle, bets, d, pts,
    agree, flipped}` — `flipped` is true when the nudge changed which side the
    model took, and says so in the notes.
  - **Instrumented before it's trusted** (the v159 method): every pick stores
    `sh` = the points the factor moved it, signed toward the side taken —
    through `recordPick` → `sportshub:pending` → `recordResult`/`gradePending`
    → the tally. `tallyDetails` splits the record into **big money on our side
    / big money the other way**, and the Report Card renders it as its own
    section that says "too thin to tune on" under 20 picks. **Next session:
    re-export and read that split before touching the weight.**
  - **Where the splits come from without blocking anything.** They ride the
    same Render backend as the Game Report, which cold-starts up to 45s — and
    v157's rule (never let that leash gate a render) still holds. So both
    callers use **`raceReport(p, ms)`**, a hard-capped race that takes `null` on
    timeout: `SHARP_WAIT.picks` = 8s on the AI Picks tab (already a "crunching
    the numbers…" wait), `SHARP_WAIT.modal` = **1.2s** in the game modal, run
    concurrently with the ESPN summary fetch. The promise isn't cancelled, so
    the full report still injects into `#md-report` whenever it lands. Measured:
    modal paints in **3 ms** warm, **1201 ms** with a backend that never
    answers (and `reportDownUntil` makes that the first tap only).
    **Why the modal races at all instead of skipping the signal:** the modal and
    the AI Picks tab must show the SAME confidence for the same game.
  - **Visible, not silent.** The AI Picks tab says how many picks the signal
    reached ("folded into N of M") or that it's unavailable and the picks are
    model-only; each edge card shows the dollars-vs-bets line, green when the
    sharp side agrees with the model; the Game Report's Big Money card now ends
    with where the signal went ("+2.4 points toward …").
  - **NOT done, deliberately:** reverse line movement is still display-only.
    `sharpSignals` already computes it, but shipping two new unproven inputs at
    once makes neither measurable. It's the next candidate once `sh` has a
    sample.
  - Verified in headless Chromium at 390px in BOTH themes with the network
    fully blocked — 54 checks on the signal (deadband, orientation, one-sided
    rows, clamp, junk input, factor labeling, MLB-vs-NFL magnitude, VSiN row
    matching, tab + card + report-card rendering, `sh` persistence, the
    backend-asleep path) plus 6 on the modal (pick identical to the tab's,
    warm/cold paint times, preseason still sits it out). No console errors.

- **Totals instrumentation + O/U split in the Report Card (v159)** — the owner
  exported the graded tally again (**402 entries**, up from v138's 289) and asked
  how the model is doing. Analysis of that export, and the one change it
  justified:
  - ⚠️ **SUPERSEDED at n=433 — see the v170 re-read above.** The conclusion
    below was drawn on n=80 and did not survive a larger sample.
  - **The v138 calibration fix worked.** Splitting the record by era (the
    export's `d` dates vs the v127/v138 ship dates): pre-v127 picks claimed
    **73.4%** and won **54.3%** (gap **−19.1**), with a Brier of **.2792** —
    *worse* than the .2481 you'd get by saying "54%" every game, i.e. the
    confidence number carried negative information. Post-v138 picks (8/4+, n=80)
    claim **62.2%** and win **60.0%** (gap **−2.2**), Brier **.2311** vs a
    .2400 base-rate baseline — it now **beats** always-quoting the base rate.
    Discrimination improved too: win/loss AUC on confidence went **.558 →
    .623**. The shrink + look-ahead fix are doing what they were meant to.
  - **The headline record is still inflated and that's expected.** All-time
    sides read 228-133 (63.2%), but **143 of those entries pre-date the v83
    meta** and went 101-42 (70.6%) — they were graded under the leaky
    `teamProfile`. The labeled sample is 127-91 (58.3%). The card already says
    this; it's repeated here because the two numbers will keep diverging.
  - **Edges are still the weak spot: 17-21 (44.7%) all-time, 6-8 since v138** —
    under the 52.4% break-even. v138 predicted far fewer edges (it got them) but
    not yet better ones. n=14 post-fix is too thin to act on; leave `MIN_EDGE_GAP`
    alone and re-measure.
  - **🚨 Totals are directionally broken, and park factors did NOT fix it.**
    All-time **20-21 (48.8%)**, but **30 of 41 picks are OVER (73%)** — under an
    unbiased projection with a symmetric ±`TOT_EDGE_MIN` threshold that split
    should be ~50/50, and 30-of-41 has **p = 0.0022**. v138 added `MLB_PARK` to
    kill exactly this skew; since then it's **still 8 of 11 OVER** and 4-7. So
    the projected total sits systematically **above** the book's, and park
    blindness was not the (only) cause. A likely mechanism worth checking first:
    `MLB_AVG_ERA` is a hardcoded **4.10** anchor, but the ERAs fed against it are
    *starters'* ERAs, whose population mean runs above the overall league ERA —
    so the `matchupFactor` nudge adds runs on average rather than centering.
  - **What shipped (deliberately NOT a refit).** The bias could only be seen,
    never **sized**, because a graded totals entry stored the side and line
    (`p: "OVER 8.5"`) and **never the model's projected total** — so no export
    can say how many runs high the projection runs. Fixed: `recordTotalPick`
    now carries `proj`, and both grading paths (live in `renderPredictions`,
    deferred in `gradePending`) write **`pt`** onto the tally entry. The Report
    Card's Totals section gained an **OVER / UNDER split row**, a gold warning
    when either side takes ≥65% of picks (fires today at 73% OVER), and a
    **"Model total vs the book: ±N runs"** row that populates as `pt`-carrying
    picks grade. **Next session: re-export, read that number, and de-bias
    `projTotal` (or re-anchor `MLB_AVG_ERA`) against it** — measure, then fit,
    the same order v126's export button established. No model math changed in
    v159.
  - Also observed, not yet acted on: post-v138 the model picks **home 60%** of
    the time and those go **32-16 (66.7%)** while away picks go **16-16 (50%)** —
    consistent with `w.homeEdge` (0.12) being *under*-weighted now, but n=80 and
    the split is confounded with which teams were good. Flagged for the next
    export, not tuned blind.
  - Verified in headless Chromium at 390px in both themes with the network fully
    blocked, driving `tallyDetails`/`reportCard` off the owner's real 402-entry
    export: totals read 20-21 with OVER 15-15 of 30 and UNDER 5-6 of 11 (matching
    the offline analysis exactly), the 73% lean warning renders, the bias row
    correctly stays hidden (no existing entry has `pt`), and no console errors.

- **Player modal → draft board: "Draft Plans" card (v158)** — the owner was
  looking at Kyle Monangai in Team Research and wanted to add him to their draft
  plans right there instead of scrolling down to My Draft Board and retyping the
  name. `openPlayerModal` now renders a **Draft Plans** card (`#pl-draft`,
  between 2026 Outlook and Latest News) writing to the SAME on-device board
  (`sportshub:fantasy:nflboard`) the Fantasy → Football view edits:
  - **Not on the board** → a tier `<select>` + **⭐ Add to my draft board**.
    Default tier comes from **`planTierFor(name)`** — if he's already a
    Draft-Turn Plan / sleeper target, his group's tier, so this button and
    "⭐ Add these targets to my board" agree; otherwise T3.
  - **Already on the board** → "✅ On your draft board" + a live tier select
    (re-tiers in place) + **Remove**.
  - **Kept by a league team** (`keptEntry`) → no add button at all, just a red
    "🔒 Kept by X — costs round R{n}, so he never enters the draft" notice.
    Same refusal the ⭐ turn-target merge does, made visible at the player.
  - The card also shows **`pickAngles`** pills (💰 just paid / 🔥 contract year /
    🎯 Plan target · R{n}), so the reason he's interesting is right there.
  - Position maps through **`BOARD_POS`/`boardPosFor`** (HB/FB→RB, PK→K,
    DEF→DST, anything unrecognized → FLEX) so a non-skill player can't land on
    the board with a junk position. Card is inline-styled (v74 lesson) and
    repaints itself in place (`paintPlan`, guarded by `body.dataset.aid`) so the
    modal doesn't jump; `sync()` re-renders the prep view underneath — but ONLY
    when `#bd-wrap` is actually mounted, so it can never paint the prep view
    over the live-league view.
  - Verified in headless Chromium with the network blocked (both themes): add →
    localStorage row with the chosen tier, re-tier, remove, kept-player refusal,
    plan-target tier/pill, FLEX fallback, board count 0 → 1 behind the open
    modal, `fanState.bdOpen` held true, no console errors.

- **Game modal stuck on "Loading live stats…" (v157)** — the owner tapped a
  preseason card on the NFL tab and the modal sat on the loading line. Not a
  hang and not ESPN: `openGameDetail`'s `Promise.all` awaited
  **`getBettingReport(sport)`** alongside the ESPN calls, and that one goes to
  the **Render backend**, which `fetchJSON` deliberately gives a **45s** leash
  for its free-tier cold start (ESPN stays at 9s). So a sleeping (or dead)
  backend held the ENTIRE modal — score, odds, box score, everything — hostage
  for up to 45 seconds even though the ESPN summary had landed in ~1s. Fixed by
  making the report **non-blocking**: it's kicked off before the `await`, the
  modal renders as soon as the ESPN data is in with a `<div id="md-report">`
  placeholder ("📊 Loading betting report…") in the report's slot, and the
  report is injected into that host when it lands (`makeAccordion` re-run on the
  host alone, so the surrounding sections aren't re-wired). A module-level
  **`detailToken`**, bumped per open, drops a late report into the void if the
  user closed the modal or opened a different game meanwhile. Also added
  **`reportDownUntil`** in `getBettingReport` — a failed/timed-out fetch is
  remembered for 3 minutes, so during an outage every subsequent card returns
  null immediately instead of opening its own 45s request. When the report is
  null `gameReportHTML` already degrades (model grades + device-local line
  movement, or `''` if there's nothing to show), so the slot just empties.
  Verified in headless Chromium with the network stubbed across three backend
  states (never answers / errors immediately / answers after 1.5s): the modal
  painted in **26–51 ms** in all three, the report appeared with a working
  accordion when it arrived, and the slot cleared cleanly when it didn't. **The
  general lesson: never `await` a `FANTASY_API` call in the same `Promise.all`
  as the ESPN calls — the 45s cold-start budget becomes the render time.**

- **📰 Fantasy Advice was showing MLB articles (backend `b10`)** — the owner's
  screenshot of the NFL prep view led with "Fantasy Baseball Closer Rankings"
  and "MLB DFS Picks". **Frontend-clean — this was entirely `/api/articles/nfl`.**
  Two bugs, both fixed server-side (no `APP_VERSION` bump: no frontend file
  changed; confirm the deploy via `/api/health` → `version`):
  - **Wrong sport.** `_parse_feed` accepted **every `<item>`** in whatever feed
    answered, with no sport filter at all — while `_parse_jsonld` and
    `_parse_links` both filtered through `cfg["pattern"]`. FantasyPros is a
    multi-sport site, so when the sport-specific feed guesses 404'd and the
    **site-wide** `/feed/` answered, its baseball/NBA/college posts sailed
    straight through. (Tell-tale in the screenshot: every row's category read
    "Articles" — the generic site-wide tag.) Fixed with **`_sport_ok(item, cfg)`**,
    now applied to **all three** parsers' output. It's a **deny-list**, not an
    allow-list, and deliberately so: FantasyPros permalinks are often
    **date-based** (`/2026/08/slug/`) and carry no sport, so a `/nfl/`-only
    allow-list would have emptied the section. Order: `urlNo` (other-sport path)
    rejects → `urlYes` (`/nfl/`) accepts outright → `textNo` on **title +
    category only** rejects → otherwise keep. Summaries are NOT matched — an NFL
    article can mention baseball in passing; its headline almost never does.
    **College fantasy football is treated as off-sport** (different game from
    the owner's NFL league) — flip `college-fantasy-football`/`college fantasy`
    out of `urlNo`/`textNo` to let it back in.
  - **Raw HTML entities** (`read more &#187;`, `We&#8217;re`) — `_strip_tags`
    hand-decoded seven named entities and missed every **numeric** one. Now uses
    `html.unescape` (feed descriptions are HTML-escaped *inside* XML, so a
    decode pass is still needed after ElementTree's own), re-strips in case a
    tag was itself escaped, and drops the WordPress "… read more »" excerpt tail
    via `_READMORE_RE`. Output is still `esc()`d frontend-side, so decoding here
    can't inject markup.
  - **Candidate selection no longer trusts first-answer.** The loop used to
    `break` on the first URL that parsed anything; a site-wide feed arriving
    first therefore won permanently. It now filters each candidate, **keeps the
    richest surviving list**, and only stops early once one clears
    **`ARTICLES_MIN_ITEMS`** (3) — so an all-baseball feed can't lock in a bad
    or empty result. Happy path is unchanged (a good NFL feed is first in
    `urls`, wins immediately, later URLs are never fetched). `?debug=1` now also
    reports **`offSport`** per attempt = how many items the filter dropped.
  - Verified against fixtures built from the exact headlines in the screenshot:
    all three off-sport rows dropped, the two football rows kept, entities
    decoded (`Don't reach for these guys…`), plus five loop scenarios
    (site-wide-only, NFL-feed-wins, all-baseball-keeps-walking, thin-loses-to-
    richer, everything-down-fails-honestly). ⚠️ Still **unverified live** — the
    sandbox is egress-blocked from both fantasypros.com and onrender.com, so
    which candidate URL actually answers is still unknown. **On-device check:
    `/api/articles/nfl?debug=1` → `source` + `parser` + `offSport`.**

- **Board audit closed + plan re-measured against real ADP (v156)** — the owner
  asked for all three open items from v154/v155 at once. Web search works in this
  session (WebFetch/curl are egress-blocked from *every* fantasy site — fantasypros,
  rotowire, draftsharks, pff, even Sleeper's key-less API — so this was done from
  search snippets, the v141 method).
  - **5 stale team labels fixed in `MOCK_POOL_RAW`** — real 2026 moves the pool had
    missed, each web-verified: **Jaylen Waddle MIA → DEN** (traded Mar 17; Tyreek
    Hill was released and is still a free agent, so Miami's WR room is now
    Tolbert/Washington — note Waddle is one of Christel's keepers), **Isaiah Likely
    BAL → NYG** (3yr/$40M, day 1 of FA, following Harbaugh), **David Njoku CLE →
    LAC** (1yr/$8M, listed a co-starter), **Michael Pittman Jr. IND → PIT** (traded
    + 3yr/$59M), **Adonai Mitchell IND → NYJ**. Nothing keys off the team string
    mechanically, but a wrong team makes the board lie to you on draft day.
  - **Coverage gaps CLOSED — pool 204 → 227.** Added the verified 2026 starters
    the audit was missing: **7 QBs** (Brissett ARI, Shedeur Sanders CLE — still an
    open Watson competition, Goff DET, Daniel Jones IND, Shough NO, Dart NYG,
    Rodgers PIT), **10 TEs** (Kelce KC — still atop the chart at 37, Gesicki CIN,
    Schultz HOU, Strange JAX, T.Ferguson LAR, Dulcich MIA, Juwan Johnson NO,
    Arroyo SEA, Tremble CAR, Okonkwo TEN; NYG + LAC were fixed by the Likely/Njoku
    relabels), and **6 WRs** (Pickens DAL, M.Wilson ARI, Bateman BAL, Boston CLE,
    Washington + Tolbert MIA). **Every team now has a QB, TE, RB and ≥2 WR** — the
    v154 audit is closed. Verified: 300 full 12×15 sims → 54,000 picks, **0
    duplicates, 0 filler**, all 21 keepers still resolve.
  - **Top-of-board re-ranked to measured ADP:** Gibbs → #1 (ADP **1.0**; he was
    pool #6) and Saquon → ~#13 (ADP **~14**; he was pool #5). Only the two moves
    the ADP quotes directly support. This materially changes R1 — Saquon went from
    "unreachable elite" to **55% available at your #10**.
  - **Draft-Turn Plan R1–R6 rewritten from 300 measured sims** of the real keeper
    board, with the percentages quoted in each round's note so the owner can see
    they're modeled. Headlines: R1 is Love (79%) / Saquon (55%) / Henry (99%) —
    **Jeanty is only 25%**, so he moved to the "rare fall" tier; R2 is the WR
    value pocket (McLaurin/MHJ/**Pickens** 100%, Nabers 99%, Kyren 93%); **Breece
    Hall was dropped from R3 entirely (6%)**.
  - **⚠️ The R5 Jadarian Price question — answered, and the plan moved.** National
    ADP is **57.8 (Underdog) – 63.3**, which looks like it validates the old #58
    window. It doesn't, because national ADP doesn't know this league: **8 RBs are
    kept** (Achane, Chase Brown, Skattebo, Hubbard, Javonte, Judkins, Tuten,
    White), so the surviving backs go earlier. Measured: Price is available at
    **#39 in 100%** of sims but at **#58 in only 12%**. So **R4 is now "the
    Jadarian Price pick — HERE, not R5"** and R5 was rebuilt around what actually
    survives (Montgomery 90%, Meyers 86%, Pollard 78%). The v153 "~7% at #58"
    figure was right; the conclusion drawn from it was the thing that was wrong.
  - **Still true and worth repeating:** these percentages come from the app's own
    sample board + CPU model, not live ADP — directionally useful, not gospel. And
    the pool is still **hand-maintained**: `/api/fantasy/football/rankings` returns
    name/pos/tier with **no team abbreviation**, so nothing can auto-fill it.

- **📰 Fantasy Advice — FantasyPros articles (v155, backend `b9-fparticles`)** —
  the owner sent `https://www.fantasypros.com/nfl/articles/`, so the Fantasy →
  Football prep view now leads with a **📰 Fantasy Advice** section (`#pp-articles`,
  right under the hero, above Team Research) listing FantasyPros' latest draft /
  waiver / sleeper articles — title, category · author · age, a summary line when
  the feed carries one, first 6 shown with the rest behind a "+N more" `<details>`.
  Rows open on FantasyPros (`target="_blank"`); there's **no in-app summary popup**
  like ESPN news gets, because we can't fetch their article bodies from the browser.
  - **Why it needs the backend:** fantasypros.com sends **no CORS headers** (same
    wall as API-Sports/Reddit), so this is the VSiN-scrape pattern, not a
    browser-direct read. New endpoint **`/api/articles/{sport}`** (`nfl` only for
    now; `ARTICLE_SOURCES` is the table to extend) walks a list of candidate URLs —
    RSS/Atom feeds first (they carry author/date/summary), the HTML article index
    last — and tries **three parsers per page**: `_parse_feed` (RSS `<item>` /
    Atom `<entry>`, namespace-agnostic), `_parse_jsonld` (schema.org
    Article/ItemList blocks), then `_parse_links` (anchors matching
    `/nfl/articles/…`, which survives most redesigns but yields title+URL only).
    Results are deduped by URL+title and sorted newest-first **only when every
    item has a parseable date** (otherwise source order is the site's own
    ordering and re-sorting would scramble it). Cached `ARTICLES_TTL_SECONDS`
    (30m); `/api/refresh` clears it. Never raises — always returns
    `ok/error/attempts`, and **`?debug=1`** reveals per-URL status/bytes and
    which parser hit.
  - ⚠️ **The candidate URLs are UNVERIFIED.** The sandbox is egress-blocked from
    fantasypros.com (WebFetch *and* curl), so the exact feed path could not be
    confirmed — `https://www.fantasypros.com/rss/nfl-articles.php`,
    `/nfl/articles/feed/`, `/nfl/articles/rss/`, `/feed/` and the plain
    `/nfl/articles/` page are tried in that order. The HTML index is the
    backstop and should work even if every feed guess is wrong; if FantasyPros
    blocks the scrape outright (Cloudflare), the card says so honestly. **First
    on-device check: `/api/articles/nfl?debug=1` → look at `parser` + `attempts`.**
  - **Degradation:** the last good payload is cached on-device
    (`sportshub:fparticles`) and painted instantly, so the section survives a
    Render cold start and shows something offline. Backend unreachable vs.
    reachable-but-scrape-empty are reported as **different** messages, and either
    way the card hands over a direct FantasyPros link rather than inventing
    content. Verified end-to-end in headless Chromium (both themes) across all
    four states — live, backend-down, stale-cache, and no-cache — plus a
    fixture-driven test of the three parsers (RSS, Atom, JSON-LD, anchors,
    dedupe/sort, malformed input).

- **Keeper-vs-board guard + board audit (v154)** — the owner asked how Kyle Pitts
  could have been missing from `MOCK_POOL_RAW` at all, and who else is.
  - **Why it was silent (the actual root cause):** a keeper name that isn't in
    `MOCK_POOL` does NOT error. `mockStart` falls through to
    `pl = { name, pos, team: '', rank: 900 }` and schedules the stub, so the sim
    runs clean while the player shows with no pro team, sorts to the bottom of
    the board, and is undraftable in any sim with keepers toggled off. (⚠️ An
    earlier note in this session said the sim "could not pull him off the board"
    — that was wrong; verified by test that the stub path handles it.) New
    **`keepersMissingFromPool()`** (next to `keptEntry`) surfaces exactly that
    case as a red ⚠️ row inside the 🔒 League Keepers card, naming the players
    and saying to add them to `MOCK_POOL_RAW`. It's a function, not a const,
    because `MOCK_POOL` is defined further down the file.
  - **Fixed: Washington was spelled two ways** in `MOCK_POOL_RAW` — four rows
    `|WAS` (McLaurin, Daniels, Brian Robinson Jr., Deebo) vs two `|WSH` (Ekeler,
    Ertz). Normalized to **WSH** (ESPN's code). Cosmetic only — nothing keys off
    the mock pool's team string — but it also made per-team audits misreport.
  - **The audit, and what it means.** `MOCK_POOL_RAW` is a **hand-maintained
    SAMPLE board sized so the draft never runs out** (204 names ≥ 180 picks +
    buffer), NOT a complete player universe — completeness was never its design
    goal, which is how Pitts was absent. It only became a correctness concern
    once `LEAGUE_KEEPERS` started naming real players. Per-position team
    coverage as of v154: **7 teams have no QB** (ARI, CLE, DET, IND, NO, NYG,
    PIT), **12 have no TE** (CAR, CIN, HOU, JAX, KC, LAC, LAR, MIA, NO, NYG,
    SEA, TEN), **6 have fewer than 2 WR** (ARI, BAL, CLE, DAL, MIA, NYJ). Counts
    per position are still sufficient for a 12×15 draft (26 QB / 23 TE), so
    nothing breaks — these are realism gaps, not failures.
  - **Why this can't just be automated:** the backend
    `/api/fantasy/football/rankings` gives real ESPN draft ranks but returns
    **name/pos/tier with NO team abbreviation**, which is precisely why the mock
    pool is hand-maintained (see v150). Filling the gaps by name needs a source
    the sandbox can't reach — ESPN is blocked and `WebFetch` is 403'd; web
    *search* works but returned contradictory/stale 2026 depth-chart snippets,
    so no names were guessed in. **Next step if the owner wants it: verify
    starters on device, then append to `MOCK_POOL_RAW`.**

- **🔒 Keeper board COMPLETE — all 12 teams + R1/R2 replan (v153)** — the owner
  sent the commissioner's updated keeper sheet. `LEAGUE_KEEPERS` went **16 → 21
  players** and, with `LEAGUE_ORDER` filled in, the league is now **fully
  reported** for the first time. Changes:
  - **4 new teams mapped to their slots** (the owner confirmed the manager ↔
    team-name pairs): **Samrizz = Riz (slot 2)** · **Cummish = Hurd (slot 3)** ·
    **Cheeky Clapz = Hyman (slot 4)** · **Goff Hits Women = Zach (slot 8)**.
  - **New keepers:** Justin Jefferson (Samrizz, R8) · Kyle Pitts (Cheeky Clapz,
    R9) · Seahawks D/ST (Cheeky Clapz, R15) · Bhayshul Tuten (Goff Hits Women,
    R10) · Rachaad White (Goff Hits Women, R11). **Cummish reported ZERO
    keepers** — that's an answer, not a gap, so it has no `LEAGUE_KEEPERS` rows
    but still carries a `team` in `LEAGUE_ORDER`. That distinction is why
    **`LEAGUE_TEAMS_IN` now counts `LEAGUE_ORDER` entries with a team** instead
    of distinct teams in `LEAGUE_KEEPERS` (the old math would have filed a
    zero-keeper team as still-outstanding), and why the keepers-card header's
    hardcoded "(4 still to report)" is now driven by `LEAGUE_TEAMS_OUT`.
  - **Round corrections:** Chuba Hubbard R8 → **R7**, Quinshon Judkins R6 → **R5**.
  - **`Kyle Pitts|TE|ATL` added to `MOCK_POOL_RAW`** (~rank 107, right after
    Dalton Kincaid — consistent with an R9 keep). He wasn't in the pool at all,
    so the sim could not have pulled him off the board. Contract web-verified:
    3yr/$54M with Atlanta, signed June 2026.
  - **⚠️ R1/R2 of the Draft-Turn Plan replanned, and this time against measured
    data.** Justin Jefferson was a headline R1 tier-1 target and is now
    undraftable. Rather than guess, the board was measured by running **200 full
    12×15 sims** and recording what was actually available at the owner's picks.
    Two findings forced real changes: (a) the old tier-2 group **"Elite RB — the
    default here" (Saquon/Gibbs/JT/CMC) reaches #10 in under 10% of drafts** — it
    was never a plan, it was a wish; (b) **Love and Jeanty are on the board at
    #10 in ~60–75% of sims but survive to the 2.15 in under 5%**, which inverts
    the old advice (R2 used to be the "near-mandatory RB" round). So R1 is now
    "🎯 take your RB1 HERE, not at 2.15" with an honest rare-fall tier, and R2 is
    "the RB tier has broken — take the value that fell" built around **Kyren
    Williams (~95% available at #15, back in the pool since the v142 Maye swap)**,
    Bucky Irving, Josh Jacobs, Garrett Wilson, Tee Higgins. The percentages are
    quoted in the card notes so the owner can see they're modeled, not asserted.
    ⚠️ These come from the app's **own sample board + CPU model**, NOT live ADP —
    directionally useful, not gospel. R3–R6 were left alone (their groups only
    contain already-kept names that render struck-through, the documented
    treatment); one known rough edge left in place: **R5 is still headlined "the
    Jadarian Price window" but the sim has Price available at #58 only ~7% of the
    time** — worth a look before draft day.
  - Verified by a scripted harness (`node` + DOM stubs, run against the real
    `app.js`): 3 full 12×15 sims → **180/180 picks, 0 duplicates, 0 filler**, and
    **all 21 keepers land at the correct manager AND round** (Jefferson → slot 2
    R8, Pitts → slot 4 R9, Seahawks D/ST → slot 4 R15, Tuten → slot 8 R10, White
    → slot 8 R11). The 10-team path still ignores the league board.

- **Draft recap footnotes + collapsible Draft Board (v152)** — two owner asks:
  - **"Why These Picks" footnotes** on the mock-draft completion screen. The
    +/- value column only compares a pick to its board rank, which says nothing
    about *why* a player was worth taking. New **`pickAngles(name)`** (defined
    right after `CONTRACT_WATCH`) cross-references each pick against three
    existing data sources and returns tag objects `{icon,color,kind,note}`:
    **💰 Just paid** / **🔥 Contract year** (from `CONTRACT_WATCH`, carrying the
    verified deal blurb) and **🎯 Plan target · R{n}** / **Sleeper-pool target**
    (from `TURN_ROUNDS`/`TURN_SLEEPERS`, carrying the tier-group label; first
    match wins). A player can carry both (e.g. Kenneth Walker III = 💰 paid +
    🎯 R2 target). Each pick row gets inline pill badges, and a **Why These
    Picks** card below the list spells out the note per tagged pick. Uses
    `keepNorm` for name matching, so punctuation/case differences don't miss.
    Verified against a full sim (8 of 15 picks tagged) and by direct lookups of
    every `CONTRACT_WATCH` name.
  - **Draft Board is collapsible** (Fantasy → Football). The board had grown
    long enough to bury the sections under it, so it's now wrapped in a native
    `<details class="tp-r" id="bd-wrap">` (same pattern as the Draft-Turn Plan
    rows) with a summary showing the player count. ⚠️ Every board mutation
    (add / remove / re-tier / filter / auto-fill) calls `renderFantasyFootball()`,
    which would rebuild the `<details>` **collapsed** and yank the UI shut
    mid-edit — so the open state is held in **`fanState.bdOpen`**, set by a
    `toggle` listener and forced `true` by each mutation handler. Keep that in
    mind when adding new board controls.

- **Mock draft room reordered for phone drafting (v151)** — owner request: while
  drafting they want the actions and their roster visible at the top, not below
  a 40-row player board. The war-room markup in `renderMockDraft` now reads:
  clock → **Auto-pick / Sim rest / Exit** → **Your Team** → **Recent Picks** →
  new **"Best Available"** heading → position filter + search → `#mk-list`.
  Pure markup reorder (same ids/handlers, all wiring is by id so nothing else
  moved); the new heading was added so the board still has a visible label now
  that it's no longer the first thing under the clock.
  Also: **your keepers now show in Your Team from pick 1.** Previously a keeper
  only appeared once its round arrived (they're placed by `m.keeperAt`), so for
  the first six rounds the panel gave no hint that TE and QB were already spoken
  for. Pending keepers now render in their position group, dimmed, labelled
  "🔒 keeper, lands R7" — and flip to the normal "🔒 kept" line once placed.
  Verified in a scripted draft: both keepers listed at the 1.10, McBride moves
  onto the roster at R7 while Maye stays pending until R11.

- **Mock draft ran out of real players — board deepened 129 → 203 (v150)** —
  the owner reported the sim "running out of players". Cause: `MOCK_POOL_RAW`
  held **129** names but the default draft (12 teams × 15 rounds) needs **180**
  picks, so ~51 picks — roughly **the last 4.3 rounds** — fell through to the
  generic `Depth WR 1` / `Best Available N` padding. **K and DST were the worst
  offenders** (only 4 K and 5 DST for 12 teams, so most teams got filler at
  those spots). Added **74 real players** — 10 QB, 18 RB, 20 WR, 10 TE, 8 K,
  8 DST — inserted before the K/DST block so `rank` (= line order) stays
  sensible. New totals: WR 68 · RB 62 · QB 26 · TE 22 · DST 13 · K 12 = **203**,
  enough for 180 picks plus buffer. Verified: a full 12×15 sim now produces
  **0 filler picks and 0 duplicate names**, and round 15 reads like a real
  draft (kickers + deep RBs). ⚠️ Still a **SAMPLE board, not live ADP** — the
  deep-board team labels are consensus/offseason-approximate since the sandbox
  can't reach ESPN; the backend `/api/fantasy/football/rankings` remains the
  live-ranks source for the separate auto-filled Draft Board (it returns
  name/pos/tier but **no team abbreviation**, which is why the mock pool is
  still hand-maintained).
  Also fixed a realism bug the deep-sim testing exposed: **pending keepers now
  count toward positional need** (`mockPendingKeepers`, folded into
  `mockCpuChoose`'s counts). Previously a keeper only joined the roster when its
  round arrived, so the sim would hand the owner a round-3 QB despite Maye being
  locked for R11. Measured over 200 sims: drafts wasting an early (R1–6) pick on
  an already-kept position went **97% → 0%**. Applies to rivals too.

- **Mock draft models the FULL league keeper board (v149)** — v148 only pulled
  rivals' keepers out of the pool, which was half the story: in a
  keep-the-round league a rival who keeps a player in R6 **does not pick in
  R6**, so letting the CPUs draft every round drained the board faster than the
  real draft would. `mockStart` now builds **`m.leagueKeeperAt`** (overall pick
  → `{teamIdx, player}`) for every reported rival by mapping `LEAGUE_ORDER[i]`
  → team index `i`, and `mockAdvance`/`mockSimRest` fill those slots with the
  kept player (flagged `keeper:true`, so it shows "🔒 kept" and is excluded
  from the value grade) instead of making a pick. New helper
  **`mockOverallFor(m, teamIdx, round)`** generalizes the old user-only
  `mockUserOverallInRound` (which now delegates to it). Guards: league keepers
  apply **only when `m.teams === LEAGUE_TEAMS_TOTAL` (12)** — a 10-team sim is
  a different league and gets the plain board; the user's own index is skipped
  (their side is driven by `m.keepers`, which the setup toggle can disable, and
  rival entries dedupe against it so a player can't be assigned twice).
  Verified by running full sims in-sandbox: 180/180 picks, all 16 keepers land
  at the correct manager AND round (McBride R7 #82, Maye R11 #130 — matching
  the Draft-Turn Plan's pick numbers), zero duplicate players, keepers-off and
  10-team paths behave, and the interactive `mockAdvance` stops exactly at
  overall #10 (the owner's 1.10).
  Also fixed a **pre-existing filler-name collision**: the pad loop numbered by
  `i / fillPos.length`, so the two WR (and two RB) slots in each group of six
  reused a number and the draft log showed two different players both named
  "Depth WR 1". Filler is now numbered per position.

- **🔒 League keepers + real draft order (v148)** — the owner sent the
  commissioner's keeper sheet (PDF) and the 2026 draft order for their 12-team
  keep-the-round league ("Nectars Bologna"). Two new consts near `TURN_ROUNDS`
  are now the single source of truth:
  - **`LEAGUE_ORDER`** — slots 1–12 with the manager ↔ team-name mapping
    (Gotch=Thurgood Marshall, Riz, Hurd, Hyman, Christel, Slemp=Slob On My Cobb,
    Woods=Morning Woods, Zach, CC, **McD=Current Champ = the owner, slot 10**,
    Buley=GMDD, Jew(=Wolff)=Future champ). `team: null` = keepers not reported.
    **(v153 filled the four blanks: Riz=Samrizz, Hurd=Cummish, Hyman=Cheeky
    Clapz, Zach=Goff Hits Women — no `null` entries remain.)**
  - **`LEAGUE_KEEPERS`** — 16 kept players across 8 reported teams, each
    `{team, n, p, r}` (+`you` for the owner's). ⚠️ PARTIAL — Riz, Hurd, Hyman
    and Zach hadn't reported. **(Superseded by v153: all 12 teams have now
    reported, 21 keepers.)** The league's 1st/2nd/final-keep bookkeeping is deliberately NOT
    modeled (owner: "just player and round matter"). Names must match
    `MOCK_POOL_RAW` spelling; `keptEntry(name)`/`keepNorm` do the lookups.
  Wired into four places: (1) **Draft-Turn Plan targets that are kept render
  struck-through** with who holds them, so a stale plan can't send you hunting an
  undraftable player; (2) a new **🔒 League Keepers & Draft Order** card above
  the plan — the league in draft order, keepers per team as pills, unreported
  teams called out, plus a **turn-insight box**: only 4 picks (Buley, Jew, Jew,
  Buley) happen between the owner's 1.10 and 2.15, and both those managers'
  keepers are known, so you can read what they still need; (3) the **Labs mock
  draft** pulls opponents' keepers off the board (previously it would offer you
  Ja'Marr Chase, whom Buley keeps) and labels CPU teams with the real manager
  names when teams===12; (4) the ⭐ turn-target board merge **skips kept
  players** and says how many it skipped.
  **R1/R2 plan retuned to the real board:** 4 of R1's old targets (JSN, Puka,
  Achane, Nico Collins) and R2's McConkey are kept by others. Because ~6 top-15
  players never enter the draft while every team still picks in R1, the board at
  #10 is DEEPER than a normal draft — verified by simulating the pool minus
  keepers (top available: Bijan, Jefferson, Saquon, Gibbs, CeeDee, CMC, JT,
  ARSB, Jeanty, then Love ≈ the owner's pick). R1 groups now read Bijan/
  Jefferson/ARSB → Saquon/Gibbs/JT/CMC → CeeDee/London/A.J. Brown. Five kept
  names remain in R3/R4/R5/R9 groups on purpose — they render struck-through,
  which is the informative treatment for a mid-round group with alternatives.

- **⚾ Fantasy baseball SHELVED for the season (v147)** — owner call: their
  fantasy-baseball season is done, football season is starting, so the Fantasy
  tab is now **football-only**. This is a shelf, NOT a removal: the entire
  baseball live-league stack (syncFromLeague, league header, matchup scoreboard,
  projection, How You Stack Up, Snapshot/Roster, Category Strengths, Suggested
  Moves, Waiver Wire, League Analyzer, Playoff Predictor, all `#fantasy-live`
  HTML and CSS) is intact and dormant. Mechanism: `renderFantasy`'s `sports`
  list (the shelf point, with a SHELVED comment) now holds only football, and
  `fanState.sport` defaults to `'football'`; the sport chip row auto-hides when
  only one sport is listed (`chips.style.display` gate). **To revive next
  spring: re-add `['baseball', '⚾ Baseball']` to that list — nothing else.**
  The backend (`server/` on Render) stays deployed untouched — the Scriptable
  widget still calls it directly, and the baseball endpoints remain live for
  the revival. Saved rosters/localStorage keys are untouched.

- **Game modal sits preseason out too (v146)** — the owner's screenshot of a
  preseason final (CAR@ARI) showed the modal running the full model treatment:
  an AI Pick (63%), model-vs-book price grades (A-/F), and "model total 45.1 →
  OVER 34.5". The model's data is regular-season (v145 blend = last season's
  real games), which is exactly wrong for preseason where backups play — the
  totals read especially so. `openGameDetail` now skips `predictGame` when
  `g.seasonType === 1` and shows an honest "🤖 Preseason — the model sits these
  out" note instead; the odds grid and the report's market-only parts (line
  movement, DK splits) still render, since real market data is fine to show.
  With `pred` null the model-agrees banner, factor breakdown, and the report's
  model rows all self-suppress (existing null paths). Matches the AI Picks
  tab's v145 preseason skip.

- **🏈 NFL tab + NFL model data readiness (v145)** — new top-level **🏈 NFL tab**
  (after Eagles; the Eagles tab stays the team deep-dive, this is the league
  lens) + fixes that make the model safe for the NFL season start:
  - **Model readiness (Step 0):** (a) `normEvent` now captures ESPN's
    `seasonType` (1=pre/2=reg/3=post) on every game object; (b) `teamProfile`
    filters preseason games out via `isPreseasonEv` (shape-defensive — NFL
    preseason AND MLB spring training are seasonType 1), so August/September
    profiles are no longer polluted by practice games; (c) **prior-season
    blend** — when `beforeDate` is passed (the model path only; the season-trends
    display caller omits it and stays pure current-season) and a team has <6
    current-season games, last season's full schedule (`?season=yr-1`) is
    blended into winPct/pdpg/ppg/papg at weight `((6-gp)/6)×0.75` (never full —
    rosters turn over; needs ≥8 prior games). Week 1 picks are now real instead
    of "home edge only" coin flips; a `blended` flag adds an honest "Early
    season — blended with last season (damped)" note to the pick. Form/streak/
    splits/rest stay current-season only. (d) **AI Picks skips preseason
    entirely** (`g.seasonType !== 1` filter before the pick pipeline) — no picks
    rendered, recorded, or graded on preseason games, with an honest empty-state
    ("model sits these out"); the Home slate still shows them normally.
    (e) `CONF_CAP.nfl = 85` — the NFL side has NO validated calibration data
    (all graded NFL picks predate the confidence meta and the v138 leak fix), so
    it gets a principled ceiling until this season builds a clean sample.
  - **The tab** (`renderNFL` + `renderNFLWeek`/`renderNFLNews`/`renderNFLPower`,
    `#nfl-*` ids, `.pw-*`/`.npo-*`/`.nfl-*` CSS, curated nav so `injectJumpNav`
    skips it, hero watermark 🏈): **hero** (season phase + kickoff countdown via
    `NFL_KICKOFF`, auto-detects Preseason/Week N/Playoffs from the scoreboard's
    `week`/`season.type`); **This Week's Slate** — the bare NFL scoreboard call
    returns the current week's full Thu–Mon slate, grouped by day headings
    (`.nfl-day`), rendered with the standard tappable `gameCard` (odds+TV+modal;
    the weekly view Home's daily slate can't give); **Top NFL Headlines** (league
    news feed → in-app `openNewsSummary` popup, same pattern as Eagles news);
    **⚡ Power Board** — all 32 teams ranked by `win% + (point diff/gm)/28` from
    ONE standings pull (`normStandings` now also extracts `pf/pa/diff/seed`;
    `getStandings` gained an optional `season` param) — in the offseason it
    falls back to **final 2025 standings** (labeled as such) so the board is
    never empty; Eagles row highlighted (`.pw-row.you`); **Playoff Picture** —
    AFC/NFC seeds 1–7 off ESPN's `playoffSeed` (approx-by-record fallback,
    labeled), dashed cut line, "in the hunt" list; hidden behind an honest note
    until 2026 games count. All sections degrade independently to empty-states.
    NOTE: sandbox can't reach ESPN — structure/fallbacks verified, live shapes
    (scoreboard `week`, standings `pf/pa/seed`, `?season=2025` param) need
    on-device verification.

- **💰 Contract Angle card (v144)** — the Fantasy → Football prep view gained a
  contract-status targeting section (between the Draft-Turn Plan and My Draft
  Board): players to target because they either **just signed/re-signed for big
  money** (team commitment = locked-in volume) or are in a **contract year**
  playing for the next deal. Driven by the `CONTRACT_WATCH` const (two groups
  `paid`/`year`, each player `{n, p, tier, deal}` with a one-line verified deal
  note); rendered with inline styles (v74 lesson) plus a **⭐ Add contract
  targets to my board** button (`#cw-add`) doing the same non-destructive merge
  as the turn plan's (tier from the player entry). Facts web-verified this
  session (Aug 2026), same method as v141: paid = JSN 4yr/$168.6M (record WR
  deal), Achane extended (a MIA "pillar"), KW3→KC 3/$43M, Evans→SF, Jones
  re-upped MIN, Pierce re-signed IND 4/$114M; contract-year = Nacua (Day-3 deal,
  unextended), Chase Brown (CIN tag talk), Rashee Rice (KC won't extend
  pre-season), LaPorta (final rookie year), Murray (1-yr MIN). **Maintenance:
  when a contract-year guy signs an extension, move him to the `paid` group.**

- **🏋️ Workout Lab (v143)** — a new standalone Labs page (`workout.html`/`.css`/`.js`,
  linked from the Labs tab) holding the owner's 3-day training split. Built from the
  chest-day session they wrote, kept in the same 30-minute block format, and extended to
  all three days. See the `workout.*` entry in **Files** for the data model and features.
  The design decision worth remembering: rather than adding a 4th day for the muscles a
  3-day split misses (core, calves, hamstrings, side/rear delts, grip, erectors), each day
  ends with a short **gap-fix block** and two gaps were folded into Day 3's main work —
  so it stays three sessions of ~33 min. The **Coverage map** screen is the in-app answer
  to "what body parts did I miss?". No ESPN, no backend, so it was fully verifiable in the
  sandbox — the whole flow (plan → session → set logging → summary → history → "last time"
  prefill) was driven end-to-end in headless Chromium in both themes, no console errors.
  The app itself only changed by one link in the Labs tab + the version bump.

- **Keeper flip: Drake Maye (R11) in, Kyren (R6) out (v142)** — the owner
  decided (after a value comparison: Maye ~ADP 52 / consensus QB2-3 kept at
  pick #130 = ~78 picks of surplus, vs Kyren ~ADP 24-31 kept at #63 = ~35).
  **League keepers are now Trey McBride (R7 · #82) + Drake Maye (R11 · #130);
  Kyren Williams goes back into the draft pool.** `TURN_ROUNDS` re-planned for
  the scenario: R1 elite-RB group promoted (roster starts with zero RBs), R2
  Love/Jeanty marked near-mandatory, R3 leads RB2, **R4's "elite QB if one
  slides" group is gone and R8's QB1 window replaced** (never draft a QB —
  Maye is the keeper), **R6 #63 is a live pick again** ("bonus pick — Kyren's
  old slot"), R9 drops the Corum-handcuff framing (he handcuffs a Kyren the
  owner no longer rosters; kept as a dart), **R10 handcuff re-pointed to Trey
  Benson** (ARI — the handcuff for a 2.15 Jeremiyah Love pick), R11 renders as
  the locked Maye keeper row, sleepers header now R12+ (#135+), and the QB2
  sleeper group is reframed as optional Maye insurance. `MOCK_KEEPERS` updated
  to McBride R7 + Maye R11 (launch default unchanged otherwise) and
  `Drake Maye|QB|NE` added to `MOCK_POOL_RAW` (~rank 52).

- **Draft-Turn Plan retuned to verified Aug-2026 reality (v141)** — this CCR
  session CAN web-search (WebFetch/curl are proxy-blocked; ESPN still
  unreachable), so the v140 targets were checked against live sources and
  re-curated. Verified 2026-offseason facts baked into `TURN_ROUNDS`/
  `TURN_SLEEPERS` + `MOCK_POOL_RAW`: **Jeremiyah Love** (Notre Dame RB) went
  **#3 overall to the Cardinals**, ~ADP 16 → headline R2 target;
  **Jadarian Price** rookie RB → **Seahawks**, ~R5 ADP with a lead-back path
  (Walker left, Charbonnet hurt) → R5 target; **Kenneth Walker III** (Super
  Bowl LX MVP) signed **KC** 3yr/$43M; **Kyler Murray** benched → released by
  ARI → **MIN** 1-yr (pulled from the R8 QB group, now a QB2 sleeper);
  **Mike Evans → SF** 3yr; Aaron Jones re-upped MIN; **Malik Nabers**
  (ACL 9/2025, ~31–46 ADP) is the R3 buy-zone swing; consensus top-6 now
  Bijan/Chase/JSN/Puka/Gibbs/ARSB (JSN + JT moved up in `MOCK_POOL_RAW`,
  Nabers down, Love/Price inserted); **Ricky Pearsall** (knee, season in
  doubt) and **Isaac Guerendo** (PUP pec) dropped from the plan; Corum-as-
  Kyren's-handcuff CONFIRMED on the 2026 Rams depth chart; rookie sleeper
  fliers Carnell Tate (TEN) + Zachariah Branch added. Team-label fixes in the
  pool: KW3→KC, Murray→MIN, Bigsby→PHI (2025 trade), Evans→SF.

- **Draft-Turn Plan → full 10-round plan + sleepers (v140)** — the 🎯 card
  (Fantasy → Football) grew from the fixed 1.10/2.15 turn into the owner's
  whole draft. `TURN_PLAN` was replaced by **`TURN_ROUNDS`** (one entry per
  round R1–R10: `pick` = overall pick # from slot 10 in the 12-team snake —
  #10/#15/#34/#39/#58/#63/#82/#87/#106/#111 — plus `tag` collapsed-row
  summary, `note`, tiered `groups`; the R6/R7 entries are `keeper` rows
  rendered locked for Kyren/McBride) and **`TURN_SLEEPERS`** (R11+ pool:
  handcuffs / WR darts / QB2 / K+DST, picks #130–#178). Each round renders as
  a **collapsed native `<details>` row** (tap to expand; inline-styled per the
  v74 lesson; tiny `.tp-r` CSS just hides the webkit marker + rotates the
  chevron). Targets align with the built-in `MOCK_POOL_RAW` ranks (rank ≈
  pick). The ⭐ "Add these targets to my board" merge now walks all round
  groups + sleepers (still non-destructive; skips K/DST and dupes; tier =
  group tier). The old "Later: grab Blake Corum…" footer is gone — Corum is
  now the R9/R10 group itself. Edit `TURN_ROUNDS`/`TURN_SLEEPERS` to update.

- **Player modal: live Health Status + 2026 Outlook (v139)** — the Team
  Research player modal (`openPlayerModal`) gained two cards above Latest News:
  - **Health Status** (`athleteHealth`/`healthCardHTML`, `.pl-health`/`.pl-h-*`
    CSS) — replaces the old one-line `🩹 Out` banner (`.pl-inj` markup dropped;
    its CSS kept, vestigial). Paints instantly from the roster feed's injury
    object, then refreshes live from ESPN's **common-v3 athlete card**
    (`WEBAPI` = `site.web.api.espn.com/apis/common/v3/sports`, 15-min TTL) which
    carries richer injuries: status + body part/detail/side + expected return
    date + the written beat-report comment (`longComment`/`shortComment`).
    Card is severity-colored (`healthSev`: ok/warn/out) with a source line
    ("live from ESPN" / "from team roster · checking…" / "(live check
    unreachable)" on fetch failure). Healthy = ✅ Active, "No injuries
    reported." Date-only strings anchored to noon (`fmtHDate`) so return dates
    don't shift a day.
  - **2026 Outlook** (`outlook2026`, `.pl-outlook`/`.pl-o-note`) — a ≤3-sentence
    auto-generated blurb from: depth-chart role (`fanState.researchRole`, now
    stashed per athlete in `paintResearch` — starter flag / depth / slots /
    steal-odds pct), age curve per position, rookie status, live health
    severity, and the news signal. Re-renders alongside the live health refresh
    (guarded by `body.dataset.aid` so a re-opened modal for another player
    isn't overwritten). Clearly labeled auto-generated, not a scouting report.
  NOTE: sandbox can't reach ESPN — the common-v3 injury shape (`athlete.injuries`
  with `details`/`longComment`) was coded defensively and smoke-tested with
  seeded data; verify the live shape on device. If `site.web.api.espn.com`
  ever refuses browser CORS, the card just stays on the roster read with the
  honest "live check unreachable" label.

- **AI model: look-ahead fix + data-fitted calibration (v138)** — the owner
  exported a month of graded picks (289 entries; 119 pregame MLB side picks with
  confidence). Four changes, all MLB-only except the first:
  - **🚨 Look-ahead leakage (the real bug).** `teamProfile` built each team's
    profile from **every completed game on its schedule**, with no cutoff at the
    game being predicted. So any game that was already final when the tab
    rendered it fed its own result — and every later game — into the prediction
    that then got graded (`renderPredictions` grades finals inline at the
    `recordResult` call). Records built that way flatter the model. `teamProfile`
    and `starterForm` now take a `beforeDate` and count only games/starts that
    finished strictly before the predicted game; `predictGame` passes `g.date`.
    The season-trends caller (line ~1684) omits the arg and is unchanged. NOTE:
    `teamOPS` and the probables' season ERA/WHIP are still whatever ESPN serves
    *today* — those feeds can't be rewound, so grading a several-day-old date
    still has minor leakage through them. Picks stashed pregame by `recordPick`
    (the normal path) were always clean.
  - **`MODEL_SHRINK` (calibration).** The exported record showed stated
    confidence was ~2x too wide: 70%+ picks won 63%, the 80–84% bucket won 22%,
    and the Brier score (.2553) was *worse than saying "52%" every game* (.2465)
    — i.e. the confidence number carried negative information. The factor sum
    `z` is now shrunk toward even money before the logistic (`mlb: 0.5`,
    `default: 1` so NFL/NBA are untouched). Max-likelihood shrink was 0.26 with
    a 90% bootstrap CI to 0.54; **0.5 is deliberately the least-correcting end**
    of that range. Brier improves .2553 → .2382. The shrink is monotonic, so it
    **does not change which side is picked** — the straight-up record is
    identical. It fixes (a) honest confidence and (b) **edge sizing**, since
    `marketGap` is measured off `probHome`: inflated probabilities were
    manufacturing edges that went **10-12 (45.5%) against the line**, under the
    52.4% break-even. Expect far fewer ⚡ edges — that's the point.
    `CONF_CAP.mlb` (72) stays as a backstop but now rarely binds.
  - **Park factors for totals.** Totals picks skewed **OVER 17 of 23** — the
    signature of a park-blind projection built from season scoring averages
    (it priced Coors like Oracle). Added static `MLB_PARK` (3-yr run factors,
    100 = neutral) applied at `PARK_WEIGHT` 0.7, because the teams' season rates
    already bake in ~a quarter of the home park's effect. Swing is ~1.25 runs
    across the 30 parks. `TOT_EDGE_MIN.mlb` raised 1.0 → 1.5 (park alone can't
    trigger an edge).
  - **Report Card shows calibration.** Confidence buckets went 50–54/55–59/
    60–64/65–69/70+ (the old three collapsed the post-shrink range), and each
    row now reads `W-L → actual% (gap vs claimed)` — green within 6 pts, red
    when overconfident, "thin" under 10 graded picks. Entries with no stored
    confidence are counted (`det.legacy`) and called out: 130 of the owner's 289
    entries had no meta and won 72.3% vs 59.3% for the labeled pregame sample,
    inflating the all-time headline.
  NOT done: **bullpen quality**, the biggest remaining MLB input gap (~1/3 of
  innings, currently zero model weight). It needs an ESPN team-pitching split
  the sandbox can't reach, so it wasn't shipped blind — next step, verify the
  feed shape on device first.

- **Football live view — 4 manager tools (v137)** — `renderFootballLive` (now
  async) gained the football analogs of the baseball live tools, all in the live
  view (only renders when `cfg.football === true`, so dormant/zero-risk until the
  NFL league is configured):
  - **Live Win-Probability** (`footballWinProb`) — P(win the week) from
    projected-or-actual point totals + how many players are still to play (more
    left → more variance; logistic on the margin/sd). Shown in the This Week card
    with a colored bar. Heir to baseball's `matchupWinProb`. Estimate, labeled.
  - **Start/Sit optimizer** (`startSitAdvice`) — flags bench players who
    out-project a startable starter at the same slot (incl. a FLEX swap for
    RB/WR/TE), top upgrades by projected gain. "✅ optimal" when none.
  - **Bye & Injury radar** — `nflWeekGames()` pulls ESPN's FREE public NFL
    scoreboard (dateless = current week) keyed by team abbrev; starters whose
    proTeam is absent = **bye**, injuryStatus ≠ active = flagged. Shows a
    ⚠️ Lineup Alerts card + a per-player game chip (`@OPP Sun 1:00` / BYE) on
    every roster row. Works even if the fantasy backend is asleep (ESPN-direct).
  - **Opponent Scouting** (`nflBucket` + `sumB`) — your projected points vs the
    opponent's **by position** (QB/RB/WR/TE/K/DST) with a total row, green = your
    edge. The points/position analog of baseball's "How You Stack Up". Uses the
    `/opponent` lineup.
  NOTE: still no NFL league at build time + sandbox can't reach ESPN — the
  feature logic was unit-smoke-tested (win%, start/sit incl. FLEX, scouting,
  empty states) but the espn-api shapes must be verified on device once live.

- **Fantasy category display order (v136)** — the category-league screens (How
  You Stack Up `renderOpponent`, matchup scoreboard `renderMatchup`) showed
  categories in ESPN's raw scoring-config order, which interleaves hitting and
  pitching. Added `CAT_ORDER` + `orderCats()` so they read as ALL hitting first
  (R, HR, RBI, OPS, SB, …) then ALL pitching (counting QS/SV/K, then ratios
  ERA/WHIP).

- **Live football league view (v135)** — the Fantasy → Football tab now shows a
  real **points-based H2H live view** when an NFL league is configured on the
  backend (`health` → `configured.football === true`), not just the draft-prep
  tools. New `renderFootballLive()` (into `#fantasy-football`) renders: a **weekly
  points matchup** (my score vs opponent, projected pre-kickoff via the roster's
  summed `projected`, a lead/trail verdict + bar), **standings** (reuses the
  generic `/standings` payload — W-L, streak, power), **roster** grouped
  starters/bench with weekly/projected points + injury flags (from a new
  `rosterFull` stash on `fanState.league.football` = the backend `/roster`
  player dicts), and a **waiver wire** (top `/freeagents`). Football is
  points-scoring, so it deliberately does NOT reuse baseball's category renderers
  (matchup categories, projection, catranks opponent, playoffs) — and
  `syncFromLeague` now **skips `/catranks` + `/playoffs` for football** (baseball-
  only endpoints). `renderFantasy`'s football branch: if `cfg.football` and
  `fanState.footballView !== 'prep'` → sync + live view; else the prep view (with
  a lazy `leagueConfig()` upgrade so prep still paints instantly). Toggle between
  them via **"🏈 Draft board & prep tools →"** (live→prep) and **"← Back to live
  league"** (prep→live, shown only when configured). NOTE: **no NFL league existed
  at build time and the sandbox can't reach ESPN**, so the espn-api football
  shapes (box-score `home_score`/points, `player.points`/`projected`) were coded
  defensively but **must be verified on device once the league is live**. To turn
  it on: add `FOOTBALL_LEAGUE_ID`/`FOOTBALL_TEAM_ID`/`FOOTBALL_YEAR` in Render (see
  the commented block in `render.yaml`) → `/api/health` flips `football:true`.

- **Backend host → Render free tier (v134)** — the **Railway trial expired**
  (deploys greyed out), so the backend was migrated OFF Railway. Added a repo-root
  **`render.yaml`** blueprint (service `sports-hub-fantasy-api`, root dir `server`,
  `plan: free`, same `uvicorn main:app` start, `healthCheckPath: /api/health`,
  `PYTHON_VERSION 3.12.7`, ESPN cookies as `sync:false` secrets, baseball league
  values inline) + `server/.python-version` (Render ignores `runtime.txt`) +
  `server/RENDER.md` (3-step deploy). Frontend: **`FANTASY_API`** now defaults to
  **`https://sports-hub-fantasy-api.onrender.com`** with a **localStorage override**
  (`sportshub:api`) so the URL can change without a code push. Render's free plan
  **cold-starts** (~30–60s after ~15 min idle), so: `fetchJSON` gained a 3rd
  `timeoutMs` arg and auto-uses **45s** for any `FANTASY_API` URL (ESPN stays 9s);
  `renderFantasy` **defers the `/api/health` check to the baseball branch** (Football
  prep view + sport chips render instantly, never waiting on a cold backend); and the
  v133 offline notice gained a **🔄 Wake backend & retry** button that clears the
  cfg cache and re-syncs (waits out the cold start). NOTE: the Render service isn't
  live until the owner runs the `server/RENDER.md` steps (create Blueprint, paste
  `ESPN_S2`/`SWID`); until then the app runs on fallbacks. The old Railway URL
  (`sports-hub-production.up.railway.app`) is dead.

- **"League sync offline" notice (v133)** — when the fantasy backend is
  unreachable (`leagueConfig`'s `/api/health` fetch throws → `fanState.backendDown`),
  the baseball live-league area no longer just renders blank. `renderLeagueHeader`
  shows an explicit ⚠️ notice (matchup/waivers/standings/opponent can't load; roster
  + snapshot still work from the saved team) instead of an empty `#fantasy-league`.
  Context: the owner's **Railway free trial expired**, so the backend
  (`sports-hub-production.up.railway.app`) is **down** — `/api/health` returns
  Railway's "train has not arrived" 404 and the service shows offline (Redeploy
  greyed out = account capped). Bringing it back needs the **Hobby plan (~$5/mo)**
  or a migration to another host (e.g. Render free tier, with cold-starts). Until
  then the app runs on its fallbacks: draft board uses the built-in ranked board,
  live-league sections show this notice.

- **🎯 Draft-Turn Plan card (v132)** — a fixed, read-only cheat-sheet in the
  Fantasy → Football view (between Team Research and My Draft Board) for the
  owner's 1.10 + 2.15 turn (12-team half-PPR, keepers McBride TE + Kyren RB → WR-lean
  unless an elite RB falls). Driven by a `TURN_PLAN` const (tiered target groups,
  each `{label, tier, players:[{n,p}]}`); rendered as color-coded tier rows of
  player pills with **inline styles** (per the v74 visibility lesson). Includes a
  Blake Corum reminder (R9 #106 / R10 #111) and a **⭐ Add these targets to my
  board** button (`#tp-add`) that non-destructively merges the turn players into
  the editable `sportshub:fantasy:nflboard` (tier = draft priority; WR/RB only, no
  TE). Consensus targets, edit `TURN_PLAN` to change.

- **Fantasy Mock Draft — keeper support + owner's league preset (v131)** — the
  Labs Fantasy Mock Draft now models a **keeper league**. New `MOCK_KEEPERS`
  (`[{name,round,pos,team}]`) + `mockUserOverallInRound(m, round)`: kept players
  are pulled off the board (no CPU can draft them) and **auto-fill the user's pick
  in the round they cost** (keep-the-round format), so the user forfeits that
  round's pick. Wired through `mockAssign` (new `keeper` flag), `mockAdvance`/
  `mockSimRest` (auto-place at the user's keeper slots), `mockStart` (builds
  `m.keeperAt` overall→player map; keepers whose round exceeds the draft length
  are pre-rostered), and `mockGrade` (keepers excluded from the value grade).
  Setup screen has a **Use my keepers** toggle + a note; kept players show a
  **🔒 kept** tag on the roster and "🔒 kept" (no value) on the completion Picks
  list. The launch default is now **12 teams / slot 10 / 15 rounds** with the
  owner's keepers on: **Trey McBride (R7)** + **Kyren Williams (R6)**. Only the
  user's keepers are modeled (other teams draft the full board — labeled as such).
  Also added ~17 real deep names to `MOCK_POOL_RAW` (handcuffs/rookies/fliers) so
  rounds 8–11 aren't filler — incl. **Blake Corum** (Kyren's handcuff) placed at
  ~rank 113 (≈ round 10) so he's targetable at the slot-10 user's R9 (#106) / R10
  (#111) picks. NOTE: the added names use consensus-style ranks (sandbox can't
  reach ESPN); the backend `/api/fantasy/football/rankings` endpoint is the
  live-ADP source for the separate auto-filled Draft Board.

- **Fix: Draft Board auto-fill bled into the Baseball view (v130)** — v128's
  auto-fill trigger in `renderFantasyFootball` did
  `autoFillNflBoard().then(() => renderFantasyFootball())` with **no sport guard**.
  Because it resolves async (backend fetch up to 9s, then fallback), if you left
  the Football sub-view for **Baseball** before it resolved, the deferred `.then`
  re-rendered football content back into `#fantasy-football` — repainting the
  football section headings (Team Research / My Draft Board / Prep Tips /
  Offseason Timeline) over the baseball view and hijacking the shared
  `injectJumpNav` chip row (baseball's Waiver Wire / League Analyzer / matchup
  chips got replaced by football ones). Fixed by guarding the deferred re-render
  with `fanState.sport === 'football'`. (Separately: the live-league sections —
  matchup, waivers, opponent, standings, playoffs — render blank whenever the
  Railway backend league sync is unavailable, e.g. expired ESPN
  `espn_s2`/`SWID` cookies or a cold redeploy; Snapshot + Roster still show from
  the local roster. That's backend/cookies, not this bug.)

- **Draft Board auto-fill fallback (v129)** — v128's ⚡ auto-fill added nobody on
  device: it depended entirely on the backend `/api/fantasy/football/rankings`, so
  a backend hiccup (Railway not yet redeployed to `b8-fflranks`, or an ESPN
  fantasy-API parse miss — neither testable from the sandbox) meant an empty result
  and no players. Fixed by giving `autoFillNflBoard` a **client-side fallback**: it
  still prefers ESPN's live ranks via the backend, but when that's unreachable/empty
  it fills from the maintained fantasy `MOCK_POOL` (the ~100-player board already
  used by the Labs Fantasy Mock Draft), tiered per position by `nflTierFor` (mirrors
  the backend's `_ffl_tier`). So auto-fill **never comes up empty** now. The source
  is recorded (`sportshub:fantasy:nflboard:src` `source: 'espn'|'builtin'`) and the
  board's note says which was used ("built-in ranked board (ESPN live ranks weren't
  reachable)" vs "ESPN's real fantasy draft ranks"). Merge is still non-destructive.
  The backend endpoint remains the preferred/fresh source once Railway has the
  `b8-fflranks` build live (confirm via `/api/health` → `version`).

- **Auto-filled fantasy Draft Board (v128, backend `b8-fflranks`)** — the Fantasy
  → Football "My Draft Board" used to be manual-only: you typed every name and set
  every tier yourself, because the browser can't read ESPN's fantasy game API
  (not CORS-open) so there was no ranking source. Added backend endpoint
  **`/api/fantasy/football/rankings?year=&limit=&scoring=`** (`fantasy_football_rankings`
  in `main.py`) — a cookie-less server-side pull of ESPN's REAL fantasy draft ranks
  (`lm-api-reads.fantasy.espn.com/.../players` + `x-fantasy-filter` sorting by
  `sortDraftRanks`), mapped to our board buckets (`FFL_POS`) and **tiered per
  position** (`_ffl_tier`: best few at a position = T1, then T2…T5). Defaults
  `year=2026`, `scoring=PPR` (closest ESPN rank type to the owner's half-PPR), falls
  back to the prior season if the requested year has no ranks yet, cached
  `RANKINGS_TTL_SECONDS`/12h (also cleared by `/api/refresh`). Frontend
  (`autoFillNflBoard` in `app.js`): the board **auto-fills once** when it's empty
  (guarded by `fanState.nflRankTried` so re-renders don't re-fetch) and there's a
  **⚡ Auto-fill ESPN rankings** button + source note (`sportshub:fantasy:nflboard:src`).
  The merge is **non-destructive** — it only adds names you don't already have and
  never overwrites tiers you've edited; if the backend is unreachable the board stays
  manual with an honest note. NOTE: sandbox can't reach ESPN's fantasy API, so the
  endpoint's response shape (kona_player_info `player.draftRanksByRankType` /
  `defaultPositionId`) was coded defensively but must be verified live on device.

- **MLB confidence cap — calibration fix (v127)** — the owner exported their
  graded `sportshub:aitally` and it showed the model was badly overconfident on
  MLB: its 80–84% confidence bucket won only ~22% (2-7), its 90%+ bucket ~73%,
  and it repeatedly called games 92% (Dodgers/Braves) that lost. Straight-up MLB
  was ~54% (51-44) and the vs-line record 7-11 (39%, under the 52.4% break-even).
  A single MLB game tops out ~65–70% even best-vs-worst, so `predictGame`'s final
  `conf` clamp is now per-sport via **`CONF_CAP`** (`{ mlb: 72, default: 92 }`,
  near `MLB_AVG_ERA`) — MLB confidence can no longer exceed 72%. This is the
  honesty guardrail on top of the v126 reweight (which is the actual mechanism
  fix — it compresses the underlying `probHome`, so it also thins the false
  edges). NOTE: the cap only changes the *stated* confidence + report-card
  buckets; edge detection keys off raw `probHome`/`marketGap`, so it's the v126
  reweight, not this cap, that changes which games qualify as edges. Re-export
  the record after ~2 weeks of post-v126 games to measure the reweight's effect
  on fresh data before tuning weights further (don't refit on the pre-v126 sample).

- **MLB model retune + record export (v126)** — the AI Picks model was weighted
  like a football/team-strength model, which fits baseball poorly (pitching
  dominates, home edge is tiny, season record barely predicts one game). Changes,
  all MLB-only (NFL/NBA untouched — they use `MODEL_W.default`):
  - New per-sport weight table **`MODEL_W`** (near `PD_SCALE`) read in
    `predictGame` as `w`. MLB weights vs the old shared values: **Record 1.1→0.6**
    (weak game-level signal, was double-counting with scoring margin), **Home edge
    0.28→0.12** (real MLB home win rate ~52–53%; the old value implied ~57%),
    **Home/road split 1.0→0.7**; Scoring margin/Recent form weights unchanged but
    **`PD_SCALE.mlb` 1.3→2.2** so a big run-differential gap no longer rockets a
    game to ~80%. All three `add('Home field', …)` spots + the limited-data branch
    now use `w.homeEdge`.
  - **Starting pitching weighted up** in `matchupFactor` (MLB is pitcher-driven):
    `Starting pitcher` factor **0.24→0.42**, `SP recent form` **0.12→0.18**,
    `Lineup OPS` **0.18→0.20**. A real ERA edge now outweighs the home tick.
  - **Pitcher-aware projected total** — `projTotal` was purely the four teams'
    season scoring rates (ignored who's pitching, so two aces still projected a
    league-average total → junk totals edges). `matchupFactor` now returns
    `starters:{hERA,aERA}`; `predictGame` nudges the MLB total by
    `((hERA−AVG)+(aERA−AVG))×0.6` (each starter ~0.6 run of the 9 innings), anchor
    `MLB_AVG_ERA=4.10`, clamped 4–20.
  - **📋 Record export** — the Model Report Card (`reportCard`) gained a "Copy my
    record data" button that copies the raw `sportshub:aitally` JSON to the
    clipboard (falls back to a reveal-and-select `<textarea>` if the clipboard API
    is blocked). This is how the on-device graded record gets off the phone for
    calibration analysis — localStorage never leaves the device otherwise.
  NOTE: weights are a principled first pass, not fit to data — the export button
  is step one of a data-driven retune. Verify pick behavior on device.

- **Removed the World Cup / soccer entirely (v125)** — the 2026 FIFA World Cup is
  over, so the whole soccer league was pulled out (owner request). Gone: the
  `soccer` entry in `LEAGUES`/`SEASON_MONTHS`/`BASE_ORDER`; the Home **World Cup
  Bracket** (`#home-wc`, `renderWCBracket`, `WC_ROUNDS`, `wcRoundOf`/`wcMatchObj`/
  `wcMatchHTML`/`wcWinSide`/`wcTeamObj`/`etYmd`, and all `.wc-*` bracket CSS —
  the wild-card `.wc-in`/`tr.wc-cut` classes are unrelated and stay); the soccer
  live panel (`soccerSituation` + `.poss-*` CSS); the neutral-site "vs" logic and
  `WC_HOSTS`/`isWorldCupHost`; and every soccer entry in the model/odds constants
  (`PD_SCALE`, `TOT_EDGE_MIN`, `TOTALS`) and the soccer branch in `predictGame`
  and `matchupLabel`. About-tab + README + `<meta>` copy updated to "NFL, NBA and
  MLB". Since soccer here only ever meant the World Cup, nothing soccer-related
  remains — re-add a `LEAGUES.soccer` entry to bring a competition back.

- **Depth-chart Field view — defensive rows (v124)** — the Eagles depth chart's
  Field formation view laid the defense out with corners + nickel jammed into the
  same middle row as the linebackers (a 7-wide row). `FIELD_ROWS.defense` now reads
  bottom→top as **3-4-4**: D-line on the bottom, the four linebackers
  (WLB/LILB/RILB/SLB) in the middle, and the secondary on top with the **corners
  flanking the safeties** (LCB … FS SS … RCB), `FIELD_ORDER` retuned so they sort
  L→R. A **nickel back** (`NB`) sits in the secondary row, so ESPN nickel personnel
  shows that row as 5 (base 3-4 shows a clean 4).

- **Playoff Predictor light-theme contrast** (v123) — `renderPlayoffs`' inline row
  styles hardcoded dark-mode colors (near-white `#e8efed` team names, `rgba(255,255,255,…)`
  borders/track) that were nearly invisible on the light theme's paper background. Switched
  to theme vars (`var(--text)`, `var(--line)`, `var(--muted)`, `var(--accent)`), a
  grey-on-both progress track (`rgba(128,128,128,.22)`), and a gold cut line/`you` highlight
  that read in both themes. Dark mode is visually unchanged.

- **Eagles/Red Sox hero parity** (v122) — both team heroes use the exact same
  `heroFormChips` + `injectHeroLastGame`, so they show the identical six chips
  (label differs only "Pt Diff" vs "Run Diff"). The Eagles just render fewer in
  the NFL offseason (no current-season games → no streak/splits/diff/last game).
  v122 also gates BOTH schedule chips (Last game + Last 10) on the same 15-day
  recency of the most recent completed game, so an offseason team never shows a
  stale partial subset (previously Last 10 had no recency gate).

- **Team-hero quick-form chips** (`heroFormChips` + `injectHeroLastGame`, v117–v119)
  — the Eagles + Red Sox hero cards used to end with a "Next:" game line that just
  duplicated the Next Game/Next Opponent section right below. That line is replaced
  by a row of compact **form stat chips** (`.hero-chips`/`.hero-chip`) pulled from
  the ESPN team object's `record.items`: current **Streak**, **Home**/**Away**
  split, **Last 10** (MLB), and **Run/Point Diff**, plus a **Last game** chip
  (`W 5-3 · vs OPP`, W green / L red) injected async from the team schedule
  (`injectHeroLastGame`, cached same URL as the Schedule section; skipped when the
  last completed game is >15 days old so an offseason team shows nothing stale).
  **v118 data fixes:** Streak derives its W/L prefix from the stat's signed `value`
  when ESPN sends a bare number (so it's `L9`, not `9`); Run/Point Diff prefers
  `pointsFor − pointsAgainst` and, when ESPN only gives the *per-game average*
  `differential` (e.g. `0.2999…`), converts it to a rounded season total via games
  played (so it reads `+28`, not `+0.2999999999999998`). Only chips with data
  render, so a preseason 0-0 team just shows name + record + standing. Shared by
  both team heroes. **v119:** the **Last 10** chip is now computed from the
  schedule too (appended as the LAST card by `injectHeroLastGame` — ESPN's team
  object doesn't reliably carry a "last ten" record item, so the old record-item
  path was dropped from `heroFormChips`). **v121:** chips are sorted into a fixed
  left-to-right order (`HERO_CHIP_ORDER`/`orderHeroChips`, applied after the async
  schedule chips land): **Last game · Streak · Last 10 · Home · Away · Run/Pt Diff**.

- **News summaries** (`summarize`, v110) — the in-app news popup (Home
  headlines, Eagles news, Team Research player modal) uses a real **extractive**
  summary: sentences are scored by term-frequency (across the article) +
  headline overlap, length-normalized with a mild lead boost; the top ~4 are
  taken and **re-ordered to original position** so it reads as prose. Replaced
  the old "first N sentences" (which was just the lede). Client-side only, no LLM.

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

## Features built (high level)

- **AI Picks v232:** market-specific visual comparisons, glossary and
  both-side price/EV detail. League cards are deduplicated without dropping
  spread/total reads. Results starts with current-build pregame evidence and
  preserves the older history underneath; Calibration is diagnostic, not
  labeled as a new chronological backtest. Existing modal/trend/export tools
  remain reachable. Responsive styling is appended after the existing layers.

- **Today** — selectable scores, featured game, watchlist and game comparisons,
  team strength, dated form, replay, paper results and Fantasy shortcuts.
  The original Matchup Lab entry, compact Fantasy/Saved games/Results shortcuts,
  remembered radar filters and exact-game Lab actions are followed by the
  personal brief with distinct upcoming-game/forecast counts,
  saved-price coverage, forecasts awaiting grading, a watchlist count, fantasy
  starter warnings when a league snapshot is available, an NFL/Top-25/MLB/NBA
  radar, and official model records separated by market. The existing model
  watchlist is retained in a remembered disclosure. Eagles and Red Sox
  shortcuts live on Leagues; scores can be opened from the header.
- **Matchup Lab** — dedicated full-screen comparison with compact ML / Spread /
  Total rows, visible saved projections/cautions and team-aligned final scores.
  Expanders retain model explanations, capture times, DraftKings stats/form and
  ESPN context. Open sections survive refresh for the same game; previous/next,
  remembered filters and exact-game entry remain available.
- **Research** — links to the existing NFL/CFB systems and paired challenger
  summaries, plus model results, calibration and methodology. It never combines
  system returns with model records or claims a challenger is the official model.
- **Watchlist** — save games from Today, board cards or game reports. Notes
  persist on the browser and are searchable. Removal is undoable. Bookmarks
  do not record bets, and a feed refresh never replaces a note being edited.
- **More** — grouped directory for decisions, followed sports and deeper tools;
  links to League History stay external. Search also supports fantasy GM,
  lineup and season deep links.
- **News & scores** — the former Home headlines, team snapshot and seasonal
  PGA leaderboard. The existing headline summaries and detailed game reports
  remain accessible. No new source or subscription is required.
- **Red Sox tab** (⚾, v114) — an MLB deep-dive mirroring the Eagles tab
  (`renderRedSox` + `renderRedSox*` sub-renderers; `REDSOX={teamId:2}`, ESPN MLB
  id for BOS): hero (record/standing/next game, ⚾ watermark via
  `.featured-card.rs-hero::after`), curated jump-nav, Next Game, Latest News
  (tap → in-app summary), Team Stats & Rankings (batting+pitching from `BBCORE`
  statistics, ranked), Schedule & Results (windowed to last ~6 + next ~8 with a
  recent W/L trend), Roster (**pitching staff laid out as Starting Rotation →
  Bullpen → Closer, then Catchers/Infielders/Outfielders/DH** — `renderRedSoxRoster`,
  v120; pitcher roles from ESPN's position label, rotation ORDER + closer refined
  via the season Games-Started / Saves leaders, a cache hit on the Leaders feed;
  degrades to a single "Pitchers" group when no role data exists), Team
  Leaders (`BBCORE` leaders — the feed gives athletes as `$ref` only, so
  `renderRedSoxLeaders` resolves names from the roster map and **fetches any
  missing `$ref`**, v116, so rows don't fall back to "—"), By the Numbers, Manager
  (`REDSOX.manager` — was Alex Cora, now fired; bump when the replacement is
  known). Curated
  nav so `injectJumpNav` skips it (like Eagles). **Standings + Playoff Outlook
  (v115, on BOTH the Eagles and Red Sox tabs)** — `renderStandingsBlock(sport,
  teamName, standSel, poSel)` renders the team's **division standings** table
  (real ESPN `getStandings`, W/L/PCT/GB, team row highlighted) and a **Playoff
  Outlook** card (`playoffOutlook`): a **pace-based** read (projected final record
  from current win% over `SEASON_GAMES`, division-lead vs wild-card position with
  games ahead/back of the cut, in/out of the field). **v116:** when the team is
  NOT its division leader (so the wild card is its path), the outlook also renders
  a **Wild Card race** table (`o.wildPool`/`o.wc`) — top teams with WC1/WC2… badges,
  a dashed cut line (`tr.wc-cut`), and WCGB vs the last wild-card spot. Clearly
  labeled "not official odds" — ESPN's free feed has no playoff-probability endpoint. Reuses
  the Eagles CSS
  (`.stat-row`/`.leader-row`/`.sched-row`/`.depth-player`/`.opp-card`). NOTE:
  ESPN not reachable from the sandbox — verified structure/empty-states/no-errors;
  live MLB data verifies on device. The Red Sox are also the MLB `fav`
  (highlighted on the Home slate + AI Picks); this tab is the deep-dive.
- **Eagles tab** — hero, Next Opponent, Latest News (tap → summary), Team Stats &
  rankings, Schedule (2026-27), Depth Chart (Offense/Defense/ST, **Field formation
  view** + List), Player Leaders, By the Numbers, Coaching Staff. Section order and
  jump-nav defined in `renderEagles`.
- **🎓 CFB tab** (v161) — college football, **Top 25 only**. `renderCFB` +
  `renderCFBWeek`/`renderCFBRankings`/`renderCFBPlayoff`/`renderCFBNews`, ids
  `#cfb-*`, curated nav so `injectJumpNav` skips it, hero watermark 🎓. Sections:
  **Ranked Games This Week** (grouped by day, standard tappable `gameCard` with
  odds + the new `#N` rank chip, **and the betting read folded onto each card**
  since v176), **🏆 Top 25** (poll name,
  record, first-place votes, weekly movement from each team's `previous` rank,
  others-receiving-votes footer), **Playoff Field** (poll top 12 + dashed cut,
  explicitly NOT a bracket — see the v161 note) and **league headlines**. The
  Top-25 gate itself is NOT in this tab: it lives in `getGames`, so Home, AI
  Picks, trends and line tracking are ranked-only too, from one flag
  (`LEAGUES.cfb.top25`). Ranks come from the scoreboard's `curatedRank` with the
  `/rankings` feed as backfill, so either source alone keeps the slate working.
- **📊 Betting read on the slate** (v161 as a standalone board; **merged into
  the slate in v176**, `enrichSlate`) — shared by the NFL and CFB tabs. After
  the slate paints, each non-final card gains a strip carrying the model's
  pick/confidence/projected total, its gap vs the de-vigged market (⚡ at 5+
  points), the DK sharp-money row when splits match, and the book's line if the
  card hasn't already printed it (live games). A note at the top of the slate
  states what the read is standing on — including "splits feed asleep or
  unreachable" when it is. Races the backend under `SHARP_WAIT.picks` and is
  never awaited (v157 rule). `BB_MAX_GAMES` (16) caps **enrichment**, not
  display: every game shows, the ones past the cap just have no strip.
  **There is no `renderBettingBoard` and no `#nfl-betting`/`#cfb-betting`
  section any more** — don't go looking for them.
- **AI Picks** — a multi-factor logistic model (`predictGame`): record, scoring
  margin, recent form, home/road split, rest, plus matchup factors (MLB starter
  ERA/WHIP, team OPS). **College football is the exception since v205:** a
  team rating (ESPN FPI when readable, else conference tier + own margin)
  produces the MARGIN first and the win probability is derived from it — see
  the v205 entry. **The tab opens on 🌐 Overview, every time (v215)** —
  **`TAB_ENTER.predictions`, called from `showTab`**, sets `aiSport = 'all'`;
  ⚠️ it is deliberately NOT in `renderPredictions`, because that also runs on
  the v210 stale-cache repaint and would kick you out of a league mid-visit
  (v216). A chip tap goes
  through `setAiSport` → `paintAiView` and never re-enters it, so a league you
  pick sticks while you stay on the tab and leaving is what returns you home.
  `aiSub` does not reset (which league resets, which question persists).
  `aiSweep()` still sweeps the slates — the Overview strip and the empty-state
  jump chips read those counts — but picks nothing; v199's routing and its
  day-by-day lookback are gone, and the 📅 "Last {league} slate" button in a
  league's empty state is where the lookback now lives, on tap. A look-back
  slate is still **read-only** — a fresh prediction on a finished game is
  look-ahead, so `commitRow(r, date, {record:false})` shows the read and records
  none of it.

  **🗂️ The tab has TWO LEVELS as of v213.** Level 1 = the league
  (`#ai-sport`, `state.aiSport`) with a **🌐 Overview** chip whose value is the
  string `'all'` — ⚠️ `LEAGUES['all']` does not exist, so anything reading
  `LEAGUES[state.aiSport]` must handle it. Level 2 = the question
  (`#ai-sub`, `state.aiSub`, default `board`, **not persisted**): each level-1
  choice has the same four sub-tabs, built by `paintAiView()`.
  - **📋 Board** — the conviction ladder, unchanged: Best Bets (gap 10+) →
    Edges (5–9) → Leans (2–5, folded) → 📐 ATS → 🎯 Totals → ✅ passes (folded)
    → 📋 Finished (v199) → 📈 Team Trends → 🎯 Player Props, with a plays line
    **⚠️ SUPERSEDED in v297:** unpriced MLB prop suggestions are replaced by
    the independent, priced four-league Player props model and saved record.
    on top and three pointers into the history at the bottom.
    **🗓️ For NFL and CFB it is the WEEK's slate, not the day's** (v214,
    `WEEK_SPORTS` + `weekSlate`) — football is weekly, so a day query showed an
    empty board Monday through Wednesday. ⚠️ **Only today's games are RECORDED**
    and each commits under its own `slateDateFor(g)`; see the v214 entry for
    both reasons. In week mode the 📐/🎯 lists carry only games still to play,
    because a finished one is already in 📋 Finished with its grade. An explicit
    look-back (`state.aiDate`) is still one day.
    **`paintSportBoard` is the ONLY view that records** (see below).
    On 🌐 Overview it is `paintOverviewBoard` — every in-season league priced at
    once, one card per game (deduped by game id, the v187 rule), plus a
    per-league strip that jumps into each league.
  - **📈 Record** (`recordPanel`) — six stat tiles (Moneyline · vs the line ·
    Spread · Totals · This week · Awaiting), the confidence buckets, 📥 Logged
    awaiting results, and Recent results. On Overview it also carries the
    **By league — three separate markets** card, whose rows tap into a league.
  - **🧪 Backtest** (`backtestPanel`) — the calibration chart, record by tier,
    🎯 Totals (with the MLB projected-total instrument), 📐 ATS (with the
    v204 margin-vs-the-book instrument), 💰 Sharp money with its coverage rows,
    and **📋 Copy my record data**.
  - **🧠 Model** (`modelPanel`) — what the model computes, **generated from the
    constants** so it cannot drift; `MODEL_NOTES` holds only the prose (what is
    fitted, when, the open measurement). See the v213 entry.

  **Everything is per-league.** `tallyStats(sport)`, `tallyDetails(sport)` and
  `pendingSummary(sport)` all take an optional sport; `null` is the cumulative
  view. ⚠️ Pre-v83 entries carry no `s` and are excluded from every filtered
  view — `det.unlabelled` counts them so a panel never silently shrinks.

  **🚨 Only the SPORT Board records.** The Overview board prices every league
  and writes nothing: Home's `renderHomeBoard` already logs the day's full slate
  via `recordSlate` at the full `SHARP_WAIT.record` leash, and a second writer
  at the board's 3s leash would re-create the v200 blind-write bug. Anything
  new that renders `buildBoard` output across leagues must keep that rule.

  **Sub-tab switching does no work.** Record / Backtest / Model read only
  localStorage (measured: zero network requests), and the board is cached per
  `sport|date` in `state.aiBoard`, which `renderPredictions` clears — so
  entering the tab is fresh and flipping between sub-tabs is free.

  The top of the ladder is mirrored on Home's 🎲 Board via the shared
  `buildBoard`; Home's "See all" footer and the bottom bar both land on
  🌐 Overview → Board, because both speak for the whole day.
  Records persist + auto-grade: see "AI record" below. **v83 additions:**
  - **Calibration meta** — every pick now stores its confidence, and graded
    tally entries carry `{s: sport, d: date, cf: conf, p: pick, m: matchup}`
    (see localStorage note). Pre-v83 entries only have `{c,e}` and still count
    toward totals; `recordResult` is write-once per game id so re-renders of a
    final can't wipe the meta.
  - **📜 Model Report Card** (`reportCard`/`tallyDetails`, `.ai-report`/`.rep-*`
    CSS) — ⚠️ **SUPERSEDED in v213: `reportCard` no longer exists.** Its
    contents were split, unchanged, across `recordPanel` and `backtestPanel`
    on the 📈 Record and 🧪 Backtest sub-tabs; the `.rep-*` CSS is still live — a tap-to-expand panel under the stat bar: record by confidence
    bucket (50–59/60–69/70+ — shows whether a "75%" pick really wins ~75%),
    record by sport, a this-week line in the header, and the last 15 graded
    picks (✅/❌, ⚡ = against-the-line, matchup, pick + conf, date). Renders
    whenever the tally is non-empty, even on no-game days.
  - **"No lines" ≠ "no edges"** — if ESPN sent no odds for the slate, the
    empty-edges note and the Edges-today tile say "no lines posted yet"
    instead of claiming the model agrees with the book.
  - **Shootout grading fix** — `winnerName` now prefers ESPN's per-competitor
    `winner` flag (captured in `teamObj`) before comparing scores, so World Cup
    knockout picks decided on penalties (level score) grade instead of being
    dropped as ties. Also fixes winner bolding on cards for those games.

  **v84 — edge quality:** edges are now sized against the market, not just
  flagged. `marketHomeProb` de-vigs the two moneylines into an implied home
  win probability; `marketGap(pred, info)` = model's pick-side probability −
  market's (in points; `predictGame` now returns raw `probHome`). When MLs are
  posted, a disagreement only QUALIFIES as an edge at `gap ≥ MIN_EDGE_GAP`
  (5 pts) — coin-flip disagreements against ~-110 lines no longer count (shown
  nowhere, and not counted in the vs-line record). Spread-only odds (no MLs)
  keep the old any-disagreement behavior. Edge cards sort by gap (conf
  tiebreak) and the badge shows "+N vs market" (`.edge-gap`);
  `marketCompare` (card + modal) appends "model X%, market Y%" on
  disagreements. Pending picks store the qualified flag (`eg`) so
  `gradePending` counts the same edges as live grading (old entries fall back
  to fav-comparison). Also: the home/road split factor is damped by sample
  (`min(homeGP, roadGP)/10`, blended with the generic home edge) so a 3-1
  home record doesn't swing early-season picks; `teamProfile` now returns
  `homeGP`/`roadGP`.

  **v86 — totals picks + starter form:**
  - **🎯 Totals Edges** — `predictGame` returns `projTotal` (average of the
    two teams' combined-scoring rates); vs the posted O/U, a gap ≥
    `TOT_EDGE_MIN` (mlb 1.0 / nba 6 / nfl 4 / soccer 0.6) makes a totals
    edge, listed as compact rows under the side edges (sorted by gap, graded
    result shown inline on finals; model total also shows in the game modal).
    Totals picks persist keyed `${gameId}:t` with `t:1` (pending + tally) and
    grade off the combined final score (push → dropped ungraded). They keep
    their OWN record — `tallyStats` returns `tw/tl/tn`, shown in the header
    line ("totals X-Y"), a Totals row in the report card, and 🎯-marked
    entries in Recent picks — so side-pick calibration stays clean.
  - **SP recent form** — `starterForm(athleteId)` aggregates each probable's
    last 3 starts from `athleteGamelog('mlb', …)` (needs 12+ outs, else
    silent); adds a 0.12-weight `SP recent form` factor (half the season-line
    weight) + an `SP form (L3)` note when both starters have samples.
  - NOT done (deliberately): backend record sync — Railway free tier has no
    persistent disk, so a naive sync endpoint would silently lose the record
    on every redeploy/restart; needs a volume or external store first.

  **v88 — 📊 Game Report (Action-Network-style betting view):**
  - Opens from the **Home slate's tappable cards** (v89; a v88-only "Game
    Reports" list on this tab was removed the next day — the owner wants AI
    Picks kept to model tracking + trends). The game modal leads its extra
    sections with the **📊 Game Report** (`gameReportHTML`, `.gr-*` CSS):
    (1) **model vs market table** — the model's fair moneyline per side
    (`fairML` from `probHome`), the book's ML, and a per-side **price grade**
    (`priceGrade`: model prob − de-vigged market prob → A…F, A = book price
    much better than model-fair). v90: the report's odds come from the
    summary's `pickcenter` first (like the odds grid), falling back to the
    scoreboard object — the scoreboard often lacks MLs (always once live),
    which blanked Book/Grade. v91: because ESPN's MLB scoreboard sends no raw
    MLs at all, `normOdds` now extracts the favorite's ML from the details
    string (`dML` + `favHome`; 3+ digit numbers only so NFL/NBA spreads don't
    trigger it) and `marketHomeProb` falls back to it — this re-arms the v84
    edge-gap sizing on MLB and `snapHomeProb` does the same for movement
    snapshots so RLM works with details-only data; (2) model total vs the O/U; (3) **line
    movement** — backend snapshots (real intraday, keyed by ESPN event id)
    with device-local first-seen tracking as fallback (`trackLines` in
    `getGames`, localStorage `sportshub:lines:{date}`, today only, old days
    purged); (4) **💰 Big Money** — DK moneyline splits (bets% vs money%
    bars + diff) matched to the game by team-name fuzzy match (`vsinMatches`,
    handles "LA Angels"/"Red Sox vs White Sox" ambiguity); (5) **🔪 sharp
    signals** — money-vs-tickets divergence (handle − bets ≥ 7) and
    **reverse line movement** (ML implied-prob move ≥ 1.5 pts toward one side
    while ≥55% of bets sit on the other). All of it degrades: backend down →
    model grades + device movement + an honest note; splits source down →
    "unavailable + reason" (surfaced from the backend's diagnostics).
  - What this deliberately is NOT: real-time paid data. Bet%/handle% comes
    from VSiN's free DK page (scrape may break on redesign — check
    `/api/betting/mlb/report?debug=1`); "sharp" is computed RLM/divergence,
    not a proprietary feed.
  - **v160: the money-vs-tickets divergence also feeds `predictGame`** as a
    small, shrunk `Sharp money` factor (see the v160 note above) — the Big
    Money card is no longer display-only. RLM still is.
- **Game detail modal** (`renderGameDetail`) — **section order (v316):** 🔴 Live Situation (live only) → 📊 Game Report (three market cards + source line + one "Why this read" fold; the cards ARE the odds, the market rows and the factor breakdown) → official saved-pick strip + archive fold (`saved-game-report.js`) → props → challenger → Betting signals fold → Key Players / sport extras → By Period → Top Performers (non-NFL) → Team Stats. ⚠️ There is no Betting Odds grid, no Model breakdown and no `Why — Factor Breakdown` section any more. **Previous order (v92):**
  **🔴 Live Situation** on top *when the game is live* (MLB bases diamond +
  count/outs/pitcher/batter; NFL field-position bar w/ red zone; others last
  play), then **Betting Odds** (model-vs-market
  compare), then the **📊 Game Report** (passed into `renderGameDetail` as its
  own `report` arg — split out of `extra` so it can be positioned), then **AI
  Pick** + factor breakdown, then the sport extras (starters/hitters/key
  players), line score, top performers, team stats. The owner wanted the two
  betting sections (odds + report) leading for a non-live game, with the live
  panel jumping above them while a game is in progress.
- **Fantasy** — roster saved in localStorage; season stats + hot/cold recent-form
  trends (hitters by OPS over last ~20 days; pitchers by ERA/WHIP over last 5
  outings), grouped Hitters/Pitchers, top-3 hitters, projected starters. MLB teams
  auto-detected across all 30 rosters (`autoResolveTeams`, cached in localStorage).
  Live ESPN-league sections (baseball; see optional backend above): league header,
  category matchup scoreboard, standings/power table, opponent comparison. Added v71:
  - **Weekly category projection** (`renderProjection`, `#fantasy-projection`) —
    verdict (Leading/Trailing/Tied) + the CLOSE categories still in play to
    🎯 Target (flip) or 🛡 Defend, derived client-side from the matchup totals.
    **v87: 📊 win-probability meter** (`matchupWinProb`/`weekProgress`,
    `.pj-prob`/`.pj-meter` CSS) — P(win the week) from current category
    margins vs time left in the Mon–Sun week (ET, hourly): counting cats =
    can the margin survive the remaining volume (variance ≈ volume still to
    come at the week's combined pace); rate cats = does the lead hold as the
    remaining sample shrinks (normalized by `RATE_SD` typical spreads,
    ERA/WHIP reversed); per-cat probs combine via Poisson-binomial DP into
    P(more cats won than lost), exact splits/ties count half. Rendered as a
    colored meter (green ≥55 / gold 45–54 / red <45) with a 50% notch and a
    days-left note, above the Target/Defend chips. Labeled as an estimate —
    it is NOT ESPN's projection and ignores pitcher-start scheduling.
  - **How You Stack Up** (`renderOpponent`, `#fantasy-opponent`) — v76 replaced the
    old opponent-roster scouting list with a **head-to-head SEASON comparison**: my
    team vs this week's opponent in every scored category, with each side's season
    total + league rank (`#rank`) and a green highlight on the categories I'm
    leading, plus a "you N–M" tally. Data comes from the backend `/catranks`
    endpoint (ESPN `mTeam.valuesByStat` season totals + `mSettings.scoringItems`
    for which stats are counted and their direction — reverse cats like ERA/WHIP
    rank low-is-best server-side); fetched in `syncFromLeague` as
    `fanState.league[sport].catranks`. Falls back to a blank section if the
    endpoint is unreachable. **Removed in v76:** the standalone *Hot & Cold* list
    (`#fantasy-recs`) and *Today's Lineup Check* (`renderStartSit`) — the per-player
    ▲/▼ form arrows already live on each roster row and the hot/cold counts remain
    in Snapshot, so the lists were redundant. The hot/cold computation in
    `fillSeasonStats` is kept (it still feeds the roster arrows, Snapshot counts,
    and Suggested Moves drop pool).
  - **Tab layout (v77)** — order is: this-week cluster (league header, matchup
    scoreboard, projection, How You Stack Up), then Snapshot + Roster, then the
    **roster-building tools grouped together** (Category Strengths → Suggested
    Moves → Waiver Wire), then the **League Analyzer block at the bottom**
    (standings/power table → Playoff Predictor). Sections are fixed `#fantasy-*`
    divs in `index.html`; reordering = moving divs (renderers target ids, so JS
    call order doesn't affect layout).
  - **League Analyzer** (`renderFantasyStandings`, `#fantasy-standings`) — the
    standings/power table (renamed from "League" in v77). Sort toggle now has a
    third option **Category** (when `/catranks` is loaded): ranks teams by
    *category power* = Σ over scored cats of `(teamCount − rank + 1)`, i.e. how
    much a team's SEASON totals dominate the league — a roster-strength read that
    record alone misses early. The last column + footnote switch with the sort.
  - **Playoff Predictor** (`renderPlayoffs`, `#fantasy-playoffs`, backend
    `/playoffs`) — Monte-Carlo playoff odds (default `slots=6`, `sims=10000`).
    The backend plays out every remaining (undecided) matchup `sims` times,
    deciding each by the two teams' **season category strength** (`_cat_win_prob`:
    count direction-aware category edges → logistic), then counts how often each
    team finishes in the top `slots`. Returns playoff odds, projected final wins,
    and average seed per team; the frontend renders an odds-bar table with a
    dashed **playoff cut line**, your team highlighted, 🔒 clinched / ❌ eliminated,
    and a "you N% to make it" verdict. Reuses the same `_season_cats` helper as
    `/catranks` (one ESPN `mTeam`+`mSettings` pull). Falls back to a record-based
    model + blank section if category data is unavailable. NOTE: not real ESPN
    tiebreakers — sim seeds by wins with a random tiebreak, which is fine for odds.
  - **Top-of-tab jump-nav** (`injectJumpNav`) — the Fantasy tab's section chip row.
    v76 fix: labels now strip nested controls (so the "League" heading's
    Standings/Power toggle no longer bleeds into the chip text), and the nav is
    **re-built after the async sections render** (Waiver Wire, Category Strengths,
    Suggested Moves finish after the initial one-shot build) by re-invoking
    `injectJumpNav('fantasy')` at the end of `renderAddDrop` — the terminal call in
    every async fantasy flow. Without this, late sections had no working chip.
  - **Category Strengths** (`renderCatStrength`, `#fantasy-strength`) — a roster
    profile counting strong contributors per scoring category (HR/RBI/OPS/ERA/
    WHIP/K/W). Heuristic, NOT league-relative (labeled as such).
  - **Suggested Moves** (`renderAddDrop`, `#fantasy-adddrop`) — surfaces the hottest
    free agents (`fanState.faHot`, set in `renderWaivers`) and pairs each with a
    same-type roster player to drop: a cold/drop-watch player (`fanState.dropCandidates`)
    first, else the weakest droppable spot from the broader pool (`fanState.dropPool`,
    both set in `fillSeasonStats`, weakest-first). **Never drops a real contributor
    (v75):** each player gets a season-value read — `essential` (a good rate stat
    OPS≥.760 / ERA≤3.90 / WHIP≤1.25, or real counting totals) is excluded from ALL
    drop suggestions (even if cold — a cold star stays on the drop-WATCH display but
    is never suggested), and players with no season stats are excluded too (never cut
    someone we couldn't value). The rest rank weakest-first by `weakKey` (lowest OPS /
    highest ERA), so the worst bat/arm goes first; the drop line shows the weak stat
    (e.g. ".705 OPS"). If everyone left is a keeper, the pickup shows "🆓 OPEN". **Category-aware (v73):** pickups
    that fill a THIN scoring category sort first and get a "🎯 fills HR/RBI need" tag.
    Needs come from `fanState.catNeeds` (`{hitters:[], pitchers:[]}`, set in
    `renderCatStrength` from the same THIN/SOLID/STRONG gauges) — matched at
    hitter-vs-pitcher granularity since free agents only carry recent-form leads, not
    per-category stats. If there are hot pickups but no clearly droppable player, the
    add still shows with a "🆓 OPEN — open a roster spot" note. The whole body is
    wrapped so it NEVER leaves a bare heading: empty pickups → an explicit "no hot
    free agents" line; a thrown error → an inline message. Whichever async half
    finishes last renders the suggestions; `renderCatStrength` also re-invokes it once
    needs are known. **v74:** the cards are rendered with INLINE styles (not the
    `.ad-*` classes) — a class-based version rendered invisibly on the owner's device
    even though the cards were in the DOM and the CSS was valid (structurally identical
    `.cs-row` rendered fine; root cause never identified). Inlining the essential
    styles guarantees visibility regardless of the stylesheet. The `.ad-*` CSS rules
    are now vestigial.
  - **Waiver-run timing** — waivers process **Wed & Sun 11 PM ET**
    (`nextWaiverRun`/`nextWaiverRunLabel`); shown on the waiver wire + add/drop
    notes so pickups are framed to when they'd actually clear (no daily streaming).
  - **Live-day auto-refresh** (`scheduleLiveRefresh`) — while any roster game is
    live AND the Fantasy tab is open, force-resyncs every 5 min (matches backend
    cache TTL); cleared/re-armed each render, stops when idle or tab inactive.
  - **Owner's NFL fantasy league scoring = Half-PPR (0.5 per reception)**
    (`NFL_SCORING`, v112) — shown in the Football prep hero and reflected in the
    prep tips. Relevant when tuning the mock-draft board / any scoring-dependent
    ranking, and for the live football league once wired. Edit `NFL_SCORING` if
    the settings change.
  - **🏈 Football — Preseason Prep** (v99) — the Football chip now shows
    year-round. Until a live NFL league is wired up, selecting it renders a
    self-contained **preseason-prep view** (`renderFantasyFootball`,
    `#fantasy-football`, `.pp-*`/`.tl-*`/`.bd-*` CSS) instead of the baseball
    category sections: a **kickoff countdown** + **offseason timeline** (expected
    2026 dates, `NFL_DATES`/`daysUntil`), a personal **Draft Board** (add
    name/pos/tier, quick-add suggestion chips from `NFL_SUGGEST`, position
    filter; **each row's tier is an editable `<select>`** (`.bd-tier-sel`, v113)
    that re-ranks the player and re-sorts the board; saved on-device in
    `sportshub:fantasy:nflboard`). **v128: auto-filled from real ESPN fantasy
    draft ranks** — `autoFillNflBoard` pulls the backend
    `/api/fantasy/football/rankings` (positionally tiered) and fills the board
    once when it's empty (guard `fanState.nflRankTried`), plus a **⚡ Auto-fill
    ESPN rankings** button + source note (`sportshub:fantasy:nflboard:src`). The
    merge is **non-destructive** (adds only missing names, never overwrites your
    edited tiers); backend down → board stays manual with an honest note. And
    evergreen prep
    tips. Section order (v155): **📰 Fantasy Advice** → Team Research → League
    Keepers → Draft-Turn Plan → Contract Angle → My Draft Board → Prep Tips →
    **Offseason Timeline (last)**. `renderFantasy` hides the baseball wrapper (`#fantasy-live`) and returns
    early for football; `injectJumpNav` now skips hidden headings so the hidden
    baseball sections don't produce dead chips. The **live** football league
    view is **LIVE as of v195** (`renderFootballLive`, league `993612`) and shows
    whenever `cfg.football === true`; this prep view is the pre-league / "Draft
    Tools" mode (toggle between them). Live-view sections: stat strip · This Week
    (mirrored position-by-position matchup + win% meter) · Lineup Alerts ·
    Start/Sit · My Roster (sparkline + hot/cold + ESPN PRK badge) · Roster Shape ·
    Scoring by Week · Luck & All-Play · League (ESPN's own playoff odds) · Waiver
    Wire. Styled by the `.ffp-` **layer 6** in `styles.css` — all tokens, no
    hardcoded colours; see the v195 entry for the three bugs it replaced.
  ⚠️ **Who is in the lineup is decided by `isStarting` / `isBenched` /
  `isReserve` (v223), never by `status === 'active'` alone** — the SLOT is the
  fact and `status` is only the backend's reading of it, and that reading was
  baseball-only (`IL`, never football's `IR`) until b15. A reserve player is in
  neither the totals nor Start/Sit, and gets his own group in the roster list.
  The Labs rookie
    **Mock Draft Simulator** is a different thing (real NFL draft of incoming rookies).
  - **🏈 Fantasy Mock Draft** (v100; moved out of the Fantasy tab in v106; the
    **Labs tab** became its own top-level tab in v107) — a client-side snake
    draft vs CPU GMs. Launched from the Labs tab
    (`#labs-mock-start`) and rendered into `#labs-mock` (`renderMockDraft`;
    `closeMockDraft` clears it; state in `fanState.mock`, `.mk-*`/`.mock-*` CSS).
    Setup (teams/your slot/rounds + a **keeper toggle**; **defaults to 12 teams,
    slot 10, 15 rounds** with the owner's keepers on — see the v131 note) → draft room
    (best-available board with position filter + search, your team by position,
    recent-picks log, auto-pick / sim-rest / exit) → completion screen that lists
    **every one of your picks with its value grade** (round · overall slot, +/−
    vs board rank) plus an overall **value-vs-slot grade** (`mockGrade`). The
    sample board (~100) is **padded with generic "Depth" filler at `mockStart`**
    to `teams×rounds` so the board never empties on a deep draft (filler carries
    rank ≥900 → shown as "–", excluded from the grade). CPU
    uses a value model (`mockScore`/`mockCpuChoose`): tier-shaped rank value ×
    positional need (`MOCK_NEED` vs `MOCK_CAP`) × a per-pick reach/slide factor,
    with K/DST gated to the last two rounds — so drafts vary run-to-run and CPU
    teams draft to their needs (v104 replaced the old fixed top-3 pick, which
    played out near-identically every time). Snake order via `mockTeamOnClock`. Player pool
    is a **built-in SAMPLE board** (`MOCK_POOL_RAW`, ~100 names + K/DST) — for
    practice, NOT live ADP. Distinct from the Labs *rookie* sim.
  - **🏈 Team Research** (v101, backups added v102) — in the Football prep view,
    a team `<select>` built from a **static id list** (`NFL_TEAM_LIST`, all 32,
    Eagles default) — v101 fetched the team list from ESPN and it hung ("Loading
    teams…") on device, so v102 hardcoded the ids (stable; only per-team
    roster/depth still fetch). **v109** added a **division quick-nav** above the
    dropdown (`paintTeamNav`/`selectResearchTeam`, `NFL_DIVISIONS`/`DIVISIONS`,
    `.tr-nav`/`.tr-div`/`.tr-team-chip` CSS): 8 division chips → that division's
    4 teams as chips; the dropdown itself is grouped by division via `<optgroup>`.
    Shows **projected offensive fantasy starters +
    backups** grouped QB/RB/WR/TE
    (`renderTeamResearch`/`paintResearch`, `.tr-*` CSS). Starters come from the
    latest depth chart (`FBCORE/.../depthcharts`, `STAT_SEASON`) with the top N
    per `FANTASY_STARTERS` (QB1/RB2/WR3/TE1) marked "Projected starter" (+2 depth
    each); falls back to roster-by-position if the depth chart is empty. Each
    player row opens a **player detail modal** (`openPlayerModal`, reuses
    `#game-modal`, `.pl-*` CSS): headshot, pos·#, an injury banner when present,
    a bio grid (position/age/height/weight/college/experience from the roster
    athlete object), a **Draft Plans** card that adds/re-tiers/removes him on My
    Draft Board (v158), and a "Full profile & stats on ESPN ↗" link. **Backups show
    an estimated "% to start"** (`stealOdds`/`paintResearch`) = position base
    rate × depth-rank decay × the starter's injury severity (`injSeverity`) × the
    starter's age (`ageMult`), floored high when the starter is Out/Doubtful; a
    starter's own injury shows as a 🩹 badge on their row. **News-enriched
    (v103):** each shown player is matched to a recent **ESPN team-news** headline
    (`${SITE}/.../news?team=`, `playerNews`/`classifyNews`) — a starter with a
    downgrade signal (IR/out-for-season/suspended) pushes his primary backup to a
    high floor, a backup with a promote signal (first-team reps / named starter)
    gets bumped, and the driving headline shows on the row (🔻/🔼/🗞) and in the
    player modal's "Latest News" card. **v108:** the news card opens an **in-app
    summary** (`openNewsSummary(article, backFn)` — the raw ESPN article is kept
    on `fanState.researchNews[id].article`; a "‹ Back" returns to the player), and
    the "Full profile" link uses the canonical id **+ name slug** URL so it
    universal-links into the ESPN app instead of bouncing to a browser.
    **v111 match precision (`playerNews`/`newsNorm`):** requires the **full name**
    (word-bounded, initials/apostrophes normalized so "A.J."↔"AJ", "De'Von"↔"DeVon"),
    and allows last-name-only matching ONLY for **distinctive surnames (≥6 chars)** —
    this stops common-word surnames (Price, Love, Green, Chase, Rice…) from
    matching generic article words (the "Jadarian Price" ↔ "$9.6B purchase price"
    false positive). All ESPN free feeds, no keys — Twitter/X
    is paywalled and Reddit is browser-CORS-blocked + noisy, so neither is used.
    Clearly labeled an estimate, not a real probability. Selection +
    fetched depth are cached in `fanState.researchCache`/`researchAthletes` so the
    section survives the prep view's full re-renders. NOTE: needs a live
    connection — the sandbox can't reach ESPN, so the team list + depth data were
    NOT testable here (structure + the modal were verified with seeded data);
    verify live on device.
- **🎯 Pick'em (v218)** — the owner's season-long NFL pool, where every game is
  picked ATS, two games a week are ⭐ key games worth double, and the last
  kickoff carries a combined-score tiebreaker. **📋 This Week** lists the whole
  week (`weekSlate`, so it is never a single day — the v214 rule) with two
  spread buttons per game, the ⭐ toggle capped at two, the model's ATS read
  heat-coloured on the same scale as the AI Picks cards, the 💰 DK split where
  one exists, and a with/against-the-model badge. **📊 Season** carries six
  tiles, the **you vs the model** split, and a week-by-week table that jumps
  back into any week. **⚙️ Setup** holds the scoring, which is configurable.
  🚨 Two rules it cannot break: grading reads **the spread stored on the pick**,
  never the live feed, and **nothing here is written to the model's own
  record**.
  On a **completed** game the model's read comes off the pick itself — `md`
  for the side (v229), `mp`/`msp` for the margin and the edge (v230) — because
  ESPN drops `odds` at kickoff and this device's line snapshot only covers
  today. `pkModelSide` and `pkStoredRead` are the two doors, the **stored read
  beats the live one** wherever it exists (same rule as `sp`), and a card whose
  live read has since flipped says so rather than hiding it. **📥 Paste my picks** (v221) takes a whole week as text — one pick
  a line, `NE +3` / `Seahawks -3.5 ⭐` / `Tiebreaker 45` — behind a preview
  that states every consequence first, and an **`index.html#pk=<base64url>`
  link** (v222) delivers that same text in one tap; ⚙️ Setup's **♻️ Restore** takes a whole
  season back from the export. See the v218 and v221 entries and
  `sportshub:pickem`.

- **AI record persistence** — every pick is stashed in `localStorage`
  (`sportshub:pending`) and **auto-graded** against final results on app load
  (`gradePending`), so the all-time + vs-line tallies (`sportshub:aitally`) keep
  building even if the AI Picks tab wasn't open when games ended. Stale (>14d) purged.
  **v183: the game modal writes too** (`recordFromModal` → the shared
  `commitRow`), so a game you open from any slate card is tracked — the AI Picks
  tab only ever renders TODAY's slate, so before this a game looked at on the
  NFL/CFB tab on any other day was computed, shown and thrown away. Pregame and
  live games only; the modal never manufactures a pick for a game that's already
  final. **v184: EVERY posted game is logged** (`recordSlate`, called from
  `enrichSlate` and `renderHomeBoard`) — no tap required, and uncapped by the
  display caps, so the record is an unselected sample. **v200: `recordSlate` is
  now the ONE recording pass** — the modal's `recordFromModal` hands its single
  game to it rather than keeping a second copy of the rule (v177) — and it is
  **two-phase**: log at 8s so a pick is never lost to a short session, then, if
  that went in blind, wait out the backend's cold start (`SHARP_WAIT.record`,
  45s) and upgrade the entry in place with the sharp read. Two writers now
  (`recordSlate`, plus the AI tab's own inline pass), one write path
  (`commitRow`), all deduping on the pick's own key. **v199:
  `commitRow(r, date, {record:false})` renders a read without writing any of
  it** — that is the AI tab's look-back slate, whose games are all final, and
  predicting a finished game to grade it is look-ahead.
- **Auto-update** — `sw.js` is a network-first service worker that fetches app
  files with `cache:'no-store'`, so launches pull the newest deploy (with an
  offline cache fallback). Registered at the end of `app.js`. This replaced the
  manual `?v=` cache-busting dance. ESPN requests bypass the worker (cross-origin).
  The offline cache is **versioned** (`CACHE = 'sportshub-vN'`) and the `activate`
  handler purges any older `sportshub-*` caches — bump it alongside `APP_VERSION`.
- **HTML escaping** — names/headlines/descriptions from ESPN or the fantasy league
  are run through `esc()` before being interpolated into `innerHTML`, so a stray
  `&`/`<`/`'` in a name can't break markup or inject HTML. Use `esc()` for any new
  external-data interpolation.
- **Accessibility** — the tab bar is a real ARIA tablist (`role="tablist"`/`tab`/
  `tabpanel`, `aria-selected` toggled in `showTab`); interactive controls meet the
  44px touch-target floor; keyboard focus shows a `:focus-visible` ring.

## localStorage keys

- `sportshub:appearance` — local light (default) or dark presentation.
  Applies through `data-hub-theme` without migrating unrelated preferences.

- `sportshub:duo-mode` — fold layout mode (v391): `auto`, `book`, `seated` or
  `off`. Legacy `on` reads as `seated`, legacy `off` as `off`. Missing or invalid
  values = `auto`. `?duo=book|seated|off|auto` writes it. Device-only; no sync.

- `sportshub:sit-sort:v1` — v350 Situational trends sort and minimum-games choice (`{sort, min}`). Device-only view preference.

- `sportshub:clv:v1` — v345 last pregame quotes per settled NFL/CFB event (`sport|event_id|provider` → `{spread?, total?, at}` or `{miss, at}`), read once from `betting_quote_snapshots` for the Performance CLV section. Device cache only; safe to clear.

- `sportshub:signals-lab:v1` — v344 Signals Lab games the owner logs by hand (array of seed-shaped rows: week, away/home team + signals, closing away spread, scores). Device-only research data; the 116-game seed lives in `data/an-signals.json`, not here.

- `sportshub:nfl-evidence:v1` — per-event immutable scouting observations, source URLs, fact/opinion tags, expiration timestamps; local only, exportable, zero automatic weight.

- `sportshub:desk:watch:v1` — up to 80 sport/event bookmarks with an optional
  800-character note, saved time and schedule labels. Device-only; not a bet
  ledger or forecast store. Invalid or duplicate entries are normalized.
- `sportshub:desk:board-open` — remembered model-watchlist disclosure on Today.

- `sportshub:signals:v1` — bounded complete read-only evidence response cache; durable source is Supabase. Failed partial queries never replace complete cached results.

- `sportshub:cloud-ai:v1` — last successful read-only Supabase response
  (`ai_predictions` plus newest `ai_job_runs` row). It is a display/offline
  cache, not the source of truth; the durable record is in Supabase and the
  scheduled writer runs without the browser.

- **v232 evidence additions (no legacy rewrite):** pending and tally entries
  carry `q` with version, observation/start time, market, price, probability,
  normalized odds, projection, data quality and sharp applied/monitor mode.
  Moneyline rows carry features/CFB ratings; grading adds final scores. Pushes
  use `pu:1,c:null` and are excluded from W–L. See the v232 audit for field
  orientation and missing-price semantics.

- `sportshub:aitally` — graded pick results (all-time + vs-line record). Three
  markets share the store, keyed apart and counted apart: moneyline (`{gameId}`),
  totals (`{gameId}:t`, `t:1`) and ATS (`{gameId}:s`, `a:1`). v83+:
  entries also carry `{s, d, cf, p, m}` (sport, date, confidence, pick,
  matchup) for the Report Card; older `{c,e}`-only entries remain valid.
  v159+ totals entries carry `pt` (the model's projected total); v160+ side
  entries carry `sh` (points the sharp-money factor moved the pick, signed
  toward the side taken — absent when there was no qualifying split); v164+
  entries carry `gp` (model-vs-market gap) and `tr` (ladder tier), and ATS
  entries carry `pm` (the model's projected margin). **v227+ entries carry `st`
  = ESPN's `seasonType`** (1 pre / 2 regular / 3 post), on all three markets and
  in the pending queue. ⚠️ It exists so `clearNflPreseason` can tell a preseason
  pick from a real one WITHOUT trusting a hand-maintained kickoff date — which
  deleted the 2026 season opener on every launch (v227). An entry with
  `st !== 1` is never purged; entries written before v227 carry no `st` and
  still fall back to the date rule. **v200+ side entries carry
  `sr: 1`** = the DK splits feed was READABLE when the pick was made, whether or
  not that game cleared the 7-point deadband. ⚠️ It is what makes an absent `sh`
  tellable from "the money was balanced" — without it the two are identical in
  the record, which is exactly what hid the v200 bug. Entries before v200 carry
  no `sr` at all, so a coverage figure spanning the ship reads artificially low;
  split at the ship date.
- `sportshub:pending` — ungraded picks awaiting results, surfaced in the Report
  Card's **📥 Logged, awaiting results** section since v185 (which also added `m`,
  the matchup label, so the queue can name its games — v186 moved those named
  rows into Recent picks, **v201 moved them back here**, because Recent picks
  is graded games only now). **v183: written by
  BOTH the AI Picks tab and the game modal**, through the shared `commitRow`;
  every writer dedupes on the pick's own key, so the two can see the same game
  without double-counting it. (v83+ includes `conf`;
  v160+ includes `sh`; v164+ includes `gp`/`tr`, plus `:s` ATS rows carrying
  `hsp` (the home-oriented spread) so they can be graded without re-fetching odds;
  v200+ includes `sr`.) **v232: first-write-wins has no exception.** The
  recorder's later feed read may affect what is shown, not overwrite the saved
  forecast. Only pregame state with future kickoff can log. Unresolved entries
  older than the automatic 14-day retry window are retained for review.
- `sportshub:marginbias` — v204: one row per priced NFL/CFB game
  (`{d, s, x, sp}`; `x` = model margin + home spread, `sp` = the spread),
  30-day purge. The untruncated spread-side instrument; read by
  `marginBiasStats()`. `sportshub:totbias` rows may carry `b:1` since v204 =
  a projection past `TOT_MAX_DIFF`, excluded from the mean as a data hole.
- `sportshub:dc2:{url}` / `sportshub:dc2idx` — **the disk cache** (v210, v212):
  the last good payload per allow-listed URL (`{at, d}`) plus an index of
  `{at, n, k}` — bytes and keep-class — driving eviction. **Bump the digit in
  `DC_NS`/`DC_IDX` to invalidate every entry at once**; that is the migration
  path if a payload shape ever changes, and `dcPurgeLegacy()` at boot reclaims
  the abandoned namespace. `dcClear()` empties it (also wired to a button on
  the About tab, which reports the size); it is pure cache, so losing it costs
  one reload and nothing else.
- `sportshub:league:{sport}` — **the ASSEMBLED fantasy league** (v212), the
  object football's `fantasy-sync.js` (v321) or baseball's `syncLeagueOnce` builds,
  so the Fantasy tab can
  paint the last load with no network and nothing to reassemble. Same pattern
  as `powerlab:season` / `sportshub:fparticles`. ⚠️ It is deliberately NOT the
  same thing as the generic disk cache: that caches raw responses on a shared
  evictable budget, and this view does not read raw responses. Carries
  `syncedAt` (football also `coreSyncedAt`), the time the full network core
  succeeded. Baseball retains the oldest raw payload `__at` semantics. A failed
  football core never advances these timestamps. Since v306 it
  may also carry `carried: {freeAgents?, rosters?, standings?, season?}` — timestamps of sections
  kept from an earlier sync because the fresh call failed (≤3 days old).
- `sportshub:pickem` — 🎯 the owner's ATS pool (v218), keyed by season →
  `{cfg, weeks: {N: {picks: {gameId: {side, sp, md, at, m}}, keys: [], tb}}}`.
  ⚠️ **`sp` is the spread the pick was made at and is what grading reads** —
  the pool locks its number on Wednesday while ESPN's keeps moving, so
  re-reading the feed at grade time would mark picks wrong that the league
  scored as wins. **`md` is the model's side at pick time**, which is what
  makes the you-vs-model split honest — and, since v229, what a finished
  game's card shows, since by then there is no number left to price.
  **`mp`/`msp`/`mq` (v230) are that read's projected margin, the home-oriented
  number it was priced against, and whether it cleared the bar** — written as
  ONE unit with `md` and never re-written, so the snapshot can never end up
  half from one day and half from another. Everything else (`edge`, side,
  label, that side's spread) is DERIVED by `pkStoredRead` through atsRead's own
  arithmetic; do not add a second stored copy. Picks made before v230 carry
  `md` alone and are never back-filled. Nothing here ever reaches
  `sportshub:aitally`.
  ⚠️ Written by tapping the tab, by 🤖 Fill from the model, by the v221
  **📥 paste importer** on 📋 This Week (which a v222 **`#pk=` link** also
  feeds — same parser, same preview, still one confirming tap), and by
  ⚙️ Setup's **♻️ Restore**
  (which replaces the whole season — that is how it crosses the Safari / PWA
  storage split). No session can write to the device, so a week of picks sent
  to Claude in a chat still has to be pasted in by the owner — but that is now
  one paste rather than sixteen taps. ⚠️ An imported `sp` is **home-oriented**,
  so an away pick is stored negated; see v221.
- `sportshub:mlbidx` — cached MLB player→team index for fantasy auto-detect.
- `sportshub:lines:{YYYYMMDD}` — device-local line tracking for today's games:
  first-seen, latest, and (v167) a bounded **`hist`** of every observed change
  with the numeric spread, which is what the 🔪 Sharp Action move counts are
  built from. Only today's key is kept; older days are purged on write.
  **v244:** permanent NFL observations now also live in Supabase; this local cache
  remains the legacy display fallback and does not power the new research results.
  **v224 gave it a second job**: ESPN's scoreboard drops `odds` at kickoff, so
  once a game has started its card falls back to the **last pregame snapshot**
  here for the spread, total and moneylines (`lineRec` → `pregameOdds` →
  `shownOdds`) and says so. ⚠️ That restore is **display-only** — `buildBoard`
  keeps `info`/`gap`/`tier`/`ats`/`tot` on the live feed, which is what
  `commitRow` records, or a finished game could acquire a spread pick it never
  had. Written only while a game is `scheduled`, by `getGames`, `weekSlate`
  and (v224) `enrichSlate`.
- `sportshub:debugbooks` — set to `'1'` to log ESPN's raw `pickcenter` payload
  to the console when a game opens (v167; the multi-book shape is unverified).
- `sportshub:fantasy:{sport}` — the saved fantasy roster, one per sport
  (`fanKey(sport)`, e.g. `sportshub:fantasy:baseball`).
- `sportshub:cfg` — which sports have a league configured on the backend
  (`{at, configured}`, written by `leagueConfig`, v198). `fanState.cfg` is
  in-memory only, so without this every launch spent up to a minute not knowing
  which Fantasy view to render. **v207: it is also the gate on `warmFantasy()`**
  — a device with no remembered league pulls no roster at boot. It is an
  optimistic head start, never the source of truth: the real `/api/health`
  check still runs and corrects it.
- ~~`powerlab:draft` / `powerlab:pub` / `powerlab:season` / `powerlab:spice`~~ —
  **the Power Rankings Lab's keys, and the lab left this repo on 10 Sep 2026.**
  Nothing here reads or writes them; they are documented in
  `mcdermottj639/League-History`. Devices that used the lab while it lived here
  still carry them, harmlessly — same as `sportshub:sharp` and
  `sportshub:palette`.
- `sportshub:fparticles` — last good FantasyPros article list (`{at, items}`), so
  the 📰 Fantasy Advice section paints instantly and still shows something when
  the backend is asleep.
- `sportshub:secs` — per-section collapse choices keyed by stable heading or
  explicit section ID. v272 retains these across launches; long pages default
  to their first one or two sections open. Jump navigation opens its target;
  Expand all remains available. No startup reset.

- `sportshub:railoff` — leagues the user has filtered OUT of the top rail
  (array of sport keys). Only the hidden ones are stored, so a league you've
  never touched — including one whose season starts next week — shows by default.
- `sportshub:palette` / `sportshub:theme` — **BOTH DEAD as of v219**, when dark
  mode was removed. Nothing reads or writes them, so a device that saved
  `'onyx'` cannot resurrect a palette whose tokens no longer exist — asserted
  by test. Left on devices, harmless, like `sportshub:sharp`.
- `sportshub:railhidden` — absence defaults to closed in v272; explicit `0` stays open.  `'1'` when the owner has folded the top rail (v187).
  Re-asserted after every rail repaint, so the 30s refresh can't re-open it.
- `sportshub:sharp` — **DEAD as of v192.** Held the 💰 sharp-money toggle's
  state; the toggle is gone and the sharp read always shows. Nothing reads this
  key any more. Left unremoved on devices, harmless.
- Note: localStorage is **per browser/device** — the home-screen PWA and Safari
  keep separate tallies/rosters.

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

## 💾 Storage & lifecycle — measured, not guessed (Sep 2026)

The owner asked whether two apps in one repo is "too much for GitHub and
everything". **It is nowhere near any hosting limit.** The one number that IS
under pressure is this file. Re-measure rather than trusting these figures if
the repo has grown a lot.

**Re-measured 10 Sep 2026**, after League History left. The Supabase row that
used to sit here belonged to Family Survivor and went with it in September.

| What | Now | The limit | Headroom |
|---|---|---|---|
| Deployed site (what Pages serves) | **~2.3 MB** | 1 GB published site | 0.23 % |
| Packed git objects | **~5.2 MB** | 1 GB repo (soft), 100 MB/file (hard) | 0.5 % |
| Pages bandwidth | one person, a few opens a day | 100 GB/month (soft) | rounding error |
| `CLAUDE.md` | **~6,630 lines / 469 KB** | none, but see below | — |

- **🚨 The real constraint is `CLAUDE.md` itself, and it is now the largest
  thing in the repo** — read in full at the start of every session, and at
  **~6,630 lines / 469 KB** it is over twice what it was in early September
  and larger than `app.js`'s source. Two splits have already been made for
  exactly this reason: Family Survivor took 705 lines out on 3 Sep, and
  League History + the Power Rankings Lab took ~200 more out on 10 Sep (99
  lines of lab documentation and 13 of storage keys moved into that repo's own
  file, where only its sessions pay for them). **When a section describes
  something that is really its own thing, give it its own file.**
- ⚠️ **The growth is the CHANGELOG, and it is deliberate** — this file's own
  standing rule is that entries are annotated, never rewritten, because the
  reasoning behind a decision is what stops the next session repeating a
  mistake. That is worth paying for. But it does mean the next reduction has
  to come from splitting, not from trimming prose: **the honest lever is
  moving a subject out, not making the record shorter.** A plausible next
  candidate is the Labs pages (`draft`/`trivia`/`workout`), which are ~130
  lines of Files documentation for three standalone apps that share nothing
  with `app.js` but the stylesheet.
- ⚠️ **`sportshub:aitally` is the one key that grows without bound.** It used
  to share a ~5 MB origin quota with Survivor, which has moved out — so the
  whole bucket is Sports-Hub's now, but the growth is still worth watching. **`sportshub:aitally` is the only key here that
  grows without bound** — every graded pick, forever, and v184 made that every
  posted game rather than only the tapped ones. At ~120 bytes an entry a full
  season across four sports is single-digit MB, so it is worth watching but is
  not urgent; if it ever needs capping, cap by DATE, never by count, or the
  calibration sample silently loses its oldest era.
- `sportshub:lines:{date}` self-purges to today only, and `sportshub:pending`
  purges at 14 days. Those two cannot grow.
- **Neither move was made for storage** — `survivor/` went for the three
  reasons in its banner and League History for the two in its own, and none of
  the five was a size limit. The `CLAUDE.md` saving was a side effect both
  times, and a welcome one.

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
