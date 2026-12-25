'use strict';
// The Eagles and Red Sox pages, the Power Board and the playoff picture, on ESPN's own answers
// from December 24, 2026 (tests/fixtures/team-pages-2026-12.json). The real page code runs here;
// only the network and the page elements are stand-ins.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const F = require('./fixtures/team-pages-2026-12.json');
const copy = (x) => JSON.parse(JSON.stringify(x));
const part = (from, to) => {
  const a = app.indexOf(from), b = app.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `missing source: ${from}`);
  return app.slice(a, b);
};

// Just enough of an element: what was written into it, and into the parts the code asks it for.
class Box {
  constructor() { this.innerHTML = ''; this.dataset = {}; this.parts = {}; this.children = []; }
  get firstElementChild() { return this.querySelector('first'); }
  querySelector(sel) { return (this.parts[sel] ??= new Box()); }
  insertAdjacentHTML(_, html) { this.innerHTML += html; }
}
const words = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const text = (box) => words([box.innerHTML, ...Object.values(box.parts).map(text)].join(' '));
const rows = (box) => [...box.innerHTML.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/g)].map((c) => words(c[1])));

function page({ feeds = {}, teamId = 21, now = '2026-12-25T01:50:00Z', online = true } = {}) {
  const boxes = {}, asked = [], listeners = {};
  const at = Date.parse(now);
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } }
  const c = vm.createContext({
    Date: Clock, console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o?.detail; } },
    HR: 3600e3, LIVE_RAIL_MS: 30000, liveRailTimer: null, liveFavSports: new Set(), SITE: 'espn', CORE: 'espn-core', LEAGUES: { nfl: { espnPath: 'football/nfl' }, mlb: { espnPath: 'baseball/mlb' } },
    EAGLES: { teamId, staff: [] }, SportsHubCBB: { metadata: () => ({}) }, WEEK_SPORTS: new Set(['nfl']),
    $: (sel) => (boxes[sel] ??= new Box()), esc: (s) => String(s ?? ''), clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
    fmtTime: (d) => new Clock(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    ymd: (d) => d.toISOString().slice(0, 10).replace(/-/g, ''), sportsDate: () => new Clock(at - 4 * 3600e3),
    document: { hidden: false, addEventListener() {}, querySelectorAll: () => Object.values(boxes).flatMap((b) => Object.values(b.parts)).filter((b) => b.dataset.liveId) },
    navigator: { onLine: online }, window: { dispatchEvent() {}, addEventListener: (type, fn) => { listeners[type] = fn; } },
    sortedSports: () => ['nfl', 'mlb'], renderLiveRail: async () => {}, refreshOpenGameDetail: async () => {}, paintLivePips() {}, nextWeekRequest: () => null,
    fetchJSON: async (url, ttl) => { asked.push({ url, ttl }); const hit = Object.keys(feeds).find((k) => url.includes(k)); if (!hit) throw new Error('no answer'); return copy(feeds[hit]); },
    fetchLive: async (url) => { const hit = c.poll && url.includes('football/nfl/scoreboard') && c.poll; if (!hit) throw new Error('no answer'); return copy(hit); },
  });
  vm.runInContext([
    part('const HR = 3600e3;', '// URL pattern').replace('const HR = 3600e3;', ''),
    part('function overallRecord(c)', '// --- data access'),
    part('async function getStandings(', '// --- game helpers'),
    part('const gameState = (g)', 'const favSet = '),
    part('let liveScoreRows', 'async function renderLiveRail('),
    part('function resolveScoreRows(', 'async function renderHome()'),
    part('// --- EAGLES ---', '// --- mode badge'),
    part('const NFL_CONF = ', '/* The About tab reports'),
  ].join('\n'), c);
  return { c, asked, listeners, box: (sel) => boxes[sel] || new Box() };
}

const standings = { 'football/nfl/standings': F.standings };
const espn = {};
(function walk(n) {
  for (const e of n.standings?.entries || []) espn[e.team.displayName] = Object.fromEntries(e.stats.map((s) => [s.name, s.description || s.displayValue]));
  (n.children || []).forEach(walk);
})({ children: F.standings.children });
const tied = Object.keys(espn).filter((t) => espn[t].ties !== '0').sort();

test('the sample has the season’s tied teams in it', () => {
  assert.equal(Object.keys(espn).length, 32);
  assert.deepEqual(tied, ['Baltimore Ravens', 'New York Giants', 'Pittsburgh Steelers', 'Washington Commanders']);
});

