# Sports Hub: open measurements and the monthly log

> **ARCHIVE / REFERENCE — not default context.** Moved word for word from the repo-root `CLAUDE.md` (69dbbd6) on December 23, 2026. Where this text and the root `CLAUDE.md` disagree, the root page wins.

> Open it when: you are about to change ANY model constant, read the pick record, or run the monthly brainstorm. Search first (`grep -n "word" docs/claude/measurements.md`), then read those lines (`sed -n 120,160p`).

<!-- original lines 6714-6829 -->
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

