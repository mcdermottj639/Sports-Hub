# Sports Hub: what each file owns

> **ARCHIVE / REFERENCE — not default context.** Moved word for word from the repo-root `CLAUDE.md` (69dbbd6) on December 23, 2026. Where this text and the root `CLAUDE.md` disagree, the root page wins.

> Open it when: you are about to change a file. Its entry says what it owns, what it must not touch and which test covers it. The `styles.css` layers and the Labs pages are here too. Search first (`grep -n "word" docs/claude/files.md`), then read those lines (`sed -n 120,160p`).

<!-- original lines 301-728 -->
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

## Added since the move

- `sample-mode.js` — the made-up season behind `?sample=1` (v403): fake feeds, storage kept in memory, a yellow SAMPLE tag. `index.html` loads it only when the address asks for it. Test: `tests/sample-mode.test.js`.
- `sw.js` — since v403 app files come from the phone until the release number goes up; the page and the data files are still asked for first. This replaces "network-first" above.
