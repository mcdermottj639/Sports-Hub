#!/usr/bin/env node
// Writes data/today-picks.json: today's official saved pregame forecasts for NBA,
// men's college basketball and the NFL, for the Home Screen widget.
//
// SAME NUMBERS AS THE APP. Nothing is re-modelled here. The scheduled collector
// already runs the official models (_shared/nba-model.js, cbb-model.js and the
// NFL engine routed by _shared/nfl-live.js) and saves each pregame forecast in
// ai_predictions. This script reads those rows with the app's public read-only
// key and selects them with the app's own functions: desk-core.js gameForecasts
// (official version per sport, no void rows, captured before start) and gameRead
// (edge = model win chance minus the no-vig market chance, in points).
//
// Forecasts only: no stake sizes and no betting-advice wording. Missing values
// are null. Run: node scripts/publish-picks.mjs [--date YYYY-MM-DD] [--rows file.json]
// It is not scheduled; a GitHub Actions schedule waits on the owner's yes.

import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
require('../supabase/functions/_shared/known-teams.js');
const Desk = require('../desk-core.js');
const Live = require('../supabase/functions/_shared/nfl-live.js');

export const LEAGUES = { nba: 'NBA', cbb: 'CBB', nfl: 'NFL' };
export const MAX_BYTES = 100_000;
const SUPABASE = { url: 'https://oqrfdhoyyogjmiqmjhnp.supabase.co', key: 'sb_publishable_d5Jshv1Nakib7ROsgHVIVA_xHjp9QQV' };

const num = v => (v == null || String(v).trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const round = (v, d) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);

