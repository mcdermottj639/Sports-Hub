# Sports Hub: features built

> **ARCHIVE / REFERENCE — not default context.** Moved word for word from the repo-root `CLAUDE.md` (69dbbd6) on December 23, 2026. Where this text and the root `CLAUDE.md` disagree, the root page wins.

> Open it when: you change a screen and need to know what it already does and in what order. Search first (`grep -n "word" docs/claude/features.md`), then read those lines (`sed -n 120,160p`).

<!-- original lines 8658-9204 -->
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

