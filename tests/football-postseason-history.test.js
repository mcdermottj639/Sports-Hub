'use strict';
// Bowl and playoff picks must use this season's games. ESPN's default team schedule returns only
// postseason games once the postseason starts, so the profile fell back to last season's averages.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const game=(date,pf,pa,type)=>({id:`${date}|${type}`,date,seasonType:{type},competitions:[{status:{type:{completed:true}},competitors:[{homeAway:'home',team:{id:'1'},score:{value:pf},winner:pf>pa},{homeAway:'away',team:{id:'2'},score:{value:pa},winner:pa>pf}]}]});
const regular=y=>({events:Array.from({length:12},(_,i)=>game(new Date(Date.UTC(y,8,5+7*i,17)).toISOString(),y===2026?21:42,14,2))});
const bowl={season:{year:2026},events:[game('2026-12-19T01:00:00Z',24,10,3)]};
function espn(asked){return async url=>{asked.push(url);const y=Number(/season=(\d+)/.exec(url)?.[1]),t=Number(/seasontype=(\d)/.exec(url)?.[1]);
  if(!y)return bowl;return t===3?(y===2026?bowl:{events:[]}):regular(y);};}
function collector(asked){const ts=fs.readFileSync('supabase/functions/sports-hub-ai/index.ts','utf8');
  const src=['parseSchedule','profile'].map(n=>ts.match(new RegExp(`^(async )?function ${n}\\([^]*?^}`,'m'))[0]).join('\n');
  const ctx=vm.createContext({Date,Promise,Number,String,SITE:'s',PATH:{cfb:'c',nfl:'n',mlb:'m'},number:v=>v==null?null:Number(v),json:espn(asked),SportsHubFootballResearch:require('../supabase/functions/_shared/football-research-core.js')});
  vm.runInContext(stripTypeScriptTypes(src),ctx);return (sport,at)=>ctx.profile(sport,{id:'1'},at);}
function browser(asked){const app=fs.readFileSync('app.js','utf8');
  const src=['isPreseasonEv','teamProfile'].map(n=>app.match(new RegExp(`^(async )?function ${n}\\([^]*?^}`,'m'))[0]).join('\n');
  const ctx=vm.createContext({Date,Promise,Number,String,Math,isNaN,SITE:'s',LEAGUES:{cfb:{espnPath:'c'},nfl:{espnPath:'n'},mlb:{espnPath:'m'}},fetchJSON:espn(asked),SportsHubFootballResearch:require('../supabase/functions/_shared/football-research-core.js')});
  vm.runInContext(src,ctx);return (sport,at)=>ctx.teamProfile(sport,'1',at);}
for(const [name,make] of [['collector',collector],['browser',browser]]){
  test(`${name}: a January playoff game uses all of this season, not last season`,async()=>{
    for(const sport of ['cfb','nfl']){const asked=[],p=await make(asked)(sport,'2027-01-01T21:00:00Z');
      assert.equal(p.gp,13);assert.equal(p.blended,false);assert.equal(Math.round(p.ppg*100)/100,Math.round((21*12+24)/13*100)/100);
      assert.ok(asked.every(u=>/season=2026/.test(u)));assert.equal(asked.length,2);}
  });
  test(`${name}: September to November requests are unchanged`,async()=>{
    const asked=[];await make(asked)('cfb','2026-10-24T19:30:00Z');assert.equal(/season/.test(asked[0].split('?')[1]||''),false);
  });
}
