'use strict';
// What stays on the device for a weak signal or none: the score feeds, saved small.
// The sample is real, a game or more from each league's feed in December 2026, with the links blanked.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const read = name => readFileSync(require.resolve('../' + name), 'utf8');
const app = read('app.js'), desk = read('desk.js');
const feeds = JSON.parse(read('tests/fixtures/score-feeds-2026-12.json'));
const field = require('../football-field.js');
const SITE = 'https://site.api.espn.com/apis/site/v2/sports', CFB = 'groups=80&limit=300', CBB = 'groups=50&limit=1000';
const PATHS = { nfl:'football/nfl', cfb:'football/college-football', cbb:'basketball/mens-college-basketball', nba:'basketball/nba', mlb:'baseball/mlb' };
const url = (sport, q = '') => `${SITE}/${PATHS[sport]}/scoreboard${q && '?' + q}`;
const RANKINGS = `${SITE}/football/college-football/rankings`;
const same = (a, b, what) => assert.deepEqual(JSON.parse(JSON.stringify(a ?? null)), JSON.parse(JSON.stringify(b ?? null)), what);
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
function part(code, start, end) {
  const a = code.indexOf(start), b = code.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, 'missing source for ' + start);
  return code.slice(a, b);
}

// The app's own code, with storage, a clock and a network that the test controls.
function device() {
  const store = new Map(), clock = { now:Date.parse('2026-12-24T17:00:00Z') }, net = { down:false, asked:[], answers:{} };
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [clock.now])); } static now() { return clock.now; } }
  const ctx = vm.createContext({
    Date:Clock, SITE, FANTASY_API:'https://backend.example', AbortController, setTimeout:() => 0, clearTimeout() {},
    localStorage:{ get length() { return store.size; }, key:i => [...store.keys()][i] ?? null, removeItem:k => store.delete(k),
      getItem:k => store.has(k) ? store.get(k) : null, setItem:(k, v) => store.set(k, String(v)) },
    CustomEvent:class { constructor(type, o) { this.type = type; this.detail = o.detail; } }, window:{ dispatchEvent() {} },
    AI_MATH:require('../ai-model-utils.js'), SportsHubCBB:require('../supabase/functions/_shared/cbb-model.js'),
    SportsHubSignalsCore:require('../supabase/functions/_shared/betting-signals-core.js'), esc:String,
    LEAGUES:{ nfl:{ espnPath:PATHS.nfl }, cfb:{ espnPath:PATHS.cfb, sbQuery:CFB, top25:true }, cbb:{ espnPath:PATHS.cbb, sbQuery:CBB }, nba:{ espnPath:PATHS.nba }, mlb:{ espnPath:PATHS.mlb } },
    fetch:async u => {
      net.asked.push(u);
      if (net.down || net.lost?.includes(u)) throw new Error('no signal');
      return { ok:true, json:async () => JSON.parse(JSON.stringify(net.answers[u] ?? { events:[] })) };
    },
  });
  vm.runInContext([
    part(app, 'const cache = new Map();', 'const fmtTime'), part(app, 'function overallRecord(', 'function getStat('),
    part(app, 'const gameState', '\n'), part(app, 'async function getGames(', 'function lineRec('), part(app, 'function normOdds(', 'const impliedP'),
    part(app, 'function statVal(', '\n}') + '\n}', part(app, 'function startersHTML(', '\n}') + '\n}', part(app, 'async function matchupFactor(', '\n}') + '\n}',
  ].join('\n'), ctx);
  const run = code => vm.runInContext(code, ctx);
  // A new visit: the memory is gone, the storage is not.
  return { ctx, run, store, clock, net, later:hours => { clock.now += hours * 3600e3; run('cache.clear()'); } };
}
const kept = (d, u, raw) => JSON.parse(JSON.stringify(d.run('dcSlim')(u, raw)));
const edit = (feed, change) => { const copy = structuredClone(feed); copy.events.forEach(change); return copy; };
const scoreOf = g => g.home.score;
const scored = (feed, n) => edit(feed, e => e.competitions[0].competitors.forEach(c => { c.score = String(n); }));

