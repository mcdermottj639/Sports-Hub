#!/usr/bin/env node
'use strict';
// Accept a normalized snapshot (retired DraftKings connector, or the daily ESPN job). No credentials.
const fs=require('node:fs');
const path=require('node:path');
const C=require('../sports-evidence-core.js');
const root=path.resolve(__dirname,'..');
const TEAMS={nfl:32,nba:30};
const finals=(s,sport,from)=>C.games(s,sport).filter(g=>C.final(g)&&Date.parse(g.start)>=Date.parse(from)).length;
// What is wrong with one league in this snapshot, or [] when it can be published.
function problems(s,old,sport) {
  const errors=C.validate(s,[sport]);
  if(s.leagues[sport].teams?.length!==TEAMS[sport])errors.push('Incomplete '+sport+' team coverage');
  if(C.games(s,sport).some(g=>Date.parse(g.observedAt)>Date.parse(s.capturedAt)+60000))errors.push('Game observation after snapshot capture');
  // Finished games don't disappear. Fewer of them since this read's first game means part of the answer was missing.
  const from=C.games(s,sport)[0]?.start,now=finals(s,sport,from),before=finals(old,sport,from);
  if(C.season(s,sport)===C.season(old,sport)&&now<before)errors.push(`Only ${now} of ${before} finished ${sport} games`);
  return errors;
}
function refresh(input,{write=false,base=root}={}) {
  const s=typeof input==='string'?JSON.parse(fs.readFileSync(input,'utf8')):input;
  if(!['DraftKings Sports connector','ESPN public scoreboard API'].includes(s.source)||s.kind!=='dated-snapshot')throw new Error('Unexpected source');
  const dest=path.join(base,'data/draftkings-evidence.json');
  const old=fs.existsSync(dest)?JSON.parse(fs.readFileSync(dest,'utf8')):null;
  if(old&&Date.parse(s.capturedAt)<Date.parse(old.capturedAt))throw new Error('Refusing an older snapshot');
  // Each league stands by itself. One that the job left out, or whose numbers don't hold up, keeps its last good
  // block whole: that season's teams, games and read time. So one block never mixes two seasons.
  const refreshed=[],kept=[],refused=[];
  for(const sport of Object.keys(TEAMS)) {
    const errors=s.leagues?.[sport]?problems(s,old,sport):[];
    if(errors.length)refused.push(...errors);
    (s.leagues?.[sport]&&!errors.length?refreshed:kept).push(sport);
  }
  if(refused.length&&!refreshed.length)throw new Error(refused.join('; '));
  const summary={capturedAt:s.capturedAt,refreshed,kept,refused,written:false};
  if(!refreshed.length)return summary; // both leagues are between seasons: nothing new to publish
  const block=sport=>(refreshed.includes(sport)?s:old)?.leagues?.[sport];
  const missing=kept.filter(sport=>!block(sport));
  if(missing.length)throw new Error('No earlier numbers to keep for '+missing.join(', '));
  const next={...s,queries:Object.keys(TEAMS).flatMap(sport=>(refreshed.includes(sport)?s:old).queries.filter(q=>q.league===sport)),
    leagues:Object.fromEntries(Object.keys(TEAMS).map(sport=>[sport,block(sport)]))};
  const errors=C.validate(next);
  if(errors.length)throw new Error(errors.join('; '));
  // Preserve timestamped team profiles for future prospective feature research, only for leagues read in this run.
  // Final-game replays and profiles captured after kickoff cannot be training inputs for that game.
  const observation={schemaVersion:1,source:s.source,capturedAt:s.capturedAt,leagues:Object.fromEntries(refreshed.map(k=>[k,{teams:s.leagues[k].teams}]))};
  const archive=path.join(base,'data/evidence-observations',s.capturedAt.replace(/[:.]/g,'-')+'.json');
  if(write){
    fs.mkdirSync(path.dirname(archive),{recursive:true});
    const archived=JSON.stringify(observation)+'\n';
    if(fs.existsSync(archive)&&fs.readFileSync(archive,'utf8')!==archived)throw new Error('Refusing to rewrite a captured observation');
    fs.writeFileSync(archive,archived);
    fs.writeFileSync(dest+'.tmp',JSON.stringify(next)+'\n');fs.renameSync(dest+'.tmp',dest);
  }
  return {...summary,teams:Object.values(next.leagues).reduce((a,l)=>a+l.teams.length,0),games:Object.values(next.leagues).reduce((a,l)=>a+l.games.length,0),archive:path.relative(base,archive),written:write};
}
if(require.main===module){try{
  const out=refresh(process.argv.slice(2).find(a=>!a.startsWith('--'))||path.join(root,'data/draftkings-evidence.json'),{write:process.argv.includes('--write')});
  for(const why of out.refused)console.log('::warning title=Matchup Lab::Kept the last good numbers for one league: '+why);
  console.log(JSON.stringify(out));
}catch(e){console.error(e.message);process.exitCode=1;}}
module.exports={refresh};
