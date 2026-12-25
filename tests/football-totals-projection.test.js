'use strict';
// v401: NFL and college totals show "Model 46.1 · line 44.5" and never an over
// or under, on every screen that used to print a side. Settled rows keep the
// side they were saved with, and what gets saved does not change.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
globalThis.SportsHubNFLLive = require('../supabase/functions/_shared/nfl-live.js');
const S = require('../market-check-status.js');
const C = require('../desk-core.js');
const AI_MATH = require('../ai-model-utils.js');
const app = read('app.js');

const visible = (html) => html.split('All saved report data')[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noSide = (html, where) => assert.doesNotMatch(visible(html), /\b(over|under)\b|\b[OU] ?\d{2}/i, where);
const HOUR = 3600e3, soon = new Date(Date.now() + 26 * HOUR).toISOString(), saved = new Date(Date.now() - 20 * HOUR).toISOString();
const total = (o = {}) => ({ id: 3, sport: 'nfl', event_id: '7', market: 'total', model_version: 'nfl-football-v1', matchup: 'BUF @ DEN',
  selection: 'UNDER 52.5', selection_home: null, line: 52.5, projection: 46.9, price: -113, tier: 'edge', result: 'pending', model_probability: 0.57,
  provider: 'DraftKings', starts_at: soon, captured_at: saved, slate_date: soon.slice(0, 10), snapshot: { forecast: { margin: -1.8, total: 46.9 } }, quality: [], ...o });
const won = { result: 'win', final_home_score: 20, final_away_score: 24 };

test('the rule covers football totals only, and no snapshot can bring a side back', () => {
  for (const sport of ['nfl', 'cfb']) assert.equal(S.projectionOnly(sport, 'total'), true);
  for (const [sport, market] of [['nba', 'total'], ['mlb', 'total'], ['cbb', 'total'], ['nfl', 'spread'], ['cfb', 'moneyline'], [undefined, 'total']]) assert.equal(S.projectionOnly(sport, market), false);
  const doc = { schema: 1, rules: 'market-check-v1', generatedAt: new Date().toISOString(), leagues: [{ sport: 'nfl', units: [{ sport: 'nfl', market: 'total', status: 'edge', history: {} }] }] };
  assert.equal(S.set(doc).ok, true);
  assert.equal(S.status('nfl', 'total'), 'edge');
  assert.equal(S.projectionOnly('nfl', 'total'), true);
  S.clear();
  assert.equal(S.projectionText(46.12, 44.5), 'Model 46.1 · line 44.5');
  assert.equal(S.projectionText(46, null), 'Model 46.0 · no line');
  assert.equal(S.projectionText(null, 44.5), 'No projection saved · line 44.5');
  assert.deepEqual(['pending', 'void', 'win', 'loss', 'push'].map((result) => S.sideHidden(total({ result }))), [true, true, false, false, false]);
  assert.equal(S.sideHidden(total({ sport: 'nba' })), false);
});

// ---- app.js: model read, board, cards, game report ----
function loadApp(pred = {}) {
  const store = new Map();
  const s = vm.createContext({ AI_MATH, SportsHubMarketStatus: S, SportsHubNFLLive: globalThis.SportsHubNFLLive, Date, console, NFL_FIT: null,
    SportsHubForecastLock: { eligible: () => true, captureReport: () => {} }, SportsHubMarketProbability: { estimate: () => null },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), esc: (v) => String(v ?? ''), logoHTML: () => '', gradeHue: () => '', lineAtLabel: () => '',
    modelVersionFor: globalThis.SportsHubNFLLive.versionFor, matchupLabel: (_, g) => `${g.away.abbr} @ ${g.home.abbr}`,
    gameState: (g) => (g.state === 'post' ? 'final' : g.state === 'in' ? 'live' : 'scheduled'), timeAgo: () => '', sharpSignals: () => [], lineRec: () => null,
    lineMoves: () => null, moveHistory: () => null, bookConsensus: () => null, splitsFor: () => null, sharpSplit: () => null,
    SHARP_WAIT: { picks: 1 }, raceReport: async () => null, getBettingReport: async () => null, recordTotalBias: () => {}, recordMarginBias: () => {},
    shownOdds: (_, __, info) => ({ info, pregame: false, at: null }) });
  s.predictGame = async () => ({ winner: { name: 'Denver Broncos', abbr: 'DEN' }, homePick: true, probHome: 0.55, conf: 55, projMargin: 2, projTotal: 46, blockedReasons: [], ...pred });
  s.normOdds = (o) => o;
  for (const name of ['APP_VERSION', 'ATS_SPORTS', 'ATS_EDGE_MIN', 'TOT_EDGE_MIN', 'TOT_MAX_DIFF', 'HEAT_STEPS', 'EDGE_BAR', 'ALERT_DOG_ML', 'PD_SD', 'TALLY_KEY', 'PENDING_KEY', 'getTally', 'getPending', 'setPending', 'impliedP', 'fmtML', 'fairML']) {
    const at = app.indexOf(`const ${name} =`); assert.ok(at >= 0, name);
    let end = at, script;
    while (!script) { end = app.indexOf(';', end + 1); assert.ok(end > at && end - at < 10000, name); try { script = new vm.Script(app.slice(at, end + 1)); } catch (_) {} }
    script.runInContext(s);
  }
  for (const name of ['heatCls', 'countMoves', 'priceGrade', 'marketHomeProb', 'pickedPrice', 'pickTier', 'marketGap', 'atsRead', 'atsCall', 'projectionOnly', 'projectionText', 'totalRead', 'buildBoard', 'marketProbabilityFor', 'marketProbabilityHTML',
    'pendingPickText', 'pickSnapshot', 'recordPick', 'recordAtsPick', 'recordTotalPick', 'commitRow', 'comparisonGraphic', 'moneylineValuesHTML', 'nflNoBet', 'mcBadge', 'mcShown', 'mcWord', 'compactMarketsHTML', 'marketRowsHTML', 'aiPickHead', 'gameReportHTML']) {
    const m = app.match(new RegExp(`^(?:async )?function ${name}\\([^]*?^}`, 'm')); assert.ok(m, name); vm.runInContext(m[0], s);
  }
  s.pending = () => JSON.parse(store.get('sportshub:pending') || '{}');
  return s;
}
const game = (o = {}) => ({ id: '7', date: soon, state: 'pre', seasonType: 2, away: { abbr: 'BUF', name: 'Buffalo Bills' }, home: { abbr: 'DEN', name: 'Denver Broncos' },
  odds: { hML: 145, aML: -172, spread: 3, ou: 52.5, overPrice: -107, underPrice: -113, provider: 'DraftKings' }, ...o });