for (const sport of Object.keys(PATHS)) test(`${sport.toUpperCase()}: a saved copy shows the same games as the feed`, async () => {
  const d = device(), { normEvent, normOdds, startersHTML, matchupFactor, weekLabelOf, nextWeekRequest } = d.ctx;
  const raw = feeds[sport], copy = kept(d, url(sport), raw);
  assert.equal(copy.events.length, raw.events.length);
  for (const [i, event] of raw.events.entries()) {
    const a = normEvent(event), b = normEvent(copy.events[i]), odds = g => normOdds(g.odds, g.home.name, g.away.name, g.home.abbr, g.away.abbr);
    const shown = g => ({ ...g, odds:odds(g), situation:null, home:{ ...g.home, probables:null, leaders:null }, away:{ ...g.away, probables:null, leaders:null },
      starters:startersHTML(g), live:g.situation && field.build(g) });
    same(shown(b), shown(a));
    if (sport !== 'mlb') same(await matchupFactor(sport, b), await matchupFactor(sport, a), 'leaders');
    same(weekLabelOf(copy, [b]), weekLabelOf(raw, [a]));
    same(nextWeekRequest(copy, [{ ...b, state:'post' }]), nextWeekRequest(raw, [{ ...a, state:'post' }]));
  }
  assert.ok(JSON.stringify(copy).length < JSON.stringify(raw).length / 2);
});

test('the sample has a line, a live drive, two starters and leaders to compare', async () => {
  const { normEvent, normOdds, startersHTML, matchupFactor } = device().ctx, first = sport => normEvent(feeds[sport].events[0]);
  const nfl = first('nfl'), mlb = first('mlb');
  assert.ok(normOdds(nfl.odds, nfl.home.name, nfl.away.name, nfl.home.abbr, nfl.away.abbr).spread != null);
  assert.ok(first('cfb').situation && field.build(first('cfb')));
  for (const side of ['home','away']) assert.ok(startersHTML(mlb).includes(mlb[side].probables[0].athlete.displayName));
  assert.ok((await matchupFactor('nfl', nfl)).notes.length && (await matchupFactor('nba', first('nba'))).notes.length);
});

test('the college rankings read the same from a saved copy', async () => {
  const d = device(), read = async () => { const r = await d.ctx.cfbRankings(); return { ...r, byId:[...r.byId], byName:[...r.byName] }; };
  d.net.answers[RANKINGS] = feeds.rankings;
  const first = await read();
  assert.equal(first.entries.length, 4);
  d.later(1); d.net.down = true;
  same(await read(), first);
});

test('college basketball keeps the games the app lists, not all of Division I', () => {
  const d = device(), unranked = edit(feeds.cbb, e => { e.id = 'u'; e.competitions[0].competitors.forEach(c => { c.curatedRank = { current:99 }; }); });
  const raw = { ...feeds.cbb, events:[...feeds.cbb.events, ...unranked.events] }, copy = kept(d, url('cbb', CBB), raw);
  assert.equal(copy.events.length, 1);
  const listed = feed => d.ctx.SportsHubCBB.select(feed.events.map(d.ctx.normEvent)).map(g => g.id);
  same(listed(copy), listed(raw));
});

test('every league stays saved on a full day, in the same 2 MB', () => {
  const d = device(), { dcWrite, dcRead } = d.ctx, day = 'dates=20261224';
  const many = (sport, n) => ({ ...feeds[sport], events:Array.from({ length:n }, (_, i) => ({ ...feeds[sport].events[i % feeds[sport].events.length], id:String(i) })) });
  const poll = p => ({ ...p, ranks:Array.from({ length:25 }, (_, i) => p.ranks[i % p.ranks.length]) });
  const today = [[url('nfl'), many('nfl', 16)], [url('cfb', CFB), many('cfb', 70)], [url('cbb', `${CBB}&${day}`), many('cbb', 60)], [url('nba', day), many('nba', 15)],
    [url('mlb', day), many('mlb', 16)], [RANKINGS, { ...feeds.rankings, rankings:[0,1,0,1,0].map(i => poll(feeds.rankings.rankings[i])) }]];
  today.forEach(([u, feed]) => dcWrite(u, feed));
  // What follows them on an ordinary visit: the days behind saved picks, then two dozen team schedules.
  for (let i = 1; i < 8; i++) { d.clock.now += 1000; dcWrite(url('nfl', `dates=2027010${i}`), many('nfl', 13)); dcWrite(url('cfb', `${CFB}&dates=2027010${i}`), many('cfb', 12)); }
  for (let i = 0; i < 24; i++) { d.clock.now += 1000; dcWrite(`${SITE}/football/nfl/teams/${i}/schedule`, { events:['x'.repeat(20500)] }); }
  for (const [u, feed] of today) assert.equal((dcRead(u)?.d.events || dcRead(u)?.d.rankings || []).length, (feed.events || feed.rankings).length, u);
  const used = [...d.store].filter(([k]) => k.startsWith('sportshub:dc2:')).reduce((n, [, v]) => n + v.length * 2, 0);
  assert.ok(used <= 2 * 1024 * 1024, `${used} bytes`);
  assert.equal(d.run('DC_BUDGET'), 2 * 1024 * 1024);
});

