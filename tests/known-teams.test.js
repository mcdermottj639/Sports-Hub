'use strict';
// v402: no pick until both teams are known. The scheduled collector is run whole here, with
// ESPN and the database replaced by small stand-ins, so every sport and every version it
// writes goes through the real code. The TBD teams are copied from ESPN's live feed. The
// two-name ones come from picks saved in October; their ids were not kept, so these are made up.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const HELPER = 'supabase/functions/_shared/known-teams.js';
const K = require('../supabase/functions/_shared/known-teams.js');
const HOUR = 3600e3, inHours = (h) => new Date(Date.now() + h * HOUR).toISOString();

// ---- ESPN, as its scoreboard sends it ----
const real = (id, abbreviation, displayName) => ({ id, abbreviation, displayName, shortDisplayName: displayName, name: displayName, isActive: true });
const tbd = (id) => ({ id, abbreviation: 'TBD', displayName: 'TBD', shortDisplayName: 'TBD', name: 'TBD', location: 'TBD', isActive: false, links: [] });
const OPEN = { 'TBD (away)': tbd('-2'), 'TBD (home)': tbd('-1'), 'two names, short': real('9001', 'CLE/CHW', 'Guardians/White Sox'), 'two names, long': real('9002', undefined, 'Phillies/Braves'), 'no id': real(undefined, 'SEM', 'Semifinal winner') };
const WAKE = real('154', 'WAKE', 'Wake Forest Demon Deacons'), TEX = real('251', 'TEX', 'Texas Longhorns');
const RANK = new Map([[WAKE, 5], [TEX, 12]]); // ESPN sends 99 for everyone else, open sides included
const event = (id, hours, home, away) => ({ id, date: inHours(hours), season: { year: 2026, type: 3 }, week: { number: 1 },
  status: { type: { state: 'pre', name: 'STATUS_SCHEDULED', completed: false, shortDetail: 'Scheduled' } },
  competitions: [{ neutralSite: false, competitors: [['home', home], ['away', away]].map(([homeAway, team]) => ({ homeAway, team, curatedRank: { current: RANK.get(team) || 99 }, score: '0' })),
    odds: [{ provider: { id: '100', name: 'DraftKings' }, details: 'WAKE -3.5', spread: -3.5, overUnder: 50.5, homeTeamOdds: { moneyLine: -170 }, awayTeamOdds: { moneyLine: 150 } }] }] });

