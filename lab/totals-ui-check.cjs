// Browser check for the "Football totals test" block in Models > Performance.
// Usage: NODE_PATH=/opt/npm-tools/node_modules node lab/totals-ui-check.cjs REPO_ROOT [SCREENSHOT_DIR]
// Synthetic picks only; every request that leaves this machine is blocked.
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || '.'), shots = process.argv[3];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; if (!p.startsWith(root)) { s.writeHead(403); return s.end(); } fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); s.end(d); }); }).listen(0);
const port = srv.address().port, home = `http://127.0.0.1:${port}`;
const mk = (i) => { const nfl = i % 2, m = ['moneyline', 'spread', 'total'][i % 3]; return { id: i, event_id: '70' + i, sport: nfl ? 'nfl' : 'cfb', market: m, model_version: nfl ? 'nfl-football-v1' : 'v239', app_version: 'v399', matchup: nfl ? 'NYG @ PHI' : 'TTU @ UTAH', slate_date: '2026-11-08', starts_at: `2026-11-${String(1 + i % 27).padStart(2, '0')}T18:00:00+00:00`, captured_at: '2026-10-20T18:00:00+00:00', selection: m === 'total' ? 'UNDER 45.5' : 'Philadelphia Eagles', selection_home: m === 'total' ? null : true, confidence: null, tier: null, price: -110, line: m === 'moneyline' ? null : m === 'total' ? 45.5 : -3, projection: m === 'moneyline' ? null : m === 'total' ? 43 : 5, model_probability: m === 'moneyline' ? 0.6 : null, market_probability: 0.5, provider: 'DraftKings', quality: [], snapshot: {}, result: i % 5 < 2 ? 'win' : 'loss' }; };
const rows = Array.from({ length: 180 }, (_, i) => mk(i + 1));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); let bad = 0;
  for (const [w, h] of [[320, 690], [390, 844], [466, 677], [960, 676], [1280, 800]]) for (const [route, leagues] of [['all', 2], ['nfl', 1], ['cfb', 1], ['nba', 0]]) {
    const pg = await b.newPage({ viewport: { width: w, height: h } }); const errs = [], left = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.route('**/*', (r) => { const u = r.request().url(); if (u.includes('supabase.co')) return r.fulfill({ json: u.includes('ai_predictions') && (u.includes('offset=0') || !u.includes('offset')) ? rows : [] }); if (u.startsWith(home) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); left.push(u); return r.abort(); });
    await pg.goto(`${home}/#/models/${route}/results`); await pg.waitForTimeout(3500);
    const i = await pg.evaluate(() => {
      const d = document.querySelector('[data-ph-totals-lab]'); if (!d) return { found: false, ov: document.documentElement.scrollWidth > innerWidth };
      const closed = !d.open; d.open = true; d.scrollIntoView({ block: 'center' }); const box = d.querySelector('.ph-table-wrap');
      return { found: true, closed, txt: d.textContent.replace(/\s+/g, ' '), cols: d.querySelectorAll('thead th').length - 1, rows: d.querySelectorAll('tbody tr').length,
        small: [...d.querySelectorAll('*')].filter((x) => parseFloat(getComputedStyle(x).fontSize) < 11).length, tableFits: box.scrollWidth <= box.clientWidth + 1, ov: document.documentElement.scrollWidth > innerWidth, tap: d.querySelector('summary').getBoundingClientRect().height };
    });
    const ok = !errs.length && !i.ov && (leagues ? i.found && i.closed && i.cols === leagues && i.rows === 5 && !i.small && i.tableFits && i.tap >= 44 && /lab measurement, not a bet/.test(i.txt) && /none of them picks a side/.test(i.txt) : !i.found);
    if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${w}x${h} ${route} found=${i.found} columns=${i.cols ?? 0} table fits=${i.tableFits ?? '-'} sideways scroll=${i.ov} small text=${i.small ?? 0} errors=${errs.length}${errs[0] ? ' ' + errs[0].slice(0, 120) : ''}`);
    if (shots && route === 'all' && (w === 390 || w === 960)) await pg.screenshot({ path: path.join(shots, `totals-test-${w}.png`) });
    await pg.close();
  }
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
