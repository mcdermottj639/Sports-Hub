'use strict';
// v334: the visible score rail is gone. renderLiveRail is now a data-only
// slate refresh that feeds the ticker and the tab pips — and the ticker owns
// all league/section filtering (tests/ticker.test.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require.resolve('../app.js'), 'utf8');
function load(fail = false, games = [{ id: '1' }, { id: '2' }]) {
  const fed = [], pips = [];
  const s = { navigator: { onLine: true }, sortedSports: () => ['mlb', 'nfl'], getGames: async (sp) => { if (fail) throw Error('offline'); return games.map((g) => ({ ...g, sp })); },
    ymd: () => '', sportsDate: () => new Date(), gameState: (g) => (g.id === '1' ? 'live' : 'scheduled'), isFav: () => false,
    paintLivePips: (x) => pips.push(JSON.parse(JSON.stringify([...x]))) };
  s.SportsHubTicker = { setScores: (l) => fed.push(JSON.parse(JSON.stringify(l))) };
  vm.createContext(s);
  const a = src.indexOf('let liveScoreRows'), b = src.indexOf('// 🔴 pip on the tab');
  vm.runInContext('let liveFavSports;' + src.slice(a, b), s);
  vm.runInContext(src.slice(src.indexOf('function resolveScoreRows'), src.indexOf('let liveScorePending')), s);
  const tick = (slates, day = '20261216') => {
    s.slates = slates;
    s.day = day;
    return vm.runInContext('liveScoreRows = resolveScoreRows(slates, day); liveScoreDay = day; liveScoreRows', s);
  };
  return { s, fed, pips, tick };
}
test('every followed league goes to the ticker unfiltered; live leagues pip', async () => {
  const { s, fed, pips } = load();
  await s.renderLiveRail();
  assert.equal(fed.length, 1);
  assert.deepEqual(fed[0].map((x) => `${x.sport}:${x.g.id}`), ['mlb:1', 'mlb:2', 'nfl:1', 'nfl:2']);
  assert.deepEqual(pips[0], ['mlb', 'nfl']);
});
test('a failed feed still updates the ticker (empty) instead of throwing', async () => {
  const { s, fed } = load(true);
  await s.renderLiveRail();
  assert.deepEqual(fed[0], []);
});
test('no rail DOM, league bubbles or SCORES toggle remain', () => {
  const html = require('node:fs').readFileSync(require.resolve('../index.html'), 'utf8');
  assert.doesNotMatch(html, /id="live-rail"|id="rail-wrap"|id="rail-toggle"/);
  assert.match(html, /id="ticker-filter"/);
  assert.doesNotMatch(src, /function liveRailCard|function paintRailLeagues|function paintRailToggle/);
});

const slate = (priority, state, score, id = '1') => ({ sport:'nfl', priority, games:[{ id, state, score }] });
test('daily and weekly score conflicts resolve by phase, then source, in either order', () => {
  for (const [day, week, expected] of [['post','in',27], ['in','post',13], ['in','in',27], ['post','post',27]]) {
    const feeds = [slate(2, day, 27), slate(0, week, 13)];
    for (const order of [feeds, feeds.slice().reverse()]) {
      const rows = load().tick(order);
      assert.equal(rows.size, 1);
      assert.equal(rows.get('nfl:1').g.score, expected);
    }
  }
});

test('a saved final survives failed and lagging feeds, but accepts a corrected final', () => {
  const { tick } = load();
  tick([slate(2, 'post', 27)]);
  assert.equal(tick([]).get('nfl:1').savedScore, true);
  assert.equal(tick([slate(0, 'in', 13)]).get('nfl:1').g.score, 27);
  const correction = tick([slate(0, 'post', 28)]).get('nfl:1');
  assert.equal(correction.g.score, 28);
  assert.equal(correction.savedScore, false);
  assert.equal(tick([], '20261217').size, 0);
});

test('only a matching score can restore live status after a partial failure', async () => {
  const { s, tick, fed, pips } = load(false, [{ id:'1', state:'in', __stale:true }]);
  for (const feeds of [[], [slate(0, 'in', 10, '2')], [slate(2, 'in', 10, '2')]]) {
    tick(feeds);
    await s.renderLiveRail();
    assert.ok(fed.at(-1).every(x => x.savedScore));
    assert.deepEqual(pips.at(-1), []);
  }
  for (const priority of [0, 1, 2]) {
    tick([slate(priority, 'in', 20)]);
    await s.renderLiveRail();
    assert.deepEqual(fed.at(-1).map(x => x.savedScore), [true, false]);
    assert.deepEqual(pips.at(-1), ['nfl']);
  }
});