// ---- the collector, whole ----
const LEAGUE = { nfl: 'football/nfl', cfb: 'college-football', mlb: 'baseball/mlb', nba: 'basketball/nba', cbb: 'mens-college-basketball' };
function collector({ slates = {}, pending = [], saved = [] }) {
  const inserted = [], writes = [];
  let handler = null;
  const reply = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
  const seen = {};
  const fetch = async (url, init = {}) => {
    if (url.startsWith('https://db.test/')) {
      const q = decodeURIComponent(url.split('/rest/v1/')[1]), body = init.body ? JSON.parse(init.body) : null;
      if (body) writes.push({ q, method: init.method, body });
      if (q.startsWith('ai_predictions?on_conflict')) { inserted.push(...body); return reply(body); }
      if (q.startsWith('ai_job_runs') && init.method === 'POST') return reply([{ id: 1 }]);
      if (q.startsWith('ai_predictions?result=eq.pending')) return reply(pending);
      if (q.startsWith('ai_predictions?event_id=in.')) return reply(saved);
      return reply([]);
    }
    const sport = Object.keys(LEAGUE).find((s) => url.includes(`${LEAGUE[s]}/scoreboard`));
    if (!sport) return reply({}); // team history, injuries and the like: nothing saved
    // Daily leagues ask for today and tomorrow; the slate is on the first day asked for.
    const day = /dates=(\d+)/.exec(url)?.[1] || '';
    seen[sport] ??= day;
    return reply({ season: { type: 3, year: 2026 }, week: { number: 1 }, events: day === seen[sport] ? slates[sport] || [] : [] });
  };
  const c = vm.createContext({ console, fetch, URLSearchParams, URL, AbortController, AbortSignal, setTimeout, clearTimeout, Intl, crypto, TextEncoder, Response, Request,
    Deno: { env: { get: (k) => (k === 'SUPABASE_URL' ? 'https://db.test' : 'key') }, serve: (fn) => { handler = fn; } } });
  const DIR = 'supabase/functions/sports-hub-ai/', loaded = [];
  const ts = (file) => read(DIR + file).replace(/^import '\.\.\/_shared\/([\w-]+\.js)';$/gm, (_, f) => { if (!loaded.includes(f)) { loaded.push(f); vm.runInContext(read('supabase/functions/_shared/' + f), c, { filename: f }); } return ''; });
  // The two helper modules keep their own scope; the collector takes the names it imports.
  for (const file of ['football-research.ts', 'signals.ts']) {
    const src = ts(file), names = [...src.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map((m) => m[1]);
    c[file] = vm.runInContext(`(() => { ${stripTypeScriptTypes(src.replace(/^export /gm, ''))}\nreturn { ${names.join(', ')} }; })()`, c, { filename: file });
  }
  // Fixed forecasts: this test is about which games get one, not what it says.
  const forecast = () => ({ home: true, p: 0.6, conf: 60, margin: 6, total: 58, quality: [], features: {} });
  const PPP = c.SportsHubNFLPPPShadow;
  c.SportsHubNFLLive = { ...c.SportsHubNFLLive, projection: () => ({ ...forecast(), modelVersion: PPP.POLICY.baselineVersion,
    features: { football: { ppp: { available: true, version: PPP.VERSION, total: 57, at: new Date().toISOString() } } } }) };
  vm.runInContext(stripTypeScriptTypes(ts('index.ts').replace(/^import (\{[^}]+\}) from '\.\/([\w-]+\.ts)';$/gm, (_, names, file) => `const ${names} = globalThis['${file}'];`)), c, { filename: 'index.ts' });
  c.predict = async () => forecast();
  return { loaded, async run() {
    const res = await (await handler(new Request('https://x.test', { method: 'POST' }))).json();
    return { ...res, inserted, run: writes.filter((w) => w.q.startsWith('ai_job_runs?id=')).at(-1)?.body };
  } };
}
const versions = (rows, id) => [...new Set(rows.filter((r) => r.event_id === id).map((r) => r.model_version))].sort();
const OFFICIAL = { nfl: 'nfl-football-v1', cfb: 'v239', mlb: 'v239', nba: 'nba-v1', cbb: 'cbb-v1' };

test('the rule: a real team has an ESPN id above zero and one name', () => {
  const side = (t) => ({ id: t.id, abbr: t.abbreviation, name: t.displayName }), wake = side(WAKE);
  assert.equal(K.both({ home: wake, away: side(TEX) }), true);
  assert.equal(K.both({ home: wake, away: { id: 2747, name: 'Small College' } }), true, 'a real team may have no abbreviation');
  for (const [why, t] of Object.entries(OPEN)) for (const g of [{ home: wake, away: side(t) }, { home: side(t), away: wake }]) assert.equal(K.both(g), false, why);
  for (const g of [null, {}, { home: wake }, { home: wake, away: {} }, { home: wake, away: { id: '0', name: 'X' } }]) assert.equal(K.both(g), false);
  for (const m of ['TBD @ WAKE', 'WAKE @ TBD', 'TBD @ TBD', 'CLE/CHW @ TB', 'Phillies/Braves @ LAD']) assert.equal(K.open(m), true, m);
  for (const m of ['TEX @ WAKE', 'TB @ CLE', 'Miami (OH) @ NIU', 'TA&M @ LSU', '', null, undefined]) assert.equal(K.open(m), false, String(m));
});

