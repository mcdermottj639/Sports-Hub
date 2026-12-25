'use strict';
// The Matchup Lab job, replayed through a year against a made-up ESPN (fixtures/lab_season_replay.py).
// Each league must stand by itself: one without a full set of numbers keeps its last good ones, with their own
// season and date, while the other refreshes.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const C=require('../sports-evidence-core.js');
const UI=require('../sports-evidence.js');
const {refresh}=require('../scripts/refresh-sports-evidence.js');
const file=name=>path.join(__dirname,name);
const python=spawnSync('python3',['--version']).error?.code!=='ENOENT';
const pretend=(date,run)=>{const now=Date.now;Date.now=()=>Date.parse(date+'T22:05:00Z');try{return run();}finally{Date.now=now;}};

// Both steps of the workflow on one date: ask ESPN, then publish on top of the last published file.
function day(base,date,...faults){
  const out=path.join(base,'espn.json');fs.rmSync(out,{force:true});
  const job=spawnSync('python3',['-B',file('fixtures/lab_season_replay.py'),file('../scripts/espn-lab-evidence.py'),date,out,...faults],{encoding:'utf8'});
  const result={exit:job.status,log:job.stdout+job.stderr};
  if(!job.status)try{Object.assign(result,pretend(date,()=>refresh(out,{write:true,base})));}catch(e){result.exit=1;result.log+=e.message;}
  return result;
}
const published=base=>JSON.parse(fs.readFileSync(path.join(base,'data/draftkings-evidence.json'),'utf8'));
const shown=s=>['nfl','nba'].map(x=>C.season(s,x)+' '+C.readAt(s,x).slice(5,10)).join(' | ');
const folder=t=>{const base=fs.mkdtempSync(path.join(os.tmpdir(),'lab-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));return base;};

test('each league refreshes whenever it has numbers, and otherwise keeps its last season and date',{skip:!python&&'python3 is not installed here'},t=>{
  const base=folder(t);
  for(const [date,want,why] of [
    ['2027-02-25','2026 02-25 | 2026-27 02-25','the All-Star game is over'],
    ['2027-03-10','2026 02-25 | 2026-27 03-10','football has no 2027 schedule yet'],
    ['2027-07-31','2026 02-25 | 2026-27 07-31','the last day of the basketball year'],
    ['2027-08-10','2026 02-25 | 2026-27 07-31','nobody has played yet'],
    ['2027-09-11','2026 02-25 | 2026-27 07-31','two football teams have played'],
    ['2027-09-15','2027 09-15 | 2026-27 07-31','every football team has played'],
    ['2027-10-20','2027 10-20 | 2026-27 07-31','sixteen basketball teams have played'],
    ['2027-10-25','2027 10-25 | 2027-28 10-25','every basketball team has played'],
    ['2027-12-23','2027 12-23 | 2027-28 12-23','a normal December day']]){
    const run=day(base,date);
    assert.equal(run.exit,0,`${date}: ${run.log}`);
    assert.doesNotMatch(run.log,/::warning/,`${date}: waiting for a season is not a fault`);
    const s=published(base);
    assert.equal(shown(s),want,`${date}: ${why}`);
    assert.deepEqual(pretend(date,()=>C.validate(s)),[],date);
  }
  // A day with nothing new writes nothing, and a league that was not read is not archived as read.
  const archive=fs.readdirSync(path.join(base,'data/evidence-observations')).map(f=>f.slice(0,10)+' '+Object.keys(JSON.parse(fs.readFileSync(path.join(base,'data/evidence-observations',f),'utf8')).leagues));
  assert.deepEqual(archive,['2027-02-25 nfl,nba','2027-03-10 nba','2027-07-31 nba','2027-09-15 nfl','2027-10-20 nfl','2027-10-25 nfl,nba','2027-12-23 nfl,nba']);
});

test('a broken, empty or short answer publishes nothing for that league only',{skip:!python&&'python3 is not installed here'},t=>{
  const base=folder(t);
  assert.equal(day(base,'2027-12-23').exit,0);
  const good=fs.readFileSync(path.join(base,'data/draftkings-evidence.json'));
  for(const [faults,want] of [
    [['nfl=down'],'2027 12-23 | 2027-28 12-24'],[['nfl=empty'],'2027 12-23 | 2027-28 12-24'],[['nfl=short'],'2027 12-23 | 2027-28 12-24'],
    [['nba=down'],'2027 12-24 | 2027-28 12-23'],[['nba=empty'],'2027 12-24 | 2027-28 12-23'],[['nba=short'],'2027 12-24 | 2027-28 12-23']]){
    fs.writeFileSync(path.join(base,'data/draftkings-evidence.json'),good);
    fs.rmSync(path.join(base,'data/evidence-observations'),{recursive:true});
    const run=day(base,'2027-12-24',...faults);
    assert.equal(run.exit,0,`${faults}: ${run.log}`);
    assert.equal(shown(published(base)),want,String(faults));
    assert.ok(/::warning/.test(run.log)||run.refused.length,`${faults}: the run has to say so`);
  }
  for(const fault of ['down','empty','short']){
    fs.writeFileSync(path.join(base,'data/draftkings-evidence.json'),good);
    const run=day(base,'2027-12-24','nfl='+fault,'nba='+fault);
    assert.equal(run.exit,1,`${fault} for both leagues fails the run`);
    assert.deepEqual(fs.readFileSync(path.join(base,'data/draftkings-evidence.json')),good);
  }
});

test('leaving out preseason games is not a short answer',{skip:!python&&'python3 is not installed here'},t=>{
  const base=folder(t),at=path.join(base,'data/draftkings-evidence.json');
  day(base,'2027-12-23');
  const s=published(base),g=C.games(s,'nba')[0];
  // Files from before December 24, 2026 still hold basketball's preseason games.
  s.leagues.nba.games.unshift(...Array.from({length:14},(_,i)=>({...g,id:'preseason'+i,start:'2027-10-15T23:30:00Z'})));
  fs.writeFileSync(at,JSON.stringify(s));
  fs.rmSync(path.join(base,'data/evidence-observations'),{recursive:true});
  assert.deepEqual(day(base,'2027-12-23').refreshed,['nfl','nba']);
});

test('the app says which season and date it shows, and never lends an old season to a new game',{skip:!python&&'python3 is not installed here'},async t=>{
  const base=folder(t);
  for(const date of ['2027-02-25','2027-07-31','2027-09-15'])assert.equal(day(base,date).exit,0);
  const s=published(base),date='2027-09-15';
  const line=x=>pretend(date,()=>UI.sourceLine(s,x)).replace(/<[^>]*>/g,'');
  assert.match(line('nba'),/ESPN snapshot · 2026-27 season · Jul 31, .* · 2027-28 starts here once every team has played/);
  assert.match(line('nfl'),/ESPN snapshot · 2027 season · Sep 15, /);
  assert.doesNotMatch(line('nfl')+line('nba'),/older than 36h/);
  const g=C.games(s,'nba').findLast(C.final),html=pretend(date,()=>UI.labMatchupHTML(s,'nba',g));
  assert.match(html,/<small>2026-27 season<\/small>/);
  assert.match(html,/latest 2026-27 profile, not historical pregame inputs/);
  assert.match(html,/Final score · ESPN</);
  assert.doesNotMatch(html,/\$\{/,'no template code on screen');
  // Today: team ranks carry the season, and a new game gets no record or rank line from last season.
  const ctx={SportsHubEvidenceCore:C,SportsHubEvidence:{load:async()=>s}};
  vm.runInNewContext(fs.readFileSync(file('../duo-ranks.js'),'utf8'),ctx);
  await ctx.HubRanks.load();
  assert.match(pretend(date,()=>ctx.HubRanks.render('nba','BOS','NY')),/hr-source">2026-27 season · ESPN · Jul 31</);
  assert.match(pretend(date,()=>ctx.HubRanks.render('nfl','DAL','PHI')),/hr-source">ESPN · Sep 15</);
  const hub=fs.readFileSync(file('../duo-hub.js'),'utf8'),view={root:{HubRanks:ctx.HubRanks},btn:x=>x,drawLogo:()=>'',esc:x=>x,club:x=>x.abbr,
    wd:()=>'',day:()=>'',when:()=>'',key:()=>'',matchup:()=>'',savedScore:()=>false};
  vm.runInNewContext(hub.slice(hub.indexOf('  function teams(x)'),hub.indexOf('  function forecast(')),view);
  const card=(sport,at)=>view.teams({sport,g:{state:'pre',date:at,away:{abbr:'DAL'},home:{abbr:'PHI'}}});
  assert.match(card('nba','2027-04-02T23:00:00Z'),/<small>\d+–\d+<\/small>/,'last season’s own game keeps its record');
  assert.doesNotMatch(card('nba','2027-10-21T23:00:00Z'),/\d–\d/,'a new season starts without one');
  assert.match(card('nfl','2027-09-20T00:15:00Z'),/<small>\d–\d<\/small>/);
});

test('one league block never holds two seasons',()=>{
  const s=JSON.parse(fs.readFileSync(file('../data/draftkings-evidence.json'),'utf8'));
  assert.deepEqual(C.validate(s),[]);
  const g=C.games(s,'nba')[0];
  s.leagues.nba.games.push({...g,id:'next',start:String(Number(g.start.slice(0,4))+1)+g.start.slice(4)});
  assert.deepEqual(C.validate(s),['Two seasons in nba']);
  assert.deepEqual(C.validate(s,['nfl']),[],'the other league is still fine');
});
