import test from 'node:test';
import assert from 'node:assert/strict';
import {prepare, forecast, run} from './compare.mjs';

const us=s=>Date.parse(s)*1000;
const cutoff='2026-12-18T13:00:00.000Z', freeze='2026-12-16T14:00:00.000Z';
function game(i,day='2026-12-16'){
  const t=us(day+'T23:00:00Z');
  return [String(i),'game'+i,day,'AAA @ BBB',t,t-36e9,t-36e9+1000,true,0.7,false,
    'scheduled-nba-v1',false,false,'win',101,99,t+9e9,t+9e9];
}
const prep=rows=>prepare(rows,us(cutoff)).games;
const base=1/(1+10**(-65/400));
test('away probability is complemented once and paired with the same final',()=>{
  const a=game(1); a[7]=false; a[13]='loss';
  const r=run([a],cutoff);
  assert.equal(r.holdout.live,0.49);
  assert.equal(r.holdout.elo,Number(((1-base)**2).toFixed(8)));
  assert.equal(r.holdout.ci95,null);
});
test('never join by matchup across dates, duplicate pagination and ambiguous IDs fail',()=>{
  const a=game(1), b=game(2,'2026-12-17');
  assert.equal(run([b,a],cutoff).holdout.n,2);
  assert.throws(()=>prep([a,a]),/row id/);
  b[1]=a[1];assert.throws(()=>prep([a,b]),/Duplicate/);
});
test('capture and database insert must precede tip, calendar is Eastern',()=>{
  const a=game(1);a[6]=a[4];assert.equal(prep([a]).length,0);
  a[5]=a[6]=a[4]+1;assert.equal(prep([a]).length,0);
  const b=game(2);b[4]=us('2026-12-17T00:00Z');assert.equal(prep([b]).length,1);
  b[2]='2026-12-17';assert.equal(prep([b]).length,0);
});
test('sample, wrong engine, research and malformed inputs cannot enter',()=>{
  for(const [i,v] of [[12,true],[10,'wrong'],[11,true],[7,null],[8,null],[8,1.2],[9,null],[3,'BBB @ BBB']]){
    const a=game(1);a[i]=v;assert.equal(prep([a]).length,0);
  }
});
test('no same-day, late, missing, future, or equal-time grades in training',()=>{
  const a=game(1,'2026-12-15'), b=game(2);
  function p(){const g=prep([b,a]);return forecast(g.find(x=>x.id==='2'),g);}
  assert.ok(p()>base);
  a[17]=b[5];assert.equal(p(),base);
  a[17]=b[5]+1;assert.equal(p(),base);
  a[17]=null;assert.equal(p(),base);
  a[16]=a[17]=b[5]+1;assert.equal(p(),base);
  const other=game(3);other[4]-=20e9;other[16]=other[17]=other[4]+8e9;
  b[5]=b[6]=b[4]-1e9;
  const gs=prep([other,b]);assert.equal(forecast(gs[1],gs),base);
});
test('invalid and incomplete outcomes never score or train',()=>{
  for(const [i,v] of [[13,'pending'],[13,'void'],[14,99],[15,110],[14,null],[16,null],[16,1],[17,us('2027-01-01')]]){
    const a=game(1);a[i]=v;
    assert.equal(run([a],cutoff).holdout.n,0);
    const gs=prep([a,game(2,'2026-12-17')]);assert.equal(forecast(gs[1],gs),base);
  }
});
test('neutral, warmup, history and forward holdout are distinct',()=>{
  const a=game(1,'2026-11-15'), b=game(2,'2026-11-16'), c=game(3);a[9]=true;
  assert.equal(forecast(prep([a])[0],[]),0.5);
  const r=run([a,b,c],cutoff);assert.equal(r.historical.n,1);assert.equal(r.holdout.n,1);
  assert.equal(r.precommittedSubset.n,0);
});
test('pregame commitments ignore final fields, detect changed forecasts, cannot be backfilled',()=>{
  const a=game(1), b=game(2,'2026-12-17');
  const early=run([a,b],freeze);
  assert.equal(early.locks[0].n,1);assert.equal(early.holdout.n,0);
  const pending=a.slice();pending.splice(13,5,'pending',null,null,null,a[6]);
  assert.deepEqual(run([pending],freeze).locks,early.locks);
  assert.equal(run([a,b],cutoff,early.locks).precommittedSubset.n,1);
  a[8]=0.65;
  assert.throws(()=>run([a,b],cutoff,early.locks),/commitment/);
  assert.throws(()=>run([a],freeze,early.locks),/commitment/);
});
test('ordered replay and day bootstrap give deterministic paired results',()=>{
  const rows=[game(1),game(2,'2026-12-17'),game(3,'2026-12-17')];
  const r=run(rows,cutoff);
  assert.deepEqual(r,run(rows.reverse(),cutoff));
  assert.equal(r.holdout.slates,2);assert.equal(r.holdout.n,3);
  assert.equal(r.holdout.live,0.09);assert.ok(r.holdout.ci95.length===2);
  assert.ok(Math.abs(r.holdout.delta-(r.holdout.elo-r.holdout.live))<1e-7);
});
