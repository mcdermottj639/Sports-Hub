'use strict';

// Market Check: closing line value, the same-mix baseline, and the Edge / Watch /
// Forecast / Pass gate (docs/MARKET_CHECK.md, market-check-v1).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../market-check-core.js');
const Live = require('../supabase/functions/_shared/nfl-live.js');

const START = '2026-12-20T18:00:00Z';
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const row = (over = {}) => ({ sport: 'nba', market: 'spread', model_version: 'nba-v1', event_id: '1', matchup: 'ATL @ DEN',
  starts_at: START, captured_at: '2026-12-19T18:00:00Z', selection: 'ATL +7.5', selection_home: false, line: -7.5, projection: 1,
  price: -110, market_probability: 0.5, result: 'win', final_home_score: 110, final_away_score: 108, ...over });
const quote = (over = {}) => ({ provider_name: 'DraftKings', observed_at: '2026-12-20T17:40:00Z', line: -6.5, home_price: -110, away_price: -110, ...over });

test('official versions match the app and one pick is kept per game and market', () => {
  for (const s of M.SPORTS) assert.equal(M.versionFor(s), Live.versionFor(s));
  const picks = M.official([
    row({ captured_at: '2026-12-19T20:00:00Z', selection: 'later' }), row({ selection: 'first' }),
    row({ model_version: 'football-research-v2-early' }), row({ result: 'void', event_id: '2' }),
    row({ event_id: '3', captured_at: '2026-12-20T19:00:00Z' }),
  ]);
  assert.equal(picks.length, 1);
  assert.equal(picks[0].selection, 'first');
});

test('closing line value is measured from the seat of the pick', () => {
  near(M.closing(row(), quote()).clv, 1);                                              // took +7.5, closed +6.5
  near(M.closing(row({ selection_home: true, selection: 'DEN -7.5' }), quote()).clv, -1); // laid 7.5, closed 6.5
  const over = row({ market: 'total', selection: 'OVER 220.5', selection_home: null, line: 220.5 });
  near(M.closing(over, quote({ line: 222, over_price: -110, under_price: -110 })).clv, 1.5);
  near(M.closing({ ...over, selection: 'UNDER 220.5' }, quote({ line: 222, over_price: -110, under_price: -110 })).clv, -1.5);
  const ml = row({ market: 'moneyline', selection_home: true, line: null, market_probability: 0.6 });
  near(M.closing(ml, quote({ line: null, home_price: -200, away_price: 170 })).clv, (M.noVig(-200, 170) - 0.6) * 100);
});

test('a closing quote must be DraftKings, before the start and within 180 minutes', () => {
  assert.ok(M.usableClose(row(), quote({ provider_name: 'Draft Kings' })));
  assert.equal(M.usableClose(row(), quote({ provider_name: 'FanDuel' })), null);
  assert.equal(M.usableClose(row(), quote({ observed_at: '2026-12-20T18:00:01Z' })), null);
  assert.equal(M.usableClose(row(), quote({ observed_at: '2026-12-20T14:59:00Z' })), null);
  assert.equal(M.usableClose(row(), quote({ observed_at: '2026-12-20T15:00:00Z' })).minutesBefore, 180);
});

test('baseline side and disagreement', () => {
  assert.equal(M.baselineSide(row()), 1);                                      // away dog
  assert.equal(M.baselineSide(row({ selection_home: true })), -1);            // home favorite
  assert.equal(M.baselineSide(row({ line: 0 })), 0);
  assert.equal(M.baselineSide(row({ market: 'total', selection: 'UNDER 220' })), -1);
  assert.equal(M.baselineSide(row({ market: 'moneyline', market_probability: 0.4 })), 1);
  near(M.disagreement(row()), 6.5);                                            // model DEN by 1, line DEN by 7.5
  near(M.disagreement(row({ market: 'total', line: 220, projection: 224.5 })), 4.5);
  near(M.disagreement(row({ market: 'moneyline', model_probability: 0.62, market_probability: 0.55 })), 7);
});