test('one collector run: no pick for an open game in any sport or version, no error, and the real games are saved', async () => {
  // Each league's slate: every kind of open side against a real team, "TBD at TBD", and one real game.
  const slates = {}, realIds = {}, home = OPEN['TBD (home)'];
  Object.keys(LEAGUE).forEach((sport, i) => {
    realIds[sport] = `${i + 1}00`;
    slates[sport] = [...Object.values(OPEN).map((t, j) => event(`${i + 1}0${j + 1}`, 4, t === home ? t : WAKE, t === home ? TEX : t)),
      event(`${i + 1}09`, 4, home, OPEN['TBD (away)']), event(realIds[sport], 5, WAKE, TEX)];
  });
  const { inserted, run, errors, status } = await collector({ slates }).run();
  assert.deepEqual([...new Set(inserted.map((r) => r.event_id))].sort(), Object.values(realIds).sort());
  assert.ok(inserted.every((r) => r.matchup === 'TEX @ WAKE'));
  for (const sport of Object.keys(LEAGUE)) assert.ok(versions(inserted, realIds[sport]).includes(OFFICIAL[sport]), sport);
  assert.deepEqual(versions(inserted, realIds.nfl).length, 3, 'official, first research and points-per-play');
  assert.deepEqual(versions(inserted, realIds.cfb).length, 2, 'official and first research');
  assert.deepEqual(errors, []); assert.equal(status, 'ok'); assert.equal(run.details.research.errors, 0); assert.equal(run.details.research.pppErrors, 0);
  assert.equal(run.skipped, 29, 'six open games a league; college football never lists the unranked "TBD at TBD"');
  assert.equal(run.details.nba.eligible, 1); assert.equal(run.details.cfb.eligible, 1); assert.equal(run.details.cbb.eligible, 1);
});

test('open games never use up a cap: every real game still gets its forecast in the same run', async () => {
  for (const [sport, cap] of [['nba', 6], ['cbb', 30]]) {
    const slates = { [sport]: [...Array.from({ length: cap + 4 }, (_, i) => event(`o${i}`, 1 + i / 100, WAKE, OPEN['TBD (away)'])), ...Array.from({ length: cap }, (_, i) => event(`r${i}`, 5 + i / 100, WAKE, TEX))] };
    const { inserted, run } = await collector({ slates }).run();
    assert.equal(new Set(inserted.map((r) => r.event_id)).size, cap, sport); assert.ok(inserted.every((r) => r.event_id.startsWith('r')));
    assert.equal(run.details[sport].deferred, 0, sport); assert.equal(run.details[sport].forecasts, cap, sport);
  }
});

test('the same game is saved by the next run once ESPN names both teams', async () => {
  for (const sport of Object.keys(LEAGUE)) {
    const before = await collector({ slates: { [sport]: [event('77', 6, WAKE, OPEN['TBD (away)'])] } }).run();
    assert.deepEqual(before.inserted, [], sport);
    const after = await collector({ slates: { [sport]: [event('77', 6, WAKE, TEX)] } }).run();
    assert.ok(versions(after.inserted, '77').includes(OFFICIAL[sport]), sport); assert.equal(after.inserted[0].matchup, 'TEX @ WAKE');
  }
});

test('the near-kickoff research pass follows the same rule', async () => {
  for (const sport of ['nfl', 'cfb']) for (const [away, want] of [[OPEN['TBD (away)'], 0], [TEX, 1]]) {
    // Only the pending pass sees this game: the main slate is empty.
    const day = new Date().toISOString().slice(0, 10), c = collector({ slates: { [sport]: [event('88', 1, WAKE, away)] }, pending: [{ event_id: '88', sport, slate_date: day }] });
    const { inserted, run } = await c.run(), near = versions(inserted, '88').filter((v) => v.endsWith('-near'));
    assert.equal(near.length, want, `${sport} ${away.abbreviation}`); assert.equal(run.details.research.errors, 0);
  }
});

test('the collector loads the rule before its budget, and the app before anything that reads saved picks', () => {
  const { loaded } = collector({});
  assert.ok(loaded.indexOf('known-teams.js') >= 0 && loaded.indexOf('known-teams.js') < loaded.indexOf('collector-budget.js'));
  const html = read('index.html'), at = (f) => html.indexOf(`<script src="${f}?v=`);
  assert.ok(at(HELPER) > 0); for (const f of ['cloud-ai.js', 'forecast-lock.js', 'desk-core.js', 'ticker.js', 'duo-hub.js', 'app.js']) assert.ok(at(HELPER) < at(f), f);
});

