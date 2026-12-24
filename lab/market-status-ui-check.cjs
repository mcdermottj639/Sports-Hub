// Browser check for the Market Check wiring in the app (lab). Synthetic feeds only: a stub NFL
// slate, stub saved picks and a stub status snapshot. Checks Today rows, the ticker and the
// Performance status table at five sizes for three snapshots: starting point (Watch + Pass),
// a synthetic Edge, and a missing snapshot (nothing may be marked).
// Usage: node lab/market-status-ui-check.cjs [repo root] [screenshot.png]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const now = Date.now(), iso = ms => new Date(ms).toISOString();
const team = (abbr, name) => ({ id: abbr, abbreviation: abbr, displayName: name, shortDisplayName: name, name });
const ev = (id, date, away, home) => ({ id, date: iso(date), season: { year: 2026, type: 2 }, week: { number: 16 }, status: { type: { state: 'pre', shortDetail: 'Sun 1:00 PM', completed: false } },
  competitions: [{ date: iso(date), competitors: [{ homeAway: 'home', score: '0', team: home }, { homeAway: 'away', score: '0', team: away }], odds: [{ details: `${home.abbreviation} -2.5`, overUnder: 41.5 }] }] });
const games = [['9003', now + 20 * 3600e3, team('PHI', 'Eagles'), team('DAL', 'Cowboys')], ['9004', now + 22 * 3600e3, team('KC', 'Chiefs'), team('LV', 'Raiders')]];
const slate = { week: { number: 16 }, season: { type: 2, year: 2026 }, events: games.map(g => ev(...g)) };
let id = 0;
const pick = (g, market, o) => ({ id: ++id, sport: 'nfl', market, model_version: 'nfl-football-v1', app_version: 'v397', event_id: g[0], matchup: `${g[2].abbreviation} @ ${g[3].abbreviation}`,
  slate_date: iso(g[1]).slice(0, 10), starts_at: iso(g[1]), captured_at: iso(now - 86400e3), provider: 'DraftKings', quality: [], result: 'pending', graded_at: null, confidence: null, line: null, projection: null,
  model_probability: null, market_probability: null, snapshot: { forecast: { margin: 4.5, total: 46 } }, ...o });
const rows = games.flatMap(g => [
  pick(g, 'moneyline', { selection: `${g[3].displayName}`, selection_home: true, tier: 'alert', price: 120, confidence: 61, model_probability: 0.61, market_probability: 0.44 }),
  pick(g, 'spread', { selection: `${g[3].abbreviation} -2.5`, selection_home: true, tier: null, price: -110, line: -2.5, projection: 4.5 }),
  pick(g, 'total', { selection: 'OVER 41.5', tier: 'best', price: -110, line: 41.5, projection: 46 }),
]);
const SPORTS = ['nfl', 'cfb', 'nba', 'cbb', 'mlb'], MARKETS = ['moneyline', 'spread', 'total'];
const snap = over => ({ schema: 1, rules: 'market-check-v1', generatedAt: iso(now - 3600e3), gaps: [], leagues: SPORTS.map(sport => ({ sport, name: sport.toUpperCase(), units: MARKETS.map(market => ({ sport, market,
  status: over[`${sport}|${market}`] || 'forecast', decidedBy: 'history', need: 50, have: 3, history: { picks: 200, close: { n: sport === 'cbb' ? 12 : 200 }, clv: { n: 200, mean: 0.3 } }, forward: { picks: 0, close: { n: 0 }, clv: { mean: null } } })) })) });
