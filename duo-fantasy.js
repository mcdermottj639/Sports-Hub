// Read-only presentation over the league snapshot. Fantasy sync, Matchup HQ and
// the GM page still own every request, refresh, rule and recommendation.
(function (root) {
  'use strict';

  const text = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  const num = value => (typeof value === 'number' || typeof value === 'string' && value.trim()) &&
    Number.isFinite(Number(value)) ? Number(value) : null;
  const fmt = value => num(value) === null ? '—' : Number(value).toFixed(1);
  const delta = value => num(value) === null ? '—' : (value >= 0.05 ? '+' : '') + fmt(Math.abs(value) < 0.05 ? 0 : value);
  const rows = values => Array.isArray(values) ? values.filter(p => p && typeof p === 'object') : [];
  const rounded = n => Math.round(n*10)/10;
  const keyOf = p => JSON.stringify([p.side, p.id || p.player, p.nfl]);
  const validClock = stamp => num(stamp) !== null && stamp > 0 && Number.isFinite(new Date(Number(stamp)).getTime());
  const saved = stamp => validClock(stamp) ? 'Saved ' + new Date(Number(stamp)).toLocaleString('en-US', {
    timeZone:'America/New_York', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'
  }) + ' ET' : 'Sync time unavailable';
  const weekKey = stamp => validClock(stamp) ? root.SportsHubFantasySync?.weekKey(Number(stamp)) : null;
  const invalid = L => !root.SportsHubFantasySync || !validClock(L.coreSyncedAt || L.syncedAt) ||
    !!root.SportsHubFantasySync.snapshotIssue(L);
  const flagged = p => p.tag && !/^(active|normal|healthy)$/i.test(p.tag);
  const projectedTotal = list => list.length && list.every(p => num(p.projected) !== null)
    ? list.reduce((sum, p) => sum + Math.round(Number(p.projected) * 10), 0) / 10 : null;
  function scoreboard(L, model) {
    const me = rows(L.rosterFull).filter(model.isStarting);
    const them = rows(L.opponent?.roster).filter(model.isStarting);
    const a = num(L.matchup?.me?.score), b = num(L.matchup?.opponent?.score);
    if (invalid(L) || a === null || b === null) return null;
    if (a !== 0 || b !== 0) return {a, b, label:'Points scored', projected:false};
    const x = projectedTotal(me), y = projectedTotal(them);
    if (x === null || y === null || x + y === 0) return null;
    return {a:x, b:y, label:'Projected', projected:true};
  }

  // Today displays no owner, opponent, league or player identity. A cached
  // copy can be shown before warmFantasy finishes only on a configured device.
  function summary() {
    try {
      const cfg = fanState.cfg || (typeof cachedCfg === 'function' && cachedCfg());
      if (!cfg?.football) return null;
      const L = fanState.league?.football || (typeof leagueSnap === 'function' && leagueSnap('football'));
      const model = root.SportsHubMatchupHQ?.model;
      if (!L || !model || !rows(L.rosterFull).length) return null;
      const detail = 'ESPN · ' + saved(L.coreSyncedAt || L.syncedAt);
      if (invalid(L)) return {title:'Refresh your matchup', detail, value:'Open'};
      const pair = scoreboard(L, model);
      const n = rows(L.rosterFull).filter(model.isStarting)
        .filter(p => flagged({tag:String(p.injuryStatus || '').trim()})).length;
      return {
        title:pair ? pair.label + ' · Fantasy' : 'Fantasy lineup',
        detail:(n ? n + ' starter ' + (n === 1 ? 'flag' : 'flags') + ' · ' : '') + detail,
        value:pair ? fmt(pair.a) + ' vs ' + fmt(pair.b) : 'Review'
      };
    } catch (_) { return null; }
  }

  function prepare(L, games) {
    const model = root.SportsHubMatchupHQ.model;
    const stamp = L.coreSyncedAt || L.syncedAt;
    const prior = weekKey(stamp) !== weekKey(Date.now());
    const problem = invalid(L);
    // An absent or out-of-week game is not proof of a bye or an unlocked slot.
    const schedule = rows(games).filter(g => !prior && g.home?.abbr && g.away?.abbr &&
      weekKey(Date.parse(g.date)) === weekKey(stamp));
    const index = model.gameIndex(schedule);
    const own = rows(L.rosterFull), other = problem ? [] : rows(L.opponent.roster);
    const originals = [...own, ...other];
    const players = model.buildPlayers({rosterFull:own, opponent:{roster:other}}, schedule).map((p, i) => {
      const raw = originals[i], match = Object.prototype.hasOwnProperty.call(index,p.nfl) && index[p.nfl];
      const original = String(raw.lineupSlot || raw.slot || '').toUpperCase().trim();
      const tag = String(raw.injuryStatus || '').trim().replaceAll('_',' ');
      return {...p, original, tag, player:p.player || 'Player unavailable',
        slot:p.slot || p.pos, points:num(raw.points), seasonAvg:num(raw.avg),
        projectionAvailable:num(raw.projected) !== null, kickoff:match ? Date.parse(match.date) : null,
        status:match ? match.state : null, vs:match ? match.vs : '', kickoffET:match ? match.kickoffET : ''};
    });
    const sort = (a,b) => (model.SLOT_ORDER[a.slot] ?? 99) - (model.SLOT_ORDER[b.slot] ?? 99);
    const mine = players.filter(p => p.side === 'me' && p.starter).sort(sort);
    const rivals = players.filter(p => p.side === 'opp' && p.starter).sort(sort);
    const bench = players.filter(p => p.side === 'me' && p.bench);
    const flags = mine.filter(flagged);
    const available = p => !problem && p.status === 'pre' && p.kickoff > Date.now() && p.projectionAvailable;
    const choices = player => {
      if (!available(player)) return [];
      // Ask the same Matchup HQ rules separately for each bench pairing.
      // Do not turn a two-position ESPN slot into a universal flex.
      return bench.filter(p => available(p) &&
        !/^(?:out|injury reserve|ir|suspended|inactive|reserve)(?:\b|$)/i.test(p.tag) &&
        (!(player.slot === 'FLEX' && player.original.includes('/')) || player.original.split('/').includes(p.pos)) &&
        model.benchCompare([player,p])[0]?.alt === p.player).sort((a,b) => b.proj - a.proj);
    };
    const rivalOf = player => rivals.filter(p => p.slot === player.slot)
      [mine.filter(p => p.slot === player.slot).indexOf(player)];
    return {stamp,prior,problem,mine,rivals,choices,rivalOf,flags,pair:scoreboard(L,model),
      key:JSON.stringify([weekKey(stamp),L.team,L.matchup?.opponent?.team])};
  }

  const projection = p => p?.projectionAvailable ? p.proj : null;
  const scored = p => p?.played || p?.live;
  const value = p => scored(p) ? p.points : projection(p);
  const label = p => p.played ? 'Final' : p.live ? 'Scored' : 'Proj';
  const last = p => p.pos === 'D/ST' ? p.nfl || p.player :
    (typeof surname === 'function' ? surname(p.player) : p.player);
  const mark = p => flagged(p) ? '<span class="hf-flag">' + text(p.tag) + '</span>' : '';
  const img = src => '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="' + src + '">';
  function portrait(p) {
    const id = String(p.id || ''), abbr = String(p.nfl || '').toLowerCase();
    const head = p.pos !== 'D/ST' && /^[1-9]\d{0,8}$/.test(id)
      ? img('https://a.espncdn.com/i/headshots/nfl/players/full/' + id + '.png') : '';
    const logo = /^[a-z]{2,4}$/.test(abbr)
      ? img('https://a.espncdn.com/i/teamlogos/nfl/500/' + abbr + '.png') : '';
    return '<span class="hf-face" aria-hidden="true"><span>' + text(p.nfl || p.pos) +
      '</span>' + (head || logo) + (head && logo ? '<i>' + logo + '</i>' : '') + '</span>';
  }
  const button = (kind, arg, label, active) => '<button type="button" data-hf-' + kind + '="' + arg + '"' +
    (active == null ? '' : ' aria-pressed="' + active + '"') + '>' + label + '</button>';
  const jump = (target,label) => button('jump',target,label);
  const entry = (i, selected, content) => button('starter',i,content,i === selected);
  const tabs = mode => '<div class="hf-tabs" role="group" aria-label="Fantasy view">' +
    [['field','Field'],['trends','Trends &amp; trades'],['matchup','Matchup']].map(([id,name]) => button('mode',id,name,id===mode)).join('')+'</div>';
  const history = p => new Map(rows(p?.weeks).filter(w => Number.isInteger(+w.w) && +w.w > 0 && num(w.pts) !== null)
    .sort((x,y) => x.w-y.w).map(w => [+w.w,Number(w.pts)]));

  function charts(p, q) {
    const a = history(p), b = history(q);
    const weeks = [...new Set([...a.keys(),...b.keys()])].sort((x,y)=>x-y).slice(-5);
    if (!weeks.length) return '<p class="hf-note">Weekly scoring history unavailable.</p>';
    const values = weeks.flatMap(w => [a.get(w),b.get(w)]).filter(Number.isFinite);
    const lo = Math.min(0,...values), hi = Math.max(1,...values);
    const pct = n => 100 * n/(hi-lo);
    const bar = (n, side) => n == null ? '<i class="hf-absent"></i>' :
      '<i class="hf-' + side + '" style="height:' + pct(Math.abs(n)) + '%;bottom:' + pct(Math.min(n,0)-lo) + '%"></i>';
    return '<div class="hf-history"><div class="hf-over">ESPN · Weekly points</div><div class="hf-key"><b>' + text(last(p)) +
      '</b>' + (q ? '<b>' + text(last(q)) + '</b>' : '') + '</div><div class="hf-bars" style="--hf-zero:' + pct(-lo) + '%">' +
      weeks.map(w => '<div><span>' + bar(a.get(w),'mine') + (q?bar(b.get(w),'theirs'):'') +
        '</span><small>W' + w + '</small><strong>' + fmt(a.get(w)) + '</strong>' +
        (q?'<strong>' + fmt(b.get(w)) + '</strong>':'')+'</div>').join('')+'</div></div>';
  }
  function spark(p) {
    const vals = [...history(p).values()].slice(-5);
    if (vals.length < 2) return '<span>—</span>';
    const low = Math.min(...vals,0), high = Math.max(...vals,1);
    const points = vals.map((v,i) => [4+68*i/(vals.length-1),26-(v-low)*22/(high-low)]);
    return '<svg viewBox="0 0 76 30" role="img" aria-label="' + vals.map(fmt).join(', ') +
      '"><polyline fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" points="' +
      points.join(' ') + '"/><circle cx="72" cy="' + points.at(-1)[1] + '" r="3" fill="currentColor"/></svg>';
  }
  function board(data) {
    const pair = data.pair;
    if (!pair) return '<div class="hf-hold">' + (data.prior ? 'Earlier lineup · Refresh to see this week.' :
      data.problem ? 'Saved roster · Matchup incomplete' : 'Waiting for both starter projections') + '</div>';
    return '<div class="hf-score"><div>My team<strong>' + fmt(pair.a) + '</strong></div><div>' + pair.label +
      '<b>' + delta(pair.a-pair.b) + ' pts</b></div><div>Opponent<strong>' + fmt(pair.b) + '</strong></div></div>';
  }
  const opponentCell = p => !p ? '<span class="hf-versus">Unavailable</span>' :
    '<span class="hf-versus">' + portrait(p) + '<span><b>' + text(last(p)) + '</b><small>' + label(p) + ' ' + fmt(value(p)) + '</small></span></span>';
  function lineup(data, state, selected) {
    const {mine,flags,rivalOf} = data;
    if (state.mode === 'trends') {
      return '<div class="hf-index"><div><span>Starter</span><span>Last 5</span><span>Avg</span><span>Proj</span></div>' +
        mine.map((p,i) => entry(i,selected,'<span><b>' + text(last(p)) + '</b><small>' + text(p.slot + ' · ' + p.nfl) +
          '</small></span>' + spark(p) + '<span>' + fmt(p.seasonAvg) + '</span><b>' + fmt(projection(p)) + '</b>')).join('') +
        '</div><p class="hf-note">Line shows up to five recorded weeks per player. Avg is ESPN’s season average.</p>';
    }
    if (state.mode === 'matchup') {
      return '<div class="hf-match">' + mine.map((p,i) => entry(i,selected,opponentCell(p) +
        '<b>' + text(p.slot) + '</b>' + opponentCell(rivalOf(p)))).join('') +
        '</div><p class="hf-note">Paired by roster slot. Open Matchup HQ for the full opponent breakdown.</p>';
    }
    return '<div class="hf-field" role="group" aria-label="Select a starter">' +
      mine.map((p,i) => entry(i,selected,portrait(p) + '<span class="hf-name"><b>' + text(last(p)) +
        '</b><small>' + text(p.slot) + ' · ' + fmt(value(p)) + (p.played?' F':p.live?' IN':'') + '</small></span>' +
        (flagged(p)?'<span class="hf-pin" title="' + text(p.tag) + '">!</span>':'') +
        '<span class="desk-sr-only">' + text(p.player) + ', ' + label(p) + ', ' + text(p.tag) + '</span>')).join('') +
      '</div><p class="hf-note">' + (flags.length ? '<strong>' + flags.length + ' starter ' + (flags.length === 1 ? 'flag' : 'flags') + '.</strong> ' : '') +
      'Tap a starter to compare. ' + (mine.some(scored)?'F = final, IN = in progress. Other values are projections.':'Values are weekly projections.') + '</p>';
  }

  function profile(p, role) {
    const context = [p.nfl, p.pos, p.vs].filter(Boolean).join(' · ');
    return '<div class="hf-profile"><span class="hf-over">' + role + '</span>' + portrait(p) +
      '<b>' + text(p.player) + '</b><small>' + text(context) + '</small>' + mark(p) +
      (p.kickoffET ? '<small>' + (p.played?'Final':p.live?'In progress':text(p.kickoffET)+' ET') + '</small>':'') +
      '<strong>' + fmt(projection(p)) + '</strong><small>Projected</small>' +
      (scored(p) ? '<small>Scored ' + fmt(p.points) + '</small>' : '') + '</div>';
  }
  function comparison(data, state, p) {
    const pair = state.mode === 'matchup';
    const bench = data.choices(p);
    const q = pair ? data.rivalOf(p) : bench.find(opt => keyOf(opt) === state.option) || bench[0];
    const eligible = !pair && !!q;
    const shift = eligible ? rounded(q.proj) - rounded(p.proj) : null;
    const title = pair ? 'Across the lineup' : 'Start / sit';
    const alt = !pair && bench.length > 1 ? '<label class="hf-select">Bench<select data-hf-choice>' +
      bench.map((b,i) => '<option value="' + i + '"' + (q===b ? ' selected':'') + '>' +
        text(b.player) + ' · ' + fmt(b.proj) + '</option>').join('') + '</select></label>' : '';
    const why = data.problem ? 'Refresh your league for a complete matchup.' : pair ? 'No opposing player in this slot.' :
      !p.status ? 'Kickoff status unavailable. Bench comparisons need this week’s schedule.' :
      scored(p) || p.kickoff <= Date.now() ? 'Kickoff has passed. This slot is locked.' :
      !p.projectionAvailable ? 'Waiting for the starter projection.' : 'No available bench projection for this slot.';
    const result = eligible ? '<div class="hf-effect"><span>Projected change<strong>' + delta(shift) + ' pts</strong></span>' +
      (data.pair?.projected ? '<span>Team if swapped<strong>' + fmt(data.pair.a+shift) + '</strong></span>' : '') +
      '</div><p class="hf-note">One-slot comparison only. Your ESPN lineup stays unchanged.</p>' :
      !q ? '<p class="hf-notice">' + why + '</p>' : '';
    return '<div class="hf-head"><div><div class="hf-over">' + text(p.slot) +
      ' · Player research</div><h3>' + title + '</h3></div>' + button('return','field','Lineup') + '</div>' +
      alt + '<div class="hf-profiles">' + profile(p,'Starter') +
      (q ? profile(q,pair?'Opponent':'Bench') : '') + '</div>' + result + charts(p,q) +
      '<div class="hf-nav">' + jump('lineup','Start / sit advice') + jump('trade','Trade targets') +
      jump('roster','My roster') + jump('waivers','Waivers') + '</div>';
  }

  let state = {};
  function jumpTo(box, target) {
    const heading = box.querySelector('#desk-fantasy-'+(target === 'trade'?'gm':target));
    if (!heading) return;
    heading._accSet?.(true,true);
    const node = target === 'trade' ? box.querySelector('.gm-grid > section:last-child') || heading : heading;
    node.setAttribute('tabindex','-1');
    node.focus({preventScroll:true});
    node.scrollIntoView({block:'start', inline:'nearest'});
  }

  function mount() {
    const box = root.document.getElementById('fantasy-football');
    const strip = box?.querySelector('.ffp-strip');
    if (!strip || box.querySelector('[data-hf-root]') || !root.SportsHubMatchupHQ?.model) return;
    const L = fanState.league?.football;
    if (!L || !rows(L.rosterFull).length || fanState.sport !== 'football') return;
    const data = prepare(L, fanState.nflSlate?.games);
    if (!data.mine.length) return;
    if (data.key !== state.key) state = {key:data.key, mode:'field'};
    const area = root.document.createElement('section');
    area.dataset.hfRoot = '';
    area.setAttribute('aria-label','Fantasy lineup and research');
    area.innerHTML = '<div class="hf-side"></div><div class="hf-study" tabindex="-1"></div>';
    const side = area.firstElementChild, study = area.lastElementChild;
    const selectedIndex = () => {
      const i = data.mine.findIndex(p => keyOf(p) === state.player);
      if (state.picked && i >= 0) return i;
      const first = data.flags.find(p => data.choices(p).length) ||
        data.mine.find(p => data.choices(p).length) || data.flags[0] || data.mine[0];
      state.player = keyOf(first); state.option = null;
      return data.mine.indexOf(first);
    };
    function render() {
      const i = selectedIndex();
      side.innerHTML = tabs(state.mode) + board(data) + lineup(data,state,i) +
        '<div class="hf-source">ESPN Fantasy · ' + text(saved(data.stamp)) + '</div>';
      study.innerHTML = comparison(data,state,data.mine[i]);
    }
    area.addEventListener('error', ev => {
      if (ev.target.tagName === 'IMG') (ev.target.parentNode?.tagName === 'I' ? ev.target.parentNode : ev.target).remove();
    },true);
    area.addEventListener('click', ev => {
      const el = ev.target.closest('button');
      if (!el || !area.contains(el)) return;
      const {hfMode, hfJump, hfStarter, hfReturn} = el.dataset;
      if (hfJump) { jumpTo(box,hfJump); return; }
      if (hfMode) {
        state.mode=hfMode; render();
        side.querySelector('[aria-pressed=true]')?.focus({preventScroll:true}); return;
      }
      if (hfReturn) {
        const active=side.querySelector('[data-hf-starter][aria-pressed=true]');
        active?.focus({preventScroll:true});
        active?.scrollIntoView({block:'nearest'}); return;
      }
      if (hfStarter == null) return;
      const player = data.mine[Number(hfStarter)];
      if (!player) return;
      state.picked=true; state.player=keyOf(player); state.option=null;
      side.querySelectorAll('[data-hf-starter]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));
      study.innerHTML=comparison(data,state,player);
      const stack = Math.abs(side.getBoundingClientRect().left-study.getBoundingClientRect().left)<5;
      if (!stack && study.getBoundingClientRect().top < 0) {
        study.scrollIntoView({block:'start'});
      }
      if (stack) {
        study.focus({preventScroll:true}); study.scrollIntoView({block:'start'});
      }
    });
    area.addEventListener('change', ev => {
      if (!ev.target.matches('[data-hf-choice]')) return;
      const p = data.mine[selectedIndex()], choice = data.choices(p)[Number(ev.target.value)];
      if (!choice) return;
      state.picked=true; state.option=keyOf(choice);
      study.innerHTML=comparison(data,state,p);
      study.querySelector('select')?.focus({preventScroll:true});
    });
    render();
    strip.before(area);
    const hqButton = box.querySelector('#fbl-hq');
    if (hqButton) hqButton.textContent = 'Matchup HQ';
    const nav = root.document.querySelector('#fantasy .jump-nav');
    if (nav && !nav.querySelector('[data-hf-link]')) {
      const link=root.document.createElement('button');
      link.type='button'; link.dataset.hfLink=''; link.className='chip'; link.textContent='Lineup field';
      link.onclick=()=>area.scrollIntoView({block:'start'});
      nav.prepend(link);
    }
  }

  root.HubFantasy = Object.freeze({summary});
  root.addEventListener('sportshub:fantasy-rendered', () => {
    try { mount(); } catch (_) { /* Original Fantasy sections stay functional if the snapshot cannot be displayed. */ }
  });
})(window);
