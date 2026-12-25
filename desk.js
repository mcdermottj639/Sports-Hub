// Sports Hub personal desk. Reuses the existing feeds, model, and saved records.
// Loaded before app.js; app.js calls init after its own declarations are ready.
(function (root) {
  'use strict';
  const C = root.SportsHubDeskCore;
  const WATCH_KEY = 'sportshub:desk:watch:v1';
  const AGENDA_KEY = 'sportshub:desk:agenda:v1';
  const $d = id => document.getElementById(id);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icons = {
    home: '<path d="m3 10 9-7 9 7v10H3Z"/><path d="M9 20v-7h6v7"/>',
    predictions: '<path d="M4 20V10m8 10V4m8 16v-7"/><path d="m3 5 4-2 5 4 8-4"/>',
    research: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
    fantasy: '<path d="M8 3h8v7a4 4 0 0 1-8 0ZM8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4M12 14v6m-5 0h10"/>',
    explore: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    watchlist: '<path d="M6 3h12v18l-6-4-6 4Z"/>',
    eagles: '<path d="m3 5 9 5 9-5-4 10-5 5-5-5Z"/>',
    redsox: '<circle cx="12" cy="12" r="9"/><path d="M6 5c7 3 7 11 0 14M18 5c-7 3-7 11 0 14"/>',
    nfl: '<path d="M3 15C1 4 11 1 19 3c2 8-1 18-12 17Z"/><path d="m7 16 9-9M8 11l5 5m-2-8 5 5"/>',
    leagues: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18"/>',
    nba: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M6 5c8 2 8 12 0 14M18 5c-8 2-8 12 0 14"/>',
    cfb: '<path d="m2 8 10-5 10 5-10 5Zm4 3v6l6 3 6-3v-6m4-3v9"/>',
    pickem: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m8 9 2 2 5-5m-7 11h8"/>',
    pulse: '<path d="M3 5h18v15H3ZM7 9h4v4H7Zm8 0h3m-3 4h3M7 17h11"/>',
    labs: '<path d="M9 3h6m-5 0v6l-6 10a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2L14 9V3M7 15h10"/>',
    about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
    search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
    arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
    refresh: '<path d="M20 8a9 9 0 1 0 0 8M20 3v5h-5"/>',
  };
  function icon(name) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.explore}</svg>`; }
  const CLUBS = {
    eagles:{name:'Philadelphia Eagles',short:'Eagles',abbr:'PHI',sport:'nfl',logo:'https://a.espncdn.com/i/teamlogos/nfl/500/phi.png'},
    redsox:{name:'Boston Red Sox',short:'Red Sox',abbr:'BOS',sport:'mlb',logo:'https://a.espncdn.com/i/teamlogos/mlb/500/bos.png'},
  };
  function teamMark(team,cls='') {
    const logo = typeof team?.logo==='string' && /^https:\/\/[^\s]+$/i.test(team.logo) ? team.logo : '';
    return `<span class="desk-team-mark ${cls}" aria-hidden="true"><span>${escape(team?.abbr || String(team?.name||'').slice(0,3))}</span>${logo?`<img src="${escape(logo)}" alt="" loading="lazy" decoding="async" data-team-logo />`:''}</span>`;
  }
  function paintClubs() {
    const host=$d('desk-follow-teams');if(!host)return;
    host.innerHTML=Object.entries(CLUBS).map(([path,team])=>{
      const game=C.agenda(games,[],team.sport).find(x=>[x.g.home.name,x.g.away.name].includes(team.name));
      const g=game?.g, opponent=g && (g.home.name===team.name?g.away:g.home);
      const context=g ? `${g.state==='in'?'Live · ':g.state==='post'?'Final · ':''}${team.abbr} ${g.home.name===team.name?'vs':'at'} ${opponent.abbr||opponent.name}` : `${team.name} · ${LEAGUES[team.sport].label}`;
      return `<button type="button" class="desk-club-card desk-club-${path}" data-desk-route="${path}">${teamMark(team)}<span><small>${path==='eagles'?'GO BIRDS':'FENWAY FAITHFUL'}</small><b>${team.short}</b><span>${escape(context)}</span><small>${g?escape(dateText(g.date)):'News, roster & season'}</small></span>${icon('arrow')}</button>`;
    }).join('');
  }
  const meta = {
    home: ['Today', 'Your daily brief. Every angle. All yours.'],
    predictions: ['Model board', 'Forecasts, prices and a record you can inspect.'],
    research: ['Research desk', 'Follow the evidence. Find what holds up.'],
    'matchup-lab': ['Matchup Lab', 'Team profiles, recent form and model evidence.'],
    fantasy: ['Fantasy HQ', 'Your matchup, your needs, your next move.'],
    explore: ['Your workspace', 'Everything you follow. One place to find it.'],
    watchlist: ['Your watchlist', 'Games on your radar. Notes in your own words.'],
    eagles: ['Philadelphia Eagles', 'Your team, from the next matchup to the full season.'],
    redsox: ['Boston Red Sox', 'The season, the roster, and what comes next.'],
    leagues: ['Leagues', 'Your league pages, one tap away.'],
    cbb: ['College basketball', 'Top 25 and Division I tournaments.'],
    nba: ['NBA', 'Daily games, model forecasts and the season ahead.'],
    nfl: ['NFL', 'The full week, with your model beside the market.'],
    cfb: ['College football', 'The Top 25, with context beyond the score.'],
    pickem: ['Weekly Pick’em', 'Your locked pool lines. Your picks. Your season.'],
    pulse: ['Around the leagues', 'Headlines, your teams, and the wider sports day.'],
    labs: ['Tools & experiments', 'Draft simulators, trivia, and more ways to play.'],
    about: ['About & data', 'Know where the numbers come from.'],
  };
  const links = [
    ['today', 'Today', 'Your personal daily brief', 'home'],
    ['models/all/picks', 'Model board', 'Winner, spread and total forecasts', 'predictions'],
    ['models/all/props', 'Player props', 'Top two props per game, saved player data and results', 'predictions'],
    ['models/all/results', 'Model performance', 'Official record, saved odds and paper ROI', 'predictions'],
    ['models/all/trends', 'Model trends', 'Profit over time, weekly results, baselines and model splits', 'predictions'],
    ['models/all/recent', 'Game history', 'Wins, losses, final scores and saved model inputs', 'predictions'],
    ['matchup-lab', 'Matchup Lab', 'Full-screen NFL and NBA matchup comparisons', 'research'],
    ['research', 'Research desk', 'Compare official models and experimental challengers', 'research'],
    ['nfl/research', 'NFL research', 'Saved betting systems, odds history and football development', 'nfl'],
    ['cfb/research', 'College research', 'Top 25 systems and the FPI challenger', 'cfb'],
    ['fantasy', 'Fantasy HQ', 'Roster, matchup, waivers, trade targets and lineup', 'fantasy'],
    ['fantasy/gm', 'Waiver & trade plan', 'Waivers and trade targets based on your roster needs and league rules', 'fantasy'],
    ['fantasy/lineup', 'Start / sit', 'Your starters, bench alternatives and injury alerts', 'fantasy'],
    ['fantasy/season', 'Fantasy season', 'Weekly scoring, all-play, luck and standings', 'fantasy'],
    ['watchlist', 'Watchlist', 'Saved games and your personal notes', 'watchlist'],
    ['pickem', 'Weekly Pick’em', 'ATS pool, key picks, weekly results and import', 'pickem'],
    ['eagles', 'Eagles', 'Philadelphia news, depth chart, schedule and standings', 'eagles'],
    ['redsox', 'Red Sox', 'Boston news, roster, schedule and standings', 'redsox'],
    ['leagues', 'Leagues', 'Quick access to NFL, college football, NBA and MLB', 'leagues'],
    ['cbb', 'College basketball', 'Top 25 and every D1 tournament, model and results', 'nba'],
    ['models/cbb/picks', 'CBB model', 'College basketball forecasts and saved results', 'predictions'],
    ['nba', 'NBA', 'Daily games, standings, headlines and the live NBA model', 'nba'],
    ['nfl', 'NFL games', 'This week’s schedule, betting board and playoff picture', 'nfl'],
    ['cfb', 'College football', 'Ranked games, Top 25 and playoff field', 'cfb'],
    ['models/mlb/picks', 'MLB model', 'Baseball predictions and saved results', 'redsox'],
    ['models/nba/picks', 'NBA model', 'Basketball predictions and saved results', 'predictions'],
    ['news', 'News & scores', 'Headlines around the leagues', 'pulse'],
    ['models/all/calibration', 'Calibration', 'Probability accuracy and model diagnostics', 'research'],
    ['models/all/method', 'How the models work', 'Inputs, formulas, data and limitations', 'about'],
    ['tools', 'Tools & experiments', 'Mock drafts, trivia and workout tools', 'labs'],
    ['about', 'About & data', 'Data sources, collection and cached responses', 'about'],
  ];
  let todayGames = [], todayErrors = [];
  const savedRow = row => ({ ...row, savedScore:true });
  let games = [], agendaFilter = 'all', agendaEdges = false, agendaLimit = 6, agendaErrors = [], agendaLoaded = false;
  let agendaPending = null, agendaAt = 0, agendaNews = 0, boardPending = null, boardAt = 0;
  let currentRoute = { panel: 'home' }, routing = false, searchItems = [], searchInvoker = null;
  let restoringScroll = null;
  let toastTimer, cloudFailed = false, undoItem = null, sectionPending = false;
  function readWatch() {
    try { return C.normalizeWatch(JSON.parse(localStorage.getItem(WATCH_KEY) || '[]')); } catch (_) { return []; }
  }
  function saveWatch(value) {
    const data = JSON.stringify(C.normalizeWatch(value));
    try { localStorage.setItem(WATCH_KEY, data); }
    catch (_) {
      // v336: your saved games outrank throwaway ESPN payloads. Clear the disk
      // cache (app.js dcClear — it refills on the next fetch) and retry once.
      try { if (typeof root.dcClear === 'function') root.dcClear(); localStorage.setItem(WATCH_KEY, data); }
      catch (__) { toast('Could not save: this browser’s storage is full or unavailable.'); return false; }
    }
    paintWatchButtons(); paintWatchlist(); paintBrief(); paintAgenda(); return true;
  }
  function toast(message, undo = false) {
    const box = $d('desk-toast'); if (!box) return;
    box.textContent = message; box.hidden = false;
    if(undo){const b=document.createElement('button');b.type='button';b.dataset.watchUndo='';b.textContent='Undo';box.appendChild(b);}
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { box.hidden = true; }, undo?8000:4000);
  }
  function pinned(sport, id) { return readWatch().some(r => C.key(r.sport,r.id) === C.key(sport,id)); }
  function toggleGame(sport, g) {
    if (!g?.id) return;
    const list = readWatch(), was = pinned(sport,g.id);
    if (!was && list.length >= 80) { toast('Your watchlist has 80 games. Remove a game before adding another.'); return; }
    const removed=list.find(r=>C.key(r.sport,r.id)===C.key(sport,g.id));
    if (saveWatch(C.toggleWatch(list, { sport, id: g.id, away: g.away?.name, home: g.home?.name, date: g.date }))) { if(was)undoItem=removed;toast(was ? 'Removed from your watchlist.' : 'Saved to your watchlist.',was); }
  }
  function addWatchControl(card, sport, g) {
    if (!g?.id || !['nfl','cfb','mlb','nba','cbb'].includes(sport)) return;
    const button = document.createElement('button'); button.type = 'button'; button.className = 'desk-save';
    button.dataset.watchSport = sport; button.dataset.watchId = g.id;
    const paint = () => { const on = pinned(sport,g.id); button.innerHTML = icon('watchlist'); button.setAttribute('aria-pressed',String(on)); button.setAttribute('aria-label',`${on ? 'Remove from' : 'Save to'} watchlist: ${g.away?.name || 'Away'} at ${g.home?.name || 'Home'}`); button.title = on ? 'Saved to watchlist' : 'Save to watchlist'; };
    button.addEventListener('click', e => { e.stopPropagation(); toggleGame(sport,g); paint(); });
    button.addEventListener('keydown', e => e.stopPropagation());
    paint(); card.appendChild(button);
  }
  function paintWatchButtons() {
    document.querySelectorAll('[data-watch-id]').forEach(b => {
      const on = pinned(b.dataset.watchSport,b.dataset.watchId);
      b.setAttribute('aria-pressed',String(on)); b.title = on ? 'Saved to watchlist' : 'Save to watchlist';
      const label = b.getAttribute('aria-label') || '';
      b.setAttribute('aria-label',label.replace(/^(Save to|Remove from)/,on ? 'Remove from' : 'Save to'));
    });
    document.querySelectorAll('[data-watch-count]').forEach(b => { b.textContent = readWatch().length; });
  }
  function button(route, label, cls = 'desk-link') { return `<button type="button" class="${cls}" data-desk-route="${route}">${label}${icon('arrow')}</button>`; }
  function dateText(date, full = false) {
    if (!date || !Number.isFinite(typeof date === 'number' ? date : Date.parse(date))) return 'Time to be announced';
    return new Date(date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...(full ? { weekday: 'short' } : {}) });
  }
  function ago(at) { return at ? timeAgo(typeof at === 'number' ? at : Date.parse(at)) : 'time unavailable'; }
  function saveAgenda() {
    try { localStorage.setItem(AGENDA_KEY, JSON.stringify({ filter:agendaFilter, edges:agendaEdges })); } catch (_) {}
  }
  // Half Fold scrolls <main>; ordinary layouts scroll the document. Use the
  // active scroller for new routes and Back, including late-render restores.
  function pageScroller() {
    return document.documentElement?.dataset?.duoPose === 'seated' ? ($d('main-content') || window) : window;
  }
  function pageScrollY() {
    const scroller = pageScroller();
    return scroller === window ? window.scrollY : scroller.scrollTop;
  }
  function scrollPage(top) { pageScroller().scrollTo({top,behavior:'instant'}); }
  function rememberScroll(extra = {}) {
    if (routing || location.hash !== C.hashFor(currentRoute)) return;
    history.replaceState({ ...history.state, deskScroll:pageScrollY(), ...(currentRoute.panel==='home'?{deskAgendaLimit:agendaLimit}:{}), ...extra }, '', location.hash);
  }
  function onTab(name, opts = {}) {
    const previous = currentRoute;
    if (!routing) rememberScroll(opts.returnReport ? { deskReport:opts.returnReport } : {});
    sectionPending = !!opts.section;
    currentRoute = { panel:name, ...(name === 'predictions' ? { aiSport: state.aiSport, aiSub:state.aiSub } : {}), ...(opts.sportView ? { sportView:opts.sportView } : {}), ...(opts.section ? {section:opts.section} : {}), ...(opts.lab ? {lab:C.labSelection(opts.lab)} : {}) };
    const activeGroup = C.group(currentRoute);
    document.querySelectorAll('[data-desk-group]').forEach(b => {
      const on = b.dataset.deskGroup === (name === 'fantasy' ? 'fantasy' : activeGroup);
      b.classList.toggle('active',on); if (on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
    });
    document.querySelectorAll('#tabs button[data-tab]').forEach(b => {
      const on = b.dataset.tab === name; b.classList.toggle('active',on); b.setAttribute('aria-selected',String(on));
    });
    const m = meta[name] || meta.home;
    $d('desk-page-title').textContent = m[0]; $d('desk-page-desc').textContent = m[1];
    $d('desk-breadcrumb').textContent = ({ home:'Today', predictions:'Models', fantasy:'Fantasy', leagues:'Leagues' })[activeGroup] || 'Workspace';
    document.title = `${m[0]} · Sports Hub`;
    $d('desk-page-title').tabIndex = -1;
    $d('desk-page-title').focus({preventScroll:true});
    document.querySelectorAll('[data-desk-refresh]').forEach(b => { b.hidden = ['explore','labs','about'].includes(name); b.setAttribute('aria-label', `Refresh ${m[0]}`); });
    document.body.dataset.deskPanel = name;
    const art=$d('desk-heading-art');
    if(art) art.innerHTML=(CLUBS[name]?[name]:['eagles','redsox']).map(path=>`<button type="button" class="desk-hero-crest desk-crest-${path}" data-desk-route="${path}" aria-label="Open ${CLUBS[path].name}">${teamMark(CLUBS[path])}</button>`).join('');
    if (!routing) {
      const hash = C.hashFor(currentRoute);
      if (location.hash !== hash) {
        const entry = opts.replace ? { ...history.state } : { deskScroll:0 };
        if (name === 'matchup-lab' && previous.panel !== name) entry.labReturn = { hash:C.hashFor(previous), label:opts.returnReport ? 'Game report' : (meta[previous.panel] || meta.home)[0] };
        history[opts.replace ? 'replaceState' : 'pushState'](entry,'',hash);
      }
    }
    paintWatchButtons();
  }
  function navigate(path, opts = {}) {
    const r = typeof path === 'string' ? C.route(path.startsWith('#') ? path : '#/' + path) : path;
    if (!r) return false;
    restoringScroll = null;
    const rendered = showTab(r.panel, { ...r, ...opts });
    if (Number.isFinite(opts.restoreY)) {
      const pending = { hash:C.hashFor(currentRoute), y:Math.max(0,opts.restoreY) };
      restoringScroll = pending;
      scrollPage(pending.y);
      Promise.resolve(rendered).then(() => {
        if (restoringScroll === pending && C.hashFor(currentRoute) === pending.hash) scrollPage(pending.y);
        if (restoringScroll === pending) restoringScroll = null;
      });
    } else if (opts.scroll !== false) scrollPage(0);
    return true;
  }
  function syncLab(lab) {
    if (currentRoute.panel !== 'matchup-lab') return;
    currentRoute = { panel:'matchup-lab', lab:C.labSelection(lab) };
    if (restoringScroll) restoringScroll.hash=C.hashFor(currentRoute);
    history.replaceState({ ...history.state }, '', C.hashFor(currentRoute));
  }
  function labReturn() {
    const back = history.state?.labReturn;
    return back && C.route(back.hash)?.panel !== 'matchup-lab' && C.route(back.hash) ? back : { label:'Today' };
  }
  function backFromLab() {
    if (labReturn().hash) { history.back(); return; }
    navigate('today',{replace:true});
  }
  function reportClosed() {
    if (!history.state?.deskReport) return;
    const entry = { ...history.state }; delete entry.deskReport;
    history.replaceState(entry,'',location.hash);
  }
  async function openLab(sport, g, trigger) {
    if (!['nfl','nba'].includes(sport) || !g?.id) return;
    const origin = C.hashFor(currentRoute), fromReport = !$d('game-modal').classList.contains('hidden');
    if (trigger) { trigger.disabled=true; trigger.setAttribute('aria-busy','true'); }
    try {
      const snapshot = await root.SportsHubEvidence.load();
      if (C.hashFor(currentRoute) !== origin || (fromReport && $d('game-modal').classList.contains('hidden'))) return;
      const matched = root.SportsHubEvidenceCore.findGame(snapshot,sport,g);
      if (!matched) { toast('This game is not in the published Lab snapshot yet. Its game report is still available.'); return; }
      if (fromReport) closeModal();
      navigate({ panel:'matchup-lab', lab:{ sport, tab:'matchups', scope:root.SportsHubEvidenceCore.final(matched)?'completed':'all', selected:matched.id } },
        fromReport ? { returnReport:{ sport, id:g.id, game:g } } : {});
    } catch (_) { toast('Matchup Lab could not load. Try again when your connection is available.'); }
    finally { if (trigger) { trigger.disabled=false;trigger.removeAttribute('aria-busy'); } }
  }
  function syncAI() { if (currentTab === 'predictions') onTab('predictions',{replace:true}); }
  function syncResearch(sport,view) { if (currentTab === sport) onTab(sport,{ sportView:view,replace:true }); }
  function restoreRoute() {
    if (!location.hash || location.hash.startsWith('#pk=')) return false;
    const r = C.route(location.hash); if (!r) return false;
    if (r.panel === 'matchup-lab' && !$d('game-modal').classList.contains('hidden')) closeModal();
    const entry = history.state, y = entry?.deskScroll;
    if(r.panel==='home'&&Number.isInteger(entry?.deskAgendaLimit))agendaLimit=Math.max(6,Math.min(1000,entry.deskAgendaLimit));
    routing = true; navigate(r,{scroll:false,...(Number.isFinite(y)?{restoreY:y}:{})}); routing = false;
    const report = entry?.deskReport;
    if (r.panel !== 'matchup-lab' && report && ['nfl','nba'].includes(report.sport) && report.game?.id === report.id) openGameDetail(report.sport,report.id,report.game);
    return true;
  }
  function focusSection() {
    if (!sectionPending || currentRoute.panel !== 'fantasy' || !currentRoute.section) return;
    const node = $d(`desk-fantasy-${currentRoute.section}`);
    if (node && node.offsetParent !== null) {
      node._accSet?.(true, true);
      node.scrollIntoView({block:'start',behavior:'instant'});
      sectionPending = false;
    }
  }
  // v328: official version per league (NFL nfl-football-v1, NBA nba-v1, else v239).
  const officialVersion = sport => root.SportsHubNFLLive?.versionFor?.(sport) || AI_MODEL_VERSION;
  function gameContext(sport, g, rows) {
    const parts = [];
    if (rows?.size) parts.push(`<span class="desk-saved-signal">${rows.size} saved ${rows.size===1?'forecast':'forecasts'}</span>`);
    if (g.tv) parts.push(`<span>${escape(Array.isArray(g.tv) ? g.tv.join(' · ') : g.tv)}</span>`);
    return parts.length ? `<span class="desk-game-context">${parts.join('')}</span>` : '';
  }
  // ESPN's line for the card. A started game falls back to this device's
  // pregame snapshot (shownOdds), and says so.
  function bookFor(sport, g) {
    try {
      if (typeof normOdds !== 'function') return { info:null, pregame:false };
      const live = normOdds(g.odds, g.home.name, g.away.name, g.home.abbr, g.away.abbr);
      if (typeof shownOdds !== 'function') return { info:live, pregame:false };
      const s = shownOdds(sport, g, live);
      return { info:s.info, pregame:!!s.pregame };
    } catch (_) { return { info:null, pregame:false }; }
  }
  function readHTML(read, book, status, g) {
    if (status === 'final') return '';
    const mcWord = { edge:'Edge', watch:'Watch' };
    const chip = c => c.projection ? `<span class="desk-chip proj" title="A projection, not a pick"><small>${escape(c.label)}</small><b>${escape(c.value)}</b><em>${escape(c.note)}</em></span>`
      : `<span class="desk-chip${c.hot?' hot':''}${c.off?' off':''}"${c.flags?' data-flagged':''}${c.off?' title="Market Check: this market has a losing record, so its picks get no label"':mcWord[c.status]?' title="Market Check: lab measurement, not a bet"':''}><small>${escape(c.label)}${mcWord[c.status]?` · ${mcWord[c.status]}`:''}</small><b>${escape(c.value)}</b></span>`;
    const lineRow = read.line ? `<span class="desk-line"><span>${escape(read.line)}</span>${book.pregame?'<small>pregame line</small>':''}</span>` : '';
    const chips = read.chips.length ? `<span class="desk-chips">${read.chips.map(chip).join('')}</span>`
      : `<span class="desk-read-none">${root.SportsHubKnownTeams?.waiting(g) ? 'Waiting for both teams' : 'No saved forecast for this game yet'}</span>`;
    const foot = [read.chips.length && read.savedAt ? `Model saved ${read.savedAt}` : '', ...(read.chips.find(c => c.flags)?.flags || []), read.proj].filter(Boolean);
    const shortMove = text => String(text || '').replace('Model win chance ', 'Win chance ').replace('percentage points', 'pts').replace(/^Model /, '').replace(/^covers/, 'Covers').replace(/^misses/, 'Misses').replace(/^over/, 'Over').replace(/^under/, 'Under');
    const moves = (read.moves || []).length ? `<span class="desk-moves" aria-label="Saved and current lines"><span class="desk-move-heading"><b>Line changes</b><small>Saved → Now</small></span>${read.moves.map(m=>`<span class="desk-move-row ${m.ok===false?'off':m.ok?'ok':''}"><b class="desk-move-market">${m.market==='moneyline'?'ML':m.market==='spread'?'Spread':'Total'}</b><span class="desk-move-values"><span>${escape(m.saved)}</span><span aria-hidden="true">→</span><span><strong>${escape(m.current)}</strong></span></span><small class="desk-move-meaning" title="${escape(m.assessment)}">${escape(shortMove(m.assessment))}</small></span>`).join('')}</span>` : '';
    return `${lineRow}${chips}${foot.length?`<span class="desk-read-foot">${foot.map(t=>`<span>${escape(t)}</span>`).join('')}</span>`:''}${moves}`;
  }
  // v330: compact live field for NFL/CFB rows (football-field.js).
  function liveField(sport, g, markets) {
    const F = root.SportsHubFootballField;
    if (!F || !['nfl','cfb'].includes(sport) || gameState(g) !== 'live' || !g.situation) return '';
    const ml = markets?.get?.('moneyline');
    const pct = ml ? (ml.confidence != null ? Number(ml.confidence) : ml.model_probability != null ? Number(ml.model_probability) * 100 : null) : null;
    const pick = ml ? (ml.selection_home ? g.home : g.away) : null;
    const m = F.build({ situation: g.situation, home: g.home, away: g.away,
      winHome: g.situation.lastPlay?.probability?.homeWinPercentage,
      model: pick?.abbr && Number.isFinite(pct) ? { abbr: pick.abbr, pct } : null });
    return m ? F.stripHTML(m) : '';
  }
  function edgeBadge(read) {
    const parts = [];
    if (read.flip) parts.push('<span class="desk-badge flip" title="Saved price was plus money; model gave them over 50%">Dog flip</span>');
    if (read.edge && read.edge.status !== 'pass') parts.push(`<span class="desk-badge${read.edge.hot?' hot':''}" title="Model win chance minus the no-vig book chance at the saved price, same side. A gap alone is not an edge; only Market Check can mark one.">${escape(read.edge.status === 'edge' ? 'Edge ' : read.edge.status === 'watch' ? 'Watch ' : 'Model ')}${read.edge.pts>0?'+':read.edge.pts<0?'\u2212':''}${escape(Math.abs(read.edge.pts).toFixed(1))} pts</span>`);
    return parts.join('');
  }
  function updateAgendaScores(fresh) {
    // Tick only games admitted by the slate. The raw live feed may omit
    // ranks supplied by the poll. Never carry one over to a replacement team.
    const update = row => {
      const match = fresh.get(C.key(row.sport,row.g.id));
      if (!match) return savedRow(row);
      const { g:next, savedScore = false } = match;
      if (row.sport !== 'cfb') return { ...row, g:next, savedScore };
      const g = { ...next };
      for (const side of ['home','away']) {
        const before = row.g[side], after = next[side];
        const sameTeam = before.id != null && after.id != null
          ? String(before.id) === String(after.id)
          : before.name && before.name === after.name;
        if (sameTeam && after.rank == null && before.rank != null) g[side] = { ...after, rank:before.rank };
      }
      return g.home.rank || g.away.rank ? { ...row, g, savedScore } : null;
    };
    games = games.map(update).filter(Boolean);
    todayGames = todayGames.map(update).filter(Boolean);
  }
  async function loadAgenda(force = false) {
    if (agendaPending) return agendaPending;
    if (!force && agendaLoaded && Date.now() - agendaAt < 60000) { paintAgenda(); return; }
    const news = agendaNews;
    agendaPending = (async () => {
      const sports = ['nfl','cfb','mlb','nba','cbb'];
      // Only ranked college games are listed, so the list waits for the rankings. Ask for them with the
      // scores. Asked for afterwards, they came back behind about a hundred model board requests.
      if (typeof cfbRankings === 'function') cfbRankings().catch(() => null);
      const weeklyPending = Promise.allSettled(sports.map(async sport => ({ sport, list: WEEK_SPORTS.has(sport) ? (await weekSlate(sport)).games : await getGames(sport,ymd(sportsDate())) })));
      // Keep the device-calendar day and the other leagues' daily coverage.
      // Filter before caching, even when the scoreboard itself came from disk.
      const localDay = ymd(new Date());
      const daily = await Promise.allSettled(sports.map(async sport => {
        const { games: rows } = await scoreboard(sport, localDay);
        return { sport, list: sport === 'cfb' ? await onlyRanked(sport, rows) : rows };
      }));
      const results = await weeklyPending;
      const dailyNext = [], dailyErrors = [];
      daily.forEach((r,i) => { if (r.status === 'fulfilled') dailyNext.push(...r.value.list.map(g => ({ sport:r.value.sport,g }))); else dailyErrors.push(sports[i].toUpperCase()); });
      todayGames = [...dailyNext,...todayGames.filter(x=>dailyErrors.includes(x.sport.toUpperCase())).map(savedRow)]; todayErrors = dailyErrors;
      const next = [], errors = [];
      results.forEach((r,i) => { if (r.status === 'fulfilled') next.push(...r.value.list.map(g => ({ sport:r.value.sport,g }))); else errors.push(sports[i].toUpperCase()); });
      // Keep the last known schedule for an unavailable league and disclose it.
      games = [...next,...games.filter(x=>errors.includes(x.sport.toUpperCase())).map(savedRow)]; agendaErrors = errors; agendaLoaded = true; agendaAt = news === agendaNews ? Date.now() : 0;
      // The calendar or rankings request may settle after the live tick.
      // Apply the same resolved rows again so a late load cannot undo it.
      if (typeof liveScoreRows !== 'undefined' && liveScoreRows) updateAgendaScores(liveScoreRows);
      setMode(errors.length < sports.length);
      paintAgenda(); paintWatchlist(); paintBrief();paintClubs();
    })().finally(() => { agendaPending = null; if (news !== agendaNews) loadAgenda().catch(() => {}); });
    return agendaPending;
  }
  // The responsive surface reads the same feeds, locks and watchlist as the agenda.
  // Spotlight policy only. Keep every game in the feed, watchlist and ticker.
  function manualSpotlight(sport,g) {
    return sport==='nfl'&&[g.away,g.home].some(t=>t?.abbr==='PHI');
  }
  function hubSnapshot() {
    const watch = readWatch();
    const cloud = root.SportsHubCloudAI?.cached?.() || {rows:[]};
    // Daily and weekly calls can fail independently. Deduplication keeps the first row.
    const rows = [...todayGames,...games].map(x => ({ ...x, savedScore:!!(x.savedScore || x.g.__stale) }));
    rows.sort((a,b) => Number(a.savedScore) - Number(b.savedScore));
    return { items:C.agenda(rows,watch), watch, agendaAt, agendaLoaded,
      agendaErrors, todayErrors, forecasts:C.gameForecasts(cloud.rows,officialVersion), cloudAt:cloud.at, cloudFailed,
      saved:(sport,id)=>pinned(sport,id), toggle:toggleGame, bookFor, toast };
  }
  function paintAgenda() {
    root.HubToday?.schedule();
    const host = $d('desk-agenda'); if (!host) return;
    const forecasts = C.gameForecasts(root.SportsHubCloudAI?.cached?.().rows, officialVersion);
    const isToday = agendaFilter === 'today';
    const errors = isToday ? todayErrors : agendaErrors;
    const scope = document.querySelector('.desk-agenda-scope');
    if (scope) scope.textContent = isToday ? 'Today · NFL, Top 25 CFB, MLB, NBA & CBB · local times' : 'NFL & Top 25 CFB this week · MLB, NBA & CBB today · local times';
    const all = C.agenda(isToday ? todayGames : games,readWatch(),agendaFilter).map(x => {
      const markets = forecasts.get(C.key(x.sport,x.g.id)), book = bookFor(x.sport,x.g);
      return { ...x, markets, book, read: C.gameRead(markets, book.info, x.g, m => root.SportsHubMarketStatus?.status(x.sport, m) ?? null) };
    });
    const open = all.filter(x => gameState(x.g) !== 'final');
    const sum = C.slateSummary(open.map(x => x.read));
    const list = agendaEdges ? all.filter(x => x.read.hot || x.read.flip) : all;
    const filters = [['all','All'],['today','Today'],['watchlist','Saved'],['nfl','NFL'],['cfb','CFB'],['mlb','MLB'],['nba','NBA'],['cbb','CBB']];
    const chips = $d('desk-agenda-filters');
    chips.innerHTML = filters.map(([k,label]) => `<button type="button" data-agenda-filter="${k}" aria-pressed="${agendaFilter===k}">${label}</button>`).join('');
    if (!agendaLoaded) { host.innerHTML='<div class="desk-empty" role="status">Loading your game radar…</div>'; return; }
    host.replaceChildren();
    if (errors.length) host.insertAdjacentHTML('beforeend',`<div class="desk-inline-note">${escape(errors.join(', '))} feed unavailable. <button type="button" data-desk-refresh>Retry</button></div>`);
    if (all.length) host.insertAdjacentHTML('beforeend',`<div class="desk-slate-strip" role="group" aria-label="Slate summary"><span>${isToday ? all.length : sum.games} ${(isToday ? all.length : sum.games)===1?"game":"games"}</span><span class="hot" title="Market Check: games with a market marked Edge, and games with a market on Watch. Lab measurement, not a bet.">${sum.edges} Edge · ${sum.watch} Watch</span><span class="flip">${sum.flips} dog ${sum.flips===1?'flip':'flips'}</span><button type="button" data-agenda-edges aria-pressed="${agendaEdges}">Marked only</button></div>`);
    if (!list.length) host.insertAdjacentHTML('beforeend',`<div class="desk-empty"><b>${agendaEdges && all.length ? 'No Edge, Watch or dog-flip games in this view.' : agendaFilter==='watchlist' ? 'Give your radar a personal touch.' : errors.length ? 'Waiting for the schedule.' : isToday ? 'No games scheduled today.' : 'No games in this view.'}</b><p>${agendaEdges && all.length ? 'Turn off Marked only to see every game.' : agendaFilter==='watchlist' ? 'Save a game with the bookmark icon. It will be easy to find here and in your watchlist.' : errors.length ? 'Your saved results and notes are still available.' : isToday ? 'Try All to see the upcoming football slate.' : 'Football covers this week; baseball and basketball cover today. Try another league or explore saved model results.'}</p>${agendaFilter!=='all'||agendaEdges?'<button type="button" class="desk-link" data-agenda-reset>Show all games →</button>':''}${button('models/all/results','View performance')}</div>`);
    list.slice(0,isToday ? list.length : agendaLimit).forEach(({sport,g,markets,book,read,savedScore}) => {
      const saved = !!(savedScore || g.__stale || root.navigator?.onLine === false);
      const row = document.createElement('div'); row.className = 'desk-game' + (read.hot ? ' desk-game-hot' : '');
      if(manualSpotlight(sport,g))row.dataset.manualSpotlight='true';
      const status = gameState(g), started = status !== 'scheduled';
      const tag = status === 'live' ? (g.statusText || 'In progress') : status === 'final' ? 'Final' : dateText(g.date);
      const ml = side => !started && read.moneyline[side] ? `<small class="desk-ml">ML ${escape(read.moneyline[side])}</small>` : '';
      row.innerHTML = `<button type="button" class="desk-game-main" data-desk-game="${escape(sport+':'+g.id)}" aria-label="Open ${escape(g.away.name)} at ${escape(g.home.name)} game report${saved?' · Saved score':''}"><span class="desk-game-meta"><span class="desk-sport">${escape(LEAGUES[sport].label)}</span><span class="${status==='live'?(saved?'desk-saved-progress':'desk-live'):''}">${escape(tag)}${saved?' · Saved':''}</span>${edgeBadge(read)}</span><span class="desk-matchup"><span class="desk-match-team">${teamMark(g.away)}<span><b>${escape(g.away.abbr || g.away.name)}</b>${ml('away')||`<small>${escape(g.away.name)}</small>`}</span>${started?`<strong>${escape(g.away.score??'–')}</strong>`:''}</span><span class="desk-versus">${started?'–':'at'}</span><span class="desk-match-team">${teamMark(g.home)}<span><b>${escape(g.home.abbr || g.home.name)}</b>${ml('home')||`<small>${escape(g.home.name)}</small>`}</span>${started?`<strong>${escape(g.home.score??'–')}</strong>`:''}</span></span>${saved?'':liveField(sport,g,markets)}${readHTML(read,book,status,g)}</button>`;
      addWatchControl(row,sport,g);
      const footer = document.createElement('div');footer.className='desk-game-footer';
      footer.innerHTML=gameContext(sport,g,markets);
      if (['nfl','nba'].includes(sport)) {
        const lab = document.createElement('button');lab.type='button';lab.className='desk-game-lab';lab.textContent='Matchup Lab →';
        lab.setAttribute('aria-label',`Open Matchup Lab for ${g.away.name} at ${g.home.name}`);
        lab.addEventListener('click',()=>openLab(sport,g,lab));footer.appendChild(lab);
      }
      if(footer.childNodes.length)row.appendChild(footer);host.appendChild(row);
    });
    if (!isToday && list.length > agendaLimit) host.insertAdjacentHTML('beforeend',`<button class="desk-show-more" type="button" data-agenda-more>Show ${Math.min(12,list.length-agendaLimit)} more games <span>(${list.length} in this view)</span></button>`);
    if (all.length) host.insertAdjacentHTML('beforeend','<details class="desk-read-note"><summary>How to read these rows</summary>Lines are ESPN\'s. Model chips are the official saved pregame forecasts (NFL football model, NBA model, v239 elsewhere); green means Market Check has that league and market at Edge or Watch (measured against the later line; lab measurement, not a bet). A market with a losing record reads off. Football totals show the model\'s projection beside the line, with no over or under. A model gap alone is never called an edge. Chips and the points badge are the saved forecast at the saved price; the line row is today\'s. When today\'s line has moved, a note shows the move and whether the saved projection still clears it (edge now = model win chance vs today\'s no-vig price). Dog flip = the saved price was plus money but the model gave that side over 50% (same rule as Performance; today\'s book price may have moved). Projected score comes from the saved margin and total. For fun — not betting advice.</details>');
  }
  function paintBrief() {
    root.HubToday?.schedule();
    const cloud = root.SportsHubCloudAI?.cached?.() || {rows:[]};
    const summary = C.savedSummary(cloud.rows,officialVersion);
    const known = !!cloud.at;
    const capture = C.captureStatus(cloud.run);
    const watch = readWatch();
    const status = $d('desk-capture');
    if (status) { status.className=`desk-status ${capture.tone}`; status.textContent=capture.title; status.title=capture.at ? `Last run ${dateText(capture.at,true)}` : 'No saved job status is available.'; }
    const date = $d('desk-date'); if (date) date.textContent = new Date().toLocaleDateString('en-US',{ weekday:'long',month:'long',day:'numeric' });
    const stats = $d('desk-stats');
    if (stats) stats.innerHTML = [
      [known?summary.games:'—','Upcoming games','with frozen forecasts','models/all/picks'],
      [known?summary.upcoming:'—','Saved forecasts',known?`${summary.priced} have saved odds`:'History not loaded','models/all/results'],
      [known?summary.due:'—','Awaiting grading','started games · saved forecasts','models/all/results'],
      [watch.length,'On your watchlist','your games & notes','watchlist'],
    ].map(([n,label,note,path]) => `<button type="button" data-desk-route="${path}" class="desk-stat"><span>${label}</span><strong>${n}</strong><small>${note}</small></button>`).join('');
    const focus = $d('desk-focus');
    const L = (typeof fanState !== 'undefined' && fanState.league?.football) || (typeof leagueSnap === 'function' && leagueSnap('football'));
    const starterFlags = (L?.rosterFull || []).filter(p => isStarting(p) && fbUnavailable(p));
    if (focus) focus.innerHTML = `
      <div class="desk-focus-row"><span class="desk-focus-icon">${icon('predictions')}</span><div><b>${summary.upcoming ? `${summary.upcoming} forecasts ready to review` : 'Start with the model’s record'}</b><p>${summary.upcoming ? `${summary.priced} include a saved quote. Check the market and price before acting.` : 'See results by winner, spread and total, with saved-odds coverage.'}</p></div>${button(summary.upcoming?'models/all/picks':'models/all/results','Review')}</div>
      <div class="desk-focus-row"><span class="desk-focus-icon">${icon('fantasy')}</span><div><b>${starterFlags.length ? `${starterFlags.length} starter${starterFlags.length===1?'':'s'} to check` : L?.team ? escape(L.team) : 'Make your next fantasy move'}</b><p>${starterFlags.length ? escape(starterFlags.map(p=>p.name).join(', ')) : L ? 'Matchup, roster needs, waiver options and trade targets.' : 'Open Fantasy HQ for your real league, lineup and waiver plan.'}${L?.syncedAt ? ` <span class="desk-source">Saved ${escape(ago(L.syncedAt))}.</span>` : ''}</p></div>${button(starterFlags.length?'fantasy/lineup':'fantasy/gm','Open')}</div>
      <div class="desk-focus-row"><span class="desk-focus-icon">${icon('research')}</span><div><b>What is actually improving?</b><p>Compare the official model with saved NFL and college challengers on the same games.</p></div>${button('research','Explore')}</div>`;
    const results = $d('desk-results');
    if (results) {
      const recordDetailsOpen = !!results.querySelector('.desk-record-details')?.open;
      const records = Object.values(root.SportsHubCloudAI?.maps?.().tally || {});
      results.innerHTML = [['Winner',r=>!r.a&&!r.t],['Spread',r=>!!r.a],['Total',r=>!!r.t]].map(([label,filter]) => {
        // Each league has its own official version. One version for all counted only CFB and MLB.
        const e = AI_MATH.evaluate(records.filter(filter),officialVersion);
        return `<div class="desk-result"><span><b>${label}</b><small>${e.n} settled · ${e.priced} priced</small></span><span><strong>${e.n ? `${e.w}–${e.l}${e.pushes ? `–${e.pushes}P` : ''}` : 'Collecting'}</strong><small class="${e.roi!=null&&e.roi>=0?'desk-positive':''}">${e.roi==null ? 'ROI awaiting odds' : `${e.roi>=0?'+':''}${(e.roi*100).toFixed(1)}% paper ROI`}</small></span></div>`;
      }).join('') + `<p class="desk-caption desk-record-caution">Football totals are projections only.</p><details class="desk-record-details"${recordDetailsOpen ? ' open' : ''}><summary>How the paper record is counted <span aria-hidden="true">⌄</span></summary><p class="desk-caption">Official saved record · one unit risked at each saved quote. Unpriced results do not enter ROI.</p></details>`;
    }
    const updated = $d('desk-data-note'); if(updated) updated.textContent = cloud.at ? `History refreshed ${ago(cloud.at)} · ${capture.at ? 'last collection '+ago(capture.at) : 'capture status unavailable'}${cloudFailed?' · refresh unavailable; showing saved history':''}` : cloudFailed ? 'Saved history could not load. Use Refresh to retry. Your device records remain available in Models.' : 'Saved history is loading. Collection runs even with the app closed.';
    paintWatchButtons();
  }
  async function renderHome() {
    paintBrief(); paintAgenda();paintClubs();
    if (!boardPending && Date.now()-boardAt > 60000) {
      boardPending = renderHomeBoard().then(() => { boardAt=Date.now(); }).catch(() => {
        $d('home-board').innerHTML='<div class="desk-empty">The model board could not refresh. Your saved results are still available.</div>';
      }).finally(() => { boardPending=null; });
    }
    await loadAgenda();
  }
  // Use the same admitted rows as Today. Prefer fresh over cached when
  // the daily and weekly scoreboards completed independently.
  function watchScores() {
    const scores=new Map();
    for(const row of [...todayGames,...games]){
      const k=C.key(row.sport,row.g.id),old=scores.get(k);
      if(!old || ((old.savedScore||old.g.__stale)&&!row.savedScore&&!row.g.__stale))scores.set(k,row);
    }
    return scores;
  }
  function watchStatus(card,row) {
    const g=row?.g, state=g?gameState(g):'missing';
    const saved=row?.savedScore||g?.__stale||root.navigator.onLine===false;
    const live=state==='live'&&!saved;
    const status=card.querySelector('.watch-status');
    card.dataset.phase=live?'live':state==='final'?'final':'other';
    if(!g)status.textContent=agendaLoaded?'No current score':'Waiting for scores';
    else if(state==='scheduled')status.textContent=saved?'Saved schedule':Date.parse(g.date)<Date.now()?'Check start time':'Scheduled · ESPN';
    else {
      const detail=state==='final'?'Final':g.statusText||'In progress';
      status.textContent=[saved?'Saved score':live?'Live':'ESPN',
        (g.away.score??'–')+' – '+(g.home.score??'–'),detail,live?'ESPN':''].filter(Boolean).join(' · ');
    }
  }
  // Session-only filters, never written to the saved games or preferences.
  function watchTools(host){
    if($d('watch-tools'))return;
    const bar=document.createElement('div');
    bar.id='watch-tools';
    bar.innerHTML=`<div class="watch-search"><input id="watch-find" aria-label="Search saved teams, leagues and notes" type="search" autocomplete="off" placeholder="Team, league or note"><button type="button" id="watch-reset">Reset</button></div>
      <div class="watch-modes" role="group" aria-label="Filter saved games">${[['all','All'],['live','Live'],['final','Final'],['notes','Notes']].map(([key,label])=>`<button type="button" data-wf="${key}" aria-pressed="${key==='all'}">${label} <span></span></button>`).join('')}</div>
      <div role="status" id="watch-count"></div>`;
    const info=host.parentElement.querySelector('.desk-watch-info');
    const help=document.createElement('details');
    help.innerHTML='<summary>Saved on this device</summary>';
    help.append(info.querySelector('p'));
    info.prepend(help);
    info.classList.add('watch-help');
    host.before(bar);
    const input=bar.querySelector('input');
    input.addEventListener('input',filterWatch);
    bar.addEventListener('click',e=>{
      const btn=e.target.closest('button');if(!btn)return;
      const mode=btn.dataset.wf||'all';
      if(!btn.dataset.wf){input.value='';input.focus({preventScroll:true});}
      bar.querySelectorAll('[data-wf]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.wf===mode)));
      filterWatch();
    });
    host.addEventListener('focusout',()=>requestAnimationFrame(()=>filterWatch()));
  }
  function filterWatch(){
    const bar=$d('watch-tools'),host=$d('desk-watch-items');
    if(!bar)return;
    const cards=host.querySelectorAll('.desk-watch-card');
    bar.hidden=!cards.length;
    if(!cards.length)return;
    const tokens=$d('watch-find').value.toLowerCase().trim().split(/\s+/);
    const mode=bar.querySelector('[aria-pressed=true]').dataset.wf;
    const counts={all:0,live:0,notes:0,final:0};
    let editing=false;
    for(const card of cards){
      const note=card.querySelector('textarea'),hasNote=!!note.value.trim();
      const matches=(card.dataset.teams+' '+note.value).toLowerCase();
      const match=tokens.every(t=>matches.includes(t));
      const phase=card.dataset.phase;
      if(match){
        counts.all++;
        if(hasNote)counts.notes++;
        if(phase==='live'||phase==='final')counts[phase]++;
      }
      const show=match&&(mode==='all'||phase===mode||(mode==='notes'&&hasNote));
      const keep=!show&&card.contains(document.activeElement);
      if(keep)editing=true;
      card.hidden=!show&&!keep;
    }
    bar.querySelectorAll('[data-wf]').forEach(b=>b.querySelector('span').textContent=counts[b.dataset.wf]);
    const count=counts[mode];
    const message=editing?'Keeping your edit open':count?`${count} of ${cards.length} saved games`:
      mode==='live'&&!root.navigator.onLine?'Offline · Reset to see saved scores':'No matches · Reset to see all saved games';
    if($d('watch-count').textContent!==message)$d('watch-count').textContent=message;
  }
  function paintWatchlist() {
    const host=$d('desk-watch-items'); if(!host)return;
    watchTools(host);
    const scores=watchScores();
    const focused=host.contains(document.activeElement)?document.activeElement:null;
    // Keep the editor and selection intact, even when the score goes offline.
    if(host.contains(document.activeElement) && document.activeElement.matches('textarea')){
      for(const card of host.querySelectorAll('.desk-watch-card'))watchStatus(card,scores.get(card.dataset.watchKey));
      filterWatch();
      return;
    }
    const list=readWatch();
    host.innerHTML=list.length?'':`<div class="desk-empty desk-empty-large">${icon('watchlist')}<h3>A shortlist that’s yours.</h3><p>Bookmark games from Today or the model board. Keep the matchups you care about together, and add your own notes.</p>${button('today','Find a game','desk-primary')}</div>`;
    list.forEach(item=>{
      const card=document.createElement('article');card.className='desk-watch-card';
      card.dataset.watchKey=C.key(item.sport,item.id);
      const current=scores.get(card.dataset.watchKey);
      card.innerHTML=`<div class="desk-watch-head"><div><span class="desk-eyebrow">${escape(LEAGUES[item.sport].label)} · ${escape(dateText(item.date,true))}</span><h3>${escape(item.away)} <span>at</span> ${escape(item.home)}</h3><p class="watch-status"></p></div><button type="button" class="desk-remove" data-watch-remove="${escape(C.key(item.sport,item.id))}" aria-label="Remove ${escape(item.away+' at '+item.home)} from watchlist">Remove</button></div><label class="desk-note-label" for="note-${item.sport}-${item.id}">Your note <span data-note-status>Saved on this device</span></label><textarea id="note-${item.sport}-${item.id}" data-watch-note="${escape(C.key(item.sport,item.id))}" maxlength="800" rows="2" placeholder="What are you watching for?">${escape(item.note)}</textarea><button type="button" class="desk-link" data-desk-game="${escape(C.key(item.sport,item.id))}">Open game report ${icon('arrow')}</button>`;
      card.dataset.teams=[item.sport,LEAGUES[item.sport].label,item.away,item.home,current?.g.away.abbr,current?.g.home.abbr].join(' ');
      watchStatus(card,current);
      if(current){const marks=document.createElement('div');marks.className='desk-watch-crests';marks.innerHTML=teamMark(current.g.away)+`<span>vs</span>`+teamMark(current.g.home);card.prepend(marks);}
      const report=card.querySelector('[data-desk-game]');
      report.setAttribute('aria-label','Open game report for '+item.away+' at '+item.home);
      card.querySelector('.desk-watch-head').after(report);
      const line=document.createElement('div');line.className='watch-line';
      if(current)line.append(card.querySelector('.desk-watch-crests'));
      line.append(card.querySelector('.watch-status'));card.prepend(line);
      host.appendChild(card);
    });
    filterWatch();
    if(focused){
      const key=focused.closest('article')?.dataset.watchKey;
      const card=Array.from(host.children).find(n=>n.dataset.watchKey===key&&!n.hidden);
      const next=card?.querySelector(focused.matches('[data-desk-game]')?'[data-desk-game]':'[data-watch-remove]');
      (next||host.querySelector('article:not([hidden]) [data-desk-game]')||($d('watch-tools').hidden?host.querySelector('button'):$d('watch-find')))?.focus({preventScroll:true});
    }
  }
  async function renderWatchlist() { paintWatchlist(); await loadAgenda(); }
  function renderResearch() {
    root.SportsHubEvidence?.mountResearch($d('desk-matchup-lab'));
    const host=$d('desk-research-comparisons');
    if (!host.dataset.ready) { host.dataset.ready='1'; ['nfl','cfb'].forEach(s=>root.SportsHubFootballDevelopment?.mountSummary(host,s,'append')); }
  }
  function tile(path,title,desc,i) { return `<button type="button" class="desk-tile${CLUBS[path]?' desk-team-tile desk-tile-'+path:''}" data-desk-route="${path}"><span class="desk-tile-icon">${CLUBS[path]?teamMark(CLUBS[path]):icon(i)}</span><b>${title}</b><p>${desc}</p><span class="desk-tile-arrow">${icon('arrow')}</span></button>`; }
  // v351 — More, rebuilt for the phone: Fantasy first (it left the bottom bar for Research), then short
  // two-column tiles with one-line labels instead of 25 paragraph tiles. Research items live on their own tab.
  function moreTile(path,title,sub,i,href){
    const club=CLUBS[path];
    const inner=`<span class="desk-more-icon">${club?teamMark(club):icon(i)}</span><span class="desk-more-text"><b>${title}</b><small>${sub}</small></span>`;
    return href?`<a class="desk-more-tile" href="${href}">${inner}</a>`:`<button type="button" class="desk-more-tile${club?' desk-more-club desk-more-'+path:''}" data-desk-route="${path}">${inner}</button>`;
  }
  function renderExplore() {
    const host=$d('desk-explore-grid');
    const fantasy=`<section class="desk-more-hero"><button type="button" class="desk-more-hero-main" data-desk-route="fantasy"><span class="desk-more-icon">${icon('fantasy')}</span><span class="desk-more-text"><small>YOUR LEAGUE</small><b>Fantasy HQ</b><span>Roster, matchup, waivers &amp; lineup</span></span><span class="desk-more-go">${icon('arrow')}</span></button><div class="desk-more-chips">${[['fantasy/matchup','Matchup'],['fantasy/lineup','Start / sit'],['fantasy/gm','Waivers &amp; trades'],['fantasy/season','Season']].map(([r,t])=>`<button type="button" data-desk-route="${r}">${t}</button>`).join('')}</div></section>`;
    const groups=[
      ['Models',[['models/all/picks','Model board','Today’s forecasts','predictions'],['models/all/props','Player props','Top props per game','predictions'],['models/all/results','Performance','Record &amp; ROI','predictions'],['models/all/recent','Game history','Every saved game','predictions'],['models/all/method','How it works','Inputs &amp; formulas','about'],['models/all/calibration','Calibration','Probability check','research']]],
      ['Teams &amp; leagues',[['eagles','Eagles','News · schedule','eagles'],['redsox','Red Sox','News · schedule','redsox'],['nfl','NFL','This week’s games','nfl'],['cfb','College','Top 25','cfb'],['nba','NBA','Games &amp; model','nba'],['cbb','CBB','Top 25 + tournaments','nba'],['models/mlb/picks','MLB','Model board','redsox'],['news','News &amp; scores','Around the leagues','pulse'],['leagues','All leagues','Quick access','leagues']]],
      ['Your stuff',[['watchlist','Watchlist','Saved games &amp; notes','watchlist'],['pickem','Pick’em','Your ATS pool','pickem'],['tools','Tools &amp; labs','Mock drafts, trivia','labs'],['signals-lab','Signals Lab','AN signals graded','research','signals-lab.html'],['about','About &amp; data','Sources &amp; collection','about']]],
    ];
    host.innerHTML=fantasy+groups.map(([title,items])=>`<section class="desk-more-section"><h2>${title}</h2><div class="desk-more-grid">${items.map(x=>moreTile(...x)).join('')}</div></section>`).join('');
  }
  function openSearch() {
    const dialog=$d('desk-search-dialog');searchInvoker=document.activeElement;
    dialog.showModal();$d('desk-search-input').value='';paintSearch('');$d('desk-search-input').focus();
  }
  function closeSearch() { $d('desk-search-dialog').close(); }
  function paintSearch(query) {
    const source=links.map(([path,title,description,i])=>({path,title,description,i}));
    const byGame=new Map();
    C.agenda(games,readWatch()).forEach(({sport,g})=>byGame.set(C.key(sport,g.id),{ game:C.key(sport,g.id),title:`${g.away.name} at ${g.home.name}`,description:`${LEAGUES[sport].label} · ${dateText(g.date)}`,i:'watchlist' }));
    readWatch().forEach(r=>{const k=C.key(r.sport,r.id);if(!byGame.has(k))byGame.set(k,{game:k,title:`${r.away} at ${r.home}`,description:`Saved game · ${r.note}`,i:'watchlist'});else if(r.note)byGame.get(k).description+=` · ${r.note}`;});
    searchItems=C.search([...source,...byGame.values()],query);
    $d('desk-search-results').innerHTML=searchItems.length ? searchItems.map((x,i)=>`<button type="button" class="desk-search-result" data-search-index="${i}"><span>${icon(x.i)}</span><span><b>${escape(x.title)}</b><small>${escape(x.description)}</small></span>${icon('arrow')}</button>`).join('') : '<div class="desk-empty">No matches. Try “waivers”, “results”, “NFL” or a team name.</div>';
    $d('desk-search-count').textContent=`${searchItems.length} destination${searchItems.length===1?'':'s'}`;
  }
  async function openSavedGame(k) {
    const item=[...todayGames,...games].find(x=>C.key(x.sport,x.g.id)===k);
    if(item){openGameDetail(item.sport,item.g.id,item.g);return;}
    const saved=readWatch().find(x=>C.key(x.sport,x.id)===k);
    if(saved){
      // A bookmark is not a score feed. Resolve the real event before calculating.
      const data=await safeJSON(`${SITE}/${LEAGUES[saved.sport].espnPath}/summary?event=${saved.id}`,30000);
      const header=data?.header;
      const g=header?.competitions?.[0]?.competitors?.length ? normEvent({...header,id:saved.id,date:header.competitions[0].date||saved.date}) : null;
      await openGameDetail(saved.sport,saved.id,g);
    }
  }
  async function refresh() {
    document.querySelectorAll('[data-desk-refresh]').forEach(b=>b.disabled=true);
    const panel=currentTab;
    try {
      cache.clear(); boardAt=0;
      if(panel==='fantasy') { fanState.synced={}; fanState.forceSync=true; }
      const outcomes=await Promise.allSettled([loadAgenda(true),root.SportsHubCloudAI?.sync?.()]);
      cloudFailed=outcomes[1].status==='rejected';paintBrief();
      if(currentTab===panel) {
        if(panel==='research') { const host=$d('desk-research-comparisons');host.replaceChildren();delete host.dataset.ready; }
        await renderers[panel]?.();injectJumpNav(panel);applySections(panel);paintStaleNote();
      }
      toast(cloudFailed||agendaErrors.length?'Refresh finished. Some feeds are unavailable; saved information is shown.':'Updated from the available feeds.');
    }
    catch (_) { toast('This view could not refresh. Your saved information is still available.'); }
    finally {document.querySelectorAll('[data-desk-refresh]').forEach(b=>b.disabled=false);}
  }
  function init() {
    try { const p=C.agendaPreferences(JSON.parse(localStorage.getItem(AGENDA_KEY)||'null'));agendaFilter=p.filter;agendaEdges=p.edges; } catch (_) {}
    if ('scrollRestoration' in history) history.scrollRestoration='manual';
    document.querySelectorAll('[data-desk-icon]').forEach(n=>n.innerHTML=icon(n.dataset.deskIcon));
    Object.entries(CLUBS).forEach(([path,club])=>{const node=document.querySelector(`#tab-${path} .ic`);if(node)node.innerHTML=teamMark(club);});
    // Keep an abbreviation if a feed logo is missing or cannot load.
    document.addEventListener('error',e=>{if(e.target.matches?.('img[data-team-logo]'))e.target.hidden=true;},true);
    ['nfl','cfb','nba','cbb'].forEach(sport=>{
      const nav=document.createElement('nav');nav.className='desk-league-switch';nav.setAttribute('aria-label','Switch league');
      nav.innerHTML=[['nfl','NFL'],['cfb','CFB'],['nba','NBA'],['cbb','CBB'],['models/mlb/picks','MLB']].map(([path,label])=>`<button type="button" data-desk-route="${path}"${path===sport?' aria-current="page"':''}>${label}</button>`).join('');
      if(sport!=='cbb')nav.innerHTML+=`<button type="button" data-desk-route="models/${sport}/props">Player props</button>`;
      $d(sport)?.prepend(nav);
    });
    renderExplore();paintBrief();paintWatchButtons();
    document.addEventListener('click',e=>{
      const route=e.target.closest('[data-desk-route]'); if(route){navigate(route.dataset.deskRoute);return;}
      if(e.target.closest('[data-desk-search]')){openSearch();return;}
      if(e.target.closest('[data-search-close]')){closeSearch();return;}
      const sr=e.target.closest('[data-search-index]');if(sr){const x=searchItems[Number(sr.dataset.searchIndex)];closeSearch();if(x?.game)openSavedGame(x.game);else if(x)navigate(x.path);return;}
      const game=e.target.closest('[data-desk-game]');if(game){openSavedGame(game.dataset.deskGame);return;}
      const filter=e.target.closest('[data-agenda-filter]');if(filter){agendaFilter=filter.dataset.agendaFilter;if(agendaFilter==='today')agendaEdges=false;agendaLimit=6;saveAgenda();paintAgenda();$d('desk-agenda-filters').querySelector(`[data-agenda-filter="${agendaFilter}"]`)?.focus();return;}
      if(e.target.closest('[data-agenda-more]')){agendaLimit+=12;paintAgenda();return;}
      if(e.target.closest('[data-agenda-edges]')){agendaEdges=!agendaEdges;agendaLimit=6;saveAgenda();paintAgenda();document.querySelector('[data-agenda-edges]')?.focus();return;}
      if(e.target.closest('[data-agenda-reset]')){agendaFilter='all';agendaEdges=false;agendaLimit=6;saveAgenda();paintAgenda();$d('desk-agenda-filters').querySelector('[data-agenda-filter="all"]')?.focus();return;}
      if(e.target.closest('[data-desk-refresh]')){refresh();return;}
      const remove=e.target.closest('[data-watch-remove]');if(remove){const list=readWatch(),item=list.find(r=>C.key(r.sport,r.id)===remove.dataset.watchRemove);if(saveWatch(list.filter(r=>r!==item))){undoItem=item;toast('Removed from your watchlist.',true);}}
      if(e.target.closest('[data-watch-undo]')&&undoItem){const list=readWatch();if(list.length>=80){toast('Your watchlist is full. Remove another game to restore this one.');return;}if(saveWatch([undoItem,...list.filter(r=>C.key(r.sport,r.id)!==C.key(undoItem.sport,undoItem.id))])){undoItem=null;toast('Game and note restored.');}}
    });
    document.addEventListener('input',e=>{
      if(e.target.id==='desk-search-input')paintSearch(e.target.value);
      const note=e.target.closest('[data-watch-note]');if(note){const list=readWatch();const row=list.find(r=>C.key(r.sport,r.id)===note.dataset.watchNote);if(row){row.note=note.value;const ok=saveWatch(list);note.closest('article').querySelector('[data-note-status]').textContent=ok?'Saved on this device':'Could not save';}}
    });
    document.addEventListener('keydown',e=>{
      const editing=e.target.matches('input,textarea,select')||e.target.isContentEditable;
      if((e.key.toLowerCase()==='k'&&(e.metaKey||e.ctrlKey))||(e.key==='/'&&!editing)){e.preventDefault();openSearch();}
      const dialog=$d('desk-search-dialog');if(!dialog.open)return;
      if(e.key==='Escape'){e.preventDefault();closeSearch();return;}
      const items=[...dialog.querySelectorAll('[data-search-index]')],at=items.indexOf(document.activeElement);
      if(e.key==='ArrowDown'){e.preventDefault();items[Math.min(at+1,items.length-1)]?.focus();}
      if(e.key==='ArrowUp'){e.preventDefault();if(at<=0)$d('desk-search-input').focus();else items[at-1]?.focus();}
      if(e.key==='Enter'&&e.target.id==='desk-search-input'){e.preventDefault();items[0]?.click();}
    });
    $d('desk-search-dialog').addEventListener('click',e=>{if(e.target===$d('desk-search-dialog'))closeSearch();});
    $d('desk-search-dialog').addEventListener('close',()=>searchInvoker?.focus?.());
    $d('tabs').addEventListener('keydown',e=>{
      if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
      const tabs=[...$d('tabs').querySelectorAll('[role="tab"]')],at=tabs.indexOf(e.target.closest('[role="tab"]'));
      if(at<0)return;e.preventDefault();
      const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(at+(e.key==='ArrowDown'?1:-1)+tabs.length)%tabs.length;
      tabs[next].focus();
    });
    window.addEventListener('popstate',restoreRoute);
    // Save after scrolling settles; per-frame History writes hit Safari's rate limit.
    let scrollTimer;
    const saveScroll = ()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(()=>{if(!restoringScroll)rememberScroll();},500);};
    window.addEventListener('scroll',saveScroll,{passive:true});
    $d('main-content')?.addEventListener('scroll',()=>{if(pageScroller()!==window)saveScroll();},{passive:true});
    for (const event of ['pointerdown','touchstart','wheel','keydown']) window.addEventListener(event,()=>{restoringScroll=null;},{passive:true});
    window.addEventListener('hashchange',()=>{if(location.hash!==C.hashFor(currentRoute))restoreRoute();});
    window.addEventListener('sportshub:cloud-ai',()=>{cloudFailed=false;paintBrief();paintAgenda();});
    window.addEventListener('sportshub:cloud-error',()=>{cloudFailed=true;paintBrief();});
    window.addEventListener('sportshub:market-status',()=>{paintAgenda();});
    window.addEventListener('sportshub:fantasy-rendered',focusSection);
    window.addEventListener('sportshub:league-updated',paintBrief);
    window.addEventListener('storage',e=>{if(e.key===WATCH_KEY){paintWatchButtons();paintWatchlist();paintAgenda();paintBrief();}});
    window.addEventListener('offline', () => {
      games = games.map(savedRow);
      todayGames = todayGames.map(savedRow);
      paintWatchlist();
      paintAgenda();
    });
    window.addEventListener('sportshub:live-scores', e => {
      const fresh = new Map(e.detail.map(x => [C.key(x.sport,x.g.id),x]));
      updateAgendaScores(fresh);
      if (currentTab === 'home' || currentTab === 'watchlist') { paintAgenda(); paintWatchlist(); paintClubs(); }
      else if (document.documentElement.dataset.duoPose === 'seated') paintAgenda(); // v378: the fold's featured game copies a games-ahead row on every route
    });
    // The first list can come from saved copies. When a real feed lands, the repaint that follows it
    // reads the list again, from memory, instead of waiting out the minute.
    window.addEventListener('sportshub:fresh', e => { if (/\/(scoreboard|rankings)\b/.test(e.detail?.url || '')) { agendaAt = 0; agendaNews++; } });
    window.addEventListener('sportshub:duo-agenda',()=>{loadAgenda().catch(()=>{});});
    $d('desk-board-fold').addEventListener('toggle',e=>{try{localStorage.setItem('sportshub:desk:board-open',String(e.target.open));}catch(_){}});
    try{$d('desk-board-fold').open=localStorage.getItem('sportshub:desk:board-open')==='true';}catch(_){}
  }
  root.SportsHubDesk=Object.freeze({init,manualSpotlight,hubSnapshot,renderHome,renderResearch,renderWatchlist,renderExplore,addWatchControl,onTab,restoreRoute,navigate,syncAI,syncResearch,syncLab,labReturn,backFromLab,openLab,reportClosed,paintBrief,focusSection});
})(globalThis);

