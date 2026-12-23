/* Lab measurement, not a bet. Football totals challengers, frozen Dec 23 2026.
 *
 *   nfl-totals-lab-v1   rebuilt NFL total. Misses by less than the live engine on unseen
 *                       games, still by more than the betting line.
 *   cfb-totals-lab-v1   rebuilt college total. Not better than the live formula.
 *
 * Neither one beat the line, so `pick` is always null: these are projections only.
 * Weights live in totals-lab-v1.json (fitted on seasons through 2024). Plan, tests and
 * results: lab/TOTALS-PLAN.md and lab/results/2026-12-23-football-totals.json.
 * Nothing here is imported by the app's official picks or by the collector. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SportsHubTotalsChallenger = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = Object.freeze({ nfl: 'nfl-totals-lab-v1', cfb: 'cfb-totals-lab-v1' });
  const NO_PICK = 'No total model here has beaten the betting line on unseen games, so this is a projection only.';
  const HOUR = 36e5, DAY = 864e5;
  const finite = (v) => typeof v === 'number' && Number.isFinite(v);
  const alias = (t) => ({ OAK: 'LV', SD: 'LAC', STL: 'LA', LAR: 'LA', WSH: 'WAS' }[t] || t);

  /** Frozen weights times inputs. With a line, also the line-anchored number. */
  function project(config, sport, inputs, line = null, kind = 'closing') {
    const m = config?.sports?.[sport];
    const missing = m ? m.inputs.filter((k) => !finite(inputs?.[k])) : ['config'];
    const base = { version: VERSION[sport] || null, researchOnly: true, pick: null, reason: NO_PICK };
    if (missing.length) return { ...base, available: false, missing, projection: null, anchored: null };
    const projection = m.inputs.reduce((s, k, i) => s + m.weights[i] * inputs[k], m.constant);
    if (!(projection > 10 && projection < 100)) return { ...base, available: false, missing: ['out of range'], projection: null, anchored: null };
    let anchored = null;
    const a = m.anchors?.[kind];
    if (finite(line) && a) {
      const x = { ...inputs, gap: projection - line, lineDev: line - inputs.level };
      anchored = line + a.inputs.reduce((s, k, i) => s + a.weights[i] * x[k], a.constant);
    }
    return { ...base, available: true, missing: [], projection, middle: projection + m.middle_shift, anchored };
  }

  function solve(A, B) { // Gaussian elimination with partial pivoting; A is small and well conditioned
    const n = A.length, M = A.map((r, i) => [...r, B[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = c + 1; r < n; r++) {
        const f = M[r][c] / M[c][c]; if (!f) continue;
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
    return x;
  }

  /** Opponent-adjusted points, same arithmetic as lab/totals/ratings.py (one division, no recency weight).
   *  Uses only games that started at least six hours before `cutoff`. */
  function ratings(games, season, cutoff, { prior = 6, carry = 0.7 } = {}) {
    const seasons = [...new Set(games.map((g) => g.season))].filter((s) => s < season).sort((a, b) => a - b);
    const one = (yr, cut, prev) => {
      const rows = games.filter((g) => g.season === yr && g.t + 6 * HOUR < cut).sort((a, b) => a.t - b.t);
      const teams = [...new Set([...rows.flatMap((g) => [g.home, g.away]), ...(prev ? prev.teams : [])])].sort();
      const at = new Map(teams.map((t, i) => [t, i])), n = teams.length, p = 2 * n + 2;
      const A = Array.from({ length: p }, () => new Array(p).fill(0)), B = new Array(p).fill(0);
      for (const g of rows) for (const [me, op, y, sign] of [[g.home, g.away, g.homePoints, 1], [g.away, g.home, g.awayPoints, -1]]) {
        const cols = [[at.get(me), 1], [n + at.get(op), 1], [2 * n, 1]];
        if (!g.neutral) cols.push([2 * n + 1, 0.5 * sign]);
        for (const [c, v] of cols) { B[c] += v * y; for (const [d, w] of cols) A[c][d] += v * w; }
      }
      for (let i = 0; i < 2 * n; i++) {
        const t = teams[i % n], j = prev ? prev.at.get(t) : undefined;
        A[i][i] += prior;
        if (j !== undefined) B[i] += prior * carry * (i < n ? prev.off[j] : prev.def[j]);
      }
      A[2 * n][2 * n] += prev ? 10 : 1e-6; if (prev) B[2 * n] += 10 * prev.league;
      A[2 * n + 1][2 * n + 1] += prev ? 20 : 1e-3; if (prev) B[2 * n + 1] += 20 * prev.home;
      const x = solve(A, B);
      return { teams, at, off: x.slice(0, n), def: x.slice(n, 2 * n), league: x[2 * n], home: x[2 * n + 1], used: rows.length };
    };
    let prev = null;
    for (const s of seasons) if (!prev || seasons.includes(s - 1)) prev = one(s, Infinity, prev); else prev = one(s, Infinity, null);
    return one(season, cutoff, seasons.includes(season - 1) ? prev : null);
  }
  function expectedTotal(r, home, away) {
    const i = r.at.get(home), j = r.at.get(away);
    return i === undefined || j === undefined ? null : 2 * r.league + r.off[i] + r.off[j] + r.def[i] + r.def[j];
  }

  const DIVISIONS = ['BUF MIA NE NYJ', 'BAL CIN CLE PIT', 'HOU IND JAX TEN', 'DEN KC LAC LV', 'DAL NYG PHI WAS', 'CHI DET GB MIN', 'ATL CAR NO TB', 'ARI LA SEA SF'].map((d) => d.split(' '));
  // Home stadiums with a fixed or closing roof. Whether a closing roof is open is only known on game day.
  const INDOOR = new Set(['ARI', 'ATL', 'DAL', 'DET', 'HOU', 'IND', 'LA', 'LAC', 'LV', 'MIN', 'NO']);
  /** Situation flags that need no extra feed. A neutral-site game needs its own `indoor` value. */
  function nflFlags(history, game) {
    const h = alias(game.home), a = alias(game.away), start = Date.parse(game.date);
    const et = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    const rest = (t) => {
      const last = (history.games || []).filter((g) => (alias(g.home) === t || alias(g.away) === t) && g.season === game.season && Date.parse(g.date) < start).sort((x, y) => Date.parse(y.date) - Date.parse(x.date))[0];
      return last ? Math.round((Date.parse(et(start)) - Date.parse(et(Date.parse(last.date)))) / DAY) : 7;
    };
    return { division: DIVISIONS.some((d) => d.includes(h) && d.includes(a)), short: rest(h) <= 4 && rest(a) <= 4, indoor: game.neutral ? !!game.indoor : INDOOR.has(h) };
  }

  /** Every NFL input from the app's own play-by-play file (data/nfl-football-live.json shape).
   *  F and PPP are the live shared modules. `features` may be the live engine's saved inputs, which
   *  already carry the expected quarterbacks. */
  function nflInputs({ F, PPP }, history, game, at, features = null) {
    const cut = Date.parse(at);
    if (!(cut < Date.parse(game.date))) return null; // never after kickoff
    const past = [...new Map((history.games || []).map((g) => [g.id, g])).values()];
    const rows = past.map((g) => ({ t: Date.parse(g.date), season: g.season, home: alias(g.home), away: alias(g.away), neutral: !!g.neutral, homePoints: g.homeScore, awayPoints: g.awayScore }));
    const f = features || F.features(F.build(history, at), game);
    const p = PPP.project(history, game, at);
    if (!f || !p.available) return null;
    const year = rows.filter((g) => g.t > cut - 365 * DAY && g.t + 6 * HOUR < cut);
    const pts = expectedTotal(ratings(rows, game.season, cut), alias(game.home), alias(game.away));
    const flag = (v) => (v ? 1 : 0);
    return { passSum: f.passSum, rushSum: f.rushSum, qbSum: f.qbSum, accuracySum: f.accuracySum, sackSum: f.sackSum, successSum: f.successSum, explosiveSum: f.explosiveSum, pace: f.pace,
      level: year.length ? year.reduce((s, g) => s + g.homePoints + g.awayPoints, 0) / year.length : null, pts, ppp_cap: p.total,
      indoor: flag(game.indoor), neutral: flag(game.neutral), division: flag(game.division), short: flag(game.short), playoffs: flag(game.playoffs), early: flag(!game.playoffs && game.week <= 4) };
  }

  return Object.freeze({ VERSION, NO_PICK, project, ratings, expectedTotal, nflFlags, nflInputs });
});
