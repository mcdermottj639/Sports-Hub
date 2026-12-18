const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.argv[2];
const srv=http.createServer((q,s)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){s.writeHead(404);return s.end();}const ext=path.extname(p);s.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'}[ext]||'application/octet-stream'});s.end(d);});}).listen(0);
const port=srv.address().port;
const mk=(i)=>{const after=i%2,pm=0.52+(i%9)*0.04,pk=pm-0.12+(i%4)*0.06,d=String(1+i%27).padStart(2,'0');return {id:i,event_id:'60'+i,sport:'nba',market:'moneyline',model_version:'nba-v1',app_version:'v397',matchup:'BOS @ NYK',slate_date:'2026-12-10',starts_at:`2026-${after?12:11}-${after?String(1+i%16).padStart(2,'0'):d}T00:30:00+00:00`,captured_at:'2026-10-09T18:00:00+00:00',selection:'New York Knicks',selection_home:true,confidence:null,tier:null,price:i%3?-140:125,line:null,projection:null,model_probability:pm,market_probability:pk,provider:'DraftKings',quality:[],snapshot:{},result:i%5<3?'win':'loss'};};
const rows=Array.from({length:300},(_,i)=>mk(i+1));
(async()=>{const b=await chromium.launch();let fails=[];
for(const [w,h] of [[320,690],[466,677],[960,676],[1280,800],[390,844]]){
 const pg=await b.newPage({viewport:{width:w,height:h}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.route('**/*',r=>{const u=r.request().url();
  if(u.includes('supabase.co')){ if(u.includes('ai_predictions'))return r.fulfill({json:u.includes('offset=0')||!u.includes('offset')?rows:[]});
   if(u.includes('betting_quote_snapshots')){const e=(u.match(/event_id=eq\.(\d+)/)||[])[1];const st=rows.find(x=>x.event_id===e)?.starts_at;
     return r.fulfill({json:[{market:'spread',line:-6,provider_name:'DraftKings',observed_at:new Date(Date.parse(st)-10*60000).toISOString()},{market:'total',line:222.5,provider_name:'DraftKings',observed_at:new Date(Date.parse(st)-10*60000).toISOString()}]});}
   return r.fulfill({json:[]});}
  if(u.startsWith(`http://127.0.0.1:${port}`))return r.continue(); return r.abort();});
 await pg.goto(`http://127.0.0.1:${port}/#/models/all/results`);await pg.waitForTimeout(4000);
 const info=await pg.evaluate(()=>{const d=[...document.querySelectorAll('details.ph-detail')].find(x=>/Model vs market/.test(x.querySelector('summary').textContent));if(d){d.open=true;d.scrollIntoView();}
  return {found:!!d,txt:d?d.textContent.replace(/\s+/g,' ').slice(0,420):'',rows:d?d.querySelectorAll('tbody tr').length:0,small:d?[...d.querySelectorAll('*')].filter(x=>parseFloat(getComputedStyle(x).fontSize)<11).length:0,ov:document.documentElement.scrollWidth>innerWidth,bg:getComputedStyle(document.body).backgroundColor};});
 const ok=info.found&&/lab measurement, not a bet/.test(info.txt)&&/\d\.\d{3} vs \d\.\d{3}/.test(info.txt)&&info.rows===4&&info.small===0&&!info.ov&&!errs.length&&info.bg!=='rgba(0, 0, 0, 0)';
 if(process.argv[3]&&w===390)await pg.screenshot({path:process.argv[3]});console.log(`rows=${info.rows} small=${info.small} ${w}x${h} ${ok?'PASS':'FAIL'} found=${info.found} overflow=${info.ov} errors=${errs.length} bg=${info.bg} :: ${info.txt.slice(0,300)}`);if(!ok)fails.push(w);await pg.close();}
await b.close();srv.close();process.exit(fails.length?1:0);})();
