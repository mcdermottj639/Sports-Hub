'use strict';

// Sample mode (sample-mode.js) must stay a choice made in the address, every
// time: never the default, never remembered, never part of a normal visit.
// The rest checks that its made-up season holds together on any date.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const S = require('../sample-mode.js');
const Performance = require('../performance-core.js');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const index = read('index.html');
const guards = [...index.matchAll(/<script>(if \([^\n]*sample-mode\.js[^\n]*)<\/script>/g)];

test('only ?sample=1 in the address turns sample mode on', () => {
  assert.equal(guards.length, 1, 'index.html has one inline check for sample mode');
  // The check can see nothing but the address and document.write, so reading a
  // saved setting, a cookie or the date would throw here.
  const load = (search) => { const written = []; vm.runInNewContext(guards[0][1], { location: { search }, document: { write: (html) => written.push(html) } }); return written; };
  for (const search of ['', '?', '?sample', '?sample=', '?sample=0', '?sample=true', '?sample=10', '?sample=1x', '?xsample=1', '?q=sample=1', '?duo=book']) {
    assert.deepEqual(load(search), [], `"${search}" is a normal visit`);
    assert.equal(S.isSample(search), false);
  }
  for (const search of ['?sample=1', '?sample=1&duo=book', '?duo=off&sample=1']) {
    assert.equal(load(search).length, 1, `"${search}" opens the sample`);
    assert.match(load(search)[0], /^<script src="sample-mode\.js"><\/script>/);
    assert.equal(S.isSample(search), true);
  }
});

test('if the sample file does not load, the page stops instead of opening the real app', () => {
  const written = [];
  vm.runInNewContext(guards[0][1], { location: { search: '?sample=1' }, document: { write: (html) => written.push(html) } });
  const check = written[0].match(/^<script src="sample-mode\.js"><\/script><script>(.*?)<\/script><!--$/)?.[1];
  assert.ok(check, 'a second check follows the sample file');
  const run = (window) => { const page = { window, stops: 0, stop() { page.stops++; }, document: { documentElement: { textContent: 'the app' } } }; vm.runInNewContext(check, page); return [page.stops, page.document.documentElement.textContent]; };
  assert.deepEqual(run({}), [1, 'Sample mode could not load.']);
  assert.deepEqual(run({ sportsSampleUnknown: [] }), [0, 'the app']);
});

test('sample mode leaves a normal page alone, even if the file is loaded', () => {
  const page = { document: {}, location: { search: '' }, fetch() {}, localStorage: {}, sessionStorage: {}, indexedDB: {}, caches: {}, navigator: { serviceWorker: {} }, XMLHttpRequest() {} };
  const before = { ...page };
  vm.runInNewContext(read('sample-mode.js'), page);
  assert.deepEqual(Object.keys(page), Object.keys(before));
  for (const key of Object.keys(before)) assert.equal(page[key], before[key], `${key} was replaced`);
  assert.deepEqual(Object.keys(page.navigator), ['serviceWorker']);
});

test("a normal visit's file list does not include it", () => {
  const plain = index.replace(guards[0][0], '').replace(/<!--[\s\S]*?-->/g, '');
  const files = [...plain.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(files.length > 40, 'found the page’s own scripts and styles');
  assert.deepEqual(files.filter((file) => /sample/i.test(file)), []);
  assert.doesNotMatch(plain, /document\.write|sample/i, 'nothing else in the page mentions it');
  assert.ok(index.indexOf(guards[0][0]) < index.search(/<script (?:defer )?src=/), 'the check runs before every app script');
  // Not cached for offline use, not linked from the installed app, not used by any other file.
  for (const file of fs.readdirSync(root).filter((f) => /\.(js|css|html|webmanifest)$/.test(f) && !['index.html', 'sample-mode.js'].includes(f))) assert.doesNotMatch(read(file), /sample-mode\.js|[?&]sample=1/, file);
});

// Winter and summer, both clock changes, the season opener, a bowl weekend, playoffs and spring.
const MOMENTS = ['2026-12-23T21:45:00Z', '2026-12-27T20:00:00Z', '2027-01-03T18:30:00Z', '2027-01-17T23:10:00Z', '2026-09-10T15:00:00Z', '2026-10-18T21:30:00Z', '2026-11-01T06:30:00Z', '2027-03-14T07:30:00Z', '2027-04-20T16:00:00Z', '2027-07-12T03:59:00Z'].map((t) => Date.parse(t));
const eastern = (ms) => new Date(ms).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
const feed = (W, path) => S.respond(`https://site.api.espn.com/apis/site/v2/sports/${path}`, W);

test('the three NFL games are finished, in progress and upcoming at any moment', () => {
  for (const now of MOMENTS) {
    const W = S.build(now), at = new Date(now).toISOString(), events = feed(W, 'football/nfl/scoreboard').events;
    const [done, live, next] = [W.final, W.live, W.next].map((g) => events.find((e) => e.id === g.id));
    assert.ok(done && live && next, `${at}: all three are on this week's scoreboard`);
    assert.deepEqual([done, live, next].map((e) => e.status.type.state), ['post', 'in', 'pre'], at);
    assert.ok(Date.parse(done.date) + 3 * 36e5 <= now, `${at}: the finished game had time to finish`);
    assert.ok(Date.parse(live.date) < now, `${at}: the live game has started`);
    assert.ok(Date.parse(next.date) > now, `${at}: the next game is ahead`);
    for (const e of [done, live, next]) assert.match(eastern(Date.parse(e.date)), /^(1:00|4:25|8:15) PM$/, `${at}: kickoff in Eastern time`);
    for (const e of events) {
      const state = e.status.type.state, start = Date.parse(e.date);
      assert.ok(state === 'pre' ? start > now : start < now, `${at}: ${e.shortName} is ${state}`);
    }
  }
});

test('every saved pick is graded by the final score the scoreboard shows', () => {
  for (const now of MOMENTS.slice(0, 6)) {
    const W = S.build(now), rows = S.saved(W), counted = {};
    assert.ok(rows.length > 100);
    assert.equal(new Set(rows.map((r) => r.id)).size, rows.length, 'one row per game and market');
    for (const r of rows) {
      const g = W.game.get(`${r.sport}:${r.event_id}`);
      assert.ok(Date.parse(r.captured_at) < Date.parse(r.starts_at), `${r.id} was saved before the game`);
      if (g.state !== 'post') { assert.equal(r.result, 'pending', r.id); assert.equal(r.final_home_score, null); continue; }
      assert.deepEqual([r.final_home_score, r.final_away_score], [g.hs, g.as], r.id);
      const margin = g.hs - g.as, own = r.selection_home ? 1 : -1;
      const by = r.market === 'moneyline' ? own * margin : r.market === 'spread' ? own * (margin + r.line) : (r.selection.startsWith('OVER') ? 1 : -1) * (g.hs + g.as - r.line);
      assert.equal(r.result, by > 0 ? 'win' : by < 0 ? 'loss' : 'push', r.id);
      if (r.market === 'moneyline') assert.equal(r.selection, (r.selection_home ? g.home : g.away).name);
      const c = (counted[r.market] ||= { win: 0, loss: 0, push: 0 }); c[r.result]++;
    }
    // The record math the screens use reaches the same count.
    for (const [market, c] of Object.entries(counted)) {
      const s = Performance.summary(rows.filter((r) => r.market === market));
      assert.deepEqual([s.w, s.l, s.pushes], [c.win, c.loss, c.push], `${market} record`);
    }
  }
});

test('a finished report adds up: score by quarter, scoring plays, box score and team stats', () => {
  const W = S.build(MOMENTS[0]);
  for (const g of [W.final, W.live]) {
    const report = feed(W, `football/nfl/summary?event=${g.id}`), sides = report.header.competitions[0].competitors;
    for (const side of sides) {
      const points = side.homeAway === 'home' ? g.hs : g.as, key = side.homeAway === 'home' ? 'homeScore' : 'awayScore';
      assert.equal(Number(side.score), points);
      assert.equal(side.linescores.reduce((n, q) => n + q.value, 0), points, `${side.team.abbreviation} quarters`);
      assert.equal(report.scoringPlays.at(-1)[key], points, `${side.team.abbreviation} scoring plays`);
      const players = report.boxscore.players.find((t) => t.team.id === side.team.id).statistics, group = (name) => players.find((x) => x.name === name);
      const yards = (name) => group(name).athletes.reduce((n, a) => n + Number(a.stats[1]), 0);
      assert.equal(yards('receiving'), yards('passing'), `${side.team.abbreviation} catches and throws`);
      const stats = Object.fromEntries(report.boxscore.teams.find((t) => t.team.id === side.team.id).statistics.map((x) => [x.name, x.displayValue]));
      assert.equal(Number(stats.rushingYards), yards('rushing'));
      assert.equal(Number(stats.totalYards), Number(stats.netPassingYards) + Number(stats.rushingYards));
    }
  }
});

test('an address the sample does not know is reported, not guessed', () => {
  const W = S.build(MOMENTS[0]);
  assert.equal(S.respond('https://example.com/anything', W), undefined);
  assert.deepEqual(S.respond('https://x.supabase.co/rest/v1/some_other_table?select=*', W), []);
});