// ---- the app ----
const app = read('app.js'), fn = (src, name) => { const m = src.match(new RegExp(`^(?:async )?function ${name}\\([^]*?^}`, 'm')); assert.ok(m, name); return m[0]; };
const line = (src, start) => { const m = src.match(new RegExp(`^${start}[^\\n]*$`, 'm')); assert.ok(m, start); return m[0]; };
const side = (t) => ({ id: t.id, abbr: t.abbreviation, name: t.displayName });
const game = (id, away, o = {}) => ({ id, date: inHours(26), state: 'pre', seasonType: 3, statusText: 'Scheduled', home: side(WAKE), away: side(away), odds: null, ...o });
const EARLY = { // the pick Jack saw: saved on Dec 13 as "TBD @ WAKE", Wake Forest 90% against a 40% market
  id: 431942, sport: 'cfb', event_id: '401874321', market: 'moneyline', model_version: 'v239', matchup: 'TBD @ WAKE', selection: WAKE.displayName, selection_home: true, confidence: 90, tier: 'alert',
  price: 140, line: null, projection: null, model_probability: 0.9, market_probability: 0.4, provider: 'DraftKings', result: 'pending', quality: [], snapshot: {}, starts_at: inHours(26), captured_at: inHours(-200), slate_date: inHours(26).slice(0, 10) };
const REAL = { ...EARLY, id: 2, event_id: '401874427', matchup: 'LOU @ AUB', selection: 'Louisville Cardinals', selection_home: false, model_probability: 0.59, market_probability: 0.3 };
const globals = () => { globalThis.SportsHubNFLLive = require('../supabase/functions/_shared/nfl-live.js'); globalThis.SportsHubMarketStatus = require('../market-check-status.js'); globalThis.SportsHubMarketStatus.clear(); };

test('on the device nothing is forecast, restored or saved for an open game, and it is once both teams are known', async () => {
  const store = new Map(), s = vm.createContext({ Date, console, SportsHubKnownTeams: K, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    LEAGUES: { cfb: {}, nfl: {}, mlb: {}, nba: {}, cbb: {} }, AI_MATH: require('../ai-model-utils.js'), SHARP_WAIT: { picks: 1, record: 1 }, getBettingReport: async () => null, raceReport: async () => null, splitsFor: () => null,
    normOdds: () => ({}), atsRead: () => null, totalRead: () => null, marketProbabilityFor: () => null, getTally: () => ({}), slateDateFor: () => '20270101', gameState: () => 'scheduled',
    getPending: () => ({ 401874321: { sport: 'cfb', m: 'TBD @ WAKE', pick: WAKE.displayName, conf: 90, q: { at: inHours(-200), start: EARLY.starts_at, prob: 0.9, home: true } } }) });
  let forecasts = 0; const saved = [];
  vm.runInContext(read('forecast-lock.js'), s);
  vm.runInContext(`let forecastRecoverySync = null; ${['const slateLogged', 'const SLATE_LOG_MAX', 'let slateLogQueue'].map((x) => line(app, x)).join('\n')}\n${['restoreForecast', 'predictGame', 'recordSlate'].map((n) => fn(app, n)).join('\n')}`, s);
  s.computePregamePrediction = async () => { forecasts++; return { winner: {}, homePick: true, probHome: 0.6, conf: 60 }; };
  s.buildBoard = async (sport, games) => ({ report: null, rows: await Promise.all(games.map(async (g) => ({ g, sport, p: await s.predictGame(sport, g), info: {} }))) });
  s.commitRow = (r) => { if (r.p) saved.push(r.g.id); };
  for (const sport of Object.keys(LEAGUE)) for (const [why, t] of Object.entries(OPEN)) assert.equal(await s.predictGame(sport, game('401874321', t, { date: EARLY.starts_at })), null, `${sport} ${why}`);
  assert.equal(forecasts, 0); assert.equal(store.size, 0, 'no snapshot is kept either');
  // A tournament day: 70 open games listed first do not use the 60-game batch.
  await s.recordSlate('cbb', [...Array.from({ length: 70 }, (_, i) => game(`o${i}`, OPEN['TBD (away)'])), ...Array.from({ length: 5 }, (_, i) => game(`r${i}`, TEX))]);
  assert.deepEqual(saved, ['r0', 'r1', 'r2', 'r3', 'r4']);
  await s.recordSlate('cbb', [game('o0', TEX)]); assert.equal(saved.at(-1), 'o0', 'picked up by the next pass, nothing to reset');
  // The early pick is not brought back as the forecast for the real game, before or after kickoff.
  s.computePregamePrediction = async () => null;
  assert.equal(await s.predictGame('cfb', game('401874321', TEX, { date: EARLY.starts_at })), null);
  assert.equal(await s.predictGame('cfb', game('401874321', TEX, { date: EARLY.starts_at, state: 'in' })), null);
});

