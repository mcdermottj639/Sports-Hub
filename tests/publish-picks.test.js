'use strict';
// Synthetic rows only. data/today-picks.json must carry the app's own saved numbers.
const test = require('node:test');
const assert = require('node:assert/strict');
const Desk = require('../desk-core.js');
const Live = require('../supabase/functions/_shared/nfl-live.js');

const row = (o) => ({ event_id: '401', sport: 'nba', market: 'moneyline', model_version: 'nba-v1', matchup: 'PHI @ ORL',
  slate_date: '2026-12-16', starts_at: '2026-12-17T00:00:00Z', captured_at: '2026-12-16T15:00:00Z', result: 'pending',
  selection: 'ORL', selection_home: true, model_probability: 0.62, market_probability: 0.614, price: -150, line: null, projection: null,
  snapshot: { odds: { spread: -3.5, ou: 221.5 }, forecast: { margin: 4.1, total: 222.0 } }, ...o });
const game = [row({}), row({ market: 'spread', selection: 'ORL -3.5', line: -3.5, projection: 4.1, model_probability: null, market_probability: null }),
  row({ market: 'total', selection: 'Over 221.5', line: 221.5, projection: 222.0, model_probability: null, market_probability: null })];

test('one game: app numbers, example shape', async () => {
  const { buildPicks } = await import('../scripts/publish-picks.mjs');
  const doc = buildPicks(game, { date: '2026-12-16', generatedAt: '2026-12-16T15:30:00Z' });
  assert.deepEqual(doc.picks, [{ lg: 'NBA', espnId: '401', away: 'PHI', home: 'ORL', start: '2026-12-17T00:00:00.000Z',
    winner: 'ORL', winProb: 0.62, margin: 4.1, total: 222, line: 'ORL -3.5', edge: 0.6 }]);
  // edge is the app's own gameRead figure, not a second calculation
  const read = Desk.gameRead(Desk.gameForecasts(game, Live.versionFor).get(Desk.key('nba', '401')), game[0].snapshot.odds,
    { away: { abbr: 'PHI' }, home: { abbr: 'ORL' } });
  assert.equal(doc.picks[0].edge, read.edge.pts);
});

test('official versions, today, leagues and void rows filter exactly like the app', async () => {
  const { buildPicks } = await import('../scripts/publish-picks.mjs');
  const doc = buildPicks([
    ...game,
    row({ event_id: '402', model_version: 'nba-research-x' }),
    row({ event_id: '403', slate_date: '2026-12-15' }),
    row({ event_id: '404', result: 'void' }),
    row({ event_id: '405', sport: 'mlb', model_version: 'v239' }),
    row({ event_id: '406', captured_at: '2026-12-17T01:00:00Z' }),
    row({ event_id: '407', sport: 'nfl', model_version: Live.versionFor('nfl'), matchup: 'DAL @ PHI', selection: 'DAL', selection_home: false,
      model_probability: 0.55, market_probability: null, snapshot: { odds: { spread: 2.5 }, forecast: { margin: -1.5, total: 44 } } }),
    row({ event_id: '408', sport: 'cbb', model_version: 'cbb-v1', market: 'total', matchup: 'DUKE @ UNC', selection: 'Under 150',
      line: 150, projection: 147.2, model_probability: null, market_probability: null, snapshot: {} }),
  ], { date: '2026-12-16' });
  assert.deepEqual(doc.picks.map(p => p.espnId).sort(), ['401', '407', '408']);
  const nfl = doc.picks.find(p => p.espnId === '407');
  assert.equal(nfl.winner, 'DAL'); assert.equal(nfl.margin, 1.5); assert.equal(nfl.line, 'DAL -2.5'); assert.equal(nfl.edge, null);
  const cbb = doc.picks.find(p => p.espnId === '408');
  assert.deepEqual([cbb.winner, cbb.winProb, cbb.margin, cbb.total, cbb.line, cbb.edge], [null, null, null, 147.2, null, null]);
});

test('size limit and no advice wording', async () => {
  const { buildPicks, checkPicks } = await import('../scripts/publish-picks.mjs');
  const many = [];
  for (let i = 0; i < 400; i++) many.push(...game.map(r => ({ ...r, event_id: String(1000 + i) })));
  const doc = buildPicks(many, { date: '2026-12-16' });
  assert.ok(Buffer.byteLength(JSON.stringify(doc)) < 100000, 'a full slate stays under 100 KB');
  const text = JSON.stringify(doc).toLowerCase();
  for (const w of ['bet', 'stake', 'unit', 'wager', 'tier', 'kelly']) assert.ok(!new RegExp(`\\b${w}\\b`).test(text), w);
  const bad = structuredClone(doc); bad.picks[0].line = 'Best bet ORL';
  assert.throws(() => checkPicks(bad), /advice/);
  const extra = structuredClone(doc); extra.picks[0].stake = 2;
  assert.throws(() => checkPicks(extra), /keys/);
  const huge = structuredClone(doc); huge.picks = Array(2000).fill(doc.picks[0]);
  assert.throws(() => checkPicks(huge), /100 KB/);
});