// Every game's line moves one point toward the underdog.
const drift = (n, pickDog) => {
  const rows = [], quotes = {};
  for (let i = 0; i < n; i++) {
    const dog = typeof pickDog === 'function' ? pickDog(i) : pickDog;
    rows.push(row({ event_id: String(i), selection_home: !dog }));
    quotes[`nba|${i}`] = { spread: quote() };
  }
  return { rows, quotes };
};

test('always taking the underdog earns the drift but no excess over the same-mix baseline', () => {
  const { rows, quotes } = drift(40, true);
  const u = M.unit(M.official(rows), quotes, { sport: 'nba', market: 'spread', now: Date.parse('2026-12-21T00:00:00Z') });
  near(u.forward.clv.mean, 1); near(u.forward.baseline, 1); near(u.forward.excess.mean, 0); near(u.forward.sameMix, 1);
});

test('a half-and-half picker that lands on the moving side shows real excess', () => {
  const flat = drift(40, i => i % 2 === 0);
  const u1 = M.unit(M.official(flat.rows), flat.quotes, { sport: 'nba', market: 'spread', now: Date.parse('2026-12-21T00:00:00Z') });
  near(u1.forward.clv.mean, 0); near(u1.forward.sameMix, 0); near(u1.forward.excess.mean, 0);
  const rows = [], quotes = {};
  for (let i = 0; i < 40; i++) {                 // line moves a point toward whichever side was picked
    const home = i % 2 === 0;
    rows.push(row({ event_id: String(i), selection_home: home }));
    quotes[`nba|${i}`] = { spread: quote({ line: home ? -8.5 : -6.5 }) };
  }
  const u2 = M.unit(M.official(rows), quotes, { sport: 'nba', market: 'spread', now: Date.parse('2026-12-21T00:00:00Z') });
  near(u2.forward.clv.mean, 1); near(u2.forward.baseline, 0); near(u2.forward.excess.mean, 1);
});

test('expected return: zero CLV at -110 is the cost of playing, and CLV adds chance through the result spread', () => {
  const m = { r: row(), c: { clv: 0, pClose: 0.5 } };
  near(M.expectedReturn(m, 12), 0.5 * M.decimal(-110) - 1);
  near(M.expectedReturn({ r: row(), c: { clv: 1, pClose: 0.5 } }, 12), (0.5 + 0.3989422804014327 / 12) * M.decimal(-110) - 1);
  assert.equal(M.expectedReturn({ r: row(), c: { clv: 1, pClose: 0.5 } }, null), null);
  near(M.profit(row({ price: 150 })), 1.5); near(M.profit(row({ result: 'loss' })), -1); near(M.profit(row({ result: 'push' })), 0);
});

const win = (over = {}) => ({ close: { n: 0 }, decided: 0, winHi: null, clv: { mean: null, lo: null, hi: null },
  excess: { mean: null, lo: null, hi: null }, ev: { mean: null }, roi: { mean: null }, recent: null, ...over });

test('history sets the starting status and never reaches Edge', () => {
  assert.equal(M.historyTier(win({ close: { n: 281 }, clv: { mean: 0.3 }, excess: { lo: 0.07, hi: 0.5 } })), 'lead');
  assert.equal(M.historyTier(win({ close: { n: 99 }, clv: { mean: 0.3 }, excess: { lo: 0.07, hi: 0.5 } })), 'none');
  assert.equal(M.historyTier(win({ decided: 144, winHi: 0.497 })), 'losing');
  assert.equal(M.historyTier(win({ decided: 65, winHi: 0.45 })), 'none');
  assert.equal(M.historyTier(win({ close: { n: 150 }, clv: { mean: -0.4 }, excess: { lo: -0.9, hi: -0.1 } })), 'losing');
  assert.equal(M.decide('lead', win(), true).status, 'watch');
  assert.equal(M.decide('losing', win(), true).status, 'pass');
  assert.equal(M.decide('none', win(), true).status, 'forecast');
});

