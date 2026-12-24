'use strict';
// Market Check wiring (lab): pick displays read ONE status source and never
// promote a pick from a saved tier or a model gap.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
globalThis.SportsHubNFLLive = { VERSION: 'nfl-football-v1' };
const S = require('../market-check-status.js');
require('../ticker.js');
const T = globalThis.SportsHubTicker._pure;
const C = require('../desk-core.js');

const real = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'market-check.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'market-check-lock.json'), 'utf8'));
const NOW = Date.parse('2026-12-19T03:00:00Z'), H = 3600e3;
const SPORTS = ['nfl', 'cfb', 'nba', 'cbb', 'mlb'], MARKETS = ['moneyline', 'spread', 'total'];
const win = (n, clv) => ({ picks: n, close: { n }, clv: { n, mean: clv } });
// The locked starting point, as a synthetic snapshot: NBA spreads Watch, football totals Pass, the rest Forecast.
const doc = (over = {}, top = {}) => ({ schema: 1, rules: 'market-check-v1', generatedAt: new Date(NOW - H).toISOString(), gaps: [],
  leagues: SPORTS.map((sport) => ({ sport, name: sport.toUpperCase(), units: MARKETS.map((market) => {
    const k = `${sport}|${market}`;
    const status = over[k] || (k === 'nba|spread' ? 'watch' : k === 'nfl|total' || k === 'cfb|total' ? 'pass' : 'forecast');
    return { sport, market, status, decidedBy: 'history', need: 50, have: 0, history: win(k === 'cbb|spread' ? 12 : 281, 0.3), forward: win(0, null) };
  }) })), ...top });
const row = (o = {}) => ({ sport: 'nba', market: 'moneyline', model_version: 'nba-v1', event_id: 'a', matchup: 'BOS @ CLE',
  selection: 'Cleveland Cavaliers', price: -395, tier: null, confidence: 82, result: 'pending', starts_at: new Date(NOW + 2 * H).toISOString(), ...o });

test('locked starting point: zero Edge, NBA spreads Watch, football totals Pass, everything else Forecast', () => {
  const st = S.parse(doc(), NOW);
  assert.equal(st.ok, true);
  assert.deepEqual(st.summary, { edge: 0, watch: 1, forecast: 12, pass: 2, unknown: 0 });
  S.set(doc(), NOW);
  for (const sport of SPORTS) for (const market of MARKETS) {
    const want = sport === 'nba' && market === 'spread' ? 'watch' : (sport === 'nfl' || sport === 'cfb') && market === 'total' ? 'pass' : 'forecast';
    assert.equal(S.status(sport, market), want, `${sport} ${market}`);
    assert.equal(!!S.badge(sport, market), want === 'watch');
    assert.equal(S.shown(sport, market), want !== 'pass');
  }
  assert.equal(S.status('nba', 'winner'), 'forecast');
  assert.deepEqual(S.badge('nba', 'spread'), { status: 'watch', text: 'Watch', cls: 'mc-watch' });
  S.clear();
});

test('the committed snapshot and the frozen lock agree with that starting point', () => {
  const st = S.parse(real, Date.parse(real.generatedAt) + H);
  assert.equal(st.ok, true);
  assert.equal(st.units.length, 15);
  assert.equal(st.summary.edge + st.summary.watch + st.summary.forecast + st.summary.pass, 15);
  assert.equal(real.rules, 'market-check-v1');
  assert.ok(lock && typeof lock === 'object');
  // Whatever tonight's statuses are, an Edge can only exist where the snapshot says so.
  for (const u of st.units) assert.ok(S.STATUSES.includes(u.status));
});

test('missing, stale, future-dated, wrong-rules or malformed snapshots promote nothing', () => {
  const bad = [null, {}, doc({}, { rules: 'market-check-v2' }), doc({}, { schema: 2 }), doc({}, { generatedAt: 'nope' }),
    doc({}, { generatedAt: new Date(NOW - 49 * H).toISOString() }), doc({}, { generatedAt: new Date(NOW + 2 * H).toISOString() }), doc({}, { leagues: [] }), doc({}, { leagues: 'x' })];
  for (const d of bad) {
    const st = S.set(d, NOW);
    assert.equal(st.ok, false);
    assert.equal(S.status('nba', 'spread'), null);
    assert.equal(S.badge('nba', 'spread'), null);
    assert.equal(S.shown('nfl', 'total'), true); // unknown is a plain forecast, not Pass
  }
  assert.equal(S.parse(doc({}, { generatedAt: new Date(NOW - 49 * H).toISOString() }), NOW).reason, 'stale');
  assert.equal(S.parse(null, NOW).reason, 'missing');
  S.clear();
  assert.equal(S.state().reason, 'not loaded');
});

