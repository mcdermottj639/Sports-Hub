// Browser check: a saved quality flag shows beside the gap in Market Check's upcoming game.
// The first upcoming game's winner pick gets a synthetic flag in the served data file only.
// Usage: node lab/market-check-flag-ui-check.cjs <repo root>   (serves the files itself, network blocked)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2] || path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, s) => {
  const p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(p, (e, d) => {
    if (e) { s.writeHead(404); return s.end(); }
    if (p.endsWith(path.join('data', 'market-check.json'))) {
      const doc = JSON.parse(d); doc.generatedAt = new Date().toISOString();
      const g = doc.upcoming.find(x => x.markets.moneyline && !/\/|\bTBD\b/i.test(x.matchup));
      g.markets.moneyline.flags = ['Provisional forecast'];
      d = Buffer.from(JSON.stringify(doc));
    }
    s.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); s.end(d);
  });
}).listen(0);
const port = srv.address().port;
(async () => {
  let bad = 0;
  for (const theme of ['light', 'dark']) for (const [w, h] of [[320, 690], [390, 844], [466, 677], [960, 676], [1280, 800]]) {
    const b = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const pg = await b.newPage({ viewport: { width: w, height: h } });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('**/*', r => (r.request().url().startsWith(`http://127.0.0.1:${port}`) ? r.continue() : r.abort()));
    await pg.addInitScript(t => { try { localStorage.setItem('sportshub:appearance', t); } catch (e) {} }, theme);
    await pg.goto(`http://127.0.0.1:${port}/market-check.html`);
    await pg.waitForSelector('.mc-game');
    for (const el of await pg.$$('.mc-game')) { await el.click(); if (await pg.$('.mc-flag')) break; }
    const r = await pg.evaluate(() => {
      const f = [...document.querySelectorAll('.mc-flag')];
      const vis = f.filter(e => e.getClientRects().length);
      return { flags: f.length, text: vis[0]?.textContent || '', size: vis[0] ? parseFloat(getComputedStyle(vis[0]).fontSize) : 0,
        right: vis[0] ? vis[0].getBoundingClientRect().right : 0, over: document.documentElement.scrollWidth > innerWidth, w: innerWidth };
    });
    const ok = !errs.length && r.flags === 1 && /Provisional forecast · not ranked/.test(r.text) && r.size >= 11 && !r.over && r.right <= r.w;
    console.log(`${theme} ${w}x${h} ${ok ? 'PASS' : 'FAIL'} ${JSON.stringify(r)} errors=${errs.length}`);
    if (!ok) bad++;
    await b.close();
  }
  srv.close(); process.exit(bad ? 1 : 0);
})();
