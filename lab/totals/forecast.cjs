// Lab measurement, not a bet. Frozen-challenger projections for upcoming NFL games, so they can be
// graded later against games nobody has seen. Prints numbers only, never a side.
// Usage: node lab/totals/forecast.cjs GAMES.json OUT.json [HISTORY.json] [AT]
//   GAMES.json: [{event, home, away, date, week, neutral, indoor?, playoffs?, line, lineAt, official}]
//   HISTORY.json defaults to data/nfl-football-live.json
// A game already in OUT.json keeps its first projection; nothing is rewritten.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '../..'), S = path.join(ROOT, 'supabase/functions/_shared');
const F = require(path.join(S, 'nfl-football.js')), PPP = require(path.join(S, 'nfl-ppp-shadow.js'));
const C = require('./totals-challenger.js'), config = require('./totals-lab-v1.json');

function forecast(games, history, at, existing = []) {
  const rows = new Map(existing.map((r) => [String(r.event), r])), skipped = [];
  for (const g of games) {
    if (rows.has(String(g.event))) continue;
    if (!(Date.parse(at) < Date.parse(g.date))) { skipped.push({ event: g.event, why: 'already started' }); continue; }
    const game = { ...g, season: g.season || history.currentSeason };
    const inputs = C.nflInputs({ F, PPP }, history, { ...game, ...C.nflFlags(history, game) }, at, g.features || null);
    const p = inputs && C.project(config, 'nfl', inputs, g.line);
    if (!p?.available) { skipped.push({ event: g.event, why: 'inputs missing' }); continue; }
    rows.set(String(g.event), { event: String(g.event), matchup: `${g.away} @ ${g.home}`, starts_at: g.date, at, line: g.line ?? null, line_at: g.lineAt || null,
      projection: +p.projection.toFixed(2), middle: +p.middle.toFixed(2), official: g.official ?? null, pick: null });
  }
  return { rows: [...rows.values()].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)), skipped };
}
module.exports = { forecast };
if (require.main === module) {
  const [gamesFile, out, historyFile, when] = process.argv.slice(2);
  const history = JSON.parse(fs.readFileSync(historyFile || path.join(ROOT, 'data/nfl-football-live.json'), 'utf8'));
  const at = when || new Date().toISOString();
  const old = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')).rows : [];
  const r = forecast(JSON.parse(fs.readFileSync(gamesFile, 'utf8')), history, at, old);
  fs.writeFileSync(out, JSON.stringify({ note: 'Lab measurement, not a bet. Projections only; no side is picked.', version: C.VERSION.nfl, source: history.generatedAt, rows: r.rows }, null, 1) + '\n');
  console.log(`${r.rows.length} projections saved, ${r.skipped.length} skipped`, r.skipped);
}
