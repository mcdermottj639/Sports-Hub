'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../performance-core.js');
const ml=(i,x={})=>({id:String(i),event_id:'e'+i,sport:'nba',market:'moneyline',model_version:'nba-v1',starts_at:'2026-11-10T00:00:00Z',captured_at:'2026-11-09T00:00:00Z',result:'win',selection:'A',selection_home:true,price:-150,model_probability:0.7,market_probability:0.6,...x});

test('market contest scores model and market on the same games, split by start date',()=>{
 const rows=[ml(1),ml(2,{result:'loss'}),ml(3,{starts_at:'2026-12-05T00:00:00Z'}),
  ml(4,{market:'spread'}),ml(5,{result:'push'}),ml(6,{market_probability:null}),ml(7,{result:'pending'}),ml(8,{model_probability:1})];
 const c=C.marketContest(rows);
 assert.equal(c.before.n,2);assert.equal(c.after.n,1);
 const exp=(-Math.log(0.7)-Math.log(0.3))/2;
 assert.ok(Math.abs(c.before.modelLogLoss-exp)<1e-12);
 assert.ok(Math.abs(c.before.marketLogLoss-(-Math.log(0.6)-Math.log(0.4))/2)<1e-12);
 assert.ok(Math.abs(c.before.modelBrier-(0.09+0.49)/2)<1e-12);
 assert.ok(Math.abs(c.after.marketLogLoss+Math.log(0.6))<1e-12);
});
test('gap buckets use model minus market in points and paper ROI on priced picks only',()=>{
 const rows=[ml(1,{model_probability:0.55,market_probability:0.6}),            // below
  ml(2,{model_probability:0.63,market_probability:0.6,result:'loss'}),          // 0–5
  ml(3,{model_probability:0.66,market_probability:0.6,price:120}),             // 5–10, +1.2u
  ml(4,{model_probability:0.66,market_probability:0.6,price:null}),            // 5–10, unpriced
  ml(5,{model_probability:0.75,market_probability:0.6,result:'loss'})];        // 10+
 const b=Object.fromEntries(C.marketContest(rows).before.buckets.map(x=>[x.key,x]));
 assert.deepEqual([b.below.n,b.g0.n,b.g5.n,b.g10.n],[1,1,2,1]);
 assert.equal(b.g5.priced,1);assert.ok(Math.abs(b.g5.roi-1.2)<1e-12);assert.equal(b.g5.w,2);
 assert.equal(b.g0.roi,-1);assert.equal(b.g10.l,1);
 assert.ok(Math.abs(b.below.roi-100/150)<1e-12);
});
test('empty input gives empty periods and the fixed split',()=>{
 const c=C.marketContest([]);
 assert.equal(c.split,'2026-12-01T00:00:00Z');assert.equal(c.minN,30);
 assert.equal(c.before.n,0);assert.equal(c.after.modelLogLoss,null);assert.equal(c.after.buckets[0].roi,null);
});