test('division and wild card tables show the same record and percentage as ESPN, ties included', async () => {
  for (const team of ['Philadelphia Eagles', 'Pittsburgh Steelers', 'Detroit Lions']) {
    const { c, box } = page({ feeds: standings });
    await c.renderStandingsBlock('nfl', team, '#stand', '#po');
    const [head, ...table] = rows(box('#stand')), [raceHead, ...race] = rows(box('#po'));
    assert.equal(table.length, 4, team);
    for (const [cols, list] of [[head, table], [raceHead, race]]) for (const r of list) {
      const name = Object.keys(espn).find((t) => r[0].startsWith(t)), get = (h) => r[cols.indexOf(h)];
      assert.deepEqual([get('W'), get('L'), get('T') ?? '0', get('PCT')], [espn[name].wins, espn[name].losses, espn[name].ties, espn[name].winPercent], name);
    }
    // The extra column is there only when it says something.
    assert.equal(head.includes('T'), table.some((r) => tied.some((t) => r[0].startsWith(t))), team);
  }
});

test('the playoff outlook gives ESPN’s answer once a season is settled, and its own estimate before that', async () => {
  const outlook = async (team) => { const { c, box } = page({ feeds: standings }); await c.renderStandingsBlock('nfl', team, '#stand', '#po'); return words(box('#po').innerHTML.split('standings-group')[0]); };
  assert.match(await outlook('Philadelphia Eagles'), /⚠️ Eliminated from Playoff Contention 5-12 pace From ESPN/);
  assert.match(await outlook('San Francisco 49ers'), /✅ Clinched Division \d+-\d+ pace From ESPN/);
  assert.match(await outlook('Washington Commanders'), /Outside the playoff field 2\.5 back of the last wild card · 7-9-1 pace Pace-based estimate/);
});

