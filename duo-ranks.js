/* Read-only Duo views of the same validated, dated box scores as Matchup Lab. */
(function (root) {
  'use strict';
  const core = root.SportsHubEvidenceCore;
  const config = {
    nfl: {
      labels: ['Points - Offensive','Total Yards - Offensive','Passing Yards - Offensive','Rushing Yards - Offensive',
        'Points - Defensive','Total Yards - Defensive','Passing Yards - Defensive','Rushing Yards - Defensive'],
      names: ['Scoring','Yards','Pass','Rush','Pts allowed','Yds allowed','Pass D','Rush D'],
      axis: ['PTS','YDS','PASS','RUSH','PTS D','YDS D','PASS D','RUSH D'],
      quick: [0,1,3,7]
    },
    nba: {
      labels: ['PPG','FG (%)','3PT FG','3PT FG (%)','Rebounds','Offensive Rebounds','Assists','Steals','Turnovers','Effective Field Goal (%)'],
      names: ['Points','FG %','Threes','3PT %','Boards','Off. boards','Assists','Steals','Turnovers','eFG %'],
      axis: ['PTS','FG%','3PM','3P%','REB','OREB','AST','STL','TOV','eFG%'],
      quick: [0,1,3,4]
    }
  };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', timeZone:'America/New_York'});
  const day = v => date.format(new Date(v));
  const fmt = stat => stat?.value == null ? '—' : stat.value + (stat.isPercentage ? '%' : '');
  const selectedStats = new Map();
  let snapshot = null, cached = null, expires = 0, schedule = [];

  function load() {
    if (cached && Date.now() < expires) return cached;
    expires = Date.now() + 300000;
    cached = Promise.resolve().then(() => root.SportsHubEvidence.load()).then(data => {
      // The feed writes zeros to BOTH score fields until the final whistle.
      schedule = Object.keys(config).flatMap(s => core.games(data, s).map(g => {
        const final = core.final(g);
        const side = t => ({...t, score:final ? core.number(t.score) : null});
        return {...g, s, sport:s, id:String(g.id), status:final ? 'Final' : g.status,
          away:side(g.away), home:side(g.home), stats:g.stats || []};
      })).sort((a,b) => Date.parse(a.start) - Date.parse(b.start));
      snapshot = data;
      return data;
    }).catch(() => {
      cached = null;
      // Keep a previously validated set on a failed refresh, with its original date.
      return snapshot;
    });
    return cached;
  }

  function stats(sport, abbr) {
    const s = String(sport).toLowerCase();
    if (!snapshot || !Object.hasOwn(config,s)) return [];
    const team = core.team(snapshot,s,abbr);
    if (!team) return [];
    // Early-season teams can lack box scores. Never shift defense into offense.
    return config[s].labels.map(label => team.stats.find(stat => stat.label === label) ||
      {label, value:null, rank:'—', percent:null});
  }

  function source(s) {
    const old = core.waitingFor(snapshot,s) ? core.season(snapshot,s)+' season · ' : core.freshness(snapshot,undefined,s).stale ? 'Saved · ' : '';
    return `<span class="hr-source">${old}ESPN · ${day(core.readAt(snapshot,s))}</span>`;
  }

  // Between seasons a league keeps last season's numbers. They never stand in for a game of the new season.
  function lastSeason(sport, date) {
    const s = String(sport).toLowerCase();
    return !!snapshot && Object.hasOwn(config,s) && core.season(snapshot,s) !== core.seasonOf(s,date);
  }

  function radar(s, teams, selected) {
    const axes = config[s].axis;
    if (teams.some(t => t.stats.some(q => core.number(q.percent) === null))) {
      return '<span class="hr-empty">Partial ranks · Radar unavailable</span>';
    }
    function point(i, radius) {
      const angle = i * 2 * Math.PI / axes.length;
      return [(110 + Math.sin(angle) * radius).toFixed(1), (90 - Math.cos(angle) * radius).toFixed(1)];
    }
    const polygon = radius => axes.map((_,i) => point(i,radius(i)).join(',')).join(' ');
    const series = teams.map((t,j) => {
      const radius = i => t.stats[i].percent * .66;
      return `<g class="hr-side-${j}"><polygon fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="2.25" points="${polygon(radius)}"/>
        ${axes.map((_,i) => {
          const [x,y] = point(i,radius(i));
          return `<circle data-hr-axis="${i}" cx="${x}" cy="${y}" r="${i===selected ? 5 : 2.6}" fill="currentColor" stroke="var(--hub-paper)" stroke-width="1"/>`;
        }).join('')}</g>`;
    }).join('');
    return `<svg class="hr-radar" viewBox="0 0 220 180" role="img" aria-label="${s.toUpperCase()} ranks for ${teams.map(t=>esc(t.abbr)).join(' and ')}. The outer edge marks the highest league rank.">
      <g fill="none" stroke="var(--hub-line)">
        ${[.25,.5,.75,1].map(level => `<polygon points="${polygon(()=>level*66)}"/>`).join('')}
        ${axes.map((_,i)=>`<path d="M110 90L${point(i,66).join(' ')}"/>`).join('')}
      </g>${series}
      ${axes.map((name,i) => {
        const [x,y] = point(i, s==='nfl' && (i===2 || i===6) ? 89 : 81);
        return `<text data-hr-axis="${i}" class="${i===selected ? 'selected' : ''}" text-anchor="middle" x="${x}" y="${+y+4}">${name}</text>`;
      }).join('')}
    </svg>`;
  }

  function row(s, teams, i, full, selected) {
    const label = config[s].names[i];
    const [a,b] = teams.map(t=>t.stats[i]);
    const summary = teams.map(t=>`${t.abbr} ${fmt(t.stats[i])}, ${t.stats[i].rank}`).join(', ');
    const side = (q,j) => `<span class="hr-side-${j}"><b>${esc(fmt(q))}</b><small>${esc(q.rank)}</small></span>`;
    // Exact rank and normalized plot share the same source. Omit the plot when a rank is missing.
    const field = snapshot.leagues[s].teams.length;
    const positions = [a,b].map(q => {
      const rank = Number.parseInt(q.rank,10);
      return field > 1 && rank >= 1 && rank <= field ? 100*(field-rank)/(field-1) : null;
    });
    const scale = positions.includes(null) ? '' :
      `<i class="hr-rail" aria-hidden="true" style="--away:${positions[0]}%;--home:${positions[1]}%"><i></i></i>`;
    const bar = (q,j) => `<i class="hr-side-${j}" style="width:${(core.number(q.percent) || 0)/2}%"></i>`;
    return `<button type="button" data-hr-stat="${i}" aria-pressed="${i===selected}" aria-label="${esc(label+' · '+summary)}">
      ${full ? `${side(a,0)}<span>${label}<span class="hr-bars">${bar(a,0)}${bar(b,1)}</span></span>${side(b,1)}` :
        `<span>${label}</span>${scale || '<i aria-hidden="true"></i>'}<b>${esc(a.rank)}</b><b>${esc(b.rank)}</b>`}
    </button>`;
  }

  function readout(s, teams, i, full) {
    const values = teams.map(t=>esc(t.abbr)+' '+esc(fmt(t.stats[i]))).join(' vs ');
    if (!full) {
      const [a,b]=teams.map(t=>Number.parseInt(t.stats[i].rank,10));
      const gap=Math.abs(a-b);
      const lead=Number.isFinite(gap) ? (gap===0 ? 'Tied' : esc(teams[a<b?0:1].abbr)+' ranks '+gap+' place'+(gap===1?'':'s')+' higher') : '';
      return `<span><b>${config[s].names[i]}</b> · ${values}${lead?' · '+lead:''}</span> ${source(s)}`;
    }
    const rows = snapshot.leagues[s].teams.map(t=>t.stats.find(q=>q.label===config[s].labels[i]))
      .map(q=>core.number(q?.value)).filter(n=>n!==null).sort((x,y)=>x-y);
    const mid = rows.length / 2;
    const median = rows.length ? ((rows[Math.floor(mid)]+rows[Math.ceil(mid)-1])/2).toFixed(1) : '—';
    const lower = s==='nfl' ? i>=4 : i===8;
    // Show the counterpart on the other side of the ball, never a forecast.
    const cross = s==='nfl' ? `<div class="hr-cross">${teams.map((t,j)=>{
      const offense = i%4, defense = offense+4;
      return `<span><b>${esc(t.abbr)} offense</b> ${esc(fmt(t.stats[offense]))}<br>${esc(teams[1-j].abbr)} allows ${esc(fmt(teams[1-j].stats[defense]))}</span>`;
    }).join('')}</div>` : '';
    return `<b>${config[s].labels[i]} · ${values}</b>
      <span>${s.toUpperCase()} median ${median}${teams[0].stats[i].isPercentage?'%':''} · ${rows.length} teams · ${lower?'Lower':'Higher'} is better</span>${cross}`;
  }

  function comparison(s, teams, full) {
    const [a,b] = teams.map(t=>esc(t.abbr));
    const indices = full ? config[s].axis.map((_,i)=>i) : config[s].quick;
    const last = selectedStats.get([s,teams[0].abbr,teams[1].abbr].join('-'));
    const selected = indices.includes(last) ? last : 0;
    const chart = radar(s,teams,selected);
    const rows = indices.map(i=>row(s,teams,i,full,selected)).join('');
    const tip = `<div class="hr-tip" aria-live="polite">${readout(s,teams,selected,full)}</div>`;
    if (!full) return `<div class="hr-top"><strong>Team strength</strong><button type="button" data-hr-expand>All ranks <span aria-hidden="true">›</span></button></div>
      <div class="hr-compact">
        <button type="button" class="hr-chart" data-hr-expand aria-label="Explore all ${s.toUpperCase()} team ranks">${chart}</button>
        <div><div class="hr-head"><span>${s.toUpperCase()} ranks</span><i class="hr-ends" aria-hidden="true"><em>Last</em><em>1st</em></i><b class="hr-side-0">${a}</b><b class="hr-side-1">${b}</b></div>${rows}</div>
      </div>${tip}`;
    return `<div class="hr-top"><strong>Season comparison</strong>${source(s)}</div>
      <div class="hr-legend"><b class="hr-side-0">${a}</b><span>Outer edge is strongest</span><b class="hr-side-1">${b}</b></div>
      ${chart}${tip}
      <div class="hr-legend"><b class="hr-side-0">${a}</b><span>Per game · League rank</span><b class="hr-side-1">${b}</b></div>
      <div class="hr-rows">${rows}</div>`;
  }

  function recent(s, team, before) {
    const f = core.form(snapshot,s,team.abbr,before,5);
    const record = [f.wins,f.losses,...(f.ties ? [f.ties] : [])].join('–');
    const games = f.rows.slice().reverse().map(r=>{
      const box = schedule.find(g=>g.s===s && g.id===String(r.id))?.stats || [];
      const own = r.home ? 'home' : 'away';
      const opp = r.home ? 'away' : 'home';
      const stats = box.length ? box.map(q=>`<div><b>${esc(q[own] ?? '—')}</b>${esc(q.label)}<b>${esc(q[opp] ?? '—')}</b></div>`).join('') : '<span>Box score unavailable</span>';
      return `<details><summary><span>${day(r.start)}</span><b>${r.home?'vs':'@'} ${esc(r.opponent)}</b>
        <strong class="hr-result-${r.result}">${r.result}</strong><b>${r.for}–${r.against}</b></summary>
        <div class="hr-box"><div><b>${esc(team.abbr)}</b>Final<b>${esc(r.opponent)}</b></div>${stats}</div></details>`;
    }).join('');
    return `<div class="hr-form"><div class="hr-top"><strong>${esc(team.name || team.abbr)}</strong><b>${record} · ${f.n} games</b></div>
      ${f.n ? `<div class="hr-avgs"><span>Scored <b>${f.scored.toFixed(1)}</b></span><span>Allowed <b>${f.allowed.toFixed(1)}</b></span><span>Margin <b>${f.margin>0?'+':''}${f.margin.toFixed(1)}</b></span></div>${games}`
      : '<span class="hr-empty">No earlier finals available.</span>'}</div>`;
  }

  function pair(s, away, home) {
    return [away,home].map(abbr => {
      const team = core.team(snapshot,s,abbr);
      return team && {abbr:team.abbr, name:team.name, stats:stats(s,abbr)};
    });
  }

  function render(sport, away, home, view='overview', before) {
    const s = String(sport).toLowerCase();
    const noData = '<div class="hub-ranks hr-empty">Team comparison unavailable for this matchup.</div>';
    if (!snapshot || !Object.hasOwn(config,s)) return noData;
    const teams = pair(s,away,home);
    if (teams.some(t=>!t)) return noData;
    const full = view==='ranks';
    // Without a specific game date, include all finals through the snapshot.
    const cutoff = Number.isFinite(Date.parse(before)) ? before : new Date(Date.parse(snapshot.capturedAt)+86400000).toISOString();
    const body = view==='recent' ? `<div class="hr-top"><strong>Recent form</strong>${source(s)}</div>${teams.map(t=>recent(s,t,cutoff)).join('')}`
      : comparison(s,teams,full);
    return `<div class="hub-ranks${full?' hr-full':''}" data-hr-sport="${s}" data-hr-away="${esc(away)}" data-hr-home="${esc(home)}">${body}</div>`;
  }

  root.document?.addEventListener('click', event => {
    const button = event.target.closest?.('[data-hr-stat],[data-hr-expand]');
    const host = button?.closest('.hub-ranks');
    if (!host || !snapshot) return;
    if (button.hasAttribute('data-hr-expand')) {
      host.dispatchEvent(new CustomEvent('hubranks:view', {bubbles:true, detail:{view:'ranks'}}));
      return;
    }
    const {hrSport:s, hrAway:away, hrHome:home} = host.dataset;
    const teams = pair(s,away,home);
    if (teams.some(t=>!t)) return;
    const i = Number(button.dataset.hrStat);
    selectedStats.set([s,teams[0].abbr,teams[1].abbr].join('-'),i);
    host.querySelectorAll('[data-hr-stat]').forEach(el => el.setAttribute('aria-pressed',String(el===button)));
    host.querySelectorAll('[data-hr-axis]').forEach(el => {
      const selected = Number(el.dataset.hrAxis)===i;
      if (el.tagName==='circle') el.setAttribute('r', selected ? '5' : '2.6');
      else el.classList.toggle('selected',selected);
    });
    host.querySelector('.hr-tip').innerHTML = readout(s,teams,i,host.classList.contains('hr-full'));
  });

  root.HubRanks = Object.freeze({load, games:()=>schedule, stats, render, lastSeason});
})(globalThis);
