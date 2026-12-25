#!/usr/bin/env node
// Writes data/market-check.json: for every league and market, did the official saved
// picks beat the later DraftKings line, and what may the app call them (Edge, Watch,
// Forecast or Pass)? Rules: docs/MARKET_CHECK.md. Lab measurement, not a bet.
//
// Read-only. It reads ai_predictions and betting_quote_snapshots with the app's public
// read-only key and never writes to Supabase. Closing quotes cannot change once a game
// has started, so each started game is read once and kept in data/market-check-close.json.
//
// Run: node scripts/market-check.mjs            daily refresh (prints a PROBLEM line the first time a league's closing lines stop saving)
//      node scripts/market-check.mjs --init-lock  once, when the rules are locked
//      node scripts/market-check.mjs --rows rows.json --quotes quotes.json --now ISO   offline

import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const Core = require('../market-check-core.js');
const Live = require('../supabase/functions/_shared/nfl-live.js');

const SUPABASE = { url: 'https://oqrfdhoyyogjmiqmjhnp.supabase.co', key: 'sb_publishable_d5Jshv1Nakib7ROsgHVIVA_xHjp9QQV' };
const FILES = { doc: 'market-check.json', close: 'market-check-close.json', lock: 'market-check-lock.json' };
const FIELDS = 'event_id,sport,market,model_version,matchup,starts_at,captured_at,selection,selection_home,tier,quality,price,line,projection,model_probability,market_probability,result,final_home_score,final_away_score,forecast:snapshot->forecast';
const QUOTE_FIELDS = 'market,line,home_price,away_price,over_price,under_price,provider_name,observed_at';
// The collector began saving quotes for these leagues on Dec 18 2026 (6:37 PM ET run), so
// games that started earlier can never have one and do not count as a gap.
const QUOTES_SINCE = { cbb: '2026-12-19T00:00:00Z', mlb: '2026-12-19T00:00:00Z' };
// A league with 6 or more games in the last 3 days and under 60% of them saved is a gap. The
// first run that sees a gap prints PROBLEM (the daily task tells Jack once); later runs print STILL.
const WATCH = { hours: 72, minGames: 6, minShare: 0.6 };

