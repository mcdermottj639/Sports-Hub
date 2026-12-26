// Layout checks for the December review fixes. duo-posture-browser.cjs runs them, so CI does too.
// Real page and real stylesheets. The games, odds and lineup are made-up fixtures.
const assert=require('node:assert/strict');
const {L}=require('./fixtures/matchup-hq-week7.json');

const HOUR=3600000;
const LOGO='<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><circle cx="24" cy="24" r="22"/></svg>';
const team=(abbr,extra={})=>({id:abbr,abbreviation:abbr,displayName:abbr,shortDisplayName:abbr,name:abbr,...extra});
const game=(id,hours,away,home,tv)=>{const date=new Date(Date.now()+hours*HOUR).toISOString();
  return {id,date,season:{year:2026,type:2},week:{number:16},status:{type:{state:'pre',shortDetail:'Scheduled',completed:false}},
    competitions:[{date,broadcasts:[{market:'national',names:[tv]}],
      odds:[{provider:{name:'DraftKings'},details:home+' -3.5',spread:-3.5,overUnder:44.5,homeTeamOdds:{favorite:true,moneyLine:-180},awayTeamOdds:{moneyLine:150}}],
      competitors:[{homeAway:'home',score:'0',team:team(home)},{homeAway:'away',score:'0',team:team(away)}]}]};};
const slate={week:{number:16},season:{type:2,year:2026},events:[
  game('8001',20,'HOU','PHI','Prime Video'),game('8002',21,'GB','CHI','Netflix'),game('8003',22,'BUF','DEN','Netflix'),
  game('8004',23,'WSH','MIN','Prime Video'),game('8005',24,'TB','DET','Prime Video')]};
// As long as the real saved record was on Dec 24, 2026: 476–450–10P.
const tally=()=>{const out={};
  for(const [market,flags,w,l,p] of [['ml',{},810,367,0],['ats',{a:1},476,450,10],['tot',{t:1},445,518,5]])
    for(let i=0;i<w+l+p;i++)out[market+i]={s:'cfb',...flags,...(i<w?{c:1}:i<w+l?{c:0}:{c:null,pu:1}),
      q:{v:'v239',at:'2026-11-01T10:00:00Z',start:'2026-11-01T20:00:00Z',price:-110}};
  return out;};

