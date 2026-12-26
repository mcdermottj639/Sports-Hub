// Sports Hub · live Today. The desk owns preferences, feeds, official versions and routing.
(function(root){
  'use strict';
  const $=s=>document.querySelector(s), C=root.SportsHubDeskCore, E=root.SportsHubEvidenceCore;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const svg=(d,cl='')=>`<svg class="hic ${cl}" aria-hidden="true" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  const arrow=svg('M9 5l7 7-7 7','chev'),swap=svg('M3 8h18l-5-5M21 16H3l5 5');
  // Three formatters, made once. Making one for every time on the score strip was over half the work of drawing the top.
  const clock=o=>{
    const f=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',...o});
    return d=>{const t=new Date(d);return isNaN(t)?'Invalid Date':f.format(t).replace(':00 ',' ');};
  };
  const when=clock({hour:'numeric',minute:'2-digit'}), day=clock({month:'short',day:'numeric'}), wd=clock({weekday:'short'});
  const stamp=d=>d?day(d)+' · '+when(d)+' ET':'Time unavailable';
  const pct=n=>n==null?'—':(100*n).toFixed(1)+'%';
  const signed=n=>(n>0?'+':'')+n.toFixed(1).replace('-','−');
  const num=n=>n!=null&&n!==''&&Number.isFinite(+n)?+n:null;
  const btn=(html,act,cls='',label='')=>`<button type="button" class="${cls}" data-hub="${esc(act)}" ${label?'aria-label="'+esc(label)+'"':''}>${html}</button>`;
  const book=()=>document.documentElement.dataset.duoPose==='book';
  const wide=()=>book()||(!document.documentElement.dataset.duoPose&&innerWidth>=650);
  const key=x=>C.key(x.sport,x.g.id);
  const club=(t)=>t.abbr||t.name||'—';
  const matchup=x=>club(x.g.away)+' @ '+club(x.g.home);
  const drawLogo=(s,t,n=32)=>{
    let a=String(t.abbr||'').toLowerCase();
    let url=/^https:\/\/(a|a[0-9]+)\.espncdn\.com\//i.test(t.logo||'')?t.logo:
      ['nfl','nba','mlb'].includes(s)&&/^[a-z0-9]{2,5}$/.test(a)?'https://a.espncdn.com/i/teamlogos/'+s+'/500/'+a+'.png':'';
    return url?`<img alt="" data-team-logo class="crest" width="${n}" height="${n}" src="${esc(url)}">`:'';
  };
  let slateMode=false,slatePanel="";
  let data, items=[],heroGame,selected='',tab='overview',reverse=false,request=0,scheduled=false,snapshot=null;
  let unmount,showReplay=false,busy=false,sources=false;
  // The desk can still be on the preceding cache revision during an update.
  const manualOnly=x=>root.SportsHubDesk?.manualSpotlight?.(x.sport,x.g)
    ?? (x.sport==='nfl'&&[x.g.away,x.g.home].some(t=>t?.abbr==='PHI'));
  const left=$('#hub-today'),right=$('#hub-detail'),sheet=$('#hub-sheet'),home=$('#home');
  if(!left||!right||!sheet||!home)return;
  const theme=$('#hub-theme');
  function appearance(dark){
    document.documentElement.dataset.hubTheme=dark?'dark':'light';
    theme.setAttribute('aria-pressed',String(dark));
    document.querySelectorAll('.hubGameTape').forEach(el=>el.dataset.theme=dark?'dark':'light');
    document.querySelector('meta[name="theme-color"]').content=dark?'#061327':'#093b9d';
  }
  try{appearance(localStorage.getItem('sportshub:appearance')==='dark');}catch{appearance(false);}
  theme.addEventListener('click',()=>{
    const dark=document.documentElement.dataset.hubTheme!=='dark';
    appearance(dark);
    try{localStorage.setItem('sportshub:appearance',dark?'dark':'light');}catch{}
  });
  function scoreList(){
    // Use the active selection even when storage is disabled.
    const f=root.SportsHubTicker?.getFilter?.()||{};
    const off=new Set(Array.isArray(f.off)?f.off:[]);
    const list=data.items.filter(x=>!off.has(x.sport)&&(x.sport!=="cbb"||root.SportsHubCBB.coverage(x.g).included));
    const fallback=[];
    const now=Date.now();
    for(const g of root.HubRanks?.games?.()||[]){
      if(off.has(g.s)||!['nfl','nba'].includes(g.s)||!['Upcoming','Final'].includes(g.status))continue;
      const dt=Date.parse(g.start)-now;
      if(g.status==='Upcoming'?!(dt>0&&dt<8*86400000):!(dt<=0&&dt>-2*86400000))continue;
      if(list.some(x=>x.sport===g.s&&String(x.g.id)===String(g.id)))continue;
      if(!data.agendaErrors.includes(g.s.toUpperCase())&&data.agendaLoaded&&g.s==='nba'&&dt>86400000)continue;
      fallback.push({sport:g.s,asOf:g.observedAt||snapshot?.capturedAt,g:{...g,date:g.start,state:g.status==='Final'?'post':'pre'}});
    }
    const out=C.agenda([...list,...fallback],data.watch);
    const eligible=out.filter(x=>!f.liveOnly||(x.g.state==='in'&&!savedScore(x)));
    // Keep the user's ticker order independent of the featured game.
    const strip=eligible.slice().sort((a,b)=>{
      const rank=x=>x.g.state==='in'?0:x.pinned?1:x.g.state==='post'&&now-Date.parse(x.g.date)<12*3600000?2:x.g.state==='pre'?3:4;
      return rank(a)-rank(b);
    });
    const automatic=eligible.filter(x=>!manualOnly(x)&&!root.SportsHubKnownTeams?.waiting(x.g));
    let live,next,final;
    for(const x of automatic){
      const time=Date.parse(x.g.date);
      if(x.g.state==='in'&&!savedScore(x)){live=x;break;}
      if(x.g.state==='pre'&&time>now&&(!next||time<Date.parse(next.g.date)))next=x;
      if(x.g.state==='post'&&time<=now&&(!final||time>Date.parse(final.g.date)))final=x;
    }
    const lead=live||next||final||automatic[0];
    return {out,lead,eligible,liveOnly:f.liveOnly,strip:f.hide?.includes?.('scores')?[]:strip};
  }
  function savedScore(x){return x.asOf||x.savedScore||x.g?.__stale||root.navigator?.onLine===false;}
  function ticker(slate){
    if(!slate.length)return '';
    return `<div class="hubStrip" role="group" aria-label="Scoreboard, swipe for more">${slate.map(x=>{
      const {sport:s,g}=x,soon=g.state==='pre',live=g.state==='in';
      const overdue=soon&&Date.parse(g.date)<Date.now();
      const stale=savedScore(x);
      const status=soon?(overdue?'Check status':wd(g.date)+' '+when(g.date)+' ET'):live?(g.statusText||'In progress'):'Final';
      return btn(`<span class="hubStatus ${live&&!stale?'clock':''}">${live&&!stale?'<i></i>':''}<span>${esc(status)}</span><em>${esc(s.toUpperCase())}${stale?' · Saved':''}</em></span>${['away','home'].map((k,i)=>`<span class="hubRow ${!soon&&g[k].score<g[i?'away':'home'].score?'loser':''}">${drawLogo(s,g[k],24)}<span>${esc(club(g[k]))}</span><strong>${soon?'':esc(g[k].score??'—')}</strong>${soon&&i&&g.tv?'<small>'+esc(String(g.tv).toUpperCase())+'</small>':''}</span>`).join('')}`,'select:'+key(x),key(x)===selected&&!showReplay?'active':'');
    }).join('')}</div>`;
  }
  const save=x=>btn(svg('M6 3H18V21L12 17L6 21Z'),'save:'+key(x),'ik'+(x.pinned?' active':''),(x.pinned?'Remove ':'Save ')+matchup(x));
  function slateView(slate){
    const list=slate.eligible;
    const groups=new Map();
    const counts={Live:0,Upcoming:0,Final:0,Saved:0,Unconfirmed:0};
    for(const x of list){
      if(!groups.has(x.sport))groups.set(x.sport,[]);
      groups.get(x.sport).push(x);
      counts[savedScore(x)?'Saved':x.g.state==='in'?'Live':x.g.state==='post'?'Final':
        x.g.state==='pre'&&Date.parse(x.g.date)>Date.now()?'Upcoming':'Unconfirmed']++;
    }
    const totals=Object.entries(counts).filter(([,n])=>n).map(([label,n])=>`<span><b>${n}</b>${label}</span>`).join('');
    const leagues=Array.from(groups,([sport,games])=>{
      const name=sport==='cfb'?'CFB Top 25':sport.toUpperCase();
      const options=games.map(x=>{
        const status=savedScore(x)?'Saved':x.g.state==='in'?'Live':x.g.state==='post'?'Final':
          x.g.state==='pre'&&Date.parse(x.g.date)>Date.now()?stamp(x.g.date):'Check status';
        return `<option value="${esc(key(x))}">${esc(matchup(x)+' · '+status)}</option>`;
      }).join('');
      return `<div class="hubLeague"><strong>${esc(name)}</strong>
        <select data-hub="pick-${esc(sport)}" aria-label="Choose ${esc(name)} game"><option value="">${games.length} ${games.length===1?'game':'games'}</option>${options}</select>
        ${btn('Records '+arrow,'league-record:'+key(games[0]),'hubRecords',name+' records')}</div>`;
    }).join('');
    return `<section class="hubSlate" aria-label="Scoreboard overview"><header><small>SPORTS HUB · TODAY</small>
      <h2>Scoreboard</h2><div class="hubTotals">${totals}</div></header>
      <div class="hubSlateNav"><strong>Choose a game</strong>${slate.lead?btn('Auto '+arrow,'auto','link','Auto · Follow the scoreboard'):btn('All records '+arrow,'records','link')}</div>
      ${leagues}</section>`;
  }
  function focusBar(x){
    const league=x.sport.toUpperCase();
    const mode=(action,title,label,on)=>`<button type="button" data-hub="${action}" aria-pressed="${on}" aria-label="${esc(label)}">${title}</button>`;
    const state=savedScore(x)?'Saved':x.g.state==='in'?'Live now':x.g.state==='post'?'Final':
      Date.parse(x.g.date)>Date.now()?(busy?'Scheduled':'Up next'):'Check status';
    const records=root.HubModels&&['nfl','nba','mlb','cfb','cbb'].includes(x.sport)
      ?btn(esc(league)+' records '+arrow,'league-record','hubRecords',league+' records · Open Models for this league'):'';
    return `<div class="hubFocusBar">
      <div role="group" aria-label="Featured matchup">
        ${mode('auto','Auto','Auto · Follow the scoreboard',!busy)}
        ${mode('slate','Slate','Slate · Browse games and league records',false)}
        ${mode('hold','Hold','Hold '+matchup(x)+' on Today',busy)}
      </div>
      <span class="hubFocusStatus" role="status">${state}</span>
      ${records}
    </div>`;
  }
  function photo(x){
    const eagles=busy&&manualOnly(x),g=x.g;
    let title=matchup(x),story=stamp(g.date)+(g.tv?' · '+g.tv:''),label=x.sport.toUpperCase()+' / '+(g.state==='post'?'FINAL':g.state==='in'?'SCOREBOARD':'GAME PREVIEW');
    if(eagles){
      const opp=g.home.abbr==='PHI'?g.away:g.home;
      const rush=root.HubRanks?.stats('nfl','PHI')?.[3],def=root.HubRanks?.stats('nfl',opp.abbr)?.[7];
      label='EAGLES  /  '+day(g.date).toUpperCase();
      if(g.state==='pre'){
        title='Can Philly run on '+(opp.name?.replace(/\s+\S+$/,'')||club(opp))+'?';
        if(opp.abbr==='SEA')title='Can Philly run on Seattle?';
        if(title.length>33)title='Can Philly run on '+club(opp)+'?';
        if(rush?.value!=null&&def?.value!=null&&!root.HubRanks.lastSeason?.('nfl',g.date))story=`Philly ranks ${rush.rank} in rushing. ${club(opp)} allows ${def.value} yards a game, ${def.rank} in the NFL.`;
      }
    }
    if(g.state!=='pre')story=`${club(g.away)} ${g.away.score??'—'} – ${g.home.score??'—'} ${club(g.home)} · ${g.statusText||day(g.date)}`;
    if(g.state!=='pre'&&savedScore(x))label+=' / SAVED';
    const image=eagles?'<img referrerpolicy="no-referrer" src="https://static.clubs.nfl.com/image/upload/t_editorial_landscape_3_4_desktop_2x/f_auto/eagles/eoxhwvou7ae8o9svib9a.jpg" alt="Saquon Barkley against the Colts" data-team-logo>':'';
    return `<section class="hubHero">${btn(`<span class="hubWater">${drawLogo(x.sport,g.away,112)}${drawLogo(x.sport,g.home,112)}</span>${image}<span class="hubKicker">${esc(label)}</span><span class="hubStory"><b>${esc(title)}</b><span>${esc(story)}</span></span>`,wide()&&key(x)===selected&&!showReplay?'report:'+key(x):'select:'+key(x),'hubPhoto')}${save(x)}</section>`;
  }
  function teams(x){
    const {sport:s,g}=x;
    const side=n=>{
      const t=g[n],path=s==='nfl'&&t.abbr==='PHI'?'eagles':s==='mlb'&&t.abbr==='BOS'?'redsox':s==='mlb'?'models/mlb/picks':s;
      const rec=t.record||(root.HubRanks?.lastSeason?.(s,g.date)?'':record(s,t.abbr));
      return btn(`${drawLogo(s,t,56)}<span><strong>${esc(club(t))}</strong><small>${esc(rec||s.toUpperCase())}</small></span>`,'route:'+path,'hubClub',club(t)+' · Open '+path);
    };
    const pre=g.state==='pre';
    return `<div class="hubTeams">${side('away')}${btn(`<small>${esc(pre?wd(g.date)+', '+day(g.date):g.statusText||(g.state==='in'?'In progress':'Final'))}</small><strong>${esc(pre?when(g.date)+' ET':(g.away.score??'—')+' – '+(g.home.score??'—'))}</strong><small>${esc(x.asOf?'Saved '+day(x.asOf):savedScore(x)?'Saved score':String(g.tv||s).toUpperCase())}</small>`,'report:'+key(x),'hubWhen','Game report · '+matchup(x)+(savedScore(x)?' · Saved score':''))}${side('home')}</div>`;
  }
  function record(s,a){
    // counts:false marks a game outside the standings (playoffs, the NBA Cup final).
    const all=(root.HubRanks?.games?.()||[]).filter(g=>g.s===s&&g.status==='Final'&&g.counts!==false&&[g.away.abbr,g.home.abbr].includes(a));
    if(!all.length)return '';
    const diffs=all.map(g=>(g.home.score-g.away.score)*(g.home.abbr===a?1:-1));
    const ties=diffs.filter(v=>!v).length;
    return [diffs.filter(v=>v>0).length,diffs.filter(v=>v<0).length,...(ties?[ties]:[])].join('–');
  }
  function forecast(x,compact){
    const rows=data.forecasts.get(key(x)),ml=rows?.get('moneyline'),sp=rows?.get('spread'),tot=rows?.get('total');
    const g=x.g,home=!!ml?.selection_home!==reverse;
    const side=club(home?g.home:g.away);
    function percent(v){return num(v)==null||+v<0||+v>1?null:reverse?1-v:+v;}
    const m=percent(ml?.model_probability),p=percent(ml?.market_probability);
    const research=ml?.snapshot?.researchOnly||x.sport==='cbb';
    const bars=m!=null?`<div class="between hubForecastTop">${btn(esc(side)+' '+(research?'research %':g.state==='pre'?'win probability':'pregame win %')+swap,'flip','hubFlip','Switch forecast to '+club(home?g.away:g.home))}
      ${btn((p==null?'No market':signed(100*(m-p))+' pp')+svg('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7v.1'),'market:'+key(x),'hubGap','Inspect forecast and market data')}</div>
      ${btn([['Model',m],['Market',p]].map(([name,v])=>`<span><span>${name}</span><i><em style="width:${(v||0)*100}%"></em></i><b>${pct(v)}</b></span>`).join(''),'market:'+key(x),'hubMeter','Inspect the pregame lines')}`:
      `<div class="hubAwait">${esc(root.SportsHubKnownTeams?.waiting(x.g)?'Waiting for both teams':data.cloudFailed?'Saved forecasts unavailable':data.cloudAt?'No official pregame forecast for this game':'Checking saved forecasts…')}</div>`;
    const proj=num(sp?.projection);
    const details=[['Saved spread',sp?.selection],['Projection',proj===null?'—':proj===0?'Even':club(proj<0?g.away:g.home)+' by '+Math.abs(proj).toFixed(1)],[tot?.snapshot?.researchOnly||['cfb','cbb'].includes(x.sport)?'Research total':'Total forecast',num(tot?.projection)?.toFixed(1)]];
    const line=[sp?.selection,tot?.line!=null?'O/U '+tot.line:''].filter(Boolean).join(' · ');
    const lab=['nfl','nba'].includes(x.sport);
    return `<div class="hubForecast">${bars}${compact?`<div class="between hubFoot"><small>${esc(line||stamp(g.date))}</small>${btn((lab?'Matchup Lab':'Full report')+arrow,(lab?'lab:':'report:')+key(x),'link')}</div>`:
    (sp||tot?`<div class="hubCast">${details.map(([k,v])=>btn(`<small>${k}</small><b>${esc(v||'—')}</b>`,'market:'+key(x))).join('')}</div>`:'')} </div>`;
  }


  function series(rows,x,market='spread'){
    const groups=new Map();
    for(const q of rows){
      if(q.market!==market||String(q.event_id)!==String(x.g.id)||q.sport!==x.sport||num(q.line)==null||
         !q.provider_id||q.provider_id==='unknown'||!(Date.parse(q.observed_at)<Date.parse(x.g.date)))continue;
      const k=JSON.stringify([q.schedule_instance,q.source,q.provider_id]);
      if(!groups.has(k))groups.set(k,new Map());
      groups.get(k).set(q.observed_at,q);
    }
    return [...groups.values()].map(m=>[...m.values()].sort((a,b)=>Date.parse(a.observed_at)-Date.parse(b.observed_at)))
      .sort((a,b)=>Date.parse(b.at(-1).observed_at)-Date.parse(a.at(-1).observed_at)||b.length-a.length)[0]||[];
  }
  function quotes(x,market){
    const signals=Object.values(root.SportsHubCloudSignals?.cached?.()||{});
    if(signals.some(v=>v?.config?.ui_enabled===false&&v.sport===x.sport))return [];
    const history=historySets.get(key(x)+market);
    return series(history&&!history.loading&&!history.failed?history.rows:signals.flatMap(v=>v?.quotes||[]),x,market);
  }
  function lineChart(rows,mini=false){
    const vals=rows.map(q=>+q.line),lo=Math.min(...vals),hi=Math.max(...vals),w=mini?92:316,h=mini?32:95;
    const first=Date.parse(rows[0].observed_at),dt=Date.parse(rows.at(-1).observed_at)-first;
    let path='',dots='',prev=first;
    rows.forEach((q,i)=>{
      const t=Date.parse(q.observed_at),x=3+(t-first)/(dt||1)*(w-6);
      const y=hi===lo?h/2:h-5-(vals[i]-lo)/(hi-lo)*(h-10);
      const point=i===0||t-prev>45*60000||i===rows.length-1||Date.parse(rows[i+1].observed_at)-t>45*60000;
      if(point)dots+='<circle cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" r="2.4" fill="currentColor"/>';
      path+=(i&&t-prev<=45*60000?'H'+x.toFixed(2)+'V':'M'+x.toFixed(2)+' ')+y.toFixed(2);prev=t;
    });
    return `<svg class="${mini?'hubSpark':'hubGraph'}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="M0 ${h/2}H${w}" stroke="currentColor" opacity=".13" stroke-dasharray="3 3"/><path d="${path}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2.2"/>${dots}</svg>`;
  }
  function board(){
    const card=(logo,title,small,value,act,cls='')=>btn(`<span class="hubAvatar">${logo}</span><span class="grow"><b>${esc(title)}</b><small>${esc(small)}</small></span><span class="hubValue">${value}</span>${arrow}`,act,'hubItem '+cls);
    const cand=items.filter(x=>x.g.state==='pre'&&Date.parse(x.g.date)>Date.now()&&!root.SportsHubKnownTeams?.waiting(x.g)).map(x=>{
      const ml=data.forecasts.get(key(x))?.get('moneyline');
      return {x,ml,gap:num(ml?.market_probability)!=null&&num(ml.model_probability)!=null?100*(ml.model_probability-ml.market_probability):null};
    });
    // Lab: a forecast with a quality flag never leads this card.
    const best=cand.filter(v=>v.gap!=null&&v.x.sport!=='cbb'&&!v.ml.snapshot?.researchOnly&&!C.flags(v.ml).length).sort((a,b)=>Math.abs(b.gap)-Math.abs(a.gap))[0];
    let first='';
    const cache=Object.values(root.SportsHubCloudSignals?.cached?.()||{});
    const paused=new Set(cache.filter(v=>v?.config?.ui_enabled===false).map(v=>v.sport));
    const hist=cache.flatMap(v=>v?.quotes||[]).filter(q=>!paused.has(q.sport));
    const moves=cand.map(({x})=>({x,q:series(hist,x)})).filter(v=>v.q.length>1&&v.q[0].line!==v.q.at(-1).line)
      .sort((a,b)=>Math.abs(b.q.at(-1).line-b.q[0].line)-Math.abs(a.q.at(-1).line-a.q[0].line));
    if(moves.length){
      let {x,q}=moves[0];const a=q[0].line,b=q.at(-1).line;
      first=card(drawLogo(x.sport,x.g.home,38),club(x.g.home)+(a*b<0?(b<0?' moved to favorite':' moved to underdog'):' spread moved'),matchup(x)+' · '+q.length+' saved quotes','<b>'+signed(+a)+' → '+signed(+b)+'</b>'+lineChart(q,true),'market:'+key(x),'lineMove');
    }else if(best){
      const {x,ml,gap}=best,team=ml.selection_home?x.g.home:x.g.away;
      first=card(drawLogo(x.sport,team,39),club(team)+' model vs. market',matchup(x)+' · Saved pregame','<b>'+signed(gap)+' pp</b><small>'+pct(ml.model_probability)+' vs '+pct(ml.market_probability)+'</small>','market:'+key(x),'lineMove');
    }else first=card(svg('M3 19V5M3 19h18M7 14l5-6 4 3 5-7'),'Model vs. market','Saved prices and projections','Map','map');
    let f=root.HubFantasy?.summary?.();
    const lineup=card(svg('M2 20v-2c0-7 13-7 13 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M19 8v6m-3-3h6'),f?.title||'Fantasy HQ',f?.detail||'Lineup, matchup and trade tools','<b>'+esc(f?.value||'Open')+'</b>','route:fantasy','hubFan');
    const play=card('<span class="hubPlay">'+svg('M7 4v16l13-8Z')+'</span>','Game replay','The 21-point comeback · Nov 26, 2026','<span class="hubField"><i>REPLAY</i></span>','replay','gameTape');
    const result=$('#desk-results .desk-result'),summary=result?.querySelector('strong')?.textContent;
    const roi=result?.querySelector('strong + small')?.textContent;
    const resultCard=card(svg('M3 20V4m0 16h18M7 14l5-5 4 4 5-8'),'Winner · all leagues',summary&&summary!=='Collecting'?summary+' · '+(roi||'Saved results'):'Returns, samples and daily results','Records','records');
    return `<section class="hubBoard"><div class="between hubSection"><h2>Your board</h2>${btn('All games '+arrow,'agenda','link')}</div>${first}${lineup}${resultCard}${play}
      <div class="hubTools">${btn(drawLogo('nfl',{abbr:'PHI'},29)+' Eagles','route:eagles')}${btn(drawLogo('mlb',{abbr:'BOS'},25)+' Red Sox','route:redsox')}${btn('Saved · '+data.watch.length,'route:watchlist')}</div>
      <div class="hubCredit">${btn('Returns','returns')}${btn('Market map '+arrow,'map','link')}${btn('Sources '+arrow,'sources','link')}</div></section>`;
  }
  let qMarket='spread',historySets=new Map();
  function marketView(x){
    const r=data.forecasts.get(key(x)),ml=r?.get('moneyline');
    const q=quotes(x,qMarket),item=historySets.get(key(x)+qMarket),last=q.at(-1);
    const detail=ml?`<p>${ml.snapshot?.researchOnly||x.sport==='cbb'?'Research':'Official'} pregame forecast saved ${esc(stamp(ml.captured_at))}. ${ml.market_probability==null?'No matched market probability.':'The market percentage excludes the sportsbook margin. The gap is measured in percentage points.'}</p>`:'';
    const line=v=>qMarket==='total'?'O/U '+v:esc(club(x.g.home))+' '+signed(+v);
    const supported=['nfl','nba','cfb'].includes(x.sport);
    return forecast(x,false)+`<div class="hubMarket">${detail}
      ${['moneyline','spread','total'].map(m=>{
        const pick=r?.get(m);
        if(!pick)return '';
        const MS=root.SportsHubMarketStatus;
        if(MS?.sideHidden(pick))return `<div class="between"><span>Total</span><b>${esc(MS.projectionText(pick.projection,pick.line))}</b></div>`;
        const research=pick.researchOnly||pick.snapshot?.researchOnly||x.sport==='cbb'||(m==='total'&&x.sport==='cfb');
        return `<div class="between"><span>${m==='moneyline'?'Winner':m==='spread'?'Spread':'Total'}${research?' · Research':''}</span><b>${esc(pick.selection)}</b><span>${esc(num(pick.price)==null?'—':(pick.price>0?'+':'')+pick.price)}</span></div>`;
      }).join('')}
      ${supported?`<div class="between"><h3>Line history</h3>${btn(qMarket==='spread'?'Show total':'Show spread','switch-line','link')}</div>
      ${item?.failed&&q.length?'<p>Refresh unavailable. Showing saved observations.</p>':''}
      ${q.length>1?`<div class="between"><b>${line(q[0].line)}</b><small>${q.length} observations</small><b>${line(last.line)}</b></div>${lineChart(q)}
      <input type="range" aria-label="Inspect saved quote" id="hub-quote" min="0" max="${q.length-1}" value="${q.length-1}"><output for="hub-quote">${line(last.line)} · ${esc(stamp(last.observed_at))}</output>
      <small>${esc(last.provider_name||last.provider_id)} · Pregame only · Gaps over 45 min break the line</small>`:`<p>${item?.failed?'History unavailable.':item?.loading?'Checking saved history…':q.length?'One quote available. No timeline yet.':'No matching series available.'}</p>`}`:'<p>Line history unavailable for this league.</p>'}
      ${btn('Explore the market map '+arrow,'map','link')}</div>`;
  }
  function loadLine(x){
    if(!['nba','nfl','cfb'].includes(x.sport)||!root.SportsHubCloudSignals)return;
    if(Object.values(root.SportsHubCloudSignals.cached()||{}).some(v=>v?.config?.ui_enabled===false&&v.sport===x.sport))return;
    const market=qMarket,k=key(x)+market,old=historySets.get(k);
    if(old&&Date.now()-old.at<60000)return;
    const entry={loading:true,at:Date.now()};historySets.set(k,entry);
    const end=Math.min(Date.now(),Date.parse(x.g.date));
    root.SportsHubCloudSignals.loadHistory(x.g.id,market,null,{from:end-14*86400000,to:end},x.sport)
      .then(res=>{entry.failed=res?.state==='error';entry.rows=res?.quotes||[];})
      .catch(()=>{entry.failed=true;}).finally(()=>{
        entry.loading=false;
        if(key(x)===selected&&tab==='market'&&qMarket===market&&!showReplay&&(wide()||sheet.open))paintDetail();
      });
  }
  // Follow the visible scoreboard in its existing order, including its
  // league, live-only and offline rules. Never issue a separate schedule read.
  let stripGames=[],returnGame=false;
  // Move only the horizontal strip. scrollIntoView would move the whole page
  // or Book's independent agenda and hide the comparison the user just chose.
  function revealGame(restoreFocus=false){
    const button=left.querySelector('.hubStrip .active');
    if(!button)return;
    const strip=button.parentElement,r=strip.getBoundingClientRect(),b=button.getBoundingClientRect();
    if(b.left<r.left-1||b.right>r.right+1)strip.scrollLeft+=b.left-r.left;
    if(restoreFocus)button.focus({preventScroll:true});
  }
  function comparisonTab(x){
    const current=items.find(row=>key(row)===selected);
    return current?.sport===x.sport&&['ranks','recent'].includes(tab)?tab:'overview';
  }
  function leagueGames(x){
    return stripGames.filter(row=>row.sport===x.sport);
  }
  function browse(x){
    const list=leagueGames(x),index=list.indexOf(x);
    if(index<0||list.length<2)return '';
    const league=x.sport.toUpperCase();
    const step=(offset,action,title,icon)=>{
      const dest=list[index+offset];
      return `<button type="button" data-hub="${action}" ${dest?'':'disabled'} aria-label="${esc(title+' '+league+' game'+(dest?', '+matchup(dest):''))}">${icon}</button>`;
    };
    const options=list.map((row,i)=>{
      const g=row.g;
      const whenPlayed=g.state==='pre'?stamp(g.date):g.state==='post'?day(g.date)+' · Final':g.statusText||'In progress';
      return `<option value="${esc(key(row))}"${i===index?' selected':''}>${esc(matchup(row)+' · '+whenPlayed+(savedScore(row)?' · Saved':''))}</option>`;
    }).join('');
    return `<div class="hubBrowse" role="group" aria-label="${esc(league)} scoreboard">
      ${step(-1,'prev-game','Previous',svg('M15 5l-7 7 7 7'))}
      <label><span aria-hidden="true">${esc(league)} · ${index+1}/${list.length} ${svg('M6 9l6 6 6-6')}</span>
      <select data-hub="jump-game" aria-label="Choose ${esc(league)} game">${options}</select></label>
      ${step(1,'next-game','Next',arrow)}
    </div>`;
  }
  function switchGame(action,value){
    const x=stripGames.find(row=>key(row)===selected);
    if(!x||showReplay||sources)return;
    const list=leagueGames(x);
    const target=action==='jump-game'?list.find(row=>key(row)===value)
      :list[list.indexOf(x)+(action==='next-game'?1:-1)];
    if(!target||target===x)return;
    // Comparison tabs carry over. A new game always starts outside Market.
    choose(target,comparisonTab(target));
    const host=wide()?right:sheet;
    const control=host.querySelector('[data-hub="'+action+'"]:enabled')||host.querySelector('.hubBrowse select');
    control?.focus({preventScroll:true});
  }
  document.addEventListener('change',e=>{
    if(e.target.matches?.('.hubBrowse select'))switchGame('jump-game',e.target.value);
  });
  function detail(x){
    const ranks=['nfl','nba'].includes(x.sport);
    const tabs=[['overview','Overview'],...(ranks?[['ranks','Team stats']]:[]),['market','Market'],...(ranks?[['recent','Last five']]:[])];
    let inside=tab==='market'?marketView(x):(tab==='overview'?forecast(x,false):'')+
      (ranks?root.HubRanks?.render(x.sport,x.g.away.abbr,x.g.home.abbr,tab,x.g.date)||'':'');
    return `<div class="hubDetail" data-league="${esc(x.sport)}">${teams(x)}<div class="hubGameNav">${wide()?browse(x):''}<nav class="hubTabs" aria-label="Game view">${tabs.map(([v,l])=>btn(l,'tab:'+v,v===tab?'active':'')).join('')}</nav></div>
      <div class="hubBody">${inside}</div>
      <div class="hubCta">${save(x)}${ranks?btn('Matchup Lab','lab:'+key(x),'link'):''}${btn('Full report '+arrow,'report:'+key(x),'hubOpen')}</div>
      <small>${x.asOf?'Schedule snapshot · '+esc(stamp(x.asOf)):savedScore(x)?'Saved score · Times Eastern':data.agendaErrors.includes(x.sport.toUpperCase())?'Schedule refresh unavailable':'ESPN · Times Eastern'}${data.cloudFailed?' · Saved forecasts, refresh unavailable':''}</small>
      </div>`;
  }
  function cleanup(){if(unmount)unmount();unmount=null;}
  function paintDetail(){
    const host=wide()?right:sheet;
    if(!wide()&&(!sheet.open||sources))return;
    const x=items.find(i=>key(i)===selected)||heroGame;
    if(showReplay&&unmount&&host.querySelector('.hubGameTape'))return;
    const next=(!wide()||showReplay?`<div class="between hubSheetTop">${btn(wide()?'Matchup '+arrow:'Close','close','link')}${showReplay?'<b>Eagles at Cowboys · Replay</b>':(x&&browse(x))||'<b>Matchup Lab</b>'}</div>`:'')+
      (showReplay?'<div class="hubGameTape"></div>':x?detail(x):slatePanel||'<div class="hubAwait">Choose a game when the schedule is available.</div>');
    if(host._last!==next||showReplay){
      const focus=host.contains(document.activeElement)?document.activeElement:null;
      const quote=focus?.id==='hub-quote'?focus.value:null;
      cleanup();
      host.innerHTML=next;host._last=next;
      host.querySelectorAll('.hubTabs button').forEach(el=>el.setAttribute('aria-pressed',String(el.classList.contains('active'))));
      if(quote!=null&&host.querySelector('#hub-quote')){
        const slider=host.querySelector('#hub-quote');
        slider.value=quote;slider.dispatchEvent(new Event('input',{bubbles:true}));
        slider.focus({preventScroll:true});
      }else if(focus?.dataset.hub){
        Array.from(host.querySelectorAll('[data-hub]')).find(b=>b.dataset.hub===focus.dataset.hub)?.focus({preventScroll:true});
      }
    }
    if(showReplay){
      const tape=host.querySelector('.hubGameTape');
      tape.dataset.theme=document.documentElement.dataset.hubTheme;
      unmount=root.HubReplay.mount(tape);
    }
    else if(x&&tab==='market')loadLine(x);
  }
  function update(){
    const now=new Date();
    $('#hub-date').textContent=wd(now)+', '+day(now);
    if(!home.classList.contains('active')||!root.SportsHubDesk?.hubSnapshot)return;
    data=root.SportsHubDesk.hubSnapshot();
    const slate=scoreList();items=slate.out;stripGames=slate.strip;
    // A ticker filter must not remove pregame research from Your board.
    const held=busy&&items.find(x=>key(x)===selected&&
      (!slate.liveOnly||tab==='market'||(x.g.state==='in'&&!savedScore(x))));
    if(!held)busy=false;
    if(!slate.lead)slateMode=false;
    heroGame=held||(slateMode?null:slate.lead);
    slatePanel=!heroGame&&slate.eligible.length?slateView(slate):'';
    const changed=(heroGame?key(heroGame):'')!==selected;
    if(changed){
      selected=heroGame?key(heroGame):'';reverse=false;tab='overview';
    }
    const desk=$('.desk-agenda-card');
    if(book()){
      if(left.parentNode!==desk)desk.prepend(left);
      if(right.parentNode!==home)home.prepend(right);
    }else{
      if(left.parentNode!==home)home.prepend(left);
      if(right.parentNode!==left)left.append(right);
    }
    let zone=left.querySelector('.hubCover');
    if(!zone){zone=document.createElement('div');zone.className='hubCover';left.prepend(zone);}
    const oldScroll=zone.querySelector('.hubStrip')?.scrollLeft||0;
    const cover=heroGame?focusBar(heroGame)+photo(heroGame)+(!wide()?teams(heroGame)+forecast(heroGame,true):''):
      slatePanel?(wide()?'':slatePanel):`<div class="hubAwait">${data.agendaLoaded?slate.liveOnly?'No live games in these leagues.':'No games available for these leagues.':'Checking the schedule…'}</div>`;
    const next=ticker(slate.strip)+cover+board();
    if(zone._last!==next){
      const prev=zone.contains(document.activeElement)?document.activeElement.dataset.hub:null;
      zone.innerHTML=next;zone._last=next;
      const strip=zone.querySelector('.hubStrip');
      if(strip){
        strip.scrollLeft=oldScroll;
        strip.querySelector('.active')?.setAttribute('aria-current','true');
      }
      if(prev)Array.from(zone.querySelectorAll('[data-hub]')).find(b=>b.dataset.hub===prev)?.focus({preventScroll:true});
    }
    left.hidden=false;right.hidden=!wide();
    if(changed)revealGame();
    if(wide()||sheet.open)paintDetail();
    rememberComparison();
    const refreshed=Date.now();
    if(!request||refreshed-request>300000){
      request=refreshed;
      root.HubRanks?.load().then(s=>{snapshot=s;schedule();});
    }
  }
  function schedule(){
    if(scheduled)return;scheduled=true;
    requestAnimationFrame(()=>{scheduled=false;try{update();}catch(err){console.warn('Today overview unavailable',err);}});
  }


  function closePanel(){
    sources=false;
    if(sheet.open)sheet.close();
    if(showReplay){showReplay=false;cleanup();schedule();}
  }
  function choose(x,view,replay=false){
    sources=false;
    if(!replay&&x){slateMode=false;busy=true;selected=key(x);}
    showReplay=replay;reverse=false;tab=view;qMarket='spread';
    if(!wide()&&!sheet.open){
      returnGame=!replay&&stripGames.includes(x);
      sheet.innerHTML='';sheet._last=null;sheet.showModal();}
    update();
    if(!replay)revealGame();
    if(!wide()){sheet.scrollTop=0;sheet.querySelector('[data-hub=close]')?.focus({preventScroll:true});}
    else if(book())window.scrollTo(0,0);
    else right.scrollIntoView({block:'start'});
    rememberComparison();
  }
  function setTab(view){
    tab=view;busy=true;
    update();
    rememberComparison();
    if(!wide())sheet.scrollTop=0;
  }
  sheet.addEventListener('close',()=>{
    if(sheet.open)return;
    sources=false;
    if(!wide()){
      showReplay=false;cleanup();
      if(returnGame&&home.classList.contains('active')&&!document.querySelector('dialog[open],#game-modal:not(.hidden)'))revealGame(true);
    }
    returnGame=false;
  });
  document.addEventListener('hubranks:view',ev=>{if(ev.detail?.view==='ranks')setTab('ranks');});
  document.addEventListener('change',ev=>{
    if(!ev.target.matches('.hubLeague select'))return;
    const x=items.find(row=>key(row)===ev.target.value);
    if(x)choose(x,'overview');
  });
  document.addEventListener('input',ev=>{
    const t=ev.target;
    if(t.id!=='hub-quote')return;
    const x=items.find(i=>key(i)===selected);
    const row=x&&quotes(x,qMarket)[+t.value];
    if(row)t.nextElementSibling.textContent=(qMarket==='spread'?club(x.g.home)+' '+signed(+row.line):'O/U '+row.line)+' · '+stamp(row.observed_at);
  });
  document.addEventListener('click',ev=>{
    const target=ev.target.closest?.('[data-hub]');
    if(!target){
      if(ev.target===sheet)closePanel();
      return;
    }
    const [act,...rest]=target.dataset.hub.split(':'),arg=rest.join(':');
    const x=items.find(i=>key(i)===(arg||selected));
    switch(act){
      case 'agenda': $('.desk-agenda-card .desk-card-heading')?.scrollIntoView({block:'start'});break;
      case 'save':if(x)data.toggle(x.sport,x.g);break;
      case 'flip':reverse=!reverse;schedule();break;
      case 'prev-game':case 'next-game':switchGame(act);break;
      case 'slate':case 'auto':{
        slateMode=act==='slate';busy=false;closePanel();update();
        const panel=(wide()?right:left).querySelector('.hubSlate');
        if(panel){
          panel.querySelector('button')?.focus({preventScroll:true});
          panel.scrollIntoView({block:'nearest'});
        }else{
          revealGame();
          left.querySelector('[data-hub=auto]')?.focus({preventScroll:true});
        }
        break;
      }
      case 'hold':if(x&&!busy){busy=true;update();revealGame();}break;
      case 'league-record':
        if(x){closePanel();root.HubModels?.open('records',{sport:x.sport});}
        break;
      case 'select':if(x)choose(x,wide()?comparisonTab(x):'overview');break;
      case 'tab':setTab(arg);break;
      case 'route':closePanel();root.SportsHubDesk.navigate(arg);break;
      case 'lab':case 'report':
        if(!x)break;
        returnGame=false;
        closePanel();
        if(act==='lab'||x.asOf)root.SportsHubDesk.openLab(x.sport,x.g);
        else openGameDetail(x.sport,x.g.id,x.g);
        break;
      case 'market':if(x)choose(x,'market');break;
      case 'switch-line':qMarket=qMarket==='spread'?'total':'spread';paintDetail();break;
      case 'map':case 'returns':case 'records':
        closePanel();
        root.HubModels?.open(act==='map'?'market':act,x&&act==='map'?{sport:x.sport,eventId:x.g.id}:{});
        break;
      case 'replay':choose(x,'overview',true);break;
      case 'close':closePanel();break;
      case 'sources':
        sources=true;sheet._last=null;
        sheet.innerHTML=`<div class="hubMarket"><div class="between"><h3>Sources & timing</h3>${btn('Close','close','link')}</div><p>Live games come from ESPN. Saved schedule rows and team ranks are dated separately.</p><p>${['nfl','nba'].map(s=>s.toUpperCase()+' ranks · '+(snapshot?esc(E.season(snapshot,s)+' season · '+stamp(E.readAt(snapshot,s))):stamp())).join('<br>')}<br>Forecasts refreshed · ${esc(stamp(data.cloudAt))}${data.cloudFailed?' · Refresh unavailable':''}</p><p>Forecasts use the saved pregame record. The market comparison removes the sportsbook margin. Paper results are hypothetical.</p><p>Photo · Kiel Leggere / Philadelphia Eagles, Dec 13, 2026. <a href="https://www.philadelphiaeagles.com/photos/colts-vs-eagles-gameday-photo-gallery-december-13-2026-nfl-week-14" target="_blank" rel="noopener noreferrer">Game gallery</a></p>${btn('All settings & sources','route:about','link')}</div>`;
        sheet.showModal();sheet.scrollTop=0;break;
    }
  });
  let previous=wide(),readingComparison=false;
  // Remember visibility *before* folding. At phone width the inline panel
  // has already moved below the whole board by the time resize is delivered.
  function rememberComparison(){
    if(!wide()||!previous)return;
    const r=right.getBoundingClientRect();
    readingComparison=home.classList.contains('active')&&r.bottom>0&&r.top<innerHeight;
  }
  root.addEventListener('scroll',rememberComparison,{passive:true});
  function layout(){
    if(previous!==wide()){
      const resume=!wide()&&!document.documentElement.dataset.duoPose&&home.classList.contains('active')&&
        !showReplay&&!sources&&!document.querySelector('dialog[open],#game-modal:not(.hidden)')&&
        ['ranks','recent'].includes(tab)&&readingComparison;
      sources=false;
      if(sheet.open)sheet.close();
      if(resume){
        const current=stripGames.find(row=>key(row)===selected);
        if(current)choose(current,tab);
      }
      cleanup();showReplay=false;previous=wide();
    }
    schedule();
  }
  new MutationObserver(layout).observe(document.documentElement,{attributes:true,attributeFilter:['data-duo-pose']});
  new MutationObserver(()=>{
    if(document.body.dataset.deskPanel!=='home')closePanel();else schedule();
  }).observe(document.body,{attributes:true,attributeFilter:['data-desk-panel']});
  root.addEventListener('resize',layout);
  root.addEventListener('sportshub:fantasy-rendered',schedule);
  root.addEventListener('pageshow',schedule);
  root.HubToday=Object.freeze({schedule});
})(globalThis);