test('the football read has no side on screen; the raw read used for saving is unchanged', () => {
  const s = loadApp(), p = { projTotal: 46 };
  for (const sport of ['nfl', 'cfb']) {
    const shown = s.totalRead(sport, p, { ou: 52.5 });
    assert.equal(shown.side, null); assert.equal(shown.projectionOnly, true); assert.equal(shown.qualifies, false);
    assert.equal(shown.proj, 46); assert.equal(shown.line, 52.5);
    const raw = s.totalRead(sport, p, { ou: 52.5 }, true);
    assert.equal(raw.side, 'UNDER'); assert.equal(raw.qualifies, true);
    // The number still shows when the model lands exactly on the line; there is still nothing to save.
    assert.equal(s.totalRead(sport, p, { ou: 46 }).proj, 46); assert.equal(s.totalRead(sport, p, { ou: 46 }, true), null);
  }
  assert.equal(s.totalRead('nba', { projTotal: 230 }, { ou: 220 }).side, 'OVER');
  assert.equal(s.totalRead('mlb', { projTotal: 6.6 }, { ou: 8.5 }).side, 'UNDER');
});

test('the board: a football total is never a play, and this device saves the same row as before', async () => {
  for (const sport of ['nfl', 'cfb']) {
    const s = loadApp(), { rows: [r] } = await s.buildBoard(sport, [game()]);
    assert.equal(r.tot, null, 'lanes, badges and counts all read tot');
    s.commitRow(r, '20261225');
    const t = s.pending()['7:t'];
    assert.equal(t.pick, 'UNDER'); assert.equal(t.line, 52.5); assert.equal(t.proj, 46);
    assert.equal(t.q.price, -113); assert.equal(t.q.line, 52.5); assert.equal(t.q.researchOnly, sport === 'cfb');
    assert.equal(s.pending()['7'].q.decisions.total, 'Qualifying pick missing');
    if (sport === 'nfl') assert.equal(t.tr, 'edge'); else assert.equal(t.tr, undefined);
  }
  const nba = loadApp({ projTotal: 236 }), { rows: [r] } = await nba.buildBoard('nba', [game({ odds: { ...game().odds, ou: 224.5 } })]);
  assert.equal(r.tot.side, 'OVER'); assert.equal(r.totRec, null);
});