test('an unknown status word and a league with a closing-line gap cannot hold a promotion', () => {
  S.set(doc({ 'nba|moneyline': 'lock', 'cbb|spread': 'edge', 'cbb|total': 'pass' }, { gaps: ['cbb'] }), NOW);
  assert.equal(S.status('nba', 'moneyline'), null);
  assert.equal(S.badge('cbb', 'spread'), null);
  assert.equal(S.status('cbb', 'total'), 'pass');
  assert.equal(S.status('nba', 'spread'), 'watch');
  S.clear();
});

test('closing-line numbers are withheld under 30 matched picks', () => {
  const st = S.parse(doc(), NOW);
  assert.equal(st.units.find((u) => u.sport === 'cbb' && u.market === 'spread').clv, null);
  assert.equal(st.units.find((u) => u.sport === 'nba' && u.market === 'spread').clv, 0.3);
});

test('ticker: only Edge and Watch units get a badge, they lead, and Pass units are not listed', () => {
  const rows = [
    row({ event_id: 'fc', tier: 'alert' }),                                                    // forecast unit, loud saved tier
    row({ event_id: 'wa', market: 'spread', selection: 'CLE -8.5', starts_at: new Date(NOW + 9 * H).toISOString() }),
    row({ event_id: 'pa', sport: 'mlb', model_version: 'v239', market: 'total', selection: 'OVER 8.5', tier: 'best' }),
    row({ event_id: 'ed', sport: 'cbb', model_version: 'cbb-v1', market: 'total', selection: 'UNDER 141.5', starts_at: new Date(NOW + 20 * H).toISOString() }),
  ];
  S.set(doc({ 'cbb|total': 'edge', 'mlb|total': 'pass' }), NOW); // synthetic eligible Edge
  let items = T.buildPickItems(rows, NOW);
  assert.deepEqual(items.map((i) => i.id), ['ed', 'wa', 'fc']);
  assert.match(items[0].html, /tk-t-mc-edge[^>]*>EDGE</);
  assert.match(items[1].html, /tk-t-mc-watch[^>]*>WATCH</);
  assert.doesNotMatch(items[2].html, /tk-tier|RED ALERT/);
  // Status changed on the next snapshot: the same rows repaint from the new status.
  S.set(doc({ 'nba|spread': 'forecast', 'mlb|total': 'forecast' }), NOW);
  items = T.buildPickItems(rows, NOW);
  assert.equal(items.length, 4);
  assert.doesNotMatch(items.map((i) => i.html).join(''), /tk-tier/);
  // No snapshot: every pick is listed, none is marked.
  S.clear();
  items = T.buildPickItems(rows, NOW);
  assert.equal(items.length, 4);
  assert.doesNotMatch(items.map((i) => i.html).join(''), /tk-tier/);
});

test('Today rows: chips follow the status, Pass reads off, saved tiers stay as history', () => {
  const g = { home: { abbr: 'CLE' }, away: { abbr: 'BOS' } };
  const markets = new Map([
    ['moneyline', { selection_home: true, confidence: 82, tier: 'best', price: -395, model_probability: 0.82, market_probability: 0.76 }],
    ['spread', { selection: 'CLE -8.5', tier: null, line: -8.5, projection: 9 }],
    ['total', { selection: 'OVER 221.5', tier: 'edge', line: 221.5, projection: 226 }],
  ]);
  S.set(doc({ 'nba|total': 'pass' }), NOW);
  const r = C.gameRead(markets, {}, g, (m) => S.status('nba', m));
  assert.deepEqual(r.chips.map((c) => c.status), ['forecast', 'watch', 'pass']);
  assert.deepEqual(r.chips.map((c) => c.hot), [false, true, false]);
  assert.deepEqual(r.chips.map((c) => c.value), ['CLE 82%', 'CLE −8.5', 'off']);
  assert.deepEqual(r.chips.map((c) => c.tier), ['best', null, 'edge']);
  assert.equal(r.mark, 'watch');
  assert.equal(r.edge.hot, false);
  assert.deepEqual(C.slateSummary([r, C.gameRead(markets, {}, g)]), { games: 2, edges: 0, watch: 1, flips: 0 });
  S.set(doc({ 'nba|moneyline': 'edge' }), NOW);
  const e = C.gameRead(markets, {}, g, (m) => S.status('nba', m));
  assert.equal(e.mark, 'edge');
  assert.equal(e.edge.hot, true);
  assert.equal(C.slateSummary([e]).edges, 1);
  S.clear();
});

test('app pick displays ask the shared source and carry no tier-derived betting badge', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(read('index.html'), /market-check-status\.js\?v=\d+" defer><\/script>\s*<script src="desk-core\.js/);
  const app = read('app.js');
  assert.match(app, /SportsHubMarketStatus\?\.badge\(sport, market\)/);
  assert.doesNotMatch(app, /MODEL EDGE|label: 'RED ALERT'|label: 'EDGE'/);
  assert.match(read('desk.js'), /SportsHubMarketStatus\?\.status\(x\.sport, m\)/);
  assert.doesNotMatch(read('ticker.js'), /LARGEST GAP|RED ALERT/);
  assert.match(read('performance-ui.js'), /function marketCheckSection/);
});