test('a report opened from a stored copy reads the teams again, and only when they are set', async () => {
  const seen = [], open = game('401874321', OPEN['TBD (away)'], { odds: { details: 'WAKE +3' } });
  for (const [away, want] of [[TEX, 'TEX'], [OPEN['TBD (away)'], 'TBD']]) {
    const s = vm.createContext({ Date, console, SportsHubKnownTeams: K, SportsHubCBB: require('../supabase/functions/_shared/cbb-model.js'), SITE: 'https://espn.test', LEAGUES: { cfb: { espnPath: 'college-football' } }, SHARP_WAIT: { modal: 1 },
      modal: () => ({ classList: { remove() {} } }), $: () => ({}), signalsEnabled: () => false, getBettingReport: async () => null, raceReport: async () => null, splitsFor: () => null, detailToken: 0, activeGameDetail: null,
      fetchLive: async () => ({ header: { competitions: [{ ...event('401874321', 26, WAKE, away).competitions[0], neutralSite: true, status: { type: { state: 'pre' } } }] } }), predictGame: async (_, g) => { seen.push(g); return null; } });
    vm.runInContext(['overallRecord', 'teamObj', 'tvFor', 'normEvent', 'openGameDetail'].map((n) => fn(app, n)).join('\n'), s);
    await s.openGameDetail('cfb', '401874321', open);
    assert.equal(seen.at(-1).away.abbr, want); assert.equal(seen.at(-1).home.abbr, 'WAKE');
  }
  assert.equal(seen[0].neutralSite, true); assert.equal(seen[0].id, '401874321');
  assert.equal(seen[1], open, 'still open: the game keeps its line');
});