test('board cards, full market rows and the pick list print the projection and the line', async () => {
  for (const sport of ['nfl', 'cfb']) {
    const s = loadApp(), { rows: [r] } = await s.buildBoard(sport, [game()]);
    const cell = s.compactMarketsHTML(r).split('<span>Total</span>')[1];
    assert.match(cell, /<b>Model 46\.0<\/b><small>line 52\.5<\/small>/); noSide(cell, `${sport} card`);
    const row = s.marketRowsHTML(r).split('<b class="market-row-label">Total</b>')[1].split('</section>')[0];
    assert.match(row, /Model 46\.0 · line 52\.5/); assert.match(row, /A projection, not a pick/); noSide(row, `${sport} row`);
    const head = s.aiPickHead(r.p, sport, r.g, r.info);
    assert.match(head, /Model 46\.0 · line 52\.5/); assert.doesNotMatch(head, /UNDER|OVER/);
    assert.match(s.compactMarketsHTML({ ...r, info: { ...r.info, ou: null }, totR: null }), /<b>Model 46\.0<\/b><small>no line<\/small>/);
  }
  const nba = loadApp({ projTotal: 236 }), { rows: [r] } = await nba.buildBoard('nba', [game({ odds: { ...game().odds, ou: 224.5 } })]);
  assert.match(nba.compactMarketsHTML(r), /<b>O224\.5<\/b>/);
});

test('game report: football total is a projection before kickoff and is not graded after it', () => {
  const s = loadApp(), pred = { probHome: 0.45, projMargin: -1.8, projTotal: 46.9, blockedReasons: [], notes: [] };
  const card = (sport, g, p = pred) => s.gameReportHTML(sport, g, p, g.odds).split('data-mkt="total"')[1].split('class="gr-mkt"')[0].split('gr-model-notes')[0];
  for (const sport of ['nfl', 'cfb']) {
    const before = card(sport, game());
    assert.match(before, /projection only</); assert.match(before, />46\.9</); assert.match(before, /line has been closer/);
    noSide(before.replace(/O\/U 52\.5/, ''), `${sport} report`);
    const after = card(sport, game({ state: 'post', home: { abbr: 'DEN', name: 'Denver Broncos', score: 20 }, away: { abbr: 'BUF', name: 'Buffalo Bills', score: 24 } }));
    assert.match(after, /final total 44</); assert.doesNotMatch(after, /HIT|MISS/);
  }
  assert.match(card('mlb', game({ odds: { ...game().odds, ou: 8.5 } }), { ...pred, projMargin: null, projTotal: 6.6 }), /Under 8\.5 · 1\.9 runs/);
});

