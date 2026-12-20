const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.argv[2];
const srv=http.createServer((q,s)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){s.writeHead(404);return s.end();}const ext=path.extname(p);s.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'}[ext]||'application/octet-stream'});s.end(d);});}).listen(0);
const port=srv.address().port;
const mk=(i,sp,m,sel,home,line,res)=>({id:i,event_id:'50'+i,sport:sp,market:m,model_version:sp==='nba'?'nba-v1':'nfl-football-v1',app_version:'v397',matchup:'BOS @ NYK',slate_date:'2026-12-10',starts_at:`2026-12-${10+i%5}T00:30:00+00:00`,captured_at:'2026-12-09T18:00:00+00:00',selection:sel,selection_home:home,confidence:null,tier:null,price:-110,line,projection:null,model_probability:0.55,market_probability:0.52,provider:'DraftKings',quality:[],snapshot:{},result:res,home_score:110,away_score:100,settled_at:'2026-12-11T05:00:00Z'});
const rows=[mk(1,'nba','spread','NYK -4.5',true,-4.5,'win'),mk(2,'nba','total','OVER 220.5',null,220.5,'loss'),mk(3,'nfl','spread','NYK -3',true,-3,'win'),...Array.from({length:32},(_,i)=>({...mk(10+i,i%2?'nba':'cbb','moneyline','NYK',true,null,i%3?'win':'loss'),price:-150,model_version:i%2?'nba-v1':'cbb-v1'}))];
(async()=>{const b=await chromium.launch();let fails=[];
for(const [w,h] of [[320,690],[466,677],[960,676],[1280,800],[390,844]]){
 const pg=await b.newPage({viewport:{width:w,height:h}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.route('**/*',r=>{const u=r.request().url();
  if(u.includes('supabase.co')){ if(u.includes('ai_predictions'))return r.fulfill({json:u.includes('offset=0')||!u.includes('offset')?rows:[]});
   if(u.includes('betting_quote_snapshots')){const e=(u.match(/event_id=eq\.(\d+)/)||[])[1];const st=rows.find(x=>x.event_id===e)?.starts_at;
     return r.fulfill({json:[{market:'spread',line:-6,provider_name:'DraftKings',observed_at:new Date(Date.parse(st)-10*60000).toISOString()},{market:'total',line:222.5,provider_name:'DraftKings',observed_at:new Date(Date.parse(st)-10*60000).toISOString()},{market:'moneyline',line:null,home_price:-180,away_price:155,provider_name:'DraftKings',observed_at:new Date(Date.parse(st)-10*60000).toISOString()}]});}
   return r.fulfill({json:[]});}
  if(u.startsWith(`http://127.0.0.1:${port}`))return r.continue(); return r.abort();});
 await pg.goto(`http://127.0.0.1:${port}/#/models/all/results`);await pg.waitForTimeout(4000);
 const info=await pg.evaluate(()=>{const d=[...document.querySelectorAll('details.ph-detail')].find(x=>/Closing line value/.test(x.textContent));if(d)d.open=true;
  const small=d?[...d.querySelectorAll('*')].filter(x=>x.children.length===0&&x.textContent.trim()&&parseFloat(getComputedStyle(x).fontSize)<11).length:0;
  return {found:!!d,small,txt:d?d.textContent.replace(/\s+/g,' '):'',ov:document.documentElement.scrollWidth>innerWidth,bg:getComputedStyle(document.body).backgroundColor};});
 const ok=info.found&&/NBA/.test(info.txt)&&/Moneyline · avg CLV · 32 picks/.test(info.txt)&&/[+-]\d+\.\d\d chance pts/.test(info.txt)&&/not shown yet \(n=2, needs 30\)/.test(info.txt)&&info.small===0&&!info.ov&&!errs.length&&info.bg!=='rgba(0, 0, 0, 0)';
 console.log(`${w}x${h} ${ok?'PASS':'FAIL'} found=${info.found} overflow=${info.ov} errors=${errs.length} small=${info.small} bg=${info.bg} :: ${info.txt.slice(0,160)}`);if(!ok)fails.push(w);await pg.close();}
await b.close();srv.close();process.exit(fails.length?1:0);})();
