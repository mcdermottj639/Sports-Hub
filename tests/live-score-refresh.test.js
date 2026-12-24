const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../app.js'),'utf8');
function part(start, end) {
 const a = src.indexOf(start), b = src.indexOf(end, a);
 assert.ok(a >= 0 && b > a, 'missing source for ' + start);
 return src.slice(a,b);
}
const leagues = ['nfl','cfb','mlb','nba','cbb'];
const expectedFeeds = [
 ...leagues.map(s => 'espn/' + s + '/scoreboard?dates=20261005'),
 'espn/nfl/scoreboard', 'espn/cfb/scoreboard'
];
function setup(fetcher) {
 const events=[], calls=[];
 const ctx={document:{hidden:false,querySelectorAll:()=>[],addEventListener:(...x)=>events.push(x)},navigator:{onLine:true},window:{dispatchEvent:e=>events.push(e),addEventListener:(...x)=>events.push(x)},CustomEvent:class {constructor(type,opts){this.type=type;this.detail=opts.detail;}},sortedSports:()=>[],LEAGUES:Object.fromEntries(leagues.map(s=>[s,{espnPath:s}])),WEEK_SPORTS:new Set(['nfl','cfb']),ymd:()=> '20261005',sportsDate:()=>new Date(),SITE:'espn',LIVE_RAIL_MS:30000,fetchLive:async url=>{calls.push(url);return fetcher?fetcher(url):{events:[{id:url}]};},normEvent:x=>x,renderLiveRail:async()=>{},paintLivePips:()=>{},liveFavSports:new Set(),refreshOpenGameDetail:async()=>{},liveRailTimer:null,setInterval:(fn,ms)=>{ctx.timer={fn,ms};return 1;},clearInterval:()=>{}};
 vm.createContext(ctx);
 // Run the actual shared snapshot, result resolver and polling loop. Only
 // the browser renderers above are replaced with no-op fixtures.
 vm.runInContext([
   part('const gameState = ', '// Scan order within a league'),
   part('function nextWeekRequest(', 'async function weekSlate('),
   part('let liveScoreRows', 'async function renderLiveRail('),
   part('function resolveScoreRows(', 'async function renderHome()')
 ].join('\n'),ctx);
 return {ctx,calls,events};
}
test('polls fresh daily/weekly feeds and delivers scores to mounted cards',async()=>{
 const {ctx,calls,events}=setup();let updated;
 ctx.document.querySelectorAll=()=>[{dataset:{liveSport:'mlb',liveId:'espn/mlb/scoreboard?dates=20261005'},_updateLiveScore:g=>updated=g}];
 await ctx.refreshLiveScores();assert.deepEqual(calls.slice().sort(),expectedFeeds.slice().sort());assert.ok(updated);assert.equal(events[0].type,'sportshub:live-scores');
});
test('hidden and offline sessions skip all requests',async()=>{
 const {ctx,calls}=setup();ctx.document.hidden=true;await ctx.refreshLiveScores();ctx.document.hidden=false;ctx.navigator.onLine=false;await ctx.refreshLiveScores();assert.equal(calls.length,0);
});
test('slow requests cannot overlap and a failed feed does not block next cycle',async()=>{
 let release;const pending=new Promise(r=>release=r);const {ctx,calls}=setup(async()=>{await pending;throw Error('offline');});
 const first=ctx.refreshLiveScores();await ctx.refreshLiveScores();assert.equal(calls.length,expectedFeeds.length);release();await first;await ctx.refreshLiveScores();assert.equal(calls.length,expectedFeeds.length * 2);
});
test('30-second timer also resumes on visibility and reconnect',async()=>{
 const {ctx,events}=setup();ctx.startLiveRail();assert.equal(ctx.timer.ms,30000);assert.ok(events.some(e=>e[0]==='visibilitychange'));assert.ok(events.some(e=>e[0]==='online'));assert.ok(events.some(e=>e[0]==='offline'));
});

test('a pending pre-disconnect poll cannot relabel saved scores as live on reconnect', async () => {
 let release;
 const pending = new Promise(resolve => { release = resolve; });
 const {ctx,calls,events} = setup(async url => {
   const old = calls.length <= expectedFeeds.length;
   if (old) await pending;
   return {events:[{id:url,state:'in',score:old ? 10 : 17}]};
 });
 ctx.startLiveRail();
 const listener = name => events.find(e => e[0] === name)[1];
 ctx.navigator.onLine = false;
 listener('offline')();
 ctx.navigator.onLine = true;
 await listener('online')();
 assert.equal(calls.length,expectedFeeds.length);
 release();
 await new Promise(resolve => setImmediate(resolve));
 const scores = events.filter(e => e.type === 'sportshub:live-scores');
 assert.equal(calls.length,expectedFeeds.length * 2);
 assert.equal(scores.length,1);
 assert.equal(scores[0].detail.length,expectedFeeds.length);
 assert.ok(scores[0].detail.every(row => row.g.score === 17 && !row.savedScore));
});

test('a finished NFL week also polls the week Today already lists, so its games are not labelled Saved', async () => {
 const next = 'espn/nfl/scoreboard?week=16&seasontype=2&dates=2026';
 const {ctx,calls,events} = setup(async url => url === 'espn/nfl/scoreboard'
   ? {season:{type:2,year:2026},week:{number:15},events:[{id:'week-15',state:'post'}]}
   : {events:url === next ? [{id:'week-16',state:'pre'}] : []});
 await ctx.refreshLiveScores();
 assert.deepEqual(calls.slice().sort(),[...expectedFeeds,next].sort());
 const rows = events.find(e => e.type === 'sportshub:live-scores').detail;
 assert.deepEqual(Array.from(rows,r => `${r.g.id}${r.savedScore ? ' Saved' : ''}`).sort(),['week-15','week-16']);
});
