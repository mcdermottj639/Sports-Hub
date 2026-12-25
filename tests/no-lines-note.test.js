'use strict';
// "No betting lines posted" is only for games without a line. Once every game of the day has started, or when just
// the model's own forecast is missing, the page has to say that instead. Runs the app's own functions.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const app = read('app.js');
const take = (name) => { const at = app.indexOf(`\nfunction ${name}(`), end = app.indexOf('\n}\n', at); assert.ok(at > 0 && end > at, name); return app.slice(at, end + 2); };

function board(...names) {
  const box = { AI_MATH: require('../ai-model-utils.js'), SportsHubSignalsCore: require('../supabase/functions/_shared/betting-signals-core.js') };
  box.globalThis = box; vm.createContext(box);
  vm.runInContext(names.map(take).join('\n'), box);
  return box;
}
const team = (abbr) => ({ name: abbr + ' club', abbr }), odds = { details: 'BOS -4.5', spread: -4.5, homeTeamOdds: { favorite: true }, awayTeamOdds: {} };
const row = (extra = {}, game = {}) => ({ info: null, g: { home: team('BOS'), away: team('NY'), ...game }, ...extra });

test('an empty board says why: nothing left to price, no signal, or no line', () => {
  const { whyNoPlays } = board('normOdds', 'whyNoPlays');
  assert.equal(whyNoPlays([]), 'over', 'every game has started, so the books are not the reason');
  assert.equal(whyNoPlays([row({ info: { favName: 'BOS club' } })]), 'lines');
  assert.equal(whyNoPlays([row({}, { odds })]), 'lines', 'a withheld forecast does not take the line away');
  assert.equal(whyNoPlays([row(), row({}, { odds: null })]), 'none');
  assert.equal(whyNoPlays([row(), row({}, { odds })]), 'lines', 'one posted line is enough');
});

test('Home and both Models boards ask the same question', () => {
  assert.equal(app.match(/(?<!function )whyNoPlays\((?:live|upcoming)\)/g).length, 3);
  assert.equal(app.match(/No betting lines posted/g).length, 3, 'a new board has to ask it too');
  for (const at of [...app.matchAll(/No betting lines posted/g)].map((m) => m.index))
    assert.match(app.slice(at - 160, at), /none: '📭 $|why === 'none'\) \{\s+container\.appendChild\(el\('div', 'ai-note', '📭 $/);
});

test("Pick'em never says 'no spread posted' under a spread", () => {
  const card = ({ spread = null, state = 'scheduled', read = null }) => {
    const box = board('pkGameHTML');
    Object.assign(box, { esc: String, normOdds: () => null, pkSpread: () => spread, pkDrift: () => null, pkIsKey: () => false, pkGrade: () => null,
      gameState: () => state, pkSpTxt: (n) => (n == null ? 'PK' : (n > 0 ? '+' : '') + n), pkModelSide: () => null, pkStoredRead: () => null,
      ATS_EDGE_MIN: { nfl: 2 }, heatCls: () => 'heat', pkModelRes: () => null, Date });
    const html = box.pkGameHTML({}, { picks: {} }, { id: '1', date: '2026-12-27T18:00:00Z', home: team('PHI'), away: team('HOU') }, { info: null, atsR: read }, false);
    return html.match(/<span class="pk-md-none">([^<]*)</)?.[1] ?? null;
  };
  assert.match(card({}), /^No spread posted/);
  assert.equal(card({ spread: -3.5 }), 'The model has no spread read on this game right now.');
  assert.match(card({ spread: -3.5, state: 'live' }), /^The line is no longer posted/);
  assert.equal(card({ spread: -3.5, read: { home: true, proj: 6, edge: 2.5, abbr: 'PHI', label: 'PHI -3.5', qualifies: true } }), null, 'a real read replaces the line');
});