/* ===== v394 Today extras: model record tiles (3), model vs market bar (4), biggest edge (16). Display only: every figure is read from what
   the app already renders on Today (Model record card, each game row's ML chip and moneylines).
   No model, pick, forecast or saved data is read-written or changed. ===== */
(function () {
  var MINUS = '−';
  function txt(n) { return n ? (n.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function parseML(t) {
    t = (t || '').replace(/^ML\s*/i, '').trim();
    if (/^(EV|EVEN)$/i.test(t)) return 100;
    var m = /^([+−–—-])?\s*(\d+(?:\.\d+)?)$/.exec(t);
    if (!m) return null;
    var n = +m[2]; if (!(n >= 100)) return null;
    return m[1] && m[1] !== '+' ? -n : n;
  }
  // Implied probability from an American moneyline, book cut left in.
  function implied(ml) { return ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100); }
  function mlText(ml) { return ml < 0 ? MINUS + (-ml) : '+' + ml; }
  function signed(x) { return (x > 0 ? '+' : x < 0 ? MINUS : '') + Math.abs(x).toFixed(1); }
  function pct(x) { return (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, ''); }

  function readRow(row) {
    var main = row.querySelector('.desk-game-main'); if (!main) return null;
    var chip = null;
    // Market Check adds its word to the label ("ML · Watch"). A market it switched off has no pick to compare.
    main.querySelectorAll('.desk-chips .desk-chip').forEach(function (c) { if (!chip && !c.classList.contains('off') && /^ML\b/i.test(txt(c.querySelector('small')))) chip = c; });
    if (!chip) return null;
    var m = /^(.+?)\s+(\d+(?:\.\d+)?)%$/.exec(txt(chip.querySelector('b')));
    if (!m) return null;
    var pick = m[1], model = +m[2];
    var teams = [];
    main.querySelectorAll('.desk-matchup .desk-match-team').forEach(function (t) {
      teams.push({ abbr: txt(t.querySelector('b')), ml: parseML(txt(t.querySelector('small.desk-ml'))) });
    });
    var me = null, opp = null;
    teams.forEach(function (t) { if (t.abbr === pick) me = t; else opp = t; });
    if (!me || me.ml == null || !(model >= 0 && model <= 100)) return null;
    var mkt = implied(me.ml) * 100;
    var meta = main.querySelectorAll('.desk-game-meta > span');
    return { row: row, flagged: chip.hasAttribute('data-flagged'), pick: pick, opp: opp ? opp.abbr : '', model: model, mkt: mkt, edge: model - mkt, ml: me.ml,
      sport: txt(meta[0]), when: txt(meta[1]), line: txt(main.querySelector('.desk-line')),
      saved: txt(row.querySelector('.desk-saved-signal')) };
  }

  // 4) Model vs market bar on each game row that has both numbers.
  function paintBar(r) {
    var main = r.row.querySelector('.desk-game-main');
    var key = [r.pick, r.model, r.ml].join('|');
    var old = main.querySelector('.shx-mvm');
    if (old && old.getAttribute('data-k') === key) return;
    var el = document.createElement('span');
    el.className = 'shx-mvm'; el.setAttribute('data-k', key);
    var w = Math.max(0, Math.min(100, r.mkt)), at = Math.max(0, Math.min(100, r.model));
    el.innerHTML = '<span class="shx-mvm-top"><span class="shx-mvm-txt">Model ' + pct(r.model) + '% · market ' + pct(r.mkt) + '%</span>' +
      '<span class="shx-mvm-edge ' + (r.edge > 0 ? 'pos' : r.edge < 0 ? 'neg' : '') + '">' + signed(r.edge) + ' pts</span></span>' +
      '<span class="shx-mvm-bar" aria-hidden="true"><span class="shx-mvm-mk" style="width:' + w.toFixed(1) + '%"></span><span class="shx-mvm-md" style="left:' + at.toFixed(1) + '%"></span></span>';
    el.title = r.pick + ' model ' + pct(r.model) + '% vs ' + pct(r.mkt) + '% from ML ' + mlText(r.ml) + ' (book cut left in)';
    if (old) old.replaceWith(el);
    else { var chips = main.querySelector('.desk-chips'); chips.parentNode.insertBefore(el, chips.nextSibling); }
  }

  // 16) Biggest edge among the games in view. Lab: a forecast with a quality flag never leads.
  function paintSpot(card, reads) {
    var host = card.querySelector('.shx-spot');
    var best = null;
    reads.forEach(function (r) { if (r.edge > 0 && !r.flagged && (!best || r.edge > best.edge)) best = r; });
    if (!best) { if (host) host.remove(); return; }
    var eyebrow = ['Biggest model gap', best.sport, best.when].filter(Boolean).join(' · ');
    var bits = ['Model ' + pct(best.model) + '% vs ' + pct(best.mkt) + '% from ML ' + mlText(best.ml)];
    if (best.line) bits.push(best.line);
    if (best.saved) bits.push(best.saved);
    var html = '<span class="shx-spot-eb">' + esc(eyebrow) + '</span>' +
      '<span class="shx-spot-main"><b>' + esc(best.pick + (best.opp ? ' over ' + best.opp : '')) + '</b><strong>' + signed(best.edge) + ' pts</strong></span>' +
      '<small>' + esc(bits.join(' · ')) + '</small>' +
      '<small class="shx-spot-note">Research only · model % minus moneyline %, book cut left in</small>';
    if (!host) {
      host = document.createElement('button'); host.type = 'button'; host.className = 'shx-spot';
      host.addEventListener('click', function () {
        var t = host.__row; if (!t || !t.isConnected) return;
        t.scrollIntoView({ behavior: 'smooth', block: 'center' }); flash(t);
      });
      var list = card.querySelector('#desk-agenda'); list.parentNode.insertBefore(host, list);
    }
    host.__row = best.row;
    if (host.__html !== html) { host.innerHTML = html; host.__html = html; host.setAttribute('aria-label', 'Biggest model gap: ' + best.pick + ', ' + signed(best.edge) + ' points. Show the game'); }
  }

  // 3) Model record tiles at the top of Today; each opens the full Model record card.
  function paintRecord(card) {
    var res = document.getElementById('desk-results');
    var rows = res ? res.querySelectorAll('.desk-result') : [];
    var host = card.querySelector('.shx-rec');
    if (!rows.length) { if (host) host.remove(); return; }
    var html = '';
    rows.forEach(function (d) {
      var sp = d.querySelectorAll(':scope > span');
      var label = txt(sp[0] && sp[0].querySelector('b')), settled = txt(sp[0] && sp[0].querySelector('small'));
      var rec = txt(sp[1] && sp[1].querySelector('strong')), roi = txt(sp[1] && sp[1].querySelector('small'));
      if (!label || !rec) return;
      var n = /^([+\-−]?\d+(?:\.\d+)?)%/.exec(roi), v = n ? parseFloat(n[1].replace(MINUS, '-')) : null;
      var tone = v == null ? '' : v >= 0 ? ' pos' : ' neg';
      var settledN = (/^(\d+)\s+settled/.exec(settled) || [])[1];
      html += '<button type="button" class="dk-tile shx-rec-tile"><span class="dk-lbl">' + esc(label) + '</span>' +
        '<span class="dk-val">' + esc(rec) + '</span><span class="dk-sub' + tone + '">' + esc(roi) + '</span>' +
        (settledN ? '<span class="dk-sub shx-rec-n">' + esc(settledN) + ' settled</span>' : '') + '</button>';
    });
    if (!html) { if (host) host.remove(); return; }
    if (!host) {
      host = document.createElement('div'); host.className = 'shx-rec'; host.setAttribute('role', 'group'); host.setAttribute('aria-label', 'Model record (official). Tap to open the full card');
      host.addEventListener('click', function (e) {
        if (!e.target.closest('.shx-rec-tile')) return;
        var full = document.querySelector('#home .desk-results-card'); if (!full) return;
        full.scrollIntoView({ behavior: 'smooth', block: 'start' }); flash(full);
      });
      var head = card.querySelector('.desk-card-heading');
      head.parentNode.insertBefore(host, head.nextSibling);
    }
    if (host.__html !== html) { host.innerHTML = html; host.__html = html; }
  }

  function flash(el) { el.classList.remove('shx-flash'); void el.offsetWidth; el.classList.add('shx-flash'); setTimeout(function () { el.classList.remove('shx-flash'); }, 1600); }

  var busy = false, frame = 0;
  function update() {
    frame = 0; if (busy) return; busy = true;
    try {
      var card = document.querySelector('#home .desk-agenda-card'), list = document.getElementById('desk-agenda');
      if (!card || !list) return;
      paintRecord(card);
      var reads = [];
      list.querySelectorAll(':scope > .desk-game').forEach(function (row) {
        var r = readRow(row);
        if (r) { paintBar(r); if (row.getClientRects().length) reads.push(r); }
        else { var b = row.querySelector('.shx-mvm'); if (b) b.remove(); }
      });
      paintSpot(card, reads);
    } catch (e) { /* display-only helper: never break the app */ }
    finally { busy = false; }
  }
  function soon() { if (!frame) frame = requestAnimationFrame(update); }
  function start() {
    var home = document.getElementById('home');
    if (!home || !window.MutationObserver) return setTimeout(start, 400);
    new MutationObserver(function (muts) {
      if (busy) return;
      for (var i = 0; i < muts.length; i++) {
        var t = muts[i].target; t = t.nodeType === 1 ? t : t.parentNode;
        if (t && t.closest && t.closest('.shx-spot, .shx-rec, .shx-mvm')) continue;
        return soon();
      }
    }).observe(home, { childList: true, subtree: true, characterData: true });
    soon();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
