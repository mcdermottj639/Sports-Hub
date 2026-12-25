# CLAUDE.md — Sports-Hub

This page holds what every job needs. The whole old file is in `docs/claude/`, moved word for word on December 23, 2026. The table at the end says which notes file to open for which job.
New release notes go in the notes files: at the top of the changelog in `docs/claude/release-log.md`, not on this page.

## What this is

**Sports-Hub** is a personal sports decision workspace for the owner (a Philadelphia
Eagles superfan; also follows Red Sox, NFL, **college football (Top 25)**, MLB,
NBA, men’s Division I college basketball, and golf). The UI is a **static browser app** — HTML/CSS/vanilla JS, no
build step or framework — shipped from this repo via **GitHub Pages**. Two
scoped services sit behind it: Render for private fantasy-league sync and
Supabase for durable, scheduled AI-pick capture and grading.

Live URL: **https://mcdermottj639.github.io/Sports-Hub/**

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

### One app, one owner

- ⚠️ **This file is Sports-Hub only.** Anything about Survivor lives in that repo's own `CLAUDE.md`. Do not add a second application to this one.
- **Nothing in this repo depends on it and nothing here should recreate it.** (Family Survivor)
- Sports-Hub is ONE person's app at a URL whose sibling paths carry a betting model and a fantasy team. League History is a link handed to **eleven other people**. Same reasoning as Family Survivor, and the same rule follows from it — **do not add a second application to this repo.**
- ⚠️ **And a 13-season archive must exist exactly ONCE.** Two copies diverge, and then neither can be trusted. If something here ever needs league history, link to that app; do not copy the data back.

## Live data, saved picks and private settings

### Supabase (`supabase/`) — LIVE, powers automatic AI Picks history
Project `sports-hub` (`oqrfdhoyyogjmiqmjhnp`, us-east-2) is deliberately
separate from `family-survivor`. `sports-hub-ai` is a JWT-protected Edge
Function invoked by pg_cron at minutes 7 and 37 every hour. Since 24 Oct 2026
the deployed entrypoint is a one-line shim importing the collector from this
repo at a pinned commit (see the collector-fix entry under Current version). It reads ESPN,
saves immutable first pregame NFL/Top-25-CFB/MLB/NBA/CBB observations in
`public.ai_predictions`, grades finals, and audits each run in
`public.ai_job_runs`. v244 adds an independent `sports-hub-odds` job and
normalized permanent NFL history; see `BETTING_SIGNALS.md`. The first verified run on 15 Sep 2026 completed in 15s
and inserted 99 market rows with zero post-kickoff observations. Project URL
and invocation token live in Vault; the Edge Function's service-role key is
automatic and never enters git. The browser carries only the project's
publishable key in `supabase-config.js`: RLS and grants allow anonymous SELECT
and deny anonymous writes. `cloud-ai.js` reads the entire durable history in pages. Official model
performance uses cloud rows only; older device records remain available separately.
Missing prices can be filled only before kickoff at the frozen line, side and
provider, with a separate price observation timestamp; forecasts stay immutable.
A winner pick saved before any line existed (provider null — CFB is often saved
a week early) may take the first DraftKings pregame price for its side instead;
its provider column stays null and `snapshot.priceSource` says
`espn_first_draftkings_pregame`. Capture therefore does not require opening the app.

- `prop_games`, `prop_picks` and `prop_runs` are read-only publicly; a trigger protects original captures.
- Config (league IDs, ESPN `espn_s2`/`SWID` cookies, team id) lives ONLY in the host's env vars — never in the repo;
- Immutable first-pregame `ai_predictions` rows are never rewritten.
- Preserve same-time baseline/PPP snapshots, first-capture immutability, kickoff gates and research-only separation. `scripts/validate-nfl-ppp-shadow.js` evaluates future settled rows; do not promote based merely on reaching 150 games. Deploy the collector with `_shared/nfl-ppp-shadow.js` and preserve JWT verification.
- `scripts/publish-picks.mjs`: Forecasts only, no stake or advice wording, under 100 KB (`tests/publish-picks.test.js`). Not scheduled: a GitHub Actions schedule waits on the owner's yes, so the file exists only after a manual run.
- Player props: It does not claim demonstrated betting value. Missing lines, insufficient history and source failures remain explicit coverage states.

## 🧮 Before you touch ANY model constant
Several model fixes are shipped but not yet verified against results. There
is a checklist of exactly what to read, where, and what "it worked" looks
like — search this file for **"⏳ Open measurements"** (it sits below the
"Current version" line and the changelog entries under it). The rule that section enforces is the
one this repo has followed since v126: **measure, then fit — and never refit
on a sample the change itself produced.**

"Open measurements" is now `docs/claude/measurements.md`.

- The repo's method is *measure, then fit* — and never refit on a sample the change itself produced.
- **The record lives in localStorage on the owner's phone, so no session can read it unaided** — the export button is the only way it ever gets off the device.
- Review coverage, winner calibration, neutral/home splits, early-season priors and margin/total bias before promotion. The 2025–26 holdout is already used for evaluation and must not become a tuning sample. (college basketball)

## ⚠️ Standing rule: keep this file current
Whenever you change the architecture, build/deploy pipeline, data model, or
add/remove a feature, **update the relevant section of this file in the SAME
change** (same commit). Future sessions rely on this file being accurate —
don't wait to be asked. When you bump `APP_VERSION`, also update the
"Current version" line below if it's drifted.

**Two kinds of section, and they are maintained differently:**
- **Current-state sections** (What this is · Hard constraints · Files ·
  Architecture notes · Features built · localStorage keys) describe the app as
  it is TODAY. Rewrite them in place. They must never describe a past build.
