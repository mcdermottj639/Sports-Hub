/* Read-only model views. Selection, grading, returns and matching all belong
 * to the existing production modules. No network calls or storage keys. */
(function(root){
  'use strict';
  const labels={moneyline:'Moneyline',spread:'Spread',total:'Total',headline:'ML + spread'};
  const sports={all:'All leagues',nfl:'NFL',cfb:'CFB Top 25',nba:'NBA',mlb:'MLB',cbb:'CBB · research'};
  const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sign=(v,n=2)=>Number.isFinite(v)?(v<0?'−':v>0?'+':'')+Math.abs(v).toFixed(n):'—';
  const pct=v=>Number.isFinite(v)?(100*v).toFixed(1)+'%':'—';
  const tone=v=>v>0?'hm-up':v<0?'hm-down':'';
  const units=v=>Number.isFinite(v)?sign(v)+'u':'—';
  const note=v=>'<p class="hm-note">'+v+'</p>';
  const stampFmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const et=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'});
  const stamp=t=>Number.isFinite(Date.parse(t))?escape(stampFmt.format(new Date(t)))+' ET':'Unavailable';
  const time=d=>Date.parse(d.starts_at);
  const option=(v,title,active)=>'<option value="'+v+'"'+(v===active?' selected':'')+'>'+title+'</option>';
  const button=(key,v,title,active,attrs='')=>`<button type="button" data-hm="${key}" value="${v}" ${active==null?'':'aria-pressed="'+!!active+'"'} ${attrs}>${title}</button>`;
  const keyOf=r=>[r.sport,r.event_id,r.starts_at].join('|');
  const research=r=>r.snapshot?.researchOnly===true||r.sport==='cbb'||(r.sport==='cfb'&&r.market==='total');
  const A=()=>root.SportsHubAI, P=()=>root.SportsHubPerformance;
  let host,observer,ui,cache,records,mapped,series,grouped,selection,focusGame,clock;
  function context(){
    const at=cache.at, stale=Date.now()-Date.parse(at)>90*60000;
    return note('Sports Hub cloud · Checked '+stamp(at)+(stale?' · <b>Refresh recommended</b>':'')+(navigator.onLine===false?' · Offline':''));
  }
  function team(r){
    const pair=String(r.matchup||'').split(/\s+@\s+/);
    const name=typeof r.selection_home==='boolean'&&pair.length===2?pair[Number(r.selection_home)]:r.selection;
    const abbr=String(name||'').slice(0,5);
    const img=/^(nfl|nba|mlb)$/.test(r.sport)&&/^[A-Z]{2,4}$/.test(name)?
      `<img alt="" src="https://a.espncdn.com/i/teamlogos/${r.sport}/500/${name.toLowerCase()}.png" decoding="async" loading="lazy">`:'';
    return `<span class="hm-badge" aria-hidden="true"><span>${escape(abbr)}</span>${img}</span>`;
  }
  function ticket(r) {
    const price=A().american(r.price),p=A().number(r.model_probability);
    const timing=r.snapshot?.priceCapturedAt;
    return `<div class="hm-ticket">
      <div class="hm-between"><b>${labels[r.market]}</b><strong>${escape(r.selection||'No selection')}</strong></div>
      ${note([price==null?'Price unavailable':sign(price,0),escape(r.provider||'Book unavailable'),r.tier?escape(r.tier):'No tier',research(r)?'Research only':''].filter(Boolean).join(' · '))}
      ${p==null?'':note((r.market==='moneyline'?'Model':'Experimental estimate')+' '+pct(p))}
      ${note('Saved '+stamp(r.captured_at)+(timing?' · Priced '+stamp(timing):''))}
      ${Array.isArray(r.quality)&&r.quality.length?note(r.quality.map(escape).join(' · ')):''}</div>`;
  }
  // With vig and no vig are separate readings. A missing market probability
  // must not silently become the raw single-side price or vice versa.
  function mapping(){
    const byLeague=r=>ui.sport==='all'?!research(r)&&!ui.off?.includes(r.sport):r.sport===ui.sport;
    const upcoming=records.filter(r=>r.market==='moneyline'&&r.result==='pending'&&time(r)>Date.now()&&byLeague(r));
    const points=[];
    for(const r of upcoming){
      const p=A().number(r.model_probability);
      const q=ui.raw?A().implied(r.price):A().number(r.market_probability);
      if(p==null||q==null||p<0||q<0||p>1||q>1)continue;
      points.push({r,p,q,gap:100*(p-q)});
    }
    points.sort((a,b)=>b.gap-a.gap||time(a.r)-time(b.r));
    mapped=points;
    const index=points.findIndex(x=>keyOf(x.r)===ui.match);
    if(index<0)ui.match=points[0]?keyOf(points[0].r):null;
    const league=`<select data-hm-filter="sport" aria-label="League">${Object.entries(sports).map(([k,v])=>option(k,v,ui.sport)).join('')}</select>`;
    const coverage=points.length+' of '+upcoming.length+' upcoming ML forecasts comparable'+(ui.sport==='all'?' · CBB separate'+(ui.off?.length?' · League filters on':''):'');
    const filters=`<div class="hm-bar">${league}<div class="hm-switch">${button('vig',0,'No vig',!ui.raw)}${button('vig',1,'With vig',ui.raw)}</div></div>`;
    const intro='<h2>Model vs. market</h2>'+filters+note(coverage);
    if(!points.length)return [intro+context(),'<h3>No comparable upcoming games</h3>'+note(upcoming.length?'The selected comparison needs both the model probability and '+(ui.raw?'a valid saved American price.':'the saved two-sided market probability.'):'No saved moneyline picks are waiting for kickoff in this league.')+button('view','returns','Explore past returns')];
    const active=Math.max(0,index), {r,p,q,gap}=points[active];
    focusGame=r;
    // Keep large boards operable at phone width by paging the plot. The table
    // uses exactly the same order. Every dot anchors at the true probability.
    const size=10,base=Math.floor(active/size)*size,visible=points.slice(base,base+size);
    const lo=Math.min(.3,...visible.flatMap(x=>[x.p,x.q]));
    const min=Math.max(0,Math.floor(lo*10)/10-.05);
    const scale=x=>100*(x-min)/(1-min);
    const grid=[.1,.3,.5,.7,.9].filter(x=>x>min);
    const plot=`<div class="hm-caption">Model win probability (%)</div>
      <div class="hm-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path fill="var(--hm-soft)" d="M0 100V0H100Z"/>
      ${grid.map(x=>`<path d="M${scale(x)} 0V100M0 ${100-scale(x)}H100" stroke="var(--hm-line)" stroke-dasharray="3 4"/>`).join('')}
      <path d="M0 100L100 0" stroke="var(--hm-muted)" stroke-dasharray="4 4"/>
      <path d="M0 ${100-scale(p)}H${scale(q)}V100" stroke="var(--hm-ac)" fill="none"/></svg>
      <svg class="hm-leaders" aria-hidden="true"></svg>
      ${grid.map(x=>`<span class="hm-x" style="left:${scale(x)}%">${Math.round(x*100)}</span><span class="hm-y" style="top:${100-scale(x)}%">${Math.round(x*100)}</span>`).join('')}
      ${visible.map((x,j)=>button('point',j+base,team(x.r),j+base===active,`style="left:${scale(x.q)}%;top:${100-scale(x.p)}%" aria-label="${escape(x.r.matchup)} · ${escape(x.r.selection)} · ${sign(x.gap,1)} percentage points"`)).join('')}</div>
      <div class="hm-between hm-caption"><span>Market win probability (%)</span><span>Diagonal = agreement</span></div>`;
    const paging=points.length>size?`<div class="hm-between">${button('point',base-size,'Previous',null,base?'':'disabled')}<small>${base+1}–${base+visible.length} of ${points.length}</small>${button('point',base+size,'Next',null,base+size<points.length?'':'disabled')}</div>`:'';
    const detail=`<div class="hm-focus" aria-live="polite">
       <div class="hm-between"><div class="hm-identity">${team(r)}<div><b>${escape(r.matchup)}</b><small>${r.sport.toUpperCase()} · ${stamp(r.starts_at)}</small></div></div><strong>${sign(gap,1)} pp</strong></div>
       <h3>${escape(r.selection)}</h3>
       ${[['Model',p],['Market',q]].map(([title,v])=>`<div class="hm-meter"><span>${title}</span><i><b style="width:${v*100}%"></b></i><b>${pct(v)}</b></div>`).join('')}
       ${note((ui.raw?'With vig · Single-side implied price':'No vig · Saved two-sided market')+' · '+(research(r)?'Research only':'Saved pregame pick'))}</div>`;
    const table=`<h3>Ranked gaps</h3><div class="hm-rank"><div><span>Game</span><span>Model</span><span>Market</span><span>Gap · pp</span></div>
      ${visible.map((x,i)=>button('point',i+base,`<b>${escape(x.r.matchup)}</b><span>${pct(x.p)}</span><span>${pct(x.q)}</span><strong class="${tone(x.gap)}">${sign(x.gap,1)}</strong>`,base+i===active)).join('')}</div>`;
    const related=records.filter(row=>keyOf(row)===keyOf(r)&&row.result!=='void').sort((a,b)=>P().MARKETS.indexOf(a.market)-P().MARKETS.indexOf(b.market));
    return [intro+plot+paging+detail+table+context(),
      `<h2>Game inspector</h2><div class="hm-inspector">${detail}</div>
       <h3>${escape(r.matchup)} · ${r.sport.toUpperCase()}</h3>
       ${related.map(ticket).join('')}
       ${['nba','nfl'].includes(r.sport)?button('lab',0,'Open Matchup Lab'):''}
       <details><summary>About this comparison</summary>${note('The horizontal axis shows market probability. The vertical axis shows the model’s probability for the same side. Leaders connect logos to exact values. A positive gap means the model gives that team a higher chance.')}
       ${note('No vig uses both sides at capture. With vig uses one saved American price, which may have arrived later. Only upcoming games with both comparison values are plotted. Gaps are research, not new selections. CFB includes Top 25 matchups only.')}</details>`];
  }
  // Snap overlapping badges to nearby non-overlapping 44px slots while
  // preserving a leader to each exact coordinate, including at the edges.
  function alignMap(){
    const plot=host?.querySelector('.hm-plot');
    if(!plot)return;
    const w=plot.clientWidth,h=plot.clientHeight;
    const nx=Math.floor(w/45),ny=Math.floor(h/45);
    if(!nx||!ny)return;
    const slots=[],lines=[];
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)slots.push({x:(i+.5)*w/nx,y:(j+.5)*h/ny});
    for(const pin of plot.querySelectorAll('button')){
      const x=w*parseFloat(pin.style.left)/100,y=h*parseFloat(pin.style.top)/100;
      const distance=a=>Math.hypot(a.x-x,a.y-y);
      const pos=slots.sort((a,b)=>distance(a)-distance(b)).shift();
      if(!pos)continue;
      pin.style.marginLeft=(pos.x-x)+'px';pin.style.marginTop=(pos.y-y)+'px';
      lines.push(`<line x1="${x}" y1="${y}" x2="${pos.x}" y2="${pos.y}" stroke="var(--hm-muted)"/><circle cx="${x}" cy="${y}" r="2.5" fill="var(--hm-ac)"/>`);
    }
    plot.querySelector('.hm-leaders').innerHTML=lines.join('');
  }
  function returns(){
    const perf=P();
    const rows=perf.select(records,{days:ui.days});
    const grid=Object.keys(sports).slice(1).map(sport=>{
      const league=rows.filter(r=>r.sport===sport);
      const cell=market=>{
        const rs=market==='headline'?perf.headline(league):league.filter(r=>r.market===market);
        const s=perf.summary(rs),active=sport===ui.league&&ui.market===market;
        const exp=sport==='cbb'||(sport==='cfb'&&market==='total');
        const color=s.roi>0?'var(--hm-green)':'var(--hm-violet)';
        const heat=s.priced?Math.min(34,5+Math.abs(s.roi)*100):0;
        const value=market==='headline'?sport.toUpperCase():pct(s.roi);
        return button('cell',sport+'-'+market,value+(exp?'*':''),active,`aria-label="${sports[sport]} ${labels[market]} · ${pct(s.roi)} from ${s.priced} priced picks${exp?' · research':''}" style="--heat:color-mix(in srgb,${heat?color:'var(--hm-muted)'} ${heat||6}%,var(--hm-paper))"`);
      };
      return '<div>'+['headline',...perf.MARKETS].map(cell).join('')+'</div>';
    }).join('');
    const nav=`<div class="hm-between"><h2>Return matrix</h2><select data-hm-filter="days" aria-label="Results window">${[7,30,90,0].map(x=>option(x,x?x+' days':'All history',ui.days)).join('')}</select></div>
      <div class="hm-matrix"><div><span>League</span><span>ML</span><span>Spread</span><span>Total</span></div>${grid}</div>
      ${note('Paper ROI · Tap a league for ML + spread. * Research only. CFB covers Top 25 matchups.')}`;
    const {league,market}=ui;
    const selected=rows.filter(r=>r.sport===league);
    selection=market==='headline'?perf.headline(selected):selected.filter(r=>r.market===market);
    const s=perf.summary(selection);
    series=perf.series(selection);
    grouped=new Map();
    for(const row of selection.filter(perf.settled).sort((a,b)=>time(b)-time(a)||perf.MARKETS.indexOf(a.market)-perf.MARKETS.indexOf(b.market))){
      const date=et.format(new Date(row.starts_at));
      if(!grouped.has(date))grouped.set(date,[]);
      grouped.get(date).push(row);
    }
    if(!series.some(d=>d.date===ui.date))ui.date=series.at(-1)?.date;
    const name=league.toUpperCase()+' · '+labels[market];
    const title=`<div class="hm-between"><h3>${name}</h3><strong class="${tone(s.units)}">${s.priced?units(s.units):'—'}</strong></div>`;
    const metrics=`<div class="hm-metrics"><div>W–L–P<b>${s.n?s.w+'–'+s.l+'–'+s.pushes:'—'}</b></div><div>Win rate<b>${s.w+s.l?pct(s.w/(s.w+s.l)):'—'}</b></div><div>Paper ROI<b>${pct(s.roi)}</b></div></div>`;
    const coverage=note(`${s.priced} priced of ${s.n} graded · ${s.games} games · ${s.pending} pending${s.n>0&&s.n<30?' · Small sample':''}`);
    const help='<details><summary>How results are counted</summary>'+note('The current version for each league uses saved predictions captured before play. Earlier engines and challengers stay separate. CBB and college football totals are research only.')+
      note('Each priced pick risks one simulated unit. Missing prices count for the record but never for ROI. Pushes refund the stake and drop out of win rate. Multiple markets on one game can be correlated. Game dates use Eastern time. The chart skips days without priced results.')+'</details>';
    const dates=series.slice().reverse().map(d=>button('day',d.date,`<small>${escape(short(d.date))}</small><b>${sign(d.dailyUnits,1)}</b>`,d.date===ui.date,`style="--heat:color-mix(in srgb,${d.dailyUnits>0?'var(--hm-green)':'var(--hm-violet)'} ${Math.min(34,5+Math.abs(d.dailyUnits)*5)}%,var(--hm-paper))"`)).join('');
    const dayGrid=dates?'<h3>Game days · paper units</h3><div class="hm-days">'+dates+'</div>':'';
    const reports=series.length?'<div class="hm-ledger">'+ledger()+'</div>':note(s.n?'No saved prices for this sample.':'No graded records in this window. Try a longer window or a different league.');
    return [nav+title+metrics+coverage+chart()+context()+help,
      '<h2>'+name+'</h2>'+reports+dayGrid+comparison()];
  }
  function short(date){
    const d=new Date(date+'T12:00Z');
    return Number.isFinite(+d)?(d.getUTCMonth()+1)+'/'+d.getUTCDate():date;
  }
  function ledger(){
    const day=series.find(x=>x.date===ui.date),rows=grouped.get(ui.date)||[];
    return `<div class="hm-between"><h3>${escape(ui.date)}</h3><b class="${tone(day.dailyUnits)}">${units(day.dailyUnits)}</b></div>
      ${note(rows.length+' graded · '+rows.filter(r=>P().profit(r)!=null).length+' priced · Expand a pick')}
      ${rows.map(r=>`<details><summary><b>${escape(r.matchup)}</b> · ${labels[r.market]} <strong class="${tone(P().profit(r))}">${escape(r.result)} ${units(P().profit(r))}</strong></summary>
        ${note('Final '+(r.final_away_score==null||r.final_home_score==null?'unavailable':escape(r.final_away_score)+'–'+escape(r.final_home_score))+' · '+stamp(r.starts_at))}
        ${ticket(r)}</details>`).join('')}`;
  }
  function comparison(){
    const market=ui.market==='headline'?'moneyline':ui.market;
    const pairs=P().benchmarks(selection,market).filter(x=>x.n);

    const rows=P().calibration(selection.filter(r=>r.market===market));
    return `<h3>${labels[market]} benchmark</h3>
      ${note('Paper ROI on identical games with both saved prices.')}
      ${!pairs.length?note('No matched prices for this sample.'):''}
      <div class="hm-bench"><div><span>Strategy</span><span>Pairs</span><span>Model</span><span>Baseline</span></div>
      ${pairs.map(p=>`<div><b>${escape(p.strategy)}</b><span>${p.n}</span><span>${pct(p.model.roi)}</span><span>${pct(p.baseline.roi)}</span></div>`).join('')}</div>
      ${rows.length?`<details><summary>${labels[market]} calibration${market==='moneyline'?'':' · Experimental'}</summary>${note('Mean prediction vs actual wins. Pushes excluded. Samples under 30 are especially noisy.')}
      <div class="hm-bench"><div><span>Band</span><span>Picks</span><span>Model</span><span>Won</span></div>
      ${rows.map(b=>`<div><span>${escape(b.label)}</span><span>${b.n}</span><span>${pct(b.expected)}</span><span>${pct(b.actual)}</span></div>`).join('')}</div></details>`:''}`;
  }
  function chart(){
    if(!series.length)return '';
    const high=Math.ceil(Math.max(0,...series.map(d=>d.units))),low=Math.floor(Math.min(0,...series.map(d=>d.units)));
    const ticks=[...new Set([high,low])];
    const y=t=>8+100*(high-t)/(high-low||1);
    const points=series.map((d,i)=>[(series.length===1?150:i*300/(series.length-1)).toFixed(2),y(d.units).toFixed(2)]);
    const index=series.findIndex(x=>x.date===ui.date);
    const [x,v]=points[index];
    return `<div class="hm-caption">Cumulative paper units · ${series.length>1?'Drag to inspect':'One priced day'}</div>
      <div class="hm-graph"><svg viewBox="0 0 300 116" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="hm-fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="100%" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
      <path d="M0 ${y(0)}H300" stroke="var(--hm-muted)" stroke-dasharray="4 4"/>
      ${series.length>1?`<polygon points="0,111 ${points.map(a=>a.join(',')).join(' ')} 300,111" fill="url(#hm-fill)"/>`:''}
      <polyline points="${points.map(a=>a.join(',')).join(' ')}" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" fill="none"/></svg>
      ${ticks.map(n=>`<span class="hm-scale" style="top:${y(n)/1.16}%">${sign(n,0)}</span>`).join('')}
      <i style="left:${x/3}%"><b style="top:${v/1.16}%"></b></i>
      <input type="range" min="0" max="${series.length-1}" value="${index}" aria-label="Inspect paper units by date" aria-valuetext="${escape(ui.date)} ${units(series[index].units)}" ${series.length===1?'disabled':''}></div>
      <div class="hm-between hm-caption"><span>${escape(series[0].date)}</span><span>${escape(series.at(-1).date)}</span></div>
      <div class="hm-between hm-read" aria-live="polite">${readout(series[index])}</div>`;
  }
  function readout(d){
    return `<b>${escape(short(d.date))}</b><span>Day ${units(d.dailyUnits)}</span><span>Total ${units(d.units)}</span>`;
  }
  function scrub(index){
    const d=series[index];if(!d)return;
    ui.date=d.date;
    const graph=host.querySelector('.hm-graph');
    const [x,y]=graph.querySelector('polyline').getAttribute('points').split(' ')[index].split(',');
    graph.querySelector('i').style.left=x/3+'%';
    graph.querySelector('i b').style.top=y/1.16+'%';
    graph.querySelector('input').value=index;
    graph.querySelector('input').setAttribute('aria-valuetext',d.date+' '+units(d.units));
    host.querySelector('.hm-read').innerHTML=readout(d);
    host.querySelector('.hm-ledger').innerHTML=ledger();
    host.querySelectorAll('[data-hm="day"]').forEach(b=>b.setAttribute('aria-pressed',String(b.value===d.date)));
  }
  function refresh(){
    if(!host?.open)return;
    cache=root.SportsHubCloudAI?.cached?.()||{};
    const versionFor=root.SportsHubNFLLive?.versionFor;
    records=versionFor&&P()&&A()&&Array.isArray(cache.rows)?P().select(cache.rows,{versionFor}):[];
    paint();
  }
  function paint(reset=false){
    const panes=host.querySelectorAll('.hm-pane');
    const old=document.activeElement;
    const wasGame=focusGame;
    const activeKey=old?.dataset.hm, activeValue=old?.value;
    observer?.disconnect();
    host.querySelectorAll('[data-hm="view"]').forEach(b=>b.setAttribute('aria-pressed',String(b.value===ui.view)));
    const parts=!records.length?['<h2>Saved history unavailable</h2>'+note('No current pregame records are loaded. This view updates with the existing cloud sync.')+context(),'']:ui.view==='market'?mapping():returns();
    panes.forEach((el,i)=>{el.innerHTML=parts[i];if(reset||i===1&&(focusGame!==wasGame||activeKey==='cell'))el.scrollTop=0;});
    if(reset)host.scrollTop=0;
    const plot=host.querySelector('.hm-plot');
    if(plot){alignMap();observer?.observe(plot);}
    if(activeKey&&old&&!old.isConnected)Array.from(host.querySelectorAll('[data-hm]')).find(b=>b.dataset.hm===activeKey&&b.value===activeValue)?.focus({preventScroll:true});
  }
  function tap(event){
    const b=event.target.closest('button[data-hm]');
    if(!b)return;
    const v=b.value;
    switch(b.dataset.hm){
      case 'close':host.close();return;
      case 'view':ui.view=v;paint(true);return;
      case 'point':if(!mapped[+v])return;ui.match=keyOf(mapped[+v].r);break;
      case 'vig':ui.raw=!!Number(v);break;
      case 'cell':[ui.league,ui.market]=v.split('-');ui.date=null;break;
      case 'day':scrub(series.findIndex(d=>d.date===v));host.querySelector('.hm-ledger').scrollIntoView({block:'nearest'});return;
      case 'lab':{
        const r=focusGame;host.close();
        const [away,home]=String(r.matchup).split(/\s+@\s+/);
        root.SportsHubDesk.openLab(r.sport,{id:String(r.event_id),date:r.starts_at,away:{abbr:away},home:{abbr:home}});
        return;
      }
      default:return;
    }
    const fromTable=b.closest('.hm-rank');
    paint();
    if(fromTable)host.querySelector('.hm-focus')?.scrollIntoView({block:'nearest'});
  }
  function create(){
    host=document.createElement('dialog');
    host.id='hub-models';
    host.setAttribute('aria-label','Model analysis');
    host.innerHTML=`<div class="hm-head">${button('close',0,'✕',null,'aria-label="Close model analysis" autofocus')}${button('view','market','Market map')}${button('view','returns','Returns')}</div>
      <div class="hm-pane hm-left"></div><div class="hm-pane hm-right"></div>`;
    host.addEventListener('click',tap);
    host.addEventListener('input',e=>{if(e.target.type==='range')scrub(+e.target.value);});
    host.addEventListener('change',e=>{
      const k=e.target.dataset.hmFilter;if(!k)return;
      if(k==='days'){ui.days=Number(e.target.value);ui.date=null;host.querySelector('.hm-right').scrollTop=0;}
      if(k==='sport'){ui.sport=e.target.value;ui.match=null;}
      paint();host.querySelector('[data-hm-filter]')?.focus({preventScroll:true});
    });
    host.addEventListener('load',e=>{if(e.target.matches?.('.hm-badge img'))e.target.parentElement.classList.add('hm-loaded');},true);
    host.addEventListener('close',()=>{observer?.disconnect();clearInterval(clock);});
    if(root.ResizeObserver)observer=new ResizeObserver(alignMap);
    document.body.appendChild(host);
  }
  function open(view='market',opts={}){
    if(!host)create();
    const scope=root.SportsHubDeskCore?.route(location.hash)?.aiSport;
    let off=[];
    try{
      const filters=JSON.parse(localStorage.getItem('sportshub:ticker:filter:v1')||'{}');
      if(Array.isArray(filters.off))off=filters.off.filter(v=>Object.hasOwn(sports,v));
    }catch{/* The saved model archive also works without local preferences. */}
    const sport=Object.hasOwn(sports,opts.sport||scope)?opts.sport||scope:'all';
    mapped=[];ui={off,view:view==='returns'?'returns':'market',sport,league:sport==='all'?'nfl':sport,days:30,market:'headline',raw:false};
    if(!host.open)host.showModal();
    host.querySelectorAll('.hm-pane').forEach(el=>{el.scrollTop=0;});
    refresh();
    if(opts.eventId!=null&&ui.view==='market'){
      const r=mapped?.find(x=>String(x.r.event_id)===String(opts.eventId));
      if(r){ui.match=keyOf(r.r);paint(true);}
    }
    host.scrollTop=0;
    clearInterval(clock);
    clock=setInterval(()=>{
      if(ui.view==='market'&&mapped?.some(x=>time(x.r)<=Date.now()))refresh();
    },30000);
  }
  function init(){
    const target=document.getElementById('ai-sub');
    if(target&&!document.getElementById('hm-launch')){
      target.insertAdjacentHTML('afterend','<div id="hm-launch"><button type="button" data-hub-models="market">Market map</button><button type="button" data-hub-models="returns">Return matrix</button></div>');
    }
    document.addEventListener('click',e=>{
      const b=e.target.closest('[data-hub-models]');
      if(b)open(b.dataset.hubModels,{sport:b.dataset.sport,eventId:b.dataset.eventId});
    });
    root.addEventListener('sportshub:cloud-ai',refresh);
    root.addEventListener('hashchange',()=>{if(host?.open)host.close();});
  }
  root.HubModels=Object.freeze({open,close:()=>host?.close()});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(window);
