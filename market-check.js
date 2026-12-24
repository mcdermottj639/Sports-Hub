// Market Check page: one board for every league and market (is it working?), and every
// upcoming game labelled the same way. Display only: every figure is read from
// data/market-check.json, which scripts/market-check.mjs writes. Lab measurement, not a bet.
(function () {
  'use strict';

  const host = document.getElementById('mc');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LABEL = { edge: 'Edge', watch: 'Watch', forecast: 'Forecast', pass: 'Pass' };
  const MARKET = { moneyline: 'Winner', spread: 'Spread', total: 'Total' };
  const MARKET_LC = { moneyline: 'winner picks', spread: 'spreads', total: 'totals' };
  const SHORT = { nfl: 'NFL', cfb: 'CFB', nba: 'NBA', cbb: 'CBB', mlb: 'MLB' };
  const MINUS = '\u2212';
  const signed = (v, d = 2) => (v == null ? '\u2014' : (v > 0 ? '+' : v < 0 ? MINUS : '') + Math.abs(v).toFixed(d));
  const pct = (v, d = 1) => (v == null ? '\u2014' : signed(v * 100, d) + '%');
  const hit = v => (v == null ? '\u2014' : (v * 100).toFixed(1) + '%');
  const day = (iso, opt) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', ...opt });
  const MIN_READ = 30; // fewer picks with a closing line than this is too few to read
  const state = { open: null, filter: 'all', more: {}, game: null };
  let doc = null;

  const both = u => {
    const h = u.history, f = u.forward, n = h.roi.n + f.roi.n;
    return { w: h.w + f.w, l: h.l + f.l, p: h.p + f.p, picks: h.picks + f.picks,
      roi: n ? ((h.roi.mean || 0) * h.roi.n + (f.roi.mean || 0) * f.roi.n) / n : null,
      pct: h.w + f.w + h.l + f.l ? (h.w + f.w) / (h.w + f.w + h.l + f.l) : null };
  };
  // The window whose numbers explain the status today.
  const lead = u => (u.decidedBy === 'forward' ? u.forward : u.history);
  const unitOfPts = u => (u.market === 'moneyline' ? 'pts of chance' : 'pts');

  function why(u) {
    const a = both(u), w = lead(u), n = w.close.n, name = `${SHORT[u.sport]} ${MARKET_LC[u.market]}`;
    if (!a.picks) return 'No picks saved for this one.';
    if (u.status === 'edge') return `Proven on ${n} new games: ahead of the later line and a paper profit.`;
    if (u.status === 'watch') return u.decidedBy === 'forward'
      ? `Ahead of the later line on ${n} new games. Edge needs 150 and a paper profit.`
      : `Beat the later line by ${signed(w.excess.mean)} ${unitOfPts(u)} more than chance over ${n} picks. Not proven on new games yet.`;
    if (u.status === 'pass') return w.decided >= 100 && w.winHi < 0.5
      ? `Won only ${hit(w.winPct)} of ${w.decided} picks. Its picks get no label.`
      : `Behind the later line on ${n} picks. Its picks get no label.`;
    if (!u.hasClose) return u.active ? 'No closing line is saved for this league yet, so it cannot be checked.' : 'Off-season. No closing line was saved for these games.';
    if (n < MIN_READ) return `Closing lines are being saved now: ${n} ${n === 1 ? 'pick' : 'picks'} checked so far. Too few to read until ${MIN_READ}.`;
    return `No sign of an edge: ${signed(w.clv.mean)} ${unitOfPts(u)} vs the later line over ${n} picks, inside the noise.`;
  }

  function band(s, unit) {
    if (s.lo == null) return '';
    const span = Math.max(Math.abs(s.lo), Math.abs(s.hi), 0.05) * 1.2;
    const x = v => 50 + (v / span) * 50;
    const tone = s.lo > 0 ? 'good' : s.hi < 0 ? 'bad' : 'flat';
    return `<div class="mc-band"><div class="mc-band-head"><b>Skill vs the later line</b><span>${signed(s.mean)} ${unit}</span></div>
      <div class="mc-track ${tone}" role="img" aria-label="Likely range ${signed(s.lo)} to ${signed(s.hi)} ${unit}">
        <i class="mc-zero"></i><i class="mc-range" style="left:${x(s.lo).toFixed(1)}%;width:${(x(s.hi) - x(s.lo)).toFixed(1)}%"></i><i class="mc-dot" style="left:${x(s.mean).toFixed(1)}%"></i></div>
      <div class="mc-scale"><span>worse</span><span>${tone === 'good' ? 'whole bar right of the line' : tone === 'bad' ? 'whole bar left of the line' : 'bar crosses the line: not proven'}</span><span>better</span></div></div>`;
  }

  function weeks(u) {
    const list = u.weekly.slice(-12);
    if (list.length < 3) return '';
    const max = Math.max(...list.map(w => Math.abs(w.excess)), 0.1);
    const bars = list.map(w => `<i class="${w.excess >= 0 ? 'up' : 'down'}${w.fwd ? ' new' : ''}" style="--h:${Math.max(6, Math.abs(w.excess) / max * 100).toFixed(0)}%" title="Week of ${esc(w.w)}: ${signed(w.excess)} over ${w.n} picks"></i>`).join('');
    return `<div class="mc-weeks"><div class="mc-band-head"><b>Week by week</b><span>${esc(day(list[0].w + 'T12:00:00Z', { month: 'short', day: 'numeric' }))} to ${esc(day(list[list.length - 1].w + 'T12:00:00Z', { month: 'short', day: 'numeric' }))}</span></div><div class="mc-bars">${bars}</div></div>`;
  }

  function split(u) {
    const w = lead(u), s = w.buckets.small, l = w.buckets.large;
    if (!s.picks || !l.picks) return '';
    const names = u.market === 'moneyline' ? ['No tier', 'Lean, Edge, Best or Alert'] : ['Close to the line', 'Far from the line'];
    const row = (name, b) => `<div class="mc-split-row"><span>${name}<small>${b.w}\u2013${b.l}</small></span><b class="${b.roi.mean > 0 ? 'pos' : 'neg'}">${pct(b.roi.mean)}</b></div>`;
    return `<div class="mc-split"><div class="mc-band-head"><b>Does a bigger gap help?</b><span>paper return</span></div>${row(names[0], s)}${row(names[1], l)}</div>`;
  }

  function detail(u) {
    const a = both(u), w = lead(u), f = u.forward;
    const read = u.hasClose && w.close.n >= MIN_READ;
    const goal = u.status === 'watch' && u.decidedBy === 'forward' ? 150 : u.need;
    const tiles = [
      ['Record', `${a.w}\u2013${a.l}${a.p ? '\u2013' + a.p : ''}`, `${hit(a.pct)} of ${a.w + a.l} decided`, ''],
      ['Paper return', pct(a.roi), `no skill ${pct(w.noSkill)}`, a.roi > 0 ? 'pos' : 'neg'],
      ['Vs later line', read ? signed(w.clv.mean) : '\u2014', read ? `${unitOfPts(u)} · ${w.close.n} picks` : u.hasClose ? `${w.close.n} of ${MIN_READ} picks` : 'not saved yet', read && w.clv.mean > 0 ? 'pos' : ''],
      ['New games', `${u.have} of ${goal}`, 'since Dec 19', ''],
    ].map(([k, v, s, t]) => `<div class="mc-tile"><span>${k}</span><b class="${t}">${v}</b><small>${s}</small></div>`).join('');
    const meter = `<div class="mc-meter" role="img" aria-label="${u.have} of ${goal} new games"><i style="width:${Math.min(100, u.have / goal * 100).toFixed(0)}%"></i></div>`;
    const expected = read && w.ev.mean != null ? `<p class="mc-note">Where the line closed, these picks were worth <b>${pct(w.ev.mean)}</b> at the saved prices. Above 0% is what beats the sportsbook's fee.</p>` : '';
    return `<div class="mc-detail st-${u.status}" id="mc-detail">
      <p class="mc-why"><b>${SHORT[u.sport]} ${MARKET[u.market].toLowerCase()}: ${LABEL[u.status]}</b>${esc(why(u))}</p>
      <div class="mc-tiles">${tiles}</div>${meter}
      ${read ? band(w.excess, unitOfPts(u)) : ''}${expected}${read ? weeks(u) : ''}${split(u)}
      <details class="mc-more"><summary>How this is measured</summary><p>"Later line" is the last DraftKings number saved within three hours of the start. "More than chance" removes what a random picker with the same mix of underdogs and favorites (or overs and unders) would have got. Bars show the likely range. ${u.decidedBy === 'forward' ? 'New games decide this label.' : `History sets this label until ${u.need} new games are in${u.hasClose ? '' : ' with a closing line'}.`}</p></details>
    </div>`;
  }

  function board() {
    const rows = doc.leagues.map(l => {
      const cells = l.units.map(u => {
        const a = both(u), key = `${u.sport}|${u.market}`, on = state.open === key;
        const sub = a.picks ? `${a.w}\u2013${a.l}` : 'no picks';
        return `<button type="button" class="mc-cell st-${a.picks ? u.status : 'none'}${on ? ' on' : ''}" data-unit="${key}" aria-expanded="${on}" aria-label="${esc(l.name)} ${MARKET[u.market]}: ${a.picks ? LABEL[u.status] : 'no picks'}, record ${sub}"><b>${a.picks ? LABEL[u.status] : '\u2014'}</b><small>${sub}</small></button>`;
      }).join('');
      const open = l.units.find(u => state.open === `${u.sport}|${u.market}`);
      return `<div class="mc-row${l.units.some(u => u.active) ? '' : ' off'}"><span class="mc-lg">${SHORT[l.sport]}</span>${cells}</div>${open ? detail(open) : ''}`;
    }).join('');
    return `<section class="mc-card"><div class="mc-head"><h2>Is it working?</h2><span>tap a box</span></div>
      <div class="mc-row mc-cols" aria-hidden="true"><span></span><span>Winner</span><span>Spread</span><span>Total</span></div>${rows}</section>`;
  }

  function verdict() {
    const s = doc.summary;
    const tone = s.edge ? 'edge' : s.watch ? 'watch' : 'forecast';
    const head = s.edge ? `${s.edge} proven ${s.edge === 1 ? 'edge' : 'edges'}` : 'No proven edge yet';
    const parts = [s.watch ? `${s.watch} on watch` : '', s.pass ? `${s.pass} turned off` : '', `${s.forecast} plain ${s.forecast === 1 ? 'forecast' : 'forecasts'}`].filter(Boolean).join(' · ');
    return `<div class="mc-verdict st-${tone}"><b>${head}</b><span>${parts}</span></div>`;
  }

  // Label changes in the last two weeks, newest first, and any league whose closing lines stopped saving.
  function changes() {
    const cut = Date.parse(doc.generatedAt) - 14 * 864e5;
    const list = (doc.changes || []).filter(c => Date.parse(c.at) >= cut && LABEL[c.from] && LABEL[c.to]).slice(-3).reverse();
    const gaps = (doc.gaps || []).filter(s => SHORT[s]);
    const warn = gaps.length ? `<p class="mc-note warn">Closing lines are not saving for ${gaps.map(s => SHORT[s]).join(', ')} right now, so ${gaps.length === 1 ? 'that league is' : 'those leagues are'} not being checked.</p>` : '';
    if (!list.length) return warn;
    return `<div class="mc-changes" aria-label="Label changes">${list.map(c => {
      const [s, m] = String(c.unit).split('|');
      return `<p><span>Changed</span><b>${esc(SHORT[s] || s)} ${esc((MARKET[m] || m).toLowerCase())}</b><i class="st-${c.from}">${LABEL[c.from]}</i>\u2192<i class="st-${c.to}">${LABEL[c.to]}</i><small>${esc(day(c.at, { month: 'short', day: 'numeric' }))}</small></p>`;
    }).join('')}</div>${warn}`;
  }

  // v401: football totals show the model's number and the line, never a side
  // (same rule and wording as market-check-status.js; this page loads alone).
  const onlyProjection = (g, m) => m === 'total' && (g.sport === 'nfl' || g.sport === 'cfb');
  const projectionText = k => `${k.model == null ? 'No projection saved' : `Model ${Number(k.model).toFixed(1)}`} \u00b7 ${k.line == null ? 'no line' : `line ${Number(k.line)}`}`;

  function chip(g, m) {
    const k = g.markets[m];
    if (!k) return '';
    if (onlyProjection(g, m)) return `<i class="st-forecast">${esc(projectionText(k))}</i>`;
    if (k.status === 'pass') return `<i class="st-pass">${MARKET[m]} off</i>`;
    let text = k.pick;
    if (m === 'moneyline') text = `${k.side === 'home' ? g.home : k.side === 'away' ? g.away : k.pick}${k.model != null ? ' ' + Math.round(k.model * 100) + '%' : ''}`;
    if (m === 'total') text = String(k.pick).replace(/^over\s*/i, 'O ').replace(/^under\s*/i, 'U ');
    return `<i class="st-${k.status}">${k.status === 'forecast' ? '' : LABEL[k.status] + ' · '}${esc(text)}</i>`;
  }

  function gameDetail(g) {
    const rows = ['moneyline', 'spread', 'total'].filter(m => g.markets[m]).map(m => {
      const k = g.markets[m];
      if (onlyProjection(g, m)) return `<div class="mc-gd-row st-forecast"><span>${MARKET[m]}<small>Projection</small></span><b>${esc(projectionText(k))}</b></div>`;
      const gap = k.gap == null ? '\u2014' : m === 'moneyline' ? `${signed(k.gap, 1)} pts of chance` : `${k.gap.toFixed(1)} pts from the line`;
      return `<div class="mc-gd-row st-${k.status}"><span>${MARKET[m]}<small>${LABEL[k.status]}</small></span><b>${esc(k.pick)}${k.price != null ? `<small>${signed(k.price, 0)}</small>` : ''}</b><em>${gap}${k.flags && k.flags.length ? `<small class="mc-flag">${esc(k.flags.join(' · '))} · not ranked</small>` : ''}</em></div>`;
    }).join('');
    return `<div class="mc-gd">${g.split ? '<p class="mc-note warn">Winner pick and projected score disagree on this game.</p>' : ''}${rows}</div>`;
  }

  function games() {
    const list = doc.upcoming.filter(g => state.filter === 'all' ? true : state.filter === 'watch'
      ? Object.values(g.markets).some(k => k.status === 'watch' || k.status === 'edge') : g.sport === state.filter);
    const leagues = [...new Set(doc.upcoming.map(g => g.sport))];
    const marked = doc.upcoming.filter(g => Object.values(g.markets).some(k => k.status === 'watch' || k.status === 'edge')).length;
    const chips = [['all', 'All'], ['watch', `Watch ${marked}`], ...leagues.map(s => [s, SHORT[s]])]
      .map(([k, t]) => `<button type="button" data-filter="${k}" aria-pressed="${state.filter === k}">${t}</button>`).join('');
    let body = '';
    for (const sport of leagues) {
      const mine = list.filter(g => g.sport === sport);
      if (!mine.length) continue;
      const cap = state.more[sport] ? mine.length : 5;
      body += `<h3 class="mc-sub">${esc(doc.leagues.find(l => l.sport === sport).name)}<span>${mine.length} ${mine.length === 1 ? 'game' : 'games'}</span></h3>`;
      body += mine.slice(0, cap).map(g => {
        const key = `${g.sport}|${g.id}`, on = state.game === key;
        const sc = g.score, lead = sc ? (sc.home >= sc.away ? `${g.home} ${sc.home}\u2013${sc.away}` : `${g.away} ${sc.away}\u2013${sc.home}`) : '';
        const when = day(g.start, Date.parse(g.start) - Date.now() > 6 * 864e5 ? { month: 'short', day: 'numeric' } : { weekday: 'short', hour: 'numeric', minute: '2-digit' });
        return `<button type="button" class="mc-game${on ? ' on' : ''}" data-game="${key}" aria-expanded="${on}">
          <span class="mc-match"><b>${esc(g.away)} @ ${esc(g.home)}</b><small>${esc(when)}</small></span>
          <span class="mc-proj">${lead ? `<small>Model</small>${esc(lead)}` : ''}</span>
          <span class="mc-chips">${chip(g, 'moneyline')}${chip(g, 'spread')}${chip(g, 'total')}</span></button>${on ? gameDetail(g) : ''}`;
      }).join('');
      if (mine.length > 5) body += `<button type="button" class="mc-all" data-more="${sport}">${state.more[sport] ? 'Show fewer' : `Show all ${mine.length}`}</button>`;
    }
    return `<section class="mc-card"><div class="mc-head"><h2>Upcoming games</h2><span>${doc.upcoming.length} saved</span></div>
      <div class="mc-filters" role="group" aria-label="Filter games">${chips}</div>${body || '<p class="mc-note">Nothing here right now.</p>'}</section>`;
  }

  function legend() {
    const rule = (s, t) => `<div class="mc-rule st-${s}"><b>${LABEL[s]}</b><span>${t}</span></div>`;
    return `<details class="mc-card mc-legend"><summary>What the four labels mean</summary>
      ${rule('edge', 'Beat the later line on 150+ new games and made a paper profit. Nothing has earned it yet.')}
      ${rule('watch', 'Ahead of the later line, not proven. Worth watching.')}
      ${rule('forecast', 'A prediction only. No sign it beats the sportsbook.')}
      ${rule('pass', 'Losing record. Its picks get no label.')}
      <p class="mc-note">Scored every night for all five leagues, the same way. New games since Dec 19 decide each label. ${esc(doc.label || 'Lab measurement, not a bet')}.</p></details>`;
  }

  function render() {
    const stamp = document.getElementById('mc-stamp');
    if (stamp) stamp.textContent = day(doc.generatedAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
    host.innerHTML = `${verdict()}${changes()}<div class="mc-grid"><div>${board()}${legend()}</div><div>${games()}</div></div>`;
  }

  host.addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t || !doc) return;
    const keep = window.scrollY;
    if (t.dataset.unit) state.open = state.open === t.dataset.unit ? null : t.dataset.unit;
    else if (t.dataset.filter) { state.filter = t.dataset.filter; state.game = null; }
    else if (t.dataset.more) state.more[t.dataset.more] = !state.more[t.dataset.more];
    else if (t.dataset.game) state.game = state.game === t.dataset.game ? null : t.dataset.game;
    else return;
    const legendOpen = host.querySelector('.mc-legend')?.open;
    render();
    if (legendOpen) host.querySelector('.mc-legend').open = true;
    window.scrollTo(0, keep);
    if (t.dataset.unit && state.open) document.getElementById('mc-detail')?.scrollIntoView({ block: 'nearest' });
  });

  // v402: a game saved before both teams were known is not listed. Same rule as
  // supabase/functions/_shared/known-teams.js; this page loads alone.
  const openSide = g => /\/|\bTBD\b/i.test(String(g.matchup ?? ''));
  function start(data) {
    if (!data || !Array.isArray(data.leagues)) throw new Error('bad data');
    doc = { ...data, upcoming: (data.upcoming || []).filter(g => !openSide(g)) };
    render();
  }

  if (window.MARKET_CHECK_DATA) start(window.MARKET_CHECK_DATA);
  else fetch('data/market-check.json', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(start)
    .catch(() => { host.innerHTML = '<p class="mc-load">The scoreboard could not load. Reload to try again.</p>'; });
})();