test('with no signal the last scores come back, marked as saved, for a day and a half', async () => {
  const d = device(), { scoreboard } = d.ctx;
  d.net.answers[url('nfl')] = feeds.nfl;
  assert.equal((await scoreboard('nfl')).games[0].__stale, undefined);
  d.net.down = true;
  for (const hours of [1, 9, 20]) {
    d.later(hours);
    const { games } = await scoreboard('nfl');
    assert.equal(games.length, 1);
    assert.equal(games[0].__stale, true);
    await settle();
    assert.equal(d.run('netDead() && staleServed.size'), 1, 'the note above the list says so');
  }
  d.later(7);
  await assert.rejects(scoreboard('nfl'));
});

test('with a signal, a list from last night is not shown before the new one', async () => {
  const d = device(), { scoreboard } = d.ctx;
  d.net.answers[url('nba')] = scored(feeds.nba, 10);
  await scoreboard('nba');
  d.later(10); d.net.answers[url('nba')] = scored(feeds.nba, 20);
  const { games } = await scoreboard('nba');
  assert.deepEqual([scoreOf(games[0]), games[0].__stale], [20, undefined]);
});

test('grading and the model board wait for the new scores; the screen does not', async () => {
  const d = device(), { getGames } = d.ctx, u = url('nba', 'dates=20261224');
  const ask = async o => { const [g] = await getGames('nba', '20261224', o); return [scoreOf(g), g.__stale]; };
  d.net.answers[u] = scored(feeds.nba, 10); await ask();
  d.later(1); d.net.answers[u] = scored(feeds.nba, 20);
  assert.deepEqual(await ask(), [10, true]);
  await settle();
  d.later(1); d.net.answers[u] = scored(feeds.nba, 30);
  assert.deepEqual(await ask({ fresh:true }), [30, undefined]);
  d.later(1); d.net.down = true;
  assert.deepEqual(await ask({ fresh:true }), [30, true]);
  for (const call of ["getGames(sport, date, { allRanks: true, fresh: true })", "weekSlate(s, true)", "getGames(s, today, { fresh: true })"]) assert.ok(app.includes(call), call);
});

test('a score does not step back between two polls', async () => {
  const d = device(), { fetchLive, fetchJSON, normEvent } = d.ctx, u = url('nba');
  const poll = async n => { d.net.answers[u] = scored(feeds.nba, n); await fetchLive(u, 30000); };
  await poll(10);                       // this one is written to the device
  d.clock.now += 30000; await poll(20); // half a minute later: in memory only
  d.clock.now += 30001;                 // and the next is on its way
  const next = poll(30);
  assert.equal(scoreOf(normEvent((await fetchJSON(u)).events[0])), 20);
  await next;
});

const NOTE = tab => `let sawStale = false, currentTab = '${tab}'; ${part(app, 'const timeAgo', '\n};')}\n}; ${part(app, 'let noteFrom', '\n}')}\n}`;
test('the note says offline, part saved or refreshing, and goes when the last feed is in', async () => {
  const note = { textContent:'', hidden:true }, d = device(), { scoreboard, fetchLive } = d.ctx, heard = [];
  Object.assign(d.ctx, { $:() => note, window:{ dispatchEvent:e => heard.push(e.type) } });
  d.run(NOTE('nfl'));
  const text = () => { d.run('paintStaleNote()'); return note.hidden ? '' : note.textContent; };
  d.net.answers = { [url('nfl')]:feeds.nfl, [url('nba')]:feeds.nba };
  await scoreboard('nfl'); await scoreboard('nba');
  assert.equal(text(), '');
  d.later(1); d.net.lost = [url('nba')]; // a weak signal: one feed gets through, the other gives up
  await scoreboard('nfl'); await scoreboard('nba');
  assert.match(text(), /refreshing/);
  await settle();
  assert.match(text(), /^💾 Part of this is still your last saved copy \(1h ago\)/);
  heard.length = 0; d.net.lost = []; await fetchLive(url('nba'), 30000); // the next poll gets through
  assert.equal(text(), '');
  assert.deepEqual(heard, ['sportshub:fresh'], 'the screen is told once');
  d.later(1); d.net.down = true; await scoreboard('nfl'); await settle();
  assert.match(text(), /^💾 Offline/);
});

