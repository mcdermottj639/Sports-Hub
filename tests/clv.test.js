'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../performance-core.js');
const pick=(x={})=>({id:'1',event_id:'401',sport:'nfl',market:'spread',model_version:'nfl-football-v1',provider:'DraftKings',starts_at:'2026-11-01T18:00:00Z',captured_at:'2026-10-27T04:00:00Z',result:'win',selection:'CHI +3',selection_home:false,line:-3,price:-110,...x});
const q=(market,line,minutes=6)=>({[market]:{market,line,provider_name:'DraftKings',observed_at:new Date(Date.parse('2026-11-01T18:00:00Z')-minutes*60000).toISOString()}});

test('spread CLV is from the bettor\'s seat for away and home picks',()=>{
 // away +3 saved, close moved to home -2.5 (line -2.5) → away now +2.5 → we got +0.5 better
 let v=C.closingValue(pick(),q('spread',-2.5));
 assert.equal(v.status,'ok');assert.equal(v.points,0.5);assert.equal(v.pickLine,3);assert.equal(v.closeLine,2.5);assert.equal(v.minutesBefore,6);assert.equal(v.stale,false);
 // home -3 saved, close -3.5 → got the better number by 0.5
 v=C.closingValue(pick({selection:'SEA -3',selection_home:true}),q('spread',-3.5));assert.equal(v.points,0.5);
 // home -3 saved, close -2.5 → worse by 0.5
 v=C.closingValue(pick({selection:'SEA -3',selection_home:true}),q('spread',-2.5));assert.equal(v.points,-0.5);
});
test('total CLV: over wants a lower number, under a higher one',()=>{
 assert.equal(C.closingValue(pick({market:'total',selection:'OVER 44.5',selection_home:null,line:44.5}),q('total',45.5)).points,1);
 assert.equal(C.closingValue(pick({market:'total',selection:'UNDER 46.5',selection_home:null,line:46.5}),q('total',45.5)).points,1);
 assert.equal(C.closingValue(pick({market:'total',selection:'UNDER 46.5',selection_home:null,line:46.5}),q('total',47)).points,-0.5);
});
test('unavailable when no quote, wrong market, or moneyline; stale flag past 60 minutes',()=>{
 assert.equal(C.closingValue(pick(),null).status,'unavailable');
 assert.equal(C.closingValue(pick(),q('total',45)).status,'unavailable');
 assert.equal(C.closingValue(pick({market:'moneyline'}),q('spread',-3)).status,'unavailable');
 assert.equal(C.closingValue(pick({market:'props'}),q('spread',-3)),null);
 assert.equal(C.closingValue(pick({selection_home:undefined}),q('spread',-3)).status,'unavailable');
 assert.equal(C.closingValue(pick(),q('spread',-3,90)).stale,true);
});
test('clvSummary groups settled picks by market, counts beats and unread',()=>{
 const rows=[pick(),pick({id:'2',event_id:'402',selection_home:true,selection:'X -3'}),pick({id:'3',event_id:'403',result:'pending'}),pick({id:'4',event_id:'404',market:'total',selection:'OVER 40',selection_home:null,line:40})];
 const quotes={[C.quoteKey(rows[0])]:q('spread',-2.5),[C.quoteKey(rows[1])]:q('spread',-3)};
 const s=C.clvSummary(rows,quotes);
 assert.equal(s.spread.n,2);assert.equal(s.spread.avg,0.25);assert.equal(s.spread.beat,1);assert.equal(s.spread.tied,1);assert.equal(s.spread.worse,0);assert.equal(s.spread.pending,0);
 assert.equal(s.total.n,0);assert.equal(s.total.pending,1);
});
test('lab: NBA spreads and totals are CLV sports (collector quotes NBA since v352)',()=>{
 assert.deepEqual([...C.CLV_SPORTS],['nfl','cfb','nba','cbb']);
 const nba=pick({sport:'nba',model_version:'nba-v1',selection:'BOS -4.5',selection_home:true,line:-4.5});
 assert.equal(C.closingValue(nba,q('spread',-6)).points,1.5);
 const s=C.clvSummary([nba],{[C.quoteKey(nba)]:q('spread',-6)});
 assert.equal(s.spread.n,1);assert.equal(s.spread.beat,1);
});

// Lab (lab/nightly): moneyline closing value in chance points.
const mlq=(home,away,minutes=6)=>({moneyline:{market:'moneyline',home_price:home,away_price:away,provider_name:'DraftKings',observed_at:new Date(Date.parse('2026-11-01T18:00:00Z')-minutes*60000).toISOString()}});
const ml=(x={})=>pick({market:'moneyline',selection:'SEA',selection_home:true,line:null,price:-150,market_probability:0.58,...x});
test('moneyline CLV: fair chance of the picked side, close minus pick',()=>{
 // close -200/+170: home fair = .6667/(.6667+.3704)=.6429 → +6.3 chance pts over .58
 let v=C.closingValue(ml(),mlq(-200,170));
 assert.equal(v.status,'ok');assert.equal(v.unit,'chance');assert.equal(v.points,6.3);assert.equal(v.closePrice,-200);assert.equal(v.minutesBefore,6);
 // away pick: same quote, away fair = .3571; saved .42 → market moved away from the pick
 v=C.closingValue(ml({selection:'CHI',selection_home:false,market_probability:0.42}),mlq(-200,170));
 assert.equal(v.points,-6.3);assert.equal(v.closePrice,170);
});
test('moneyline CLV falls back to the odds the price was filled from, then capture odds',()=>{
 const priced=ml({market_probability:null,snapshot:{pricedOdds:{hML:-150,aML:130},odds:{hML:-300,aML:250}}});
 const v=C.closingValue(priced,mlq(-150,130));assert.equal(v.points,0);
 const cap=ml({market_probability:null,snapshot:{odds:{hML:-150,aML:130}}});
 assert.equal(C.closingValue(cap,mlq(-150,130)).points,0);
});
test('moneyline CLV is unavailable without both closing prices, a pick-time chance or a side',()=>{
 assert.equal(C.closingValue(ml(),mlq(-200,null)).status,'unavailable');
 assert.equal(C.closingValue(ml(),q('spread',-3)).status,'unavailable');
 assert.equal(C.closingValue(ml({market_probability:null,snapshot:{}}),mlq(-200,170)).status,'unavailable');
 assert.equal(C.closingValue(ml({selection_home:null}),mlq(-200,170)).status,'unavailable');
 assert.equal(C.closingValue(ml(),mlq(-200,170,90)).stale,true);
});
test('clvSummary includes moneyline and withholds averages under 30 picks',()=>{
 const few=[ml()],quotes={[C.quoteKey(few[0])]:mlq(-200,170)};
 let s=C.clvSummary(few,quotes);
 assert.equal(s.moneyline.n,1);assert.equal(s.moneyline.shown,false);assert.equal(s.moneyline.beat,1);
 const many=Array.from({length:30},(_,i)=>ml({id:String(i),event_id:'9'+i})),qs={};
 for(const r of many)qs[C.quoteKey(r)]=mlq(-200,170);
 s=C.clvSummary(many,qs);
 assert.equal(s.moneyline.n,30);assert.equal(s.moneyline.shown,true);assert.ok(Math.abs(s.moneyline.avg-6.3)<1e-9);
 assert.equal(s.spread.n,0);assert.equal(s.spread.shown,false);
});
test('lab: college basketball is a CLV sport (quotes saved since 18 Dec 2026)',()=>{
 const cbb=ml({sport:'cbb',model_version:'cbb-v1'});
 assert.equal(C.closingValue(cbb,mlq(-200,170)).status,'ok');
});
