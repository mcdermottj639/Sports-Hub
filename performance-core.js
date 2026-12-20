// Read-only reporting over immutable scheduled predictions. No model fitting.
(function(root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./ai-model-utils.js') : root.SportsHubAI);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SportsHubPerformance = api;
})(globalThis, function(A) {
  'use strict';
  const SPORTS = ['nfl','cfb','mlb','nba','cbb'];
  const MARKETS = ['moneyline','spread','total'];
  const settled = r => ['win','loss','push'].includes(r.result);
  // v340 — Jack: totals drag every sport's headline record down. Headline
  // (overall / per-sport) numbers count winner + spread picks only; totals
  // keep their own record, trends and history. A Market filter of Totals
  // shows totals alone, so this applies only to the all-markets view.
  const HEADLINE_MARKETS = ['moneyline','spread'];
  const headline = (rows, market) => market ? rows : (rows || []).filter(r => r.market !== 'total');
  const gameKey = r => [r.sport,r.event_id,r.starts_at,r.model_version].join('|');
  const key = r => `${gameKey(r)}|${r.market}`;
  function legacy(r) {
    return {s:r.sport,p:r.selection,tr:r.tier,a:r.market==='spread',t:r.market==='total',
      ...(r.result==='push'?{pu:1}:settled(r)?{c:r.result==='win'?1:0}:{}),
      q:{...r.snapshot,v:r.model_version,at:r.captured_at,start:r.starts_at,price:r.price,
        prob:r.model_probability,home:r.selection_home,line:r.line,proj:r.projection,
        finalHome:r.final_home_score,finalAway:r.final_away_score}};
  }
  const qualified = r => A.qualifyingBet(legacy(r));
  function valid(rows) {
    const unique = new Map();
    for (const r of rows || []) {
      if (!r?.event_id || !SPORTS.includes(r.sport) || !MARKETS.includes(r.market)
        || !(Date.parse(r.captured_at)<Date.parse(r.starts_at))) continue;
      const k = key(r), prev = unique.get(k);
      // Copies of one immutable forecast may include a more recent settlement.
      if (!prev || (r.id === prev.id && Date.parse(r.updated_at||r.graded_at||r.captured_at)>Date.parse(prev.updated_at||prev.graded_at||prev.captured_at))
        || (r.id !== prev.id && Date.parse(r.captured_at)<Date.parse(prev.captured_at))) unique.set(k,r);
    }
    return [...unique.values()];
  }
  function select(rows, opts={}) {
    const now=opts.now??Date.now(), days=Number(opts.days)||0;
    return valid(rows).filter(r=>(!opts.sport||opts.sport==='all'||r.sport===opts.sport)
      && (!opts.market||r.market===opts.market)
      && (opts.cohort && opts.cohort!=='current' ? `${r.sport}|${r.model_version}`===opts.cohort : !opts.versionFor || r.model_version===opts.versionFor(r.sport))
      && (!days||Date.parse(r.starts_at)>=now-days*864e5)
      && (!opts.query||`${r.matchup} ${r.selection}`.toLowerCase().includes(opts.query.toLowerCase())));
  }
  function summary(rows) {
    const bets=rows.filter(r=>r.result!=='void');
    const e=A.evaluate(bets.filter(settled).map(legacy));
    return {...e,games:new Set(bets.filter(settled).map(gameKey)).size,
      pending:bets.filter(r=>r.result==='pending').length,unpriced:e.n-e.priced};
  }
  function profit(r) {
    const price=A.american(r.price);
    return !settled(r)||price==null ? null : r.result==='push'?0:r.result==='loss'?-1:price>0?price/100:100/-price;
  }
  const day = r => new Date(r.starts_at).toLocaleDateString('en-CA',{timeZone:'America/New_York'});
  function series(rows) {
    const buckets=new Map();
    rows.filter(settled).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)).forEach(r=>{
      const p=profit(r);if(p==null)return;
      const d=day(r),v=buckets.get(d)||{date:d,units:0,n:0};v.units+=p;v.n++;buckets.set(d,v);
    });
    let units=0,n=0;
    return [...buckets.values()].map(d=>({...d,dailyUnits:d.units,units:units+=d.units,n:n+=d.n}));
  }
  function weekly(rows) {
    const groups=new Map();
    for(const r of rows.filter(settled)) {
      // NFL reporting runs Tuesday–Monday so MNF stays with its weekend.
      // Convert kickoff to an Eastern calendar date before doing day arithmetic.
      const date=new Date(`${day(r)}T12:00:00Z`),startDay=r.sport==='nfl'?2:1;
      date.setUTCDate(date.getUTCDate()-(date.getUTCDay()-startDay+7)%7);
      const k=date.toISOString().slice(0,10);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);
    }
    return [...groups].sort(([a],[b])=>b.localeCompare(a)).map(([date,rs])=>{
      const end=new Date(`${date}T12:00:00Z`);end.setUTCDate(end.getUTCDate()+6);
      return {date,endDate:end.toISOString().slice(0,10),...summary(rs)};
    });
  }
  // Baselines use both sides of the very same saved quote as the model bet.
  // No reverse-engineered odds, refreshed lines, or convenient extra games.
  function benchmarkRow(r, strategy) {
    if(!settled(r)||A.american(r.price)==null)return null;
    const h=A.number(r.final_home_score),a=A.number(r.final_away_score);
    if(h==null||a==null)return null;
    const snap=r.snapshot||{}, enriched=Date.parse(snap.priceCapturedAt)<Date.parse(r.starts_at);
    const candidates=[snap.odds,...(enriched?[snap.pricedOdds]:[])].filter(Boolean);
    for(const o of candidates) {
      let target, ownPrice, price, outcome;
      if(r.market==='total') {
        if(!['over','under'].includes(strategy)||A.number(r.line)==null||A.number(o.ou)!==A.number(r.line))continue;
        ownPrice=/^OVER\b/i.test(r.selection)?o.overPrice:o.underPrice;
        target=strategy==='over';price=target?o.overPrice:o.underPrice;
        outcome=h+a-Number(r.line);
      } else {
        if(!['home','favorite'].includes(strategy)||typeof r.selection_home!=='boolean')continue;
        if(r.market==='spread') {
          if(A.number(r.line)==null||A.number(o.spread)!==A.number(r.line))continue;
          if(strategy==='favorite'&&Number(r.line)===0)continue;
          target=strategy==='home'||Number(r.line)<0;
          ownPrice=r.selection_home?o.hSpreadPrice:o.aSpreadPrice;
          price=target?o.hSpreadPrice:o.aSpreadPrice;outcome=h-a+Number(r.line);
        } else {
          const hp=A.implied(o.hML),ap=A.implied(o.aML);
          if(strategy==='favorite'&&(hp==null||ap==null||hp===ap))continue;
          target=strategy==='home'||hp>ap;ownPrice=r.selection_home?o.hML:o.aML;
          price=target?o.hML:o.aML;outcome=h-a;
          if(outcome===0)continue; // moneyline tie settlement varies by sport/book
        }
      }
      if(A.american(ownPrice)!==A.american(r.price)||A.american(price)==null)continue;
      // Require both original side prices even when the selections coincide.
      const other=r.market==='total'?(/^OVER\b/i.test(r.selection)?o.underPrice:o.overPrice)
        :r.market==='spread'?(r.selection_home?o.aSpreadPrice:o.hSpreadPrice):(r.selection_home?o.aML:o.hML);
      if(A.american(other)==null)continue;
      return {...r,price,result:outcome===0?'push':(outcome>0)===target?'win':'loss',model_probability:null,snapshot:{...snap,probability:null}};
    }
    return null;
  }
  function benchmarks(rows,market) {
    return (market==='total'?['over','under']:['home','favorite']).map(strategy=>{
      const pairs=rows.filter(r=>r.market===market).map(r=>({model:r,base:benchmarkRow(r,strategy)})).filter(p=>p.base);
      return {strategy,n:pairs.length,model:summary(pairs.map(p=>p.model)),baseline:summary(pairs.map(p=>p.base))};
    });
  }
  function splits(rows,dimension) {
    const groups=new Map();
    for(const r of rows) {
      let label;
      if(dimension==='side')label=r.market==='total'?(/^OVER\b/i.test(r.selection)?'Over':'Under')
        :typeof r.selection_home==='boolean'?(r.snapshot?.neutral?'Neutral venue':r.selection_home?'Home':'Away'):'Side unavailable';
      if(dimension==='favorite') {
        if(r.market==='total')continue;
        const o=r.snapshot?.odds||{};
        if(r.market==='spread') {const line=A.number(r.line);label=line==null?'Unknown':line===0?'Pick’em':(line<0)===r.selection_home?'Favorite':'Underdog';}
        else {const h=A.implied(o.hML),a=A.implied(o.aML);label=h==null||a==null||typeof r.selection_home!=='boolean'?'Unknown':h===a?'Pick’em':(h>a)===r.selection_home?'Favorite':'Underdog';}
      }
      if(dimension==='edge') {
        const proj=A.number(r.projection),line=A.number(r.line),mp=A.number(r.model_probability),bp=A.number(r.market_probability);
        const gap=r.market==='moneyline'?(mp==null||bp==null?null:100*(mp-bp)):proj==null||line==null?null:Math.abs(r.market==='spread'?proj+line:proj-line);
        const unit=r.market==='moneyline'?'pp':'points';
        label=gap==null?'Gap unavailable':gap<2?`Under 2 ${unit}`:gap<5?`2–5 ${unit}`:`5+ ${unit}`;
      }
      if(!groups.has(label))groups.set(label,[]);groups.get(label).push(r);
    }
    return [...groups].map(([label,rs])=>({label,...summary(rs)}));
  }
  function calibration(rows) {
    const buckets=new Map();
    for(const r of rows.filter(settled)) {
      if(r.result==='push')continue;
      const v=A.evaluate([legacy(r)]);if(!v.probabilityN)continue;
      const low=Math.min(90,Math.floor(Number(r.model_probability)*10)*10);
      const k=`${low}–${low+10}%`,g=buckets.get(k)||{label:k,low,n:0,w:0,sum:0};
      g.n++;g.w+=r.result==='win'?1:0;g.sum+=Number(r.model_probability);buckets.set(k,g);
    }
    return [...buckets.values()].sort((a,b)=>a.low-b.low).map(g=>({...g,expected:g.sum/g.n,actual:g.w/g.n}));
  }
  function forecastErrors(rows) {
    const games=new Map();
    rows.filter(r=>r.result!=='void').forEach(r=>{
      const k=gameKey(r);if(!games.has(k)||r.market==='moneyline')games.set(k,r);
    });
    return ['margin','total'].map(metric=>{
      const errors=[...games.values()].flatMap(r=>{
        const p=A.number(r.snapshot?.forecast?.[metric]),h=A.number(r.final_home_score),a=A.number(r.final_away_score);
        return p==null||h==null||a==null?[]:[p-(metric==='margin'?h-a:h+a)];
      });
      return {metric,n:errors.length,mae:errors.length?errors.reduce((a,b)=>a+Math.abs(b),0)/errors.length:null,
        bias:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null};
    });
  }
  // Underdog flips: the model's moneyline pick is priced at plus money by the
  // book (the book's underdog) while the model's own saved probability makes
  // that same side the favorite. Example: book +140, model 60% (fair −150).
  // Read-only over saved picks; the price is the immutable pregame price.
  function fairAmerican(prob) {
    const p=A.number(prob);
    if(p==null||p<=0||p>=1)return null;
    return p>=.5?-100*p/(1-p):100*(1-p)/p;
  }
  const isFlip = r => r?.market==='moneyline' && A.american(r.price)>0 && (A.number(r.model_probability)??0)>.5;
  const FLIP_STRENGTH = [
    ['lean','Lean · −101 to −124'],
    ['solid','Solid · −125 to −149'],
    ['strong','Strong · −150+'],
  ];
  // Bucket edges are the implied probabilities of −125 (.5556) and −150 (.6).
  function flipStrength(r) {
    const p=A.number(r.model_probability);
    return p==null?null:p>=.6-1e-9?'strong':p>=125/225-1e-9?'solid':'lean';
  }
  function flips(rows, now = Date.now()) {
    const all=(rows||[]).filter(isFlip), bets=all.filter(r=>r.result!=='void');
    const group=(key,labels)=>labels.map(([k,label])=>({key:k,label,...summary(bets.filter(r=>key(r)===k))})).filter(g=>g.n||g.pending);
    const upcoming=bets.filter(r=>r.result==='pending'&&Date.parse(r.starts_at)>now).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
    const latest=bets.filter(settled).sort((a,b)=>Date.parse(b.starts_at)-Date.parse(a.starts_at));
    return {rows:all,summary:summary(bets),
      bySport:group(r=>r.sport,SPORTS.map(s=>[s,s.toUpperCase()])),
      byStrength:group(flipStrength,FLIP_STRENGTH),
      upcoming,latest};
  }

  // v345 — closing-line value against the LAST PREGAME QUOTE the odds
  // collector saved for the same event, market and book (DraftKings), read
  // from betting_quote_snapshots. BETTING_SIGNALS.md: "last observed is not
  // certified closing", so every number here is labelled as the last quote
  // and carries how many minutes before kickoff it was seen. Spread lines
  // are home-oriented on both sides of the join; totals are the number.
  // Points are from the bettor's seat: positive = the pick got a better
  // number than the market closed at. Moneyline is price-based and not
  // measured here.
  const CLV_MARKETS = ['spread','total'];
  // Lab (lab/nightly): moneyline is measured too, in chance points. Pick side's
  // no-vig chance at the saved price vs at the last pregame quote; positive =
  // the market moved toward the pick after it was saved.
  const CLV_ALL = ['moneyline','spread','total'];
  const CLV_MIN_N = 30; // averages under this many picks are not shown yet
  // Sports whose last pregame quotes the odds collector saves (NBA since v352, CBB since 18 Dec 2026; lab/nightly).
  const CLV_SPORTS = ['nfl','cfb','nba','cbb'];
  const CLV_LATE_MIN = 60; // quotes older than this before kickoff are flagged
  const quoteKey = r => `${r.sport}|${r.event_id}|${r.provider||''}`;
  function fairSide(home, hML, aML) {
    const h=A.implied(A.number(hML)), a=A.implied(A.number(aML));
    if(!(h>0)||!(a>0))return null;
    return (home?h:a)/(h+a);
  }
  // Pick-time fair chance of the picked side: the saved market_probability,
  // else the odds the saved price was filled from, else the capture odds.
  function pickFair(r) {
    const mp=A.number(r.market_probability);
    if(mp!=null&&mp>0&&mp<1)return mp;
    for(const o of [r.snapshot?.pricedOdds,r.snapshot?.odds]){ const p=o?fairSide(r.selection_home,o.hML,o.aML):null; if(p!=null)return p; }
    return null;
  }
  function closingValue(r, quote) {
    if(!r||!CLV_ALL.includes(r.market))return null;
    const q=quote?.[r.market];
    if(!q)return {status:'unavailable'};
    const start=Date.parse(r.starts_at), seen=Date.parse(q.observed_at);
    const minutesBefore=Number.isFinite(start)&&Number.isFinite(seen)?Math.round((start-seen)/60000):null;
    const tail={minutesBefore,stale:minutesBefore!=null&&minutesBefore>CLV_LATE_MIN,provider:q.provider_name||r.provider||null};
    if(r.market==='moneyline'){
      if(typeof r.selection_home!=='boolean')return {status:'unavailable'};
      const pickProb=pickFair(r), closeProb=fairSide(r.selection_home,q.home_price,q.away_price);
      if(pickProb==null||closeProb==null)return {status:'unavailable'};
      return {status:'ok',unit:'chance',points:Math.round((closeProb-pickProb)*1000)/10,pickProb,closeProb,
        closePrice:A.number(r.selection_home?q.home_price:q.away_price),...tail};
    }
    const pick=A.number(r.line), close=A.number(q.line);
    if(pick==null||close==null)return {status:'unavailable'};
    let points, pickSel, closeSel;
    if(r.market==='spread'){
      if(typeof r.selection_home!=='boolean')return {status:'unavailable'};
      pickSel=r.selection_home?pick:-pick; closeSel=r.selection_home?close:-close;
      points=pickSel-closeSel;
    } else {
      const over=/^over/i.test(String(r.selection||''));
      if(!over&&!/^under/i.test(String(r.selection||'')))return {status:'unavailable'};
      pickSel=pick; closeSel=close;
      points=over?close-pick:pick-close;
    }
    return {status:'ok',unit:'points',points,pickLine:pickSel,closeLine:closeSel,...tail};
  }
  function clvSummary(rows, quotes) {
    const out={};
    for(const m of CLV_ALL){
      const vals=[];
      for(const r of rows||[]){
        if(r.market!==m||!settled(r))continue;
        const v=closingValue(r,quotes?.[quoteKey(r)]);
        if(v?.status==='ok')vals.push(v);
      }
      const n=vals.length, sum=vals.reduce((t,v)=>t+v.points,0);
      out[m]={n,shown:n>=CLV_MIN_N,avg:n?sum/n:null,beat:vals.filter(v=>v.points>0).length,tied:vals.filter(v=>v.points===0).length,
        worse:vals.filter(v=>v.points<0).length,stale:vals.filter(v=>v.stale).length,
        pending:(rows||[]).filter(r=>r.market===m&&settled(r)).length-n};
    }
    return out;
  }
  // Lab (lab/nightly): moneyline model vs the no-vig market on the same games,
  // split at a date fixed in LAB-PLAN.md before any result was read. Measurement only.
  const CONTEST_SPLIT = '2026-12-01T00:00:00Z';
  const CONTEST_MIN_N = 30;
  const GAP_BUCKETS = [
    {key:'below',label:'Below market',lo:-Infinity,hi:0},
    {key:'g0',label:'0–5 pts above',lo:0,hi:5},
    {key:'g5',label:'5–10 pts above',lo:5,hi:10},
    {key:'g10',label:'10+ pts above',lo:10,hi:Infinity}];
  const logLoss=(p,y)=>{const q=Math.min(Math.max(p,1e-6),1-1e-6);return -(y*Math.log(q)+(1-y)*Math.log(1-q));};
  function marketContest(rows, split = CONTEST_SPLIT) {
    const cut=Date.parse(split);
    const blank=()=>({n:0,modelLogLoss:null,marketLogLoss:null,modelBrier:null,marketBrier:null,
      _ml:0,_kl:0,_mb:0,_kb:0,buckets:GAP_BUCKETS.map(b=>({key:b.key,label:b.label,n:0,w:0,l:0,priced:0,units:0,roi:null}))});
    const out={split,minN:CONTEST_MIN_N,before:blank(),after:blank()};
    for(const r of rows||[]){
      if(r.market!=='moneyline'||(r.result!=='win'&&r.result!=='loss'))continue;
      const pm=A.number(r.model_probability),pk=A.number(r.market_probability),start=Date.parse(r.starts_at);
      if(pm==null||pk==null||!(pm>0&&pm<1)||!(pk>0&&pk<1)||!Number.isFinite(start))continue;
      const g=start<cut?out.before:out.after,y=r.result==='win'?1:0;
      g.n++;g._ml+=logLoss(pm,y);g._kl+=logLoss(pk,y);g._mb+=(pm-y)**2;g._kb+=(pk-y)**2;
      const gap=(pm-pk)*100,i=GAP_BUCKETS.findIndex(b=>gap>=b.lo&&gap<b.hi),b=g.buckets[i];
      b.n++;y?b.w++:b.l++;
      const u=profit(r);if(u!=null){b.priced++;b.units+=u;}
    }
    for(const g of [out.before,out.after]){
      if(g.n){g.modelLogLoss=g._ml/g.n;g.marketLogLoss=g._kl/g.n;g.modelBrier=g._mb/g.n;g.marketBrier=g._kb/g.n;}
      delete g._ml;delete g._kl;delete g._mb;delete g._kb;
      for(const b of g.buckets)b.roi=b.priced?b.units/b.priced:null;
    }
    return out;
  }
  function games(rows, now = Date.now()) {
    const groups=new Map();for(const r of rows){const k=gameKey(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
    return [...groups.values()].sort((a,b)=>{
        const at=Date.parse(a[0].starts_at),bt=Date.parse(b[0].starts_at);
        const af=at>now,bf=bt>now;
        return Number(af)-Number(bf)||(af?at-bt:bt-at);
      })
      .map(rs=>rs.sort((a,b)=>MARKETS.indexOf(a.market)-MARKETS.indexOf(b.market)));
  }
  return Object.freeze({SPORTS,MARKETS,HEADLINE_MARKETS,headline,legacy,valid,select,qualified,settled,summary,profit,series,weekly,benchmarks,splits,calibration,forecastErrors,games,fairAmerican,isFlip,flipStrength,flips,CLV_MARKETS,CLV_ALL,CLV_MIN_N,CLV_SPORTS,CLV_LATE_MIN,quoteKey,closingValue,clvSummary,CONTEST_SPLIT,CONTEST_MIN_N,GAP_BUCKETS,marketContest});
});