module.exports=async({browser,origin,check})=>{
  const open=async({width=390,height=844,dark=false,league=false,hash=''}={})=>{
    const context=await browser.newContext({viewport:{width,height},isMobile:width<761,hasTouch:width<761,serviceWorkers:'block',timezoneId:'America/New_York'});
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(([dark,league])=>{
      if(dark)localStorage.setItem('sportshub:appearance','dark');
      if(!league)return;
      localStorage.setItem('sportshub:cfg',JSON.stringify({at:Date.now(),configured:{football:true}}));
      localStorage.setItem('sportshub:league:football',JSON.stringify({...league,syncedAt:Date.now(),coreSyncedAt:Date.now()}));
    },[dark,league&&L]);
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin===origin)return route.continue();
      if(u.pathname.endsWith('/football/nfl/scoreboard'))return route.fulfill({json:slate});
      // Team logos must load: a missing image takes no room and hides a squeezed name.
      if(route.request().resourceType()==='image')return route.fulfill({contentType:'image/svg+xml',body:LOGO});
      return route.fulfill({status:503,contentType:'application/json',body:'{"error":"disabled in test"}'});
    });
    await page.goto(origin+'/'+hash,{waitUntil:'load'});
    return {context,page,errors};
  };
  const resize=async(page,width,height)=>{await page.setViewportSize({width,height});await page.waitForTimeout(250);};
  // Text wider than the box that clips it.
  const cut=(page,selector)=>page.evaluate(s=>[...document.querySelectorAll(s)].filter(e=>e.scrollWidth>e.clientWidth).map(e=>`${e.textContent.trim()} ${e.clientWidth}/${e.scrollWidth}`),selector);
  // Lines a piece of text takes on screen.
  const lines=(page,selector)=>page.evaluate(s=>[...document.querySelectorAll(s)].map(e=>{const r=document.createRange();r.selectNodeContents(e);
    return [e.textContent.trim(),new Set([...r.getClientRects()].map(b=>Math.round(b.top))).size];}),selector);
  const contrast=(page,selector)=>page.evaluate(s=>{
    const light=c=>{const [r,g,b]=c.match(/[\d.]+/g).slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b;};
    const e=document.querySelector(s);let p=e;while(/^(rgba\(.*, 0\)|transparent)$/.test(getComputedStyle(p).backgroundColor))p=p.parentElement;
    const a=light(getComputedStyle(e).color),b=light(getComputedStyle(p).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  },selector);

  {const {context,page,errors}=await open();
    await page.locator('.hubStrip [data-hub="select:nfl:8005"]').waitFor();
    await check('December review: a long TV name never cuts a team name in the score strip',async()=>{
      for(const w of [390,320,373,676,960]){await resize(page,w,720);assert.deepEqual(await cut(page,'.hubStrip .hubRow > span'),[],`${w}px`);}
    });
    await check('December review: a Watch or Edge label keeps the model bars and the biggest gap',async()=>{
      await page.evaluate(events=>{
        const rows=events.map(e=>({sport:'nfl',market:'moneyline',model_version:'nfl-football-v1',event_id:e.id,result:'pending',selection_home:true,
          selection:e.competitions[0].competitors[0].team.name,confidence:72,model_probability:.72,market_probability:.62,price:-180,
          captured_at:new Date(Date.now()-3600000).toISOString(),starts_at:e.date,snapshot:{}}));
        window.SportsHubCloudAI={...window.SportsHubCloudAI,cached:()=>({at:Date.now(),rows,run:null}),maps:()=>({tally:{},pending:{}})};
      },slate.events);
      for(const [status,label,bars] of [['forecast','ML',5],['watch','ML · Watch',5],['edge','ML · Edge',5],['pass','ML',0]]){
        await page.evaluate(status=>{window.SportsHubMarketStatus.set({schema:1,rules:'market-check-v1',generatedAt:new Date().toISOString(),leagues:[{sport:'nfl',units:[{market:'moneyline',status}]}]});
          window.dispatchEvent(new CustomEvent('sportshub:cloud-ai'));},status);
        await page.waitForTimeout(400);
        assert.deepEqual(await page.evaluate(()=>({label:document.querySelector('#desk-agenda .desk-chip small')?.textContent,
          bars:document.querySelectorAll('#desk-agenda .shx-mvm').length,gap:!!document.querySelector('.shx-spot')})),{label,bars,gap:bars>0},status);
      }
    });
    await check('December review: the model record tiles show whole records',async()=>{
      await page.evaluate(t=>{window.SportsHubCloudAI={...window.SportsHubCloudAI,cached:()=>({at:Date.now(),rows:[],run:null}),maps:()=>({tally:t,pending:{}})};window.SportsHubDesk.paintBrief();},tally());
      await page.waitForFunction(()=>[...document.querySelectorAll('.shx-rec .dk-val')].map(e=>e.textContent).join(' ')==='810–367 476–450–10P 445–518–5P');
      for(const w of [390,320,373,466,500,676,960]){await resize(page,w,720);assert.deepEqual(await cut(page,'.shx-rec .dk-val'),[],`${w}px`);}
    });
    await check('December review: the count tiles show whole labels',async()=>{
      for(const w of [500,320,390,466,676,960]){await resize(page,w,720);assert.deepEqual(await cut(page,'#desk-stats .desk-stat > *'),[],`${w}px`);}
    });
    await check('December review: two ranked teams and a score fit a narrow league card',async()=>{
      await page.evaluate(()=>{
        const side=(abbr,rank,score)=>({abbr,name:abbr,rank,score,logo:null});
        const host=document.createElement('div');host.id='review-cards';host.style.cssText='position:fixed;inset:0 auto auto 0;width:282px;z-index:99';
        host.append(gameCard('cfb',{id:'1',state:'post',date:'2026-12-19T17:00Z',away:side('IOWA',11,'25'),home:side('TENN',6,'24')}));
        document.getElementById('home').append(host);});
      for(const [name,n] of await lines(page,'#review-cards .slate-matchup b'))assert.equal(n,1,`${name} takes ${n} lines`);
      assert.deepEqual(await cut(page,'#review-cards .slate-matchup'),[]);
      await page.evaluate(()=>document.getElementById('review-cards').remove());
    });
    await check('December review: no page errors on Today',async()=>assert.deepEqual(errors,[]));
    await context.close();}

  {const {context,page,errors}=await open({dark:true,hash:'#/matchup-lab'});
    // The market grid as matchup-context.js writes it, and one Market Check cell as performance-ui.js writes it.
    await page.evaluate(()=>{const add=(id,html)=>{const p=document.getElementById(id);p.insertAdjacentHTML('beforeend',html);};
      add('matchup-lab',`<div id="review-lab" class="mc-market-grid" style="background:var(--hub-paper)">${['ML','Spread','Total'].map(n=>`<section class="mc-market"><div class="mc-market-title"><h4>${n}</h4></div><div class="mc-compare"><div><strong>PHI +7</strong></div><div><strong>HOU −7</strong></div></div><p class="mc-gap">Model: HOU by 2.1</p></section>`).join('')}</div>
        <table id="review-mc" class="ph-mc-table" style="background:var(--hub-paper)"><tr><td class="ph-mc ph-mc-pass"><b>Pass</b><small>13/50</small></td><td class="ph-mc ph-mc-none"><b>No read</b></td></tr></table>`);});
    await check('December review: Matchup Lab market labels stay on one line',async()=>{
      for(const w of [320,390,500,960]){await resize(page,w,720);
        assert.deepEqual(await lines(page,'#review-lab .mc-market-title h4'),[['ML',1],['Spread',1],['Total',1]],`${w}px`);}
    });
    await check('December review: Matchup Lab and Market Check text is readable in dark mode',async()=>{
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.hubTheme),'dark');
      for(const s of ['#review-lab .mc-gap','#review-mc .ph-mc-pass b','#review-mc .ph-mc-pass small','#review-mc .ph-mc-none b']){
        const c=await contrast(page,s);assert.ok(c>=4.5,`${s} ${c.toFixed(2)}:1`);}
    });
    await check('December review: no page errors in the Matchup Lab',async()=>assert.deepEqual(errors,[]));
    await context.close();}

  {const {context,page}=await open({league:true,hash:'#/fantasy'});
    await page.locator('#fantasy-football:has([data-hf-root]) > .pp-hero').waitFor();
    await check('December review: the Fantasy header keeps its text off the card border',async()=>{
      for(const w of [320,390,500,960]){await resize(page,w,720);
        const gap=await page.evaluate(()=>{const card=document.querySelector('#fantasy-football > .pp-hero'),b=card.getBoundingClientRect();
          return Math.min(...[...card.querySelectorAll('.pp-kicker, .muted, button')].map(e=>e.getBoundingClientRect()).filter(r=>r.width).flatMap(r=>[r.left-b.left,b.right-r.right,r.top-b.top,b.bottom-r.bottom]));});
        assert.ok(gap>=10,`${w}px: ${gap}px from the border`);}
    });
    await context.close();}
};
