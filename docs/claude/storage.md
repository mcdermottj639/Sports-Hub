# Sports Hub: localStorage keys and storage limits

> **ARCHIVE / REFERENCE — not default context.** Moved word for word from the repo-root `CLAUDE.md` (69dbbd6) on December 23, 2026. Where this text and the root `CLAUDE.md` disagree, the root page wins.

> Open it when: you add, rename or clear a saved key, or ask whether something will fit. Search first (`grep -n "word" docs/claude/storage.md`), then read those lines (`sed -n 120,160p`).

<!-- original lines 9205-9381 -->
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


<!-- original lines 9395-9444 -->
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

