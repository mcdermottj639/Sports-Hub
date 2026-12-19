'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
globalThis.SportsHubNFLLive = { VERSION: 'nfl-football-v1' };
require('../ticker.js');
const T = globalThis.SportsHubTicker._pure;
const NOW = Date.parse('2026-10-29T23:00:00Z');
const H = 3600000;
const row = (o) => ({ sport: 'nba', market: 'moneyline', model_version: 'nba-v1', event_id: '1', matchup: 'WSH @ CLE',
  selection: 'Cleveland Cavaliers', price: -395, tier: null, confidence: 82, result: 'pending',
  starts_at: new Date(NOW + 2 * H).toISOString(), graded_at: null, ...o });

test('picks: current versions only, pending, 30h window; a saved tier earns no badge or priority', () => {
  const items = T.buildPickItems([
    row({ event_id: 'a' }),
    row({ event_id: 'b', tier: 'best', starts_at: new Date(NOW + 10 * H).toISOString() }),
    row({ event_id: 'c', sport: 'nfl', model_version: 'v239' }),            // old NFL baseline
    row({ event_id: 'd', starts_at: new Date(NOW + 40 * H).toISOString() }), // too far out
    row({ event_id: 'e', result: 'win' }),
  ], NOW);
  assert.deepEqual(items.map((i) => i.id), ['a', 'b']);
  assert.doesNotMatch(items.map((i) => i.html).join(''), /LARGEST GAP|RED ALERT|EDGE|WATCH|tk-tier/);
  assert.match(items[0].html, /Cleveland Cavaliers ML \(-395\) · 82%/);
});

test('results and 24h record count only graded current rows', () => {
  const rows = [
    row({ event_id: '1', result: 'win', graded_at: new Date(NOW - H).toISOString() }),
    row({ event_id: '2', result: 'loss', market: 'spread', selection: 'CLE -10.5', price: -105, graded_at: new Date(NOW - 2 * H).toISOString() }),
    row({ event_id: '3', result: 'push', graded_at: new Date(NOW - 3 * H).toISOString() }),
    row({ event_id: '4', result: 'win', graded_at: new Date(NOW - 30 * H).toISOString() }),
    row({ event_id: '5', result: 'void', graded_at: new Date(NOW - H).toISOString() }),
  ];
  const res = T.buildResultItems(rows, NOW);
  assert.deepEqual(res.map((i) => i.id), ['1', '2', '3']);
  assert.match(res[0].html, /✓ HIT/); assert.match(res[1].html, /✗ MISS.*CLE -10\.5 ATS/);
  assert.deepEqual(T.recordSummary(rows, NOW), { win: 1, loss: 1, push: 1 });
  const upd = T.buildUpdateItems(rows, { status: 'ok', started_at: new Date(NOW - 12 * 60000).toISOString(),
    finished_at: new Date(NOW - 11 * 60000).toISOString(), captured: 4, graded: 2 }, NOW);
  assert.match(upd[0].html, /1-1-1/);
  assert.match(upd[1].html, /11m ago.*ok.*4 saved, 2 graded/);
});

test('scores sort live, then upcoming, then finals; leader marked; text escaped', () => {
  const g = (id, state, a, h, extra = {}) => ({ id, state, date: '2026-10-29T23:00:00Z', statusText: 'Q3 4:12',
    away: { abbr: a, score: 10 }, home: { abbr: h, score: 17 }, ...extra });
  const items = T.buildScoreItems([
    { sport: 'nfl', g: g('f', 'post', 'DAL', 'PHI') },
    { sport: 'nfl', g: g('s', 'pre', 'NYG', 'WSH') },
    { sport: 'nba', g: g('l', 'in', 'BOS', '<b>') },
  ]);
  assert.deepEqual(items.map((i) => i.id), ['l', 's', 'f']);
  assert.match(items[0].html, /tk-live/); assert.match(items[0].html, /&lt;b&gt;/);
  assert.match(items[0].html, /class="tk-lead">&lt;b&gt; 17/);
  assert.match(items[1].html, /NYG @ WSH/); assert.doesNotMatch(items[1].html, /10/);
  assert.match(items[2].html, /FINAL/);
});

test('news dedupes, skips media, newest first; compose drops empty sections', () => {
  const n = T.buildNewsItems([
    { sport: 'nfl', articles: [{ headline: 'Eagles win', published: '2026-10-29T10:00:00Z', links: { web: { href: 'https://espn.com/a' } } },
      { headline: 'Clip', type: 'Media', published: '2026-10-29T12:00:00Z' }] },
    { sport: 'nba', articles: [{ headline: 'eagles win', published: '2026-10-29T09:00:00Z' }, { headline: 'Sixers 2-0', published: '2026-10-29T11:00:00Z' }] },
  ]);
  assert.deepEqual(n.map((i) => i.html.replace(/<[^>]+>[^<]*<\/span>/, '')), ['Sixers 2-0', 'Eagles win']);
  assert.equal(n[1].href, 'https://espn.com/a');
  const c = T.compose([['SCORES', 'x', []], ['NEWS', 'y', n]]);
  assert.equal(c[0].k, 'h:NEWS'); assert.equal(c.length, 3);
});

