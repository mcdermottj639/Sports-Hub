// Market Check status source (lab). ONE place every pick display asks:
// "what is this league × market allowed to say?" The answer is read from the
// latest validated data/market-check.json snapshot (rules market-check-v1,
// docs/MARKET_CHECK.md). It is never calculated from a model gap here.
//
//   edge     -> the pick may carry an Edge badge
//   watch    -> the pick may carry a Watch badge
//   forecast -> forecast only, no betting badge
//   pass     -> no pick label at all
//   null     -> snapshot missing, stale or invalid: no promotion (treated as a
//               plain forecast; never Edge or Watch)
//
// Display only. Saved tiers, official picks, grades and thresholds are untouched.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SportsHubMarketStatus = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const RULES = 'market-check-v1';
  const STATUSES = ['edge', 'watch', 'forecast', 'pass'];
  const MARKETS = ['moneyline', 'spread', 'total'];
  const MAX_AGE_H = 48;           // refreshed daily at 6:23 AM ET; two missed days = stale
  const MIN_CLOSE = 30;           // no closing-line number is read under 30 matched picks
  const LABEL = { edge: 'Edge', watch: 'Watch', forecast: 'Forecast', pass: 'Pass' };
  const market = (m) => { const k = String(m || '').toLowerCase(); return k === 'winner' || k === 'ml' ? 'moneyline' : k; };
  const key = (sport, m) => `${String(sport || '').toLowerCase()}|${market(m)}`;
  const EMPTY = (reason) => Object.freeze({ ok: false, reason, generatedAt: null, map: new Map(), units: [], summary: null, gaps: [] });

  /** Validate a snapshot. Anything doubtful returns ok:false, which promotes nothing. */
  function parse(doc, now = Date.now()) {
    if (!doc || typeof doc !== 'object') return EMPTY('missing');
    if (doc.schema !== 1 || doc.rules !== RULES) return EMPTY('invalid');
    const at = Date.parse(doc.generatedAt);
    if (!Number.isFinite(at) || at > now + 3600e3) return EMPTY('invalid');
    if (now - at > MAX_AGE_H * 3600e3) return EMPTY('stale');
    if (!Array.isArray(doc.leagues) || !doc.leagues.length) return EMPTY('invalid');
    const gaps = Array.isArray(doc.gaps) ? doc.gaps.map((g) => String(g?.sport ?? g).toLowerCase()) : [];
    const map = new Map(), units = [];
    for (const lg of doc.leagues) {
      for (const u of Array.isArray(lg?.units) ? lg.units : []) {
        const sport = String(u?.sport || lg?.sport || '').toLowerCase(), mk = market(u?.market);
        if (!sport || !MARKETS.includes(mk)) continue;
        let status = STATUSES.includes(u.status) ? u.status : null;
        // A league whose closing lines are not being saved cannot hold a promotion.
        const unchecked = gaps.includes(sport);
        if (unchecked && (status === 'edge' || status === 'watch')) status = null;
        map.set(key(sport, mk), status);
        const w = u.decidedBy === 'forward' ? u.forward : u.history;
        const closeN = Number(w?.close?.n) || 0;
        units.push({ sport, name: lg.name || sport.toUpperCase(), market: mk, status, unchecked,
          decidedBy: u.decidedBy || null, need: Number(u.need) || null, have: Number(u.have) || 0,
          picks: Number(w?.picks) || 0, closeN,
          clv: closeN >= MIN_CLOSE && Number.isFinite(Number(w?.clv?.mean)) ? Number(w.clv.mean) : null });
      }
    }
    if (!units.length) return EMPTY('invalid');
    const summary = { edge: 0, watch: 0, forecast: 0, pass: 0, unknown: 0 };
    units.forEach((u) => { summary[u.status || 'unknown'] += 1; });
    return Object.freeze({ ok: true, reason: null, generatedAt: new Date(at).toISOString(), map, units, summary, gaps });
  }

  let current = EMPTY('not loaded');
  const set = (doc, now) => { current = parse(doc, now); return current; };
  const clear = () => { current = EMPTY('not loaded'); };
  const state = () => current;
  /** edge | watch | forecast | pass | null (null = no validated snapshot for this unit). */
  const status = (sport, m) => (current.ok ? current.map.get(key(sport, m)) ?? null : null);
  /** The only betting badges a pick may carry. Everything else gets none. */
  const badge = (sport, m) => { const s = status(sport, m); return s === 'edge' || s === 'watch' ? { status: s, text: LABEL[s], cls: `mc-${s}` } : null; };
  /** False only for a Pass unit: its picks get no pick label. */
  const shown = (sport, m) => status(sport, m) !== 'pass';
  const rank = (sport, m) => { const s = status(sport, m); return s === 'edge' ? 0 : s === 'watch' ? 1 : 2; };

  // v401: football totals are a projection, not a pick. On games the models had
  // not seen, the betting line missed by less than they did (Performance >
  // Football totals test), so every screen prints "Model 46.1 · line 44.5" and
  // never an over or under. A fixed list, not a snapshot status: Market Check
  // cannot switch a side back on. Settled rows keep the side they were saved with.
  const PROJECTION_ONLY = ['nfl|total', 'cfb|total'];
  const projectionOnly = (sport, m) => PROJECTION_ONLY.includes(key(sport, m));
  /** The one wording for those markets. */
  const projectionText = (projection, line) => {
    const n = (v) => (v == null || String(v).trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));
    const p = n(projection), l = n(line);
    return `${p == null ? 'No projection saved' : `Model ${p.toFixed(1)}`} \u00b7 ${l == null ? 'no line' : `line ${l}`}`;
  };
  /** True when a saved row must be shown without its side. */
  const sideHidden = (r) => projectionOnly(r?.sport, r?.market) && !['win', 'loss', 'push'].includes(r?.result);

  let loading = null;
  /** Read the snapshot once per page load; consumers repaint on `sportshub:market-status`. */
  function load(fetchImpl = root && root.fetch) {
    if (loading) return loading;
    if (typeof fetchImpl !== 'function') return Promise.resolve(current);
    loading = Promise.resolve()
      .then(() => fetchImpl.call(root, 'data/market-check.json', { cache: 'no-store' }))
      .then((r) => (r && r.ok ? r.json() : null))
      .then((doc) => set(doc), () => current)
      .then((s) => {
        try { root.dispatchEvent(new root.CustomEvent('sportshub:market-status', { detail: { ok: s.ok, reason: s.reason } })); } catch { /* no DOM */ }
        return s;
      });
    return loading;
  }
  if (root && root.document && typeof root.fetch === 'function') load();

  return Object.freeze({ RULES, STATUSES, LABEL, MAX_AGE_H, MIN_CLOSE, parse, set, clear, state, status, badge, shown, rank,
    projectionOnly, projectionText, sideHidden, load });
});
