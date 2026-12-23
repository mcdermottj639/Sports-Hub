// Lab measurement, not a bet. Replays the EXACT live NFL feature builder on past seasons.
// Every feature uses only games that ended before the cutoff. Two cutoffs per game:
//   "ko"  = kickoff (how the live weights were trained)
//   "cap" = 5 days before kickoff (when the app usually freezes its pick)
// Usage: node lab/totals/nfl-features.cjs HISTORY.json OUT.json [firstSeason]
// HISTORY.json comes from: python3 scripts/nfl-data.py --start 2006 --end 2026 --output HISTORY.json
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const S = path.join(__dirname, '../../supabase/functions/_shared');
const F = require(path.join(S, 'nfl-football.js'));
const PPP = require(path.join(S, 'nfl-ppp-shadow.js'));
const config = require(path.join(S, 'nfl-football-config.js'));
const DAY = 864e5;

function replay(history, first = 2008, leads = { ko: 0, cap: 5 * DAY }) {
  const games = [...history.games].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const rows = [];
  const cache = {};
  for (const g of games) {
    if (g.season < first) continue;
    const row = { id: g.id, espn: g.espn, season: g.season, week: g.week, date: g.date, home: g.home, away: g.away, neutral: !!g.neutral, total: g.homeScore + g.awayScore };
    for (const [name, lead] of Object.entries(leads)) {
      const at = new Date(Date.parse(g.date) - lead).toISOString();
      if (cache[name]?.at !== at) cache[name] = { at, state: F.build(history, at) };
      const f = F.features(cache[name].state, g);
      if (!f) continue;
      row[name] = { f, official: F.predict(f, config)?.total ?? null };
      // PPP needs the live source stamps; give it the replay time so only the arithmetic is replayed.
      const p = PPP.project({ ...history, generatedAt: at, currentSeason: g.season, coverage: { expected: 0, available: 0 } }, { ...g, date: new Date(Date.parse(at) + 1000).toISOString() }, at);
      row[name].ppp = p.available ? p.total : null;
    }
    rows.push(row);
  }
  return rows;
}
module.exports = { replay };
if (require.main === module) {
  const history = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const rows = replay(history, Number(process.argv[4]) || 2008);
  fs.writeFileSync(process.argv[3], JSON.stringify(rows));
  console.log(`${rows.length} games replayed`);
}
