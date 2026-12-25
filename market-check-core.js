// Market Check: for every league and market, did the official picks beat the later
// line, and what may the app call them? Read-only arithmetic over saved rows. No model
// fitting. Rules and thresholds are locked in docs/MARKET_CHECK.md (market-check-v1).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SportsHubMarketCheck = api;
})(globalThis, function () {
  'use strict';

  const RULES = 'market-check-v1';
  const FORWARD_START = '2026-12-19T05:00:00Z'; // Dec 19 2026, 00:00 ET
  const SPORTS = ['nfl', 'cfb', 'nba', 'cbb', 'mlb'];
  const MARKETS = ['moneyline', 'spread', 'total'];
  const NAMES = { nfl: 'NFL', cfb: 'College football', nba: 'NBA', cbb: 'College basketball', mlb: 'MLB' };
  const CLOSE_WINDOW_MIN = 180;
  const Z = 1.96;
  const PHI0 = 0.3989422804014327;
  const GATE = { watch: 50, edge: 150, pass: 100, recent: 100, tierMin: 100, sigmaMin: 30 };
  const SPLIT = { spread: { nfl: 2, cfb: 3, nba: 3, cbb: 3, mlb: 1.5 }, total: 4 };
  const versionFor = s => (s === 'nfl' ? 'nfl-football-v1' : s === 'nba' ? 'nba-v1' : s === 'cbb' ? 'cbb-v1' : 'v239');

  const num = v => (v == null || String(v).trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const american = v => { const n = num(v); return n != null && Math.abs(n) >= 100 ? n : null; };
  const implied = v => { const n = american(v); return n == null ? null : n < 0 ? -n / (100 - n) : 100 / (100 + n); };
  const decimal = v => { const n = american(v); return n == null ? null : n < 0 ? 1 + 100 / -n : 1 + n / 100; };
  const noVig = (a, b) => { const x = implied(a), y = implied(b); return x == null || y == null ? null : x / (x + y); };
  const isDraftKings = name => String(name || '').toLowerCase().replace(/\s+/g, '') === 'draftkings';
  const round = (v, d = 4) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
  const unitKey = (sport, market) => `${sport}|${market}`;
  const eventKey = r => `${r.sport}|${r.event_id}`;
  const isOver = r => /^over/i.test(String(r.selection || ''));
  const isUnder = r => /^under/i.test(String(r.selection || ''));

  /** Official model version, saved before the start, one pick per game per market (earliest capture). */
  function official(rows, vf = versionFor) {
    const best = new Map();
    for (const r of rows || []) {
      if (!r || !SPORTS.includes(r.sport) || !MARKETS.includes(r.market)) continue;
      if (r.model_version !== vf(r.sport) || r.result === 'void') continue;
      const start = Date.parse(r.starts_at), cap = Date.parse(r.captured_at);
      if (!Number.isFinite(start) || !Number.isFinite(cap) || cap >= start) continue;
      const k = `${eventKey(r)}|${r.market}`, cur = best.get(k);
      if (!cur || cap < Date.parse(cur.captured_at)) best.set(k, r);
    }
    return [...best.values()];
  }

  /** The last saved DraftKings quote counts only if it was saved before the start and within 180 minutes of it. */
  function usableClose(r, q) {
    if (!q || !isDraftKings(q.provider_name)) return null;
    const start = Date.parse(r.starts_at), seen = Date.parse(q.observed_at);
    if (!Number.isFinite(start) || !Number.isFinite(seen) || seen >= start) return null;
    const minutes = (start - seen) / 60000;
    return minutes <= CLOSE_WINDOW_MIN ? { ...q, minutesBefore: Math.round(minutes) } : null;
  }

  /** +1 when the pick is the baseline side (underdog, or the over), -1 for the other side, 0 when there is none. */
  function baselineSide(r) {
    if (r.market === 'spread') {
      const l = num(r.line);
      if (l == null || l === 0 || typeof r.selection_home !== 'boolean') return 0;
      return (l > 0) === r.selection_home ? 1 : -1;
    }
    if (r.market === 'total') return isOver(r) ? 1 : isUnder(r) ? -1 : 0;
    const p = num(r.market_probability);
    return p == null || p === 0.5 ? 0 : p < 0.5 ? 1 : -1;
  }

  /** Points between the model and the line (spread, total), or model chance minus market chance in points (moneyline). */
  function disagreement(r) {
    const l = num(r.line), p = num(r.projection);
    if (r.market === 'spread') return l == null || p == null ? null : Math.abs(p + l);
    if (r.market === 'total') return l == null || p == null ? null : Math.abs(p - l);
    const m = num(r.model_probability), k = num(r.market_probability);
    return m == null || k == null ? null : (m - k) * 100;
  }

  /** Closing line value from the bettor's seat, plus the closing no-vig chance of the picked side. */
  function closing(r, quote) {
    const c = usableClose(r, quote);
    if (!c) return null;
    if (r.market === 'moneyline') {
      const ph = noVig(c.home_price, c.away_price), at = num(r.market_probability);
      if (ph == null || at == null || typeof r.selection_home !== 'boolean') return null;
      const pc = r.selection_home ? ph : 1 - ph;
      return { clv: (pc - at) * 100, pClose: pc, closeLine: null, minutesBefore: c.minutesBefore };
    }
    const pick = num(r.line), close = num(c.line);
    if (pick == null || close == null) return null;
    if (r.market === 'spread') {
      if (typeof r.selection_home !== 'boolean') return null;
      const ph = noVig(c.home_price, c.away_price);
      return { clv: r.selection_home ? pick - close : close - pick,
        pClose: ph == null ? 0.5 : r.selection_home ? ph : 1 - ph, closeLine: close, minutesBefore: c.minutesBefore };
    }
    if (!isOver(r) && !isUnder(r)) return null;
    const po = noVig(c.over_price, c.under_price);
    return { clv: isOver(r) ? close - pick : pick - close,
      pClose: po == null ? 0.5 : isOver(r) ? po : 1 - po, closeLine: close, minutesBefore: c.minutesBefore };
  }

  /** Result minus line: home margin plus home spread, or points scored minus the total. */
  function residual(r) {
    const h = num(r.final_home_score), a = num(r.final_away_score), l = num(r.line);
    if (h == null || a == null || l == null) return null;
    return r.market === 'spread' ? h - a + l : r.market === 'total' ? h + a - l : null;
  }

  /** 1 unit at the saved price: a win pays the price, a loss is -1, a push is 0. */
  function profit(r) {
    const d = decimal(r.price);
    if (d == null) return null;
    return r.result === 'win' ? d - 1 : r.result === 'loss' ? -1 : r.result === 'push' ? 0 : null;
  }

  function stat(values) {
    const n = values.length;
    if (!n) return { n: 0, mean: null, se: null, lo: null, hi: null };
    const mean = values.reduce((t, v) => t + v, 0) / n;
    if (n < 2) return { n, mean, se: null, lo: null, hi: null };
    const se = Math.sqrt(values.reduce((t, v) => t + (v - mean) ** 2, 0) / (n - 1)) / Math.sqrt(n);
    return { n, mean, se, lo: mean - Z * se, hi: mean + Z * se };
  }
  const sd = values => { const s = stat(values); return s.se == null ? null : s.se * Math.sqrt(s.n); };

  /** Chance the pick wins given where the line closed, then return at the saved price. */
  function expectedReturn(m, sigma) {
    const d = decimal(m.r.price);
    if (!m.c || d == null) return null;
    let p = m.c.pClose;
    if (m.r.market !== 'moneyline') {
      if (sigma == null) return null;
      p += m.c.clv * PHI0 / sigma;
    }
    return Math.min(0.99, Math.max(0.01, p)) * d - 1;
  }

  /** Everything the gate reads for one window (history or forward) of one league × market. */
  function windowStats(list, sigma, market, sport) {
    const settled = list.filter(m => ['win', 'loss', 'push'].includes(m.r.result));
    const w = settled.filter(m => m.r.result === 'win').length, l = settled.filter(m => m.r.result === 'loss').length;
    const decided = w + l, pct = decided ? w / decided : null;
    const winSe = decided ? Math.sqrt(pct * (1 - pct) / decided) : null;
    const priced = settled.filter(m => m.prof != null);
    const fair = priced.filter(m => num(m.r.market_probability) != null);
    const withClose = list.filter(m => m.c);
    const sided = withClose.filter(m => m.s !== 0);
    const base = sided.length ? sided.reduce((t, m) => t + m.s * m.c.clv, 0) / sided.length : 0;
    for (const m of withClose) m.excess = m.c.clv - m.s * base;
    const latest = withClose.slice().sort((a, b) => b.start - a.start).slice(0, GATE.recent);
    const bucketOf = m => {
      if (market === 'moneyline') return m.r.tier ? 'large' : 'small';
      const cut = market === 'spread' ? SPLIT.spread[sport] : SPLIT.total;
      return m.d == null ? null : m.d >= cut ? 'large' : 'small';
    };
    const bucket = name => {
      const inB = list.filter(m => bucketOf(m) === name), cl = inB.filter(m => m.c), pr = inB.filter(m => m.prof != null);
      return { picks: inB.length, w: inB.filter(m => m.r.result === 'win').length, l: inB.filter(m => m.r.result === 'loss').length,
        clv: stat(cl.map(m => m.c.clv)), excess: stat(cl.map(m => m.excess)), roi: stat(pr.map(m => m.prof)) };
    };
    return {
      picks: list.length, w, l, p: settled.length - decided, decided, winPct: pct,
      winLo: pct == null ? null : pct - Z * winSe, winHi: pct == null ? null : pct + Z * winSe,
      roi: stat(priced.map(m => m.prof)),
      noSkill: stat(fair.map(m => num(m.r.market_probability) * decimal(m.r.price) - 1)).mean,
      close: { n: withClose.length, coverage: list.length ? withClose.length / list.length : null },
      clv: stat(withClose.map(m => m.c.clv)),
      beat: withClose.filter(m => m.c.clv > 0).length, tied: withClose.filter(m => m.c.clv === 0).length,
      worse: withClose.filter(m => m.c.clv < 0).length,
      baseline: sided.length ? base : null,
      baselineShare: sided.length ? sided.filter(m => m.s > 0).length / sided.length : null,
      sameMix: withClose.length ? base * withClose.reduce((t, m) => t + m.s, 0) / withClose.length : null,
      excess: stat(withClose.map(m => m.excess)),
      ev: stat(withClose.map(m => expectedReturn(m, sigma)).filter(v => v != null)),
      recent: latest.length ? latest.reduce((t, m) => t + m.excess, 0) / latest.length : null,
      buckets: { small: bucket('small'), large: bucket('large') },
    };
  }

  /** History, frozen at the lock: a lead earns Watch, a losing record starts at Pass. */
  function historyTier(h) {
    if (h.close.n >= GATE.tierMin && h.clv.mean > 0 && h.excess.lo > 0) return 'lead';
    if (h.decided >= GATE.tierMin && h.winHi < 0.5) return 'losing';
    if (h.close.n >= GATE.tierMin && h.excess.hi < 0) return 'losing';
    return 'none';
  }

  /** The forward table: Edge, then Pass, then Watch, else Forecast. */
  function forwardStatus(f) {
    const n = f.close.n;
    const checks = {
      picks: n >= GATE.edge,
      clv: f.clv.lo != null && f.clv.lo > 0,
      excess: f.excess.lo != null && f.excess.lo > 0,
      expected: f.ev.mean != null && f.ev.mean > 0,
      realized: f.roi.mean != null && f.roi.mean >= 0,
      recent: f.recent != null && f.recent > 0,
    };
    let status = 'forecast';
    if (Object.values(checks).every(Boolean)) status = 'edge';
    else if (n >= GATE.pass && ((f.clv.hi != null && f.clv.hi < 0) || (f.excess.hi != null && f.excess.hi < 0))) status = 'pass';
    else if (f.decided >= GATE.pass && f.winHi < 0.5) status = 'pass';
    else if (n >= GATE.watch && f.clv.mean > 0 && f.excess.mean > 0) status = 'watch';
    return { status, checks };
  }

  /** Starting status comes from history; forward picks take over once there are enough of them. */
  function decide(tier, forward, hasClose) {
    const start = tier === 'lead' ? 'watch' : tier === 'losing' ? 'pass' : 'forecast';
    const fw = forwardStatus(forward);
    const need = start === 'pass' ? GATE.pass : GATE.watch;
    const have = hasClose ? forward.close.n : forward.decided;
    let status = start;
    if (!hasClose) status = fw.status === 'pass' && forward.decided >= need ? 'pass' : start === 'watch' ? 'forecast' : start;
    else if (have >= need) status = fw.status;
    return { status, start, need, have, checks: fw.checks, decidedBy: hasClose && have >= need ? 'forward' : 'history' };
  }

  const pack = s => ({ n: s.n, mean: round(s.mean), se: round(s.se), lo: round(s.lo), hi: round(s.hi) });
  function packWindow(w) {
    const b = x => ({ picks: x.picks, w: x.w, l: x.l, clv: pack(x.clv), excess: pack(x.excess), roi: pack(x.roi) });
    return { picks: w.picks, w: w.w, l: w.l, p: w.p, decided: w.decided, winPct: round(w.winPct), winLo: round(w.winLo), winHi: round(w.winHi),
      roi: pack(w.roi), noSkill: round(w.noSkill), close: { n: w.close.n, coverage: round(w.close.coverage) },
      clv: pack(w.clv), beat: w.beat, tied: w.tied, worse: w.worse, baseline: round(w.baseline), baselineShare: round(w.baselineShare),
      sameMix: round(w.sameMix), excess: pack(w.excess), ev: pack(w.ev), recent: round(w.recent),
      buckets: { small: b(w.buckets.small), large: b(w.buckets.large) } };
  }

  const weekOf = ms => { const d = new Date(ms); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

  /** One league × market. `quotes` maps "sport|event_id" to { moneyline, spread, total } closing rows. */
  function unit(picks, quotes, { sport, market, now, forwardStart = FORWARD_START, lock = null }) {
    const fs = Date.parse(forwardStart);
    const all = picks.filter(r => r.sport === sport && r.market === market).map(r => {
      const start = Date.parse(r.starts_at);
      return { r, start, c: closing(r, quotes?.[eventKey(r)]?.[market]), s: baselineSide(r), d: disagreement(r), res: residual(r), prof: profit(r), excess: null };
    }).filter(m => m.start <= now);
    const res = all.map(m => m.res).filter(v => v != null);
    const sigma = market === 'moneyline' || res.length < GATE.sigmaMin ? null : sd(res);
    const history = windowStats(all.filter(m => m.start < fs), sigma, market, sport);
    const forward = windowStats(all.filter(m => m.start >= fs), sigma, market, sport);
    const hasClose = history.close.n + forward.close.n > 0;
    const frozen = lock?.tiers?.[unitKey(sport, market)];
    const tier = frozen || historyTier(history);
    const weeks = new Map();
    for (const m of all) {
      if (!m.c) continue;
      const k = weekOf(m.start), w = weeks.get(k) || { w: k, n: 0, clv: 0, excess: 0 };
      w.n++; w.clv += m.c.clv; w.excess += m.excess; weeks.set(k, w);
    }
    const last = all.reduce((t, m) => Math.max(t, m.start), 0);
    return { sport, market, tier, tierFrozen: !!frozen, ...decide(tier, forward, hasClose), hasClose,
      active: last > 0 && now - last < 21 * 864e5, sigma: round(sigma, 2), sigmaN: res.length,
      history: packWindow(history), forward: packWindow(forward),
      weekly: [...weeks.values()].sort((a, b) => a.w.localeCompare(b.w)).map(w => ({ w: w.w, n: w.n, clv: round(w.clv / w.n, 3), excess: round(w.excess / w.n, 3), fwd: Date.parse(w.w) + 7 * 864e5 > fs })) };
  }

  /** Games that have not started: one row per game with its three saved picks and one projected score. */
  const flagsOf = r => (Array.isArray(r?.quality) ? r.quality.filter(f => typeof f === 'string' && f.trim()).map(f => f.trim().slice(0, 60)) : []);
  function upcoming(picks, now, statusOf) {
    const games = new Map();
    for (const r of picks) {
      const start = Date.parse(r.starts_at);
      if (!(start > now)) continue;
      const k = eventKey(r), g = games.get(k) || { sport: r.sport, id: String(r.event_id), matchup: r.matchup, start: new Date(start).toISOString(), markets: {}, rows: {} };
      g.rows[r.market] = r;
      g.markets[r.market] = { pick: r.selection, status: statusOf(r.sport, r.market), tier: r.tier || null,
        side: r.selection_home === true ? 'home' : r.selection_home === false ? 'away' : null,
        line: num(r.line), price: american(r.price), model: r.market === 'moneyline' ? round(num(r.model_probability), 3) : round(num(r.projection), 1),
        market: r.market === 'moneyline' ? round(num(r.market_probability), 3) : null, gap: round(disagreement(r), 1) ,
        // Lab: quality flags saved with the pick (for example "Provisional forecast"), so a gap is never printed without them.
        ...(flagsOf(r).length ? { flags: flagsOf(r) } : {}) };
      games.set(k, g);
    }
    return [...games.values()].map(g => {
      const src = g.rows.spread || g.rows.total || g.rows.moneyline, f = src?.forecast || src?.snapshot?.forecast || null;
      const margin = num(f?.margin) ?? num(g.rows.spread?.projection), total = num(f?.total) ?? num(g.rows.total?.projection);
      const m = /^(.+?)\s+@\s+(.+)$/.exec(String(g.matchup || ''));
      const away = m ? m[1].trim() : null, home = m ? m[2].trim() : null;
      let score = null;
      if (margin != null && total != null) {
        let h = Math.round((total + margin) / 2), a = Math.round((total - margin) / 2);
        if (h === a && margin !== 0) margin > 0 ? h++ : a++;
        score = { home: h, away: a };
      }
      const ml = g.rows.moneyline;
      const split = !!(ml && margin != null && Math.abs(margin) >= 1 && typeof ml.selection_home === 'boolean' && ml.selection_home !== margin > 0);
      return { sport: g.sport, id: g.id, away, home, matchup: g.matchup, start: g.start, score, split, markets: g.markets };
    }).sort((a, b) => SPORTS.indexOf(a.sport) - SPORTS.indexOf(b.sport) || a.start.localeCompare(b.start));
  }

  /** The whole document the page reads. */
  function build(rows, quotes, { now = Date.now(), forwardStart = FORWARD_START, lock = null, versionOf = versionFor } = {}) {
    const picks = official(rows, versionOf);
    const leagues = SPORTS.map(sport => ({ sport, name: NAMES[sport],
      units: MARKETS.map(market => unit(picks, quotes, { sport, market, now, forwardStart, lock })) }));
    const statusOf = (s, m) => leagues.find(l => l.sport === s)?.units.find(u => u.market === m)?.status || 'forecast';
    const units = leagues.flatMap(l => l.units);
    const count = s => units.filter(u => u.status === s && (u.history.picks || u.forward.picks)).length;
    return { schema: 1, rules: RULES, generatedAt: new Date(now).toISOString(), forwardStart, lockedAt: lock?.lockedAt || null,
      summary: { edge: count('edge'), watch: count('watch'), forecast: count('forecast'), pass: count('pass'),
        forwardPicks: units.reduce((t, u) => t + u.forward.close.n, 0) },
      gate: GATE, closeWindowMin: CLOSE_WINDOW_MIN, leagues, upcoming: upcoming(picks, now, statusOf) };
  }

  /** Labels that differ between the previous document and this one (same rules only). */
  function statusChanges(prev, next) {
    if (!prev || !Array.isArray(prev.leagues) || prev.rules !== next.rules) return [];
    const was = new Map(prev.leagues.flatMap(l => l.units).map(u => [unitKey(u.sport, u.market), u.status]));
    return next.leagues.flatMap(l => l.units).map(u => ({ unit: unitKey(u.sport, u.market), from: was.get(unitKey(u.sport, u.market)), to: u.status, at: next.generatedAt }))
      .filter(c => c.from && c.from !== c.to);
  }

  /** Of the games that started in the last `hours`, how many have a usable closing quote, per league.
   *  `since` maps a league to the first start time its quotes could have been saved. */
  function coverage(picks, quotes, { now = Date.now(), hours = 72, since = {} } = {}) {
    const out = {}, seen = new Set();
    for (const r of picks || []) {
      const start = Date.parse(r.starts_at), k = eventKey(r);
      if (seen.has(k) || !(start <= now) || start < now - hours * 36e5 || start < (Date.parse(since[r.sport]) || 0)) continue;
      seen.add(k);
      const o = out[r.sport] || (out[r.sport] = { games: 0, saved: 0 });
      o.games++;
      if (MARKETS.some(m => usableClose(r, quotes?.[k]?.[m]))) o.saved++;
    }
    return out;
  }

  /** Leagues with enough recent games to judge whose closing quotes are mostly missing. */
  function coverageGaps(cov, { minGames = 6, minShare = 0.6 } = {}) {
    return SPORTS.filter(s => cov?.[s] && cov[s].games >= minGames && cov[s].saved / cov[s].games < minShare);
  }

  /** The frozen starting point, written once when the rules are locked. */
  function makeLock(rows, quotes, { now = Date.now(), forwardStart = FORWARD_START, versionOf = versionFor } = {}) {
    const doc = build(rows, quotes, { now, forwardStart, versionOf });
    const tiers = {}, basis = {};
    for (const u of doc.leagues.flatMap(l => l.units)) {
      tiers[unitKey(u.sport, u.market)] = u.tier;
      basis[unitKey(u.sport, u.market)] = { picks: u.history.picks, decided: u.history.decided, winPct: u.history.winPct, winHi: u.history.winHi,
        closeN: u.history.close.n, clv: u.history.clv.mean, excess: u.history.excess.mean, excessLo: u.history.excess.lo, excessHi: u.history.excess.hi };
    }
    return { rules: RULES, lockedAt: new Date(now).toISOString(), forwardStart, tiers, basis };
  }

  return Object.freeze({ RULES, FORWARD_START, SPORTS, MARKETS, NAMES, CLOSE_WINDOW_MIN, GATE, SPLIT, versionFor, unitKey, eventKey,
    implied, decimal, noVig, isDraftKings, official, usableClose, baselineSide, disagreement, closing, residual, profit, stat,
    expectedReturn, windowStats, historyTier, forwardStatus, decide, unit, upcoming, build, makeLock, statusChanges, coverage, coverageGaps });
});
