# Sports Hub: overview, services and the hard constraints as they were

> **ARCHIVE / REFERENCE — not default context.** Moved word for word from the repo-root `CLAUDE.md` (69dbbd6) on December 23, 2026. Where this text and the root `CLAUDE.md` disagree, the root page wins.

> Open it when: you touch the Supabase collectors, player props, the fantasy backend on Render or the live score refresh, or you need the full story behind a rule on the root page. Search first (`grep -n "word" docs/claude/overview.md`), then read those lines (`sed -n 120,160p`).

<!-- original lines 1-300 -->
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

