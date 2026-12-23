/* Per-run work budget for the scheduled collector (sports-hub-ai).
 *
 * Why this exists: the Edge Function has a 2 s CPU cap. From 20 Oct 2026 the
 * NBA pass re-forecast every eligible game on every half-hourly run — four
 * full-season team schedules per game, ~80 downloads and ~90 MB of JSON for a
 * 20-game slate — although ai_predictions is first-write-wins, so the work
 * produced nothing new once a game was saved. Runs died at "CPU Time exceeded"
 * in the NBA pass (31 of 45 runs on 23 Oct).
 *
 * What this changes: WHICH NBA games get a forecast computed in a run, never
 * what a forecast is, when it is frozen, or how it is priced/graded.
 *  - a game whose needed markets are already saved is REUSED (no fetch, no model)
 *  - the remaining games are forecast soonest tip-off first, at most `cap` a run
 *  - the rest are DEFERRED to the next run (every 30 min, so a game saved a day
 *    ahead still gets its first pregame observation well before tip-off)
 * Price enrichment still runs for every eligible game in the caller.
 *
 * `pregameEligible` is the collector's one eligibility rule, for every sport and every
 * version it writes. v402: both teams must be known (known-teams.js, loaded first). A
 * game with an open side is skipped like a started one: no forecast, no error, no use
 * of the cap, and it is forecast on the first run after ESPN names both teams.
 *
 * CFB uses the same plan with no cap, and two extra guards: a game is reused only
 * when its first research observation (`requireVersions`) is saved too, and never
 * inside `protectMs` of kickoff — the research "near" window and the betting-signals
 * decision window both need a fresh forecast there, so those games always compute.
 */
(function(root){
 'use strict';
 const DEFAULT_CAP=6;
 function pregameEligible(g,now){
  const t=typeof now==='number'?now:Date.now();
  return root.SportsHubKnownTeams.both(g)&&!(g.state!=='pre'||g.seasonType===1||!(Date.parse(g.date)>t)||/postpon|cancel|suspend|delay/i.test(String(g.status||'')));
 }
 // Markets this run could still write for a game, given the posted odds.
 // A moneyline is always written when a forecast exists; spread/total need a
 // posted line. A saved moneyline carrying quality flags means spread/total were
 // blocked and will never be written, so that game is complete too.
 function neededMarkets(o){
  const m=['moneyline'];
  if(o&&o.spread!=null)m.push('spread');
  if(o&&o.ou!=null)m.push('total');
  return m;
 }
 function savedIndex(rows,officialVersion){
  const idx=new Map();
  for(const r of rows||[]){
   const id=String(r.event_id);
   if(!idx.has(id))idx.set(id,{markets:new Set(),versions:new Set(),blocked:false});
   const e=idx.get(id);
   if(r.model_version!=null)e.versions.add(String(r.model_version));
   if(officialVersion&&r.model_version!=null&&String(r.model_version)!==officialVersion)continue;
   e.markets.add(r.market);
   if(r.market==='moneyline'&&Array.isArray(r.quality)&&r.quality.length)e.blocked=true;
  }
  return idx;
 }
 function isComplete(entry,o,requireVersions){
  if(!entry||!entry.markets.has('moneyline'))return false;
  if((requireVersions||[]).some(v=>!entry.versions.has(v)))return false;
  if(entry.blocked)return true;
  return neededMarkets(o).every(m=>entry.markets.has(m));
 }
 /* plan(games, savedRows, {cap, now, oddsFor, officialVersion, requireVersions, protectMs})
  *  games           — the slate (any state; ineligible games are ignored here)
  *  savedRows       — saved rows: {event_id, market, quality, model_version?}
  *  oddsFor         — g => normalized odds ({spread, ou}) or null
  *  cap             — max new forecasts per run (default 6; Infinity = no cap)
  *  officialVersion — only rows of this version count as saved markets
  *  requireVersions — a game is complete only if a row of each version exists
  *  protectMs       — never reuse a game starting within this many ms
  * → {forecast:[g], reused:[g], deferred:[g], eligible:n}
  */
 function plan(games,savedRows,opts){
  const o=opts||{},cap=o.cap===Infinity?Infinity:Number.isInteger(o.cap)&&o.cap>=0?o.cap:DEFAULT_CAP,now=typeof o.now==='number'?o.now:Date.now(),oddsFor=typeof o.oddsFor==='function'?o.oddsFor:()=>null;
  const protectMs=Number.isFinite(o.protectMs)&&o.protectMs>0?o.protectMs:0;
  const idx=savedIndex(savedRows,o.officialVersion?String(o.officialVersion):null),reused=[],todo=[];
  let eligible=0;
  for(const g of games||[]){
   if(!pregameEligible(g,now))continue;
   eligible++;
   const protectedGame=protectMs>0&&Date.parse(g.date)-now<=protectMs;
   if(!protectedGame&&isComplete(idx.get(String(g.id)),oddsFor(g),o.requireVersions))reused.push(g);else todo.push(g);
  }
  todo.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)||String(a.id).localeCompare(String(b.id)));
  return {forecast:todo.slice(0,cap),deferred:todo.slice(cap),reused,eligible};
 }
 const CFB_PROTECT_MS=90*60*1000;
 const api={DEFAULT_CAP,CFB_PROTECT_MS,pregameEligible,neededMarkets,plan};
 root.SportsHubCollectorBudget=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