test('forward picks decide once there are enough, and Edge needs every check', () => {
  const good = win({ close: { n: 150 }, decided: 150, winHi: 0.62, clv: { mean: 0.5, lo: 0.2, hi: 0.8 }, excess: { mean: 0.4, lo: 0.1, hi: 0.7 },
    ev: { mean: 0.01 }, roi: { mean: 0.02 }, recent: 0.3 });
  assert.equal(M.decide('none', good, true).status, 'edge');
  assert.equal(M.decide('none', { ...good, roi: { mean: -0.01 } }, true).status, 'watch');
  assert.equal(M.decide('none', { ...good, close: { n: 149 } }, true).status, 'watch');
  assert.equal(M.decide('none', { ...good, close: { n: 49 } }, true).status, 'forecast');          // too few: history still decides
  assert.equal(M.decide('lead', win({ close: { n: 60 }, clv: { mean: -0.1, lo: -0.4, hi: 0.2 }, excess: { mean: -0.1, lo: -0.4, hi: 0.2 } }), true).status, 'forecast');
  assert.equal(M.decide('none', win({ close: { n: 100 }, clv: { mean: -0.5, lo: -0.9, hi: -0.1 }, excess: { mean: -0.5, lo: -0.9, hi: -0.1 } }), true).status, 'pass');
  assert.equal(M.decide('losing', { ...good, close: { n: 99 } }, true).status, 'pass');            // a Pass start holds for 100 picks
  assert.equal(M.decide('losing', { ...good, close: { n: 150 } }, true).status, 'edge');
  assert.equal(M.decide('none', win({ decided: 120, winHi: 0.48 }), false).status, 'pass');        // no closing data: record only
  assert.equal(M.decide('none', win({ decided: 120, winHi: 0.6 }), false).status, 'forecast');
});

test('the document separates history from forward games and labels upcoming picks', () => {
  const rows = [
    row({ event_id: 'old', starts_at: '2026-12-10T00:00:00Z', captured_at: '2026-12-09T00:00:00Z' }),
    row({ event_id: 'new' }),
    row({ event_id: 'next', starts_at: '2026-12-25T00:00:00Z', result: 'pending', final_home_score: null, final_away_score: null, forecast: { margin: 1, total: 221 } }),
    row({ event_id: 'next', market: 'moneyline', starts_at: '2026-12-25T00:00:00Z', result: 'pending', selection: 'Atlanta Hawks', line: null, tier: 'edge' }),
  ];
  const doc = M.build(rows, { 'nba|new': { spread: quote() } }, { now: Date.parse('2026-12-21T00:00:00Z'), lock: { tiers: { 'nba|spread': 'lead' }, lockedAt: 'x' } });
  const u = doc.leagues.find(l => l.sport === 'nba').units.find(x => x.market === 'spread');
  assert.deepEqual([u.history.picks, u.forward.picks, u.forward.close.n], [1, 1, 1]);
  assert.equal(u.tier, 'lead'); assert.equal(u.tierFrozen, true); assert.equal(u.status, 'watch');
  assert.equal(doc.upcoming.length, 1);
  const g = doc.upcoming[0];
  assert.deepEqual([g.away, g.home, g.score.home, g.score.away], ['ATL', 'DEN', 111, 110]);
  assert.equal(g.markets.spread.status, 'watch');
  assert.equal(g.markets.moneyline.status, 'forecast');
  assert.equal(g.split, true);                                // winner pick ATL, projected margin DEN
});

test('the committed lock matches the rules and covers every league and market', () => {
  const file = path.join(__dirname, '..', 'data', 'market-check-lock.json');
  const lock = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(lock.rules, M.RULES);
  assert.equal(lock.forwardStart, M.FORWARD_START);
  for (const s of M.SPORTS) for (const m of M.MARKETS) assert.ok(['lead', 'losing', 'none'].includes(lock.tiers[M.unitKey(s, m)]), `${s} ${m}`);
  assert.ok(Date.parse(lock.lockedAt) < Date.parse(M.FORWARD_START), 'locked before the first forward game');
});