test('waiting list, team trends and model info name no football side either', async () => {
  const s = loadApp();
  for (const sport of ['nfl', 'cfb']) assert.equal(s.pendingPickText({ sport, t: 1, pick: 'UNDER', line: 52.5, proj: 46.9 }), 'Model 46.9 · line 52.5');
  assert.equal(s.pendingPickText({ sport: 'nba', t: 1, pick: 'OVER', line: 224.5, proj: 231 }), 'OVER 224.5');
  assert.equal(s.pendingPickText({ sport: 'nfl', pick: 'Buffalo Bills' }), 'Buffalo Bills');

  const box = () => ({ html: '', appendChild(x) { this.html += x.html; } });
  s.el = (_tag, _cls, html = '') => ({ html, appendChild(x) { this.html += x.html; } });
  s.teamProfile = async () => ({ gp: 12, ppg: 35, papg: 34, streak: 0, last10: { w: 5, l: 5 } });
  vm.runInContext(app.match(/^const TOTALS = .*$/m)[0] + app.match(/^async function renderAiTrends\([^]*?^}/m)[0], s);
  const teams = [{ home: { id: '1', name: 'Broncos' }, away: { id: '2', name: 'Bills' } }];
  for (const sport of ['nfl', 'cfb']) { const c = box(); await s.renderAiTrends(c, sport, teams, []); assert.match(c.html, /games averaging 69\.0 pts/); assert.doesNotMatch(c.html, /trending/); }
  s.teamProfile = async () => ({ gp: 12, ppg: 120, papg: 119, streak: 0, last10: { w: 5, l: 5 } });
  const nba = box(); await s.renderAiTrends(nba, 'nba', teams, []); assert.match(nba.html, /overs trending/);

  const row = app.match(/\$\{projectionOnly\(sport, 'total'\)\s+\? row\('Total', '([^']+)'\)\s+: row\('Total', `plays at/);
  assert.ok(row, 'model info swaps the "plays at" rule for the projection wording'); assert.match(row[1], /never an over or under/);
  assert.doesNotMatch(app, /to pick over or under/);
});

// ---- Today ----
test('Today: the chip shows projection and line, a line move names no side, and nothing is marked', () => {
  const g = { home: { abbr: 'DEN' }, away: { abbr: 'BUF' } };
  const r = C.gameRead(new Map([['total', total()]]), { ou: 51.5 }, g, () => 'edge');
  assert.deepEqual(r.chips.map(({ label, value, note }) => [label, value, note]), [['Total', 'Model 46.9', 'line 52.5']]);
  assert.equal(r.hot, false); assert.equal(r.mark, null);
  assert.deepEqual([r.moves[0].saved, r.moves[0].current, r.moves[0].assessment, r.moves[0].ok], ['52.5', '51.5', 'Projection 46.9', null]);
  const desk = read('desk.js'), s = vm.createContext({ escape: (v) => String(v) });
  vm.runInContext(desk.slice(desk.indexOf('  function readHTML('), desk.indexOf('  // v330: compact live field')), s);
  const html = s.readHTML(r, {}, 'scheduled');
  assert.match(html, /<b>Model 46\.9<\/b><em>line 52\.5<\/em>/); noSide(html.replace('O/U 51.5', ''), 'Today row');
  // Other sports keep their side.
  assert.equal(C.gameRead(new Map([['total', total({ sport: 'nba', selection: 'OVER 224.5', line: 224.5, projection: 231 })]]), {}, g).chips[0].value, 'O 224.5');
});

test('ticker: never listed as a pick, even without a snapshot; a settled result keeps its side', () => {
  require('../ticker.js');
  const T = globalThis.SportsHubTicker._pure;
  S.clear();
  assert.deepEqual(T.buildPickItems([total(), total({ sport: 'cfb', model_version: 'v239' })]), []);
  assert.equal(T.buildPickItems([total({ market: 'spread', selection: 'DEN +3', line: 3 })]).length, 1);
  assert.match(T.buildResultItems([total({ ...won, graded_at: new Date(Date.now() - HOUR).toISOString() })])[0].html, /HIT[^]*UNDER 52\.5/);
});

// ---- saved picks ----
test('game report archive: unsettled football totals show no side; settled ones keep it with the result', () => {
  const { html } = require('../saved-game-report.js'), g = { ...game(), date: soon };
  const old = total({ id: 4, model_version: 'v239', selection: 'UNDER 51.5', line: 51.5, projection: 47.2 });
  const before = html([total(), old], g, { projMargin: -1.8, projTotal: 46.9, probHome: 0.45 }, 'nfl', { ou: 40.5, spread: 3 });
  assert.match(before, /gr-saved-m">Total<\/span><b>Model 46\.9 · line 52\.5<\/b>/); assert.match(before, /total · Model 47\.2 · line 51\.5/);
  assert.doesNotMatch(before, /now reads/); noSide(before, 'saved report');
  const after = html([total(won)], { ...g, state: 'post' }, null, 'nfl', { ou: 52.5 });
  assert.match(after, /<b>UNDER 52\.5 \(-113\)<\/b><span class="gr-saved-res w">win</);
});

test('the hub market view and the game inspector follow the same rule', () => {
  const hub = read('duo-hub.js'), models = read('duo-models.js');
  const h = vm.createContext({ root: { SportsHubMarketStatus: S }, forecast: () => '', quotes: () => [], qMarket: 'spread', historySets: new Map(), key: () => 'k', stamp: String,
    esc: String, club: (t) => t.abbr, signed: String, num: (v) => (v == null ? null : Number(v)), btn: () => '', arrow: '', lineChart: () => '' });
  h.data = { forecasts: new Map([['k', new Map([['total', total()]])]]) };
  vm.runInContext(hub.slice(hub.indexOf('  function marketView('), hub.indexOf('  function loadLine(')), h);
  const x = { sport: 'nfl', g: game() };
  assert.match(h.marketView(x), /<span>Total<\/span><b>Model 46\.9 · line 52\.5<\/b><\/div>/); noSide(h.marketView(x), 'hub');
  h.data.forecasts.get('k').set('total', total(won));
  assert.match(h.marketView(x), /<b>UNDER 52\.5<\/b><span>-113<\/span>/);

  const m = vm.createContext({ root: { SportsHubMarketStatus: S, SportsHubAI: AI_MATH }, Intl });
  vm.runInContext(models.slice(models.indexOf('  const labels='), models.indexOf('  let host,observer')) + models.slice(models.indexOf('  function ticket('), models.indexOf('  // With vig and no vig')), m);
  assert.match(m.ticket(total()), /Model 46\.9 · line 52\.5/); assert.match(m.ticket(total()), /A projection, not a pick/); noSide(m.ticket(total()), 'inspector');
  assert.match(m.ticket(total({ sport: 'nba', selection: 'OVER 224.5' })), /OVER 224\.5/);
});

test('game history: unsettled shows the projection, settled keeps the pick, price and units', () => {
  globalThis.SportsHubPerformance = require('../performance-core.js');
  require('../performance-ui.js');
  const ui = globalThis.SportsHubPerformanceUI, open = ui.gameCard([total({ sport: 'cfb', model_version: 'v239' })]);
  assert.match(open, /<h4>Totals · Model 46\.9 · line 52\.5<\/h4>/); assert.match(open, /A projection, not a pick/);
  const shown = open.split('<details><summary>Saved model inputs')[0];
  assert.doesNotMatch(shown, /Model pick|Saved odds|Model probability/); noSide(shown, 'history card');
  const done = ui.gameCard([total(won)]);
  assert.match(done, /<h4>Totals · UNDER 52\.5<\/h4><p><b>Model pick<\/b> · <span class="ph-positive">\+0\.88u/); assert.match(done, /Saved odds<\/dt><dd>−113|Saved odds<\/dt><dd>-113/);
});

test('Performance explains why: the short test block, per league', () => {
  globalThis.SportsHubPerformance = require('../performance-core.js');
  require('../performance-ui.js');
  const ui = globalThis.SportsHubPerformanceUI, all = ui.totalsTestSection('all');
  assert.match(all, /<summary>Football totals test/); assert.match(all, /The betting line is the better guide\./);
  assert.match(all, /<th>NFL<\/th><th>College<\/th>/); assert.match(all, /Betting line<\/th><td><b>10\.4<\/b><\/td><td><b>12\.4<\/b>/);
  assert.match(all, /50\.9%<small>4,791 games/); assert.match(all, /49\.8%<small>11,876 games/); assert.match(all, /52\.4% to break even/);
  assert.match(ui.totalsTestSection('nfl'), /<th>NFL<\/th><\/tr>/); assert.equal(ui.totalsTestSection('nba'), '');
});

test('Matchup Lab shows the saved projection beside the market, and the saved side once graded', () => {
  require('../sports-evidence-core.js');
  const M = require('../matchup-context.js');
  const g = { id: 'dk-1', start: soon, status: 'Scheduled', home: { abbr: 'DEN', score: null }, away: { abbr: 'BUF', score: null } };
  const slate = { capturedAt: saved, leagues: { nfl: { games: [g], teams: [] } } };
  const pick = (html) => html.split('aria-label="Total comparison"')[1].split('mc-quotes')[0];
  const before = M.modelHTML(slate, 'nfl', g, [total()], {});
  assert.match(pick(before), /<strong>Model 46\.9 · line 52\.5<\/strong><small>A projection, not a pick<\/small>/); noSide(before, 'Matchup Lab');
  assert.match(before, /Model total: 46\.9 · saved line 52\.5</); assert.doesNotMatch(before, /pts (above|below)/);
  const done = { ...g, status: 'Final', home: { abbr: 'DEN', score: 20 }, away: { abbr: 'BUF', score: 24 } };
  const after = M.modelHTML({ ...slate, leagues: { nfl: { games: [done], teams: [] } } }, 'nfl', done, [total(won)], {});
  assert.match(pick(after), /<strong>UNDER 52\.5<\/strong>/); assert.match(after, /Won/);
});

test('the football study list prints the projection, not the side', () => {
  globalThis.SportsHubFootballResearch = require('../supabase/functions/_shared/football-research-core.js');
  require('../football-development.js');
  const { savedText } = globalThis.SportsHubFootballDevelopment;
  assert.equal(savedText(total({ sport: undefined })), 'total Model 46.9 · line 52.5');
  assert.equal(savedText({ market: 'spread', selection: 'DEN +3', price: -107, provider: 'DraftKings' }), 'spread DEN +3 · -107 · DraftKings');
});

test('the Market Check page uses the same rule and wording as the app', () => {
  const page = read('market-check.js'), s = vm.createContext({});
  vm.runInContext(`const MARKET={moneyline:'Winner',spread:'Spread',total:'Total'},LABEL={edge:'Edge',watch:'Watch',forecast:'Forecast',pass:'Pass'},esc=String,signed=String;
    ${page.slice(page.indexOf('  const onlyProjection ='), page.indexOf('  function games()'))}; api={chip,gameDetail,projectionText,onlyProjection}`, s);
  for (const sport of ['nfl', 'cfb', 'nba', 'cbb', 'mlb']) for (const m of ['moneyline', 'spread', 'total']) assert.equal(s.api.onlyProjection({ sport }, m), S.projectionOnly(sport, m), `${sport} ${m}`);
  const k = { pick: 'UNDER 52.5', status: 'pass', line: 52.5, model: 46.9, price: -113, gap: 5.6 };
  assert.equal(s.api.projectionText(k), S.projectionText(k.model, k.line));
  const g = { sport: 'nfl', markets: { total: k } };
  assert.match(s.api.chip(g, 'total'), /Model 46\.9 · line 52\.5/); noSide(s.api.chip(g, 'total') + s.api.gameDetail(g), 'Market Check page');
  assert.match(s.api.chip({ sport: 'nba', markets: { total: { ...k, status: 'forecast' } } }, 'total'), /U 52\.5/);
});