/** Today in New York, as the collector's slate_date. */
export function etDate(now = new Date()) {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

/** "PHI @ ORL" → {away, home}. */
function sides(matchup) {
  const m = /^(.+?)\s+@\s+(.+)$/.exec(String(matchup || ''));
  return m ? { away: m[1].trim(), home: m[2].trim() } : { away: null, home: null };
}

/** The book spread as the app writes it, home-oriented odds.spread (negative = home favored). */
function bookLine(odds, away, home) {
  const s = num(odds?.spread);
  if (s == null) return null;
  if (s === 0) return 'PK';
  return `${s < 0 ? home : away} -${Math.abs(s)}`;
}

/** Build the document from ai_predictions rows. Pure; tested offline. */
export function buildPicks(rows, { date, generatedAt = new Date().toISOString() } = {}) {
  const today = (rows || []).filter(r => r && LEAGUES[r.sport] && String(r.slate_date).slice(0, 10) === date);
  const forecasts = Desk.gameForecasts(today, Live.versionFor);
  const picks = [];
  for (const markets of forecasts.values()) {
    const any = markets.get('moneyline') || markets.get('spread') || markets.get('total');
    const { away, home } = sides(any.matchup);
    const ml = markets.get('moneyline') || null;
    const sp = markets.get('spread') || null;
    const tot = markets.get('total') || null;
    const read = Desk.gameRead(markets, ml?.snapshot?.odds || sp?.snapshot?.odds || null,
      { away: { abbr: away }, home: { abbr: home } });
    const f = ml?.snapshot?.forecast || sp?.snapshot?.forecast || tot?.snapshot?.forecast || {};
    const homeMargin = num(f.margin) ?? num(sp?.projection);
    const winnerHome = ml ? !!ml.selection_home : (homeMargin != null ? homeMargin > 0 : null);
    picks.push({
      lg: LEAGUES[any.sport], espnId: String(any.event_id), away, home,
      start: new Date(any.starts_at).toISOString(),
      winner: winnerHome == null ? null : (winnerHome ? home : away),
      winProb: round(num(ml?.model_probability), 3),
      // Projected margin for the forecast winner (positive = by that many points).
      margin: homeMargin == null || winnerHome == null ? null : round(winnerHome ? homeMargin : -homeMargin, 1),
      total: round(num(f.total) ?? num(tot?.projection), 1),
      line: bookLine(ml?.snapshot?.odds || sp?.snapshot?.odds, away, home),
      edge: read?.edge ? read.edge.pts : null,
      // Lab: quality flags saved with the winner pick. Present only when there are any, so an
      // unflagged file is unchanged; a reader should not headline `edge` when this is set.
      ...(Desk.flags(ml).length ? { flags: Desk.flags(ml).map(f => String(f).slice(0, 60)) } : {}),
    });
  }
  picks.sort((a, b) => a.start.localeCompare(b.start) || a.lg.localeCompare(b.lg) || a.espnId.localeCompare(b.espnId));
  return checkPicks({ schema: 1, generatedAt, date, picks });
}

const PICK_KEYS = ['lg', 'espnId', 'away', 'home', 'start', 'winner', 'winProb', 'margin', 'total', 'line', 'edge'];
const ADVICE = /\b(bet|wager|stake|unit|units|lock|hammer|play|bankroll|tier|best|alert)\b/i;

/** Publication gate: exact keys, sane numbers, no advice wording, under 100 KB. */
export function checkPicks(doc) {
  const fail = m => { throw new Error('today-picks: ' + m); };
  if (JSON.stringify(Object.keys(doc).sort()) !== JSON.stringify(['date', 'generatedAt', 'picks', 'schema'])) fail('top-level keys');
  if (doc.schema !== 1 || !/^\d{4}-\d{2}-\d{2}$/.test(doc.date)) fail('schema or date');
  for (const p of doc.picks) {
    if (JSON.stringify(Object.keys(p).filter(k => k !== 'flags').sort()) !== JSON.stringify(PICK_KEYS.slice().sort())) fail('pick keys');
    if ('flags' in p && !(Array.isArray(p.flags) && p.flags.length && p.flags.every(f => typeof f === 'string' && f && f.length <= 60 && !ADVICE.test(f)))) fail('flags');
    if (!Object.values(LEAGUES).includes(p.lg)) fail('league');
    if (p.winProb != null && !(p.winProb >= 0 && p.winProb <= 1)) fail('winProb');
    for (const k of ['margin', 'total', 'edge']) if (p[k] != null && !Number.isFinite(p[k])) fail(k);
    for (const k of ['away', 'home', 'winner', 'line']) if (p[k] != null && ADVICE.test(String(p[k]))) fail('advice wording in ' + k);
  }
  if (Buffer.byteLength(JSON.stringify(doc)) > MAX_BYTES) fail('over 100 KB');
  return doc;
}

async function fetchRows(date) {
  const versions = Object.keys(LEAGUES).map(Live.versionFor).join(',');
  const fields = 'event_id,sport,market,model_version,matchup,slate_date,starts_at,captured_at,selection,selection_home,line,projection,model_probability,market_probability,price,result,quality,snapshot';
  const all = [];
  for (let offset = 0; ; offset += 1000) {
    const url = `${SUPABASE.url}/rest/v1/ai_predictions?slate_date=eq.${date}&model_version=in.(${versions})&select=${fields}&order=starts_at.asc,id.asc&limit=1000&offset=${offset}`;
    const res = await fetch(url, { headers: { apikey: SUPABASE.key, Authorization: `Bearer ${SUPABASE.key}` } });
    if (!res.ok) throw new Error(`ai_predictions read failed: HTTP ${res.status}`);
    const rows = await res.json();
    all.push(...rows);
    if (rows.length < 1000) return all;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const date = arg('--date') || etDate();
  const rows = arg('--rows') ? JSON.parse(readFileSync(arg('--rows'), 'utf8')) : await fetchRows(date);
  const doc = buildPicks(rows, { date });
  mkdirSync(join(ROOT, 'data'), { recursive: true });
  writeFileSync(join(ROOT, 'data', 'today-picks.json'), JSON.stringify(doc, null, 1) + '\n');
  console.log(`today-picks: ${doc.picks.length} games for ${date}`);
}