test('label changes are listed only between documents built under the same rules', () => {
  const doc = (status, rules = M.RULES) => ({ rules, generatedAt: '2026-12-27T11:23:00Z',
    leagues: [{ sport: 'nba', units: [{ sport: 'nba', market: 'spread', status }, { sport: 'nba', market: 'total', status: 'forecast' }] }] });
  assert.deepEqual(M.statusChanges(doc('watch'), doc('forecast')), [{ unit: 'nba|spread', from: 'watch', to: 'forecast', at: '2026-12-27T11:23:00Z' }]);
  assert.deepEqual(M.statusChanges(doc('watch'), doc('watch')), []);
  assert.deepEqual(M.statusChanges(null, doc('watch')), []);
  assert.deepEqual(M.statusChanges(doc('watch', 'market-check-v0'), doc('forecast')), []);   // new rules are not a label change
});

test('closing-line coverage counts each recent game once and skips games before a league started saving', () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  const picks = [
    row({ event_id: 'a' }), row({ event_id: 'a', market: 'total', selection: 'OVER 220.5', line: 220.5 }),       // one game, two picks, quote saved
    row({ event_id: 'b' }),                                                                                       // no quote
    row({ event_id: 'late', starts_at: '2026-12-20T18:00:00Z' }),                                                 // quote saved too early to count
    row({ event_id: 'old', starts_at: '2026-12-15T18:00:00Z' }),                                                  // older than 3 days
    row({ event_id: 'next', starts_at: '2026-12-22T18:00:00Z' }),                                                 // not started
    row({ sport: 'cbb', event_id: 'before', starts_at: '2026-12-18T23:00:00Z', captured_at: '2026-12-18T12:00:00Z' }),
    row({ sport: 'cbb', event_id: 'after', starts_at: '2026-12-19T01:00:00Z', captured_at: '2026-12-18T12:00:00Z' }),
  ];
  const quotes = { 'nba|a': { spread: quote() }, 'nba|late': { spread: quote({ observed_at: '2026-12-20T12:00:00Z' }) },
    'cbb|after': { total: quote({ observed_at: '2026-12-19T00:37:00Z', line: 150.5, over_price: -110, under_price: -110 }) } };
  const cov = M.coverage(picks, quotes, { now, hours: 72, since: { cbb: '2026-12-19T00:00:00Z' } });
  assert.deepEqual(cov, { nba: { games: 3, saved: 1 }, cbb: { games: 1, saved: 1 } });
  assert.deepEqual(M.coverageGaps(cov), []);                                              // 3 games is too few to judge
  assert.deepEqual(M.coverageGaps({ nba: { games: 21, saved: 21 }, cbb: { games: 10, saved: 5 }, nfl: { games: 6, saved: 4 } }), ['cbb']);
});

test('the preview copy carries the numbers inside the page and nothing that needs a request', async () => {
  const { previewHtml } = await import('../scripts/market-check-preview.mjs');
  const page = fs.readFileSync(path.join(__dirname, '..', 'market-check.html'), 'utf8');
  const doc = { leagues: [], note: '</script><b>x' };
  const out = previewHtml(page, doc);
  assert.ok(out.startsWith('<!DOCTYPE html>'));
  assert.ok(out.includes('<title>Sports Hub Market Check (LAB)</title>'));
  assert.ok(out.includes('window.MARKET_CHECK_DATA={"leagues":[],"note":"\\u003c/script>\\u003cb>x"};'), 'data is inline and cannot close the script tag');
  assert.ok(out.indexOf('window.MARKET_CHECK_DATA=') < out.indexOf('<script src="market-check.js">'));
  assert.ok(!/\?v=\d/.test(out) && !out.includes('favicon.png') && !out.includes('./#/models'));
  assert.equal((out.match(/<\/script>/g) || []).length, (page.match(/<\/script>/g) || []).length + 1);
  assert.throws(() => previewHtml(page, null));
  assert.throws(() => previewHtml('<html></html>', doc), /page changed/);
});