- **The changelog** under "Current version" is a record of decisions and the
  reasoning behind them, so entries are NOT rewritten — but they are written
  in the present tense ("`.tabs` is now ONE line that scrolls sideways"), which
  means a stale one reads as current to anyone who greps. So when a change
  invalidates an older entry, **add an inline `⚠️ SUPERSEDED in vN` marker to
  that entry** naming what replaced it. Both halves are required: the new
  entry explains what you did, the marker stops the old one lying. (v187 broke
  this rule for a version — the v163/v166/v172/v175 entries went on describing
  a scrolling tab rail and a league-filter row after both were gone. v190
  added the markers.)

The sections named above are now files: `files.md`, `architecture.md`, `features.md`, `storage.md` and `release-log.md` in `docs/claude/`.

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

### Collectors and the backend ship separately

- merging does not deploy Edge functions (The MCP deploy cannot carry the ~160 KB bundle in one call, so the deployed `sports-hub-ai` entrypoint is a **one-line shim** that imports `https://raw.githubusercontent.com/mcdermottj639/Sports-Hub/<commit>/supabase/functions/sports-hub-ai/index.ts` at a PINNED commit;)
- **To release the collector: push `main`, then redeploy the shim with the new commit hash, JWT verification on.** `get_edge_function` readback shows only the shim; verify a release by the hash in it plus `details.app` on the next `ai_job_runs` row.
- Deploy `sports-hub-ai/index.ts`, `signals.ts`, `football-research.ts` and all imported shared JS files together with JWT verification ON.
- The collector reads the file from `main` via raw.githubusercontent (5-min cache), so a new override is a data-only commit with no redeploy; (`data/nfl-qb-overrides.json`)
- Fantasy backend: After any backend change, confirm the live build via `GET /api/health` → `version` (`SERVER_VERSION` in `main.py`, bump it on backend changes). Deploy steps: `server/RENDER.md`.

## Testing reality

- The sandbox **cannot reach ESPN** (network blocked / not in allowlist), and
  `WebFetch` is 403'd. So you **cannot test live data from here** — code
  defensively with graceful fallbacks, and have the user verify via screenshots.
  Several data-shape assumptions (e.g. standings hierarchy) were tuned from the
  user's screenshots, not from live calls.
- One suite: `node --test tests/<name>.test.js`. All of them: `node --test tests/*.test.js`. These notes: `node --test tests/claude-docs.test.cjs`.

## GitHub Pages gotcha

- Pages must be enabled manually (Settings → Pages → Deploy from branch → `main`
  / root). A bot cannot enable it. If links 404, that's the first thing to check.

## Style of work the owner expects

- Be honest about platform limits (CORS, paid APIs, caching) instead of shipping
  something flaky. When something can't work client-side, say so and offer the
  real options (incl. "do nothing").
- Ship small, verifiable increments; bump the version each time so the owner can
  confirm. They verify on iPhone (Safari + home-screen PWA) and a desktop app.

## Where things are

| Part | Files |
|---|---|
| App shell, screens, navigation | `index.html`, `app.js`, `desk.js`, `desk-core.js`, `desk.css`, `styles.css`, `mobile-chrome.js`, `sw.js` |
| iPhone Duo layouts | `duo.js`, `duo.css`, `duo-hub.*`, `duo-ranks.*`, `duo-models.*`, `duo-fantasy.*`, `duo-replay.js`, `duo-sections.css` |
| Models | `supabase/functions/_shared/`, `ai-model-utils.js`, `nfl-model.js`, `football-development.js` |
| Scheduled collectors and database | `supabase/`, `BETTING_SIGNALS.md`, `docs/PLAYER_PROPS.md` |
| Results, records and research pages | `performance-*`, `cloud-ai.js`, `cloud-signals.js`, `betting-signals-ui.js`, `sports-evidence*`, `matchup-context.*`, `market-check*`, `signals-lab.*` |
| League pages | `nba-page.js`, `cbb-page.js`, `nfl-football-ui.js`, `football-field.js` |
| Fantasy | `matchup-hq.js`, `fantasy-sync.js`, `server/`, `render.yaml` |
| Labs | `draft.*`, `trivia.*`, `workout.*` |
| Data and jobs | `data/`, `scripts/`, `.github/workflows/`, `scriptable/` |

## Which notes file to open

| Before you | Open |
|---|---|
| Change any file | `docs/claude/files.md`, that file's entry (what it owns, what it must not touch) |
| Change ANY model constant, a grading rule or a threshold | `docs/claude/measurements.md`, then that model's entries in `release-log.md` |
| Touch a collector, `ai_predictions`, props, odds capture or a grading job | `docs/claude/overview.md` and `release-log.md` (search "Collector fix") |
| Touch the fantasy backend or league sync | `docs/claude/overview.md` ("Optional backend"), `server/RENDER.md` |
| Touch data loading, caching, dates, weekly slates or navigation | `docs/claude/architecture.md` |
| Change a screen | `docs/claude/features.md` |
| Touch layout, the Duo, text size or tap size | `docs/claude/release-log.md` (search "Duo", "v389", "v391", "v393") |
| Add, rename or clear a saved key | `docs/claude/storage.md` |
| Add a data source or an embed, or a link gives a 404 | `docs/claude/gotchas.md` |
| Ask why something is the way it is | `docs/claude/release-log.md` (search by version, file or feature) |
| Run the monthly brainstorm | `docs/claude/measurements.md` ("Monthly brainstorm log") |

Code comments that cite this file mean the notes: "Open measurements" is `measurements.md`, "Files" is `files.md`, and a version such as v393 is in `release-log.md`.
`docs/claude/MIGRATION.json` lists every moved block with its hash, and `tests/claude-docs.test.cjs` checks them.
