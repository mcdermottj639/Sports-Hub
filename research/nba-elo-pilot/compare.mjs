// Node 22+, built-ins only. No network, persistence, app imports or row-level output.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const et = new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const dayOf = us => et.format(new Date(Math.floor(us/1000)));
const stamp = iso => {
  const ms=Date.parse(iso);
  if (!Number.isFinite(ms) || new Date(ms).toISOString()!==iso) throw Error('Use UTC ISO with milliseconds');
  return ms*1000;
};
const hash = a => createHash('sha256').update(JSON.stringify(a)).digest('hex');
const time = t => Number.isSafeInteger(t) && t>0 && t<2e15;
const band = d => d<'2026-11-16' ? 'warmup' : d<'2026-12-16' ? 'historical' : 'holdout';
const inc = (obj,k) => obj[k]=(obj[k]||0)+1;

// Each result is attached to its forecast on the same database row. Never merge by team or date.
export function prepare(rows, asOf) {
  const ids=new Set(), events=new Map(), audit={}, games=[];
  for (const row of rows) {
    if (!Array.isArray(row)||row.length!==18) throw Error('Unexpected extract shape');
    const [id,event,day,match,start,capture,created,side,prob,neutral,engine,research,sample,
      result,homeScore,awayScore,grade,updated]=row;
    if (!id || ids.has(id)) throw Error('Missing or repeated row id, check pagination');
    ids.add(id);
    if (created>asOf) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<'2026-10-20'||day>'2026-12-27')
      throw Error('Out of scope slate');
    const counts=audit[band(day)]??={};
    inc(counts,'rows');
    if (engine!=='scheduled-nba-v1'||research!==false||sample!==false) {
      inc(counts,'unofficial');continue;
    }
    if (typeof event!=='string'||!event.trim()||!time(start)||!time(capture)||!time(created)||
        capture>created||created>=start||dayOf(start)!==day) {
      inc(counts,'badKeyOrTime');continue;
    }
    const [away,home]=String(match).split(' @ ');
    if (!/^[A-Z0-9]{2,4} @ [A-Z0-9]{2,4}$/.test(match)||away===home||
        typeof side!=='boolean'||typeof neutral!=='boolean'||!Number.isFinite(prob)||prob<0.5||prob>1) {
      inc(counts,'badInput');continue;
    }
    const g={id,event,day,start,capture,created,home,away,neutral,live:side?prob:1-prob,counts};
    if (!time(grade)||!time(updated)||Math.max(grade,updated)>asOf||result==='pending') {
      g.status='unsettled';
    } else if (!['win','loss'].includes(result)||!Number.isInteger(homeScore)||!Number.isInteger(awayScore)||
        Math.min(homeScore,awayScore)<0||homeScore===awayScore||grade<=start||updated<grade||
        ((homeScore>awayScore)===side)!==(result==='win')) {
      g.status='invalidFinal';
    } else {
      g.y=Number(homeScore>awayScore);
      g.available=Math.max(grade,updated);
      g.status='settled';
    }
    if (!events.has(event)) events.set(event,[]);
    events.get(event).push(g);
  }
  for(const group of events.values()){
    // The immutable official feed must have one row. Fail closed on ambiguous events.
    if(group.length!==1) throw Error('Duplicate official event, resolve before scoring');
    const g=group[0];
    inc(g.counts,g.status);
    games.push(g);
  }
  return {audit,games:games.sort((a,b)=>a.start-b.start || Number(a.id)-Number(b.id))};
}

function chance(game, ratings){
  const home=ratings.get(game.home)??1500,away=ratings.get(game.away)??1500;
  return 1/(1+10**((away-home-(game.neutral?0:65))/400));
}

export function forecast(game, games) {
  const ratings=new Map();
  // Replay in tip order, rechecking knowability at each target's actual capture.
  for(const old of games){
    if(old.day>=game.day || old.status!=='settled'||old.available>=game.capture) continue;
    const change=20*(old.y-chance(old,ratings));
    ratings.set(old.home,(ratings.get(old.home)??1500)+change);
    ratings.set(old.away,(ratings.get(old.away)??1500)-change);
  }
  return chance(game,ratings);
}

const round = x=>Number(x.toFixed(8));
function score(pairs) {
  const n=pairs.length;
  if (!n) return {n,reason:'no settled pairs'};
  let e=0,l=0;
  const groups=new Map();
  for (const g of pairs) {
    const a=(g.elo-g.y)**2,b=(g.live-g.y)**2;
    e+=a;l+=b;
    const group=groups.get(g.day)??{sum:0,n:0};
    group.sum+=a-b;group.n++;groups.set(g.day,group);
  }
  const days=[...groups.values()];
  const stats={n,slates:days.length,live:round(l/n),elo:round(e/n),delta:round((e-l)/n),ci95:null};
  if(days.length<2) return stats;
  let seed=20261216;
  const draws=[];
  for(let i=0;i<10000;i++) {
    let total=0,count=0;
    for(let j=0;j<days.length;j++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const day=days[Math.floor(seed/4294967296*days.length)];
      total+=day.sum;count+=day.n;
    }
    draws.push(total/count);
  }
  draws.sort((a,b)=>a-b);
  stats.ci95=[round(draws[249]),round(draws[9749])];
  return stats;
}

export function run(rows, iso, prior=[]) {
  const asOf=stamp(iso);
  const {games,audit}=prepare(rows,asOf);
  const test=games.filter(g=>band(g.day)!=='warmup');
  for(const g of test) g.elo=forecast(g,games);
  const historical=test.filter(g=>band(g.day)==='historical'&&g.status==='settled');
  const future=test.filter(g=>band(g.day)==='holdout');
  // Bind forecasts before tip without publishing game rows. Recompute every old commitment.
  const committed=new Set(),locks=[];
  const next={at:iso};
  for (const lock of [...prior,next]) {
    const t=stamp(lock.at);
    if(t>asOf || (locks.length && t<=stamp(locks.at(-1).at))) throw Error('Invalid lock order');
    const batch=future.filter(g=>!committed.has(g.event)&&g.created<=t&&g.start>t);
    const digest=hash(batch.map(g=>[g.id,g.event,g.day,g.start,g.capture,g.created,g.away,g.home,g.neutral,round(g.live),round(g.elo)]));
    if(lock!==next && (lock.n!==batch.length||lock.sha256!==digest)) throw Error('Pregame commitment changed');
    if(batch.length) locks.push({at:lock.at,n:batch.length,sha256:digest});
    for(const g of batch) committed.add(g.event);
  }
  const settled=future.filter(g=>g.status==='settled');
  return {asOf:iso,audit,historical:score(historical),
    historicalDigest:hash(historical.map(g=>[g.event,g.capture,round(g.live),round(g.elo),g.y])),
    holdout:score(settled),precommittedSubset:score(settled.filter(g=>committed.has(g.event))),locks};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [path,iso,previous]=process.argv.slice(2);
  const rows=readFileSync(path,'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const prior=previous?JSON.parse(readFileSync(previous,'utf8')).locks:[];
  if (!Array.isArray(prior)) throw Error('Invalid prior locks');
  console.log(JSON.stringify(run(rows,iso,prior),null,2));
}