const CASES = { start: snap({ 'nfl|spread': 'watch', 'nfl|total': 'pass' }), edge: snap({ 'nfl|moneyline': 'edge', 'nfl|spread': 'watch', 'nfl|total': 'pass' }), missing: null };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith(path.sep)) p += 'index.html';
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); s.end(d); }); }).listen(0, '127.0.0.1');
(async () => {
  await new Promise(r => srv.once('listening', r));
  const origin = `http://127.0.0.1:${srv.address().port}`, fails = [];
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  for (const [name, doc] of Object.entries(CASES)) for (const [w, h] of [[320, 690], [390, 844], [466, 677], [960, 676], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('**/*', r => { const u = new URL(r.request().url());
      if (u.origin === origin) { if (u.pathname.endsWith('/data/market-check.json')) return doc ? r.fulfill({ json: doc }) : r.fulfill({ status: 404, body: '' }); return r.continue(); }
      if (u.pathname.endsWith('/football/nfl/scoreboard')) return r.fulfill({ json: slate });
      if (u.hostname.endsWith('supabase.co')) { if (u.pathname.endsWith('/ai_predictions')) { const off = Number(u.searchParams.get('offset') || 0), pend = u.search.includes('result=eq.pending');
          return r.fulfill({ json: off ? [] : u.search.includes('graded_at=gt') ? [] : pend || u.search.includes('select=*') ? rows : rows }); } return r.fulfill({ json: [] }); }
      return r.fulfill({ status: 503, contentType: 'application/json', body: '{}' }); });
    await pg.goto(`${origin}/#/home`); await pg.waitForSelector('.desk-game .desk-chip', { timeout: 15000 }).catch(() => {});
    await pg.waitForTimeout(1500);
    const today = await pg.evaluate(() => { const chips = [...document.querySelectorAll('#desk-agenda .desk-game')].map(g => [...g.querySelectorAll('.desk-chip')].map(c => ({ t: c.textContent.replace(/\s+/g, ' ').trim(), hot: c.classList.contains('hot'), off: c.classList.contains('off') })));
      return { chips, strip: document.querySelector('.desk-slate-strip')?.textContent.replace(/\s+/g, ' ') || '', badges: [...document.querySelectorAll('#desk-agenda .desk-badge')].map(x => x.textContent.trim()),
        ticker: document.querySelector('#ticker')?.textContent.replace(/\s+/g, ' ') || '', tiers: [...new Set([...document.querySelectorAll('#ticker .tk-tier')].map(x => x.textContent))],
        over: document.documentElement.scrollWidth > innerWidth, bg: getComputedStyle(document.body).backgroundColor,
        small: [...document.querySelectorAll('#desk-agenda *, #ticker .tk-tier')].filter(e => !e.children.length && e.textContent.trim() && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 11).length }; });
    if (process.argv[3] && w === 390 && name === 'start') { const el = await pg.$('#desk-agenda .desk-game'); if (el) { await el.scrollIntoViewIfNeeded(); await pg.screenshot({ path: process.argv[3] }); } }
    await pg.goto(`${origin}/#/models/all/results`); await pg.waitForTimeout(2500);
    const perf = await pg.evaluate(() => { const t = document.querySelector('.ph-mc-table'), none = document.querySelector('.ph-mc-none'); if (t) t.scrollIntoView();
      return { rows: t ? t.querySelectorAll('tbody tr').length : 0, words: t ? [...t.querySelectorAll('td.ph-mc b')].map(x => x.textContent) : [], none: none ? none.textContent : '', over: document.documentElement.scrollWidth > innerWidth,
        small: t ? [...t.querySelectorAll('*')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 11).length : 0 }; });
    const g0 = today.chips[0] || [], all = today.chips.flat();
    const want = { start: { ml: false, edges: '0 Edge · 2 Watch', tiers: ['WATCH'] }, edge: { ml: true, edges: '2 Edge · 0 Watch', tiers: ['EDGE', 'WATCH'] }, missing: { ml: false, edges: '0 Edge · 0 Watch', tiers: [] } }[name];
    const checks = { games: today.chips.length === 2, mlHot: g0[0]?.hot === want.ml, spread: name === 'missing' ? g0[1] && !g0[1].hot && !/Watch/.test(g0[1].t) : g0[1]?.hot && /Spread · Watch/.test(g0[1].t),
      // v401: a football total is a projection beside the line in every case, never an over or under.
      total: !!g0[2] && !g0[2].hot && !g0[2].off && /^Total ?Model 46.*line 41\.5/.test(g0[2].t) && !/\b[OU] 41\.5|over|under/i.test(g0[2].t), strip: today.strip.includes(want.edges),
      badge: today.badges.every(t => (name === 'edge' ? /^(Edge|Dog flip)/ : /^(Model|Dog flip)/).test(t)) && today.badges.length > 0, noOldWords: !/RED ALERT|LARGEST GAP|Alert \+|Best \+/.test(all.map(c => c.t).join(' ') + today.ticker + today.badges.join(' ')),
      ticker: JSON.stringify(today.tiers.sort()) === JSON.stringify(want.tiers) && !/OVER 41\.5/.test(today.ticker),
      perf: name === 'missing' ? /no pick carries an Edge or Watch badge/.test(perf.none) && !perf.rows : perf.rows === 5 && perf.words.length === 15 && perf.words.includes('Watch') && perf.words.includes('Pass') && perf.words.includes('Edge') === (name === 'edge'),
      layout: !today.over && !perf.over && !today.small && !perf.small && today.bg !== 'rgba(0, 0, 0, 0)', errors: !errs.length };
    const bad = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
    console.log(`${name} ${w}x${h} ${bad.length ? 'FAIL ' + bad.join(',') : 'PASS'}${bad.length ? ' :: ' + JSON.stringify({ g0, strip: today.strip, badges: today.badges, tiers: today.tiers, perf, errs }).slice(0, 900) : ''}`);
    if (bad.length) fails.push(`${name} ${w}`);
    await ctx.close();
  }
  await b.close(); srv.close(); process.exit(fails.length ? 1 : 0);
})();
