'use strict';
// Lab: the status word on a slate chip and a full market row. "Watch" and "Edge"
// are Market Check words, read from the snapshot's league × market status and
// never from a model gap. The old chips said "Watch" for "no signal", which now
// means something else. Display only: nothing saved or graded changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const S = require('../market-check-status.js');
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

const fn = (name) => { const m = app.match(new RegExp(`^(?:async )?function ${name}\\([^]*?^}`, 'm')); assert.ok(m, name); return m[0]; };
function load() {
  const s = vm.createContext({ SportsHubMarketStatus: S, esc: (v) => String(v ?? ''), gameState: (g) => g.state || 'scheduled',
    ATS_SPORTS: new Set(['nfl', 'cfb', 'nba', 'cbb']), NFL_NOBET_CONF: 0 });
  for (const name of ['mcBadge', 'mcShown', 'mcWord', 'projectionOnly', 'nflNoBet', 'compactMarketsHTML']) vm.runInContext(fn(name), s);
  return s;
}
const SPORTS = ['nfl', 'cfb', 'nba', 'cbb', 'mlb'], MARKETS = ['moneyline', 'spread', 'total'];
const snap = (over = {}) => ({ schema: 1, rules: 'market-check-v1', generatedAt: new Date(Date.now() - 3600e3).toISOString(), gaps: [],
  leagues: SPORTS.map((sport) => ({ sport, name: sport.toUpperCase(), units: MARKETS.map((market) => ({ sport, market, status: over[`${sport}|${market}`] || 'forecast',
    decidedBy: 'history', history: { picks: 200, close: { n: 200 }, clv: { mean: 0.2 } } })) })) });
const g = { id: '1', away: { abbr: 'BOS' }, home: { abbr: 'NYK' } };
const row = (o = {}) => ({ g, sport: 'nba', info: { ou: 224.5, spread: -3 },
  p: { winner: { abbr: 'NYK', name: 'Knicks' }, homePick: true, conf: 61, projTotal: 230, ...o.p },
  atsR: { label: 'NYK -3', qualifies: true, ...o.atsR }, totR: { side: 'OVER', line: 224.5, qualifies: false, ...o.totR }, tier: o.tier });
const words = (html) => [...html.matchAll(/<div class="slate-market"><span>(\w+)<\/span><b>.*?<\/b>(?:<small>(.*?)<\/small>)?<\/div>/g)].map((m) => `${m[1]}:${m[2] ?? ''}`);

test('the starting snapshot: only the Watch unit says Watch; a gap says Model gap, not Watch', () => {
  S.set(snap({ 'nba|spread': 'watch', 'nfl|total': 'pass', 'cfb|total': 'pass' }));
  const s = load();
  // Winner under the model's own threshold, spread over it (and the league × market is Watch), total under it.
  assert.deepEqual(words(s.compactMarketsHTML(row())), ['Winner:Forecast', 'Spread:Watch', 'Total:Forecast']);
  // The same spread under the threshold still reads Watch: the word is the unit's, not the gap's.
  assert.deepEqual(words(s.compactMarketsHTML(row({ atsR: { qualifies: false } }))), ['Winner:Forecast', 'Spread:Watch', 'Total:Forecast']);
  // A saved tier is a model gap and never becomes Edge or Watch by itself.
  assert.deepEqual(words(s.compactMarketsHTML(row({ tier: 'alert', totR: { qualifies: true } }))), ['Winner:Model gap', 'Spread:Watch', 'Total:Model gap']);
  S.clear();
});

test('no snapshot, a stale one or a wrong rule set promotes nothing', () => {
  const s = load();
  const stale = { ...snap({ 'nba|spread': 'watch', 'nba|moneyline': 'edge' }), generatedAt: new Date(Date.now() - 72 * 3600e3).toISOString() };
  for (const doc of [null, stale, { ...snap({ 'nba|moneyline': 'edge' }), rules: 'other' }]) {
    S.clear(); if (doc) S.set(doc);
    const got = words(s.compactMarketsHTML(row({ tier: 'best' })));
    assert.deepEqual(got, ['Winner:Model gap', 'Spread:Model gap', 'Total:Forecast']);
  }
  S.clear();
});

test('a synthetic Edge shows Edge; a Pass unit shows no word at all', () => {
  S.set(snap({ 'nba|moneyline': 'edge', 'nba|total': 'pass' }));
  const s = load(), html = s.compactMarketsHTML(row({ totR: { qualifies: true } }));
  assert.deepEqual(words(html), ['Winner:Edge', 'Spread:Model gap', 'Total:']);
  assert.doesNotMatch(html, /<small><\/small>/);
  S.clear();
});

test('data states still win over any Market Check word', () => {
  S.set(snap({ 'nba|moneyline': 'edge', 'nba|spread': 'watch' }));
  const s = load();
  assert.deepEqual(words(s.compactMarketsHTML(row({ p: { blockedReasons: ['Stale line'] } }))), ['Winner:Data check', 'Spread:Data check', 'Total:Data check']);
  assert.deepEqual(words(s.compactMarketsHTML(row({ p: { provisional: true } })).split('<p')[0]), ['Winner:Provisional', 'Spread:Provisional', 'Total:Provisional']);
  assert.deepEqual(words(s.compactMarketsHTML(row({ p: { researchOnly: true } }))), ['Winner:Research', 'Spread:Research', 'Total:Research']);
  assert.deepEqual(words(s.compactMarketsHTML({ ...row(), g: { ...g, state: 'live' } })), ['Winner:Locked', 'Spread:Locked', 'Total:Locked']);
  S.clear();
});

test('the old words are gone from the chips, the full rows and the slate border rule', () => {
  for (const name of ['compactMarketsHTML', 'marketRowsHTML']) {
    assert.doesNotMatch(fn(name), /'Experimental' : 'Watch'/, name);
    assert.match(fn(name), /mcWord\(sport, market, ready\)/, name);
  }
  const slate = fn('enrichSlate');
  assert.match(slate, /const isEdge = [^\n]*!flagged && mcBadge\(sport, 'moneyline'\)/);
  assert.doesNotMatch(slate, /⚡/);
});
