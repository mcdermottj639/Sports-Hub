'use strict';
// One check per number fixed in the December review. The layout fixes are checked in a real
// browser by december-review-checks.cjs, which duo-posture-browser.cjs runs.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const read = name => readFileSync(path.join(__dirname, '..', name), 'utf8');
function part(code, start, end) {
  const a = code.indexOf(start), b = code.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'missing source for ' + start);
  return code.slice(a, b);
}

test('Today’s model record counts every league at that league’s own version', () => {
  const desk = read('desk.js');
  const tally = [['nfl', 'nfl-football-v1'], ['nba', 'nba-v1'], ['cbb', 'cbb-v1'], ['cfb', 'v239'], ['mlb', 'v239'],
    ['nfl', 'v239']] // the retired NFL model stays out
    .map(([s, v]) => ({ s, c: 1, q: { v, at: '2026-12-01T10:00:00Z', start: '2026-12-01T20:00:00Z', price: -110 } }));
  const ctx = vm.createContext({ AI_MODEL_VERSION: 'v239', AI_MATH: require('../ai-model-utils.js'), records: tally,
    root: { SportsHubNFLLive: require('../supabase/functions/_shared/nfl-live.js') }, results: {}, recordDetailsOpen: false });
  vm.runInContext(`${part(desk, 'const officialVersion =', '\n')}\n{${part(desk, "results.innerHTML = [['Winner'", "const updated = $d('desk-data-note')")}`, ctx);
  assert.match(ctx.results.innerHTML, /<b>Winner<\/b><small>5 settled · 5 priced<\/small><\/span><span><strong>5–0<\/strong>/);
});

test('a team’s record on Today skips games outside the standings', () => {
  const game = (away, home, a, h, more) => ({ s: 'nba', status: 'Final', away: { abbr: away, score: a }, home: { abbr: home, score: h }, ...more });
  const games = [game('BOS', 'SA', 100, 110), game('SA', 'DEN', 98, 105), game('BOS', 'SA', 120, 121, { counts: false })];
  const ctx = vm.createContext({ root: { HubRanks: { games: () => games } } });
  vm.runInContext(part(read('duo-hub.js'), 'function record(s,a)', 'function forecast('), ctx);
  assert.equal(ctx.record('nba', 'SA'), '1–1');
  assert.equal(ctx.record('nba', 'BOS'), '0–1');
});

test('the Matchup Lab job keeps preseason games and the NBA Cup final out of records and averages', t => {
  const run = spawnSync('python3', ['-B', '-c', `
import importlib.util, json, sys
from datetime import datetime
spec = importlib.util.spec_from_file_location('lab', sys.argv[1])
lab = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lab)
def game(i, day, season_type, kind, away, home):
    side = lambda where, team, score: {'homeAway': where, 'score': str(score), 'team': {'id': '1', 'abbreviation': team, 'name': team}}
    return {'id': i, 'date': day + 'T23:30Z', 'season': {'type': season_type}, 'competitions': [{'type': {'abbreviation': kind},
        'status': {'type': {'completed': True, 'state': 'post'}}, 'competitors': [side('away', *away), side('home', *home)]}]}
lab.box = lambda *a: {}
lab.scoreboards = lambda *a: [
    game('preseason', '2026-10-10', 1, 'STD', ('BOS', 140), ('SA', 90)),
    game('season', '2026-10-21', 2, 'STD', ('BOS', 100), ('SA', 110)),
    game('cup-final', '2026-12-12', 2, 'CC', ('SA', 130), ('BOS', 120)),
    game('playoffs', '2027-04-20', 3, 'STD', ('BOS', 150), ('SA', 80))]
teams, games = lab.build_league('nba', 2026, datetime(2027, 4, 21), '2027-04-21T12:00:00Z')
print(json.dumps({'games': [[g['id'], g.get('counts', True)] for g in games],
    'points': {t['abbr']: s['value'] for t in teams for s in t['stats'] if s['label'] == 'PPG'}}))
`, path.join(__dirname, '../scripts/espn-lab-evidence.py')], { encoding: 'utf8' });
  if (run.error?.code === 'ENOENT') return t.skip('python3 is not installed here');
  assert.equal(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.deepEqual(out.games, [['season', true], ['cup-final', false], ['playoffs', false]]);
  assert.deepEqual(out.points, { BOS: 100, SA: 110 });
});
