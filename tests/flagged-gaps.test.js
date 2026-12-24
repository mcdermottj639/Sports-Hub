'use strict';
// Lab: a saved pick with a quality flag ("Provisional forecast") keeps its own numbers, but its
// gap never leads a card and never takes a rank.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const part = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };
const C = require('../desk-core.js');
const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const row = (id, matchup, p, mk, quality, more = {}) => ({ id, event_id: String(id), sport: 'nfl', market: 'moneyline', model_version: 'nfl-football-v1', result: 'pending', matchup,
  selection: matchup.split(' @ ')[1], selection_home: true, model_probability: p, market_probability: mk, price: 150, starts_at: inHours(20), captured_at: inHours(-20), quality, snapshot: {}, ...more });
const FLAGGED = row(1, 'JAX @ DAL', 0.62, 0.382, ['Provisional forecast']), CLEAN = row(2, 'LAR @ SEA', 0.6, 0.405, []), SMALL = row(3, 'TB @ ATL', 0.55, 0.5, []);
const game = (r) => { const [away, home] = r.matchup.split(' @ '); return { id: r.event_id, date: r.starts_at, state: 'pre', away: { id: '1', abbr: away, name: away }, home: { id: '2', abbr: home, name: home } }; };

test('a flagged pick keeps its gap and says why on its own row', () => {
  assert.deepEqual(C.flags(FLAGGED), ['Provisional forecast']);
  for (const r of [CLEAN, { quality: null }, { quality: 'x' }, {}, null]) assert.deepEqual(C.flags(r), []);
  const desk = read('desk.js'), d = vm.createContext({ root: globalThis, escape: String });
  vm.runInContext(part(desk, '  function readHTML(', '  // v330: compact live field'), d);
  const html = (r) => { const m = C.gameForecasts([r], 'nfl-football-v1').get(`nfl:${r.event_id}`), g = C.gameRead(m, { spread: 3, ou: 47 }, game(r)); return [g, d.readHTML(g, {}, 'scheduled', game(r))]; };
  const [a, flagged] = html(FLAGGED), [b, clean] = html(CLEAN);
  assert.equal(a.edge.pts, 23.8); assert.equal(b.edge.pts, 19.5);
  assert.match(flagged, /class="desk-chip" data-flagged/); assert.match(flagged, /<span>Provisional forecast<\/span>/);
  assert.doesNotMatch(clean, /data-flagged|Provisional/); assert.equal('flags' in b.chips[0], false);
});

test('Biggest model gap on Today skips a flagged pick', () => {
  const desk = read('desk.js'), made = [], node = () => ({ classList: {}, addEventListener() {}, setAttribute() {}, remove() { made.pop(); } });
  const s = vm.createContext({ document: { createElement: () => { const n = node(); made.push(n); return n; } }, esc: String, pct: String, signed: String, mlText: String, flash() {} });
  vm.runInContext(part(desk, '  function paintSpot(', '  // 3) Model record tiles'), s);
  const card = { querySelector: (q) => (q === '#desk-agenda' ? { parentNode: { insertBefore() {} } } : null) };
  const r = (pick, edge, flagged) => ({ pick, edge, flagged, model: 60, mkt: 60 - edge, ml: 150 });
  s.paintSpot(card, [r('DAL', 23.8, true), r('SEA', 19.5, false), r('ATL', 5, false)]);
  assert.equal(made.length, 1); assert.match(made[0].innerHTML, /SEA/); assert.doesNotMatch(made[0].innerHTML, /DAL/);
  made.length = 0; s.paintSpot(card, [r('DAL', 23.8, true)]); assert.equal(made.length, 0, 'no card when only flagged picks are left');
  assert.match(desk, /flagged: chip\.hasAttribute\('data-flagged'\)/);
});

test('Your board skips a flagged pick', () => {
  const hub = read('duo-hub.js'), num = (n) => (n != null && Number.isFinite(+n) ? +n : null), key = (x) => `nfl:${x.g.id}`;
  const h = vm.createContext({ root: {}, C, esc: String, num, key, arrow: '', svg: () => '', drawLogo: () => '', btn: (t) => t, pct: String, signed: String, club: (t) => t.abbr, matchup: (x) => x.g.id, series: () => [], $: () => null });
  vm.runInContext(part(hub, '  function board(', '  let qMarket='), h);
  const show = (rows) => { h.items = rows.map((r) => ({ sport: 'nfl', g: game(r) })); h.data = { watch: [], forecasts: new Map(rows.map((r) => [`nfl:${r.event_id}`, new Map([['moneyline', r]])])) }; return h.board(); };
  assert.match(show([FLAGGED, CLEAN, SMALL]), /SEA model vs\. market/);
  assert.match(show([FLAGGED]), /<b>Model vs\. market<\/b>/, 'only flagged picks: the card opens the map');
});

test('the Models map lists flagged picks last and gives them no rank', () => {
  const models = read('duo-models.js');
  const m = vm.createContext({ root: { SportsHubDeskCore: C }, records: [FLAGGED, SMALL, CLEAN], ui: { sport: 'nfl', raw: 0 }, sports: { nfl: 'NFL' }, mapped: null, focusGame: null, A: () => ({ number: (v) => (v == null ? null : +v), implied: () => null }), P: () => ({ MARKETS: ['moneyline', 'spread', 'total'] }),
    research: () => false, time: (r) => Date.parse(r.starts_at), keyOf: (r) => r.event_id, option: () => '', button: (a, b, html) => `[${html}]`, context: () => '', team: (r) => r.selection, stamp: String, ticket: () => '', tone: () => '', escape: String,
    sign: (v, n) => v.toFixed(n), pct: (v) => String(v) });
  const line = (start) => { const l = models.split('\n').find((x) => x.startsWith(start)); assert.ok(l, start); return l; };
  vm.runInContext(`${line('  const note=')}\n${line('  const flags=')}\n${part(models, '  function mapping(){', '  // Snap overlapping badges')}`, m);
  const [page, side] = m.mapping(), ranks = page.slice(page.indexOf('Ranked gaps'));
  const order = ['LAR @ SEA', 'TB @ ATL', 'JAX @ DAL'].map((x) => ranks.indexOf(x));
  assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2], 'clean picks by gap, then the flagged one');
  assert.match(ranks, /JAX @ DAL.*Not ranked/); assert.doesNotMatch(ranks, /23\.8/); assert.match(ranks, /19\.5/);
  assert.match(side, /LAR @ SEA/, 'the first game opened is a ranked one');
  m.ui.match = '1'; assert.match(m.mapping()[0], /Not ranked · Provisional forecast/);
});

test('the league boards list a provisional forecast without a gap group, and its own tier is untouched', () => {
  const app = read('app.js'), s = vm.createContext({});
  vm.runInContext(`${part(app, 'const shownTier =', 'const MODEL_TODAY')}; tier = shownTier`, s);
  assert.equal(s.tier({ tier: 'best', p: {} }), 'best'); assert.equal(s.tier({ tier: 'best' }), 'best');
  const r = { tier: 'best', p: { provisional: true } };
  assert.equal(s.tier(r), null); assert.equal(r.tier, 'best'); assert.equal(s.tier({ tier: 'edge', p: { football: { candidate: { provisional: true } } } }), null);
  assert.equal(app.match(/r\.tier === (?:t\b|'lean')/g), null, 'no list groups by the raw tier');
});
