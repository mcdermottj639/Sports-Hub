'use strict';
// Football totals lab (Dec 23 2026): frozen challengers, their view and their guard rails.
// Plan and results: lab/TOTALS-PLAN.md, lab/results/2026-12-23-football-totals.json.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), json = (f) => JSON.parse(read(f));
const C = require('../lab/totals/totals-challenger.js'), config = require('../lab/totals/totals-lab-v1.json'), fx = require('./fixtures/football-totals-lab.json');
const F = require('../supabase/functions/_shared/nfl-football.js'), PPP = require('../supabase/functions/_shared/nfl-ppp-shadow.js');
const { forecast } = require('../lab/totals/forecast.cjs'), { lastTuesday } = require('../lab/totals/nfl-features.cjs');
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b}`);

test('frozen weights: new version names, nothing fitted after 2024, and no NFL pick rule', () => {
  assert.deepEqual(config.version, { nfl: 'nfl-totals-lab-v1', cfb: 'cfb-totals-lab-v1' });
  assert.deepEqual({ ...C.VERSION }, config.version);
  assert.equal(config.fit_through, 2024);
  for (const s of ['nfl', 'cfb']) {
    const m = config.sports[s];
    assert.equal(m.inputs.length, m.weights.length); assert.ok(m.weights.every(Number.isFinite)); assert.equal(m.seasons[1], 2024);
  }
  assert.equal(config.sports.nfl.rule, null);
});

test('JavaScript projections match the Python fit', () => {
  assert.equal(fx.projections.length, 6);
  for (const r of fx.projections) for (const kind of ['closing', 'early']) {
    const p = C.project(config, r.sport, r.inputs, r.line, kind);
    near(p.projection, r.projection, 1e-6, r.sport); near(p.anchored, r[`anchored_${kind}`], 1e-6, `${r.sport} ${kind}`);
  }
});

test('the challenger never names a side, whatever the gap to the line', () => {
  for (const r of fx.projections) for (const line of [30, r.line, 75, null]) {
    const p = C.project(config, r.sport, r.inputs, line);
    assert.equal(p.pick, null); assert.equal(p.researchOnly, true); assert.match(p.reason, /projection only/);
  }
  const missing = C.project(config, 'nfl', { ...fx.projections[0].inputs, pace: null }, 45);
  assert.equal(missing.available, false); assert.equal(missing.projection, null); assert.deepEqual(missing.missing, ['pace']);
});

test('team ratings match Python and ignore games after the cutoff', () => {
  const l = fx.league, games = l.games.map((g) => ({ ...g, t: g.t * 1000 })), cut = l.cutoff * 1000, r = C.ratings(games, l.season, cut);
  assert.equal(r.used, l.used); assert.ok(l.used > 0 && l.used < games.filter((g) => g.season === l.season).length);
  for (const [k, v] of Object.entries(l.expected)) near(C.expectedTotal(r, ...k.split('-')), v, 1e-6, k);
  const changed = games.map((g) => (g.season === l.season && g.t + 6 * 36e5 >= cut ? { ...g, homePoints: 99, awayPoints: 99 } : g));
  const again = C.ratings(changed, l.season, cut);
  for (const k of Object.keys(l.expected)) assert.equal(C.expectedTotal(again, ...k.split('-')), C.expectedTotal(r, ...k.split('-')));
});

// A tiny play-by-play file in the shape of data/nfl-football-live.json.
function miniHistory() {
  const T = ['BUF', 'MIA', 'NE', 'NYJ'], games = []; let id = 0;
  const side = (n) => ({ passN: 34 + n % 5, passEPA: (n % 7) - 3, rushN: 26, rushEPA: (n % 5) - 2, success: 28, plays: 62, rawPlays: 64 + n % 4, sacks: 2, hits: 4, explosive: 5 + n % 3, drives: 11, lateN: 0, lateEPA: 0, fourthN: 6, fourthGo: 1, fgN: 2, fgMade: 2, qbId: 'q' + (n % 4), qbs: [{ id: 'q' + (n % 4), name: 'Q', n: 34, epa: 1, cpoe: 10, cpoeN: 30, sacks: 2, rushN: 2, lateN: 0, lateEPA: 0 }] });
  for (const [season, start] of [[2025, '2025-09-07T17:00:00Z'], [2026, '2026-09-13T17:00:00Z']]) for (let w = 0; w < 8; w++) for (const [a, b] of [[0, 1 + w % 3], [1 + (w + 1) % 3, 1 + (w + 2) % 3]]) {
    id++; const [h, v] = w % 2 ? [T[a], T[b]] : [T[b], T[a]];
    games.push({ id: `g${id}`, season, week: w + 1, date: new Date(Date.parse(start) + w * 7 * 864e5).toISOString(), home: h, away: v, neutral: false, homeScore: 17 + (id * 5) % 17, awayScore: 13 + (id * 3) % 19, roof: 'outdoors', temperature: 60, sides: { [h]: side(id), [v]: side(id + 2) } });
  }
  return { schema: 1, generatedAt: '2026-11-03T06:00:00Z', currentSeason: 2026, coverage: { expected: 16, available: 16 }, games };
}
const at = '2026-11-03T12:00:00Z', next = { event: '1', home: 'BUF', away: 'MIA', date: '2026-11-08T18:00:00Z', season: 2026, week: 9, neutral: false, line: 44.5 };

test('NFL inputs come only from finished games and never after kickoff', () => {
  const h = miniHistory(), base = C.nflInputs({ F, PPP }, h, next, at);
  assert.ok(base && Object.values(base).every(Number.isFinite)); assert.equal(Object.keys(base).length, config.sports.nfl.inputs.length);
  const later = { ...h, games: [...h.games, { ...h.games.at(-1), id: 'target', week: 9, date: next.date, home: 'BUF', away: 'MIA', homeScore: 60, awayScore: 60, sides: { BUF: h.games.at(-1).sides[h.games.at(-1).home], MIA: h.games.at(-1).sides[h.games.at(-1).away] } }] };
  assert.deepEqual(C.nflInputs({ F, PPP }, later, next, at), base);
  assert.equal(C.nflInputs({ F, PPP }, h, next, next.date), null);
});

test('situation flags: division, indoor stadium, both teams on short rest', () => {
  const h = miniHistory();
  assert.deepEqual(C.nflFlags(h, next), { division: true, short: false, indoor: false });
  assert.equal(C.nflFlags(h, { ...next, home: 'DET' }).indoor, true);
  assert.equal(C.nflFlags(h, { ...next, home: 'DET', neutral: true }).indoor, false);
  assert.equal(C.nflFlags(h, { ...next, date: '2026-11-05T01:15:00Z' }).short, true);
});

test('saved forecasts are first-write-wins, pregame only and carry no side', () => {
  const h = miniHistory(), one = forecast([next], h, at);
  assert.equal(one.rows.length, 1); assert.equal(one.rows[0].pick, null); assert.ok(Number.isFinite(one.rows[0].projection));
  const old = [{ ...one.rows[0], projection: 1 }]; assert.equal(forecast([next], h, at, old).rows[0].projection, 1);
  const late = forecast([next], h, '2026-11-08T18:00:01Z'); assert.equal(late.rows.length, 0); assert.equal(late.skipped[0].why, 'already started');
  const saved = json('lab/results/nfl-totals-lab-v1-upcoming.json');
  for (const r of saved.rows) { assert.ok(Date.parse(r.at) < Date.parse(r.starts_at)); assert.equal(r.pick, null); assert.equal('selection' in r, false); }
});

test('input cutoff is the Tuesday before the game', () => {
  const day = (d) => new Date(lastTuesday(Date.parse(d))).toISOString();
  assert.equal(day('2026-12-13T18:00:00Z'), '2026-12-08T12:00:00.000Z'); assert.equal(day('2026-12-11T01:15:00Z'), '2026-12-08T12:00:00.000Z');
});

test('official picks, the collector and the app shell do not load the challenger', () => {
  const files = ['app.js', 'index.html', 'sw.js', 'supabase/functions/sports-hub-ai/index.ts', ...fs.readdirSync(path.join(root, 'supabase/functions/_shared')).map((f) => `supabase/functions/_shared/${f}`)];
  for (const f of files) assert.doesNotMatch(read(f), /totals-challenger|totals-lab-v1/, f);
  assert.equal(require('../supabase/functions/_shared/nfl-football-config.js').models.total.regularization, 1000);
});

test('the app view shows frozen results, only for football, and never a pick', () => {
  global.SportsHubPerformance = require('../performance-core.js'); require('../performance-ui.js');
  const ui = global.SportsHubPerformanceUI, doc = json('lab/results/football-totals-view.json'), good = ui.parseTotalsLab(doc);
  assert.ok(good);
  const both = ui.totalsLabSection('all', good), nfl = ui.totalsLabSection('nfl', good);
  assert.match(both, /lab measurement, not a bet/); assert.match(both, /none of them picks a side/); assert.match(both, /<th>NFL<\/th><th>College<\/th>/);
  assert.match(nfl, /<th>NFL<\/th>/); assert.doesNotMatch(nfl, /College/);
  assert.equal(ui.totalsLabSection('nba', good), ''); assert.equal(ui.totalsLabSection('all', null), '');
  for (const bad of [null, {}, { ...doc, schema: 2 }, { ...doc, picks: true }, { ...doc, leagues: [] }, { ...doc, leagues: [{ ...doc.leagues[0], games: 29 }] }, { ...doc, leagues: [{ ...doc.leagues[0], line: null }] }]) assert.equal(ui.parseTotalsLab(bad), null);
});

test('the app view matches the saved test results', () => {
  const doc = json('lab/results/football-totals-view.json'), res = json('lab/results/2026-12-23-football-totals.json'), past = json('lab/results/2026-12-23-football-totals-history.json');
  for (const l of doc.leagues) {
    const c = res.sports[l.sport]['tests 1-3 pooled'].closing;
    assert.equal(l.games, c.line.n); near(l.line, c.line.mae, 0.0501); near(l.official, c.official.mae, 0.0501); near(l.rebuilt, c.rebuilt.mae, 0.0501);
    assert.equal(l.past.n, past[l.sport].record.n); near(l.past.rate, 100 * past[l.sport].record.rate, 0.0501);
    assert.equal(l.beatsLine, c.rebuilt_vs_line.high < 0); assert.equal(l.beatsLine, false);
  }
});