test('a pick saved too early is never ranked, counted as waiting or shown; its result still counts', async () => {
  globals();
  const C = require('../desk-core.js'); require('../ticker.js');
  const T = globalThis.SportsHubTicker._pure, settled = { ...EARLY, id: 9, sport: 'mlb', event_id: '401908007', matchup: 'Phillies/Braves @ LAD', result: 'win', starts_at: inHours(-30), graded_at: inHours(-2) };
  // Every screen's copy of the saved picks: the history, one game's rows, and a cache kept from before.
  const root = { SportsHubKnownTeams: K, SPORTS_HUB_SUPABASE: { url: 'https://db.test', key: 'k' }, dispatchEvent() {}, CustomEvent: class {}, localStorage: { getItem: () => JSON.stringify({ at: 'x', rows: [EARLY, REAL, settled], run: null }), setItem() {}, removeItem() {} },
    fetch: async (u) => ({ ok: true, json: async () => (u.includes('ai_job_runs') ? [] : [EARLY, REAL, settled]) }) };
  root.globalThis = root; vm.runInNewContext(read('cloud-ai.js'), root);
  const api = root.SportsHubCloudAI, ids = (rows) => Array.from(rows, (r) => r.id);
  assert.deepEqual(ids(api.cached().rows), [2, 9]); assert.deepEqual(Object.keys(api.maps().pending), ['401874427']); assert.deepEqual(Object.keys(api.maps().tally), ['401908007']);
  assert.deepEqual(ids((await api.sync()).rows), [2, 9]); assert.deepEqual(ids(await api.eventRows('cfb', '401874321')), [2, 9]);
  const later = (o, on, extra = {}) => { setImmediate(() => { Object.assign(o, extra); o[on]?.(); }); return o; };
  const phone = { ...root, localStorage: { getItem: () => null }, indexedDB: { open: () => later({}, 'onsuccess', { result: { close() {}, transaction: () => { const tx = later({}, 'oncomplete'); tx.objectStore = () => ({ get: () => ({ result: { at: 'x', rows: [EARLY, REAL], run: null } }) }); return tx; } } }) } };
  phone.globalThis = phone; vm.runInNewContext(read('cloud-ai.js'), phone); for (let i = 0; i < 6; i++) await new Promise((ok) => setImmediate(ok));
  assert.deepEqual(ids(phone.SportsHubCloudAI.cached().rows), [2], 'the copy already on the phone');
  // The per-game map (Today, the hub and the Home Screen widget file) and the ticker filter for themselves too.
  const map = C.gameForecasts([EARLY, REAL, settled], 'v239'); assert.deepEqual([...map.keys()], ['cfb:401874427']);
  assert.deepEqual(T.buildPickItems([EARLY, REAL]).map((i) => i.id), ['401874427']);
  assert.equal(T.buildResultItems([settled]).length, 1, 'a graded result stays');
  assert.deepEqual(T.buildScoreItems([{ sport: 'nfl', g: game('1', OPEN['TBD (away)']) }, { sport: 'nfl', g: game('2', TEX) }]).map((i) => i.id), ['2']);
  const { buildPicks } = await import('../scripts/publish-picks.mjs'), today = { slate_date: '2026-12-31', starts_at: '2026-12-31T23:00:00Z', captured_at: '2026-12-31T12:00:00Z', sport: 'nba', model_version: 'nba-v1' };
  assert.deepEqual(buildPicks([{ ...EARLY, ...today }, { ...REAL, ...today }], { date: '2026-12-31' }).picks.map((p) => p.espnId), ['401874427']);
  assert.match(read('scripts/publish-picks.mjs'), /require\('\.\.\/supabase\/functions\/_shared\/known-teams\.js'\)/);
});

