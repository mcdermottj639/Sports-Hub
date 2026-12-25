// Browser check for the slate chip status words (lab). Synthetic only: a stub NFL slate and a stub
// Market Check snapshot. The real app page and CSS load; the strip is built by the app's own
// compactMarketsHTML and placed on a real slate card the way enrichSlate places it, because a
// stubbed browser has no model evidence to forecast from. Checks the words, text size, sideways
// scroll, background and page errors at six sizes in light and dark.
// Usage: node lab/market-words-ui-check.cjs [repo root] [screenshot.png]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const now = Date.now(), iso = ms => new Date(ms).toISOString();
const team = (abbr, name) => ({ id: abbr, abbreviation: abbr, displayName: name, shortDisplayName: name, name });
const ev = (id, date, away, home) => ({ id, date: iso(date), season: { year: 2026, type: 2 }, week: { number: 16 }, status: { type: { state: 'pre', shortDetail: 'Sun 1:00 PM', completed: false } },
  competitions: [{ date: iso(date), competitors: [{ homeAway: 'home', score: '0', team: home }, { homeAway: 'away', score: '0', team: away }], odds: [] }] });
const slate = { week: { number: 16 }, season: { type: 2, year: 2026 }, events: [ev('9003', now + 20 * 3600e3, team('PHI', 'Eagles'), team('DAL', 'Cowboys')), ev('9004', now + 22 * 3600e3, team('KC', 'Chiefs'), team('LV', 'Raiders'))] };
const SPORTS = ['nfl', 'cfb', 'nba', 'cbb', 'mlb'], MARKETS = ['moneyline', 'spread', 'total'];
const snap = over => ({ schema: 1, rules: 'market-check-v1', generatedAt: iso(now - 3600e3), gaps: [], leagues: SPORTS.map(sport => ({ sport, name: sport.toUpperCase(), units: MARKETS.map(market => ({
  sport, market, status: over[`${sport}|${market}`] || 'forecast', decidedBy: 'history', need: 50, have: 3, history: { picks: 200, close: { n: 200 }, clv: { n: 200, mean: 0.3 } } })) })) });
const doc = snap({ 'nba|spread': 'watch', 'nba|total': 'pass', 'nfl|total': 'pass', 'cfb|total': 'pass' });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith(path.sep)) p += 'index.html';
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); s.end(d); }); }).listen(0, '127.0.0.1');
(async () => {
  await new Promise(r => srv.once('listening', r));
  const origin = `http://127.0.0.1:${srv.address().port}`, fails = [];
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  for (const scheme of ['light', 'dark']) for (const [w, h] of [[320, 690], [390, 844], [466, 677], [676, 951], [960, 676], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', colorScheme: scheme });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('**/*', r => { const u = new URL(r.request().url());
      if (u.origin === origin) return u.pathname.endsWith('/data/market-check.json') ? r.fulfill({ json: doc }) : r.continue();
      if (u.pathname.endsWith('/football/nfl/scoreboard')) return r.fulfill({ json: slate });
      if (u.hostname.endsWith('supabase.co')) return r.fulfill({ json: [] });
      return r.fulfill({ status: 503, contentType: 'application/json', body: '{}' }); });
    await pg.goto(`${origin}/#/nfl`); await pg.waitForSelector('.game-card[data-gid]', { timeout: 15000 }).catch(() => {});
    await pg.waitForTimeout(1200);
    const got = await pg.evaluate(() => {
      const card = [...document.querySelectorAll('.game-card[data-gid]')].find(c => c.getClientRects().length);
      if (!card || typeof compactMarketsHTML !== 'function') return { none: true, ok: globalThis.SportsHubMarketStatus?.state().ok };
      card.querySelectorAll('.bb-strip').forEach(x => x.remove());
      const g = { id: card.dataset.gid, away: { abbr: 'BOS' }, home: { abbr: 'NYK' } }, strip = document.createElement('div'); strip.className = 'bb-strip';
      const p = { winner: { abbr: 'NYK', name: 'Knicks' }, homePick: true, conf: 61, projTotal: 230 };
      // NBA row: winner over the model's threshold (no Market Check badge), spread in a Watch unit, total in a Pass unit.
      strip.innerHTML = compactMarketsHTML({ g, sport: 'nba', p, info: { ou: 224.5, spread: -3 }, atsR: { label: 'NYK -3', qualifies: false }, totR: { side: 'OVER', line: 224.5, qualifies: true }, tier: 'best' });
      const hint = card.querySelector('.fc-game') || card.querySelector('.tap-hint'); if (hint) card.insertBefore(strip, hint); else card.appendChild(strip);
      strip.scrollIntoView({ block: 'center' });
      const cells = [...strip.querySelectorAll('.slate-market')].map(c => ({ t: c.querySelector('span').textContent, w: c.querySelector('small')?.textContent ?? null, r: c.getBoundingClientRect() }));
      const box = card.getBoundingClientRect();
      return { ok: globalThis.SportsHubMarketStatus?.state().ok, cells: cells.map(c => `${c.t}:${c.w}`), inside: cells.every(c => c.r.left >= box.left - 1 && c.r.right <= box.right + 1 && c.r.width > 40),
        small: [...strip.querySelectorAll('*')].filter(e => !e.children.length && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 11).length,
        over: document.documentElement.scrollWidth > innerWidth, bg: getComputedStyle(document.body).backgroundColor };
    });
    if (process.argv[3] && w === 390 && scheme === 'light') await pg.screenshot({ path: process.argv[3] });
    const checks = { card: !got.none, snapshot: got.ok === true, words: JSON.stringify(got.cells) === JSON.stringify(['Winner:Model gap', 'Spread:Watch', 'Total:null']),
      layout: got.inside && !got.over && !got.small && got.bg !== 'rgba(0, 0, 0, 0)', errors: !errs.length };
    const bad = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
    console.log(`${scheme} ${w}x${h} ${bad.length ? 'FAIL ' + bad.join(',') + ' :: ' + JSON.stringify({ got, errs }).slice(0, 500) : 'PASS'}`);
    if (bad.length) fails.push(`${scheme} ${w}`);
    await ctx.close();
  }
  await b.close(); srv.close(); process.exit(fails.length ? 1 : 0);
})();