test('ticker is wired: markup first in body, assets versioned, rail feeds it', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const v = app.match(/const APP_VERSION = 'v(\d+)'/)[1];
  assert.ok(html.indexOf('id="ticker"') < html.indexOf('<header class="topbar"'));
  assert.match(html, new RegExp(`ticker\\.js\\?v=${v}`)); assert.match(html, new RegExp(`ticker\\.css\\?v=${v}`));
  assert.ok(html.indexOf('ticker.js') < html.indexOf('<script src="app.js'));
  assert.match(app, /SportsHubTicker\?\.setScores\(all\)/);   // v334: rail is data-only
  assert.match(app, /SportsHubTicker\?\.init\(/);
});

test('v334 filter: leagues, sections and live-only scores', () => {
  const by = {
    scores: [{ k: 's1', sport: 'nfl', state: 'live' }, { k: 's2', sport: 'nfl', state: 'scheduled' }, { k: 's3', sport: 'nba', state: 'live' }],
    picks: [{ k: 'p1', sport: 'nba' }, { k: 'p2', sport: 'cfb' }],
    results: [{ k: 'r1', sport: 'nfl' }],
    updates: [{ k: 'u1' }],
    news: [{ k: 'n1', sport: 'nba' }, { k: 'n2', sport: 'mlb' }],
  };
  const keys = (f) => T.compose(T.applyFilter(by, f)).filter((i) => i.kind !== 'head').map((i) => i.k);
  assert.deepEqual(keys({}), ['s1', 's2', 's3', 'p1', 'p2', 'r1', 'u1', 'n1', 'n2']);
  assert.deepEqual(keys({ off: ['nba'] }), ['s1', 's2', 'p2', 'r1', 'u1', 'n2']);           // updates have no league
  assert.deepEqual(keys({ hide: ['news', 'updates'] }), ['s1', 's2', 's3', 'p1', 'p2', 'r1']);
  assert.deepEqual(keys({ liveOnly: true }), ['s1', 's3', 'p1', 'p2', 'r1', 'u1', 'n1', 'n2']);
  assert.deepEqual(T.normFilter({ off: ['nfl', 'xfl', 'nfl'], hide: ['bogus'], liveOnly: 'yes' }), { off: ['nfl'], hide: [], liveOnly: false });
  assert.equal(T.filterCount({ off: ['nfl', 'cfb'], hide: ['news'], liveOnly: true }), 4);
  // Section heads only appear for sections with items left.
  assert.ok(!T.compose(T.applyFilter(by, { off: ['nfl', 'nba', 'cfb', 'mlb'], hide: ['updates'] })).length);
});

test('v334: news items carry their league so the filter can hide them', () => {
  const items = T.buildNewsItems([{ sport: 'nfl', articles: [{ headline: 'A', published: '2026-11-01T12:00:00Z' }] }]);
  assert.equal(items[0].sport, 'nfl');
});

test('v340 ticker headline excludes totals and shows them on their own line', () => {
  const rows = [
    row({ event_id: '1', result: 'win', graded_at: new Date(NOW - H).toISOString() }),
    row({ event_id: '2', result: 'loss', market: 'total', selection: 'OVER 220.5', graded_at: new Date(NOW - H).toISOString() }),
    row({ event_id: '3', result: 'loss', market: 'total', selection: 'UNDER 210.5', graded_at: new Date(NOW - H).toISOString() }),
  ];
  assert.deepEqual(T.recordSummary(rows, NOW), { win: 1, loss: 0, push: 0 });
  assert.deepEqual(T.recordSummary(rows, NOW, 'total'), { win: 0, loss: 2, push: 0 });
  const upd = T.buildUpdateItems(rows, null, NOW);
  assert.match(upd[0].html, /1-0<\/b> winner \+ spread/);
  assert.match(upd[1].html, /TOTALS.*0-2/);
});

test('saved scores retain the last escaped clock without a live indicator', () => {
  const g = { id:'1', state:'in', statusText:'Q3 4:12 <last>' };
  const [item] = T.buildScoreItems([{ sport:'nfl', g, savedScore:true }]);
  assert.match(item.html, /Q3 4:12 &lt;last&gt; · Saved/);
  assert.doesNotMatch(item.html, /tk-live|<last>/);
});

test('the first 40 saved games cannot hide the only live or enabled league match', () => {
  const scores = T.buildScoreItems(Array.from({length:41}, (_, i) => ({
    sport:i < 40 ? 'nba' : 'nfl', savedScore:i < 40, g:{ id:String(i + 1), state:'in' },
  })));
  const visible = filter => T.applyFilter({ scores }, filter)[0][2].map(x => x.id);
  assert.equal(visible({}).length, 40);
  assert.deepEqual(visible({ liveOnly:true }), ['41']);
  assert.deepEqual(visible({ off:['nba'] }), ['41']);
  assert.deepEqual(visible({ liveOnly:true, off:['nfl'] }), []);
});
