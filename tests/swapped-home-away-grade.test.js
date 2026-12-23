'use strict';
// Dec 5 2026, neutral site: a pick was saved as "IU @ UCLA", ESPN later listed Indiana as home,
// Indiana won 31-21 and the saved Indiana winner pick was graded a loss.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
function grader(rows){const saved={},src=fs.readFileSync('supabase/functions/sports-hub-ai/index.ts','utf8').match(/^async function gradeGame\([^]*?(?=^async function gradePending)/m)[0];
  const ctx=vm.createContext({Date,Number,String,JSON,encodeURIComponent,db:async(path,init)=>{if(!init)return rows;saved[/id=eq\.(\d+)/.exec(path)[1]]=JSON.parse(init.body);return null;}});
  vm.runInContext(stripTypeScriptTypes(src),ctx);return {run:g=>ctx.gradeGame(g),saved};}
const row=(id,market,x)=>({id,market,model_version:'v239',matchup:'IU @ UCLA',starts_at:'2026-12-06T01:00:00Z',...x});
const picks=[row(1,'moneyline',{selection:'Indiana Hoosiers',selection_home:false}),row(2,'spread',{selection:'UCLA +7.5',selection_home:true,line:7.5}),row(3,'total',{selection:'OVER 39.5',line:39.5})];
const final=(home,away)=>({id:'e',state:'post',status:'Final',date:'2026-12-06T01:00:00Z',home,away}),IU={abbr:'IU',score:31},UCLA={abbr:'UCLA',score:21};
for(const [name,g] of [['same order as saved',final(UCLA,IU)],['home and away swapped later',final(IU,UCLA)]])test(`${name}: Indiana winner pick wins, UCLA +7.5 loses, over wins`,async()=>{
  const c=grader(picks);await c.run(g);
  assert.deepEqual([1,2,3].map(i=>c.saved[i].result),['win','loss','win']);
  for(const i of [1,2,3]){assert.equal(c.saved[i].final_home_score,21);assert.equal(c.saved[i].final_away_score,31);}
});
