'use strict';
// The first list of games on Today. What must not go back in front of it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const read = name => readFileSync(require.resolve('../' + name), 'utf8');
const app = read('app.js'), desk = read('desk.js'), hub = read('duo-hub.js');
function part(code, start, end) {
  const a = code.indexOf(start), b = code.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'missing source for ' + start);
  return code.slice(a,b);
}

test('the college rankings are asked for with the scores, not after them', async () => {
  const asked = [], waiting = [], sports = ['nfl','cfb','mlb','nba','cbb'];
  const date = new Date().toISOString();
  const team = (homeAway,id) => ({ homeAway, team:{ id, displayName:'Team ' + id } });
  const event = { id:'1', date, status:{type:{state:'pre'}}, season:{type:2}, competitions:[{competitors:[team('home','h'),team('away','a')]}] };
  const answer = url => url.endsWith('/rankings')
    ? { rankings:[{ name:'AP', ranks:[{ current:7, team:{id:'h'} }] }] }
    : { events:/^espn\/cfb\//.test(url) ? [event] : [] };
  let painted = 0;
  const ctx = vm.createContext({
    SITE:'espn', C:require('../desk-core.js'), LEAGUES:Object.fromEntries(sports.map(s => [s,{ espnPath:s === 'cfb' ? 'cfb' : s, top25:s === 'cfb' }])),
    // Nothing is answered until the test says so.
    fetchJSON:url => { asked.push(url); return new Promise(done => waiting.push(() => done(answer(url)))); },
    sportsDate:() => new Date(), ymd:() => date.slice(0,10).replaceAll('-',''), slateDateFor:() => '',
    gameState:() => 'scheduled', trackLines() {}, setMode() {}, paintAgenda() { painted++; }, paintWatchlist() {}, paintBrief() {}, paintClubs() {},
  });
  vm.runInContext([
    read('supabase/functions/_shared/cbb-model.js'),
    part(app, 'function overallRecord(', 'function getStat('),
    part(app, 'async function getGames(', '// Device-local line tracking'),
    part(desk, 'let todayGames', 'let currentRoute'),
    part(desk, 'function updateAgendaScores(', 'function paintAgenda('),
    'function listed(){return games.filter(x=>x.sport==="cfb").map(x=>x.g.home.rank);}',
  ].join('\n'), ctx);
  const loading = ctx.loadAgenda();
  await new Promise(setImmediate);
  assert.ok(asked.some(u => /^espn\/cfb\/scoreboard/.test(u)), 'the scores were asked for');
  assert.ok(asked.some(u => u.endsWith('/rankings')), 'the rankings wait for the scores again');
  assert.equal(painted, 0);
  for (let i = 0; i < 20; i++) { waiting.splice(0).forEach(send => send()); await new Promise(setImmediate); }
  await loading;
  assert.equal(painted, 1);
  assert.deepEqual(Array.from(ctx.listed()), [7]);
});

test('the score strip reuses its clocks and still shows the same times', () => {
  const ctx = vm.createContext({ innerWidth:320, document:{documentElement:{dataset:{}}} });
  vm.runInContext(`var made = 0;
    const Real = Intl.DateTimeFormat, slow = Date.prototype.toLocaleString;
    Intl.DateTimeFormat = function (...a) { made++; return new Real(...a); };
    Date.prototype.toLocaleString = function (...a) { made++; return slow.apply(this, a); };
    var C = {}, before = (d,o) => slow.call(new Date(d),'en-US',{timeZone:'America/New_York',...o}).replace(':00 ',' ');`, ctx);
  vm.runInContext(part(hub, '  const esc=', '  const left='), ctx);
  const dates = ['2026-12-24T18:00:00Z','2026-12-25T01:20:00Z','2026-07-04T04:00:00Z','2026-11-01T05:30:00Z','2026-11-01T06:30:00Z','not a date'];
  for (let i = 0; i < 40; i++) dates.push(new Date(Date.UTC(2026,8,1,16) + i * 86400000 * 5 + i * 1500000).toISOString());
  ctx.dates = dates;
  const now = vm.runInContext('dates.map(d => [wd(d),day(d),when(d),stamp(d)].join("|"))', ctx);
  assert.ok(vm.runInContext('made', ctx) <= 3, 'a formatter is made for every game again');
  const was = vm.runInContext(`dates.map(d => { const w = before(d,{weekday:'short'}), y = before(d,{month:'short',day:'numeric'}), t = before(d,{hour:'numeric',minute:'2-digit'}); return [w,y,t,y+' · '+t+' ET'].join('|'); })`, ctx);
  assert.deepEqual(Array.from(now), Array.from(was));
});

test('saved picks are used as soon as the phone has read them', async () => {
  const KEY = 'sportshub:cloud-ai:v1', saved = { at:'2026-12-24T00:00:00Z', rows:[{ event_id:'1', sport:'nfl', result:'win', matchup:'AWY @ HOM' }], run:null };
  const load = local => {
    const values = new Map(local ? [[KEY, JSON.stringify(local)]] : []), log = [], open = {};
    const root = {
      localStorage:{ getItem:k => values.get(k) ?? null, removeItem:k => { values.delete(k); } },
      indexedDB:{ open:() => {
        const o = {}, tx = {}, answer = { result:undefined };
        const store = { get() { open.read = { answer, tx }; return answer; }, put() { open.write = { answer:{}, tx }; return open.write.answer; } };
        setImmediate(() => { o.result = { close() {}, transaction:() => Object.assign(tx, { objectStore:() => store }) }; o.onsuccess(); });
        return o;
      } },
      CustomEvent:class { constructor(type, o) { this.detail = o.detail; } }, dispatchEvent:e => log.push(e.detail.rows.length),
    };
    root.globalThis = root;
    vm.runInNewContext(read('cloud-ai.js'), root);
    return { api:root.SportsHubCloudAI, open, log, values };
  };
  const tick = () => new Promise(done => setImmediate(() => setImmediate(done)));
  // The answer is here, the transaction is still open: the rows can already show the picks.
  const a = load(); await tick();
  a.open.read.answer.result = saved; a.open.read.answer.onsuccess(); await tick();
  assert.equal(a.api.cached().rows.length, 1); assert.deepEqual(a.log, [1]);
  a.open.read.tx.oncomplete(); await tick();
  assert.deepEqual(a.log, [1], 'announced once');
  // A write is different. The old copy goes only when the new one is safely stored.
  const b = load(saved); await tick();
  b.open.write.answer.onsuccess?.(); await tick();
  assert.equal(b.values.has(KEY), true, 'the old copy was dropped before the new one was stored');
  b.open.write.tx.oncomplete(); await tick();
  assert.equal(b.values.has(KEY), false);
});