async function get(path) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${SUPABASE.url}/rest/v1/${path}`, { headers: { apikey: SUPABASE.key, Authorization: `Bearer ${SUPABASE.key}` } });
    if (res.ok) return res.json();
    if (attempt >= 2 || res.status < 500) throw new Error(`market-check: HTTP ${res.status} reading ${path.split('?')[0]}`);
    await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
  }
}

async function fetchRows() {
  const all = [];
  for (const sport of Core.SPORTS) {
    for (let offset = 0; ; offset += 1000) {
      const rows = await get(`ai_predictions?sport=eq.${sport}&model_version=eq.${Live.versionFor(sport)}&select=${FIELDS}&order=id.asc&limit=1000&offset=${offset}`);
      all.push(...rows);
      if (rows.length < 1000) break;
    }
  }
  return all;
}

/** cache entry: { s: start ISO, q: { spread: [line, home, away, at], total: [line, over, under, at], moneyline: [home, away, at] } | null } */
const pack = q => !q ? null : Object.fromEntries(Object.entries(q).map(([m, r]) => [m,
  m === 'moneyline' ? [r.home_price, r.away_price, r.observed_at] : m === 'spread' ? [Number(r.line), r.home_price, r.away_price, r.observed_at] : [Number(r.line), r.over_price, r.under_price, r.observed_at]]));
const unpack = q => !q ? null : Object.fromEntries(Object.entries(q).map(([m, a]) => [m,
  m === 'moneyline' ? { home_price: a[0], away_price: a[1], observed_at: a[2], provider_name: 'DraftKings' }
    : m === 'spread' ? { line: a[0], home_price: a[1], away_price: a[2], observed_at: a[3], provider_name: 'DraftKings' }
      : { line: a[0], over_price: a[1], under_price: a[2], observed_at: a[3], provider_name: 'DraftKings' }]));

/** Read the last pregame DraftKings quote for every started game not read yet. */
export async function refreshClose(picks, cache, now) {
  const starts = new Map();
  for (const r of picks) {
    const start = Date.parse(r.starts_at);
    if (start <= now) starts.set(Core.eventKey(r), new Date(start).toISOString());
  }
  const todo = [...starts].filter(([k, s]) => !cache.events[k] || cache.events[k].s !== s);
  const covered = {};
  for (const sport of new Set(todo.map(([k]) => k.split('|')[0]))) {
    covered[sport] = (await get(`betting_quote_snapshots?sport=eq.${sport}&select=id&limit=1`)).length > 0;
  }
  let read = 0;
  const queue = todo.filter(([k]) => covered[k.split('|')[0]]);
  const worker = async () => {
    for (let job; (job = queue.pop());) {
      const [k, s] = job, [sport, id] = k.split('|');
      const rows = await get(`betting_quote_snapshots?sport=eq.${sport}&event_id=eq.${encodeURIComponent(id)}&observed_at=lt.${encodeURIComponent(s)}&select=${QUOTE_FIELDS}&order=observed_at.desc&limit=12`);
      const q = {};
      for (const row of rows) if (Core.isDraftKings(row.provider_name) && Core.MARKETS.includes(row.market) && !q[row.market]) q[row.market] = row;
      cache.events[k] = { s, q: Object.keys(q).length ? pack(q) : null };
      read++;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { read, skipped: todo.length - read };
}

export const quotesFrom = cache => Object.fromEntries(Object.entries(cache.events).map(([k, e]) => [k, unpack(e.q)]).filter(([, q]) => q));

const readJSON = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback);

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const has = k => process.argv.includes(k);
  const dir = arg('--out') || join(ROOT, 'data');
  const now = arg('--now') ? Date.parse(arg('--now')) : Date.now();
  mkdirSync(dir, { recursive: true });
  const rows = arg('--rows') ? JSON.parse(readFileSync(arg('--rows'), 'utf8')) : await fetchRows();
  const picks = Core.official(rows, Live.versionFor);
  let quotes;
  if (arg('--quotes')) quotes = JSON.parse(readFileSync(arg('--quotes'), 'utf8'));
  else {
    const cache = readJSON(join(dir, FILES.close), { schema: 1, events: {} });
    const got = await refreshClose(picks, cache, now);
    writeFileSync(join(dir, FILES.close), JSON.stringify(cache) + '\n');
    console.log(`market-check: read closing quotes for ${got.read} games (${got.skipped} in leagues with none saved)`);
    quotes = quotesFrom(cache);
  }
  const lockFile = join(dir, FILES.lock);
  if (has('--init-lock')) {
    if (existsSync(lockFile)) throw new Error('market-check: the rules are already locked; a change needs a new rules version');
    writeFileSync(lockFile, JSON.stringify(Core.makeLock(rows, quotes, { now, versionOf: Live.versionFor }), null, 1) + '\n');
    console.log('market-check: starting tiers locked');
  }
  const lock = readJSON(lockFile, null);
  if (lock && (lock.rules !== Core.RULES || lock.forwardStart !== Core.FORWARD_START)) throw new Error('market-check: lock file does not match the rules in market-check-core.js');
  const doc = Core.build(rows, quotes, { now, lock, versionOf: Live.versionFor });
  doc.label = 'Lab measurement, not a bet';
  // Every label change since the lock is kept, so the page can say what changed and when.
  const prev = readJSON(join(dir, FILES.doc), null);
  const fresh = Core.statusChanges(prev, doc);
  doc.changes = [...(prev && prev.rules === doc.rules ? prev.changes || [] : []), ...fresh].slice(-40);
  doc.coverage = Core.coverage(picks, quotes, { now, hours: WATCH.hours, since: QUOTES_SINCE });
  doc.gaps = Core.coverageGaps(doc.coverage, WATCH);
  writeFileSync(join(dir, FILES.doc), JSON.stringify(doc) + '\n');
  const line = doc.leagues.map(l => `${l.sport} ${l.units.map(u => u.status).join('/')}`).join(' · ');
  console.log(`market-check: ${line} · ${doc.upcoming.length} upcoming games · ${doc.summary.forwardPicks} forward picks with a closing quote`);
  console.log(`market-check: label changes: ${fresh.length ? fresh.map(c => `${c.unit} ${c.from} -> ${c.to}`).join(', ') : 'none'}`);
  const cov = Core.SPORTS.filter(s => doc.coverage[s]).map(s => `${s} ${doc.coverage[s].saved}/${doc.coverage[s].games}`);
  console.log(`market-check: closing lines saved, games started in the last 3 days: ${cov.join(' · ') || 'no games'}`);
  const known = new Set(prev && Array.isArray(prev.gaps) ? prev.gaps : []);
  for (const s of doc.gaps) {
    const c = doc.coverage[s];
    console.log(`${known.has(s) ? 'STILL' : 'PROBLEM'}: closing lines are not saving for ${s.toUpperCase()}: ${c.saved} of ${c.games} games started in the last 3 days have one`);
  }
}
