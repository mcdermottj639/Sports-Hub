'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const read = name => readFileSync(require.resolve('../' + name), 'utf8');
const app = read('app.js'), desk = read('desk.js');
const C = require('../desk-core.js');
function part(code, start, end) {
  const a = code.indexOf(start), b = code.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'missing source for ' + start);
  return code.slice(a,b);
}

// Exercise the same normalized feeds, poll fallback, in-memory agenda and live
// updates used by the app. No real network, cloud history or browser storage.
function fixture() {
  const date = new Date().toISOString();
  const team = (side, id, rank) => ({
    homeAway:side, team:{id, displayName:'Team '+id}, curatedRank:{current:rank}
  });
  const game = (id, hr, ar, state='pre', tournamentId=null) => ({
    id, date, status:{type:{state}}, season:{type:2},
    competitions:[{tournamentId, competitors:[team('home',id+'h',hr), team('away',id+'a',ar)]}]
  });
  // Poll supplies No. 25. No. 26 does not qualify. Both are omitted on the scoreboard.
  const cfb = [game('1',1,99),game('2',99,99,'in'),game('3',99,99),
    game('4',null,null),game('5',null,18,'post')];
  const poll = [ {current:25,team:{id:'2a'}}, {current:26,team:{id:'3h'}} ];
  const sports = ['cfb','nfl','mlb','nba','cbb'];
  const feeds = { cfb, nfl:[game('6')], nba:[game('7')], mlb:[game('8')],
    cbb:[game('9',null,null,'pre',44),game('10')] };
  const events = {};
  const ctx = vm.createContext({
    SITE:'espn', C, LEAGUES:Object.fromEntries(sports.map(s=>[s,{espnPath:s, top25:s==='cfb'}])),
    fetchJSON:async url => {
      if (url.endsWith('/rankings')) {
        if (ctx.noPoll) throw Error('poll unavailable');
        return {rankings:[{name:'AP',ranks:poll}]};
      }
      if (ctx.noDaily && url.startsWith('espn/cfb/scoreboard?')) throw Error('offline');
      return {events:feeds[url.split('/')[1]]};
    },
    sportsDate:()=>new Date(), ymd:()=>date.slice(0,10).replaceAll('-',''),
    slateDateFor:()=>'', gameState:g=>g.state==='post'?'final':g.state==='in'?'live':'scheduled',
    setMode(){}, paintAgenda(){}, paintWatchlist(){}, paintBrief(){}, paintClubs(){}, trackLines(){},
    currentTab:'home', navigator:{onLine:true}, window:{addEventListener:(k,f)=>{events[k]=f;}},
    sortedSports:()=>sports, paintLivePips(){}, isFav:()=>false
  });
  vm.runInContext(read('supabase/functions/_shared/cbb-model.js'),ctx);
  vm.runInContext(read('ticker.js'),ctx);
  const {buildScoreItems} = ctx.SportsHubTicker._pure;
  ctx.SportsHubTicker = { setScores: rows => { ctx.scores = buildScoreItems(rows); } };
  vm.runInContext([
    part(app, 'function overallRecord(', 'function getStat('),
    part(app, 'async function getGames(', '// Device-local line tracking'),
    'let liveFavSports;',
    part(app, 'let liveScoreRows', 'const TAB_SPORT'),
    part(desk, 'let todayGames', 'let currentRoute'),
    part(desk, 'function updateAgendaScores(', 'function paintAgenda('),
    part(desk, "window.addEventListener('sportshub:live-scores'", "window.addEventListener('sportshub:duo-agenda'"),
    'function snapshot(){return {daily:todayGames,weekly:games,errors:todayErrors};}'
  ].join('\n'),ctx);
  ctx.tick = (evs=cfb) => events['sportshub:live-scores']({
    detail:evs.map(ev=>({sport:'cfb',g:ctx.normEvent(ev)}))
  });
  return {ctx,cfb,game};
}
const ids = (rows,sport='cfb') => Array.from(rows.filter(x=>x.sport===sport),x=>x.g.id).sort();

test('Top 25 gate covers both football slates and ticker, preserving other league scopes and grading',async()=>{
  const {ctx} = fixture();
  await ctx.loadAgenda();
  const {daily,weekly} = ctx.snapshot();
  await ctx.renderLiveRail();
  for (const rows of [daily,weekly,ctx.scores]) {
    assert.deepEqual(ids(rows),['1','2','5']);
    assert.equal(rows.find(x=>x.g.id==='2').g.away.rank,25);
    for (const league of ['nfl','mlb','nba']) assert.equal(ids(rows,league).length,1);
  }
  assert.deepEqual(ids(weekly,'cbb'),['9']);
  assert.deepEqual(ids(ctx.scores,'cbb'),['9']);
  assert.deepEqual(ids(daily,'cbb'),['10','9']);
  assert.equal((await ctx.getGames('cfb','past',{allRanks:true})).length,5);
});

test('live ticks preserve a poll rank, update the score and cannot add unranked teams',async()=>{
  const {ctx,cfb,game} = fixture();
  await ctx.loadAgenda();
  cfb[1].competitions[0].competitors[1].score = 21;
  ctx.tick();
  for (const rows of [ctx.snapshot().daily,ctx.snapshot().weekly]) {
    assert.deepEqual(ids(rows),['1','2','5']);
    const g = rows.find(x=>x.g.id==='2').g;
    assert.equal(g.away.score,21);
    assert.equal(g.away.rank,25);
  }
  const replaced = game('2');
  replaced.competitions[0].competitors[1].team.id = 'replacement';
  ctx.tick([replaced]);
  assert.deepEqual(ids(ctx.snapshot().daily),['1','5']);
});

test('cached Today stays scoped when offline, and recovery drops obsolete poll-only ranks',async()=>{
  const {ctx} = fixture();
  await ctx.loadAgenda();
  ctx.noDaily=true;
  await ctx.loadAgenda(true);
  assert.deepEqual(ids(ctx.snapshot().daily),['1','2','5']);
  assert.ok(ctx.snapshot().errors.includes('CFB'));
  ctx.noDaily=false;
  ctx.noPoll=true;
  await ctx.loadAgenda(true);
  assert.deepEqual(ids(ctx.snapshot().daily),['1','5']);
  assert.equal(ctx.snapshot().errors.length,0);
});
