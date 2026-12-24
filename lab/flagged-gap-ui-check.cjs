// Browser check (lab): a forecast saved with a quality flag never leads a card or takes a rank.
// Synthetic feeds only: three NFL games, the biggest gap on a "Provisional forecast".
// Usage: node lab/flagged-gap-ui-check.cjs [repo root] [screenshot folder]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..')), shots = process.argv[3];
const now = Date.now(), iso = ms => new Date(ms).toISOString();
const games = [['9001', 20, 'JAX', 'Jaguars', 'DAL', 'Cowboys', 160, 0.62, 0.382, ['Provisional forecast']], ['9002', 21, 'LAR', 'Rams', 'SEA', 'Seahawks', 145, 0.6, 0.405, []], ['9003', 22, 'TB', 'Buccaneers', 'ATL', 'Falcons', 105, 0.55, 0.5, []]];
const team = (abbr, name) => ({ id: String(100 + abbr.charCodeAt(0)), abbreviation: abbr, displayName: name, shortDisplayName: name, name });
const slate = { week: { number: 16 }, season: { type: 2, year: 2026 }, events: games.map(([id, h, a, an, b, bn, ml]) => ({ id, date: iso(now + h * 36e5), season: { year: 2026, type: 2 }, week: { number: 16 }, status: { type: { state: 'pre', shortDetail: 'Sun 1:00 PM', completed: false } },
  competitions: [{ date: iso(now + h * 36e5), competitors: [{ homeAway: 'home', score: '0', team: team(b, bn) }, { homeAway: 'away', score: '0', team: team(a, an) }], odds: [{ details: `${a} -2.5`, overUnder: 44.5, spread: 2.5, homeTeamOdds: { moneyLine: ml }, awayTeamOdds: { moneyLine: -ml - 20, favorite: true } }] }] })) };
const rows = games.map(([id, h, a, , b, bn, ml, p, mk, quality], i) => ({ id: i + 1, sport: 'nfl', market: 'moneyline', model_version: 'nfl-football-v1', app_version: 'v402', event_id: id, matchup: `${a} @ ${b}`, slate_date: iso(now + h * 36e5).slice(0, 10), starts_at: iso(now + h * 36e5),
  captured_at: iso(now - 864e5), provider: 'DraftKings', quality, result: 'pending', graded_at: null, confidence: Math.round(p * 100), line: null, projection: null, model_probability: p, market_probability: mk, price: ml, selection: bn, selection_home: true, tier: null, snapshot: { forecast: { margin: 4.5, total: 46 } } }));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith(path.sep)) p += 'index.html';
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); s.end(d); }); }).listen(0, '127.0.0.1');
(async () => {
  await new Promise(r => srv.once('listening', r));
  const origin = `http://127.0.0.1:${srv.address().port}`; let failed = 0;
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  for (const [w, h] of [[320, 690], [390, 844], [466, 677], [500, 720], [960, 676], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('**/*', r => { const u = new URL(r.request().url());
      if (u.origin === origin) return r.continue();
      if (u.pathname.endsWith('/football/nfl/scoreboard')) return r.fulfill({ json: slate });
      if (u.hostname.endsWith('supabase.co')) return r.fulfill({ json: u.pathname.endsWith('/ai_predictions') && !Number(u.searchParams.get('offset')) && !u.search.includes('graded_at=gt') ? rows : [] });
      return r.fulfill({ status: 503, contentType: 'application/json', body: '{}' }); });
    await pg.goto(`${origin}/#/home`); await pg.waitForSelector('.shx-spot', { timeout: 15000 }).catch(() => {}); await pg.waitForTimeout(1200);
    const today = await pg.evaluate(() => { const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; return { spot: t(document.querySelector('.shx-spot')), board: t(document.querySelector('.hubBoard .hubItem')),
      feet: [...document.querySelectorAll('#desk-agenda .desk-game')].map(g => `${t(g.querySelector('.desk-matchup'))} :: ${t(g.querySelector('.desk-read-foot'))}`), over: document.documentElement.scrollWidth > innerWidth,
      small: [...document.querySelectorAll('.desk-read-foot *, .shx-spot *')].filter(e => !e.children.length && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 11).length }; });
    if (shots && (w === 500 || w === 960)) { await pg.locator('.shx-spot').scrollIntoViewIfNeeded().catch(() => {}); await pg.screenshot({ path: path.join(shots, `today-${w}.png`) }); }
    await pg.evaluate(() => window.HubModels.open('market')); await pg.waitForTimeout(700);
    const map = await pg.evaluate(() => { const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '', box = document.querySelector('#hub-models'), rank = box.querySelector('.hm-rank');
      return { rows: [...rank.querySelectorAll('button')].map(t), focus: t(box.querySelector('.hm-focus h3')), clipped: [...rank.querySelectorAll('button > *')].filter(e => e.scrollWidth > e.clientWidth + 1).length, over: [...box.querySelectorAll('.hm-pane')].some(p => p.scrollWidth > p.clientWidth + 1) }; });
    await pg.evaluate(() => [...document.querySelectorAll('#hub-models .hm-rank button')].find(x => /JAX/.test(x.textContent))?.click()); await pg.waitForTimeout(300);
    const opened = await pg.evaluate(() => document.querySelector('#hub-models .hm-focus').textContent.replace(/\s+/g, ' '));
    if (shots && (w === 500 || w === 960)) { await pg.locator('#hub-models .hm-rank').scrollIntoViewIfNeeded().catch(() => {}); await pg.screenshot({ path: path.join(shots, `map-${w}.png`) }); }
    const foot = k => today.feet.find(f => f.includes(k)) || '';
    const checks = { spot: /Seahawks|SEA/.test(today.spot) && !/DAL|Cowboys/.test(today.spot), board: /^SEA model vs/.test(today.board), foot: /Provisional forecast/.test(foot('DAL')) && !!foot('SEA') && !/Provisional/.test(foot('SEA')),
      rank: map.rows.length === 3 && /LAR @ SEA.*19\.5/.test(map.rows[0]) && /TB @ ATL/.test(map.rows[1]) && /JAX @ DAL.*Not ranked/.test(map.rows[2]), focus: /Seahawks/.test(map.focus), opened: /Not ranked · Provisional forecast/.test(opened) && /23\.8/.test(opened),
      layout: !today.over && !today.small && !map.over && !map.clipped, errors: !errs.length };
    const bad = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k); if (bad.length) failed++;
    console.log(`${w}x${h} ${bad.length ? 'FAIL ' + bad.join(',') : 'PASS'}${bad.length || w === 500 ? ' :: ' + JSON.stringify({ spot: today.spot, board: today.board, feet: today.feet, rank: map.rows, clipped: map.clipped, over: [today.over, map.over], small: today.small, errs }) : ''}`);
    await ctx.close();
  }
  await b.close(); srv.close(); process.exit(failed ? 1 : 0);
})();
