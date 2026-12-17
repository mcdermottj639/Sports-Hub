'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const code=fs.readFileSync(require.resolve('../duo-hub.js'),'utf8');
const C=require('../desk-core.js');

// Exercise the actual view helpers with isolated inputs and no browser feed.
function surface(){
  const ctx={ C, root:{}, document:{documentElement:{dataset:{}}}, innerWidth:320 };
  vm.createContext(ctx);
  function run(start,end){
    const a=code.indexOf(start),b=code.indexOf(end,a);
    assert.ok(a>0&&b>a);
    vm.runInContext(code.slice(a,b),ctx);
  }
  run('  const esc=', '  const left=');
  run('  function scoreList()', '  const save=x=>');
  run('  function forecast(', '  function quotes(');
  run('  function lineChart(', '  function board(');
  return ctx;
}
const day=Date.parse('2026-10-11T18:00:00Z');
const game={sport:'nfl',g:{id:'47',away:{abbr:'AWY'},home:{abbr:'HME'},date:new Date(day).toISOString(),state:'pre'}};
const q=(time,line,other={})=>({provider_id:'p',sport:'nfl',event_id:47,market:'spread',source:'one',schedule_instance:1,
  observed_at:new Date(day+time*60000).toISOString(),line,...other});

test('Today separates schedule instances, sources and markets, drops missing and post-start quotes',()=>{
  const v=surface();
  const result=v.series([q(-70,1),q(-10,2),q(-10,3),q(-60,7,{provider_id:'other'}),q(-60,8,{schedule_instance:2}),
    q(-40,3,{source:'other'}),q(-12,0,{market:'total'}),q(-12,2,{sport:'nba'}),q(-1,null),q(0,5),q(15,6)],game);
  assert.deepEqual(Array.from(result,r=>r.line),[1,3]);
  assert.equal(v.lineChart(result).split('<path d="').at(-1).match(/M[0-9]/g).length,2,'breaks over a 60 minute gap');
  assert.equal(v.lineChart([q(-41,1),q(-1,2)]).split('<path d="').at(-1).match(/M[0-9]/g).length,1);
});
test('Switching sides flips both percentages, never substitutes a missing market and labels CBB research',()=>{
  const v=surface(),row={selection_home:true,model_probability:.61,market_probability:.56};
  const rows=new Map([['moneyline',row]]);
  v.fixture={forecasts:new Map([['nfl:47',rows],['cbb:47',rows]])};
  vm.runInContext('data=fixture',v);
  assert.match(v.forecast(game,true),/HME win probability.*61.0%.*56.0%/s);
  vm.runInContext('reverse=true',v);
  assert.match(v.forecast(game,true),/AWY win probability.*39.0%.*44.0%/s);
  assert.match(v.forecast({...game,sport:'cbb'},true),/research %/);
  const unpriced={...row,market_probability:null};
  rows.set('moneyline',unpriced);
  assert.match(v.forecast(game,true),/No market/);
  assert.equal(row.model_probability,.61);
});
test('Current score takes priority over a dated snapshot and hidden leagues stay out of the strip',()=>{
  const v=surface();
  const start=new Date(Date.now()+86400000).toISOString();
  const saved={...game.g,s:'nfl',status:'Upcoming',start};
  v.root.HubRanks={games:()=>[saved,{...saved,s:'nba',id:'41'}]};
  v.root.SportsHubTicker={getFilter:()=>({off:['nba']})};
  v.ctxData={items:[{sport:'nfl',g:{...game.g,state:'in'}}],watch:[],agendaErrors:[]};
  vm.runInContext('data=ctxData',v);
  const {strip}=v.scoreList();
  assert.equal(strip.length,1);
  assert.equal(strip[0].g.state,'in');
  assert.equal(strip[0].asOf,undefined);
});

test('Today identifies saved starts and never marks an old game clock as live',()=>{
  const v=surface();
  v.fixture={todayErrors:[],agendaErrors:[]};
  v.match={sport:'nfl',g:{...game.g,date:new Date(Date.now()+86400000).toISOString()}};
  vm.runInContext('data=fixture;heroGame=match',v);
  const shown=()=>v.ticker([v.match]);
  assert.match(shown(),/ ET<\/span><em>NFL<\/em>/);
  assert.match(v.ticker([{...v.match,asOf:'2026-12-16T20:02:11Z'}]),/ ET<\/span><em>NFL · Saved<\/em>/);
  v.match.g.state='in';
  v.match.g.statusText='Q3 5:00';
  assert.match(shown(),/hubStatus clock/);
  v.fixture.agendaErrors.push('NFL');
  assert.match(shown(),/hubStatus clock/,'a weekly error does not discredit a fresh daily score');
  v.match.savedScore=true;
  assert.doesNotMatch(shown(),/hubStatus clock/);
  assert.match(shown(),/Q3 5:00.*NFL · Saved/);
  v.fixture.items=[v.match];v.fixture.watch=[];
  v.root.SportsHubTicker={getFilter:()=>({liveOnly:true})};
  assert.equal(v.scoreList().strip.length,0);
  v.match.savedScore=false;
  assert.equal(v.scoreList().strip.length,1);
});

test('Full ranks plot the league order, keep partial stats unavailable, and retain exact ranks',async()=>{
  const input={capturedAt:new Date().toISOString(),leagues:{nba:{games:[],teams:[
    {abbr:'WA',stats:[{label:'PPG',rank:'3rd',value:90,percent:33}]},
    {abbr:'BO',stats:[{label:'PPG',rank:'1st',value:106,percent:100}]},
    {abbr:'TH',stats:[]}
  ]}}};
  const ctx={SportsHubEvidenceCore:require('../sports-evidence-core.js'),SportsHubEvidence:{load:async()=>input}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../duo-ranks.js'),'utf8'),ctx);
  await ctx.HubRanks.load();
  const html=ctx.HubRanks.render('nba','WA','BO');
  assert.match(html,/--away:0%;--home:100%/);
  assert.match(html,/3rd.*1st/s);
  assert.match(html,/BO ranks 2 places higher/);
  assert.equal((html.match(/class="hr-rail"/g)||[]).length,1);
  assert.match(html,/Partial ranks/);
});

