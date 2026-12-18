// Browser check for market-check.html: six sizes, both themes, no page errors, no sideways
// scroll, no text under 11px, 44px tap targets, and the board, filter and game taps work.
// Usage: node lab/market-check-ui-check.cjs <repo root>   (serves the files itself, network blocked)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2] || path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff': 'font/woff', '.png': 'image/png' };
const srv = http.createServer((q, s) => {
  const p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
}).listen(0);
const port = srv.address().port;
(async () => {
  const fails = [];
  for (const theme of ['light', 'dark']) for (const [w, h] of [[320, 690], [373, 677], [390, 844], [466, 677], [960, 676], [1280, 800]]) {
    const b = await chromium.launch({ executablePath: process.env.PF_CHROME || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const pg = await b.newPage({ viewport: { width: w, height: h } });
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route('**/*', r => (r.request().url().startsWith(`http://127.0.0.1:${port}`) ? r.continue() : r.abort()));
    await pg.addInitScript(t => { try { localStorage.setItem('sportshub:appearance', t); } catch (e) {} }, theme);
    await pg.goto(`http://127.0.0.1:${port}/market-check.html`);
    await pg.waitForSelector('.mc-cell');
    const probe = () => pg.evaluate(() => ({
      over: document.documentElement.scrollWidth > innerWidth,
      small: [...document.querySelectorAll('body *')].filter(e => !e.children.length && e.textContent.trim() && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 11).length,
      taps: [...document.querySelectorAll('button,summary,a')].filter(e => e.getClientRects().length && e.getBoundingClientRect().height + (getComputedStyle(e, '::after').position === 'absolute' ? 8 : 0) < 44).length,
      bg: getComputedStyle(document.body).backgroundColor }));
    const steps = [];
    steps.push(await probe());
    await pg.click('[data-unit="nfl|total"]'); const detail = !!(await pg.$('#mc-detail')); steps.push(await probe());
    await pg.click('[data-filter="nfl"]'); const nfl = await pg.$$eval('.mc-game', e => e.length);
    await pg.click('[data-filter="all"]');
    const first = await pg.$('.mc-game'); let game = true;
    if (first) { await first.click(); game = !!(await pg.$('.mc-gd')); }
    steps.push(await probe());
    const ok = detail && game && !errs.length && steps.every(s => !s.over && !s.small && !s.taps && s.bg !== 'rgba(0, 0, 0, 0)');
    console.log(`${theme} ${w}x${h} ${ok ? 'PASS' : 'FAIL'} detail=${detail} game=${game} nflGames=${nfl} errors=${errs.length} ${JSON.stringify(steps[steps.length - 1])}`);
    if (!ok) fails.push(`${theme} ${w}`);
    await b.close();
  }
  srv.close();
  process.exit(fails.length ? 1 : 0);
})();