test('on Today the refreshing line waits, so a good signal does not move the page', async () => {
  const note = { textContent:'', hidden:true }, d = device(), { scoreboard } = d.ctx; let timer = null;
  Object.assign(d.ctx, { $:() => note, setTimeout:(run, ms) => (timer = { run, ms }), clearTimeout:t => { if (t && t === timer) timer = null; } });
  d.run(NOTE('home'));
  const paint = () => { timer = null; d.run('paintStaleNote()'); return note.hidden ? '' : note.textContent; };
  d.net.answers = { [url('nfl')]:feeds.nfl };
  await scoreboard('nfl');
  d.later(1); await scoreboard('nfl');
  assert.equal(paint(), ''); assert.equal(timer.ms, 4000, 'it looks again in four seconds');
  await settle(); assert.equal(paint(), ''); assert.equal(timer, null, 'the new scores are in, so there is nothing to say');
  d.later(1); await scoreboard('nfl'); // a weak signal: still waiting after four seconds
  d.run('staleServed.set("slow", Date.now() - 36e5)');
  paint(); const later = timer; d.clock.now += later.ms; later.run();
  assert.match(note.textContent, /refreshing/); assert.equal(note.hidden, false);
  await settle(); d.run('staleServed.clear(); paintStaleNote()'); assert.equal(note.hidden, true);
  d.later(1); d.net.down = true; await scoreboard('nfl'); await settle();
  assert.match(paint(), /^💾 Offline/, 'no signal is said at once');
});

test('no line move and no pick is recorded from a saved copy', async () => {
  const d = device(), { normEvent, trackLines } = d.ctx, saved = g => Object.defineProperty(g, '__stale', { value:true });
  const lines = () => [...d.store].filter(([k]) => k.startsWith('sportshub:lines:')).map(([, v]) => v).join();
  trackLines('nfl', [saved(normEvent(feeds.nfl.events[0]))]);
  assert.equal(lines(), '');
  trackLines('nfl', [normEvent(feeds.nfl.events[0])]);
  assert.notEqual(lines(), '');

  const made = [], built = [], ctx = vm.createContext({
    gameState:() => 'scheduled', AI_MATH:{ pregame:() => true }, matchupLabel:() => '', pickSnapshot:() => ({}), recordPick:id => made.push(id),
    slateLogged:new Set(), SLATE_LOG_MAX:60, SHARP_WAIT:{}, slateLogQueue:Promise.resolve(), LEAGUES:{ nfl:{} }, buildBoard:async (s, games) => { built.push(...games.map(g => g.id)); return { rows:[], live:true }; },
  });
  vm.runInContext(part(app, 'function commitRow(', '\n}') + '\n}' + part(app, 'function recordSlate(', '\n}') + '\n}', ctx);
  const games = [{ id:'new' }, saved({ id:'saved' })];
  games.forEach(g => ctx.commitRow({ g, sport:'nfl', p:{ winner:{ name:'A' } } }, '20261224'));
  await ctx.recordSlate('nfl', games);
  assert.deepEqual([made, built], [['new'], ['new']]);
});

test('new scores replace the saved ones in Today\u2019s list at once', async () => {
  let loads = 0, news;
  const ctx = vm.createContext({
    WEEK_SPORTS:new Set(), sportsDate:() => new Date(), ymd:() => '20261224', onlyRanked:async (s, g) => g, setMode() {}, paintAgenda() {}, paintWatchlist() {}, paintBrief() {}, paintClubs() {},
    getGames:async sport => { if (sport === 'nfl') loads++; return []; }, scoreboard:async () => ({ games:[] }), window:{ addEventListener:(type, f) => { news = f; } },
  });
  vm.runInContext([part(desk, 'let todayGames', 'let currentRoute'), part(desk, 'function updateAgendaScores(', 'function hubSnapshot('),
    part(desk, "window.addEventListener('sportshub:fresh'", '\n')].join('\n'), ctx);
  await ctx.loadAgenda(); await ctx.loadAgenda();
  assert.equal(loads, 1, 'nothing new, nothing read again');
  news({ detail:{ url:url('nfl') } }); await ctx.loadAgenda();
  assert.equal(loads, 2);
  const reading = ctx.loadAgenda(true); news({ detail:{ url:RANKINGS } }); // lands while the list is being read
  await reading; await settle();
  assert.equal(loads, 4);
  news({ detail:{ url:`${SITE}/football/nfl/news` } }); await ctx.loadAgenda();
  assert.equal(loads, 4);
});