test('Today, the hub, the league board and the report show the line and say why there is no forecast', () => {
  globals();
  const C = require('../desk-core.js'), odds = { spread: 3, ou: 51.5, hML: 140, aML: -166, details: 'WAKE +3' }, g = game('401874321', OPEN['TBD (away)'], { odds });
  const desk = read('desk.js'), d = vm.createContext({ root: globalThis, escape: String });
  vm.runInContext(desk.slice(desk.indexOf('  function readHTML('), desk.indexOf('  // v330: compact live field')), d);
  const read1 = C.gameRead(C.gameForecasts([EARLY], 'v239').get('cfb:401874321'), odds, g), row = d.readHTML(read1, {}, 'scheduled', g);
  assert.match(row, /TBD −3 · O\/U 51\.5/); assert.match(row, /Waiting for both teams/); assert.equal(read1.edge, null); assert.equal(read1.flip, false); assert.equal(read1.chips.length, 0);
  assert.match(d.readHTML(C.gameRead(undefined, odds, game('3', TEX)), {}, 'scheduled', game('3', TEX)), /No saved forecast for this game yet/);
  assert.match(desk, /\$\{readHTML\(read,book,status,g\)\}/);

  const hub = read('duo-hub.js'), num = (n) => (n != null && n !== '' && Number.isFinite(+n) ? +n : null), key = (x) => `cfb:${x.g.id}`;
  const h = vm.createContext({ root: { SportsHubKnownTeams: K, SportsHubDesk: { manualSpotlight: () => false } }, C, esc: String, num, key, reverse: false, arrow: '', swap: '', svg: () => '', drawLogo: () => '', btn: (html) => html, stamp: String, pct: (n) => `${100 * n}%`, signed: String,
    club: (t) => t.abbr, matchup: (x) => `${x.g.away.abbr} @ ${x.g.home.abbr}`, series: () => [], $: () => null, savedScore: () => false, manualOnly: () => false });
  // Even with the early pick handed over, and a line that moved, the open game is not the headline.
  const items = [{ sport: 'cfb', g }, { sport: 'cfb', g: { ...game('401874427', TEX), date: inHours(30) } }];
  h.items = items; h.data = { items, watch: [], agendaErrors: [], agendaLoaded: true, cloudAt: 'x', forecasts: new Map([['cfb:401874321', new Map([['moneyline', EARLY]])], ['cfb:401874427', new Map([['moneyline', REAL]])]]) };
  h.series = (_, x) => (x.g.id === '401874321' ? [{ line: 1 }, { line: 9 }] : []);
  const part = (a, b) => hub.slice(hub.indexOf(a), hub.indexOf(b));
  vm.runInContext(part('  function scoreList(', '  function savedScore(') + part('  function forecast(', '  function series(') + part('  function board(', '  let qMarket='), h);
  assert.match(h.board(), /TEX model vs\. market/); assert.doesNotMatch(h.board(), /TBD/);
  assert.equal(h.scoreList().lead.g.id, '401874427', 'nor the featured game, though it is next'); assert.ok(h.scoreList().strip.some((x) => x.g.id === '401874321'), 'it stays on the scoreboard');
  h.data.forecasts = new Map(); assert.match(h.forecast(items[0], false), /Waiting for both teams/); assert.match(h.forecast(items[1], false), /No official pregame forecast/);

  const s = vm.createContext({ SportsHubKnownTeams: K, SportsHubForecastLock: { eligible: () => true, read: () => null }, SportsHubMarketStatus: globalThis.SportsHubMarketStatus, esc: String, clamp: (v) => v, matchupLabel: () => '', splitsFor: () => null, lineRec: () => null, lineMoves: () => null, moveHistory: () => null, bookConsensus: () => null, marketHomeProb: () => null, lineAtLabel: () => '' });
  vm.runInContext(fn(app, 'marketRowsHTML') + fn(app, 'gameReportHTML'), s);
  for (const sport of Object.keys(LEAGUE)) {
    assert.match(s.marketRowsHTML({ g, sport, p: null }), /Waiting for both teams/, sport);
    assert.match(s.gameReportHTML(sport, g, null, odds), /Waiting for both teams · WAKE \+3 · O\/U 51\.5</, sport);
    assert.equal(s.gameReportHTML(sport, game('3', TEX), null, odds), '', sport);
  }
  assert.equal((app.match(/SportsHubKnownTeams\?\.waiting\((?:g|r\.g)\) \? 'Waiting for both teams'/g) || []).length, 3, 'board card, NFL withheld list and league card');
  // The report's archive does not say a snapshot was missed for a game that has not got its teams.
  const { html } = require('../saved-game-report.js');
  assert.doesNotMatch(html([], g, null, 'cfb', odds), /No cloud snapshot/); assert.match(html([], game('3', TEX), null, 'cfb', odds), /No cloud snapshot/);
});

test('the Market Check page lists no open game, by the same rule', () => {
  const page = read('market-check.js'), s = vm.createContext({ render: () => {} });
  vm.runInContext(`let doc; ${page.slice(page.indexOf('  const openSide ='), page.indexOf('  if (window.MARKET_CHECK_DATA)'))}; api = { openSide, start, get doc() { return doc; } }`, s);
  for (const m of ['TBD @ WAKE', 'WAKE @ TBD', 'CLE/CHW @ TB', 'Phillies/Braves @ LAD', 'TEX @ WAKE', 'Miami (OH) @ NIU', '', undefined]) assert.equal(s.api.openSide({ matchup: m }), K.open(m), String(m));
  s.api.start({ leagues: [], upcoming: [{ matchup: 'TBD @ WAKE' }, { matchup: 'LOU @ AUB' }], summary: 1 });
  assert.deepEqual(Array.from(s.api.doc.upcoming, (g) => g.matchup), ['LOU @ AUB']); assert.equal(s.api.doc.summary, 1);
  s.api.start({ leagues: [] }); assert.equal(s.api.doc.upcoming.length, 0);
});