test('the Power Board and the playoff picture show all 32 records as ESPN does', async () => {
  const { c, box } = page({ feeds: standings });
  await c.renderNFLPower();
  const shown = (sel) => [...box(sel).innerHTML.matchAll(/pw-team">([^<]+)<\/span>\s*<span class="pw-rec">([^<]+)</g)].map((m) => [m[1], m[2]]);
  assert.equal(shown('#nfl-power').length, 32);
  assert.equal(shown('#nfl-playoff').length, 20);
  for (const [name, record] of [...shown('#nfl-power'), ...shown('#nfl-playoff')]) assert.equal(record, espn[name].overall, name);
});

test('a tie counts as a tie in the last game, the last ten and the season strip', async () => {
  const other = copy(F.tie); // the same two teams a week later, with a winner
  other.id = '2'; other.date = '2026-10-18T17:00Z';
  for (const x of other.competitions[0].competitors) { x.winner = x.team.abbreviation === 'NYG'; x.score = { value: x.winner ? 30 : 20, displayValue: x.winner ? '30' : '20' }; }
  const { c, box } = page({ teamId: 19, now: '2026-10-12T12:00Z', feeds: { '/teams/19/schedule': { events: [F.tie] } } });
  await c.injectHeroLastGame('nfl', 'football/nfl', 19, '#hero');
  assert.match(text(box('#hero')), /T 27-27 Last · @ WSH/);
  assert.match(text(box('#hero')), /0-0-1 Last 1\b/);
  const season = page({ teamId: 19, now: '2026-10-19T12:00Z', feeds: { '/teams/19/schedule': { events: [F.tie, other] } } });
  await season.c.renderEaglesSchedule();
  assert.match(text(season.box('#eagles-schedule')), /^1-0-1 T W @ WSH T 27-27 @ WSH W 30-20$/);
  // With no flag from ESPN on either side, the score decides.
  other.competitions[0].competitors.forEach((x) => delete x.winner);
  const [a, b] = other.competitions[0].competitors;
  assert.deepEqual([c.gameResult(a, b), c.gameResult(b, a)].sort(), ['L', 'W']);
});

const team = (ev, over = {}) => ({ displayName: 'Philadelphia Eagles', nextEvent: [{ ...copy(ev), ...over }] });
const withStatus = (ev, type, scores) => { const e = copy(ev), k = e.competitions[0]; k.status.type = type; k.competitors.forEach((x) => { x.score = scores && { value: scores[x.team.abbreviation], displayValue: String(scores[x.team.abbreviation]) }; }); return e; };
const PRE = { state: 'pre', shortDetail: '12/24 - 8:15 PM EST', completed: false }, FINAL = { state: 'post', shortDetail: 'Final', completed: true };
const card = async (ev, opts, saved) => { const p = page(opts); await p.c.renderEaglesNextOpp(team(ev), saved); return { ...p, read: () => text(p.box('#eagles-nextopp')) }; };

test('the Eagles card gives the time and channel before a game, the score during it and the result after it', async () => {
  const start = new Date(F.eaglesLive.date), time = start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const before = (await card(withStatus(F.eaglesLive, PRE))).read();
  assert.ok(before.includes(`${start.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })} · ${time} · Prime Video`), before);
  assert.doesNotMatch(before, /HOU \d|PHI \d/, 'no score before it starts');
  // ESPN's team feed leaves out a score of zero.
  assert.match((await card(F.eaglesLive)).read(), /HOU 7 – PHI 0 13:35 - 2nd/);
  const after = (await card(withStatus(F.eaglesLive, FINAL, { HOU: 24, PHI: 27 }))).read();
  assert.match(after, /HOU 24 – PHI 27 Final/);
  assert.ok(!after.includes(time), 'a played game no longer gives its start time');
  const off = (await card(withStatus(F.eaglesLive, { state: 'post', shortDetail: 'Postponed', completed: false }))).read();
  assert.match(off, /Postponed/); assert.doesNotMatch(off, /HOU 0/, 'no score for a game that was not played');
});

test('the card follows the 30-second score refresh, and says Saved when a score stops being live', async () => {
  const p = await card(F.eaglesLive);
  const board = (hou, clock, id = F.eaglesLive.id) => ({ events: [{ id, date: F.eaglesLive.date, status: { type: { state: 'in', shortDetail: clock } },
    competitions: [{ competitors: [{ homeAway: 'home', score: '3', team: { id: '21', abbreviation: 'PHI' } }, { homeAway: 'away', score: String(hou), team: { id: '34', abbreviation: 'HOU' } }] }] }] });
  p.c.poll = board(14, '9:02 - 3rd');
  await p.c.refreshLiveScores();
  assert.match(p.read(), /HOU 14 – PHI 3 9:02 - 3rd .*Prime Video/, 'new score, and the channel stays');
  // Opening the page again starts from that newer score, not from the team feed's older one.
  await p.c.renderEaglesNextOpp(team(F.eaglesLive), false);
  assert.match(p.read(), /HOU 14 – PHI 3 9:02 - 3rd/);
  p.c.poll = null; // ESPN stops answering
  await p.c.refreshLiveScores();
  assert.match(p.read(), /HOU 14 – PHI 3 Saved · 9:02 - 3rd/);
  p.c.poll = board(21, '1:10 - 4th');
  await p.c.refreshLiveScores();
  assert.match(p.read(), /HOU 21 – PHI 3 1:10 - 4th/);
  p.c.startLiveRail();
  p.listeners.offline();
  assert.match(p.read(), /HOU 21 – PHI 3 Saved · 1:10 - 4th/);
  // A copy kept on the phone, or no connection at all, is never shown as live.
  assert.match((await card(F.eaglesLive, {}, true)).read(), /HOU 7 – PHI 0 Saved · 13:35 - 2nd/);
  assert.match((await card(F.eaglesLive, { online: false })).read(), /Saved · 13:35 - 2nd/);
});

test('a game with no set time says so, on the card and in the Red Sox list', async () => {
  assert.equal(F.redSoxNext.timeValid, false);
  const p = page({ feeds: { '/teams/2/schedule': { events: [F.redSoxNext] } } });
  await p.c.renderRedSoxNextGame({ nextEvent: [F.redSoxNext] });
  assert.match(text(p.box('#redsox-nextgame')), /Saturday, Feb 20 · Time TBD · Spring Training$/);
  await p.c.renderRedSoxSchedule();
  assert.equal(text(p.box('#redsox-schedule')), '2/20 @ TB Time TBD');
});

test('around a game the schedule is asked for again within minutes, so the result does not wait for hours', async () => {
  const minutes = async (now) => {
    const feeds = { '/teams/21/schedule': { events: [F.eaglesLive] }, '/teams/21/roster': { athletes: [] }, 'espn/football/nfl/teams/21': { team: team(F.eaglesLive) } };
    const { c, asked } = page({ now, feeds });
    Object.assign(c, { applySections() {}, injectJumpNav() {}, isStale: () => false, document: { ...c.document, getElementById: () => null } });
    c.$('#eagles-nav').querySelectorAll = () => [];
    await c.renderEagles();
    await new Promise((r) => setTimeout(r, 5));
    return [...new Set(asked.filter((a) => a.url.includes('/21/schedule')).map((a) => a.ttl / 60000))].sort((a, b) => a - b);
  };
  assert.deepEqual(await minutes('2026-12-24T15:00Z'), [180, 360], 'the morning of the game');
  assert.deepEqual(await minutes('2026-12-25T01:50Z'), [5], 'during it');
  assert.deepEqual(await minutes('2026-12-25T04:40Z'), [5], 'right after it');
});
