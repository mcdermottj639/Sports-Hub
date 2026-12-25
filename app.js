// Sports-Hub — static browser UI. Live cards come straight from ESPN; durable
// AI Picks history is read from the scheduled Supabase collector.

const APP_VERSION = 'v405';
// UI-only releases must not reset the model's evaluation cohort.
const AI_MODEL_VERSION = 'v239'; // Other leagues and the archived NFL baseline.
function modelVersionFor(sport) { return globalThis.SportsHubNFLLive.versionFor(sport); }
const AI_MATH = globalThis.SportsHubAI;

// Optional backend that syncs the owner's REAL ESPN fantasy leagues (the static
// app can't read private-league endpoints itself — CORS + cookie gated). When
// reachable, the Fantasy tab loads the real roster/matchup from here; when not,
// it falls back to the locally-saved/manual roster. See server/ in the repo.
// Backend base URL. Now hosted on Render's free tier (was Railway, whose trial
// expired). Override without a code push by setting localStorage 'sportshub:api'
// (handy if your Render service name — and thus URL — differs).
const FANTASY_API = (() => {
  try { return localStorage.getItem('sportshub:api'); } catch (_) { return null; }
})() || 'https://sports-hub-fantasy-api.onrender.com';

const LEAGUES = {
  nfl:    { label: 'NFL',    emoji: '🏈', espnPath: 'football/nfl',   fav: ['Philadelphia Eagles'], type: 'team' },
  // College football (v161). ESPN's CFB scoreboard is enormous — ~130 FBS teams
  // play on a Saturday — so this league is deliberately TOP-25 ONLY: `top25`
  // makes getGames drop any game without a ranked team, everywhere at once
  // (Home slate, AI Picks, trends, the betting board). groups=80 = FBS only,
  // and the default limit misses most of the slate, hence sbQuery.
  cfb:    { label: 'CFB',    emoji: '🎓', espnPath: 'football/college-football', fav: [], type: 'team',
            top25: true, sbQuery: 'groups=80&limit=300' },
  mlb:    { label: 'MLB',    emoji: '⚾', espnPath: 'baseball/mlb',    fav: ['Boston Red Sox'], type: 'team' },
  nba:    { label: 'NBA',    emoji: '🏀', espnPath: 'basketball/nba', fav: [], type: 'team' },
  cbb:    { label: 'CBB', emoji: '🏀', espnPath: 'basketball/mens-college-basketball', fav: [], type: 'team', sbQuery: 'groups=50&limit=1000' },
  golf:   { label: 'Golf',   emoji: '⛳', espnPath: 'golf/pga', fav: [], type: 'golf' },
};
const FEATURED = { sport: 'nfl', name: 'Philadelphia Eagles' };

// Roughly which months each sport is active, used to sort in-season first.
const SEASON_MONTHS = {
  nfl: [8, 9, 10, 11, 0, 1], cfb: [7, 8, 9, 10, 11, 0], mlb: [2, 3, 4, 5, 6, 7, 8, 9],
  nba: [9, 10, 11, 0, 1, 2, 3, 4, 5], cbb: [10, 11, 0, 1, 2, 3],
  // ⛳ SHELVED (v193) — the PGA season ends with the Tour Championship in late
  // August, so golf is off. This is a SHELF, not a removal, and it is the ONLY
  // edit: `LEAGUES.golf`, `renderGolfHome`, `getGolfEvent` and the `.golf-*`
  // CSS are all intact and dormant. renderGolfHome checks this list first, so
  // an empty one means it paints nothing, the Home section stays empty and no
  // jump-nav chip is generated for it.
  // TO REVIVE next January: put the months back — [0, 1, 2, 3, 4, 5, 6, 7].
  golf: [],
};
const BASE_ORDER = ['nfl', 'cfb', 'mlb', 'nba', 'cbb', 'golf'];
function sortedSports(opts = {}) {
  const m = new Date().getMonth();
  let list = Object.keys(LEAGUES);
  if (opts.teamOnly) list = list.filter((s) => LEAGUES[s].type === 'team');
  const active = (s) => ((SEASON_MONTHS[s] || []).includes(m) ? 0 : 1);
  return list.sort((a, b) => active(a) - active(b) || BASE_ORDER.indexOf(a) - BASE_ORDER.indexOf(b));
}

// Eagles tab config. ESPN team id for PHI = 21. Coaching staff isn't in the
// public live feed, so it's set here — update if the staff changes.
const EAGLES = {
  teamId: 21,
  staff: [
    { role: 'Head Coach', name: 'Nick Sirianni' },
    { role: 'Offensive Coordinator', name: 'Kevin Patullo' },
    { role: 'Defensive Coordinator', name: 'Vic Fangio' },
  ],
};

const SITE = 'https://site.api.espn.com/apis/site/v2/sports';
const CORE = 'https://site.api.espn.com/apis/v2/sports';

const state = { golfSport: 'golf', liveOK: true };

// --- tiny utils -----------------------------------------------------------
const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
// Escape text before interpolating it into innerHTML. Names, headlines and
// descriptions come from ESPN/your fantasy league and can contain &, <, ", '
// (e.g. "A&M", "Ke'Bryan Hayes") — keep them from breaking the markup.
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC_MAP[c]);
const cache = new Map();

/* ==========================================================================
   💾 DISK CACHE — the last load is still there when you reopen (v210)
   --------------------------------------------------------------------------
   `cache` above is a Map, so it died with the page: every launch re-fetched
   everything and every view opened on a spinner. The worst of it is the
   Render backend, which cold-starts 30-60s after ~15 min idle — v198 and
   v207 both moved that WAIT earlier without ever keeping the ANSWER, so the
   owner still watched it load from zero every single time.

   This keeps the last good payload on the device, serves it INSTANTLY on the
   next launch, then revalidates behind it and swaps the fresh copy in. Three
   features already did exactly this by hand for one payload each
   (`sportshub:fparticles`, `powerlab:season`, `draftsim:board`); this
   generalises it to the one door all 36 request sites already go through.

   ⚠️ It is an ALLOW-LIST, not a blanket, and that is a storage decision, not
   caution for its own sake. localStorage is ~5 MB for the WHOLE origin and
   `sportshub:aitally` — the graded pick record every model constant is fitted
   against — grows without bound in there. Caching every ESPN payload would
   eventually evict the record to make room for a scoreboard. So only the
   patterns below are written, under a hard budget, and the record is never
   what gets dropped.

   ⚠️ A stale payload is MARKED (`__stale` / `__at`). Anything that paints off
   one has to be able to say so: a slate that silently reads as current while
   the network is down is the v202/v203 class of bug, and surviving a dead
   network is precisely what this cache is for.
   ========================================================================== */
const DC_NS = 'sportshub:dc2:';     // bump the digit to invalidate every entry
const DC_IDX = 'sportshub:dc2idx';
/* ⚠️ v212: these are REAL BYTES, not string length. localStorage stores UTF-16,
   so v210's "1.6 MB" budget actually charged ~3.2 MB against a ~5 MB origin
   quota that `sportshub:aitally` — the graded record, which grows without
   bound — has to live in too. Measure what the browser charges, not what the
   string counts. */
const DC_MAX_ENTRY = 500 * 1024;      // one payload's ceiling
const DC_BUDGET = 2 * 1024 * 1024;    // everything this cache may ever hold
const DC_MIN_REWRITE = 120000;        // how often one URL may be re-written
const dcBytes = (s) => s.length * 2;  // UTF-16
const HR = 3600e3;

// URL pattern → how long a saved copy may be SHOWN while the fresh one is on
// its way. This is a DISPLAY budget, not a freshness claim: the refresh always
// fires, so the number is "how stale may this look for one paint".
/* The third column is the KEEP CLASS, and it is the whole point of v212 —
   see dcFit. 3 = expensive (a 30-60s cold start behind it) or on the first
   screen, 1 = cheap and constantly re-fetched. */
const DISK_RULES = [
  // The backend. The 30-60s cold start is the whole reason this exists.
  [(u) => u.includes('/api/fantasy/'), 7 * 24 * HR, 3],
  [(u) => u.includes('/api/health'), 7 * 24 * HR, 3],
  [(u) => u.includes('/api/draft/'), 7 * 24 * HR, 3],
  [(u) => u.includes('/api/articles/'), 24 * HR, 3],
  [(u) => u.includes('/api/betting/'), 6 * HR, 3],
  // The Top 25 decides which college games Today lists, so it stays with the scores.
  [(u) => u.includes('/college-football/rankings'), 3 * 24 * HR, 3],
  // Reference data: changes slowly, costs a round trip, safe to look at.
  [(u) => /\/(teams|roster|depthcharts|rankings|statistics|leaders)/.test(u), 3 * 24 * HR, 2],
  [(u) => u.includes('/standings'), 24 * HR, 2],
  [(u) => u.includes('/schedule') || u.includes('/gamelog'), 24 * HR, 2],
  [(u) => u.includes('/news'), 12 * HR, 1],
  // Scores. Short, because a scoreboard is stale within minutes — but long
  // enough that reopening shows the games you were just looking at instead of
  // an empty column while ESPN answers. Saved small (see dcSlim) and the first
  // thing needed with no signal, so these are the last to go. The fourth number
  // is for a failed request only: with no answer, last night's games beat none.
  [(u) => u.includes('/scoreboard'), 8 * HR, 3, 36 * HR],
  [(u) => u.includes('/summary?event='), 8 * HR, 1],
];
const diskRule = (url) => {
  /* 🚨 A cache-busted URL is never cached, in either direction. The 🔄 Refresh
     button appends `_=<now>` precisely to bypass both cache layers, so a disk
     entry could never be READ back under that key anyway — but it would still
     be WRITTEN, and every forced refresh would deposit six permanent entries
     under keys nothing will ever ask for again. Left alone that churn evicts
     the entries that actually get used. */
  if (/[?&]_=\d/.test(url)) return null;
  for (const r of DISK_RULES) if (r[0](url)) return r;
  return null;
};
const diskMaxAge = (url, failed) => { const r = diskRule(url); return r ? (failed && r[3]) || r[1] : 0; };
const diskKeep = (url) => { const r = diskRule(url); return r ? r[2] : 0; };

const dcIdx = () => { try { return JSON.parse(localStorage.getItem(DC_IDX)) || {}; } catch (_) { return {}; } };
function dcClear() {
  try {
    Object.keys(dcIdx()).forEach((u) => localStorage.removeItem(DC_NS + u));
    localStorage.removeItem(DC_IDX);
    // Belt and braces: an entry whose index row was lost is otherwise immortal.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(DC_NS)) localStorage.removeItem(k);
    }
  } catch (_) {}
}
function dcRead(url, failed) {
  const ms = diskMaxAge(url, failed);
  if (!ms) return null;
  try {
    const raw = localStorage.getItem(DC_NS + url);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o || typeof o.at !== 'number') return null;
    return Date.now() - o.at > ms ? null : o; // dcFit clears it away
  } catch (_) { return null; }
}
/* What a saved copy keeps. ESPN's score feeds are mostly betting links,
   headshots, highlights and stories. Whole, one NFL week takes 577 KB here,
   college football 1.6 MB and a college basketball Saturday 3.4 MB, all over
   DC_MAX_ENTRY. They were never saved, so with no signal those leagues were gone
   from Today, and on a weak one the list waited for the biggest of them.
   ⚠️ This is what normEvent, the week label, the rankings, the leader note and
   the Matchup Lab read. A new field has to be added here too, or a saved copy
   will not have it: tests/saved-copies.test.js compares both on real feeds. */
const DC_BULK = /^(links?|logos|headshot|uid|guid|tracking|header|footer)$/;
const dcTrim = (v) => Array.isArray(v) ? v.map(dcTrim) : !v || typeof v !== 'object' ? v
  : Object.fromEntries(Object.entries(v).filter(([k]) => !DC_BULK.test(k)).map(([k, x]) => [k, dcTrim(x)]));
const dcLeader = (list) => {
  const cat = list?.find((x) => /passing|rating|points|qb/i.test(`${x.name}${x.displayName}`)), top = cat?.leaders?.[0];
  return top && [{ name: cat.name, displayName: cat.displayName, leaders: [{ displayValue: top.displayValue,
    athlete: { displayName: top.athlete?.displayName || top.athlete?.shortName } }] }];
};
const dcSide = (c) => {
  const t = c.team || {};
  return { id: c.id, homeAway: c.homeAway, winner: c.winner, score: c.score, curatedRank: c.curatedRank,
    records: [{ type: 'total', summary: overallRecord(c) }], leaders: dcLeader(c.leaders), probables: dcTrim(c.probables),
    team: { id: t.id, displayName: t.displayName || t.name, abbreviation: t.abbreviation, color: t.color,
      conferenceId: t.conferenceId, logo: t.logo || t.logos?.[0]?.href } };
};
const dcGame = (e) => {
  const st = e.status?.type || e.competitions?.[0]?.status?.type || {};
  return { id: e.id, date: e.date, season: e.season, seasonType: e.seasonType,
    status: { type: { state: st.state, completed: st.completed, shortDetail: st.shortDetail || st.detail || st.description } },
    competitions: e.competitions?.slice(0, 1).map((c) => ({ id: c.id, date: c.date, type: c.type, season: c.season,
      tournamentId: c.tournamentId, neutralSite: c.neutralSite, notes: c.notes, broadcasts: c.broadcasts,
      geoBroadcasts: c.geoBroadcasts?.map((b) => ({ media: { shortName: b.media?.shortName, callLetters: b.media?.callLetters } })),
      situation: dcTrim(c.situation), odds: dcTrim(c.odds?.slice(0, 1)), competitors: c.competitors?.map(dcSide) })) };
};
function dcSlim(url, d) {
  if (Array.isArray(d?.events) && /\/(football|basketball|baseball)\/[^/]+\/scoreboard/.test(url)) {
    // College basketball sends every Division I game; the app only ever lists the ranked and tournament ones.
    const events = url.includes('/mens-college-basketball/')
      ? d.events.filter((e) => globalThis.SportsHubCBB.coverage(normEvent(e)).included) : d.events;
    return { season: d.season, week: d.week, leagues: d.leagues?.slice(0, 1).map((l) => ({ season: l.season })), events: events.map(dcGame) };
  }
  if (Array.isArray(d?.rankings) && url.includes('/college-football/rankings')) {
    return { season: d.season && { year: d.season.year }, rankings: d.rankings.map((p) => ({ name: p.name, shortName: p.shortName,
      occurrence: p.occurrence && { displayValue: p.occurrence.displayValue },
      ranks: p.ranks?.map(({ team: t, ...r }) => ({ current: r.current, previous: r.previous, points: r.points,
        firstPlaceVotes: r.firstPlaceVotes, recordSummary: r.recordSummary, record: r.record && { summary: r.record.summary },
        team: t && { id: t.id, displayName: t.displayName, name: t.name, location: t.location, nickname: t.nickname,
          abbreviation: t.abbreviation, logo: t.logos?.[0]?.href || t.logo } })),
      others: p.others?.map((o) => ({ team: { displayName: o.team?.displayName } })) })) };
  }
  return d;
}
/* 🚨 v212: eviction is by VALUE first, age second — and having it the other
   way round is what made v210's cache useless for the one thing it was built
   for. The payloads worth keeping (the backend's, behind a 30-60s cold start)
   are written ONCE per session. The ones that evicted them — scoreboards —
   are re-written by the rail every 60 seconds, so they were permanently the
   YOUNGEST and the fantasy roster was permanently the OLDEST. Oldest-first
   therefore threw away the expensive answer to make room for the cheap one,
   every session, which is why the Fantasy tab still cold-started every launch
   while the rail painted instantly. Replayed against a realistic session, v210
   kept 0 of 6 fantasy payloads; by value it keeps 6 of 6.

   ⚠️ The general shape: a least-recently-WRITTEN policy measures how often a
   thing is re-fetched, which is the opposite of how much it is worth caching. */
function dcFit(idx, keepUrl, shed) {
  // Past its time a copy is never shown, so it must not hold a place.
  for (const k of Object.keys(idx)) if (k !== keepUrl && Date.now() - idx[k].at > diskMaxAge(k, true)) {
    delete idx[k];
    try { localStorage.removeItem(DC_NS + k); } catch (_) {}
  }
  let total = 0;
  for (const k in idx) total += idx[k].n || 0;
  const target = shed ? DC_BUDGET * (1 - shed) : DC_BUDGET;
  if (total <= target) return;
  const order = Object.keys(idx).sort(
    (a, b) => (idx[a].k || 1) - (idx[b].k || 1) || idx[a].at - idx[b].at);
  for (const k of order) {
    if (total <= target) break;
    if (k === keepUrl) continue;
    total -= idx[k].n || 0;
    delete idx[k];
    try { localStorage.removeItem(DC_NS + k); } catch (_) {}
  }
}
function dcWrite(url, data) {
  const keep = diskKeep(url);
  if (!keep) return;
  const idx = dcIdx();
  /* Don't re-write the same URL every minute. The rail re-fetches each
     scoreboard on a 60s timer, and re-serialising ~200 KB of JSON that often
     is a main-thread cost on a phone for no gain — the memory cache already
     covers the session, and disk only has to be good enough for the next
     launch. It also stopped the churn from re-stamping those entries as the
     newest, which is half of what defeated the eviction order above. */
  const prev = idx[url];
  if (prev && Date.now() - prev.at < DC_MIN_REWRITE) return;
  let body;
  try { body = JSON.stringify({ at: Date.now(), d: dcSlim(url, data) }); } catch (_) { return; }
  const n = dcBytes(body);
  if (n > DC_MAX_ENTRY) return;             // too big to be worth a slot
  idx[url] = { at: Date.now(), n, k: keep };
  dcFit(idx, url);
  const put = () => {
    localStorage.setItem(DC_NS + url, body);
    localStorage.setItem(DC_IDX, JSON.stringify(idx));
  };
  try { put(); } catch (_) {
    /* Out of quota — something ELSE in this origin grew (the graded record
       does, without bound). Shed the cheapest half and try once more. v210
       cleared the WHOLE cache here, which handed the user a fully cold launch
       to make room for a single scoreboard. */
    dcFit(idx, url, 0.5);
    try { put(); } catch (_) { dcClear(); }
  }
}
/* Entries from an older namespace are unreachable but still charged against
   the origin quota, so a bumped namespace has to take its predecessor with it. */
function dcPurgeLegacy() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && /^sportshub:dc\d/.test(k) && !k.startsWith(DC_NS) && k !== DC_IDX) localStorage.removeItem(k);
    }
  } catch (_) {}
}
// Non-enumerable, so the flag can never survive a JSON round-trip, show up in
// an Object.keys walk over a payload, or be counted as a real ESPN field.
function markStale(data, at) {
  if (!data || typeof data !== 'object') return data;
  try {
    Object.defineProperty(data, '__stale', { value: true, enumerable: false, configurable: true });
    Object.defineProperty(data, '__at', { value: at, enumerable: false, configurable: true });
  } catch (_) {}
  return data;
}
const isStale = (d) => !!(d && d.__stale);

// Every URL served from disk this session, and the oldest timestamp among
// them — what a "showing your last saved copy" line reads off.
const staleServed = new Map();
const staleFailed = new Map();   // url -> when its refresh gave up

/* 🚨 The page-wide saved-copy banner and the mode badge speak for ESPN — the
   app's actual data source — and deliberately NOT for the optional Render
   backend. That backend is EXPECTED to be unreachable: it sleeps after 15 min
   idle, `warmFantasy()` pokes it at every boot, and its payloads are cached
   for 7 days at the highest keep class, so a device that opened the app
   yesterday reliably has a day-old backend copy that fails to refresh today.
   Every feature that uses it already reports that in place ("League sync
   offline", "splits feed asleep"), so letting one sleeping call pin a
   full-width "Offline" banner over a masthead full of today's live scores is
   the app lying about itself. */
const globalFeed = (url) => !String(url).startsWith(FANTASY_API);

/* Whether we are online is a question for the NETWORK, not for a count of
   cache entries. ⚠️ The first cut asked `staleFailed.size >= staleServed.size`
   — but a SUCCESSFUL refresh deletes itself from `staleServed`, so the
   denominator shrinks while the numerator does not, and "every stale URL
   failed" degenerated into "at least one failed". Nine good refreshes plus one
   dead endpoint read as a total outage. These two timestamps answer it
   directly. An answer in the last 20 seconds means slow, not offline: on a weak
   signal one feed gets through and the next one gives up. */
let netOKAt = 0, netFailAt = 0;
const netDead = () => netFailAt - netOKAt > 20000;

function staleSince() {
  let oldest = 0;
  staleServed.forEach((at) => { if (at && (!oldest || at < oldest)) oldest = at; });
  return oldest || 0;
}

/* One in-flight request per URL. `cache` stores a RESULT, not a promise, so
   before this every concurrent caller for the same URL opened its own fetch —
   the exact bug v200 had to fix by hand for the betting report. Doing it here
   fixes it for all 36 call sites at once. */
const inFlight = new Map();
const arrived = (url, data) => {
  staleServed.delete(url);
  staleFailed.delete(url);
  try { window.dispatchEvent(new CustomEvent('sportshub:fresh', { detail: { url, data } })); } catch (_) {}
};
function fetchLive(url, ttl, timeoutMs) {
  if (inFlight.has(url)) return inFlight.get(url);
  const p = (async () => {
    const ctrl = new AbortController();
    // Backend (Render free tier) can cold-start ~30-60s after idle, so give it
    // a long leash; ESPN's direct feeds stay snappy at 9s.
    const ms = timeoutMs || (url.startsWith(FANTASY_API) ? 60000 : 9000); // v312: 45s → 60s
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      // v310: ESPN team pages go through the server relay (see supabase-config.js).
      const res = await (globalThis.SportsHubEspnRelay?.fetch || fetch)(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      // We really did reach the network. Only ESPN counts — see `globalFeed`.
      if (globalFeed(url)) netOKAt = Date.now();
      cache.set(url, { data, exp: Date.now() + ttl });
      dcWrite(url, data);
      // The refresh behind a saved copy gave up earlier. A later poll got through,
      // so the screen and the note above it must hear about this one too.
      if (staleFailed.has(url)) arrived(url, data);
      return data;
    } catch (err) {
      if (globalFeed(url)) netFailAt = Date.now();
      throw err;
    } finally {
      clearTimeout(t);
      inFlight.delete(url);
    }
  })();
  inFlight.set(url, p);
  return p;
}

/* Refresh behind a stale paint. A failure is swallowed on purpose: the saved
   copy is already on screen and is the best answer available offline. */
function revalidate(url, ttl, timeoutMs) {
  fetchLive(url, ttl, timeoutMs).then((data) => {
    if (staleServed.has(url) || !globalFeed(url)) arrived(url, data);
  }).catch(() => {
    /* ⚠️ The failure is swallowed — the saved copy is already on screen and is
       the best answer available offline — but it is RECORDED, because the note
       says "refreshing…" and that becomes a lie the moment the refresh dies.
       A view left claiming it is about to update, forever, is worse than one
       that admits the network is gone. */
    if (!globalFeed(url)) return;   // the backend has its own in-place notices
    staleFailed.set(url, Date.now());
    try { window.dispatchEvent(new CustomEvent('sportshub:stalefail', { detail: { url } })); } catch (_) {}
  });
}

async function fetchJSON(url, ttl = 60000, timeoutMs) {
  const hit = cache.get(url), late = hit ? Date.now() - hit.exp : Infinity;
  if (late < 0) return hit.data;
  // Between two live-score polls the scores of this visit still stand. The copy
  // on disk can be two minutes older, and a score must not step back.
  if (late < 60000 && inFlight.has(url) && url.includes('/scoreboard')) return hit.data;
  // A saved copy goes back immediately and the network runs behind it.
  const disk = dcRead(url);
  if (disk) {
    const data = markStale(disk.d, disk.at);
    cache.set(url, { data, exp: Date.now() + ttl });
    // The payload is still marked `__stale` either way — a view that wants to
    // say "your last saved league" can still ask. Only the PAGE-WIDE banner is
    // scoped to ESPN.
    if (globalFeed(url)) staleServed.set(url, disk.at);
    revalidate(url, ttl, timeoutMs);
    return data;
  }
  return fetchLive(url, ttl, timeoutMs).catch((err) => {
    // No answer. A copy too old to show first is still better than an empty
    // list, and every row and the note above say it is a saved one.
    const old = dcRead(url, true);
    if (!old) throw err;
    const data = markStale(old.d, old.at);
    if (globalFeed(url)) { staleServed.set(url, old.at); staleFailed.set(url, Date.now()); }
    return data;
  });
}
const ymd = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
const ymdDash = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// The sports "day" doesn't roll over to tomorrow until 4 AM ET, so late games
// (and the slate) stay on the current day while they're still live overnight.
const sportsDate = () => {
  const et = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  et.setHours(et.getHours() - 4);
  return et;
};
const fmtTime = (date) => {
  const d = new Date(date);
  return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};
const timeAgo = (date) => {
  const d = new Date(date); if (isNaN(d)) return '';
  const m = Math.max(0, Math.round((Date.now() - d) / 60000));
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24); return days === 1 ? 'yesterday' : `${days}d ago`;
};
// Pre-game label: ESPN sometimes returns a generic "Scheduled"/"TBD" string
// instead of a start time, so fall back to the time.
// Compact form of the same label for the RAIL only: today's date is implied
// by the rail existing, and "EDT" is the phone's own timezone. The full string
// is untouched everywhere else — the modal and the slate have room for it.
const railWhen = (g) => scheduledLabel(g)
  .replace(/^\s*\d{1,2}\/\d{1,2}\s*[-–]\s*/, '')
  .replace(/\s+(EDT|EST|CDT|CST|MDT|MST|PDT|PST|UTC)\b/i, '')
  .replace(/\s*:00\b/, '')
  .trim();
const scheduledLabel = (g) => {
  const t = (g.statusText || '').trim();
  if (t && !/scheduled|tbd|pre[- ]?game/i.test(t)) return t;
  return fmtTime(g.date) || t || 'Scheduled';
};

// --- ESPN normalizers -----------------------------------------------------
// v305: a competitor's overall W-L(-T) from ESPN. The scoreboard sends
// `records`, the game summary header sends `record`; both are arrays of
// {type|name, summary|displayValue}. Prefer the overall/total entry, else the
// first one. '' when ESPN sends none — the header then shows nothing rather
// than a made-up 0-0.
function overallRecord(c) {
  const list = [].concat(c?.records || [], c?.record || []).filter((r) => r && typeof r === 'object');
  const r = list.find((x) => /^(total|overall|ytd)$/i.test(x.type || x.name || '')) || list[0];
  const v = String(r?.summary ?? r?.displayValue ?? '').trim();
  return /^\d+-\d+(-\d+)?$/.test(v) ? v : '';
}
function teamObj(c) {
  const t = c?.team || {};
  return {
    id: t.id,
    name: t.displayName || t.name,
    abbr: t.abbreviation,
    logo: t.logo || t.logos?.[0]?.href || null,
    color: t.color || null,          // v330: end-zone color on the live field
    // "24" on a scoreboard, { value: 24 } on a team's own feed.
    score: ((v) => (v != null && v !== '' ? Number(v) : null))(c?.score?.value ?? c?.score),
    winner: c?.winner === true,      // ESPN's result flag (covers shootout wins)
    probables: c?.probables || null, // MLB probable starters
    leaders: c?.leaders || null,     // NFL/NBA team leaders
    // Poll rank straight off the scoreboard (college football). ESPN sends 99
    // for "unranked", so that becomes null and everything downstream can just
    // test truthiness. The pro leagues never send this, so it stays null there.
    rank: (() => { const r = Number(c?.curatedRank?.current); return r >= 1 && r <= 25 ? r : null; })(),
    record: overallRecord(c), // v305: "5-1" for the game screen header
    // v205: ESPN's college scoreboard stamps a conferenceId on each team. It is
    // the cheapest tier source (no extra fetch); the standings map is the
    // fallback when it is absent. Pro feeds never send it — stays null there.
    conf: t.conferenceId != null ? String(t.conferenceId) : null,
  };
}
// TV listing off the scoreboard event — geoBroadcasts (national/local networks)
// first, falling back to the older broadcasts[].names shape. De-duped, in order.
function tvFor(comp) {
  const names = [];
  (comp.geoBroadcasts || []).forEach((b) => { const n = b.media?.shortName || b.media?.callLetters; if (n) names.push(n); });
  // A team's own feed names the channel under `media` here too.
  if (!names.length) (comp.broadcasts || []).forEach((b) => (b.names || [b.media?.shortName]).forEach((n) => n && names.push(n)));
  return [...new Set(names)].join(', ');
}
function normEvent(ev) {
  const comp = ev.competitions?.[0] || {};
  const cs = comp.competitors || [];
  const home = cs.find((c) => c.homeAway === 'home') || cs[0] || {};
  const away = cs.find((c) => c.homeAway === 'away') || cs[1] || {};
  const st = ev.status?.type || comp.status?.type || {};
  return {
    id: ev.id,
    date: ev.date,
    state: st.state, // 'pre' | 'in' | 'post'
    season: Number(ev.season?.year) || null,
    seasonType: Number(ev.season?.type ?? comp.season?.type) || null, // 1 pre, 2 regular, 3 post
    statusText: st.shortDetail || st.detail || st.description,
    situation: comp.situation || null,
    neutralSite: comp.neutralSite === true,
    ...globalThis.SportsHubCBB.metadata(ev),
    home: teamObj(home),
    away: teamObj(away),
    tv: tvFor(comp),
    odds: comp.odds?.[0] || null,
  };
}
function getStat(stats, names) {
  for (const n of names) {
    const s = (stats || []).find((x) => x.name === n || x.type === n || x.abbreviation === n);
    if (s) return s.displayValue ?? s.value;
  }
  return null;
}
function normStandings(json) {
  const rows = [];
  const buildRow = (e, i, league, division) => {
    const t = e.team || {};
    const stats = e.stats || [];
    return {
      id: t.id != null ? String(t.id) : null, // v205: so a standings pull can map team → conference
      league: league || '', division: division || 'Standings', group: division || league || 'Standings',
      rank: getStat(stats, ['rank', 'playoffSeed']) ?? i + 1,
      team: t.displayName || t.name,
      logo: t.logos?.[0]?.href || t.logo || null,
      wins: Number(getStat(stats, ['wins'])) || 0,
      losses: Number(getStat(stats, ['losses'])) || 0,
      ties: Number(getStat(stats, ['ties'])) || 0,
      points: getStat(stats, ['points']),
      gp: getStat(stats, ['gamesPlayed']),
      pf: (v => isNaN(v) ? null : v)(Number(getStat(stats, ['pointsFor']))),
      pa: (v => isNaN(v) ? null : v)(Number(getStat(stats, ['pointsAgainst']))),
      diff: (v => isNaN(v) ? null : v)(Number(getStat(stats, ['pointDifferential', 'differential']))),
      seed: (v => isNaN(v) ? null : v)(Number(getStat(stats, ['playoffSeed']))),
      // "Clinched Division" or "Eliminated from Playoff Contention" once it is settled.
      settled: stats.find((x) => x.name === 'clincher')?.description || null,
    };
  };
  // Only emit rows from the deepest node that holds entries — when a league
  // node also carries its own aggregated standings, we want the division
  // children, not the lumped-together league list.
  const visit = (node, ancestors) => {
    const path = [...ancestors, node];
    const kids = node.children || [];
    if (kids.length) { kids.forEach((ch) => visit(ch, path)); return; }
    const entries = node.standings?.entries || node.entries;
    if (entries && entries.length) {
      const division = node.name || node.displayName || node.abbreviation || 'Standings';
      // Prefer a real league ancestor; otherwise infer it from the division
      // name (e.g. "American League East" -> "American League", "NFC East" -> "NFC").
      let league = path.length > 1 ? (path[0].name || path[0].displayName || '') : '';
      if (!league) { const m = division.match(/^(.*?)\s+(East|West|North|South|Central)$/i); league = m ? m[1] : division; }
      entries.forEach((e, i) => rows.push(buildRow(e, i, league, division)));
    }
  };
  (json.children || []).forEach((c) => visit(c, []));
  if (!rows.length && json.standings?.entries) json.standings.entries.forEach((e, i) => rows.push(buildRow(e, i, '', 'Standings')));
  return rows.filter((r) => r.team);
}

// --- data access ----------------------------------------------------------
// opts.allRanks skips the Top-25 gate. Exactly one caller wants that — grading
// (see gradePending). The filter decides what to SHOW and what to PICK; it must
// never decide what gets GRADED, or a pick could be quietly orphaned by a poll
// that moved after it was made.
async function getGames(sport, dateStr, opts = {}) {
  const cfg = LEAGUES[sport];
  const raw = (await scoreboard(sport, dateStr, {}, opts.fresh))?.games || [];
  // Filter BEFORE tracking lines: a college Saturday puts ~70 FBS games on the
  // board and only the ranked ones are ever shown, so tracking the rest would
  // just bloat the day's localStorage key for games nothing can open.
  const games = !opts.allRanks && sport === 'cbb' ? globalThis.SportsHubCBB.select(raw) : cfg.top25 && !opts.allRanks ? await onlyRanked(sport, raw) : raw;
  if (dateStr === ymd(sportsDate())) trackLines(sport, games); // today only
  return games;
}
// Raw scoreboard read, kept separate from getGames so the tab renderers can
// also see the payload's season/week metadata (which the game list drops).
// `fresh` waits for the refresh behind a saved copy, and takes the copy only if that
// fails. It is for work that is not on screen yet: grading, and the model board,
// which also records picks.
async function scoreboard(sport, dateStr, params = {}, fresh = false) {
  const cfg = LEAGUES[sport];
  const extra = Object.entries(params).filter(([, v]) => v != null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  const parts = [cfg.sbQuery, dateStr ? `dates=${dateStr}` : '', ...extra].filter(Boolean);
  const url = `${SITE}/${cfg.espnPath}/scoreboard${parts.length ? `?${parts.join('&')}` : ''}`;
  let json = await fetchJSON(url);
  if (fresh && json.__stale && inFlight.has(url)) json = await inFlight.get(url).catch(() => json);
  const games = (json.events || []).map(normEvent);
  // Retain disk provenance for score displays without serializing it into saved games.
  if (json.__stale) for (const g of games) Object.defineProperty(g, '__stale', { value: true });
  return { json, games };
}

// 🗓️ NFL and CFB are WEEKLY sports (v214). Asking ESPN for a single DATE
// returns that date's games — which on a Tuesday or a Wednesday is nothing at
// all, so the AI Picks board sat empty for most of the week on the two leagues
// whose slate the owner most wants to read ahead of. The bare scoreboard call
// (no `dates=`) returns the CURRENT WEEK's full slate; that is what the NFL and
// CFB tabs have used since v145/v161, and this is the same read.
const WEEK_SPORTS = new Set(['nfl', 'cfb']);
// The phase/week label off the scoreboard payload, in the same shape the NFL
// tab derives it. Returned beside the games because getGames drops the json.
function weekLabelOf(json, games) {
  const stype = Number(json?.season?.type ?? json?.leagues?.[0]?.season?.type)
    || (games || []).find((g) => g.seasonType)?.seasonType || null;
  const wk = json?.week?.number ?? null;
  if (stype === 3) return 'Playoffs';
  if (stype === 1) return `Preseason${wk ? ` · Week ${wk}` : ''}`;
  return wk ? `Week ${wk}` : 'This week';
}
// ESPN's dateless scoreboard can stay on a fully finished football week until
// the next league day. Advance one numbered regular-season week so a Tuesday
// visit can snapshot the upcoming slate instead of showing only last weekend.
function nextWeekRequest(json, games) {
  if (!games?.length || games.some((g) => gameState(g) !== 'final')) return null;
  const stype = Number(json?.season?.type ?? json?.leagues?.[0]?.season?.type);
  const week = Number(json?.week?.number);
  const year = Number(json?.season?.year ?? json?.leagues?.[0]?.season?.year);
  if (![1, 2].includes(stype) || !Number.isFinite(week) || !Number.isFinite(year)) return null;
  return { week: week + 1, seasontype: stype, dates: year };
}
async function weekSlate(sport, fresh = false) {
  let { json, games: raw } = await scoreboard(sport, null, {}, fresh);
  const next = nextWeekRequest(json, raw);
  if (next) {
    const advanced = await scoreboard(sport, null, next, fresh).catch(() => null);
    // Only move forward when ESPN actually returned a future/open slate. At
    // the end of a phase, an empty response must not erase the finished week.
    if (advanced?.games?.some((g) => gameState(g) !== 'final')) {
      json = advanced.json; raw = advanced.games;
    }
  }
  // Same Top-25 gate getGames applies — it must not be skipped just because
  // the slate arrived by a different door, or CFB would show all 70 games.
  const games = LEAGUES[sport]?.top25 ? await onlyRanked(sport, raw) : raw;
  // getGames tracks lines only when it was asked for TODAY; a week fetch is
  // dateless, so do it here for the games in the week that are actually
  // today's — otherwise the device line-movement history stops building on
  // exactly the two sports whose lines move most.
  const today = ymd(sportsDate());
  trackLines(sport, games.filter((g) => slateDateFor(g) === today));
  return { games, label: weekLabelOf(json, games) };
}

// --- college football: the Top 25 gate ------------------------------------
// CFB is ranked-teams-only in this app (see LEAGUES.cfb). Ranks come from two
// places: the scoreboard's own curatedRank (free, already fetched, and what
// ESPN shows on its own scoreboard) and — as a backfill — the rankings feed,
// which also powers the poll table on the CFB tab. Either source alone is
// enough, so a failure of one never empties the slate.
async function cfbRankings() {
  const json = await fetchJSON(`${SITE}/football/college-football/rankings`, 30 * 60000).catch(() => null);
  const polls = (json?.rankings || []).filter((r) => (r.ranks || []).length);
  if (!polls.length) return null;
  // The CFP committee rankings are the real bracket once they start (~Nov);
  // before that the AP poll is the standard read.
  const pick = (re) => polls.find((p) => re.test(`${p.name || ''} ${p.shortName || ''}`));
  const poll = pick(/college football playoff|^cfp\b/i) || pick(/\bAP\b|associated press/i) || polls[0];
  const byId = new Map(), byName = new Map();
  const entries = (poll.ranks || []).map((r) => {
    const t = r.team || {};
    const name = t.location && t.name ? `${t.location} ${t.name}` : (t.displayName || t.location || t.nickname || '');
    if (t.id != null) byId.set(String(t.id), r.current);
    if (name) byName.set(name.toLowerCase(), r.current);
    return {
      rank: r.current, prev: r.previous ?? null, points: r.points ?? null, votes: r.firstPlaceVotes ?? null,
      id: t.id != null ? String(t.id) : null, name, abbr: t.abbreviation || null,
      logo: t.logos?.[0]?.href || t.logo || null, record: r.recordSummary || r.record?.summary || '',
    };
  }).filter((e) => e.rank);
  return {
    poll: poll.name || poll.shortName || 'Top 25',
    asOf: json?.rankings?.[0]?.occurrence?.displayValue || json?.season?.year || '',
    entries, byId, byName,
    others: (poll.others || []).map((o) => o.team?.displayName).filter(Boolean),
  };
}
// Keep only games with a ranked team, and stamp the rank on both sides so the
// cards and the tab can label them (#3 Ohio State) even when the scoreboard's
// curatedRank is missing for one team.
async function onlyRanked(sport, games) {
  const rk = await cfbRankings().catch(() => null);
  const rankOf = (t) => {
    const rank = t.rank ?? (rk && t.id != null ? rk.byId.get(String(t.id)) : null)
      ?? (rk && t.name ? rk.byName.get(t.name.toLowerCase()) : null) ?? null;
    if (sport !== 'cfb') return rank;
    const n = Number(rank);
    return Number.isInteger(n) && n >= 1 && n <= 25 ? n : null;
  };
  const out = [];
  games.forEach((g) => {
    const hr = rankOf(g.home), ar = rankOf(g.away);
    if (!hr && !ar) return;
    g.home.rank = hr || null;
    g.away.rank = ar || null;
    out.push(g);
  });
  // Best game first: two ranked teams beat one, and lower ranks beat higher.
  return out.sort((a, b) => rankScore(a) - rankScore(b));
}
const rankScore = (g) => (g.home.rank && g.away.rank ? 0 : 100) + Math.min(g.home.rank || 99, g.away.rank || 99);

// Device-local line tracking: remember the first line this device saw for each
// game today (opener proxy) + the latest, so the Game Report can show movement
// even when the backend tracker is unreachable. One key per sports-day.
const MOVE_FIELDS = ['hML', 'aML', 'ou', 'sp', 'dML', 'details'];
// Two snapshots differ only where BOTH carry the field. A value appearing for
// the first time (a v166 record has no `sp`, a v167 one does) is the app
// learning something, not the line moving.
const snapsDiffer = (a, b) => MOVE_FIELDS.some((k) => a?.[k] != null && b?.[k] != null && a[k] !== b[k]);
// How many observed line changes to keep per game. The app only samples while
// it's open, so this is a record of what YOU saw move, not a continuous feed —
// which is exactly how it's labelled wherever it's shown.
const HIST_MAX = 40;
function trackLines(sport, games) {
  try {
    const key = `sportshub:lines:${ymd(sportsDate())}`;
    const all = JSON.parse(localStorage.getItem(key) || '{}');
    let changed = false;
    games.forEach((g) => {
      // PRE-GAME ONLY. Once a game starts, books post live in-game prices that
      // swing with the score — that's the game happening, not money moving on
      // it, and appending those would drown the pre-game read this card exists
      // to show. Recording simply stops at first pitch; what was already
      // stored stays put, so the pre-game history is still there to look at
      // during and after the game.
      // Nor from a saved copy: its older line would read as a move there and back.
      if (gameState(g) !== 'scheduled' || g.__stale) return;
      const info = normOdds(g.odds, g.home.name, g.away.name, g.home.abbr, g.away.abbr);
      if (!info) return;
      // dML/fh: on MLB, ESPN's scoreboard carries NO raw moneylines — the
      // price exists only inside the details string ("BOS -141"). normOdds
      // already digs it out, so store it, or the move counter is blind on the
      // entire sport (which is exactly what shipped in v167).
      const snap = { t: Date.now(), hML: info.hML ?? null, aML: info.aML ?? null,
                     ou: info.ou ?? null, sp: info.spread ?? null, details: info.details ?? null,
                     dML: info.dML ?? null, fh: info.favHome ?? null };
      const k = `${sport}:${g.id}`;
      // hist (v167) keeps every observed CHANGE, not just first + last, so the
      // app can count how many times a line moved and in which direction.
      // Bounded at HIST_MAX; first/last are still written for lineMoves.
      if (!all[k]) { all[k] = { first: snap, hist: [snap] }; changed = true; return; }
      const rec = all[k];
      const last = rec.last || rec.first;
      if (MOVE_FIELDS.some((f) => last[f] !== snap[f])) {
        rec.last = snap;
        // Seed from first+last for records written before hist existed, so the
        // move already on file isn't lost when the next one arrives.
        const seed = rec.hist || (rec.first && snapsDiffer(rec.first, last) ? [rec.first, last] : [rec.first || last]);
        rec.hist = [...seed, snap].slice(-HIST_MAX);
        changed = true;
      }
    });
    if (changed) {
      localStorage.setItem(key, JSON.stringify(all));
      Object.keys(localStorage).forEach((k) => { if (k.startsWith('sportshub:lines:') && k !== key) localStorage.removeItem(k); });
    }
  } catch (_) {}
}

// This device's stored line record for one game. Three readers wanted it and
// each carried its own copy of the key and the JSON.parse (lineMoves,
// moveHistory, and now pregameOdds) — one door instead, per the v177 rule.
function lineRec(sport, g) {
  try {
    return JSON.parse(localStorage.getItem(`sportshub:lines:${ymd(sportsDate())}`) || '{}')[`${sport}:${g?.id}`] || null;
  } catch (_) { return null; }
}

// 🚨 ESPN's scoreboard STOPS carrying the pregame line the moment a game kicks
// off. `odds` goes null, so the card that read "SEA -3.5 · O/U 43.5" all week
// blanks to "no line posted / no total posted" at exactly the moment the owner
// is watching the game and wants to check the model against the number it was
// priced at.
//
// Nothing needs fetching. trackLines has been snapshotting every line this
// device saw while a game was still SCHEDULED since v88 — the numbers were
// already on the phone, sitting in the same key the 🔪 Sharp Action move
// counter reads. The read just had to look.
//
// ⚠️ The LAST pregame snapshot, not the first: it is the closest thing this
// device has to a CLOSING line, and the closing number is what "the pregame
// line" means. `first` is the fallback for a game the app only ever saw once.
//
// ⚠️ Returns null for a SCHEDULED game, deliberately — before kickoff the live
// feed is the truth and a stored copy could only ever be staler.
function pregameOdds(sport, g) {
  if (!g || gameState(g) === 'scheduled') return null;
  const rec = lineRec(sport, g);
  const s = rec?.last || rec?.first;
  if (!s) return null;
  // favName is not stored (it is a team NAME, and the snapshot keeps sides as
  // a boolean), so rebuild it from the game object the caller already has.
  const favName = s.fh == null ? null : (s.fh ? g.home?.name : g.away?.name);
  return { details: s.details ?? null, ou: s.ou ?? null, hML: s.hML ?? null, aML: s.aML ?? null,
    dML: s.dML ?? null, spread: s.sp ?? null, favHome: s.fh ?? null, favName,
    provider: null, at: s.t || null };
}

// The odds a card should SHOW: the live feed while a game is scheduled, this
// device's own pregame snapshot once it has started.
//
// ⚠️ The pregame numbers REPLACE the live ones wholesale rather than filling
// gaps in them, and that is the point rather than a shortcut. A book's in-game
// price tracks the score — the v169 rule, that is the game happening, not
// money moving on it — so pricing a pregame model read against it would be
// comparing the model to a number that already knows what the model didn't.
// Merging the two would also produce a row labelled "pregame" carrying a live
// number, which is the kind of half-true display this file keeps having to fix.
// If the snapshot never captured a total, the row still says "no total posted",
// because that is true OF THE PREGAME MARKET.
//
// 🚨 DISPLAY ONLY. The restored line never reaches the record: buildBoard keeps
// `info`/`gap`/`tier`/`ats`/`tot` on the live feed, which is what commitRow
// reads. Letting it through would let a FINISHED game acquire a spread or
// totals pick it never had — a fresh prediction of a completed game, which is
// the v199 look-ahead rule exactly.
function shownOdds(sport, g, live) {
  if (globalThis.SportsHubForecastLock.eligible(g)) return { info:live, pregame:false, at:null };
  const saved = globalThis.SportsHubForecastLock.read(sport,g);
  // No in-game odds may replace missing pregame values.
  return {info:saved?.odds || null,pregame:true,at:saved?.at || null};
}

const lineAtLabel = (t) => {
  if (!t) return '';
  try { return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (_) { return ''; }
};
async function getStandings(sport, season) {
  const path = LEAGUES[sport].espnPath;
  // level=3 asks ESPN to nest by division (MLB East/Central/West, NFL
  // divisions). Fall back to the default grouping if that comes back empty.
  // Optional season (e.g. 2025) fetches a past season's final standings —
  // the NFL Power Board's offseason fallback.
  const sq = season ? `&season=${season}` : '';
  let rows = [];
  try { rows = normStandings(await fetchJSON(`${CORE}/${path}/standings?level=3${sq}`, 5 * 60000)); } catch (_) {}
  if (!rows.length) { try { rows = normStandings(await fetchJSON(`${CORE}/${path}/standings${season ? `?season=${season}` : ''}`, 5 * 60000)); } catch (_) {} }
  return rows;
}

// --- team standings + playoff outlook (Eagles / Red Sox tabs) -------------
const SEASON_GAMES = { nfl: 17, mlb: 162, nba: 82 };
const WILD_CARDS = { nfl: 3, mlb: 3, nba: 6 };
// The NFL still has ties. A record that drops one is wrong twice: 8-5-1 is .607, 8-5 would be .615.
const gamesOf = (r) => (r.wins || 0) + (r.losses || 0) + (r.ties || 0);
const pctOf = (r) => { const g = gamesOf(r); return g ? (r.wins + (r.ties || 0) / 2) / g : 0; };
const recordText = (r) => `${r.wins || 0}-${r.losses || 0}${r.ties ? `-${r.ties}` : ''}`;
// The W, L and PCT cells of a standings table. T joins them only when a listed team has one.
const recordCells = (r, ties) => [r.wins, r.losses, ...(ties ? [r.ties || 0] : []), pctOf(r).toFixed(3).replace(/^0/, '')]
  .map((v) => `<td class="num">${v}</td>`).join('');
const recordHeads = (ties) => ['W', 'L', ...(ties ? ['T'] : []), 'PCT'].map((v) => `<th class="num">${v}</th>`).join('');
// W, L or T for a team's finished game. ESPN flags no winner on a tie.
function gameResult(me, opp) {
  if (me?.winner === true || opp?.winner === true) return me?.winner === true ? 'W' : 'L';
  const [a, b] = [me, opp].map((c) => Number(c?.score?.value ?? c?.score ?? NaN));
  return a === b ? 'T' : a > b ? 'W' : 'L';
}
const recordOf = (results) => {
  const n = (x) => results.filter((r) => r === x).length;
  return { wins: n('W'), losses: n('L'), ties: n('T') };
};
const trendPills = (results) => results.map((r) => `<span class="pill ${r.toLowerCase()}">${r}</span>`).join('');
// Games a team (b) trails another (a); positive when a is ahead.
const gamesBack = (a, b) => (((a.wins - b.wins) + (b.losses - a.losses)) / 2);
const sameTeam = (n, target) => {
  n = (n || '').toLowerCase(); target = (target || '').toLowerCase();
  return !!n && !!target && (n === target || n.includes(target) || target.includes(n));
};

// Pace + standings based playoff picture (NOT official odds — labeled as such).
function playoffOutlook(rows, teamName, sport) {
  const me = rows.find((r) => sameTeam(r.team, teamName));
  if (!me) return null;
  const conf = me.league || me.division;
  const confRows = rows.filter((r) => (r.league || r.division) === conf);
  const byDiv = {};
  confRows.forEach((r) => (byDiv[r.division] = byDiv[r.division] || []).push(r));
  Object.values(byDiv).forEach((arr) => arr.sort((a, b) => pctOf(b) - pctOf(a)));
  const leaders = Object.values(byDiv).map((a) => a[0]).sort((a, b) => pctOf(b) - pctOf(a));
  const divLeader = (byDiv[me.division] || [])[0];
  const isLeader = divLeader === me;
  const wildPool = confRows.filter((r) => (byDiv[r.division] || [])[0] !== r).sort((a, b) => pctOf(b) - pctOf(a));
  const wc = WILD_CARDS[sport] ?? 3;
  const gp = gamesOf(me);
  const total = SEASON_GAMES[sport] || gp || 1;
  const projW = Math.round(me.wins + pctOf(me) * Math.max(0, total - gp));
  const projL = Math.max(0, total - projW - me.ties);
  const pace = `${recordText({ wins: projW, losses: projL, ties: me.ties })} pace`;
  const divGB = divLeader ? gamesBack(divLeader, me) : 0;
  let madeIt, status, detail;
  if (isLeader) {
    madeIt = true;
    status = `Leads the ${me.division}`;
    detail = `${sport === 'nfl' ? `Projected #${leaders.indexOf(me) + 1} seed` : 'On track to win the division'} · ${pace}`;
  } else {
    const wcRank = wildPool.indexOf(me) + 1;
    madeIt = wcRank > 0 && wcRank <= wc;
    if (madeIt) {
      const firstOut = wildPool[wc];
      const ga = firstOut ? gamesBack(me, firstOut) : null;
      status = `In the field — Wild Card #${wcRank}`;
      detail = `${ga != null ? `${ga.toFixed(1)} games ahead of the cut` : 'Holding a wild-card spot'} · ${pace}`;
    } else {
      const cut = wildPool[wc - 1];
      const gb = cut ? gamesBack(cut, me) : null;
      status = 'Outside the playoff field';
      detail = `${gb != null ? `${gb.toFixed(1)} back of the last wild card · ` : ''}${pace}`;
    }
  }
  // No estimate beats a settled answer.
  if (me.settled) { madeIt = !/eliminated/i.test(me.settled); status = me.settled; detail = pace; }
  return { madeIt, settled: !!me.settled, isLeader, status, detail, projW, projL, divGB, division: me.division, wildPool, wc };
}

async function renderStandingsBlock(sport, teamName, standSel, poSel) {
  const standEl = $(standSel), poEl = $(poSel);
  const rows = await getStandings(sport).catch(() => []);
  if (!rows.length) {
    if (standEl) standEl.innerHTML = '<div class="empty">Standings unavailable right now.</div>';
    if (poEl) poEl.innerHTML = '<div class="empty">Playoff outlook appears once standings load.</div>';
    return;
  }
  const me = rows.find((r) => sameTeam(r.team, teamName));
  const div = me?.division || rows[0].division;
  const divRows = rows.filter((r) => r.division === div).sort((a, b) => pctOf(b) - pctOf(a));
  const leader = divRows[0];
  if (standEl) {
    const ties = divRows.some((r) => r.ties);
    const body = divRows.map((r) => {
      const gb = gamesBack(leader, r);
      const logo = r.logo ? `<img class="tlogo" src="${esc(r.logo)}" alt="" onerror="this.style.display='none'">` : '';
      return `<tr class="${sameTeam(r.team, teamName) ? 'fav' : ''}"><td>${logo}${esc(r.team)}</td>${recordCells(r, ties)}<td class="num">${gb <= 0 ? '—' : gb.toFixed(1)}</td></tr>`;
    }).join('');
    standEl.innerHTML = `<div class="standings-group">${esc(div)}</div><table><tr><th>Team</th>${recordHeads(ties)}<th class="num">GB</th></tr>${body}</table>`;
  }
  if (poEl) {
    const o = playoffOutlook(rows, teamName, sport);
    if (!o) { poEl.innerHTML = '<div class="empty">Playoff outlook unavailable.</div>'; return; }
    let html = `<div class="po-card ${o.madeIt ? 'in' : 'out'}"><div class="po-status">${o.madeIt ? '✅' : '⚠️'} ${esc(o.status)}</div><div class="po-detail">${esc(o.detail)}</div><div class="po-note">${o.settled ? 'From ESPN’s standings. The pace is an estimate.' : 'Pace-based estimate from current standings — not official playoff odds.'}</div></div>`;
    // Wild-card race — shown when the team's path runs through the wild card
    // (i.e. they're not their division's leader). Dashed line marks the cut.
    if (!o.isLeader && (o.wildPool || []).length) {
      const cut = o.wildPool[o.wc - 1];
      const shown = o.wildPool.slice(0, Math.max(o.wc + 3, 6));
      const ties = shown.some((r) => r.ties);
      const wcBody = shown.map((r, i) => {
        const wgb = cut ? gamesBack(cut, r) : 0;
        const gbTxt = r === cut ? '—' : (wgb < 0 ? '+' + (-wgb).toFixed(1) : wgb.toFixed(1));
        const logo = r.logo ? `<img class="tlogo" src="${esc(r.logo)}" alt="" onerror="this.style.display='none'">` : '';
        const tag = i < o.wc ? ` <span class="wc-in">WC${i + 1}</span>` : '';
        return `<tr class="${sameTeam(r.team, teamName) ? 'fav' : ''}${i === o.wc ? ' wc-cut' : ''}"><td>${logo}${esc(r.team)}${tag}</td>${recordCells(r, ties)}<td class="num">${gbTxt}</td></tr>`;
      }).join('');
      html += `<div class="standings-group wc">Wild Card race</div><table><tr><th>Team</th>${recordHeads(ties)}<th class="num">WCGB</th></tr>${wcBody}</table><div class="po-note">Dashed line = the cut (top ${o.wc} make it). WCGB is vs the last wild-card spot.</div>`;
    }
    poEl.innerHTML = html;
  }
}

// --- game helpers ---------------------------------------------------------
const gameState = (g) => (g.state === 'in' ? 'live' : g.state === 'post' ? 'final' : 'scheduled');
// Scan order within a league: live first, then upcoming, then finished last.
const STATE_ORDER = { live: 0, scheduled: 1, final: 2 };
const byStatus = (s) => (a, b) => {
  const d = STATE_ORDER[gameState(a)] - STATE_ORDER[gameState(b)];
  return d || ((isFav(s, b) ? 1 : 0) - (isFav(s, a) ? 1 : 0));
};
function winnerName(g) {
  if (gameState(g) !== 'final') return null;
  // ESPN's winner flag first — the surest signal, then fall back to the score.
  if (g.home.winner && !g.away.winner) return g.home.name;
  if (g.away.winner && !g.home.winner) return g.away.name;
  if (g.home.score == null || g.away.score == null) return null;
  if (g.home.score === g.away.score) return 'TIE';
  return g.home.score > g.away.score ? g.home.name : g.away.name;
}
const favSet = (sport) => (LEAGUES[sport].fav || []).map((t) => t.toLowerCase());
const isFav = (sport, g) =>
  favSet(sport).includes((g.home.name || '').toLowerCase()) || favSet(sport).includes((g.away.name || '').toLowerCase());

// Poll rank chip (college football only — the pro leagues never send a rank).
const rankHTML = (team) => (team.rank ? `<span class="rank-badge">#${team.rank}</span>` : '');
function logoHTML(team) {
  if (team.logo) return `<img class="logo" src="${esc(team.logo)}" alt="" onerror="this.style.display='none'"/>`;
  const initials = (team.abbr || (team.name || '?').split(' ').pop()).slice(0, 3).toUpperCase();
  return `<span class="logo placeholder">${esc(initials)}</span>`;
}

// interactive:false renders a view-only card (no tap-to-open) that shows the
// TV channel instead of the "tap for live stats" hint — used on the Home slate.
function gameCard(sport, g, opts = {}) {
  const interactive = opts.interactive !== false;
  const st = gameState(g);
  const cfg = LEAGUES[sport];
  const win = winnerName(g);
  const card = el('div', 'game-card' + (isFav(sport, g) ? ' fav' : '') + (interactive ? '' : ' no-tap'));
  const label = st === 'live' ? (g.statusText || 'LIVE') : st === 'final' ? 'FINAL' : scheduledLabel(g);
  const cls = st === 'live' ? 'status live' : st === 'final' ? 'status final' : 'status';
  const row = (team) => {
    const w = win && win !== 'TIE' && win === team.name;
    const score = st === 'scheduled' ? '–' : (team.score != null ? team.score : '–');
    return `<div class="team-row ${w ? 'winner' : ''}">
      <span class="team">${logoHTML(team)}${rankHTML(team)}${esc(team.name || 'TBD')}</span>
      <span class="score">${score}</span></div>`;
  };
  const tapHint = interactive ? '<div class="tap-hint">tap for game report →</div>' : '';
  // opts.odds (Home slate): show the pregame betting line right on the card.
  // AI Picks cards skip it — they carry their own richer odds block.
  let oddsLine = '';
  if (opts.odds) {
    const info = shownOdds(sport, g, normOdds(g.odds, g.home.name, g.away.name, g.home.abbr, g.away.abbr)).info;
    const ml = (v) => (Number(v) > 0 ? `+${v}` : `${v}`);
    let line = info?.details;
    if (!line && info && (info.hML != null || info.aML != null)) {
      line = [info.aML != null ? `${g.away.abbr || 'Away'} ${ml(info.aML)}` : '',
              info.hML != null ? `${g.home.abbr || 'Home'} ${ml(info.hML)}` : ''].filter(Boolean).join(' / ');
    }
    const bits = [line, info?.ou != null ? `O/U ${info.ou}` : ''].filter(Boolean).join(' · ');
    if (bits) oddsLine = `<div class="game-odds">📊 ${esc(bits)}</div>`;
  }
  card.innerHTML = `
    <div class="game-meta">
      <span class="game-league">${cfg.emoji} ${cfg.label}</span>
      <span class="${cls}">${label}</span>
    </div>${row(g.away)}${row(g.home)}
    ${g.tv ? `<div class="game-tv">📺 ${esc(g.tv)}</div>` : ''}${oddsLine}${tapHint}`;
  if (opts.compact !== false) {
    card.classList.add('slate-compact');
    const team = (t) => `<span class="slate-team">${logoHTML(t)}${rankHTML(t)}<b>${esc(t.abbr || t.name || 'TBD')}</b></span>`;
    const scores = st === 'scheduled' ? '' : `<strong class="slate-scores">${g.away.score ?? '–'}–${g.home.score ?? '–'}</strong>`;
    card.innerHTML = `<div class="slate-matchup"><span class="slate-teams">${team(g.away)}<span class="slate-at">at</span>${team(g.home)}</span>${scores}<span class="slate-chevron" aria-hidden="true">›</span></div>
      <div class="slate-time ${st === 'live' ? 'live' : ''}">${esc(label)}${g.tv ? ` · ${esc(g.tv)}` : ''}</div>${oddsLine}${tapHint}`;
    if (interactive && g.id) {
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `${g.away.name} at ${g.home.name}: open full game report`);
      card.onkeydown = (event) => {
        if (event.target !== card) return;
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); card.click(); }
      };
    }
  }
  // The id lets a later pass find its own card again — enrichSlate matches on
  // it rather than on position, so an async model read can't land on the
  // wrong game if the slate repainted while it waited.
  if (g.id) card.dataset.gid = g.id;
  bindLiveScore(card, sport, g);
  if (interactive && g.id) card.onclick = (event) => { if (!event.target.closest('details,button,a,input,select')) openGameDetail(sport, g.id, g); };
  if (['nfl','cfb'].includes(sport) && g.id) globalThis.SportsHubFootballDevelopment?.mountGame(card, g.id, sport);
  if (['nfl','cfb'].includes(sport) && interactive && g.id) {
    // Nested disclosures must remain native controls, not descendants of a button role.
    card.setAttribute('role', 'group'); card.removeAttribute('tabindex');
    card.querySelector('.tap-hint')?.remove();
    const reportButton = el('button', 'fc-report-link', '›');
    reportButton.type = 'button'; reportButton.onclick = () => openGameDetail(sport, g.id, g);
    reportButton.setAttribute('aria-label', `Full game report: ${g.away.name} at ${g.home.name}`);
    const chevron = card.querySelector('.slate-chevron');
    if (chevron) chevron.replaceWith(reportButton); else card.appendChild(reportButton);
  }
  return card;
}

// --- game detail modal ----------------------------------------------------
const modal = () => $('#game-modal');
function closeModal() { modal().classList.add('hidden'); activeGameDetail = null; ++detailToken; globalThis.SportsHubDesk?.reportClosed(); }
$('#modal-close').addEventListener('click', closeModal);
$('#modal-x').addEventListener('click', closeModal);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// News: in-app extractive summary popup (condenses the article text).
const stripHTML = (html) => { const d = document.createElement('div'); d.innerHTML = html || ''; return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
const SUM_STOP = new Set(('a an the and or but nor so yet of to in on at for with by from as is are was were be been being it its this that these those he she they them his her their our your my we you i not no do does did has have had will would can could should may might must about into over after before under out up down off than then also just more most some any all one two he\'s they\'re it\'s').split(' '));
const sumWords = (s) => (s.toLowerCase().match(/[a-z0-9']+/g) || []).filter((w) => w.length > 2 && !SUM_STOP.has(w));
// Extractive summary: rank sentences by keyword weight (term frequency across
// the article + headline overlap, length-normalized, mild lead boost), take the
// top `max`, then restore original order so it reads as prose — not just the lede.
function summarize(text, max = 4, title = '') {
  const t = stripHTML(text);
  if (!t) return '';
  let sents = (t.match(/[^.!?]+[.!?]+(?=\s|$)/g) || [t]).map((s) => s.trim()).filter((s) => s.length >= 40 && s.length <= 320);
  if (sents.length <= max) return sents.join(' ');
  const freq = {};
  sents.forEach((s) => sumWords(s).forEach((w) => { freq[w] = (freq[w] || 0) + 1; }));
  const maxF = Math.max(1, ...Object.values(freq));
  const titleWords = new Set(sumWords(title));
  const scored = sents.map((s, i) => {
    const ws = sumWords(s);
    if (!ws.length) return { i, s, score: 0 };
    let score = ws.reduce((a, w) => a + (freq[w] || 0) / maxF, 0) / Math.sqrt(ws.length);
    score *= 1 + 0.15 * ws.filter((w) => titleWords.has(w)).length; // reward on-topic sentences
    if (i === 0) score *= 1.25; else if (i === 1) score *= 1.1;     // the lede usually matters
    return { i, s, score };
  });
  return scored.slice().sort((a, b) => b.score - a.score).slice(0, max).sort((a, b) => a.i - b.i)
    .map((x) => x.s.replace(/^[\s\-–—:]+/, '')).join(' '); // drop leading dateline dashes
}
async function openNewsSummary(a, backFn) {
  if (!a) return;
  modal().classList.remove('hidden');
  const img = a.images?.[0]?.url;
  const when = a.published ? new Date(a.published).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' }) : '';
  const by = a.byline || '';
  const href = a.links?.web?.href || a.links?.mobile?.href || '#';
  $('#modal-body').innerHTML = `${backFn ? '<button class="md-back" id="md-back">‹ Back</button>' : ''}
    ${img ? `<img class="news-hero" src="${esc(img)}" onerror="this.style.display='none'">` : ''}
    <h2 class="news-title">${esc(a.headline || '')}</h2>
    <div class="news-by">${esc([by, when].filter(Boolean).join(' · '))}</div>
    <div class="md-section-title">Summary</div>
    <div class="news-summary" id="news-sum">${esc(a.description || 'Summarizing…')}</div>
    <a class="fan-btn" href="${esc(href)}" target="_blank" rel="noopener" style="display:inline-block;margin-top:14px;text-decoration:none">Read full article ↗</a>
    <div class="ai-why" style="margin-top:8px;opacity:.7">Auto-condensed from the article text.</div>`;
  if (backFn) { const bb = document.getElementById('md-back'); if (bb) bb.onclick = backFn; }
  const apiHref = a.links?.api?.self?.href || a.links?.api?.news?.href;
  if (apiHref) {
    const d = await fetchJSON(apiHref.replace(/^http:/, 'https:'), 6 * 3600000).catch(() => null);
    const story = d?.story || d?.headlines?.[0]?.story || d?.content || (d?.articles && d.articles[0]?.story);
    const sum = summarize(story, 4, a.headline);
    const elx = document.getElementById('news-sum');
    if (sum && elx) elx.textContent = sum;
  }
}

// Bumped on every modal open so a slow async section (the Game Report) can tell
// it's landing in a modal the user has since closed or replaced.
let detailToken = 0;
let activeGameDetail = null;
let detailRefreshPending = false;

async function refreshOpenGameDetail(updates = []) {
  const active = activeGameDetail;
  const host = $('#md-live-situation');
  if (!active || !host || modal().classList.contains('hidden') || document.hidden || detailRefreshPending) return;
  detailRefreshPending = true;
  try {
    const data = await fetchLive(`${SITE}/${LEAGUES[active.sport].espnPath}/summary?event=${active.id}`, 30000);
    // A slow response must never paint over a different game, player, or article.
    if (active !== activeGameDetail || active.token !== detailToken || host !== $('#md-live-situation') || modal().classList.contains('hidden') || document.hidden) return;
    const comp = data.header?.competitions?.[0] || data.competitions?.[0];
    if (!comp?.competitors?.length || !comp.status?.type) return;
    const body = $('#modal-body');
    for (const side of ['away', 'home']) {
      const team = comp.competitors.find(c => c.homeAway === side);
      const score = body.querySelector(`[data-detail-score="${side}"]`);
      if (team && score) score.textContent = team.score ?? '–';
    }
    const status = body.querySelector('.md-status');
    const st = comp.status.type;
    if (status) { status.textContent = st.detail || st.shortDetail || st.description || ''; status.classList.toggle('live', st.state === 'in'); }
    const heading = host.querySelector('.md-section-title');
    const open = heading ? heading.classList.contains('open') : true;
    // Keep this disclosure separate from the frozen odds/model report below it.
    const fallback = updates.find(x => x.sport === active.sport && String(x.g.id) === String(active.id))?.g;
    const html = st.state === 'in' ? (liveSituationHTML(active.sport, data, comp, null)
      || (fallback?.state === 'in' ? liveSituationHTML(active.sport, {}, {...comp, situation: null}, fallback) : '')) : '';
    const note = $('#md-live-note');
    // ESPN can omit situation between plays. Only a confirmed final clears it.
    // A scheduled game has no situation to wait for (v317: the note showed pregame).
    if (st.state === 'pre') { if (note) note.hidden = true; return; }
    // v331/v333: keep the player box score current once live or final — before
    // the no-situation early return, so a between-plays poll still updates it.
    const bx = $('#md-boxscore');
    if (bx && ['in', 'post'].includes(st.state)) {
      const bxHtml = boxScoreHTML(active.sport, data, comp.id || active.id, bx.querySelector('.bx-r.h:checked') ? 'h' : 'a');
      if (bx.dataset.boxHtml !== bxHtml && bxHtml) {
        const bxOpen = bx.querySelector('.md-section-title')?.classList.contains('open') ?? true;
        const openMore = bx.querySelector('.bx-pane .bx-more[open]') != null;
        bx.innerHTML = bxHtml; bx.dataset.boxHtml = bxHtml;
        if (openMore) bx.querySelectorAll('.bx-more').forEach((d) => { d.open = true; });
        makeAccordion(bx, '.md-section-title', SEC_OPEN_ALL);
        bx.querySelector('.md-section-title')?._accSet?.(bxOpen, false);
      }
    }
    if (!html && st.state !== 'post') {
      if (note) { note.hidden = false; note.textContent = host.innerHTML ? 'Last available play · waiting for a live situation update.' : 'Waiting for a live situation update.'; }
      return;
    }
    if (note) note.hidden = true;
    if (host.dataset.liveHtml !== html) {
      host.innerHTML = html; host.dataset.liveHtml = html;
      makeAccordion(host, '.md-section-title', SEC_OPEN_ALL);
      host.querySelector('.md-section-title')?._accSet?.(open, false);
    }
  } catch (_) {
    // A transient failure leaves the last successful score and situation in place.
  } finally { detailRefreshPending = false; }
}


async function openGameDetail(sport, id, g, focusSignals = false) {
  modal().classList.remove('hidden');
  $('#modal-body').innerHTML = '<div class="empty">Loading live stats…</div>';
  const token = ++detailToken;
  activeGameDetail = null;
  try {
    const path = LEAGUES[sport].espnPath;
    // v402: a stored copy of the game (Player props keeps one) can predate its teams. Read it again.
    if (g && globalThis.SportsHubKnownTeams?.both(g) === false) {
      const h = (await fetchLive(`${SITE}/${path}/summary?event=${id}`, 30000).catch(() => null))?.header;
      const now = h?.competitions?.[0] ? normEvent({ ...h, id, date: h.competitions[0].date || g.date }) : null;
      if (globalThis.SportsHubKnownTeams.both(now)) g = now;
    }
    // Preseason: the model's data is regular-season based (and starters sit),
    // so no AI pick, no model-vs-book grades, no model total — real odds and
    // market data still show. Mirrors the AI Picks tab sitting preseason out.
    const preseason = g?.seasonType === 1;
    // The Game Report needs the Render backend, which cold-starts in ~30-60s
    // after idling (fetchJSON gives it a 45s leash). Awaiting it here left the
    // whole modal stuck on "Loading live stats…" for up to 45s even though the
    // ESPN data was ready in a second — so it's kicked off now and injected
    // into its slot whenever it lands. Everything else is ESPN (9s cap).
    const reportP = g ? getBettingReport(sport) : null;
    // The pick now takes DK's sharp-money splits as an input, so the report is
    // peeked at (capped, see raceReport) before the model runs — otherwise the
    // modal would show a different confidence than the AI Picks tab for the
    // same game. It races the ESPN summary fetch, so it usually costs nothing.
    let [data, pred, hitters] = await Promise.all([
      fetchLive(`${SITE}/${path}/summary?event=${id}`, 30000),
      g && !preseason
        ? raceReport(reportP, SHARP_WAIT.modal)
            .then((r) => predictGame(sport, g, { splits: r ? splitsFor(r, g) : null }))
            .catch(() => null)
        : Promise.resolve(null),
      g && sport === 'mlb' ? Promise.all([topHitters(g.home.id), topHitters(g.away.id)]).catch(() => null) : Promise.resolve(null),
    ]);
    const summaryState = (data.header?.competitions?.[0] || data.competitions?.[0])?.status?.type?.state;
    if (g && ['in', 'post'].includes(summaryState) && g.state === 'pre') {
      g = { ...g, state:summaryState };
      pred = await restoreForecast(sport,g);
    }
    if (token !== detailToken) return;
    let extra = '';
    if (preseason) {
      extra += '<div class="md-section-title acc-open">🤖 AI Pick</div><div class="ai-why">Preseason — the model sits these out. Backups play most of the snaps, so results and totals aren\'t predictive.</div>';
    }
    if (g && sport === 'mlb') {
      extra += startersHTML(g) + (hitters ? hittersHTML(g, hitters[0], hitters[1]) : '');
    }
    // v331: NFL "Key Players" (nflKeyHTML) removed at Jack's request — the
    // player box score below (boxScoreHTML) covers every league instead.
    // v316: the signals section is one folded line until tapped — three
    // "not matched" cards plus a methodology note were most of the scroll.
    const signalSlot = ['nfl','cfb'].includes(sport) && signalsEnabled() ? '<details class="md-fold" id="md-signals-fold" data-acc-boundary><summary>Betting signals · checking…</summary><div id="md-signals" aria-live="polite"></div></details>' : '';
    const slot = g ? `<div id="md-report">${gameReportHTML(sport,g,pred,pred?.lockedOdds || shownOdds(sport,g,normOdds(g?.odds,g?.home?.name,g?.away?.name,g?.home?.abbr,g?.away?.abbr)).info,null,data)}</div>` : '';
    $('#modal-body').innerHTML = renderGameDetail(sport, data, pred, extra, g, slot, signalSlot);
    if (g) {
      const actions = el('div', 'desk-report-actions');
      actions.innerHTML = '<span>Keep this game on your radar</span>';
      globalThis.SportsHubDesk?.addWatchControl(actions,sport,g);
      if (['nfl','nba'].includes(sport)) {
        const lab = el('button','desk-report-lab');lab.type='button';lab.textContent='Matchup Lab →';
        lab.addEventListener('click',()=>globalThis.SportsHubDesk?.openLab(sport,g,lab));actions.appendChild(lab);
      }
      $('#modal-body').prepend(actions);
    }
    makeAccordion($('#modal-body'), '.md-section-title', SEC_OPEN_ALL);
    activeGameDetail = { sport, id, token };
    if (['nfl','cfb','nba','cbb'].includes(sport)) {
      globalThis.SportsHubSavedGameReport?.mount($('#md-saved-report'),sport,g,pred,g ? (pred?.lockedOdds || shownOdds(sport,g,normOdds(g?.odds,g?.home?.name,g?.away?.name,g?.home?.abbr,g?.away?.abbr)).info) : null);
      if (['nfl','cfb'].includes(sport)) globalThis.SportsHubFootballDevelopment?.mountGame($('#md-challenger'), id, sport);
    }
    if (g && ['nfl','nba'].includes(sport)) {
      const context = el('section'); context.setAttribute('data-acc-boundary','');
      const reportHost = $('#md-report');
      if (reportHost) reportHost.before(context); else $('#modal-body').appendChild(context);
      globalThis.SportsHubEvidence?.mountGame(context,sport,g);
    }
    if (g && ['nfl','cfb','nba','mlb'].includes(sport)) {
      const props=el('section','prop-game-report');props.setAttribute('data-acc-boundary','');
      // v316: props sit under the official saved-pick strip, so model → saved pick → props read in one run.
      const reportHost=$('#md-saved-report')||$('#md-report');if(reportHost)reportHost.after(props);else $('#modal-body').appendChild(props);
      globalThis.SportsHubProps?.mount(props,sport,g);
    }
    if (signalSlot) paintSignalDetail(id, token, focusSignals,'spread',null,sport);
    // v183: the game is on screen — now hold the model to what it just said.
    // Deliberately NOT awaited and deliberately not token-guarded: the pick was
    // computed and shown, so it counts whether or not the modal is still open
    // when the write lands. Every writer dedupes on the pick's own key, so the
    // tab and the modal can both see the same game without double-counting it.
    if (g && !preseason) recordFromModal(sport, g);
    if (reportP) {
      // Odds for the report: prefer the summary's pickcenter — the scoreboard
      // object often drops its odds once a game goes live, which blanked the
      // Book/Grade columns mid-game.
      const rawO = (data.pickcenter || []).find((x) => x.spread != null || x.details || x.homeTeamOdds) || (data.odds || [])[0] || g.odds;
      reportP.then((report) => {
        if (token !== detailToken) return; // modal moved on while we waited
        const host = document.getElementById('md-report');
        if (!host) return;
        // v316: a locked forecast keeps its locked odds here too — this late
        // repaint used to swap in the live/empty quote and blank the Book
        // column on an in-progress game the moment the splits feed answered.
        host.innerHTML = gameReportHTML(sport, g, pred, pred?.lockedOdds || shownOdds(sport, g, normOdds(rawO, g.home.name, g.away.name, g.home.abbr, g.away.abbr)).info, report, data);
        makeAccordion(host, '.md-section-title', SEC_OPEN_ALL);
      }).catch(() => {
        // Keep the saved model report visible when the optional betting feed fails.
      });
    }
  } catch (_) {
    if (token !== detailToken) return;
    $('#modal-body').innerHTML = '<div class="empty">Live stats aren’t available for this game right now.</div>' + (['nfl','cfb'].includes(sport) && signalsEnabled() ? '<div id="md-signals" data-acc-boundary aria-live="polite"></div>' : '');
    if (['nfl','cfb'].includes(sport) && signalsEnabled()) paintSignalDetail(id, token, focusSignals,'spread',null,sport);
  }
}

// Normalize a raw odds object (from summary.pickcenter or scoreboard) and
// figure out the market favorite by name.
function normOdds(o, homeName, awayName, homeAbbr, awayAbbr) {
  if (!o) return null;
  const [ml, sp, total] = globalThis.SportsHubSignalsCore.normalizeOdds(o, {home:{abbr:homeAbbr},away:{abbr:awayAbbr}});
  const hML = ml.home_price, aML = ml.away_price;
  const details = o.details ?? o.spread ?? null;
  let favName = o.homeTeamOdds?.favorite ? homeName : o.awayTeamOdds?.favorite ? awayName
    : (typeof hML === 'number' && typeof aML === 'number') ? (hML < aML ? homeName : awayName) : null;
  // Last resort: the details string names the favorite itself ("BOS -141").
  // MLB often ships nothing else — no raw moneylines and no favorite flag —
  // and without a favorite the de-vigged market probability, the edge sizing
  // that keys off it, and the sharp-money move counter all go dark.
  if (!favName && typeof details === 'string') {
    const fm = details.match(/([A-Za-z]{2,4})\s*-\d/);
    if (fm) {
      const ab = fm[1].toUpperCase();
      if (homeAbbr && ab === String(homeAbbr).toUpperCase()) favName = homeName;
      else if (awayAbbr && ab === String(awayAbbr).toUpperCase()) favName = awayName;
    }
  }
  // MLB scoreboards often carry NO raw moneylines — just the favorite string
  // ("SEA -231"). A 3+ digit number there is a moneyline (spreads are small),
  // so keep it as a fallback for implied-probability math.
  let dML = null;
  const dm = typeof details === 'string' ? details.match(/[+-]\d{3,4}\b/) : null;
  if (dm && Math.abs(Number(dm[0])) >= 100) dML = Number(dm[0]);
  // Numeric spread, always oriented to HOME (negative = home favored by that
  // many). ESPN's own `spread` field is already home-oriented when it's a
  // number; otherwise it's parsed out of the details string and flipped to
  // home terms by matching the abbreviation. Moneylines are excluded by the
  // magnitude test — no team is ever a 100-point favorite, and MLB's details
  // string ("SEA -231") is a moneyline, not a spread.
  let spread = null;
  const rawSp = AI_MATH.number(o.spread);
  if (rawSp != null && Math.abs(rawSp) < 100) spread = rawSp;
  if (typeof details === 'string' && /^(pk|pick['’]?em|even)$/i.test(details.trim())) spread = 0;
  if (spread == null && typeof details === 'string') {
    const sm = details.match(/([A-Za-z]{2,4})\s*(-\d+(?:\.\d+)?)/);
    if (sm && Math.abs(Number(sm[2])) < 100) {
      const ab = sm[1].toUpperCase(), v = Number(sm[2]);
      // v is the FAVORITE's spread (negative). Home-orient it.
      if (homeAbbr && ab === String(homeAbbr).toUpperCase()) spread = v;
      else if (awayAbbr && ab === String(awayAbbr).toUpperCase()) spread = -v;
      else if (favName) spread = favName === homeName ? v : -v;
    }
  }
  const has = (details != null || o.overUnder != null || o.total != null || hML != null || aML != null);
  return has ? { details, ou: total.line, hML, aML, dML, spread: sp.line,
    hSpreadPrice: sp.home_price,
    aSpreadPrice: sp.away_price,
    overPrice: total.over_price, underPrice: total.under_price,
    favHome: favName ? favName === homeName : null, favName, provider: o.provider?.name || null } : null;
}
const impliedP = (ml) => AI_MATH.implied(ml);
// No-vig probability requires TWO real quotes. A lone favorite quote cannot
// supply the missing side or safely stand in for a no-vig market.
function marketHomeProb(info) {
  return AI_MATH.noVigHome(info);
}
// Implied home prob from a single line snapshot (movement records) — raw ML
// first, else the favorite string matched to a side by abbreviation.
function snapHomeProb(snap, g) {
  if (snap?.hML != null) return impliedP(snap.hML);
  const m = typeof snap?.details === 'string' ? snap.details.match(/([A-Z]{2,4})\s*([+-]\d{3,4})\b/) : null;
  if (!m || Math.abs(Number(m[2])) < 100) return null;
  const p = impliedP(Number(m[2]));
  if (p == null) return null;
  if ((g.home.abbr || '').toUpperCase() === m[1]) return p;
  if ((g.away.abbr || '').toUpperCase() === m[1]) return 1 - p;
  return null;
}
// Model-vs-market gap in probability points on the MODEL'S pick side
// (+13 = model likes its pick 13 points more than the book does).
function marketGap(pred, info) {
  const mkt = marketHomeProb(info);
  if (!pred || mkt == null || pred.probHome == null) return null;
  const pickProb = pred.homePick ? pred.probHome : 1 - pred.probHome;
  const mktPick = pred.homePick ? mkt : 1 - mkt;
  return Math.round((pickProb - mktPick) * 100);
}
// Fair American moneyline for a win probability (the model's "price").
const fairML = (p) => {
  if (p == null || !isFinite(p)) return null;
  const q = clamp(p, 0.02, 0.98);
  return q >= 0.5 ? -Math.round((100 * q) / (1 - q)) : Math.round((100 * (1 - q)) / q);
};
const fmtML = (v) => (v == null ? '—' : Number(v) > 0 ? `+${v}` : `${v}`);
// Price grade for a side: model prob − de-vigged market prob, in points.
// A = the book is offering a much better price than the model thinks is fair.
function priceGrade(gapPts) {
  const T = [[10, 'A'], [7, 'A-'], [5, 'B+'], [3, 'B'], [1.5, 'B-'], [0, 'C+'], [-1.5, 'C'], [-3, 'C-'], [-5, 'D']];
  for (const [min, l] of T) if (gapPts >= min) return l;
  return 'F';
}
// Price grades are a five-step ramp, green → amber → red, and they are written
// INLINE (see the .gr-grade span), so no stylesheet can correct them — they
// have to be tokens or they are wrong in every palette but the one they were
// picked for. v189: `var(--accent)` used to be the dark theme's GREEN, which is
// how an A and an F both came out red once the accent became the Modernist red.
const gradeHue = (letter) =>
  letter[0] === 'A' ? 'var(--pos)' : letter[0] === 'B' ? 'var(--pos2)'
  : letter[0] === 'C' ? 'var(--wm)' : letter[0] === 'D' ? 'var(--neg2)' : 'var(--neg)';

// Live game situation panel — baseball gets a bases diamond with count/outs;
// NFL/CFB share the football field; other sports show the last play.
// Pulls from the summary feed (freshest),
// falling back to the scoreboard situation carried on the game object.
function liveSituationHTML(sport, data, comp, g) {
  const sit = data.situation || comp.situation || g?.situation;
  if (!sit) return '';
  if (sport === 'mlb') {
    const on1 = !!sit.onFirst, on2 = !!sit.onSecond, on3 = !!sit.onThird;
    const b = sit.balls ?? 0, s = sit.strikes ?? 0, o = sit.outs ?? 0;
    const batter = sit.batter?.athlete?.shortName || sit.batter?.athlete?.displayName;
    const pitcher = sit.pitcher?.athlete?.shortName || sit.pitcher?.athlete?.displayName;
    const last = sit.lastPlay?.text;
    const dots = [0, 1, 2].map((i) => `<span class="out-dot ${i < o ? 'on' : ''}"></span>`).join('');
    return `<div class="md-section-title acc-open">🔴 Live Situation</div>
      <div class="sit-wrap">
        <div class="diamond">
          <span class="base second ${on2 ? 'on' : ''}"></span>
          <span class="base third ${on3 ? 'on' : ''}"></span>
          <span class="base first ${on1 ? 'on' : ''}"></span>
        </div>
        <div class="sit-counts">
          <div class="sit-bs"><span>B</span> <b>${b}</b> &nbsp; <span>S</span> <b>${s}</b></div>
          <div class="sit-outs">${dots}<span class="sit-outl">${o} out${o === 1 ? '' : 's'}</span></div>
        </div>
      </div>
      ${(batter || pitcher) ? `<div class="sit-mu">${pitcher ? `Pitching: <b>${esc(pitcher)}</b>` : ''}${pitcher && batter ? ' · ' : ''}${batter ? `At bat: <b>${esc(batter)}</b>` : ''}</div>` : ''}
      ${last ? `<div class="sit-last">Last play: ${last}</div>` : ''}`;
  }
  if (sport === 'nfl' || sport === 'cfb') return footballSituation(sit, comp, data, g, sport);
  // basketball & anything else: last play text (no positional widget exists)
  const last = sit.lastPlay?.text;
  if (!last) return '';
  return `<div class="md-section-title acc-open">🔴 Live Situation</div>
    <div class="sit-last">Last play: ${last}</div>`;
}

// v304: who has the ball comes ONLY from ESPN's `possession` team id.
// `possessionText` ("BAL 45") is the ball SPOT — the side of the field — not
// the team with the ball, so reading its first word labelled the defense as
// the offense whenever the offense was past midfield. No id → no label: a
// blank beats a wrong team.
function possessionAbbr(sit, teams) {
  const id = sit?.possession;
  if (id == null || id === '') return '';
  const t = (teams || []).find((x) => x && x.id != null && String(x.id) === String(id));
  return t?.abbr || '';
}

// v330 — Football: the shared field (football-field.js): labelled team end
// zones (away left, home right), ball + direction, line of scrimmage, line to
// gain, current/last drive, red zone, last play, ESPN live win % beside the
// saved pregame model pick. ESPN yardLine is yards from the HOME goal line.
function savedPregamePick(sport, id, teams) {
  try {
    const rows = globalThis.SportsHubCloudAI?.cached?.().rows;
    const vf = (s) => globalThis.SportsHubNFLLive?.versionFor?.(s) || AI_MODEL_VERSION;
    const ml = globalThis.SportsHubDeskCore?.gameForecasts(rows, vf).get(`${sport}:${id}`)?.get('moneyline');
    if (!ml) return null;
    const pct = ml.confidence != null ? Number(ml.confidence) : ml.model_probability != null ? Number(ml.model_probability) * 100 : null;
    const team = ml.selection_home ? teams.home : teams.away;
    return team?.abbr && Number.isFinite(pct) ? { abbr: team.abbr, pct } : null;
  } catch (_) { return null; }
}
function footballSituation(sit, comp, data = {}, g = null, sport = 'nfl') {
  const F = globalThis.SportsHubFootballField;
  const cs = comp.competitors || [];
  const side = (ha) => {
    const c = cs.find((x) => x.homeAway === ha);
    if (c) return { id: c.team?.id ?? c.id, abbr: c.team?.abbreviation, color: c.team?.color };
    const t = g?.[ha];
    return t ? { id: t.id, abbr: t.abbr, color: t.color } : null;
  };
  const home = side('home'), away = side('away');
  const cur = data.drives?.current;
  const sbDrive = sit.lastPlay?.drive;
  const drive = cur?.start ? { startYL: cur.start.yardLine, endYL: cur.end?.yardLine, description: cur.description, result: cur.displayResult || cur.result }
    : sbDrive?.start ? { startYL: sbDrive.start.yardLine, endYL: sbDrive.end?.yardLine, description: sbDrive.description, result: sbDrive.result } : null;
  const wp = Array.isArray(data.winprobability) && data.winprobability.length ? data.winprobability[data.winprobability.length - 1]?.homeWinPercentage
    : sit.lastPlay?.probability?.homeWinPercentage;
  const lastText = sit.lastPlay?.text || cur?.plays?.[cur.plays.length - 1]?.text || null;
  const id = comp.id || g?.id;
  const m = F?.build({ situation: sit, home, away, drive, winHome: wp, lastPlay: lastText,
    model: id ? savedPregamePick(sport, id, { home, away }) : null });
  if (!m) return '';
  return `<div class="md-section-title acc-open">🔴 Live Situation</div>${F.fullHTML(m)}`;
}

function renderGameDetail(sport, data, pred, extra, g, report, signals = '') {
  const comp = data.header?.competitions?.[0] || data.competitions?.[0] || {};
  const cs = comp.competitors || [];
  const home = cs.find((c) => c.homeAway === 'home') || cs[0] || {};
  const away = cs.find((c) => c.homeAway === 'away') || cs[1] || {};
  // v305: record under every name; college adds the Top-25 rank when ranked.
  // The summary header is preferred and the scoreboard game (which already
  // carries the poll rank stamped by onlyRanked) fills any gap.
  const teamCell = (c, side) => {
    const t = c.team || {};
    const logo = t.logos?.[0]?.href || t.logo;
    const gs = g?.[side] || {};
    const record = overallRecord(c) || gs.record || '';
    const rawRank = Number(c.rank ?? c.curatedRank?.current);
    const rank = ['cfb','cbb'].includes(sport) ? ((rawRank >= 1 && rawRank <= 25 ? rawRank : null) || gs.rank || null) : null;
    return `<div class="md-team">${logo ? `<img src="${esc(logo)}" alt=""/>` : ''}
      <div class="nm">${rank ? `<span class="md-rank">#${rank}</span> ` : ''}${esc(t.shortDisplayName || t.displayName || t.abbreviation || 'TBD')}</div>
      ${record ? `<div class="md-rec">${esc(record)}</div>` : ''}
      <div class="sc" data-detail-score="${side}">${c.score ?? '–'}</div></div>`;
  };
  const st = comp.status?.type || {};
  const live = st.state === 'in';
  let html = `<div class="md-head">${teamCell(away, 'away')}<div style="color:var(--muted);font-weight:700">@</div>${teamCell(home, 'home')}</div>
    <div class="md-status ${live ? 'live' : ''}">${st.detail || st.shortDetail || ''}</div>`;

  // Order: 🔴 Live Situation on top when the game is live (most timely), then
  // Betting Odds, then the Game Report, then the model's read + box-score detail.
  html += `<div id="md-live-situation" data-acc-boundary>${live ? liveSituationHTML(sport, data, comp, g) : ''}</div><div id="md-live-note" class="ai-why" data-acc-boundary hidden></div>`;
  // v333: player box score sits right under Live Situation, above the Game
  // Report, and only once the game is live or final. The empty slot is always
  // rendered so refreshOpenGameDetail can fill it the moment a game kicks off.
  html += `<div id="md-boxscore" data-acc-boundary>${['in', 'post'].includes(st.state) ? boxScoreHTML(sport, data, comp.id || g?.id) : ''}</div>`;

  const rawO = (data.pickcenter || []).find((x) => x.spread != null || x.details || x.homeTeamOdds) || (data.odds || [])[0] || g?.odds;
  let oddsInfo = normOdds(rawO, home.team?.displayName, away.team?.displayName, home.team?.abbreviation, away.team?.abbreviation);
  if (g && !globalThis.SportsHubForecastLock.eligible(g)) oddsInfo = pred?.lockedOdds || null;
  // v316: the three Game Report cards ARE the odds grid, the market rows and
  // the factor breakdown now — one place per number. The old Betting Odds
  // grid, the "model agrees with the line" banner and the Model breakdown rows
  // repeated the same three lines three times down the modal.
  html += report || '';
  if (!(pred && g)) html += aiPickHead(pred, sport, g, oddsInfo);
  if (!pred && g && !globalThis.SportsHubForecastLock.eligible(g)) html += '<div class="ai-note">No official pregame pick available. Saved evidence and any withheld reason appear below.</div>';
  if (['nfl','cfb','nba','cbb'].includes(sport)) html += '<div id="md-saved-report" data-acc-boundary></div>';
  if (['nfl','cfb'].includes(sport)) html += '<div id="md-challenger" data-acc-boundary></div>';
  html += signals;
  html += extra || '';

  // line score (innings / quarters)
  const aLine = away.linescores || [], hLine = home.linescores || [];
  if (aLine.length || hLine.length) {
    const n = Math.max(aLine.length, hLine.length);
    const cols = Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join('');
    const cell = (arr, i) => `<td>${arr[i]?.displayValue ?? arr[i]?.value ?? ''}</td>`;
    const rowFor = (c, arr) => `<tr><td>${esc(c.team?.abbreviation || c.team?.shortDisplayName || '')}</td>${Array.from({ length: n }, (_, i) => cell(arr, i)).join('')}<td><b>${c.score ?? ''}</b></td></tr>`;
    html += `<div class="md-section-title">${sport === 'mlb' ? 'By Inning' : 'By Period'}</div>
      <table class="md-line"><thead><tr><th></th>${cols}<th>T</th></tr></thead>
      <tbody>${rowFor(away, aLine)}${rowFor(home, hLine)}</tbody></table>`;
  }

  // leaders / top performers
  const leadersHTML = [];
  (data.leaders || []).forEach((teamBlock) => {
    (teamBlock.leaders || []).slice(0, 2).forEach((cat) => {
      const top = cat.leaders?.[0];
      if (!top) return;
      const ath = top.athlete || {};
      leadersHTML.push(`<div class="md-leader">
        ${ath.headshot?.href ? `<img src="${ath.headshot.href}" alt=""/>` : '<img alt=""/>'}
        <div><div class="cat">${cat.displayName || cat.name} · ${teamBlock.team?.abbreviation || ''}</div>
        <div class="who">${ath.displayName || ath.shortName || ''}</div></div>
        <div class="val">${top.displayValue || top.value || ''}</div></div>`);
    });
  });
  // v316: NFL skips Top Performers (it duplicated Key Players). v331 removed
  // Key Players; the player box score now carries the same leaders in full.
  if (leadersHTML.length && !(sport === 'nfl' && g)) html += `<div class="md-section-title">Top Performers</div>${leadersHTML.join('')}`;

  // team stats comparison — flatten nested categories (MLB) or flat list (NFL)
  const teams = data.boxscore?.teams || [];
  if (teams.length === 2) {
    const a = teams.find((t) => (t.homeAway || '') === 'away') || teams[0];
    const h = teams.find((t) => (t.homeAway || '') === 'home') || teams[1];
    const flat = (t) => {
      const out = {};
      (t.statistics || []).forEach((s) => {
        if (Array.isArray(s.stats)) s.stats.forEach((x) => { const k = x.label || x.displayName || x.name; if (k) out[k] = x.displayValue ?? x.value; });
        else { const k = s.label || s.displayName || s.name; if (k) out[k] = s.displayValue ?? s.value; }
      });
      return out;
    };
    const sa = flat(a), sh = flat(h);
    const keys = Object.keys(sh).filter((k) => k in sa && sh[k] != null && sa[k] != null && sh[k] !== '').slice(0, 8);
    if (keys.length) {
      html += `<div class="md-section-title">Team Stats</div><table class="md-line"><thead><tr><th>${a.team?.abbreviation || 'Away'}</th><th></th><th>${h.team?.abbreviation || 'Home'}</th></tr></thead><tbody>`;
      keys.forEach((k) => { html += `<tr><td style="text-align:center">${sa[k] ?? ''}</td><td>${k}</td><td>${sh[k] ?? ''}</td></tr>`; });
      html += '</tbody></table>';
    }
  }

  if (!aLine.length && !hLine.length && !leadersHTML.length && !teams.length) {
    html += '<div class="empty" style="margin-top:14px">Detailed stats will appear once the game is underway.</div>';
  }
  return html;
}

// v331 — Player box score for every league from ESPN's summary
// `boxscore.players`: one block per team, each with stat groups (football:
// passing/rushing/receiving up front, defense/kicking/returns folded; MLB:
// batting + pitching; NBA: one player table). Away/home is a CSS-only radio
// toggle so a phone shows one team at a time; wide tables scroll inside their
// own box with the player column pinned, so the page never drifts sideways.
const BOX_GROUP = { passing: 'Passing', rushing: 'Rushing', receiving: 'Receiving', defensive: 'Defense', interceptions: 'Interceptions',
  fumbles: 'Fumbles', kickReturns: 'Kick returns', puntReturns: 'Punt returns', kicking: 'Kicking', punting: 'Punting', batting: 'Batting', pitching: 'Pitching' };
const BOX_MAIN_FOOTBALL = new Set(['passing', 'rushing', 'receiving']);
function boxScoreHTML(sport, data, id, side = 'a') {
  const blocks = data?.boxscore?.players || [];
  if (!blocks.length) return '';
  const football = sport === 'nfl' || sport === 'cfb';
  const teamAbbr = (b) => b.team?.abbreviation || b.team?.shortDisplayName || '';
  const homeId = String((data.header?.competitions?.[0]?.competitors || []).find((c) => c.homeAway === 'home')?.team?.id ?? '');
  const ordered = blocks.length === 2 && homeId && String(blocks[0].team?.id) === homeId ? [blocks[1], blocks[0]] : blocks.slice(0, 2);
  const group = (st) => {
    const labels = st.labels || [];
    const key = st.name || st.type || '';
    const played = (st.athletes || []).filter((a) => !a.didNotPlay && (a.stats || []).some((v) => v !== '' && v != null));
    const dnp = (st.athletes || []).filter((a) => a.didNotPlay).map((a) => a.athlete?.shortName || a.athlete?.displayName).filter(Boolean);
    if (!labels.length || !played.length) return null;
    const name = (a) => {
      const at = a.athlete || {};
      const pos = at.position?.abbreviation;
      // "Rashod Bateman" → "R. Bateman" when ESPN sends no shortName (NFL/CFB), so the pinned column stays narrow.
      const full = String(at.displayName || '').trim(), parts = full.split(/\s+/);
      const short = at.shortName || (parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : full) || '—';
      return `<th scope="row" title="${esc(full || short)}">${esc(short)}${pos ? ` <small>${esc(pos)}</small>` : ''}</th>`;
    };
    const rows = played.map((a) => `<tr${a.starter === false && sport === 'mlb' ? ' class="bx-sub"' : ''}>${name(a)}${labels.map((_, i) => `<td>${esc(a.stats?.[i] ?? '')}</td>`).join('')}</tr>`).join('');
    const tot = (st.totals || []).some((v) => v !== '' && v != null) ? `<tfoot><tr><th scope="row">Team</th>${labels.map((_, i) => `<td>${esc(st.totals[i] ?? '')}</td>`).join('')}</tr></tfoot>` : '';
    const title = BOX_GROUP[key] || (sport === 'nba' ? 'Players' : String(st.text || key || 'Players').replace(/^.*\s(?=\S+$)/, ''));
    return { key, html: `<div class="bx-group"><div class="bx-gt">${esc(title)}</div><div class="bx-scroll"><table class="bx-t"><thead><tr><th scope="col">Player</th>${labels.map((l) => `<th scope="col">${esc(l)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody>${tot}</table></div>${dnp.length ? `<p class="bx-dnp">Did not play: ${esc(dnp.join(', '))}</p>` : ''}</div>` };
  };
  const pane = (b, cls) => {
    const groups = (b.statistics || []).map(group).filter(Boolean);
    if (!groups.length) return `<div class="bx-pane ${cls}"><p class="bx-dnp">No player stats yet.</p></div>`;
    const main = football ? groups.filter((x) => BOX_MAIN_FOOTBALL.has(x.key)) : groups;
    const more = football ? groups.filter((x) => !BOX_MAIN_FOOTBALL.has(x.key)) : [];
    return `<div class="bx-pane ${cls}">${main.map((x) => x.html).join('')}${more.length ? `<details class="bx-more"><summary>Defense, kicking and returns</summary>${more.map((x) => x.html).join('')}</details>` : ''}</div>`;
  };
  const uid = `bx-${String(id || 'g').replace(/[^\w-]/g, '')}`;
  const [a, h] = ordered;
  if (!a) return '';
  const radios = `<input type="radio" class="bx-r a" name="${uid}" id="${uid}-a"${side !== 'h' ? ' checked' : ''}/>${h ? `<input type="radio" class="bx-r h" name="${uid}" id="${uid}-h"${side === 'h' ? ' checked' : ''}/>` : ''}`;
  const seg = `<div class="bx-seg" role="group" aria-label="Choose team"><label for="${uid}-a" class="a">${esc(teamAbbr(a))}</label>${h ? `<label for="${uid}-h" class="h">${esc(teamAbbr(h))}</label>` : ''}</div>`;
  return `<div class="md-section-title">Box Score</div><div class="bx">${radios}${seg}${pane(a, 'a')}${h ? pane(h, 'h') : ''}</div>`;
}

// --- demo fallback (only if the network is unavailable) -------------------
const DEMO = {
  nfl: [{ id: 'd1', date: new Date().toISOString(), state: 'in', statusText: 'Q3 04:12',
    home: { name: 'Philadelphia Eagles', abbr: 'PHI', logo: null, score: 21 },
    away: { name: 'Dallas Cowboys', abbr: 'DAL', logo: null, score: 17 } }],
  nba: [{ id: 'd2', date: new Date().toISOString(), state: 'pre', statusText: '7:00 PM',
    home: { name: 'Philadelphia 76ers', abbr: 'PHI', logo: null, score: null },
    away: { name: 'Boston Celtics', abbr: 'BOS', logo: null, score: null } }],
  mlb: [{ id: 'd3', date: new Date().toISOString(), state: 'in', statusText: 'Top 6',
    home: { name: 'Philadelphia Phillies', abbr: 'PHI', logo: null, score: 4 },
    away: { name: 'Atlanta Braves', abbr: 'ATL', logo: null, score: 3 } }],
};

// --- HOME -----------------------------------------------------------------
// ======================= Live rail (v163) =================================
// Chrome, not a tab: one card per in-progress game across every in-season team
// sport, pinned above the masthead so it shows on whatever tab you're on. The
// right-hand column is that sport's OWN gamecast — bases/count/outs for
// baseball, field position + down & distance for football, period + clock for
// everything else — so a glance answers "what's actually happening" without
// opening the modal. Tapping a card opens the full game detail.
//
// The rail hides ENTIRELY when nothing is live (the element keeps `hidden`).
// A permanent 0–0 strip is worse than no strip, and reclaiming that chrome is
// the whole point of the v163 layout: masthead + tab rail + rail = ~186px with
// live games, ~102px without, vs ~208px for the old wrapping tab grid.
const LIVE_RAIL_MS = 30000;
let liveRailTimer = null;
// Sports where one of YOUR teams is live — drives the Eagles/Red Sox tab pips
// (those tabs pip for their own game only, not for any game in the league).
let liveFavSports = new Set();

// v334: the visible score rail (cards, league bubbles, SCORES toggle) is GONE —
// Jack: "we have games ahead and the ticker now". This keeps its job as the
// 30s slate refresh: today's games for every followed league feed the top
// ticker (SportsHubTicker.setScores) and the live pips on the tabs. League /
// item filtering now lives in the ticker's own filter panel (ticker.js).
// The name stays because refreshLiveScores and the boot path call it.
// A single completed refresh drives the rail and the agenda. Keep the last
// result across route repaints, including an empty result after a failed tick.
let liveScoreRows = null, liveScoreDay = '';
async function renderLiveRail() {
  const sports = sortedSports({ teamOnly: true });
  // getGames goes through fetchJSON's URL cache, so this shares the slate the
  // Home tab and the Board just pulled rather than doubling the traffic.
  const res = await Promise.allSettled(sports.map((s) => getGames(s, ymd(sportsDate()))));
  const all = [];
  const liveSports = new Set(), favLive = new Set();
  res.forEach((r, i) => {
    if (r.status !== 'fulfilled' || !r.value.length) return;
    const sp = sports[i];
    // The ticker caps the *filtered* list. A cached first page must not
    // prevent a real live score later in this league from reaching the filter.
    r.value.forEach((game) => {
      const match = liveScoreRows?.get(sp + ':' + game.id);
      const g = match?.g || game;
      const savedScore = navigator.onLine === false || (match ? match.savedScore : !!game.__stale || liveScoreRows !== null);
      if (!savedScore && gameState(g) === 'live') {
        liveSports.add(sp);
        if (isFav(sp, g)) favLive.add(sp);
      }
      all.push({ sport: sp, g, savedScore });
    });
  });
  liveFavSports = favLive;
  paintLivePips(liveSports);
  globalThis.SportsHubTicker?.setScores(all);
}

// 🔴 pip on the tab of any sport with a game in progress, so the rail isn't the
// only way to know. Tabs map to sports by hand — most are 1:1, and Home
// deliberately never pips (its whole slate is right there). The pips ignore the
// league filter: hiding a league from the rail is a display choice and
// shouldn't make a live game invisible everywhere.
const TAB_SPORT = { nfl: 'nfl', cfb: 'cfb', redsox: 'mlb', eagles: 'nfl' };
function paintLivePips(liveSports) {
  document.querySelectorAll('#tabs button').forEach((b) => {
    const sp = TAB_SPORT[b.dataset.tab];
    // Eagles/Red Sox pip only for THEIR game, not any game in the sport.
    let on = !!(sp && liveSports.has(sp));
    if (on && (b.dataset.tab === 'eagles' || b.dataset.tab === 'redsox')) on = liveFavSports.has(sp);
    if (on) b.dataset.live = '1'; else delete b.dataset.live;
  });
}

// The rail is chrome, not a tab, so it starts once at boot and refreshes itself
// on a timer — paused while the page is hidden so a backgrounded PWA isn't
// polling ESPN, and re-run immediately on return so you never look at a stale
// score after unlocking the phone.
// Refresh score fields only: forecasts, odds and expanded reports stay untouched.
function bindLiveScore(card, sport, g) {
  card.dataset.liveSport = sport;
  card.dataset.liveId = String(g.id);
  card._updateLiveScore = (next) => {
    g.state = next.state; g.statusText = next.statusText; g.situation = next.situation;
    for (const side of ['away', 'home']) {
      g[side].score = next[side].score; g[side].winner = next[side].winner;
    }
    const st = gameState(g);
    const label = st === 'final' ? 'FINAL' : st === 'live' ? (g.statusText || 'LIVE') : scheduledLabel(g);
    const time = card.querySelector('.slate-time');
    if (time) { time.textContent = label + (g.tv ? ` · ${g.tv}` : ''); time.classList.toggle('live', st === 'live'); }
    const status = card.querySelector('.status');
    if (status) { status.textContent = label; status.className = 'status' + (st === 'scheduled' ? '' : ` ${st}`); }
    const meta = card.querySelector('.brd-meta');
    if (meta) meta.textContent = `${LEAGUES[sport].emoji} ${LEAGUES[sport].label} · ${label}`;
    const matchup = card.querySelector('.slate-matchup, .compact-matchup');
    if (matchup) {
      let score = matchup.querySelector('.slate-scores, .compact-score');
      if (!score && st !== 'scheduled') {
        score = el('strong', card.classList.contains('board-compact') ? 'compact-score' : 'slate-scores');
        matchup.appendChild(score);
      }
      if (score) { score.textContent = `${g.away.score ?? '–'}–${g.home.score ?? '–'}`; score.hidden = st === 'scheduled'; }
    }
    card.querySelectorAll('.team-row').forEach((row, i) => {
      const team = i === 0 ? g.away : g.home;
      const score = row.querySelector('.score');
      if (score) score.textContent = st === 'scheduled' ? '–' : (team.score ?? '–');
      row.classList.toggle('winner', winnerName(g) === team.name);
    });
  };
}
// A weekly scoreboard can lag the daily one (or vice versa). Resolve by
// game, never by which request finishes last. At the same phase prefer the
// sports day, then the device calendar day, then the weekly feed.
function resolveScoreRows(slates, sportsDay) {
  const rows = new Map();
  const phase = { post: 2, in: 1, pre: 0 };
  for (const { sport, priority, games } of slates) {
    for (const g of games) {
      if (g.id == null) continue;
      const key = sport + ':' + g.id;
      const rank = (phase[g.state] || 0) * 3 + priority;
      if (!rows.has(key) || rank > rows.get(key).rank) rows.set(key, { sport, g, rank, savedScore: false });
    }
  }
  // A later outage must not undo a final. Keep it as Saved until a
  // matching final (including any correction) arrives or the day rolls over.
  if (liveScoreDay === sportsDay && liveScoreRows) {
    for (const [key, last] of liveScoreRows) {
      if (last.g.state === 'post' && rows.get(key)?.g.state !== 'post') rows.set(key, { ...last, savedScore: true });
    }
  }
  return rows;
}

// Keeps a score that is on screen current: the 30-second refresh finds `node` by its game and calls
// `update` with the new read, or `saved` when that read came back without the game or the phone
// went offline, so an old score never goes on looking live.
function followLiveScore(node, sport, id, update, saved) {
  node.dataset.liveSport = sport;
  node.dataset.liveId = String(id);
  node._updateLiveScore = update;
  node._scoreSaved = saved;
}
const liveScoreCards = () => document.querySelectorAll('[data-live-sport][data-live-id]');
let liveScorePending = false, scoreConnection = 0;
async function refreshLiveScores() {
  if (document.hidden || navigator.onLine === false || liveScorePending) return;
  liveScorePending = true;
  const connection = scoreConnection;
  try {
    const sports = new Set([...sortedSports({ teamOnly: true }), 'nfl', 'cfb', 'mlb', 'nba', 'cbb']);
    const sportsDay = ymd(sportsDate()), calendarDay = ymd(new Date());
    const slates = [];
    await Promise.allSettled([...sports].map(async sport => {
      const cfg = LEAGUES[sport];
      // The agenda also shows the device's calendar day. At 1 a.m. ET it
      // differs from the sports day, which rolls over at 4 a.m. ET.
      const queries = new Set([sportsDay, calendarDay]);
      if (WEEK_SPORTS.has(sport)) queries.add(null);
      const poll = async (params, priority) => {
        const parts = [cfg.sbQuery, ...params].filter(Boolean);
        const url = `${SITE}/${cfg.espnPath}/scoreboard${parts.length ? `?${parts.join('&')}` : ''}`;
        // Wait for the network; disk stale-while-revalidate would paint the old score.
        const json = await fetchLive(url, LIVE_RAIL_MS);
        const games = (json.events || []).map(normEvent);
        slates.push({ sport, priority, games });
        return { json, games };
      };
      await Promise.allSettled([...queries].map(async date => {
        const { json, games } = await poll(date ? [`dates=${date}`] : [], date === sportsDay ? 2 : date ? 1 : 0);
        // Early in the week ESPN's plain board can still be last week, all final, while Today
        // already lists the next one (weekSlate). Poll that week too, or every game on it has no
        // fresh row and is labelled Saved.
        const next = date ? null : nextWeekRequest(json, games);
        if (next) await poll(Object.entries(next).map(([k, v]) => `${k}=${v}`), 0);
      }));
    }));
    if (document.hidden || navigator.onLine === false || connection !== scoreConnection) return;
    liveScoreRows = resolveScoreRows(slates, sportsDay);
    liveScoreDay = sportsDay;
    const updates = Array.from(liveScoreRows.values());
    liveScoreCards().forEach(card => {
      const row = liveScoreRows.get(`${card.dataset.liveSport}:${card.dataset.liveId}`);
      if (row) card._updateLiveScore?.(row.g); else card._scoreSaved?.();
    });
    window.dispatchEvent(new CustomEvent('sportshub:live-scores', { detail: updates }));
    await Promise.allSettled([renderLiveRail(), refreshOpenGameDetail(updates)]);
  } finally {
    liveScorePending = false;
    // An online event can race an old, still pending poll. Do not let that
    // pre-disconnect response promote a saved score back to live.
    if (connection !== scoreConnection && navigator.onLine !== false) refreshLiveScores().catch(() => {});
  }
}
function startLiveRail() {
  const run = () => refreshLiveScores().catch(() => {});
  run();
  if (liveRailTimer) clearInterval(liveRailTimer);
  liveRailTimer = setInterval(run, LIVE_RAIL_MS);
  document.addEventListener('visibilitychange', run);
  window.addEventListener('offline', () => {
    scoreConnection++;
    for (const row of liveScoreRows?.values() || []) row.savedScore = true;
    liveScoreCards().forEach((card) => card._scoreSaved?.());
    liveFavSports = new Set();
    paintLivePips(new Set());
  });
  window.addEventListener('online', run);
}

async function renderHome() { return globalThis.SportsHubDesk.renderHome(); }

async function renderPulse() {
  const sports = sortedSports({ teamOnly: true }); // in-season first
  const results = await Promise.allSettled(sports.map((s) => getGames(s, ymd(sportsDate()))));
  const games = {};
  let anyOK = false;
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') { games[sports[i]] = r.value; anyOK = true; }
    else { games[sports[i]] = []; }
  });
  setMode(anyOK);

  const featName = FEATURED.name.toLowerCase();
  const fg = (games[FEATURED.sport] || []).find(
    (g) => (g.home.name || '').toLowerCase() === featName || (g.away.name || '').toLowerCase() === featName
  );
  let html = `<h2>🦅 ${FEATURED.name}</h2>`;
  try {
    const st = await getStandings(FEATURED.sport);
    const row = st.find((r) => (r.team || '').toLowerCase() === featName);
    // ESPN's seed ranks the whole conference: 16th in the NFC, not in a division of four.
    if (row) html += `<div class="muted">${[row.group, recordText(row), row.seed && `No. ${row.seed} in the ${NFL_CONF(row)}`].filter(Boolean).join(' • ')}</div>`;
  } catch (_) {}
  html += '<div class="featured-line">';
  const gameLine = (g, saved) => {
    const s = gameState(g), old = saved && s === 'live';
    const lbl = s === 'live' ? (old ? 'Saved · ' : '') + (g.statusText || 'LIVE') : s === 'final' ? 'Final' : scheduledLabel(g);
    return `<div><strong>${esc(g.away.name)}</strong> ${g.away.score ?? ''} @ <strong>${esc(g.home.name)}</strong> ${g.home.score ?? ''}</div>
      <span class="status ${old ? '' : s === 'live' ? 'live' : s === 'final' ? 'final' : ''}">${esc(lbl)}</span>`;
  };
  if (fg) {
    html += `<div class="featured-game">${gameLine(fg, fg.__stale || navigator.onLine === false)}</div>`;
  } else {
    html += `<div class="muted">No game in the available feed today. Open the Eagles page for the schedule.</div>`;
  }
  html += '</div>';
  $('#featured').innerHTML = html;
  if (fg) {
    const box = $('#featured .featured-game');
    let last = fg;
    followLiveScore(box, FEATURED.sport, fg.id, (g) => { last = g; box.innerHTML = gameLine(g); }, () => { box.innerHTML = gameLine(last, true); });
  }
  renderGolfHome();
  renderHomeHeadline();

}

// Top 3 sports headlines up top, numbered 1-2-3 so they scan left to right.
// ESPN orders each league's news with its lead story first, so we take those
// (newest first) for variety, then backfill — the biggest stuff going now.
async function renderHomeHeadline() {
  const box = $('#home-headline');
  if (!box) return;
  const sports = sortedSports({ teamOnly: true });
  const results = await Promise.allSettled(
    sports.map((s) => fetchJSON(`${SITE}/${LEAGUES[s].espnPath}/news`, 10 * 60000))
  );
  const newest = (x, y) => new Date(y.a.published || 0) - new Date(x.a.published || 0);
  const leads = [], more = [];
  results.forEach((r, i) => {
    if (r.status !== 'fulfilled') return;
    const arts = (r.value.articles || []).filter((a) => a.type !== 'Media' && (a.headline || a.description));
    if (arts[0]) leads.push({ sport: sports[i], a: arts[0] });
    arts.slice(1, 6).forEach((a) => more.push({ sport: sports[i], a }));
  });
  leads.sort(newest); more.sort(newest);
  const picks = [], seen = new Set();
  for (const p of [...leads, ...more]) {
    const k = (p.a.headline || '').toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k); picks.push(p);
    if (picks.length >= 10) break;
  }
  if (!picks.length) { box.innerHTML = ''; return; }

  const row = el('div', 'headline-row');
  picks.forEach(({ sport, a }, idx) => {
    const cfg = LEAGUES[sport];
    const img = a.images?.[0]?.url;
    const when = a.published ? timeAgo(a.published) : '';
    const card = el('div', 'hl-card');
    card.innerHTML = `
      <div class="hl-img" style="${img ? `background-image:url('${esc(img)}')` : ''}"><span class="hl-num">${idx + 1}</span></div>
      <div class="hl-body">
        <div class="hl-eyebrow">${cfg.emoji} ${cfg.label}${when ? ` · ${when}` : ''}</div>
        <div class="hl-title">${esc(a.headline || '')}</div>
      </div>`;
    card.onclick = () => openNewsSummary(a);
    row.appendChild(card);
  });
  box.innerHTML = '<div class="section-title" style="margin:6px 0 8px">📰 Top Headlines</div>';
  box.appendChild(row);
}

// Today's games grouped by league, with a jump-nav to each league section.
// ⛳ Golf on Home. It survived the v166 removal of "Today's Games" because a
// leaderboard is not a game card — it has no score line and nothing to tap —
// so it never belonged in a rail of scores. Renders into its own section, and
// stays silent out of season or when the feed is unreachable.
async function renderGolfHome() {
  const box = $('#home-golf');
  if (!box) return;
  box.innerHTML = '';
  if (!SEASON_MONTHS.golf.includes(new Date().getMonth())) return;
  const ev = await getGolfEvent().catch(() => null);
  if (!ev) return;
  const players = ev.competitions?.[0]?.competitors || [];
  const status = ev.status?.type?.shortDetail || '';
  // View-only: a compact top-5 leaderboard right on the card, no tap.
  const top = players.slice(0, 5).map((c) => {
    const pos = c.status?.position?.displayName || c.order || '';
    const name = c.athlete?.displayName || 'TBD';
    const toPar = c.score?.displayValue ?? c.score ?? '';
    const fav = (LEAGUES.golf.fav || []).some((f) => f.toLowerCase() === name.toLowerCase());
    return `<div class="golf-line${fav ? ' fav' : ''}"><span>${esc(pos)} ${esc(name)}</span><span class="score">${esc(toPar)}</span></div>`;
  }).join('');
  const head = el('h2', 'section-title', '⛳ Golf');
  const card = el('div', 'game-card no-tap');
  card.innerHTML = `<div class="game-meta"><span class="game-league">⛳ Golf</span><span class="status">${esc(status)}</span></div>
    <div style="font-weight:700;margin:4px 0">${esc(ev.name || 'PGA Tour')}</div>
    ${top || '<div class="muted">Leaderboard unavailable.</div>'}`;
  box.appendChild(head);
  box.appendChild(card);
  applySections('pulse');
}

// --- SCORES ---------------------------------------------------------------
function buildChips(container, current, onPick, sports) {
  container.innerHTML = '';
  (sports || sortedSports()).forEach((sport) => {
    const cfg = LEAGUES[sport];
    const chip = el('button', 'chip' + (sport === current ? ' active' : ''), `${cfg.emoji} ${cfg.label}`);
    chip.onclick = () => onPick(sport);
    container.appendChild(chip);
  });
}
// Golf: render the current/most-recent PGA tournament leaderboard.
async function getGolfEvent() {
  const data = await fetchJSON(`${SITE}/golf/pga/scoreboard`, 5 * 60000).catch(() => null);
  const events = data?.events || [];
  return events.find((e) => e.status?.type?.state === 'in') || events[0] || null;
}
// --- AI PICKS (multi-factor model) ---------------------------------------
// Each team's profile is built from its game-by-game schedule: scoring
// margin, recent form, home/road splits and rest. Factors combine in
// log-odds, so every pick comes with an explainable breakdown.
const logistic = (z) => 1 / (1 + Math.exp(-z));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Typical per-game margin used to scale run/point differential. College
// football is the outlier: ranked teams routinely win by 30+, so the same
// point-differential gap means far less than it would in the NFL.
const PD_SCALE = { nfl: 7, cfb: 14, nba: 6, mlb: 2.2 };
// Per-sport factor weights (log-odds toward the stronger side). Baseball is
// pitching-dominant with a tiny home edge (~52-53% home win rate), so it can't
// share football's team-strength weights — record/home are damped here and the
// starting-pitcher matchup (weighted up in matchupFactor) carries the load.
// The home%-minus-road% gap a TYPICAL pair of teams already shows, used to
// centre the home/road split so it measures the pairing's deviation rather than
// the league's baseline. MLB only for now: it is the one sport with a graded
// sample big enough to have exposed the problem (242 labelled picks). NFL, CFB
// and NBA keep the old formula until their records say otherwise — measure,
// then fit, same as v126/v138.
const HR_GAP = { mlb: 0.06 };   // MLB home teams win ~.530, road ~.470
const MODEL_W = {
  // ⚠️ These are PRE-shrink coefficients: MODEL_SHRINK[sport] multiplies the
  // whole factor sum before the logistic, so a coefficient's effect on the
  // quoted probability is HALVED for MLB (shrink 0.5). v126 set homeEdge to
  // 0.12 because logistic(0.12) = 53.0% — the real MLB home rate — but v138
  // then added the shrink in a later session and nobody re-checked, so the
  // effective edge silently became logistic(0.06) = 51.5%. Doubled to 0.24 so
  // the POST-shrink figure is the 53% that was intended all along.
  mlb:     { record: 0.6, margin: 0.9, form: 0.4, split: 0.7, homeEdge: 0.24, sharp: 0.30 },
  // College football (v161) pulls the two dials the other way from baseball.
  // Record carries more because the talent gap between programs is enormous and
  // persistent — unlike the NFL there is no parity mechanism — and home field is
  // genuinely worth more (CFB home teams win ~57-60%, vs the NFL's ~55%);
  // logistic(0.42) ≈ 60%. Nothing here is fit to graded results yet: there are
  // none. See MODEL_SHRINK and CONF_CAP for the guardrails that go with that.
  cfb:     { record: 1.3, margin: 1.0, form: 0.4, split: 1.0, homeEdge: 0.42, sharp: 0.20 },
  default: { record: 1.1, margin: 0.9, form: 0.4, split: 1.0, homeEdge: 0.28, sharp: 0.20 },
};
// Anchor for the pitcher-aware total. This compares each probable STARTER's
// ERA against a baseline, so the baseline has to be the average STARTER's ERA —
// not the league-wide figure, which includes relievers and runs lower. It was
// set to 4.10 (league overall) while being described as a starter anchor, so
// every game got a spurious `(0.2 + 0.2) * 0.6 = +0.24` runs added, and the
// graded record showed exactly that: 32 of 43 totals picks were OVER
// (p = 0.0019 against a 50/50 split), implying a +0.28 to +0.40 run bias at a
// realistic spread — the same order this error produces.
const MLB_SP_ERA = 4.30;
// CFB projected total is the raw season PF/PA average with no opponent
// adjustment. On all 64 v239 CFB total rows saved before this change it ran
// +2.58 pts above the book line (SE 0.39, stable early vs late season), and 57
// of 64 picks were OVER. Fitted to the BOOK on pre-change rows only — never
// refit on rows this offset produced. Must match CFB_TOTAL_OFFSET in
// supabase/functions/sports-hub-ai/index.ts (tests/cfb-total-offset.test.js).
const CFB_TOTAL_OFFSET = 2.6;
// Matchup weights for the MLB-only factors computed in matchupFactor. Hoisted
// out of that function (v213) because the Model card renders them: a weight
// that lives as a literal inside a function is invisible to the screen that
// exists to explain what the model computes, and the two would drift apart the
// first time one was tuned.
const MLB_MATCH_W = { sp: 0.42, spForm: 0.18, ops: 0.20 };
// v204: innings of prior weight for shrinking a starter's ERA toward
// MLB_SP_ERA. 60 IP ≈ ten starts — a starter with 60 real innings is trusted
// about half, one with 12 is trusted about a sixth. A guard, not a fit.
const SP_ERA_PRIOR_IP = 60;
function shrinkERA(era, stats) {
  if (era == null || !isFinite(era) || era < 0) return null;
  let ip = AI_MATH.innings(statVal(stats, ['IP', 'inningsPitched', 'innings']));
  if (ip == null || !isFinite(ip) || ip < 0) {
    ip = 0; // decisions are not innings; no sample means use the prior
  }
  return Math.round(((ip * era + SP_ERA_PRIOR_IP * MLB_SP_ERA) / (ip + SP_ERA_PRIOR_IP)) * 100) / 100;
}
// Log-odds shrink applied to the combined factor score before it becomes a
// probability (v138). Fit against the owner's first graded month (119 pregame
// MLB picks): the model's stated confidence was ~2x too wide — its 70%+ picks
// won 63%, its 80-84% bucket won 22%, and its Brier score (.2553) was WORSE
// than blindly saying "52% every game" (.2465). Maximum-likelihood shrink was
// 0.26; the 90% bootstrap CI ran to 0.54, so 0.5 is deliberately the
// conservative (least-correcting) end of that range. This does NOT change WHICH
// side is picked — the shrink is monotonic, so the straight-up record is
// untouched. What it fixes is (a) honest confidence and (b) edge sizing, since
// marketGap is measured off probHome: inflated probabilities were manufacturing
// "edges" that went 10-12 against the line.
// cfb 0.8: college has NO graded history in this app, and its inputs (huge
// margins against wildly uneven schedules) are exactly the shape that produced
// MLB's 2x-too-wide confidence. A mild shrink is the cheap precaution — it is
// monotonic, so it changes no pick, only the stated confidence and the edge
// sizing that keys off probHome. Revisit once a season of picks has graded.
// ⚠️ This multiplies the ENTIRE factor sum, so every weight in MODEL_W is a
// pre-shrink coefficient — see the note there. CFB's 0.8 has the same effect
// on its homeEdge (0.42 -> an effective 58.3%, not the ~60% its comment
// claims), but CFB has no graded results yet, so it is left alone: measure,
// then fit.
const MODEL_SHRINK = { mlb: 0.5, cfb: 0.8, default: 1 };
// Park run environment, 100 = neutral (3-year public run factors, rounded).
// Static by design — no endpoint needed, and parks move slowly.
const MLB_PARK = {
  COL: 113, CIN: 106, BOS: 106, KC: 104, ARI: 103, PHI: 103, BAL: 103, TEX: 103,
  ATL: 102, CHW: 101, WSH: 101, LAA: 101, TOR: 101, HOU: 101, CHC: 100, MIN: 100,
  NYY: 100, STL: 99, PIT: 99, MIL: 99, CLE: 98, LAD: 97, NYM: 97, TB: 96,
  DET: 96, ATH: 95, SD: 95, MIA: 95, SF: 93, SEA: 92,
};
// The projected total is built from both teams' season scoring rates, which
// already bake in ~a quarter of this park's effect (the home team plays half
// its games here). So the factor is applied at partial strength, not in full.
const PARK_WEIGHT = 0.7;
// Per-sport confidence ceiling. Graded results showed the model's 80-92% MLB
// picks were wildly overconfident (its 80-84% bucket won ~22%, its 90%+ bucket
// only ~73%) — a single baseball game tops out around 65-70% even best-vs-worst,
// so MLB confidence is capped well below the football/basketball ceiling.
const CONF_CAP = { mlb: 72, nfl: 85, cfb: 90, default: 92 };

// Archived v239 NFL baseline, retained for reproducible comparison.
// Official NFL forecasts route through SportsHubNFLLiveClient before this path.
const NFL_FIT = globalThis.SportsHubNFLModel || null;

// ATS (v164). Football is a SPREAD market — "who wins" is barely the question
// when the book has already priced the margin — so the model now prices the
// margin too, and its ATS calls are tracked as their own record.
//
// The projected margin is derived from the model's OWN win probability rather
// than rebuilt from scoring rates, so the ATS pick can never contradict the
// moneyline pick: margin = SD × Φ⁻¹(p(home)). PD_SD is the standard deviation
// of a game's final margin — the classic NFL figure is ~13.5 and college is
// wider (~16.5) because the talent gaps are enormous. Those two numbers are
// the only new assumptions here, and they are the first thing to re-fit once
// the ATS record has a sample.
const PD_SD = { nfl: 13.5, cfb: 16.5, nba: 11.5, mlb: 4.0 };
// How far the model's margin must sit from the book's line to call it. Half a
// point is noise; college lines move more, so its floor is higher.
const ATS_EDGE_MIN = { nfl: 2, cfb: 3, nba: 3, cbb: 3 };
// NBA now has a separate fitted margin model and prospective spread record.
const ATS_SPORTS = new Set(['nfl', 'cfb', 'nba', 'cbb']);

// ======================= 🎓 CFB team rating (v205) =========================
// WHY THIS EXISTS. Every one of the owner's 19 CFB spread picks was the
// underdog, and the model said things like "Tennessee by 5 over Furman" — an
// FCS team. Its inputs (win%, points-per-game margin) do not know that a 9-3
// built against FCS opponents and an 8-4 built in the SEC are different
// things, and in week 1 the prior-season blend is all it has. Measured on the
// owner's export: the model under-projected the favourite by 11.8 points on
// games it could price freely and sat on the DOG side of the number 19 of 19.
//
// WHAT IT IS. A per-team strength number in POINTS vs an average FBS team:
//   1. ESPN FPI when the app can read it (cfbFpi — a probe over candidate
//      URLs; unverified from the sandbox, self-diagnosing like the VSiN scrape),
//   2. else CONFERENCE TIER prior + the team's own scoring margin, discounted
//      for FCS teams whose margin was earned against FCS competition.
// Margin = R_home − R_away + CFB_HFA, then pHome = Φ(margin / PD_SD.cfb).
// Margin is PRIMARY and unbounded; probability is derived and saturates on
// its own — the reverse of projMarginFor, and the reason the 33.9-pt ceiling
// no longer exists for CFB. It also sidesteps MODEL_SHRINK on the margin side.
//
// ⚠️ THE CONSTANTS ARE MATCHED TO THE MARKET, NOT FITTED TO RESULTS. Tier
// gaps were set so the model's margin lands near the book's on the owner's 19
// week-1/2 games by matchup type (P4 vs FCS 44.7, n=5 · P4 vs G5 33.1, n=11 ·
// P4 vs P4 17.5, n=2), with a ranked team's own margin supplying the rest.
// That gets the model to price a cupcake like a cupcake; whether it beats the
// number is what the ATS record will say. REFIT from `sportshub:marginbias`
// (the v204 instrument — every priced game, not just picks) at the 1 Oct read.
// Never refit on the ATS picks this produces.
const CFB_TIER_PTS = { p4: 12, g5: 0, fcs: -12 };   // prior, vs a G5-average team
const CFB_MARGIN_K = { fbs: 0.6, fcs: 0.3 };        // how much of a team's own pdpg counts
const CFB_HFA = 3;                                   // home field, points
const CFB_SHARP_PTS = 3;                             // per sharpSplit unit (±1.5 max → ±4.5 pts)
const CFB_FORM_K = 0.25;                             // last-5 margin gap → points
// Conference NAMES → tier. Regexes over ESPN's standings/group names, so a
// realignment renames nothing here. FBS Independents are G5 except Notre Dame.
const CFB_P4_RE = /\b(sec|southeastern|big ten|big 10|b1g|acc|atlantic coast|big 12|big xii)\b/i;
const CFB_ND_RE = /notre dame/i;
function cfbTierFromName(confName, teamName) {
  if (CFB_ND_RE.test(teamName || '')) return 'p4';
  if (!confName) return null;
  if (/\bfcs\b|football championship/i.test(confName)) return 'fcs';
  if (CFB_P4_RE.test(confName)) return 'p4';
  return 'g5';
}
// One standings pull → team id → conference name, cached 6h. Any FBS team is
// in it; a team ABSENT from FBS standings is FCS. That absence is the signal.
let cfbConfMapP = null;
async function cfbConfMap() {
  if (cfbConfMapP) return cfbConfMapP;
  cfbConfMapP = (async () => {
    const byId = new Map(), byName = new Map();
    try {
      const rows = normStandings(await fetchJSON(`${CORE}/football/college-football/standings?level=3`, 6 * 3600000));
      rows.forEach((r) => {
        const conf = [r.league, r.group, r.division].filter(Boolean).join(' / ');
        if (r.id) byId.set(String(r.id), conf);
        if (r.team) byName.set(String(r.team).toLowerCase(), conf);
      });
    } catch (_) {}
    return { byId, byName, ok: byId.size > 0 };
  })();
  return cfbConfMapP;
}
// ESPN FPI probe. Candidate URLs in order; the first that parses wins. Parsed
// generically: any object carrying a team id and a numeric stat whose name
// mentions FPI. ⚠️ UNVERIFIED — the sandbox cannot reach ESPN. The result
// records which URL answered (`src`) so the card can say so, and an empty
// result is an honest "no FPI", not an error.
const CFB_FPI_URLS = [
  (yr) => `https://site.web.api.espn.com/apis/v2/sports/football/college-football/powerindex?season=${yr}&region=us&lang=en`,
  (yr) => `https://site.web.api.espn.com/apis/fitt/v3/sports/football/college-football/powerindex?season=${yr}`,
  (yr) => `${SITE}/football/college-football/powerindex?season=${yr}`,
];
let cfbFpiP = null;
async function cfbFpi() {
  if (cfbFpiP) return cfbFpiP;
  cfbFpiP = (async () => {
    const yr = footballSeason();
    for (const mk of CFB_FPI_URLS) {
      const url = mk(yr);
      let json = null;
      try { json = await fetchJSON(url, 6 * 3600000); } catch (_) { continue; }
      const map = new Map();
      const walk = (o, depth) => {
        if (!o || typeof o !== 'object' || depth > 6) return;
        if (Array.isArray(o)) { o.forEach((x) => walk(x, depth + 1)); return; }
        const tid = o.team?.id ?? o.teamId ?? (o.id != null && o.stats ? o.id : null);
        if (tid != null) {
          const stats = o.stats || o.categories || o.powerIndexes || o.values || [];
          const list = Array.isArray(stats) ? stats : Object.entries(stats).map(([name, value]) => ({ name, value }));
          for (const st of list) {
            const nm = `${st.name || ''} ${st.abbreviation || ''} ${st.displayName || ''}`;
            if (/\bfpi\b/i.test(nm) && !/rank|proj|win|loss|pct/i.test(nm)) {
              const v = Number(st.value ?? st.displayValue);
              if (isFinite(v)) { map.set(String(tid), v); break; }
            }
          }
        }
        Object.values(o).forEach((v) => walk(v, depth + 1));
      };
      walk(json, 0);
      if (map.size >= 50) return { map, src: url, ok: true };
    }
    return { map: new Map(), src: null, ok: false };
  })();
  return cfbFpiP;
}
// The rating for one side of a game. Returns { r, tier, src } or null.
//   src: 'fpi' | 'tier'.  `prof` is the teamProfile (may be null → FCS-ish).
async function cfbRating(team, prof) {
  const fpi = await cfbFpi();
  if (fpi.ok && team?.id != null && fpi.map.has(String(team.id))) {
    return { r: fpi.map.get(String(team.id)), tier: null, src: 'fpi' };
  }
  const cm = await cfbConfMap();
  let confName = null;
  if (team?.id != null && cm.byId.has(String(team.id))) confName = cm.byId.get(String(team.id));
  else if (team?.name && cm.byName.has(team.name.toLowerCase())) confName = cm.byName.get(team.name.toLowerCase());
  // Absence from a potentially partial feed is UNKNOWN, never proof of FCS.
  const tier = cfbTierFromName(confName, team?.name);
  const own = prof?.pdpg != null && isFinite(prof.pdpg) ? prof.pdpg : 0;
  const k = tier === 'fcs' ? CFB_MARGIN_K.fcs : CFB_MARGIN_K.fbs;
  return { r: (CFB_TIER_PTS[tier] ?? 0) + k * own, tier, src: tier ? 'tier' : 'unknown', conf: confName };
}
// ======================= end CFB team rating ===============================
// Φ — standard normal CDF (Abramowitz–Stegun 7.1.26, |ε| < 1.5e-7). The
// inverse of invNorm below; v205 needs the forward direction because CFB now
// derives its win probability FROM a projected margin instead of the reverse.
function normCdf(x) {
  if (!isFinite(x)) return x > 0 ? 1 : 0;
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
// Inverse standard normal (Acklam's rational approximation, |ε| < 1.15e-9 —
// far more precision than a point spread needs, and it's short).
function invNorm(p) {
  if (!(p > 0 && p < 1)) return 0;
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02,
             1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02,
             6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00,
             -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const pl = 0.02425;
  let q, r;
  if (p < pl) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
           ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
            ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  q = p - 0.5; r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
         (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
// Model's projected home margin in points (positive = home wins by that many).
// ⚠️ pHome is clamped to [0.02, 0.98], so the margin has a HARD CEILING:
// 33.9 points in CFB, 27.7 in the NFL. Past that the model is pinned, not
// measuring — see `marginSat` in predictGame and the guard in atsCall.
// (A declaration, not a const arrow, so the test harness can reach it on
// `window` like the other model functions.)
function projMarginFor(sport, pHome) {
  if (pHome == null || !isFinite(pHome)) return null;
  return Math.round((PD_SD[sport] || 13.5) * invNorm(clamp(pHome, 0.02, 0.98)) * 10) / 10;
}
// NFL cap note: the NFL side of the model has NO validated calibration data yet
// (every graded NFL pick predates both the confidence meta and the v138
// look-ahead fix), and the biggest market favorites only win ~90%. 85 is a
// principled ceiling until this season produces a clean graded sample.

// --- Sharp money (v160) ---------------------------------------------------
// DraftKings publishes two different numbers per side: bets% (share of
// TICKETS) and handle% (share of DOLLARS). When dollars run well ahead of
// tickets, the average wager on that side is far bigger than on the other —
// a handful of large bettors against a crowd of small ones. That divergence is
// the one piece of market information the posted price hasn't necessarily
// absorbed yet, which is why the Game Report has flagged it since v88. This
// folds it into the pick itself instead of only showing it. v231 exception:
// NFL records the hypothetical direction/size for evaluation but gives it zero
// prediction weight until the coverage and result sample is real.
// Deliberately small. The signal is real but modest (money-side edges measure
// a couple of points, not ten), it rides a free scrape that can go stale, and
// it has ZERO graded history in this app. So every pick records how far the
// nudge moved it (`sh` in the tally) and the Report Card slices the record by
// it — measure first, fit later, the same order v159 set for totals.
const SHARP_MIN_DIV = 7;    // handle% − bets% must clear this to count (matches sharpSignals' display threshold)
const SHARP_DIV_SCALE = 20; // 20 points past the deadband = one full unit
const SHARP_MAX_UNITS = 1.5;
// Orient a game's DK moneyline splits toward the HOME side. null when the row
// is missing, unparseable, or the divergence sits inside the deadband.
function sharpSplit(sp) {
  if (!sp) return null;
  const div = (s) => {
    if (s?.ml_handle == null || s?.ml_bets == null) return null;
    const h = Number(s.ml_handle), b = Number(s.ml_bets);
    return isFinite(h) && isFinite(b) && h >= 0 && h <= 100 && b >= 0 && b <= 100 ? h - b : null;
  };
  const dh = div(sp.home), da = div(sp.away);
  if (dh == null && da == null) return null;
  // Each column sums to ~100, so the two sides mirror each other; averaging
  // them cancels the per-cell rounding the scrape introduces.
  const d = dh == null ? -da : da == null ? dh : (dh - da) / 2;
  if (!isFinite(d)) return null;
  const mag = Math.abs(d) - SHARP_MIN_DIV;
  if (mag <= 0) return null; // inside the deadband: normal noise, not a signal
  return { d, units: clamp(Math.sign(d) * (mag / SHARP_DIV_SCALE), -SHARP_MAX_UNITS, SHARP_MAX_UNITS) };
}

// beforeDate (v138): when profiling for a PREDICTION, only games that finished
// strictly before the predicted game may count. Without it a game that's
// already final fed its own result (and every later game) back into the model
// that then graded it — the record looked far better than the model's true
// forward accuracy. Omit the arg for display uses (season trends), where the
// full schedule is what you want.
// Preseason (season type 1 — NFL preseason, MLB spring training) is practice,
// not signal: starters barely play and results don't predict anything. The
// model never counts those games. Shape of the marker varies by feed.
function isPreseasonEv(ev) {
  const t = ev?.seasonType?.type ?? ev?.seasonType?.id ?? ev?.season?.type;
  return Number(t) === 1;
}
async function teamProfile(sport, teamId, beforeDate) {
  if (!teamId) return null;
  const path = LEAGUES[sport].espnPath;
  const scheduleURL = `${SITE}/${path}/teams/${teamId}/schedule`;
  // ESPN's default schedule drops the regular season once a football team's postseason starts, and a
  // January bowl or playoff game belongs to the season that kicked off last fall. From December on, ask
  // for both parts of the right season (MLB already does). Keep identical to profile() in sports-hub-ai.
  const day = new Date(beforeDate || Date.now()), month = day.getUTCMonth(), football = sport === 'cfb' || sport === 'nfl';
  const seasonYear = day.getUTCFullYear() - (football && month < 6 ? 1 : 0);
  let data;
  if (sport === 'mlb' || (football && (month === 11 || month < 2))) {
    const [regular, postseason] = await Promise.all([2, 3].map(type => fetchJSON(`${scheduleURL}?season=${seasonYear}&seasontype=${type}`, 3 * 3600000).catch(() => null)));
    if (!regular) return null;
    data = SportsHubFootballResearch.mergeSchedules(regular, postseason);
  } else data = await fetchJSON(scheduleURL, 3 * 3600000).catch(() => null);
  const cut = beforeDate ? new Date(beforeDate).getTime() : null;
  const parse = (payload) => {
    const out = [];
    (payload?.events || []).forEach((ev) => {
      const comp = ev.competitions?.[0]; if (!comp?.status?.type?.completed) return;
      if (isPreseasonEv(ev)) return;
      if (cut != null) { const t = new Date(ev.date).getTime(); if (!(t < cut)) return; }
      const me = (comp.competitors || []).find((c) => String(c.team?.id) === String(teamId));
      const opp = (comp.competitors || []).find((c) => String(c.team?.id) !== String(teamId));
      const ms = Number(me?.score?.value ?? me?.score?.displayValue);
      const os = Number(opp?.score?.value ?? opp?.score?.displayValue);
      if (!me || isNaN(ms) || isNaN(os)) return;
      out.push({ date: ev.date, margin: ms - os, pf: ms, pa: os, home: me.homeAway === 'home', win: me.winner === true || ms > os });
    });
    out.sort((a, b) => new Date(a.date) - new Date(b.date));
    return out;
  };
  const games = parse(data);
  // Early-season blend (model path only — beforeDate is passed): with fewer
  // than 6 real games the current sample is mostly noise (and week 1 is empty),
  // so last season's full record is blended in, fading out as games arrive and
  // capped below full weight because rosters turn over. Display callers omit
  // beforeDate and get the pure current season.
  let prior = null, priorW = 0;
  if (beforeDate && games.length < 6) {
    const yr = Number(data?.season?.year) || seasonYear;
    const pdata = await fetchJSON(`${SITE}/${path}/teams/${teamId}/schedule?season=${yr - 1}${sport === 'mlb' ? '&seasontype=2' : ''}`, 6 * 3600000).catch(() => null);
    const pg = parse(pdata);
    if (pg.length >= 8) {
      const psum = (f) => pg.reduce((s, g) => s + f(g), 0) / pg.length;
      prior = { winPct: psum((g) => (g.win ? 1 : 0)), pdpg: psum((g) => g.margin), ppg: psum((g) => g.pf), papg: psum((g) => g.pa) };
      priorW = ((6 - games.length) / 6) * 0.75;
    }
  }
  if (!games.length && !prior) return null;
  const gp = games.length;
  const mix = (cur, pv) => (prior ? (gp ? cur * (1 - priorW) + pv * priorW : pv) : cur);
  const sum = (f) => (gp ? games.reduce((s, g) => s + f(g), 0) : 0);
  const recent = games.slice(-5);
  let wsum = 0, wtot = 0;
  recent.forEach((g, i) => { const w = i + 1; wsum += g.margin * w; wtot += w; });
  const homeG = games.filter((g) => g.home), roadG = games.filter((g) => !g.home);
  const wp = (arr) => (arr.length ? arr.filter((g) => g.win).length / arr.length : null);
  const last10arr = games.slice(-10);
  const last10 = { w: last10arr.filter((g) => g.win).length, l: last10arr.filter((g) => !g.win).length };
  // current streak: + for wins, - for losses
  let streak = 0;
  for (let i = gp - 1; i >= 0; i--) { const w = games[i].win; if (i === gp - 1) { streak = w ? 1 : -1; } else if ((w && streak > 0) || (!w && streak < 0)) { streak += w ? 1 : -1; } else break; }
  return {
    gp,
    winPct: mix(gp ? sum((g) => (g.win ? 1 : 0)) / gp : 0, prior?.winPct),
    pdpg: mix(gp ? sum((g) => g.margin) / gp : 0, prior?.pdpg),
    ppg: mix(gp ? sum((g) => g.pf) / gp : 0, prior?.ppg),
    papg: mix(gp ? sum((g) => g.pa) / gp : 0, prior?.papg),
    form: wtot ? wsum / wtot : 0,
    homeWP: wp(homeG),
    roadWP: wp(roadG),
    homeGP: homeG.length,
    roadGP: roadG.length,
    last10, streak,
    lastDate: gp ? games[gp - 1].date : null,
    blended: priorW > 0, // record/margin partly from last season (early weeks)
  };
}

// Pull a numeric stat from a probable pitcher's stat line.
function statVal(arr, keys) {
  const s = (arr || []).find((x) => {
    const a = (x.abbreviation || '').toUpperCase(), n = (x.name || '').toLowerCase();
    return keys.some((k) => a === k.toUpperCase() || n === k.toLowerCase() || (k.length > 3 && n.includes(k.toLowerCase())));
  });
  if (!s) return null;
  return AI_MATH.number(s.displayValue ?? s.value);
}
const BBCORE = 'https://sports.core.api.espn.com/v2/sports/baseball/leagues/mlb';
const ops3 = (v) => v.toFixed(3).replace(/^0/, ''); // 0.790 -> ".790"
// Team OPS from ESPN's core baseball stats — best available proxy for lineup
// hitting, since posted starting-lineup OPS isn't reliably public pregame.
async function teamOPS(teamId) {
  if (!teamId) return null;
  const data = await safeJSON(`${BBCORE}/seasons/${new Date().getFullYear()}/types/2/teams/${teamId}/statistics`, 6 * 3600000);
  for (const c of (data?.splits?.categories || [])) {
    const s = (c.stats || []).find((x) => (x.abbreviation || '').toUpperCase() === 'OPS' || /on-base plus slugging/i.test(x.displayName || x.name || ''));
    if (s) { const v = Number(s.value ?? s.displayValue); if (!isNaN(v)) return v; }
  }
  return null;
}

const ops3n = (v) => { const n = parseFloat(v); return isNaN(n) ? (v ?? '') : ops3(n); };
// Top 3 hitters by OPS for a team (with AVG/HR/RBI when available), injured out.
async function topHitters(teamId, n = 3) {
  if (!teamId) return [];
  const y = new Date().getFullYear();
  const [lead, roster] = await Promise.all([
    safeJSON(`${BBCORE}/seasons/${y}/types/2/teams/${teamId}/leaders`, 6 * 3600000),
    safeJSON(`${SITE}/baseball/mlb/teams/${teamId}/roster`, 6 * 3600000),
  ]);
  const info = {};
  (roster?.athletes || []).forEach((grp) => (grp.items || grp.athletes || [grp]).forEach((a) => {
    if (!a?.id) return;
    const stat = `${a.status?.name || a.status?.type || a.status?.abbreviation || ''}`;
    const injured = (Array.isArray(a.injuries) && a.injuries.length > 0) || /injur|^il$|\bil\b|day-to-day|out|\d+-day/i.test(stat);
    info[a.id] = { name: a.displayName || a.fullName, injured };
  }));
  const cats = lead?.categories || [];
  const findCat = (re) => cats.find((c) => re.test(`${c.abbreviation || ''}|${c.name || ''}|${c.displayName || ''}`));
  const map = { ops: findCat(/ops/i), avg: findCat(/batting average|^avg$/i), hr: findCat(/home runs|^hr$|homeruns/i), rbi: findCat(/\brbi\b|runs batted/i) };
  if (!map.ops) return [];
  const players = {};
  Object.entries(map).forEach(([k, c]) => (c?.leaders || []).forEach((L) => {
    const id = refId(L.athlete?.$ref); if (!id) return;
    (players[id] = players[id] || { id })[k] = L.displayValue ?? L.value;
  }));
  return Object.values(players)
    .map((p) => ({ ...p, name: info[p.id]?.name || '', injured: info[p.id]?.injured }))
    .filter((p) => p.name && p.ops != null && !p.injured)
    .sort((a, b) => parseFloat(b.ops) - parseFloat(a.ops))
    .slice(0, n);
}
function hittersHTML(g, ht, at) {
  const line = (p) => {
    const extra = [p.avg != null ? `${ops3n(p.avg)} AVG` : '', p.hr != null ? `${p.hr} HR` : '', p.rbi != null ? `${p.rbi} RBI` : ''].filter(Boolean).join(' · ');
    return `<div class="hit-row"><span class="hit-n">${esc(p.name)}</span><span class="hit-s">${ops3n(p.ops)} OPS${extra ? ' · ' + esc(extra) : ''}</span></div>`;
  };
  const block = (label, arr) => `<div class="hit-team">${label}</div>${arr.length ? arr.map(line).join('') : '<div class="ai-why">Not available</div>'}`;
  return `<div class="md-section-title">Top 3 Hitters (OPS · healthy)</div>${block(g.away.abbr || 'Away', at)}${block(g.home.abbr || 'Home', ht)}`;
}
// Projected starting pitchers with their key stats (from the scoreboard feed).
function startersHTML(g) {
  const sp = (side) => {
    const p = side.probables?.[0]; if (!p) return null;
    const a = p.athlete || {};
    const era = statVal(p.statistics, ['ERA', 'earnedRunAverage']);
    const whip = statVal(p.statistics, ['WHIP', 'walksHitsPerInningPitched']);
    const k = statVal(p.statistics, ['K', 'SO', 'strikeouts']);
    const get = (keys) => { const s = (p.statistics || []).find((x) => keys.includes((x.abbreviation || '').toUpperCase()) || keys.includes(x.name)); return s ? (s.displayValue ?? s.value) : null; };
    const wl = get(['W-L', 'wins-losses', 'record']);
    const bits = [era != null ? `${era.toFixed(2)} ERA` : '', whip != null ? `${whip.toFixed(2)} WHIP` : '', wl ? `${wl}` : '', k != null ? `${k} K` : ''].filter(Boolean).join(' · ');
    return { name: a.displayName || a.shortName || 'TBD', bits: bits || 'season stats pending' };
  };
  const h = sp(g.home), a = sp(g.away);
  if (!h && !a) return '<div class="md-section-title">Projected Starters</div><div class="ai-why">Not announced yet.</div>';
  const row = (label, p) => p ? `<div class="hit-row"><span class="hit-n">${label} · ${esc(p.name)}</span><span class="hit-s">${esc(p.bits)}</span></div>` : '';
  return `<div class="md-section-title">Projected Starters</div>${row(g.away.abbr || 'Away', a)}${row(g.home.abbr || 'Home', h)}`;
}

// Probable starter's recent form: last 3 starts aggregated from the gamelog
// (a 4.20-season-ERA arm on a three-gem heater is a different bet). Needs a
// real recent sample (12+ outs) or it stays silent.
async function starterForm(athleteId, beforeDate) {
  if (!athleteId) return null;
  const games = await athleteGamelog('mlb', athleteId).catch(() => null);
  if (!games || !games.length) return null;
  // Same look-ahead guard as teamProfile: a start that happened after the game
  // being predicted can't inform that prediction (v138).
  const cut = beforeDate ? new Date(beforeDate).getTime() : null;
  const recent = games.filter((g) => g.date && !isNaN(g.date) && (cut == null || Number(g.date) < cut))
    .sort((a, b) => b.date - a.date).slice(0, 3);
  let er = 0, o = 0, bb = 0, h = 0;
  recent.forEach((g) => {
    const d = g.dict;
    er += gv(d, 'earnedruns', 'er');
    o += ipToOuts(gvRaw(d, 'inningspitched', 'ip', 'innings'));
    bb += gv(d, 'walks', 'bb', 'baseonballs');
    h += gv(d, 'hits', 'h');
  });
  if (o < 12) return null;
  return { era: (er * 27) / o, whip: ((bb + h) * 3) / o, starts: recent.length };
}

// Player-matchup signal: MLB starting pitchers (season ERA/WHIP + last-3-starts
// form) and team OPS; football/basketball key player. Returns weighted factors
// + display notes.
async function starterSeasonStats(probable, date) {
  const supplied = probable?.statistics || [];
  if (!probable?.athlete?.id) return supplied;
  const year = new Date(date || Date.now()).getUTCFullYear();
  const data = await safeJSON(`${BBCORE}/seasons/${year}/types/2/athletes/${encodeURIComponent(probable.athlete.id)}/statistics`, 6 * 3600000);
  // Pitching only: fielding also exposes catcherERA, which must not win a
  // loose name match. Supplied scoreboard stats are retained as fallbacks.
  const stats = data?.splits?.categories?.find((c) => c.name === 'pitching')?.stats || [];
  return [...stats, ...supplied];
}
async function matchupFactor(sport, g) {
  const notes = [], factors = [];
  let starters = null; // { hERA, aERA } — surfaced so predictGame can price the total
  if (sport === 'mlb') {
    const hp = g.home.probables?.[0], ap = g.away.probables?.[0];
    const hn = hp?.athlete?.displayName || hp?.athlete?.shortName;
    const an = ap?.athlete?.displayName || ap?.athlete?.shortName;
    if (hn && an) {
      const [hStats, aStats] = await Promise.all([
        starterSeasonStats(hp, g.date).catch(() => hp.statistics || []),
        starterSeasonStats(ap, g.date).catch(() => ap.statistics || []),
      ]);
      // 🚨 v204 — shrink each starter's ERA toward the league starter anchor
      // by how much he has actually pitched. A 13.50 ERA two starts into a
      // season was going straight into the total as ~+5.5 runs and into the
      // starter factor as a 2-unit edge — that is how a 17.3-run projection
      // got tagged a best bet. Bayesian shrink: (IP·ERA + K·anchor)/(IP + K),
      // K = SP_ERA_PRIOR_IP innings. IP comes from the probables feed when it
      // carries it; failing that, decisions (W+L) × ~6 innings is the proxy;
      // failing both, the prior alone — which is the honest read on a pitcher
      // we know nothing about. Raw ERA stays in the note so the card still
      // shows what ESPN says; only the MODEL sees the shrunk number.
      const hERAraw = statVal(hStats, ['ERA', 'earnedRunAverage']);
      const aERAraw = statVal(aStats, ['ERA', 'earnedRunAverage']);
      const hERA = shrinkERA(hERAraw, hStats);
      const aERA = shrinkERA(aERAraw, aStats);
      const hWHIP = statVal(hStats, ['WHIP', 'walksHitsPerInningPitched']);
      const aWHIP = statVal(aStats, ['WHIP', 'walksHitsPerInningPitched']);
      const hIP = AI_MATH.innings(statVal(hStats, ['IP', 'inningsPitched', 'innings']));
      const aIP = AI_MATH.innings(statVal(aStats, ['IP', 'inningsPitched', 'innings']));
      if (hIP == null || aIP == null) notes.push('Starter innings unavailable — ERA falls back to the league prior, not an estimated sample');
      const fmt = (era, whip) => [era != null ? `${era} ERA` : '', whip != null ? `${whip} WHIP` : ''].filter(Boolean).join(', ');
      notes.push(`SP: ${hn}${fmt(hERAraw, hWHIP) ? ` (${fmt(hERAraw, hWHIP)})` : ''} vs ${an}${fmt(aERAraw, aWHIP) ? ` (${fmt(aERAraw, aWHIP)})` : ''}`);
      starters = { hERA, aERA, hERAraw, aERAraw, hIP, aIP, hWHIP, aWHIP,
        homeId: hp.athlete.id, awayId: ap.athlete.id }; // for totals and immutable feature evidence
      const parts = [];
      if (hERA != null && aERA != null) parts.push(clamp((aERA - hERA) / 1.5, -2, 2)); // lower ERA = home edge
      if (hWHIP != null && aWHIP != null) parts.push(clamp((aWHIP - hWHIP) / 0.25, -2, 2)); // lower WHIP = home edge
      // Starting pitching is the dominant driver of an MLB game — weighted up
      // (0.24 → 0.42) so a real ERA edge outweighs the standard home tick.
      if (parts.length) factors.push({ label: 'Starting pitcher', c: MLB_MATCH_W.sp * (parts.reduce((s, v) => s + v, 0) / parts.length), detail: 'ERA/WHIP edge' });
      // recent form on top of the season line (about half the season-stat weight)
      const [hForm, aForm] = await Promise.all([starterForm(hp?.athlete?.id, g.date), starterForm(ap?.athlete?.id, g.date)]);
      if (hForm && aForm) {
        notes.push(`SP form (L3): ${hn} ${hForm.era.toFixed(2)} ERA vs ${an} ${aForm.era.toFixed(2)} ERA`);
        const fparts = [clamp((aForm.era - hForm.era) / 2.0, -2, 2), clamp((aForm.whip - hForm.whip) / 0.35, -2, 2)];
        factors.push({ label: 'SP recent form', c: MLB_MATCH_W.spForm * (fparts.reduce((s, v) => s + v, 0) / fparts.length), detail: `L3 starts: ${hForm.era.toFixed(2)} vs ${aForm.era.toFixed(2)} ERA` });
      }
    }
    const [hOPS, aOPS] = await Promise.all([teamOPS(g.home.id), teamOPS(g.away.id)]);
    if (hOPS != null && aOPS != null) {
      notes.push(`Team OPS: ${ops3(hOPS)} vs ${ops3(aOPS)}`);
      factors.push({ label: 'Team OPS', c: MLB_MATCH_W.ops * clamp((hOPS - aOPS) / 0.05, -2, 2), detail: `${ops3(hOPS)} vs ${ops3(aOPS)}` }); // higher OPS = home edge
    }
  } else {
    const key = (lead) => {
      const cat = (lead || []).find((x) => /passing|rating|points|qb/i.test(`${x.name}${x.displayName}`));
      const top = cat?.leaders?.[0];
      return top ? { name: top.athlete?.displayName || top.athlete?.shortName, val: top.displayValue } : null;
    };
    const h = key(g.home.leaders), a = key(g.away.leaders);
    if (h && a) notes.push(`${sport === 'nfl' || sport === 'cfb' ? 'QB' : 'Leader'}: ${h.name} (${h.val}) vs ${a.name} (${a.val})`);
  }
  return { factors, notes, starters };
}

// opts.splits (v160) = this game's DraftKings bets%/handle% row, when the
// betting backend answered in time. Optional by design: every caller must work
// without it, and the pick simply loses the sharp-money factor.
let forecastRecoverySync = null;
async function restoreForecast(sport, g) {
  const lock = globalThis.SportsHubForecastLock;
  const live = globalThis.SportsHubNFLLive;
  const version = sport === 'nfl' && live && Date.parse(g.date) >= Date.parse(live.ACTIVATED_AT) ? live.VERSION : null;
  let saved = lock.read(sport, g, version) || lock.recover(sport, g, { ...getPending(), ...getTally(), ...(globalThis.SportsHubCloudAI?.maps()?.pending || {}) }, version);
  if (!saved && globalThis.SportsHubCloudAI) {
    forecastRecoverySync ||= globalThis.SportsHubCloudAI.sync().catch(() => null).finally(() => { forecastRecoverySync = null; });
    await forecastRecoverySync;
    saved = lock.recover(sport, g, { ...getPending(), ...getTally(), ...(globalThis.SportsHubCloudAI?.maps()?.pending || {}) }, version);
  }
  if (!saved && globalThis.SportsHubCloudAI?.eventRows) {
    const cloud = globalThis.SportsHubCloudAI;
    const rows = await cloud.eventRows(sport,g.id).catch(() => []);
    saved = lock.recover(sport,g,cloud.recordsFor(rows,version || modelVersionFor(sport)),version);
  }
  return saved ? { ...saved.prediction, locked: true, lockedAt:saved.at, lockedSource:saved.source,
    lockedOdds:saved.odds, lockedReport:saved.report || null, lockedProbabilities:saved.probabilities || {} } : null;
}
async function predictGame(sport, g, opts) {
  // v402: no forecast, new or restored, until ESPN names both teams. With no `p`, nothing is saved either.
  if (globalThis.SportsHubKnownTeams?.both(g) === false) return null;
  const lock = globalThis.SportsHubForecastLock;
  if (!lock.eligible(g)) return restoreForecast(sport, g);
  const p = await computePregamePrediction(sport, g, opts);
  // A request started before kickoff may finish afterward. Never capture it.
  if (!lock.eligible(g)) return restoreForecast(sport, g);
  /* v307: a failed live recompute must not hide a forecast that already
     exists. The browser's NFL path needs ESPN depth charts the scheduled
     collector can read but a phone sometimes cannot; when it comes back empty,
     show the official pregame forecast the collector saved (cloud or device),
     labelled as saved. It is never re-captured as a fresh device read. */
  if (!p) {
    const saved = await restoreForecast(sport, g).catch(() => null);
    return saved ? { ...saved, savedFallback: true } : null;
  }
  const info = normOdds(g.odds, g.home.name, g.away.name, g.home.abbr, g.away.abbr);
  const r = {g,sport,p,info,atsR:atsRead(sport,g,p,info),totR:totalRead(sport,p,info,true)};
  lock.capture(sport,g,p,info,{spread:marketProbabilityFor(r,'spread'),total:marketProbabilityFor(r,'total')});
  return p;
}
async function computePregamePrediction(sport, g, opts) {
  if (sport === 'nfl') return globalThis.SportsHubNFLLiveClient?.predict(g) || null;
  if (sport === 'cbb') return globalThis.SportsHubCBB.browser(await globalThis.SportsHubCBB.load(g, url => fetchJSON(url, 5 * 60000)), g);
  if (sport === 'nba') return globalThis.SportsHubNBA.browser(await globalThis.SportsHubNBA.load(g, url => fetchJSON(url, 5 * 60000)), g);
  const [hf, af] = await Promise.all([teamProfile(sport, g.home.id, g.date), teamProfile(sport, g.away.id, g.date)]);
  const scale = PD_SCALE[sport] || 5;
  const w = MODEL_W[sport] || MODEL_W.default;
  const factors = []; // { label, c (log-odds toward home), detail }
  let z = 0;
  const add = (label, c, detail) => {
    if (g.neutralSite && (label === 'Home field' || label === 'Home/road split')) return;
    if (c && isFinite(c)) { z += c; factors.push({ label, c, detail }); }
  };

  let nflFeatures = null;
  if (hf && af && sport === 'nfl' && NFL_FIT) {
    const splitShrink = clamp(Math.min(hf.homeGP ?? 0, af.roadGP ?? 0) / 10, 0, 1);
    const split = (hf.homeWP != null && af.roadWP != null)
      ? splitShrink * (hf.homeWP - af.roadWP) : 0;
    const day = 86400000;
    const hr = g.date && hf.lastDate ? clamp(Math.round((new Date(g.date) - new Date(hf.lastDate)) / day), 0, 10) : null;
    const ar = g.date && af.lastDate ? clamp(Math.round((new Date(g.date) - new Date(af.lastDate)) / day), 0, 10) : null;
    const rest = hr != null && ar != null ? clamp(hr - ar, -5, 5) : 0;
    nflFeatures = {
      record: hf.winPct - af.winPct,
      margin: clamp((hf.pdpg - af.pdpg) / PD_SCALE.nfl, -3, 3),
      form: clamp((hf.form - af.form) / PD_SCALE.nfl, -3, 3),
      split: g.neutralSite ? 0 : split, rest, neutral: !!g.neutralSite,
    };
    const det = {
      home: 'historical NFL home edge',
      record: `${(hf.winPct * 100).toFixed(0)}% vs ${(af.winPct * 100).toFixed(0)}% win`,
      margin: `${hf.pdpg >= 0 ? '+' : ''}${hf.pdpg.toFixed(1)} vs ${af.pdpg >= 0 ? '+' : ''}${af.pdpg.toFixed(1)} per game`,
      form: `last 5: ${hf.form >= 0 ? '+' : ''}${hf.form.toFixed(1)} vs ${af.form >= 0 ? '+' : ''}${af.form.toFixed(1)}`,
      split: hf.homeWP != null && af.roadWP != null
        ? `home ${(hf.homeWP * 100).toFixed(0)}% vs road ${(af.roadWP * 100).toFixed(0)}%${splitShrink < 1 ? ' (small sample, damped)' : ''}`
        : 'split unavailable',
      rest: hr != null && ar != null ? `${hr}d vs ${ar}d rest` : 'rest unavailable',
    };
    const labels = { home: 'Home field', record: 'Record', margin: 'Scoring margin', form: 'Recent form', split: 'Home/road split', rest: 'Rest' };
    NFL_FIT.moneylineContributions(nflFeatures).forEach((f) => add(labels[f.key] || f.label, f.value, det[f.key]));
  } else if (hf && af) {
    add('Record', w.record * (hf.winPct - af.winPct), `${(hf.winPct * 100).toFixed(0)}% vs ${(af.winPct * 100).toFixed(0)}% win`);
    add('Scoring margin', w.margin * clamp((hf.pdpg - af.pdpg) / scale, -3, 3), `${hf.pdpg >= 0 ? '+' : ''}${hf.pdpg.toFixed(1)} vs ${af.pdpg >= 0 ? '+' : ''}${af.pdpg.toFixed(1)} per game`);
    add('Recent form', w.form * clamp((hf.form - af.form) / scale, -3, 3), `last 5: ${hf.form >= 0 ? '+' : ''}${hf.form.toFixed(1)} vs ${af.form >= 0 ? '+' : ''}${af.form.toFixed(1)}`);
    if (hf.homeWP != null && af.roadWP != null) {
      // A 3-1 home record says almost nothing — blend the split with the
      // generic home edge until both sides have ~10 games of sample.
      const shrink = clamp(Math.min(hf.homeGP ?? 0, af.roadGP ?? 0) / 10, 0, 1);
      // 🚨 The split used to REPLACE the home edge once it had a full sample,
      // and a raw home%-minus-road% is not a home-field term — for two average
      // teams it is the league's own home/road gap (~.530 vs .470 in MLB), so
      // it delivered 0.7 * 0.06 = 51.0% where reality is ~53%. Mid-season the
      // model therefore gave home teams a 1-point edge instead of 3, and the
      // graded record shows it: near-even AWAY picks went 6-14 (30%) while the
      // same bucket's home picks went 7-6.
      // Fixed by CENTERING the split on that typical gap — so it measures how
      // much this pairing differs from a normal one — and letting the generic
      // home edge always apply. Only sports with a graded sample get this;
      // the rest keep the old path until there's evidence (see HR_GAP).
      const hrGap = HR_GAP[sport];
      if (hrGap != null) {
        add('Home/road split', w.split * shrink * ((hf.homeWP - af.roadWP) - hrGap),
          `home ${(hf.homeWP * 100).toFixed(0)}% vs road ${(af.roadWP * 100).toFixed(0)}% (vs a typical ${(hrGap * 100).toFixed(0)}-pt gap)`);
        add('Home field', w.homeEdge, 'standard home edge');
      } else {
        add('Home/road split', w.split * shrink * (hf.homeWP - af.roadWP),
          `home ${(hf.homeWP * 100).toFixed(0)}% vs road ${(af.roadWP * 100).toFixed(0)}%${shrink < 1 ? ' (small sample, damped)' : ''}`);
        if (shrink < 1) add('Home field', w.homeEdge * (1 - shrink), 'standard home edge');
      }
    } else { add('Home field', w.homeEdge, 'standard home edge'); }
    const day = 86400000;
    const hr = g.date && hf.lastDate ? clamp(Math.round((new Date(g.date) - new Date(hf.lastDate)) / day), 0, 10) : null;
    const ar = g.date && af.lastDate ? clamp(Math.round((new Date(g.date) - new Date(af.lastDate)) / day), 0, 10) : null;
    if (hr != null && ar != null && hr !== ar) add('Rest', 0.05 * clamp(hr - ar, -5, 5), `${hr}d vs ${ar}d rest`);
  } else {
    add('Home field', w.homeEdge, 'limited data — home edge only');
  }

  // player matchup (starting pitchers ERA/WHIP, team OPS, QBs)
  const mu = await matchupFactor(sport, g);
  mu.factors.forEach((f) => add(f.label, f.c, f.detail));

  // Sharp money: DK dollars-vs-tickets divergence, oriented toward the home
  // side. Goes in as an ordinary factor so the breakdown attribution below
  // stays exact and the calibration shrink applies to it like everything else
  // (a signal with no graded history should be shrunk, not exempted).
  const ss = sharpSplit(opts?.splits);
  let sharp = null, sharpC = 0, sharpMonitorC = 0;
  // NFL sharp money stays measured but cannot move a pick yet: it had zero
  // live coverage in the first graded sample and has no historical validation.
  if (ss && w.sharp) {
    const toHome = ss.d > 0;
    const t = toHome ? g.home : g.away;
    const row = (opts.splits || {})[toHome ? 'home' : 'away'] || {};
    sharpMonitorC = w.sharp * ss.units;
    // Monitor-only in every league until the feed has enough live, graded
    // coverage to justify predictive weight. This also keeps browser and
    // scheduled-cloud forecasts on the same model path.
    sharpC = 0;
    sharp = { side: t.name, abbr: t.abbr || (t.name || '').split(' ').pop(),
      handle: row.ml_handle, bets: row.ml_bets, d: Math.round(ss.d), monitor: true };
    add('Sharp money', sharpC, `${row.ml_handle}% of dollars vs ${row.ml_bets}% of bets on ${sharp.abbr}`);
  }

  // ============ 🎓 CFB is MARGIN-PRIMARY (v205) ============
  // Everything above built a log-odds sum and would have derived the margin
  // from it through projMarginFor — capped at 33.9 points, and blind to the
  // FBS/FCS gap. For college football the order is reversed: a team rating
  // produces a projected MARGIN in points (unbounded), and the win probability
  // is derived from that margin. The side factors that still deserve a say —
  // sharp money, recent form — are converted to points and added to the
  // margin, so the moneyline, the spread and the breakdown all come off ONE
  // number and can never contradict each other (the v164 rule, kept).
  let rating = null;
  if (sport === 'cfb') {
    const [hR, aR] = await Promise.all([cfbRating(g.home, hf), cfbRating(g.away, af)]);
    if (hR && aR) {
      const formPts = (hf && af) ? clamp(hf.form - af.form, -20, 20) * CFB_FORM_K : 0;
      const sharpPts = 0; // monitor-only until live CFB coverage is validated
      const gapPts = hR.r - aR.r;
      const homePts = g.neutralSite ? 0 : CFB_HFA;
      const margin = gapPts + homePts + formPts + sharpPts;
      const src = hR.src === 'fpi' && aR.src === 'fpi' ? 'fpi' : (hR.src === 'fpi' || aR.src === 'fpi') ? 'mixed' : 'tier';
      rating = { hR, aR, gapPts, homePts, formPts, sharpPts, margin, src };
    }
  }
  let shrink = MODEL_SHRINK[sport] ?? MODEL_SHRINK.default;
  let pHome;
  if (rating) {
    pHome = clamp(normCdf(rating.margin / (PD_SD.cfb || 16.5)), 0.001, 0.999);
    // Rebuild the factor list in POINTS so the attribution below still adds
    // up to the pick: z becomes the logit that produces pHome, and each
    // point-factor takes a share proportional to its points.
    const lg = Math.log(pHome / (1 - pHome));
    const fmtR = (r) => `${r.r >= 0 ? '+' : ''}${r.r.toFixed(1)}${r.tier ? ' ' + r.tier.toUpperCase() : ''}`;
    const pts = [
      ['Team rating', rating.gapPts, `${fmtR(rating.hR)} vs ${fmtR(rating.aR)} (${rating.src === 'fpi' ? 'ESPN FPI' : rating.src === 'mixed' ? 'FPI + tier' : 'conference tier + own margin'})`],
      ['Home field', rating.homePts, `${rating.homePts} pts`],
      ['Recent form', rating.formPts, hf && af ? `last 5: ${hf.form >= 0 ? '+' : ''}${hf.form.toFixed(1)} vs ${af.form >= 0 ? '+' : ''}${af.form.toFixed(1)}` : ''],
      ['Sharp money', rating.sharpPts, sharp ? `${sharp.handle}% of dollars vs ${sharp.bets}% of bets on ${sharp.abbr}` : ''],
    ];
    factors.length = 0; z = 0; sharpC = 0;
    pts.forEach(([label, v, detail]) => {
      if (!v || !isFinite(v)) return;
      const c = Math.abs(rating.margin) > 1e-6 ? lg * (v / rating.margin) : 0;
      if (label === 'Sharp money') sharpC = c;
      add(label, c, detail);
    });
    shrink = 1; // the shrink is a correction for the log-odds path; a margin in points is not shrunk
  } else {
    pHome = logistic(z * shrink);
  }
  // One probability for display, price comparisons, snapshots and calibration.
  // The prior cap used to affect only the label, not the alleged price edge.
  const cap = (CONF_CAP[sport] || CONF_CAP.default) / 100;
  pHome = clamp(pHome, 1 - cap, cap);
  const homePick = pHome >= 0.5;
  const winner = homePick ? g.home : g.away;
  const conf = clamp(Math.round((homePick ? pHome : 1 - pHome) * 100), 50, CONF_CAP[sport] || CONF_CAP.default);
  // Calibrated attribution: split the actual edge over 50% across factors in
  // proportion to each factor's log-odds, so the parts add up to the pick.
  const edge = (pHome - 0.5) * 100; // home edge in points (can be negative)
  const breakdown = factors.map((f) => {
    const pts = Math.abs(z) > 1e-6 ? (f.c / z) * edge : 0; // toward home if positive
    return { label: f.label, detail: f.detail, favor: f.c >= 0 ? g.home.name : g.away.name, pct: Math.abs(pts) };
  }).filter((b) => b.pct >= 0.1).sort((a, b) => b.pct - a.pct);
  // Projected game total: baseline is the two teams' combined-scoring rates,
  // then — for MLB — nudged by the starting pitchers vs league-average ERA, so
  // two aces project a low total instead of the teams' season average. Each
  // starter's ERA gap carries ~0.6 of a run into the total (their share of the
  // 9 innings), clamped to a sane range.
  let projTotal = hf && af && hf.ppg != null && af.ppg != null
    ? (hf.ppg + hf.papg + af.ppg + af.papg) / 2 : null;
  if (sport === 'nfl' && NFL_FIT && projTotal != null) {
    projTotal = NFL_FIT.projectedTotal(projTotal);
  }
  if (sport === 'cfb' && projTotal != null) projTotal -= CFB_TOTAL_OFFSET;
  if (sport === 'mlb' && projTotal != null) {
    if (mu.starters && mu.starters.hERA != null && mu.starters.aERA != null) {
      const adj = ((mu.starters.hERA - MLB_SP_ERA) + (mu.starters.aERA - MLB_SP_ERA)) * 0.6;
      projTotal += adj;
    }
    // Park (v138): the first month of graded totals picked OVER 17 times in 23,
    // a directional skew that a park-blind season-average total will produce —
    // it prices a game at Coors the same as one at Oracle or T-Mobile.
    const pf = MLB_PARK[(g.home.abbr || '').toUpperCase()];
    if (pf && !g.neutralSite) projTotal *= 1 + ((pf / 100) - 1) * PARK_WEIGHT;
    projTotal = clamp(projTotal, 4, 20);
  }
  // How much the sharp factor actually moved THIS pick, in probability points
  // toward the side the model landed on. Stored with every graded pick so the
  // signal can be measured on real results instead of argued about.
  if (sharp) {
    const side = (p) => (homePick ? p : 1 - p);
    const pNo = sharp.monitor ? pHome : clamp(logistic((z - sharpC) * shrink), 1 - cap, cap);
    const pWith = sharp.monitor ? clamp(logistic((z + sharpMonitorC) * shrink), 1 - cap, cap) : pHome;
    sharp.pts = Math.round((side(pWith) - side(pNo)) * 1000) / 10;
    sharp.agree = sharp.pts >= 0;
    sharp.flipped = sharp.monitor
      ? (pWith >= 0.5) !== homePick             // hypothetical only
      : (pNo >= 0.5) !== homePick;              // the nudge changed which side we took
  }
  const notes = mu.notes.slice();
  const blockedReasons = [];
  if (!(hf && af)) blockedReasons.push('Incomplete team history');
  if (sport === 'mlb' && (mu.starters?.hERA == null || mu.starters?.aERA == null)) blockedReasons.push('Both starting pitchers and ERA data are not available');
  if (sport === 'cfb' && (!rating || rating.hR.src === 'unknown' || rating.aR.src === 'unknown')) blockedReasons.push('Unverified college team classification');
  if (sport === 'cfb' && rating?.src === 'mixed') blockedReasons.push('Mixed FPI and tier scales — not validated against each other');
  if (g.neutralSite) notes.unshift('Neutral site — no home-field or home/road-split advantage applied');
  if (sharp) notes.unshift(`Sharp money${sharp.monitor ? ' (monitor only — not applied)' : ''}: ${sharp.handle}% of dollars vs ${sharp.bets}% of bets on ${sharp.side}${sharp.flipped ? ` — ${sharp.monitor ? 'would be enough' : 'enough'} to flip the model onto that side` : ''}`);
  if (hf?.blended || af?.blended) notes.unshift('Early season — record/margin blended with last season (damped)');
  if (rating) {
    const tierTxt = (r) => (r.tier ? r.tier.toUpperCase() : 'FPI');
    notes.unshift(`🎓 Rating: ${rating.src === 'fpi' ? 'ESPN FPI' : rating.src === 'mixed' ? 'FPI + conference tier' : 'conference tier + own margin'} — ${g.home.abbr || g.home.name} ${tierTxt(rating.hR)} vs ${g.away.abbr || g.away.name} ${tierTxt(rating.aR)}; model margin ${rating.margin >= 0 ? (g.home.abbr || 'home') : (g.away.abbr || 'away')} by ${Math.abs(rating.margin).toFixed(1)}`);
  }
  const fittedNFLMargin = sport === 'nfl' && NFL_FIT && nflFeatures
    ? Math.round(NFL_FIT.spreadMargin(nflFeatures) * 10) / 10 : null;
  return { winner, conf, homePick, probHome: pHome, projTotal,
    projMargin: rating ? Math.round(rating.margin * 10) / 10
      : fittedNFLMargin != null ? fittedNFLMargin : projMarginFor(sport, pHome),
    rating,
    // 🚨 The projected margin is derived from pHome, which projMarginFor
    // clamps to [0.02, 0.98] — so the margin itself has a HARD CEILING
    // (cfb 33.9 pts, nfl 27.7). Past that the model isn't measuring the
    // margin any more, it's pinned. That matters for ATS: on a CFB spread
    // above 33.9 an unguarded model would take the underdog on EVERY such
    // game, by construction rather than by reading anything. Flag it here so
    // atsCall can refuse to make a play it can't justify.
    // v205: in rating mode the margin is primary and unbounded, so it is
    // never pinned — the ceiling this flag guarded no longer exists for CFB.
    marginSat: rating || fittedNFLMargin != null ? false : (pHome >= 0.98 || pHome <= 0.02),
    breakdown, notes, sharp, thin: !(hf && af), blockedReasons,
    features: { home: hf, away: af, nfl: nflFeatures, starters: mu.starters },
    evidence: sport === 'cfb' ? 'Experimental college ratings; no out-of-sample profitability validation'
      : sport === 'mlb' ? 'Historical calibration; starter and lineup uncertainty remain'
      : 'Separate market models; betting profitability not established' };
}

// 🚨 v179: this used to say just "Pick: USC Trojans 90%", which reads as THE
// pick — so a card showing "USC to win" above and "take SJSU +37.5" in the
// report looked like the app contradicting itself. It isn't: those are two
// different bets off ONE projection ("USC by about 22"). USC by 22 wins the
// game, and USC by 22 does not cover 37.5, so both are true at once and the
// spread is where the disagreement with the book lives.
//
// So every play now names its own market, and the spread + total plays sit
// beside the moneyline instead of being scattered across two cards.
// 🤖 AI Pick — the model's read on ALL THREE markets, every time.
//
// v179 named each market, but still only listed a market when it produced a
// qualifying PLAY, so a small spread difference showed nothing here and the
// owner had to go find "no play" in the Game Report. v181: the three rows are
// always present when the book posted the number, each showing the side and
// the size of the difference, with the ones under the recording bar marked as
// reads rather than bets. Model SEA -2.9 vs book SEA -3.5 now reads
// "NE +3.5 · 0.6 pts", not silence.
function aiPickHead(pred, sport, g, info) {
  if (!pred) return '';
  const ats = (sport && g && info) ? atsRead(sport, g, pred, info) : null;
  const tot = totalRead(sport, pred, info);
  // 🌡️ Every pill is coloured by how far past that market's own bar it sits,
  // so cold → blazing means the same thing on all three rows.
  const pill = (v, edge, bar) => `<span class="ai-edge ${heatCls(edge, bar)}">${v}</span>`;

  // The moneyline's edge is its gap vs the de-vigged market, not the raw
  // confidence — a 59% pick against a book at 50% is a real disagreement,
  // the same 59% against a book at 64% is not. The number shown stays the
  // confidence (that's what it means); the colour carries the gap.
  const mlGap = info ? marketGap(pred, info) : null;
  const rows = [`<div class="ai-play"><span class="ai-mkt">Moneyline</span>
    <span class="ai-sel"><b>${esc(pred.winner.name)}</b> to win</span>
    <span class="ai-conf${mlGap == null ? '' : ` heat ${heatCls(mlGap, EDGE_BAR.edge)}`}">${pred.conf}%</span></div>`];

  if (ats) {
    rows.push(`<div class="ai-play"><span class="ai-mkt">Spread</span>
      <span class="ai-sel">${ats.pinned
        ? `<span class="bb-muted">model tops out around ${Math.abs(ats.proj).toFixed(1)} pts — can't price this number</span>`
        : `<b>${esc(ats.label)}</b>`}</span>
      ${ats.pinned ? '' : pill(`${Math.abs(ats.edge).toFixed(1)} pts`, ats.edge, ATS_EDGE_MIN[sport] ?? 2)}</div>`);
  } else if (ATS_SPORTS.has(sport)) {
    rows.push(`<div class="ai-play"><span class="ai-mkt">Spread</span>
      <span class="ai-sel bb-muted">no spread posted</span></div>`);
  }

  if (tot?.projectionOnly) {
    rows.push(`<div class="ai-play"><span class="ai-mkt">Total</span>
      <span class="ai-sel"><b>${projectionText(tot.proj, tot.line)}</b></span></div>`);
  } else if (tot) {
    rows.push(`<div class="ai-play"><span class="ai-mkt">Total</span>
      <span class="ai-sel"><b>${tot.side} ${tot.line}</b></span>
      ${pill(`${Math.abs(tot.diff).toFixed(1)} pts`, tot.diff, TOT_EDGE_MIN[sport] ?? 1)}</div>`);
  } else if (info?.ou != null) {
    rows.push(`<div class="ai-play"><span class="ai-mkt">Total</span>
      <span class="ai-sel bb-muted">${pred.projTotal == null ? 'No saved total projection' : `model lands exactly on ${info.ou}`}</span></div>`);
  }

  // Spell out the reconciliation whenever the spread side differs from the
  // winner — the thing that read as a contradiction in v178.
  const split = ats && !ats.pinned && ats.team !== pred.winner.name
    ? `<div class="ai-why">Winner and cover are different questions. The margin model projects ${esc(pred.projMargin >= 0 ? g.home.name : g.away.name)} by ${Math.abs(pred.projMargin).toFixed(1)}; against this line, the read is ${esc(ats.label)}. NFL fits these two forecasts separately.</div>`
    : '';
  // Which rows are bets and which are only reads. The heat colour already
  // carries the magnitude (cold = under the bar), so this stays to one short
  // line rather than the three it used to run to.
  const soft = [ats && !ats.pinned && !ats.qualifies ? 'spread' : '', tot && !tot.projectionOnly && !tot.qualifies ? 'total' : '']
    .filter(Boolean);
  const softNote = soft.length
    ? `<div class="ai-why">The ${soft.join(' and ')} ${soft.length > 1 ? 'reads do' : 'read does'} not qualify — a threshold or data-quality check is unmet. Shown for context, not counted as a play.</div>`
    : '';
  const homeAbbr = g?.home?.abbr || 'home', awayAbbr = g?.away?.abbr || 'away';
  const marginTxt = pred.projMargin != null
    ? `model margin: ${esc(pred.projMargin >= 0 ? homeAbbr : awayAbbr)} by ${Math.abs(pred.projMargin).toFixed(1)}` : '';
  const bits = [pred.projTotal != null ? `Model total: ${pred.projTotal.toFixed(1)}` : '', marginTxt].filter(Boolean);
  // 🏁 A FINISHED game still gets the full read — the owner references it, and
  // v224 built the pregame-line restore precisely so a game keeps its numbers
  // once it kicks off. But the card gave no hint the game was over, so it read
  // as a live, loggable pick: the modal is reachable from any date, and the
  // ONLY thing marking it "not recorded" was the cold-read line below, which
  // blames the heat bar for something the final score is actually responsible
  // for. This leads the block, because it says what every number under it IS —
  // the v224 lesson about where that sentence belongs. The look-back slate has
  // said this since v199; the modal never got the banner.
  const played = g && !AI_MATH.pregame(g)
    ? '<div class="ai-why">Locked pregame forecast. Model probabilities, projections and comparison lines stay fixed after the game starts. Performance retains the original record.</div>'
    : '';
  return `<div class="md-section-title acc-open">🤖 AI Pick</div>
    ${played}
    <div class="ai-plays">${rows.join('')}</div>
    <div class="conf-bar"><span style="width:${pred.conf}%"></span></div>${split}${softNote}
    ${bits.length ? `<div class="ai-why">${bits.join(' · ')}</div>` : ''}
    ${pred.blockedReasons?.length ? `<div class="ai-data-warning">Watch only: ${pred.blockedReasons.map(esc).join(' · ')}</div>` : ''}
    ${pred.thin ? '<div class="ai-why">Not enough games played yet for full analysis.</div>' : ''}`;
}
function aiFactors(pred, sport) {
  if (sport === 'nba' && pred?.features?.drivers) return `<div class="md-section-title">NBA model inputs</div><div class="nba-table-wrap"><table><thead><tr><th>Margin factor</th><th>Home points</th></tr></thead><tbody>${pred.features.drivers.map(d=>`<tr><td>${esc(d.label)}</td><td>${d.points>0?'+':''}${d.points.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>${(pred.notes||[]).map(n=>`<p class="ai-why">${esc(n)}</p>`).join('')}<p class="ai-why">Positive points favor home; negative points favor away. Winner probability is fitted separately. These inputs are saved before tipoff.</p>`;
  if (!pred || !pred.breakdown.length) return '';
  const rows = pred.breakdown.map((b) =>
    `<div class="fac-row"><span class="fac-l">${b.label}</span><span class="fac-d">${b.detail}</span><span class="fac-p">${b.favor.split(' ').slice(-1)[0]} +${b.pct.toFixed(1)}%</span></div>`).join('');
  // 🚨 v206 — pred.notes was DEAD OUTPUT. predictGame has built this array for
  // many versions (starting pitchers, SP form, team OPS, the sharp-money read,
  // the early-season blend warning, and v205's 🎓 rating source) and NOTHING
  // rendered it — the v179 rewrite of the pick head dropped the only consumer.
  // So the app was computing its own explanation and throwing it away, and the
  // v205 note that says WHICH CFB rating source is live was invisible. It
  // belongs here, in the section that exists to explain the number.
  const noteRows = (pred.notes || []).map((n) => `<div class="ai-why">${esc(n)}</div>`).join('');
  return `<div class="md-section-title">Why — Factor Breakdown</div>
    ${sport === 'nfl' ? '<div class="ai-why"><strong>Winner model inputs</strong> — record, scoring margin, home field, home/road split, recent form and rest. Small/zero contributions may be hidden. Spread uses separate weights; totals use scoring rates. QB names/stats below are context, not an adjustment. The saved pregame report below carries the separate opponent-adjusted comparison and QB availability checks.</div>' : ''}
    <div class="fac-list">${rows}</div>
    ${noteRows}
    <div class="ai-why" style="margin-top:6px">${sport === 'nba' ? 'Point contributions explain the margin; winner probability is fitted separately.' : `Factors above the 50% coin-flip add up to the ${pred.conf}% pick.`}</div>`;
}

// v244: read-only evidence UI. No rule result enters the prediction engine.
const signalGames = new Map(), signalData = new Map(), signalQueue = new Set();
let signalTimer = null, signalResultToken = 0;
const signalFilters = {sport:'nfl',scope:'explore'};
const signalsEnabled = () => !!(globalThis.SportsHubCloudSignals && globalThis.SportsHubSignalsUI);
function signalVM(id, payload, requestedSport) {
  let data = payload || signalData.get(String(id)) || {state:'loading'};
  if(requestedSport&&data.sport&&data.sport!==requestedSport)data={state:'loading'};
  const current = (data.current || []).find(x => String(x.event_id) === String(id));
  const game = signalGames.get(String(id));
  const sport=requestedSport||data.sport||game?.signalSport||'nfl';
  const fresh = current && Date.now()-Date.parse(current.observed_at) <= 45*60000
    && (!(data.quotes||[]).length || (data.quotes||[]).filter(q=>String(q.event_id)===String(id)).every(q=>Date.parse(q.observed_at)<=Date.parse(current.observed_at)||q.schedule_instance===current.schedule_instance))
    && Date.parse(current.scheduled_start_at)>Date.now() && (!game || gameState(game)==='scheduled');
  const quotes=(data.quotes||[]).filter(q=>String(q.event_id)===String(id));
  const latestByMarket=new Map();
  for(const q of quotes) {
    if(current && q.schedule_instance!==current.schedule_instance)continue;
    const prev=latestByMarket.get(q.market);
    if(!prev || Date.parse(q.observed_at)>Date.parse(prev.observed_at))latestByMarket.set(q.market,q);
  }
  const freshQuotes=[...latestByMarket.values()].filter(q=>Date.now()-Date.parse(q.observed_at)<=45*60000);
  const rules=fresh&&sport==='nfl' ? globalThis.SportsHubSignalsCore.evaluateRules(current.inputs,freshQuotes) : undefined;
  return {...data,sport,eventId:String(id),
    quotes:(data.quotes||[]).filter(x=>String(x.event_id)===String(id)),
    decisions:(data.decisions||[]).filter(x=>String(x.event_id)===String(id)&&!globalThis.SportsHubSignalsCore.isResearch(x)),
    rules,
    current, modelContext:fresh?current.model_context:null, predictionAt:current?.model_context?.calculated_at};
}
function queueSignalSummary(id,sport='nfl') {
  signalQueue.add(sport+':'+String(id)); clearTimeout(signalTimer);
  signalTimer=setTimeout(async()=>{
    const pending=[...signalQueue]; signalQueue.clear();
    for(const sport of ['nfl','cfb']){
    const ids=pending.filter(k=>k.startsWith(sport+':')).map(k=>k.slice(4));if(!ids.length)continue;
    try {
      const data=await globalThis.SportsHubCloudSignals.loadCurrent(sport,ids);
      for(const id of ids) signalData.set(id,data);
      document.querySelectorAll('[data-bs-summary]').forEach(host=>{
        if(ids.includes(host.dataset.bsSummary)&&host.dataset.bsSport===sport) host.innerHTML=data.config?.ui_enabled===false?'':globalThis.SportsHubSignalsUI.signalsSummaryHTML(signalVM(host.dataset.bsSummary,data,sport));
      });
    } catch (_) { /* Existing picks remain fully usable if evidence is unavailable. */ }
    }
  },40);
}
function renderSignalDetail(host, vm) {
  const open = new Set([...host.querySelectorAll('details[data-bs-disclosure][open]')].map(el => el.dataset.bsDisclosure));
  host.innerHTML = globalThis.SportsHubSignalsUI.systemDetailHTML(vm);
  host.querySelectorAll('details[data-bs-disclosure]').forEach(el => { el.open = open.has(el.dataset.bsDisclosure); });
}
async function paintSignalDetail(id,token,focus=false,market='spread',providerId=null,sport='nfl') {
  let host=document.getElementById('md-signals');
  if(!host || token!==detailToken)return;
  renderSignalDetail(host,{...signalVM(id,undefined,sport),market});
  if(focus)host.scrollIntoView({block:'start',behavior:'smooth'});
  const data=await globalThis.SportsHubCloudSignals.loadCurrent(sport,[id]);
  if(token!==detailToken)return;
  signalData.set(String(id),data);
  host=document.getElementById('md-signals'); if(!host)return;
  if(data.config?.ui_enabled===false){const fold=host.closest('#md-signals-fold');if(fold)fold.hidden=true;host.innerHTML='';return;}
  const vm=signalVM(id,data,sport);
  // Load the event's full season observations, including games outside the current two-week window.
  const start=vm.current?.scheduled_start_at||vm.decisions[0]?.scheduled_start_at;
  const end=start?new Date(Date.parse(start)+864e5):new Date(Date.now()+864e5);
  const history=await globalThis.SportsHubCloudSignals.loadHistory(id,market,null,{from:new Date(+end-370*864e5).toISOString(),to:end.toISOString()},sport);
  if(token!==detailToken)return;
  host.dataset.bsEvent=String(id);host.dataset.bsMarket=market;host.dataset.bsSport=sport;
  renderSignalDetail(host,{...vm,quotes:history.quotes||vm.quotes.filter(q=>q.market===market),market,providerId,side:market==='total'?'under':'away',state:history.state==='error'?'error':vm.state,error:history.error||vm.error});
  signalFoldLabel(host, vm, sport);
  if(focus){const fold=host.closest('#md-signals-fold');if(fold)fold.open=true;host.scrollIntoView({block:'start',behavior:'smooth'});}
}
// v316: the folded signals line says what is inside before it is opened.
function signalFoldLabel(host, vm, sport) {
  const sum = host?.closest('#md-signals-fold')?.querySelector('summary');
  if (!sum) return;
  const rules = sport === 'cfb' ? [] : (vm.rules || vm.decisions || []);
  const hit = rules.filter((r) => ['matched','unpriced_match'].includes(r.status)).length;
  sum.textContent = rules.length ? `Betting signals · ${hit} of ${rules.length} system${rules.length === 1 ? '' : 's'} match${vm.rules ? '' : ' · frozen'}` : `Betting signals · ${sport === 'cfb' ? 'odds history only' : 'history collecting'}`;
  if (hit) sum.classList.add('hit');
}
// One research renderer and one live results host; each league keeps its filters.
const sportResearchFilters = {};
let sportResearchToken = 0;
function researchLinksHTML(sport) {
  return `<aside class="sport-research-links"><strong>Saved betting research</strong><p>Frozen entries, conditions and paper results live with each league. Exploratory results do not change model confidence.</p>${(sport && sport !== 'all' ? [sport] : ['nfl','cfb']).map(s=>`<button type="button" class="fan-btn" data-bs-results data-bs-sport="${s}">${s==='cfb'?'CFB Top 25':'NFL'} research →</button>`).join(' ')}</aside>`;
}
async function setSportView(sport, view, syncRoute = true) {
  if (!['nfl','cfb','nba'].includes(sport)) return;
  const panel=document.getElementById(sport), research=view==='research', football=sport!=='nba';
  panel.dataset.sportView=view;
  if(syncRoute)globalThis.SportsHubDesk?.syncResearch(sport,view);
  document.getElementById(`${sport}-games-view`).hidden=research;
  const target=document.getElementById(`${sport}-research-view`);
  target.hidden=!research;
  panel.querySelectorAll('[data-sport-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sportView===view)));
  if(!research) { ++sportResearchToken; return; }
  const token=++sportResearchToken;
  sportResearchFilters[signalFilters.sport]={...signalFilters};
  const saved=sportResearchFilters[sport]||{sport,scope:'explore',from:signalFilters.from,to:signalFilters.to};
  for(const k of Object.keys(signalFilters))delete signalFilters[k];
  Object.assign(signalFilters,saved);
  let host=document.getElementById('bs-results-host');
  if(!host){host=el('div');host.id='bs-results-host';}
  if(!target.dataset.ready){
    target.innerHTML=!football?`<h2>NBA Research</h2><p class="muted">Tracked market sides and situational trends from frozen pregame lines. Model picks live on the Model board.</p><div data-sport-results></div>`:`<h2>${sport==='cfb'?'CFB Top 25':'NFL'} Picks &amp; Research</h2><p class="muted">Model forecasts and tracked research, kept separate.</p><details class="sport-research-block"><summary>This week’s model picks</summary><div data-sport-picks><p>Loading forecasts…</p></div></details><details class="sport-research-block"><summary>Model performance</summary><div data-sport-record></div></details><div data-sport-results></div>`;
    target.dataset.ready='true';
  }
  if (['nfl','nba'].includes(sport)) {
    let evidence = target.querySelector('[data-league-evidence]');
    if (!evidence) { evidence = el('div'); evidence.setAttribute('data-league-evidence',''); target.prepend(evidence); }
    globalThis.SportsHubEvidence?.mountResearch(evidence,sport);
  }
  if(football){globalThis.SportsHubFootballDevelopment?.mount(target, sport);
  globalThis.SportsHubFootballDevelopment?.mountSummary(target, sport);}
  target.querySelector('[data-sport-results]').appendChild(host);
  const record=target.querySelector('[data-sport-record]');
  record?.replaceChildren(recordPanel(tallyDetails(sport),pendingSummary(sport),sport));
  if(signalsEnabled())paintSignalResults();
  else host.innerHTML='<p>Saved research is unavailable right now.</p>';
  if(!football)return;
  try {
    const sb=await scoreboard(sport);
    if(token!==sportResearchToken)return;
    const box=target.querySelector('[data-sport-picks]');box.innerHTML='';
    const games=sport==='cfb'?await onlyRanked('cfb',sb?.games||[]):sb?.games||[];
    if(token!==sportResearchToken)return;
    if(!games.length){box.innerHTML='<p>No games available for this week.</p>';return;}
    paintSlate(sport,games,box);enrichSlate(sport,box,games);
  } catch (_) { if(token===sportResearchToken)target.querySelector('[data-sport-picks]').innerHTML='<p>Forecasts could not load. Saved research remains available below.</p>'; }
}
async function paintSignalResults() {
  const host=document.getElementById('bs-results-host'); if(!host)return;
  const token=++signalResultToken;
  const filters={...signalFilters};
  host.innerHTML=globalThis.SportsHubSignalsUI.systemResultsHTML({state:'loading',filters,lockSport:true});
  let data;
  try {
    data=await globalThis.SportsHubCloudSignals.loadResults(filters.rule||null,null,{from:filters.from,to:filters.to},filters);
  } catch(err) {
    data={state:'error',error:err.message||'Could not load saved research. Please retry.'};
  }
  if(token!==signalResultToken || !host.isConnected)return;
  host.innerHTML=data.config?.ui_enabled===false?'<p>Saved research is currently disabled.</p>':globalThis.SportsHubSignalsUI.systemResultsHTML({...data,filters:data.filters||filters,lockSport:true});
}
document.addEventListener('click',async e=>{
  const view=e.target.closest('button[data-sport-view]');
  if(view){e.preventDefault();await setSportView(view.dataset.sport,view.dataset.sportView);return;}
  const scope=e.target.closest('[data-bs-scope]');
  if(scope){e.preventDefault();const from=signalFilters.from,to=signalFilters.to,sport=signalFilters.sport;for(const key of Object.keys(signalFilters))delete signalFilters[key];Object.assign(signalFilters,{sport,scope:scope.dataset.bsScope,from,to});await paintSignalResults();return;}
  const report=e.target.closest('[data-bs-report]');
  if(report){e.preventDefault();e.stopPropagation();const id=report.dataset.bsReport,sport=report.dataset.bsSport||'nfl';await openGameDetail(sport,id,signalGames.get(id),true);return;}
  if(e.target.closest('[data-bs-results]')) {
    e.preventDefault();closeModal();
    const sport=e.target.closest('[data-bs-results]').dataset.bsSport||signalFilters.sport||'nfl';
    showTab(sport);await setSportView(sport,'research');
    document.getElementById('bs-results-host')?.scrollIntoView({block:'start',behavior:'smooth'});return;
  }
  if(e.target.closest('[data-bs-apply]')) {
    e.preventDefault();const form=e.target.closest('[data-bs-filters]');if(form&&!form.reportValidity())return;document.querySelectorAll('#bs-results-host [data-bs-filter]').forEach(input=>signalFilters[input.dataset.bsFilter]=input.value);
    await paintSignalResults();
  }
});
document.addEventListener('submit',e=>{
  if(e.target.matches('[data-bs-filters]')) { e.preventDefault();e.target.querySelector('[data-bs-apply]')?.click(); }
});
document.addEventListener('change',e=>{
  if(e.target.matches('[data-bs-filter="sport"]')){const from=signalFilters.from,to=signalFilters.to,sport=e.target.value;for(const k of Object.keys(signalFilters))delete signalFilters[k];Object.assign(signalFilters,{sport,scope:'explore',from,to});paintSignalResults();return;}
  if(e.target.matches('[data-bs-history]')) {
    const host=e.target.closest('#md-signals');if(!host)return;
    const market=host.querySelector('[data-bs-history=market]')?.value||'spread';
    const provider=e.target.dataset.bsHistory==='market'?null:host.querySelector('[data-bs-history=provider]')?.value||null;
    paintSignalDetail(host.dataset.bsEvent,detailToken,false,market,provider,host.dataset.bsSport||'nfl');
  }
});

// --- Game Report (betting intel: model vs market, line moves, DK splits) ----
// The backend bundles VSiN's DraftKings splits + its own ESPN line snapshots;
// everything degrades gracefully when it's unreachable (model grades and
// device-tracked movement still render).
const BETTING_SPORTS = new Set(['mlb', 'nfl', 'nba', 'cfb', 'cbb']);
// Remembers a failed/timed-out backend report so every game card opened during
// an outage (or a long cold start) doesn't sit on its own 45s request — the
// report degrades to model-only, which gameReportHTML already handles.
let reportDownUntil = 0;
// 🚨 v200 — in-flight dedupe. fetchJSON only caches a result once it has LANDED,
// so while a cold Render container is waking every caller for the same sport
// opened its OWN 45s request: Home's board race (3s), the recorder's pass, the
// modal, the slate strips. Four requests, four cold-start clocks, and the one
// that finally answers only fills the cache for whoever asks NEXT. Sharing the
// promise means the first caller's wait is everybody's wait — which is what
// makes the recorder's long leash below actually pay for the others too.
const reportInFlight = new Map();
async function getBettingReport(sport) {
  if (sport === 'cbb') return null; // No CBB splits source; never trip the shared backend failure gate.
  if (!BETTING_SPORTS.has(sport)) return null;
  if (Date.now() < reportDownUntil) return null;
  if (reportInFlight.has(sport)) return reportInFlight.get(sport);
  const p = fetchJSON(`${FANTASY_API}/api/betting/${sport}/report`, 5 * 60000)
    .catch(() => { reportDownUntil = Date.now() + 3 * 60000; return null; })
    .finally(() => reportInFlight.delete(sport));
  reportInFlight.set(sport, p);
  return p;
}
// Start the backend waking the moment the app opens, for every in-season sport
// that has a splits feed. Nothing awaits this — it exists so the ~30-60s free-
// tier cold start overlaps with the app's own load instead of starting fresh
// the first time something actually needs the report. Fire-and-forget: the
// result lands in fetchJSON's cache and every later caller reads it free.
function wakeBettingFeeds() {
  try {
    sortedSports({ teamOnly: true })
      .filter((s) => BETTING_SPORTS.has(s))
      .forEach((s) => { getBettingReport(s).catch(() => {}); });
  } catch (_) {}
}
// The sharp-money factor (v160) needs the report BEFORE a pick is computed,
// but v157's rule stands: nothing may sit on the backend's 45s cold-start
// leash. So every model caller races it against a hard cap and takes null on
// timeout — a warm backend answers in a fraction of a second, a sleeping one
// just costs the sharp factor for that render. The promise isn't cancelled, so
// the Game Report still injects into its own slot whenever it does land.
// board: the Home rail runs the model over EVERY in-season slate, so it can't
// inherit the AI tab's 8s leash — that's the v157 rule (never let the backend's
// cold-start budget become the render time) applied to the front page. 3s is
// deliberate: a Render cold start takes 30–60s, so an 8s wait wouldn't catch
// one either; the only case the longer wait wins is a warm-but-slow backend,
// and paying 8s of "crunching…" on the home screen for that is a bad trade.
// (Home and AI Picks can therefore disagree about the sharp-money factor in a
// narrow window. reportDownUntil makes that rare — one attempt per 3 minutes —
// and AI Picks, the tab that records the pick, is the one that waits longest.)
// 🚨 v200 — `record` is the leash that was missing, and its absence is why the
// sharp-money row sat at 6 graded picks while the record passed 400.
//
// Every wait below is a DISPLAY budget: something is on screen waiting for the
// model, so the backend's 30-60s cold start must not become the render time
// (v157). recordSlate displays NOTHING. It is a detached background pass that
// paints no pixel and blocks no render — so it was borrowing a display budget
// it never needed, and 8s cannot beat a cold start that takes 30-60s. On any
// launch where the backend was asleep (i.e. almost every launch — it sleeps
// after 15 min idle and the owner opens the app once a day) the whole day's
// slate, every sport, was logged sharp-less within the first few seconds. And
// recordPick is first-write-wins, so those picks could never gain the read
// later, no matter how warm the backend got afterwards.
//
// So the recorder gets the FULL cold-start window. It costs nothing on screen,
// and a genuinely dead backend still short-circuits on reportDownUntil rather
// than making each sport sit out the whole 45s.
const SHARP_WAIT = { picks: 8000, modal: 1200, board: 3000, record: 45000 };
const raceReport = (p, ms) => Promise.race([
  Promise.resolve(p).catch(() => null),
  new Promise((r) => setTimeout(() => r(null), ms)),
]).catch(() => null);
// Match a VSiN team cell ("9:40 PM LA Angels +1.5") to an ESPN team name.
// Words that turn one school into a DIFFERENT school when they follow it.
// "North Carolina" and "North Carolina State" are not the same team, and
// neither are Louisiana / Louisiana Tech or Georgia / Georgia Southern.
const SCHOOL_QUALIFIER = new Set(['state', 'tech', 'a&m', 'am', 'southern', 'northern',
  'eastern', 'western', 'central', 'international', 'atlantic', 'poly']);

// Is `cand` in `v` as a whole phrase that isn't the start of a longer school
// name? 'hit' = yes; 'ambiguous' = it's there but always followed by a
// qualifier (so this is a different school); 'absent' = not there at all.
function probeName(v, cand) {
  let i = 0, seen = false;
  for (;;) {
    i = v.indexOf(` ${cand} `, i);
    if (i < 0) return seen ? 'ambiguous' : 'absent';
    const after = v.slice(i + cand.length + 2).trimStart().split(/\s+/)[0] || '';
    if (!SCHOOL_QUALIFIER.has(after)) return 'hit';
    seen = true;
    i += 1;
  }
}

function vsinMatches(vstr, teamName) {
  const v = ` ${norm(vstr || '').replace(/[+-]?\d+(\.\d+)?/g, ' ')} `;
  const n = norm(teamName || '');
  if (!n) return false;
  if (v.includes(` ${n} `) || v.includes(n)) return true;
  const words = n.split(/\s+/);
  const nick = words[words.length - 1];
  const nick2 = words.slice(-2).join(' ');
  if (['red sox', 'white sox', 'blue jays'].includes(nick2)) {
    return v.includes(nick2) || v.includes(words.slice(0, -2).join(' ')); // "red sox" or the city
  }
  if (v.includes(nick)) return true;
  // 🚨 v178: this used to be `v.includes(city)` where city = all-but-the-last
  // word — which assumes a ONE-WORD nickname. True of every pro team ("New
  // York" + "Giants"), false all over college football: Fighting Irish,
  // Yellow Jackets, Tar Heels, Demon Deacons, Sun Devils, Golden Eagles,
  // Blue Raiders, Ragin' Cajuns. Measured against a list of real ESPN names
  // vs the school names VSiN prints, 8 of 18 failed to match — so roughly a
  // third of the college slate could never pick up its DK splits, silently.
  //
  // So walk progressively shorter prefixes instead of just the one. Two rules
  // keep it from over-matching:
  //   1. whole-phrase only (space-delimited), so "Louisiana" doesn't match
  //      inside "Louisiana Tech";
  //   2. STOP at the first prefix that's present but ambiguous. If the page
  //      says "North Carolina State" and we're looking for North Carolina,
  //      falling back to "North" would match it — but a shorter prefix is
  //      strictly less specific, so once a longer one is ambiguous there is
  //      nothing left to learn and the answer is no.
  for (let k = words.length - 1; k >= 1; k--) {
    const r = probeName(v, words.slice(0, k).join(' '));
    if (r === 'hit') return true;
    if (r === 'ambiguous') return false;
  }
  return false;
}
function splitsFor(report, g) {
  for (const s of report?.splits?.games || []) {
    if (vsinMatches(s.away?.team, g.away.name) && vsinMatches(s.home?.team, g.home.name)) return { away: s.away, home: s.home };
    if (vsinMatches(s.away?.team, g.home.name) && vsinMatches(s.home?.team, g.away.name)) return { away: s.home, home: s.away };
  }
  return null;
}
// Best movement record for a game: backend snapshots (real openers, keyed by
// ESPN event id) first, else this device's own first-seen tracking.
function lineMoves(sport, g, report) {
  const be = report?.movement?.[String(g.id)];
  if (be?.first && be.n > 1) return { first: be.first, last: be.last || be.first, src: 'server' };
  const rec = lineRec(sport, g);
  if (rec?.first) return { first: rec.first, last: rec.last || rec.first, src: 'device' };
  return be?.first ? { first: be.first, last: be.last || be.first, src: 'server' } : null;
}
// ===================== 🔪 Sharp Action (v167) ==============================
// The paid books show "N sharp moves toward the Under" — a count of steam moves
// detected across a dozen sportsbooks. We can't reproduce that: it needs a
// multi-book feed polled continuously, and this app has neither. What we CAN
// do honestly is two weaker but real things, and label both for what they are:
//
//   1. COUNT THE MOVES WE ACTUALLY SAW. Every line change the app observes is
//      already recorded (trackLines → hist). Counting them by direction gives
//      "the total moved toward the Under 3 times, toward the Over once". The
//      catch is stated on the card: it samples only while the app is open.
//   2. READ THE BOOKS AGAINST EACH OTHER. ESPN's summary carries `pickcenter`,
//      an ARRAY of providers — we were using only the first and throwing the
//      rest away. Where several books are listed, how they disagree (and, when
//      ESPN sends open vs current per book, which way each has moved) is a
//      consensus read that costs nothing to compute and needs no backend.

// Count direction changes in a line history. Returns per-market tallies
// oriented to a side, so a card can say "Under 3 · Over 0".
function countMoves(hist) {
  const h = (hist || []).filter(Boolean);
  const out = { ouUp: 0, ouDown: 0, homeIn: 0, awayIn: 0, spHome: 0, spAway: 0, n: h.length };
  for (let i = 1; i < h.length; i++) {
    const a = h[i - 1], b = h[i];
    // Count observed numeric changes, not bets or identified sharp money.
    const ao = AI_MATH.number(a.ou), bo = AI_MATH.number(b.ou);
    if (ao != null && bo != null && ao !== bo) (bo < ao ? out.ouDown++ : out.ouUp++);
    // Credit only a quoted side whose implied probability actually increased.
    // A longer home price does not prove the away quote shortened. Both can
    // shorten when the book changes its margin; each quoted side is independent.
    const ah = impliedP(a.hML), bh = impliedP(b.hML);
    const aa = impliedP(a.aML), ba = impliedP(b.aML);
    if (ah != null && bh != null && bh > ah + 1e-10) out.homeIn++;
    if (aa != null && ba != null && ba > aa + 1e-10) out.awayIn++;
    // Favorite-only records are usable only for the SAME identified team,
    // and only if that team's direct quotes weren't already compared.
    const ad = impliedP(a.dML), bd = impliedP(b.dML);
    if (ad != null && bd != null && typeof a.fh === 'boolean' && a.fh === b.fh
        && !(a.fh ? ah != null && bh != null : aa != null && ba != null)
        && bd > ad + 1e-10) {
      if (a.fh) out.homeIn++; else out.awayIn++;
    }
    // Spread is home-oriented: more negative = home laying more points.
    const asp = AI_MATH.number(a.sp), bsp = AI_MATH.number(b.sp);
    if (asp != null && bsp != null && asp !== bsp) (bsp < asp ? out.spHome++ : out.spAway++);
  }
  return out;
}

// Best available move history for a game: the backend's snapshots when it has
// been awake (better sampling), else this device's own record. Both are the
// same shape, so the counter doesn't care which it got.
function moveHistory(sport, g, report) {
  // Records written before v167 — and the backend until b12 is deployed —
  // carry only `first` and `last`. When those two differ that IS one observed
  // move, so synthesize a two-point history from them rather than showing
  // nothing until the next change happens to land. Without this, a line the
  // app has watched move all day counts as zero moves.
  // Snapshots written before v168 — and everything the backend sends — carry
  // the MLB price only as text ("BOS -141"). Recover it here, where the game
  // object is in scope to say which side that abbreviation is, so existing
  // records start counting immediately instead of waiting for fresh ones.
  const enrich = (sn) => {
    // Fill in whichever of the two is missing: the price, the side, or both.
    // A snapshot can carry dML with no fh when ESPN sent a price but no
    // favourite flag, and that is just as unusable as having neither.
    if (!sn || typeof sn.details !== 'string' || (sn.dML != null && sn.fh != null)) return sn;
    const m = sn.details.match(/([A-Za-z]{2,4})\s*([+-]\d{3,4})\b/);
    if (!m || Math.abs(Number(m[2])) < 100) return sn;
    const ab = m[1].toUpperCase();
    const fh = ab === String(g.home.abbr || '').toUpperCase() ? true
      : ab === String(g.away.abbr || '').toUpperCase() ? false : null;
    return fh == null ? sn : { ...sn, dML: sn.dML ?? Number(m[2]), fh };
  };
  const from = (rec, src) => {
    if (!rec) return null;
    if (rec.hist?.length > 1) return { hist: rec.hist.map(enrich), src };
    if (rec.first && rec.last && snapsDiffer(rec.first, rec.last)) return { hist: [enrich(rec.first), enrich(rec.last)], src };
    return null;
  };
  const be = from(report?.movement?.[String(g.id)], 'server');
  if (be) return be;
  return from(lineRec(sport, g), 'device');
}

// Every book ESPN lists for this game. `pickcenter` is an array of providers;
// the rest of the app deliberately takes one entry from it for a single clean
// line, but the whole array is what makes a consensus read possible.
// Defensive throughout: ESPN's per-provider shape varies by sport and season,
// and open/current sub-objects are not always present.
function bookLines(data) {
  const num = (v) => { const n = Number(v); return isFinite(n) ? n : null; };
  // A provider's number can arrive as a bare value or nested under
  // open/current as {value} / {displayValue} / {american}.
  const pick = (o, ...keys) => {
    for (const k of keys) {
      const v = o?.[k];
      if (v == null) continue;
      if (typeof v === 'object') { const n = num(v.value ?? v.displayValue ?? v.american); if (n != null) return n; }
      else { const n = num(v); if (n != null) return n; }
    }
    return null;
  };
  return (data?.pickcenter || []).map((p) => {
    const name = p.provider?.name || p.provider?.shortName || null;
    const cur = { ou: pick(p, 'overUnder', 'total'), sp: pick(p, 'spread') };
    if (cur.ou == null && p.current) cur.ou = pick(p.current, 'over', 'total', 'overUnder');
    if (cur.sp == null && p.current) cur.sp = pick(p.current, 'spread', 'pointSpread');
    const open = p.open ? { ou: pick(p.open, 'over', 'total', 'overUnder'), sp: pick(p.open, 'spread', 'pointSpread') } : null;
    return { name, ...cur, open };
  }).filter((b) => b.ou != null || b.sp != null);
}

// Where the books stand against each other. Two reads, whichever the data
// supports: how many have MOVED each way (needs open+current per book), and
// failing that, how they're SPLIT across numbers right now.
function bookConsensus(data) {
  const books = bookLines(data);
  // ⚠️ UNVERIFIED SHAPE: the sandbox can't reach ESPN, so how many providers
  // `pickcenter` actually carries — and whether it sends per-book open lines —
  // could only be coded for defensively, not confirmed. Set localStorage
  // `sportshub:debugbooks` to '1' and open any game to see exactly what came
  // back; if it's one provider with no open data, the multi-book half of the
  // Sharp Action card simply won't render and the move counter carries it.
  try {
    if (localStorage.getItem('sportshub:debugbooks') === '1') {
      console.log('[pickcenter]', (data?.pickcenter || []).length, 'provider(s):',
        JSON.stringify(data?.pickcenter || [], null, 1).slice(0, 4000));
      console.log('[parsed books]', JSON.stringify(books));
    }
  } catch (_) {}
  if (books.length < 2) return null;               // one book is not a consensus
  const moved = { ouDown: 0, ouUp: 0, spHome: 0, spAway: 0, withOpen: 0 };
  books.forEach((b) => {
    if (!b.open) return;
    let counted = false;
    if (b.open.ou != null && b.ou != null && b.open.ou !== b.ou) { (b.ou < b.open.ou ? moved.ouDown++ : moved.ouUp++); counted = true; }
    if (b.open.sp != null && b.sp != null && b.open.sp !== b.sp) { (b.sp < b.open.sp ? moved.spHome++ : moved.spAway++); counted = true; }
    if (counted || b.open.ou != null || b.open.sp != null) moved.withOpen++;
  });
  // Current spread of numbers across books — meaningful even with no open data.
  const tally = (key) => {
    const m = new Map();
    books.forEach((b) => { if (b[key] != null) m.set(b[key], (m.get(b[key]) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  };
  return { books, n: books.length, moved, ouSpread: tally('ou'), spSpread: tally('sp') };
}

// Sharp-flavored reads computed from splits + movement (labeled, no hand-waving).
function sharpSignals(g, sp, mv) {
  const out = [];
  if (sp) {
    [['away', g.away], ['home', g.home]].forEach(([side, team]) => {
      const s = sp[side];
      if (s && s.ml_handle != null && s.ml_bets != null && s.ml_handle - s.ml_bets >= 7) {
        out.push(`💰 Big money on ${esc(team.abbr || team.name)} — ${s.ml_handle}% of dollars vs ${s.ml_bets}% of bets`);
      }
    });
  }
  if (sp && mv?.first && mv?.last) {
    const f = snapHomeProb(mv.first, g), l = snapHomeProb(mv.last, g);
    if (f != null && l != null) {
      const d = (l - f) * 100; // + = moved toward home
      if (Math.abs(d) >= 1.5) {
        const toward = d > 0 ? g.home : g.away, against = d > 0 ? g.away : g.home;
        const bets = sp[d > 0 ? 'away' : 'home']?.ml_bets;
        if (bets != null && bets >= 55) {
          out.push(`🔪 Reverse line move — line moved toward ${esc(toward.abbr || toward.name)} while ${bets}% of bets sit on ${esc(against.abbr || against.name)} (observed divergence; not verified sharp money)`);
        }
      }
    }
  }
  return out;
}
// The modal's PRO-style report (v315: one card per market). Moneyline, Spread
// and Total each get the SAME shape — Model | Book (with the observed move
// tucked under the book number) | an edge/grade pill | the DK money-vs-bets
// bars for that market — so the owner reads three identical cards instead of a
// table, two prose lines, a ticker and a bar chart that all said pieces of the
// same thing. The spread/total splits were always in the backend's VSiN parse
// (`_SIX_COL`); until v315 the frontend only ever read the moneyline pair.
function gameReportHTML(sport, g, pred, info, report, data) {
  if (g && !globalThis.SportsHubForecastLock?.eligible(g)) report = pred?.lockedReport || globalThis.SportsHubForecastLock?.read(sport,g)?.report || null;
  else if (g && report && globalThis.SportsHubForecastLock?.eligible(g)) {
    const sp = splitsFor(report,g);
    globalThis.SportsHubForecastLock.captureReport(sport,g,{
      splits:sp ? {...report.splits,games:[sp]} : null,
      movement:{[String(g.id)]:report.movement?.[String(g.id)] || lineRec(sport,g)},
    });
  }
  const parts = [];
  const notes = [];       // everything that used to be its own section → one toggle at the bottom
  const abbr = (t) => esc(t?.abbr || t?.name || '');
  if (pred?.locked) parts.push(pred.savedFallback
    ? `<div class="ai-why">Saved pregame forecast${lineAtLabel(pred.lockedAt) ? ` · ${esc(lineAtLabel(pred.lockedAt))}` : ''}. Today's live inputs couldn't be loaded, so this is the official read the scheduled collector already saved.${sport === 'nfl' && g && globalThis.SportsHubNFLLiveClient?.diagnostic(g) ? ` <span class="muted">Source check: ${esc(globalThis.SportsHubNFLLiveClient.diagnostic(g))}</span>` : ''}</div>`
    : `<div class="ai-why gr-locked">Locked pregame forecast${lineAtLabel(pred.lockedAt) ? ` · saved ${esc(lineAtLabel(pred.lockedAt))}` : ''}</div>`);
  // v402: with a side still open there is only the line to show.
  if (!pred && globalThis.SportsHubKnownTeams?.waiting(g)) parts.push(`<div class="ai-why">Waiting for both teams${[info?.details, info?.ou != null ? `O/U ${info.ou}` : ''].filter(Boolean).map((x) => ` · ${esc(x)}`).join('')}</div>`);

  // ---- shared pieces -------------------------------------------------------
  const mv = lineMoves(sport, g, report);
  const since = mv?.first?.t ? timeAgo(new Date(mv.first.t > 2e10 ? mv.first.t : mv.first.t * 1000)) : '';
  // "−380 → −410 (4h ago)" under the book number, or nothing when it never moved.
  const moveTxt = (f, l, fmt) => {
    if (f == null || l == null || f === l) return '';
    return `<span class="gr-mv">${fmt(f)} → ${fmt(l)}${since ? ` <small>(${esc(since)})</small>` : ''}</span>`;
  };
  const sp = splitsFor(report, g);
  const pct = (v) => (v == null || !isFinite(Number(v)) ? null : clamp(Number(v), 0, 100));
  // Two bars per market: money% is the bar, bets% sits beside it. The spread
  // between them is the only read these numbers carry (v160's divergence).
  const moneyRows = (rows) => {
    const ok = rows.filter((r) => pct(r.handle) != null || pct(r.bets) != null);
    if (!ok.length) return '';
    return `<div class="gr-money">${ok.map((r) => `<div class="gr-mrow${pct(r.handle) != null && pct(r.bets) != null && r.handle - r.bets >= 7 ? ' lean' : ''}">
      <span class="gr-mside">${esc(r.label)}</span>
      <span class="gr-mbar"><i style="width:${pct(r.handle) ?? 0}%"></i></span>
      <span class="gr-mpct">${pct(r.handle) != null ? `${Math.round(r.handle)}% $` : '–'}</span>
      <span class="gr-mbets">${pct(r.bets) != null ? `${Math.round(r.bets)}% bets` : '–'}</span>
    </div>`).join('')}</div>`;
  };
  // The side whose dollars run ahead of its tickets by the deadband, if any.
  const leanOf = (rows) => rows.filter((r) => pct(r.handle) != null && pct(r.bets) != null && r.handle - r.bets >= 7)
    .sort((a, b) => (b.handle - b.bets) - (a.handle - a.bets))[0] || null;
  const flag = (txt) => `<div class="gr-flag">💰 ${txt}</div>`;
  // v332: condensed. Model and book sit on one line each; money-lean flags stay
  // visible; everything else (break-even math, money bars, no-bet / play-bar
  // reasons, experimental probabilities) folds into a per-card Details toggle.
  const FLAG_RE = /<div class="gr-flag">[\s\S]*?<\/div>/g;
  const card = (label, pill, model, book, extra) => {
    const x = String(extra || '');
    const flags = (x.match(FLAG_RE) || []).join('');
    const rest = x.replace(FLAG_RE, '').trim();
    return `<div class="gr-mkt" data-mkt="${String(label).toLowerCase()}">
    <div class="gr-mkt-h"><span class="gr-mkt-lbl">${label}</span>${pill || ''}</div>
    <div class="gr-grid2">
      <div class="gr-cell"><div class="gr-lbl">Model</div>${model}</div>
      <div class="gr-cell"><div class="gr-lbl">Book</div>${book}</div>
    </div>${flags}${rest ? `<details class="gr-more"><summary>Details</summary>${rest}</details>` : ''}</div>`;
  };
  const bookName = esc(report?.splits?.book || 'DraftKings');
  // v316: on a final, every card grades its own read off the score — the
  // locked numbers stay, the result sits beside them.
  const hs = Number(g?.home?.score), as = Number(g?.away?.score);
  const isFinal = g?.state === 'post' && isFinite(hs) && isFinite(as);
  const res = (v) => v == null ? '' : `<span class="gr-res ${v === 'push' ? 'p' : v ? 'w' : 'l'}">${v === 'push' ? 'PUSH' : v ? '✓ HIT' : '✗ MISS'}</span>`;

  // ---- Moneyline -----------------------------------------------------------
  const mkt = info ? marketHomeProb(info) : null;
  if (pred && pred.probHome != null) {
    const sides = [['home', pred.probHome, info?.hML], ['away', 1 - pred.probHome, info?.aML]].map(([side, p, book]) => {
      const mktP = mkt != null ? (side === 'home' ? mkt : 1 - mkt) : null;
      const gap = mktP != null ? (p - mktP) * 100 : null;
      const grade = gap != null && !pred.thin && !pred.blockedReasons?.length ? priceGrade(gap) : null;
      return { side, team: g[side], p, book, mktP, gap, grade };
    });
    const pick = sides[0].p >= sides[1].p ? sides[0] : sides[1];
    const other = pick === sides[0] ? sides[1] : sides[0];
    const pill = pick.grade
      ? `<span class="gr-pill ${heatCls(pick.gap, typeof EDGE_BAR !== 'undefined' ? EDGE_BAR.edge : 5)}" style="color:${gradeHue(pick.grade)};border-color:${gradeHue(pick.grade)}">${pick.grade} · ${abbr(pick.team)} ${pick.gap > 0 ? '+' : ''}${pick.gap.toFixed(1)}% vs market${sport === 'nfl' && typeof nflNoBet === 'function' && nflNoBet(sport, 'winner', pred) ? ' · no-bet' : ''}</span>`
      : (pred.thin || pred.blockedReasons?.length ? '<span class="gr-pill none">grades withheld</span>' : '');
    const fml = (s) => `${abbr(s.team)} ${fmtML(fairML(s.p))}`;
    const bml = (s) => `${abbr(s.team)} ${fmtML(s.book)}`;
    const model = `<div class="gr-big">${fml(pick)}</div>
      <div class="gr-sm">${(pick.p * 100).toFixed(1)}% model · ${fml(other)} <span class="gr-prob">${(other.p * 100).toFixed(1)}% model</span></div>`;
    const first = mv?.first, last = mv?.last;
    const mvML = moveTxt(pick.side === 'home' ? first?.hML : first?.aML, pick.side === 'home' ? last?.hML : last?.aML, fmtML);
    const book = `<div class="gr-big">${pick.book != null ? bml(pick) : '<span class="gr-none">no line</span>'}</div>
      <div class="gr-sm">${pick.mktP != null ? `${(pick.mktP * 100).toFixed(1)}% market` : ''}${other.book != null ? ` · ${bml(other)}` : ''}${other.mktP != null ? ` <span class="gr-prob">${(other.mktP * 100).toFixed(1)}% market</span>` : ''}${mvML}</div>`;
    const rows = sp ? [{ label: abbr(g.away), handle: sp.away?.ml_handle, bets: sp.away?.ml_bets }, { label: abbr(g.home), handle: sp.home?.ml_handle, bets: sp.home?.ml_bets }] : [];
    const extras = [moneyRows(rows)];
    // v160: the divergence feeds the model; say where it went.
    sharpSignals(g, sp, mv).forEach((s) => extras.push(flag(s.replace(/^[💰🔪]\s*/u, ''))));
    if (sp && pred?.sharp) extras.push(`<div class="ai-why">Folded into the model's pick: ${pred.sharp.pts > 0 ? '+' : ''}${pred.sharp.pts.toFixed(1)} points toward ${esc(pred.winner.name)}.</div>`);
    // v316: what the old "Betting Odds" banner said, on the card it belongs to.
    if (pick.book != null && typeof AI_MATH !== 'undefined') {
      const v = AI_MATH.value(pick.p, pick.book);
      if (v) extras.push(`<div class="ai-why">${fmtML(pick.book)} needs ${(v.breakeven * 100).toFixed(1)}% to break even · model ${(pick.p * 100).toFixed(1)}% → ${v.ev > 0 ? 'positive' : 'no'} model EV${v.ev > 0 ? ' (unvalidated)' : ''}.</div>`);
    }
    if (sport === 'nfl' && typeof nflNoBet === 'function' && nflNoBet(sport, 'winner', pred)) extras.push(`<div class="ai-nobet">${esc(nflNoBet(sport, 'winner', pred))}</div>`);
    const mlRes = isFinal && hs !== as ? (pick.side === 'home') === (hs > as) : isFinal ? 'push' : null;
    parts.push(card('Moneyline', (pill || '') + res(mlRes), model, book, extras.join('')));
    // Plain strings (model prose, feed reasons) are escaped here; every other
    // note below is composed from already-escaped pieces.
    notes.push(...[
      'Sports Hub model, independent of Action. Market % removes the bookmaker margin using both quotes. Grades measure model/market disagreement, not proven betting value.',
      ...(pred.blockedReasons || []),
      ...(sport === 'mlb' ? [
        'Starting-pitcher season stats and recent starts feed the model. Team OPS is a season average, not a confirmed batting lineup. Stats may be cached for up to 6 hours; bullpen and weather are not modeled.',
        ...(pred.notes || []).filter((n) => /^(SP:|SP form|Team OPS:|Starter innings)/.test(n)),
      ] : []),
    ].map((n) => esc(n)));
    // v332: the Moneyline pill already says "grades withheld"; the reason
    // lives in the notes toggle instead of its own line between the cards.
    if (pred.thin || pred.blockedReasons?.length) notes.push('Incomplete model inputs — grades withheld.');

    // ---- Spread --------------------------------------------------------------
    if (ATS_SPORTS.has(sport) && pred.projMargin != null && info?.spread != null) {
      const hsp = Number(info.spread);                 // home-oriented
      const mLine = -pred.projMargin;                  // the model's own home number
      const ats = atsRead(sport, g, pred, info);
      const fmt = (v) => `${v > 0 ? '+' : ''}${Number(v).toFixed(1)}`;
      // Name the side the number favours, never "X by −14" (v205).
      const favSide = (home) => (home ? `${abbr(g.home)} ${fmt(hsp)}` : `${abbr(g.away)} ${fmt(-hsp)}`);
      const modelFav = pred.projMargin >= 0;
      const pill = !ats ? ''
        : ats.pinned ? `<span class="gr-pill none">no play · model tops out near ${Math.abs(pred.projMargin).toFixed(1)}</span>`
        : `<span class="gr-pill ${heatCls(ats.edge, ATS_EDGE_MIN[sport] ?? 2)}">${esc(ats.label)} · ${Math.abs(ats.edge).toFixed(1)} pts${ats.qualifies ? '' : ' · read only'}</span>`;
      const model = `<div class="gr-big">${modelFav ? abbr(g.home) : abbr(g.away)} ${fmt(modelFav ? mLine : -mLine)}</div>
        <div class="gr-sm">projects ${modelFav ? abbr(g.home) : abbr(g.away)} by ${Math.abs(pred.projMargin).toFixed(1)}</div>`;
      const book = `<div class="gr-big">${favSide(hsp <= 0)}</div>
        <div class="gr-sm">${moveTxt(mv?.first?.sp, mv?.last?.sp, (v) => fmt(v)) || (pred.locked ? '' : 'no spread move seen')}</div>`;
      const rows = sp ? [{ label: abbr(g.away), handle: sp.away?.spread_handle, bets: sp.away?.spread_bets }, { label: abbr(g.home), handle: sp.home?.spread_handle, bets: sp.home?.spread_bets }] : [];
      const lean = leanOf(rows);
      const extras = [moneyRows(rows), lean ? flag(`Dollars lean ${esc(lean.label)} on the spread — ${Math.round(lean.handle)}% of $ on ${Math.round(lean.bets)}% of bets`) : ''];
      if (!ats?.qualifies && ats && !ats.pinned) extras.push(`<div class="ai-why">${Math.abs(ats.edge).toFixed(1)} pts is under the ${ATS_EDGE_MIN[sport] ?? 2}-pt play bar — still tracked, not a play.</div>`);
      const spP = typeof marketProbabilityFor === 'function' ? marketProbabilityFor({ g, sport, p: pred, atsR: ats }, 'spread') : null;
      if (spP) extras.push(`<div class="ai-why">Experimental cover chance ${(spP.prob * 100).toFixed(1)}% excluding pushes (${spP.n} past errors).</div>`);
      const cov = isFinal && ats ? (hs - as) + hsp : null;   // >0 home covers
      const spRes = cov == null ? null : cov === 0 ? 'push' : (cov > 0) === !!ats.home;
      parts.push(card('Spread', (pill || '') + res(spRes), model, book, extras.join('')));
    } else if (ATS_SPORTS.has(sport) && pred.projMargin != null) {
      parts.push(card('Spread', '', `<div class="gr-big">${pred.projMargin >= 0 ? abbr(g.home) : abbr(g.away)} by ${Math.abs(pred.projMargin).toFixed(1)}</div>`, '<div class="gr-big"><span class="gr-none">no spread posted</span></div>', ''));
    }

    // ---- Total ---------------------------------------------------------------
    if (pred.projTotal != null) {
      const tr = totalRead(sport, pred, info), only = projectionOnly(sport, 'total');
      const line = info?.ou != null ? Number(info.ou) : null;
      // model 50.7 vs 52.5 → Under. Football totals name no side (v401).
      const side = line != null && !only ? (pred.projTotal < line ? 'Under' : pred.projTotal > line ? 'Over' : null) : null;
      const pill = only ? `<span class="gr-pill none">${isFinal ? `final total ${hs + as}` : tr?.broken ? 'data hole — ignore this number' : 'projection only'}</span>`
        : !tr ? (side == null && line != null ? '<span class="gr-pill none">model lands on the number</span>' : '')
        : tr.broken ? '<span class="gr-pill none">data hole — not a play</span>'
        : `<span class="gr-pill ${heatCls(tr.diff, TOT_EDGE_MIN[sport] ?? 1)}">${tr.side === 'OVER' ? 'Over' : 'Under'} ${tr.line} · ${Math.abs(tr.diff).toFixed(1)} ${sport === 'mlb' ? 'runs' : 'pts'}${tr.qualifies ? '' : ' · read only'}</span>`;
      const model = `<div class="gr-big">${pred.projTotal.toFixed(1)}</div><div class="gr-sm">model total${side ? ` → ${side}` : ''}</div>`;
      const book = `<div class="gr-big">${line != null ? `O/U ${line}` : '<span class="gr-none">no total posted</span>'}</div>
        <div class="gr-sm">${moveTxt(mv?.first?.ou, mv?.last?.ou, (v) => String(v))}</div>`;
      // VSiN prints the total group on the away row as Over and the home row as
      // Under (confirmed against the live DK page, Oct 2026).
      const rows = sp ? [{ label: 'Over', handle: sp.away?.total_handle, bets: sp.away?.total_bets }, { label: 'Under', handle: sp.home?.total_handle, bets: sp.home?.total_bets }] : [];
      const ln = leanOf(rows);
      const extras = [moneyRows(rows), ln ? flag(`Dollars lean the ${esc(ln.label)} — ${Math.round(ln.handle)}% of $ on ${Math.round(ln.bets)}% of bets`) : ''];
      if (only) extras.push('<div class="ai-why">A projection, not a pick. On football totals the betting line has been closer than the model.</div>');
      else if (tr && !tr.broken && !tr.qualifies) extras.push(`<div class="ai-why">${Math.abs(tr.diff).toFixed(1)} ${sport === 'mlb' ? 'runs' : 'pts'} is under the ${TOT_EDGE_MIN[sport] ?? 1}-${sport === 'mlb' ? 'run' : 'pt'} play bar — still tracked, not a play.</div>`);
      const toP = tr && !only && typeof marketProbabilityFor === 'function' ? marketProbabilityFor({ g, sport, p: pred, totR: tr }, 'total') : null;
      if (toP) extras.push(`<div class="ai-why">Experimental hit chance ${(toP.prob * 100).toFixed(1)}% excluding pushes (${toP.n} past errors).</div>`);
      const tot = isFinal && line != null && side ? hs + as : null;
      const toRes = tot == null ? null : tot === line ? 'push' : (tot > line) === (side === 'Over');
      parts.push(card('Total', (pill || '') + res(toRes), model, book, extras.join('')));
    }
  }

  // ---- splits availability (only when nothing above could show them) -------
  if (!sp && report?.splits && !report.splits.ok) {
    parts.push(`<div class="gr-unavail">${bookName} betting splits unavailable — ${esc(report.splits.error || 'source down')}.</div>`);
  } else if (!sp && report?.splits?.ok) {
    const listed = (report.splits.games || []).length;
    parts.push(`<div class="gr-unavail">${listed
      ? `No DK splits for this game — ${listed} game${listed === 1 ? '' : 's'} posted, this one isn't among them.`
      : 'No DK splits posted for this league right now.'}</div>`);
  } else if (sp) {
    notes.push(`Money and bets % are ${bookName} moneyline, spread and total splits via VSiN. A side whose dollars run ahead of its tickets by 7+ points is flagged; that is a divergence, not verified sharp money.`);
  }

  // ---- movement & method notes (collapsed; the bars this replaced were noise)
  if (mv) {
    const f = mv.first, l = mv.last;
    const changes = [];
    if (f.hML != null && l.hML != null && f.hML !== l.hML) changes.push(`${abbr(g.home)} ML ${fmtML(f.hML)} → ${fmtML(l.hML)}`);
    if (f.aML != null && l.aML != null && f.aML !== l.aML) changes.push(`${abbr(g.away)} ML ${fmtML(f.aML)} → ${fmtML(l.aML)}`);
    if (f.sp != null && l.sp != null && f.sp !== l.sp) changes.push(`spread ${f.sp} → ${l.sp}`);
    if (f.ou != null && l.ou != null && f.ou !== l.ou) changes.push(`O/U ${f.ou} → ${l.ou}`);
    if (!changes.length && f.details && l.details && f.details !== l.details) changes.push(`${esc(f.details)} → ${esc(l.details)}`);
    notes.push(`Observed line movement: ${changes.length ? changes.join(' · ') : 'No net price/total change since first observation'} — ${mv.src === 'server' ? `server tracking since ${esc(since)}` : `since first seen on this device (${esc(since)})`}.`);
  }
  const mh = moveHistory(sport, g, report);
  const con = bookConsensus(data);
  if (mh) {
    const c = countMoves(mh.hist);
    const bits = [];
    if (c.homeIn || c.awayIn) bits.push(`observed price shortenings: ${abbr(g.home)} ${c.homeIn}, ${abbr(g.away)} ${c.awayIn}`);
    if (c.spHome || c.spAway) bits.push(`spread moves: toward ${abbr(g.home)} ${c.spHome}, toward ${abbr(g.away)} ${c.spAway}`);
    if (c.ouDown || c.ouUp) bits.push(`total moves: Under ${c.ouDown}, Over ${c.ouUp}`);
    notes.push(`${bits.length ? bits.join(' · ') : `No price shortenings or total/spread changes counted across ${c.n} check${c.n === 1 ? '' : 's'}`}. Price changes only; not verified sharp money. Pre-game line only — live in-game prices are ignored. ${mh.src === 'server'
      ? 'Counted from the backend\'s snapshots, which only poll while it\'s awake, so this undercounts.'
      : 'Counted from what this device saw while the app was open, so this undercounts.'}`);
  }
  if (con) {
    const m = con.moved, bits = [];
    if (m.ouDown || m.ouUp) bits.push(`${m.ouDown} book${m.ouDown === 1 ? '' : 's'} moved toward the Under, ${m.ouUp} toward the Over`);
    if (m.spHome || m.spAway) bits.push(`${m.spHome} toward ${abbr(g.home)}, ${m.spAway} toward ${abbr(g.away)} on the spread`);
    const spread = (arr, label) => arr.length > 1 ? `${label}: ${arr.map(([v, n]) => `${v} ×${n}`).join(' · ')}` : '';
    const split = [spread(con.ouSpread, 'Totals'), spread(con.spSpread, 'Spreads')].filter(Boolean);
    notes.push(`Across ${con.n} book${con.n === 1 ? '' : 's'}: ${[...bits, ...split].join('; ') || 'all on the same number right now'}.`);
  }
  // v316: the factor breakdown (the old "Why — Factor Breakdown" section)
  // lives in the same toggle as the notes — one "why", not two.
  const why = pred && typeof aiFactors === 'function' ? aiFactors(pred, sport).replace(/<div class="md-section-title">[^<]*<\/div>/, '') : '';
  if (why || notes.length) parts.push(`<details class="gr-model-notes"><summary>Why this read · inputs &amp; movement</summary>${why}${notes.map((n) => `<div class="ai-why">${n}</div>`).join('')}</details>`);
  if (!parts.length) return '';
  // Where the money % come from, so it never reads as the same number another
  // app shows: DraftKings only (via VSiN) vs Action Network's multi-book blend.
  const fetched = report?.splits?.fetched ? Number(report.splits.fetched) * (Number(report.splits.fetched) > 2e10 ? 1 : 1000) : null;
  const src = sp ? `<div class="gr-src">Money % = ${bookName.replace(/ via VSiN$/i, '')} only, via VSiN${fetched ? ` · updated ${esc(new Date(fetched).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}` : ''} · multi-book apps (Action, etc.) will show different %.</div>` : '';
  return `<div class="md-section-title acc-open">📊 Game Report</div>${src}<div class="gr-card gr-cards">${parts.join('')}</div>`;
}

// Persistent model performance tally (vs results and vs the betting line).
const TALLY_KEY = 'sportshub:aitally';
// Supabase is the durable, cross-device record; the device tally remains for
// every historical pick made before cloud capture. Event+market keys make the
// merge deterministic, with the server's immutable observation winning when
// both stores contain the same pick.
const getTally = () => {
  let local = {};
  try { local = JSON.parse(localStorage.getItem(TALLY_KEY) || '{}'); } catch (_) {}
  try { return { ...local, ...(globalThis.SportsHubCloudAI?.maps()?.tally || {}) }; }
  catch (_) { return local; }
};
// meta (added v83): s sport, d date YYYYMMDD, cf confidence, p pick name,
// m matchup label — powers the report card. Older entries only have {c,e}.
function recordResult(id, correct, edge, meta) {
  if (getTally()[id]) return; // graded once; re-renders of a final must not wipe the meta
  let t = {};
  try { t = JSON.parse(localStorage.getItem(TALLY_KEY) || '{}'); } catch (_) {}
  t[id] = { c: correct == null ? null : correct ? 1 : 0, e: edge, ...(meta || {}) };
  localStorage.setItem(TALLY_KEY, JSON.stringify(t));
}
function tallyStats(sport) {
  // Totals (':t', t:1) and ATS (':s', a:1) picks live in the same store but
  // each counts as its OWN record — three separate markets. Mixing them into
  // the moneyline W-L would muddy the calibration the report card exists to
  // show, and would hide the thing that matters most in football: the model
  // can be good at picking winners and bad at beating the number, or vice
  // versa, and one blended number can't tell you which.
  const t = getTally(); let w = 0, n = 0, eh = 0, en = 0, tw = 0, tn = 0, aw = 0, an = 0;
  Object.values(t).forEach((r) => {
    // v213: an optional sport filter, so the AI Picks tab can show one league's
    // record on its own. ⚠️ Pre-v83 entries carry no `s` and are therefore
    // dropped from every filtered view — that is correct (they cannot be
    // attributed) and the panels say how many were left out.
    if (sport && r.s !== sport) return;
    if (r.pu || r.c == null) return; // pushes never become losses
    if (r.t) { tn++; if (r.c) tw++; return; }
    if (r.a) { an++; if (r.c) aw++; return; }   // ATS: its own market, its own record
    n++; if (r.c) w++; if (r.e === 'h') { eh++; en++; } else if (r.e === 'm') en++;
  });
  return { w, l: n - w, n, eh, el: en - eh, en, tw, tl: tn - tw, tn, aw, al: an - aw, an };
}
// Report-card slices of the tally: record by confidence bucket / sport / last
// 7 days, plus the most recent graded picks (entries with v83+ meta only).
function tallyDetails(sport) {
  // 🚨 v202 — the KEY matters, not just the value. Recent results is capped at
  // 15 rows and was sorted by DATE ALONE; Array.sort is stable, so within a
  // date the order fell back to localStorage insertion order — which is
  // market-grouped, because commitRow writes the moneyline first and the
  // spread/total after. On a college Saturday that meant the window filled
  // with 13 straight moneylines and pushed every spread loss off the bottom.
  // The keys carry the market suffix (`:t`/`:s`), so they are what lets the
  // list group by GAME instead. Copied, never mutated in place.
  const all = Object.entries(getTally()).map(([k, v]) => ({ ...v, _k: k }));
  // v213: one league's slice of the record. Entries with no sport stamp are
  // pre-v83 and cannot be attributed, so a filtered view drops them and
  // reports how many (`unlabelled`) rather than silently shrinking.
  const entries = sport ? all.filter((r) => r.s === sport) : all;
  const unlabelled = sport ? all.filter((r) => !r.s).length : 0;
  // Finer buckets than v83's three (v138): after the calibration shrink almost
  // every MLB pick lands between 50 and 72, so "50–59 / 60–69 / 70+" collapsed
  // the whole range into two rows and hid the miscalibration.
  const bucketOf = (cf) => (cf >= 70 ? '70%+' : cf >= 65 ? '65–69%' : cf >= 60 ? '60–64%' : cf >= 55 ? '55–59%' : '50–54%');
  const buckets = {}, sports = {};
  // cfSum tracks what the model CLAIMED, so each bucket can show claimed vs
  // actual — the gap is the number that says whether to trust a "70%" pick.
  const bump = (o, k, win, cf) => {
    const r = (o[k] = o[k] || { w: 0, n: 0, cfSum: 0 });
    r.n++; if (win) r.w++; if (cf != null) r.cfSum += cf;
  };
  // Entries with no stored confidence (pre-v83, or picks graded before the meta
  // existed) can't be calibrated and shouldn't quietly pad the headline record.
  let legacy = 0;
  const weekCut = Number(ymd(new Date(Date.now() - 7 * 86400000)));
  const week = { w: 0, n: 0 };
  // Totals get an O/U split + a projected-total bias read, because the failure
  // mode they actually exhibit is directional: a season-average projection that
  // runs high fires OVER far more often than UNDER, and a 50% record hides it.
  const totals = { w: 0, n: 0, ow: 0, on: 0, uw: 0, un: 0, biasSum: 0, biasN: 0 };
  // Totals per sport as well as overall: the OVER lean the v159 export found is
  // an MLB projection problem, and lumping football totals in with it would
  // hide whether the same skew exists there.
  const totalsBySport = {};
  // Sharp money (v160): sh = points the DK dollars-vs-tickets factor moved the
  // pick, signed toward the side taken. Positive = the big money agreed with
  // the model; negative = the model took the other side anyway. Splitting the
  // record on that sign is how we find out whether the factor earns its weight.
  // v200: `live`/`ml` alongside them = of every graded moneyline pick, how many
  // were made while the DK splits feed was actually readable (sr). agree+against
  // only ever counts games that ALSO cleared the 7-point deadband, so on its own
  // it cannot say whether a small sample means "the money is usually balanced"
  // or "the factor never ran". This row is the difference.
  const sharp = { agree: { w: 0, n: 0 }, against: { w: 0, n: 0 }, live: 0, ml: 0 };
  // ATS (v164): its own overall record, plus a per-sport split so NFL and CFB
  // can be read apart — and, beside it, `mlBySport` keeps the moneyline record
  // per sport. Football lives and dies on the number, so "61% straight up but
  // 44% against the spread" is the single most useful thing this card can say.
  const ats = { w: 0, n: 0, bias: 0, biasN: 0 };
  const atsBySport = {};
  // Record by ladder tier (v164). tr is stored from this build forward, so
  // this stays empty until new picks grade — deliberately shown as
  // "collecting" rather than back-filled from a gap we never saved.
  const tiers = {};
  const recent = [];
  entries.forEach((r) => {
    if (r.pu) { if (r.p) recent.push(r); return; }
    const win = !!r.c;
    if (r.t) { // O/U picks: own record, but in history
      totals.n++; if (win) totals.w++;
      if (r.s) bump(totalsBySport, r.s, win);
      const over = String(r.p || '').startsWith('OVER');
      if (over) { totals.on++; if (win) totals.ow++; } else if (String(r.p || '').startsWith('UNDER')) { totals.un++; if (win) totals.uw++; }
      // pt (v159+) is the model's projected total; the line rides in p ("OVER 8.5").
      const ln = Number(String(r.p || '').split(' ').pop());
      if (r.pt != null && isFinite(ln)) { totals.biasSum += r.pt - ln; totals.biasN++; }
      if (r.p) recent.push(r);
      return;
    }
    if (r.a) { // ATS picks: own record + per-sport split, but in history
      ats.n++; if (win) ats.w++;
      if (r.s) bump(atsBySport, r.s, win);
      if (r.pm != null) { ats.bias += r.pm; ats.biasN++; }
      if (r.p) recent.push(r);
      return;
    }
    sharp.ml++;
    if (r.sr) sharp.live++;
    if (r.sh && r.q?.sharpMode !== 'monitor') { const k = r.sh > 0 ? 'agree' : 'against'; sharp[k].n++; if (win) sharp[k].w++; }
    if (r.tr) bump(tiers, r.tr, win, r.cf);
    if (r.cf != null) bump(buckets, bucketOf(r.cf), win, r.cf); else legacy++;
    if (r.s) bump(sports, r.s, win);
    if (r.d != null && Number(r.d) >= weekCut) { week.n++; if (win) week.w++; }
    if (r.p) recent.push(r);
  });
  // Date desc, then all three markets of the SAME GAME together, then
  // moneyline → spread → total within that game. Grouping by game is what
  // makes the capped window an honest sample: you see that Georgia won AND
  // failed to cover AND went under, instead of fifteen moneylines in a row.
  const baseId = (r) => String(r._k || '').replace(/:(t|s)$/, '');
  const mktRank = (r) => (r.a ? 1 : r.t ? 2 : 0);
  recent.sort((a, b) => Number(b.d || 0) - Number(a.d || 0)
    || (baseId(a) < baseId(b) ? -1 : baseId(a) > baseId(b) ? 1 : 0)
    || mktRank(a) - mktRank(b));
  return { total: entries.length, allTotal: all.length, unlabelled, sport: sport || null,
    buckets, sports, week, totals, totalsBySport, sharp, legacy, tiers,
    // v201: the pool is deeper than the card shows because Recent picks is now
    // sorted by the league you're looking at — slicing to 15 by date first
    // would mean a league with a few older results could never appear at all.
    ats, atsBySport, recent: recent.slice(0, 60) };
}
const matchupLabel = (sport, g) =>
  `${g.away.abbr || g.away.name} @ ${g.home.abbr || g.home.name}`;

// Pending picks: every prediction is stashed so the running record keeps
// building even if you're not on the AI Picks tab when a game ends. On load
// we look up each pending game's final result and fold it into the tally.
const PENDING_KEY = 'sportshub:pending';
const getPending = () => { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '{}'); } catch (_) { return {}; } };
const setPending = (p) => { try { localStorage.setItem(PENDING_KEY, JSON.stringify(p)); } catch (_) {} };
function recordPick(id, sport, date, pick, fav, conf, isEdge, meta = {}) {
  if (!id || !pick) return;
  if (getTally()[id]) return; // already graded
  const p = getPending();
  // 🚨 v200 — first-write-wins, with ONE exception. The recorder logs the slate
  // immediately so a pick is never lost to a session that ends before the
  // backend wakes; if the splits feed then answers, a second pass re-runs the
  // model and upgrades the entry in place (meta.up). It is allowed only while
  // the pick is still PREGAME/live and ungraded, so this is a forecast being
  // updated with information that arrived before kickoff — never a result being
  // re-predicted after the fact (the v138 look-ahead rule). And it only ever
  // upgrades UPWARD: an entry that already carries a live-feed read is never
  // overwritten by one that doesn't.
  if (p[id]) return; // immutable first pregame observation; upgrades are display-only
  // eg carries the qualified-edge flag (gap-filtered) so deferred grading
  // counts the same picks toward the vs-line record as live grading does.
  // sh (v160) = probability points the sharp-money factor moved this pick,
  // signed toward the side taken. Stored so the signal can be graded.
  // gp/tr (v164) = the model-vs-market gap and the tier it put the pick in.
  // Without these the ladder can never be measured: a graded entry used to
  // carry only a yes/no edge flag, so "did gap-10 picks beat gap-5 picks?"
  // was unanswerable about games already played. Storing them now means the
  // by-tier record starts accumulating from this build forward.
  p[id] = { sport, date, pick, fav: fav || null, conf: conf ?? null, eg: isEdge ? 1 : 0,
    // m (v185): the matchup label. Grading re-derives it from the game, so this
    // is purely so the "logged, awaiting results" panel can NAME what it's
    // holding — a queue that says "22 picks" is not the same reassurance as one
    // that says "SJSU @ USC · USC Trojans 90%".
    ...(meta.m ? { m: meta.m } : {}),
    ...(meta.sh != null ? { sh: meta.sh } : {}),
    // sr (v200) = the DK splits feed was live when this pick was made, whether
    // or not this particular game had a qualifying divergence. It is what makes
    // "the money was balanced" tellable from "the feed never answered".
    ...(meta.sr != null ? { sr: meta.sr } : {}),
    ...(meta.gp != null ? { gp: meta.gp } : {}),
    // st = ESPN's seasonType (1 pre / 2 regular / 3 post). Stored so
    // clearNflPreseason can tell a preseason pick from a real one without
    // trusting a hand-maintained kickoff date. See that function.
    ...(meta.st != null ? { st: meta.st } : {}),
    ...(meta.tr ? { tr: meta.tr } : {}), ...(meta.q ? { q: meta.q } : {}) };
  setPending(p);
}
// ATS pick (v164, football): keyed `${gameId}:s` so it never collides with the
// moneyline pick or the totals pick — the three are separate markets and keep
// separate records. `line` is the picked side's own spread; `home` says which
// side that is, which is all grading needs.
function recordAtsPick(gameId, sport, date, ats, m, st, q) {
  const id = `${gameId}:s`;
  if (!gameId || !ats) return;
  if (getTally()[id]) return;
  const p = getPending();
  if (p[id]) return;
  p[id] = { sport, date, a: 1, pick: ats.label, home: ats.home ? 1 : 0,
    hsp: ats.homeSpread, proj: ats.proj, ...(m ? { m } : {}), ...(q ? { q } : {}),
    ...(st != null ? { st } : {}) };
  setPending(p);
}
// Did the picked side cover? Home covers when (homeMargin + homeSpread) > 0.
// Exactly 0 is a push and is dropped ungraded, same as a totals push.
function atsResult(g, homeSpread, tookHome) {
  if (g.home.score == null || g.away.score == null) return null;
  const margin = (g.home.score - g.away.score) + Number(homeSpread);
  if (!isFinite(margin) || margin === 0) return null; // push
  return tookHome ? margin > 0 : margin < 0;
}
// Totals pick: keyed `${gameId}:t` so it never collides with the side pick.
// proj (v159) = the model's projected total at pick time. Without it a graded
// export shows only WHICH side we took, so a directional skew (the OVER lean)
// can be seen but never sized — see the projected-total bias note in the card.
function recordTotalPick(gameId, sport, date, side, line, proj, tier, m, st, q) {
  const id = `${gameId}:t`;
  if (!gameId || !side || line == null) return;
  if (getTally()[id]) return;
  const p = getPending();
  if (p[id]) return;
  p[id] = { sport, date, t: 1, pick: side, line, proj: proj ?? null, ...(q ? { q } : {}),
    ...(tier ? { tr: tier } : {}), ...(m ? { m } : {}),
    ...(st != null ? { st } : {}) };
  setPending(p);
}

// 🚨 v185 — what's logged but not yet graded. The Report Card has only ever
// read the TALLY, i.e. graded results, so after v183/v184 started logging
// everything there was still no way to see that it was working: a CFB pick made
// on Monday shows up nowhere until Saturday's game finishes AND gradePending
// folds it in. The owner asked twice whether their games were being stored,
// which is the app failing to answer a fair question about its own state.
function pendingSummary(sport) {
  let p = getPending();
  try { p = { ...p, ...(globalThis.SportsHubCloudAI?.maps()?.pending || {}) }; } catch (_) {}
  const by = {}; const list = [];
  let total = 0;
  // v200: shLive/shMl = of the moneyline picks sitting in the queue, how many
  // were logged while the DK splits feed was answering. This is the FASTEST
  // read on whether the sharp factor is actually reaching the recorder — the
  // graded record takes days to say anything, but today's slate is right here.
  let shLive = 0, shMl = 0;
  Object.values(p).forEach((e) => {
    if (!e || !e.sport) return;
    if (sport && e.sport !== sport) return;      // v213: one league's queue
    const r = (by[e.sport] = by[e.sport] || { n: 0, ml: 0, ats: 0, tot: 0 });
    if (e.a) r.ats++; else if (e.t) r.tot++; else { r.ml++; shMl++; if (e.sr) shLive++; }
    r.n++; total++;
    list.push(e);
  });
  // Newest first: the games just logged are the ones the owner is checking on.
  list.sort((a, b) => Number(b.date || 0) - Number(a.date || 0));
  return { by, total, list, shLive, shMl };
}
// The seasonType to file a graded pick under: what was stored when the pick
// was made, else what the re-fetched game says. Grading is where a pending
// entry becomes permanent, so this is the last chance to carry the flag that
// keeps clearNflPreseason off a real result.
const stOf = (entry, g) => entry?.st ?? g?.seasonType ?? null;

async function gradePending() {
  const p = getPending();
  const initialIds = Object.keys(p);
  const tally = getTally();
  const groups = {};
  let changed = false;
  const cutoff = Number(ymd(new Date(Date.now() - 14 * 86400000))); // purge stale (>14d)
  Object.keys(p).forEach((id) => {
    if (tally[id]) { delete p[id]; changed = true; return; }            // already graded
    const { sport, date } = p[id];
    if (Number(date) < cutoff) return; // retain unresolved games; never silently erase evidence
    (groups[`${sport}|${date}`] = groups[`${sport}|${date}`] || []).push(id);
  });
  await Promise.all(Object.entries(groups).map(async ([key, ids]) => {
    const [sport, date] = key.split('|');
    let games = [];
    // allRanks: grade against the UNFILTERED board. A CFB pick is made off the
    // ranked slate, but a team can fall out of the poll between kickoff and the
    // next time this runs — and if the re-fetched slate is re-filtered against
    // the new poll, that game disappears and the pick is silently purged at the
    // 14-day cutoff. Those are exactly the picks worth learning from (upsets
    // involving bubble teams), so grading ignores the gate entirely.
    try { games = await getGames(sport, date, { allRanks: true, fresh: true }); } catch (_) { return; }
    const byId = {}; games.forEach((g) => (byId[g.id] = g));
    ids.forEach((id) => {
      // Strip ANY market suffix, not just totals: ATS picks are keyed `:s`
      // (v164) and this only stripped `:t`, so every deferred ATS pick looked
      // up a game id that doesn't exist, silently failed to grade, and was
      // purged at the 14-day cutoff. The live path in renderPredictions graded
      // them fine, which is why the tests missed it.
      const g = byId[id.replace(/:(t|s)$/, '')]; if (!g || gameState(g) !== 'final') return;
      const entry = p[id];
      if (g.home.score == null || g.away.score == null || /cancel|postpon|suspend/i.test(g.statusText || '')) return;
      const evidence = entry.q ? { q: { ...entry.q, finalHome: g.home.score, finalAway: g.away.score } } : {};
      if (entry.a) { // ATS pick: did the side we took cover? (push → drop)
        const hit = atsResult(g, entry.hsp, !!entry.home);
        recordResult(id, hit, null,
          { s: sport, d: Number(date), a: 1, p: entry.pick, m: matchupLabel(sport, g), ...evidence, ...(hit == null ? { pu: 1 } : {}),
            ...(stOf(entry, g) != null ? { st: stOf(entry, g) } : {}),
            ...(entry.proj != null ? { pm: entry.proj } : {}) });
        delete p[id]; changed = true; return;
      }
      if (entry.t) { // totals pick: grade combined score vs the line (push → drop)
        const total = g.home.score != null && g.away.score != null ? g.home.score + g.away.score : null;
        if (total == null) return;
        const hit = total === entry.line ? null : entry.pick === 'OVER' ? total > entry.line : total < entry.line;
        recordResult(id, hit, null,
          { s: sport, d: Number(date), t: 1, p: `${entry.pick} ${entry.line}`, m: matchupLabel(sport, g), ...evidence, ...(hit == null ? { pu: 1 } : {}),
            ...(entry.proj != null ? { pt: Math.round(entry.proj * 10) / 10 } : {}),
            ...(stOf(entry, g) != null ? { st: stOf(entry, g) } : {}),
            ...(entry.tr ? { tr: entry.tr } : {}) });
        delete p[id]; changed = true; return;
      }
      const actual = winnerName(g);
      if (!actual || actual === 'TIE') return; // settlement rules differ; retain for review
      const { pick, fav, conf, eg, sh, sr, gp, tr } = entry;
      const hit = actual === pick;
      const wasEdge = eg != null ? !!eg : !!(fav && pick !== fav); // old entries: fav comparison
      recordResult(id, hit, wasEdge ? (hit ? 'h' : 'm') : null,
        { s: sport, d: Number(date), cf: conf ?? null, p: pick, m: matchupLabel(sport, g), ...evidence,
          ...(sh != null ? { sh } : {}), ...(sr != null ? { sr } : {}),
          ...(stOf(entry, g) != null ? { st: stOf(entry, g) } : {}),
          ...(gp != null ? { gp } : {}), ...(tr ? { tr } : {}) });
      delete p[id]; changed = true;
    });
  }));
  if (changed) {
    // A new slate can log while score requests are in flight. Remove only
    // entries processed from this snapshot, never overwrite the newer queue.
    const latest = getPending();
    initialIds.forEach((id) => { if (!(id in p)) delete latest[id]; });
    setPending(latest);
  }
}

// The one-sided-lean warning the v159 export earned: an unbiased projection
// against a symmetric threshold should split OVER/UNDER near 50/50, so a heavy
// lean means the projected total sits off the book's, not that OVERs are live.
function det0OverLean(det) {
  const t = det?.totals;
  if (!t || t.on + t.un < 10) return '.';
  const share = t.on / (t.on + t.un);
  if (share < 0.65 && share > 0.35) return '.';
  const side = share >= 0.65 ? 'OVER' : 'UNDER';
  return ` — but ${Math.round((share >= 0.65 ? share : 1 - share) * 100)}% of them are ${side}, which is a projection sitting off the book's, not a live side.`;
}

// ============== AI Picks: shared panel helpers (v213) =====================
// Until v213 the whole record lived in ONE collapsed "Model Report Card"
// button at the bottom of the ladder, with nine sub-sections stacked inside
// it — so the two questions the owner actually asks ("how has it done" and
// "what is it computing") were both buried under the day's slate and behind a
// tap. These helpers are what let that content be split across the Record /
// Backtest / Model sub-tabs without a single line of it being rewritten.
//
// 🚨 Under THIN_N graded picks a percentage is noise dressed as precision:
// 2-0 renders as "(100%)" and reads like a finding. Same bar everywhere.
const THIN_N = 10;
const wlOf = (r) => `${r.w}-${r.n - r.w}`;
const pctSuffix = (r) => (!r.n ? '' : r.n < THIN_N ? ' <span class="rep-cf">thin</span>' : ` (${Math.round((r.w / r.n) * 100)}%)`);
const repRow = (l, v) => `<div class="rep-row"><span class="rep-l">${l}</span><span class="rep-v">${v}</span></div>`;
const repRec = (l, r) => repRow(l, `${wlOf(r)}${pctSuffix(r)}`);
const recOrNull = (o) => (o && o.n ? wlOf(o) : null);
const btRow = (l, v) => `<div class="bt-row"><span class="rl">${l}</span><span class="rv">${v}</span></div>`;
const btTag = (r, thin = THIN_N) => {
  if (!r || !r.n) return '';
  const pc = Math.round((r.w / r.n) * 100);
  if (r.n < thin) return `<span class="bt-tag nu">${pc}% · thin</span>`;
  return `<span class="bt-tag ${pc >= 55 ? 'gd' : pc >= 50 ? 'wn' : 'bd'}">${pc}%</span>`;
};
const btRec = (l, r, thin) => btRow(l, `${wlOf(r)} ${btTag(r, thin)}`);
const aiWhy = (t, extra = '') => `<div class="ai-why" style="padding:2px 0${extra}">${t}</div>`;
const lgLabel = (s) => `${LEAGUES[s]?.emoji || ''} ${esc(LEAGUES[s]?.label || s)}`.trim();
const btCard = (title, right, body) => `<div class="bt-card"><div class="bt-h">${title}<span>${right}</span></div>${body}</div>`;

// 🧪 Calibrationing — the charts and the instruments. `sport` narrows every card
// to one league; null is the cumulative view.
function backtestPanel(det, sport, archive = false) {
  const box = el('div', 'bt-wrap');
  const scope = sport ? lgLabel(sport) : 'all leagues';
  if (sport === 'nfl' && !archive) {
    const rows = Object.values(globalThis.SportsHubCloudAI?.maps()?.tally || {}).filter(r => r.s === 'nfl' && !r.a && !r.t && !r.pu && r.q?.v === modelVersionFor('nfl') && Number.isFinite(r.q?.prob));
    box.classList.add('ai-calibration-layout');
    box.innerHTML = `<p class="ai-note">Current NFL model · all saved pregame forecasts. Earlier model versions are kept below.</p>${evaluationHTML('nfl', true)}<section class="bt-card ai-calibration-card"><h3>Win probability calibration</h3><p>Compare the model’s average win probability with how often those picks won.</p><div class="ai-calibration-scroll" role="region" aria-label="Win probability calibration" tabindex="0"><table class="ai-calibration-table"><thead><tr><th scope="col">Predicted range</th><th scope="col">Games</th><th scope="col">Average prediction</th><th scope="col">Actual win rate</th></tr></thead><tbody>${[[50,60],[60,70],[70,80],[80,101]].map(([lo,hi]) => {
      const group = rows.filter(r => r.q.prob*100 >= lo && r.q.prob*100 < hi), n = group.length;
      return `<tr><th scope="row">${lo}–${Math.min(hi-1,100)}%</th><td>${n}</td><td>${n ? (group.reduce((sum,r) => sum+r.q.prob,0)*100/n).toFixed(1)+'%' : '—'}</td><td>${n ? (group.filter(r => r.c===1).length*100/n).toFixed(1)+'%' : '—'}</td></tr>`;
    }).join('')}</tbody></table></div><p class="ai-calibration-caption">Small groups can swing sharply with one result. Empty ranges are still collecting games.</p></section>`;
    const older = el('details', 'desk-history-details');
    older.innerHTML = '<summary>Historical diagnostics</summary><p>Earlier model versions and device records. These are separate from the current NFL model above.</p>';
    older.appendChild(backtestPanel(det, sport, true));box.appendChild(older);return box;
  }

  // ---- calibration chart ----
  const BK = ['50–54%', '55–59%', '60–64%', '65–69%', '70%+'];
  const have = BK.filter((k) => det.buckets[k]?.n);
  if (have.length) {
    const bars = have.map((k) => {
      const r = det.buckets[k];
      const act = Math.round((r.w / r.n) * 100);
      const said = r.cfSum ? Math.round(r.cfSum / r.n) : act;
      // Bars are scaled across 40–80% so the differences that matter are
      // visible; a 0-based axis would squash every bar into the same block.
      const h = (v) => `${clamp(((v - 40) / 40) * 100, 4, 100).toFixed(0)}%`;
      const bad = r.n >= THIN_N && act - said < -6;
      return `<div class="bt-c">
        <div class="bt-b"><i class="said" style="height:${h(said)}"></i>
          <i class="act${bad ? ' bad' : ''}" style="height:${h(act)}"></i></div>
        <div class="bt-l">${k.replace('%', '')}</div></div>`;
    }).join('');
    const worst = have.map((k) => {
      const r = det.buckets[k];
      const act = Math.round((r.w / r.n) * 100);
      const said = r.cfSum ? Math.round(r.cfSum / r.n) : act;
      return { k, n: r.n, act, said, gap: act - said };
    }).filter((x) => x.n >= THIN_N).sort((a, b) => a.gap - b.gap)[0];
    box.appendChild(el('div', 'bt-card', `
      <div class="bt-h">Calibration — claimed vs actual<span>${det.total} graded · ${scope}</span></div>
      <div class="bt-cal">${bars}</div>
      <div class="bt-leg"><span><u class="said" style="background:rgba(143,163,160,.5)"></u>model claimed</span>
        <span><u style="background:var(--accent)"></u>actually won</span></div>
      ${worst && worst.gap < -6
        ? `<div class="bt-warn">The ${worst.k} bucket wins ${worst.act}% (${worst.gap}). Discount anything the model claims above ${worst.said - 5}%.</div>`
        : worst ? '<div class="bt-warn" style="color:var(--muted);background:transparent;border-color:transparent;padding-left:0">Confidence is tracking reality within a few points — the numbers mean what they say.</div>'
        : '<div class="bt-warn">Every bucket is under 10 graded picks, so none of them says anything yet.</div>'}`));
  } else {
    box.appendChild(el('div', 'bt-card', `
      <div class="bt-h">Calibration — claimed vs actual<span>${scope}</span></div>
      <div class="bt-warn">No graded picks carrying a confidence number yet${sport ? ` for ${scope}` : ''}. This chart is the first thing to read once they land — it says whether a "70%" pick really wins 70%.</div>`));
  }

  // ---- record by ladder tier ----
  const tr = det.tiers || {};
  const tierN = TIER_ORDER.reduce((a, k) => a + (tr[k]?.n || 0), 0);
  const tierRows = TIER_ORDER.map((k) => {
    const m = TIER_META[k];
    const lbl = `${m.head} <span class="bt-sub">${m.note}</span>`;
    if (!tr[k]?.n) return btRow(lbl, '— <span class="bt-tag nu">collecting</span>');
    return btRec(lbl, tr[k], 8);
  }).join('');
  box.appendChild(el('div', 'bt-card', `
    <div class="bt-h">Record by tier<span>${tierN ? `${tierN} graded · ${scope}` : 'new in v164'}</span></div>
    ${tierRows}
    <div class="bt-warn">${tierN >= 20
      ? 'This split is the point of the ladder: if best bets keep beating edges, raise the bar and stop showing the rest.'
      : 'Tiers are stored from v164 forward, so this fills in as new picks grade — it is not back-filled from picks that never saved their gap.'}</div>`));

  // ---- 🎯 totals ----
  // The projected-total instrument is MLB-only by construction (recordTotalBias
  // is called only for baseball), so it is shown in the cumulative view and on
  // MLB — never on a football league, where "runs" would be nonsense.
  const t = det.totals || {};
  const showTotBias = !sport || sport === 'mlb';
  if (t.n || showTotBias) {
    let body = t.n ? btRec('Totals (O/U) record', t) : btRow('Totals (O/U) record', '— <span class="bt-tag nu">collecting</span>');
    if (t.on + t.un) {
      body += btRow('OVER / UNDER picks', `${t.ow}-${t.on - t.ow} / ${t.uw}-${t.un - t.uw}`);
      const share = t.on / (t.on + t.un);
      if (t.on + t.un >= THIN_N && (share >= 0.65 || share <= 0.35)) {
        const side = share >= 0.65 ? 'OVER' : 'UNDER';
        body += `<div class="bt-warn">${Math.round((share >= 0.65 ? share : 1 - share) * 100)}% of totals picks are ${side} — a one-sided lean means the projected total sits off the book's, not that ${side}s are live.</div>`;
      }
    }
    if (t.biasN) {
      const b = t.biasSum / t.biasN;
      body += btRow('…on graded picks only', `${b > 0 ? '+' : ''}${b.toFixed(1)} runs${t.biasN < THIN_N ? ' <span class="bt-tag nu">thin</span>' : ''}`);
    }
    // The unbiased read: every game the model priced, not just the ones that
    // cleared the threshold and became picks. A pick only exists when
    // |proj - line| was already large, so measuring bias on picks measures the
    // threshold rather than the model.
    if (showTotBias) {
      const tb = totalBiasStats();
      if (tb.n) {
        body += btRow('⭐ Model total vs the book', `${tb.mean > 0 ? '+' : ''}${tb.mean.toFixed(2)} runs <span class="bt-tag nu">${tb.n} games</span>`);
        body += `<div class="bt-warn">Across every MLB game priced in the last 30 days, pick or no pick — so it measures the model, not the threshold. The row above sees only graded picks, so it overstates the skew.${tb.broken ? ` <b>${tb.broken} projection${tb.broken === 1 ? '' : 's'}</b> sat more than ${TOT_MAX_DIFF.mlb} runs off the book and ${tb.broken === 1 ? 'was' : 'were'} excluded as data holes, not bias.` : ''}</div>`;
      } else {
        body += `<div class="bt-warn">The unbiased instrument (every MLB game priced, pick or no pick) has no samples in the last 30 days yet. It is the row to read before touching MLB_SP_ERA — never the graded-picks row above it.</div>`;
      }
    }
    box.appendChild(el('div', 'bt-card', `<div class="bt-h">🎯 Totals<span>the O/U market</span></div>${body}`));
  }

  // ---- 📐 against the spread + the margin instrument ----
  const a = det.ats || { n: 0 };
  const mb = marginBiasStats();
  const mbKeys = Object.keys(mb).filter((k) => mb[k].n && (!sport || k === sport));
  const atsRelevant = !sport || ATS_SPORTS.has(sport);
  if (atsRelevant && (a.n || mbKeys.length || (sport && ATS_SPORTS.has(sport)))) {
    let body = a.n ? btRec('ATS record', a) : btRow('ATS record', '— <span class="bt-tag nu">collecting</span>');
    if (!sport) {
      Object.entries(det.atsBySport || {}).sort((x, y) => y[1].n - x[1].n).forEach(([sp, r]) => {
        body += btRec(`&nbsp;&nbsp;${lgLabel(sp)}`, r);
      });
    }
    if (a.biasN) {
      const b = a.bias / a.biasN;
      body += btRow('…avg projected margin, graded picks only', `${b > 0 ? '+' : ''}${b.toFixed(1)} (home)${a.biasN < THIN_N ? ' <span class="bt-tag nu">thin</span>' : ''}`);
    }
    // 🚨 v204 — the untruncated spread instrument. The row above sees only
    // graded PICKS, which only exist past the threshold, so it can never say
    // how far the model's number sits from the book's in general.
    mbKeys.sort((x, y) => mb[y].n - mb[x].n).forEach((sp) => {
      const o = mb[sp];
      const thin = o.n < THIN_N;
      body += btRow(`⭐ ${lgLabel(sp)} margin vs the book`, `${o.mean > 0 ? '+' : ''}${o.mean.toFixed(1)} pts <span class="bt-tag nu">${o.n} games${thin ? ' · thin' : ''}</span>`);
      if (!thin) body += btRow('&nbsp;&nbsp;model on the dog side of the number', `${Math.round(o.dogPct * 100)}%`);
    });
    body += `<div class="bt-warn">${mbKeys.length
      ? 'Across every game the book priced in the last 30 days, pick or no pick — so it measures the model, not the threshold. Negative = the model makes favourites smaller than the book does, and a dog-side share near 100% is the signature that fitting has to fix.'
      : 'The untruncated margin instrument has no samples yet. It is what the CFB rating was fitted against — read it before the ATS record, and never fit on the picks the model itself produced.'}${
      a.n && a.n < 20 ? ' Under 20 graded ATS picks: measure, don\'t tune. PD_SD and ATS_EDGE_MIN are the constants to revisit once this has a sample.' : ''}</div>`;
    box.appendChild(el('div', 'bt-card', `<div class="bt-h">📐 Against the spread<span>the football market</span></div>${body}`));
  }

  // ---- 💰 sharp money ----
  const sh = det.sharp || { agree: { w: 0, n: 0 }, against: { w: 0, n: 0 }, live: 0, ml: 0 };
  const shN = sh.agree.n + sh.against.n;
  if (sh.ml || shN) {
    let body = '';
    if (sh.agree.n) body += btRec('Big money on our side', sh.agree);
    if (sh.against.n) body += btRec('Big money the other way', sh.against);
    // 🚨 v200 — the coverage line. A pick with no sharp read looked exactly
    // like a pick where the money happened to be balanced; this row is the
    // difference, and it is the number that was actually broken (6 of 400+).
    if (sh.ml) body += btRow('Splits feed live at pick time', `${sh.live} of ${sh.ml}${sh.ml ? ` <span class="bt-tag ${sh.live / sh.ml >= 0.5 ? 'gd' : 'bd'}">${Math.round((sh.live / sh.ml) * 100)}%</span>` : ''}`);
    body += `<div class="bt-warn">${shN
      ? `${shN} pick${shN === 1 ? '' : 's'} where DraftKings' dollars ran ${SHARP_MIN_DIV}+ points ahead of its tickets on one side.${shN < 20 ? ' Too thin to tune on — this row exists to measure the factor, not to trust it yet.' : ''}`
      : 'No graded pick has cleared the 7-point dollars-vs-tickets deadband yet.'}${
      !sh.ml ? '' : sh.live === 0
        ? ' <b>No graded pick was made with the splits feed live.</b> Entries logged before v200 carry no coverage flag, so this reads 0 until new picks grade — if it is still 0 in a week, the backend is not answering the recorder and the factor is dead weight, not unproven.'
        : sh.live < sh.ml * 0.5
          ? ' Under half of graded picks saw the feed. The rest were logged model-only, so their absent 💰 read means "we couldn\'t look", not "the money was balanced".' : ''}</div>`;
    box.appendChild(el('div', 'bt-card', `<div class="bt-h">💰 Sharp money<span>DK dollars vs tickets</span></div>${body}`));
  }

  // Legacy / unattributable entries — stated wherever they affect what is above.
  const legacyBits = [];
  if (det.legacy) legacyBits.push(`${det.legacy} graded pick${det.legacy === 1 ? '' : 's'} stored no confidence, so ${det.legacy === 1 ? 'it counts' : 'they count'} toward the record but can't be calibrated.`);
  if (det.unlabelled) legacyBits.push(`${det.unlabelled} older pick${det.unlabelled === 1 ? '' : 's'} carr${det.unlabelled === 1 ? 'ies' : 'y'} no league stamp and are left out of this league's numbers entirely — they are in the cumulative view.`);
  if (legacyBits.length) box.appendChild(el('div', 'ai-why', legacyBits.join(' ')));

  return box;
}

// Projected-total bias, measured on EVERY priced game (v171).
//
// v159 stored `pt` on graded totals PICKS to size the OVER skew — but a pick
// only exists when |proj - line| already cleared TOT_EDGE_MIN, so that sample
// is truncated by construction and overstates the bias. The unbiased estimate
// needs the difference for every game the model priced, pick or no pick.
// That is what this records: one small number per game, keyed by game id so
// repeated renders can't double-count, purged after 30 days.
const TOTBIAS_KEY = 'sportshub:totbias';
function recordTotalBias(gameId, proj, ou, sport = 'mlb') {
  if (!gameId || proj == null || ou == null) return;
  const x = Math.round((proj - Number(ou)) * 100) / 100;
  if (!isFinite(x)) return;
  try {
    const o = JSON.parse(localStorage.getItem(TOTBIAS_KEY) || '{}');
    if (o[gameId] != null) return;                       // one sample per game
    const broken = Math.abs(x) > (TOT_MAX_DIFF[sport] ?? 4);
    o[gameId] = { d: Number(ymd(sportsDate())), x, ...(broken ? { b: 1 } : {}) };
    const cut = Number(ymd(new Date(Date.now() - 30 * 86400000)));
    Object.keys(o).forEach((k) => { if (Number(o[k].d) < cut) delete o[k]; });
    localStorage.setItem(TOTBIAS_KEY, JSON.stringify(o));
  } catch (_) {}
}
// Mean of those differences: how many runs the model's total sits above (+) or
// below (-) the book's, across everything it priced.
function totalBiasStats() {
  try {
    const all = Object.values(JSON.parse(localStorage.getItem(TOTBIAS_KEY) || '{}'));
    // v204: a projection past TOT_MAX_DIFF is a data hole (a 17.3-run total
    // against a line of 7 was one), not model bias. It is recorded — it IS what
    // the model said — but flagged `b`, and excluded from the mean so one
    // blown starter ERA can't masquerade as a 2-run systematic lean.
    const v = all.filter((r) => !r.b);
    const broken = all.length - v.length;
    if (!v.length) return { n: 0, mean: null, broken };
    return { n: v.length, mean: v.reduce((a, r) => a + r.x, 0) / v.length, broken };
  } catch (_) { return { n: 0, mean: null, broken: 0 }; }
}

// 🚨 v204 — the SPREAD-side instrument, and the reason it exists is the exact
// bug v171 documented for totals: `pm` is stored only on graded ATS PICKS, and
// a pick only exists once |edge| already cleared ATS_EDGE_MIN — so every
// "average projected margin" the card has ever shown came from a sample
// truncated by the threshold. The −11.8-point CFB under-projection measured in
// v203 was read off 11 such picks. This samples EVERY priced football game,
// pick or no pick, one row per game, purged at 30 days — the untruncated
// number the CFB rating work (v205) has to be fitted against.
//
// x = projMargin + spread, home-oriented (identical to atsRead's `edge`). The
// favourite-oriented version is derived at read time: −sign(spread) × x, so
// negative always means "the model under-projects the favourite" whichever
// side that is. sp is stored for that reason.
const MARGINBIAS_KEY = 'sportshub:marginbias';
function recordMarginBias(sport, gameId, projMargin, spread) {
  if (!gameId || projMargin == null || spread == null) return;
  const sp = Number(spread);
  const x = Math.round((Number(projMargin) + sp) * 100) / 100;
  if (!isFinite(x) || !isFinite(sp)) return;
  try {
    const o = JSON.parse(localStorage.getItem(MARGINBIAS_KEY) || '{}');
    if (o[gameId] != null) return;                       // one sample per game
    o[gameId] = { d: Number(ymd(sportsDate())), s: sport, x, sp };
    const cut = Number(ymd(new Date(Date.now() - 30 * 86400000)));
    Object.keys(o).forEach((k) => { if (Number(o[k].d) < cut) delete o[k]; });
    localStorage.setItem(MARGINBIAS_KEY, JSON.stringify(o));
  } catch (_) {}
}
// Per sport: n, mean favourite-oriented error (negative = model under-projects
// the favourite, i.e. compresses every margin toward zero), mean absolute
// error, and how often the model's number sat on the DOG side of the book's —
// the 19/19 signature, as a live percentage rather than a post-mortem.
function marginBiasStats() {
  const out = {};
  try {
    const all = Object.values(JSON.parse(localStorage.getItem(MARGINBIAS_KEY) || '{}'));
    all.forEach((r) => {
      if (!r || r.x == null || r.sp == null) return;
      const o = (out[r.s || 'nfl'] = out[r.s || 'nfl'] || { n: 0, sum: 0, abs: 0, dog: 0 });
      const fav = -Math.sign(r.sp) * r.x;           // <0: under-projects the favourite
      o.n++; o.sum += fav; o.abs += Math.abs(r.x);
      if (fav < 0) o.dog++;
    });
  } catch (_) {}
  Object.values(out).forEach((o) => { o.mean = o.n ? o.sum / o.n : null; o.mae = o.n ? o.abs / o.n : null; o.dogPct = o.n ? o.dog / o.n : null; });
  return out;
}

// Clear NFL PRESEASON results before Week 1 (v170). Preseason predicts
// nothing — backups play most of the snaps — so those games have no business
// in a record the model is judged on. The model has refused to pick them since
// v145, but picks graded before that guard existed are still in the tally.
//
// Scope is deliberately narrow: only the window between July 1 and kickoff,
// which is exactly the preseason. Last season's games (Sep–Feb) are KEPT — the
// owner's call, made explicitly. Worth knowing when reading that record: every
// NFL pick in it predates the v138 look-ahead fix and the v83 confidence meta,
// which is why CONF_CAP.nfl is a flat 85 guess rather than a fitted number. It
// is history, not calibration data.
//
// Idempotent and surgical: it only ever removes entries inside that window, so
// it can run on every load, can never touch an in-season or prior-season
// result, and leaves every other sport alone (MLB's 400+ graded picks are the
// data the model was actually tuned on).
function clearNflPreseason() {
  const cut = Number(String(NFL_KICKOFF).replace(/-/g, ''));      // 20260910
  if (!isFinite(cut)) return 0;
  const from = Number(String(cut).slice(0, 4) + '0701');          // 20260701
  let dropped = 0;
  const prune = (key) => {
    try {
      const o = JSON.parse(localStorage.getItem(key) || '{}');
      let changed = false;
      Object.keys(o).forEach((id) => {
        const r = o[id] || {};
        const sp = r.s ?? r.sport;                 // tally uses s, pending uses sport
        const d = Number(r.d ?? r.date);           // tally uses d, pending uses date
        // 🚨 ESPN's own seasonType wins over the hand-maintained date. 1 is
        // preseason; 2 and 3 are the regular season and the playoffs, and a
        // pick on one of those is a real result no calendar constant gets to
        // delete. NFL_KICKOFF was a day late in 2026 (the opener was a
        // Wednesday) and this window swallowed the season opener whole — the
        // date rule can only ever be as right as somebody remembered to make
        // it, so it is now the FALLBACK, used only for entries written before
        // `st` existed.
        if (r.st != null && r.st !== 1) return;
        if (sp === 'nfl' && isFinite(d) && d >= from && d < cut) { delete o[id]; changed = true; dropped++; }
      });
      if (changed) localStorage.setItem(key, JSON.stringify(o));
    } catch (_) {}
  };
  prune(TALLY_KEY);
  prune(PENDING_KEY);
  return dropped;
}

// The three pointers at the foot of a board. v213 put them on the league
// boards; v215 made 🌐 Overview the tab's landing, so it gets them too —
// the whole point of the v213 split was that the record should not be hard to
// reach, and the front door is where that matters most. `sport` null = the
// cumulative view.
function historyLinks(sport) {
  const det = tallyDetails(sport);
  const rec = sport ? det.sports?.[sport] : null;
  const mlLine = sport
    ? (rec?.n ? `${wlOf(rec)} on the moneyline${det.atsBySport?.[sport]?.n ? ` · ${wlOf(det.atsBySport[sport])} ATS` : ''}` : 'nothing graded yet')
    : (det.total ? 'every league, every market' : 'nothing graded yet');
  const jump = el('div', 'ai-histlink');
  jump.innerHTML = `<button type="button" data-sub="record"><b>📈 Performance</b><span>${mlLine}</span></button>
    <button type="button" data-sub="backtest"><b>🧪 Calibration</b><span>${det.total ? `${det.total} graded pick${det.total === 1 ? '' : 's'}` : 'no sample yet'}</span></button>
    <button type="button" data-sub="model"><b>🧠 How it works</b><span>what it computes</span></button>`;
  jump.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-sub]');
    if (b) setAiSub(b.dataset.sub);
  });
  return jump;
}

// 📈 Results — how the model has actually done. `sport` narrows every number on
// the panel to one league; null is the cumulative view.
function recordPanel(det, pend, sport) {
  const box = el('div');
  const official = el('div', 'desk-official-results');
  const ts = tallyStats(sport);
  official.appendChild(globalThis.SportsHubPerformanceUI.panel({sport:sport||'all',view:'record',versionFor:modelVersionFor,cache:globalThis.SportsHubCloudAI?.cached(),officialHTML:evaluationHTML(sport)}));

  // ---- the stat strip ----
  // 🚨 SIX tiles, not five. Five wrap 3+2 on a 390px phone and the orphan row
  // reads as broken — the v196 fantasy-strip lesson. Every tile here is a
  // RECORD fact; "plays today" is a Board fact and lives on the Board.
  const tile = (v, l, s, cls) =>
    `<div class="ai-stat ${cls || ''}"><div class="ai-stat-v">${v}</div><div class="ai-stat-l">${l}</div><div class="ai-stat-s">${s}</div></div>`;
  // Under THIN_N a tile states the SAMPLE instead of a percentage, for the
  // same reason every other number on this tab does.
  const pc = (w, n, suffix) => (n >= THIN_N ? `${Math.round((w / n) * 100)}% ${suffix}` : `${n} graded · thin`);
  const strip = el('div', 'ai-statbar');
  strip.innerHTML =
    tile(ts.n ? `${ts.w}-${ts.l}` : '—', 'Moneyline', ts.n ? pc(ts.w, ts.n, 'all-time') : 'no graded games yet') +
    tile(ts.en ? `${ts.eh}-${ts.el}` : '—', 'ML edge subset', ts.en ? pc(ts.eh, ts.en, 'qualified picks') : 'edges not graded yet') +
    tile(ts.an ? `${ts.aw}-${ts.al}` : '—', 'Spread', ts.an ? pc(ts.aw, ts.an, 'ATS')
      : (sport && !ATS_SPORTS.has(sport)) ? 'no spread market' : 'new — collecting') +
    tile(ts.tn ? `${ts.tw}-${ts.tl}` : '—', 'Totals', ts.tn ? pc(ts.tw, ts.tn, 'O/U') : 'no graded totals yet') +
    tile(det.week.n ? `${det.week.w}-${det.week.n - det.week.w}` : '—', 'This week', det.week.n ? 'last 7 days' : 'nothing graded this week') +
    tile(String(pend.total), 'Awaiting', pend.total ? 'logged, not yet final' : 'everything graded', pend.total ? 'edge' : '');
  box.appendChild(strip);

  // 🚨 v202/v203 — a clean moneyline sweep beside a losing spread record is the
  // single most misleading thing this screen can show, so it says why itself.
  if (sport) {
    const ml = det.sports?.[sport], at = det.atsBySport?.[sport], to = det.totalsBySport?.[sport];
    const bits = [ml?.n ? `Moneyline <b>${wlOf(ml)}</b>` : '', at?.n ? `spread <b>${wlOf(at)}</b>` : '', to?.n ? `totals <b>${wlOf(to)}</b>` : ''].filter(Boolean);
    // Rendered ONLY when it has something the tiles above don't: the caveat.
    // Without it this line reprints the same three records one row lower.
    const sweep = ml && ml.n >= 5 && ml.w === ml.n && (at?.n || to?.n);
    if (sweep) {
      box.appendChild(el('div', 'ai-note', `${bits.join(' · ')} — a clean moneyline sweep usually means big favourites, not a hot model. In week 1 a ranked team is playing an FCS opponent, and picking the ranked side is not skill. <b>The spread row is the one that pays.</b>`));
    }
  }

  // ---- by confidence ----
  // Each row shows what the model CLAIMED vs what happened. A "70%" bucket
  // that wins 55% isn't a good pick reported badly — it's the model lying
  // about how sure it is, and the gap is the thing worth watching.
  const calRow = (k, r) => {
    if (!r.n) return '';
    const act = Math.round((r.w / r.n) * 100);
    const said = r.cfSum ? Math.round(r.cfSum / r.n) : null;
    const gap = said == null ? null : act - said;
    const tag = r.n < THIN_N ? '<span class="rep-cf">thin</span>'
      : gap == null ? ''
      : `<span class="rep-cf" style="color:${Math.abs(gap) <= 6 ? 'var(--pos, var(--accent))' : gap < 0 ? 'var(--neg, #e56b6b)' : 'var(--gold)'}">${gap > 0 ? '+' : ''}${gap}</span>`;
    return repRow(`${k} confidence`, `${wlOf(r)} → ${act}% ${tag}`);
  };
  const bRows = ['50–54%', '55–59%', '60–64%', '65–69%', '70%+'].filter((k) => det.buckets[k])
    .map((k) => calRow(k, det.buckets[k])).join('');
  if (bRows) {
    box.appendChild(el('div', 'rep-sec', 'By confidence (→ actual, vs claimed)'));
    box.insertAdjacentHTML('beforeend', bRows + aiWhy('Green = the model\'s confidence matched reality within 6 points. Red = it was overconfident. The chart of this is on 🧪 Calibration.', ';padding-top:4px'));
  }

  // ---- by league (cumulative view only) ----
  // 🚨 v203 — a row labelled with a league must report every market that league
  // plays, or its best-looking one speaks for all of them. CFB reads 21-0 on
  // the moneyline while the identical games went 6-13 against the number.
  if (!sport) {
    const seasonKeys = (() => { try { return sortedSports({ teamOnly: true }); } catch (_) { return []; } })();
    // v186: EVERY in-season league gets a row, even with nothing graded — a
    // missing row reads as "not tracked", which is why the owner asked three
    // separate times why CFB wasn't on this card.
    const keys = [...new Set([...Object.keys(det.sports), ...seasonKeys, ...Object.keys(det.atsBySport || {}), ...Object.keys(pend.by)])];
    const nOf = (o, k) => o?.[k]?.n || 0;
    const sub = (label, r, collecting) => r?.n ? btRec(`&nbsp;&nbsp;${label}`, r)
      : collecting ? btRow(`&nbsp;&nbsp;${label}`, '— <span class="bt-tag nu">collecting</span>') : '';
    const rows = keys
      .sort((a, b) => (nOf(det.sports, b) + nOf(det.atsBySport, b) + nOf(det.totalsBySport, b))
                    - (nOf(det.sports, a) + nOf(det.atsBySport, a) + nOf(det.totalsBySport, a)))
      .map((k) => {
        const q = pend.by[k]?.n || 0;
        const ml = det.sports[k];
        const head = `<div class="bt-row bt-lg" data-league="${k}" style="border-top:none;padding-bottom:0"><span class="rl" style="color:var(--text);font-weight:800">${lgLabel(k)} ›</span><span class="rv"></span></div>`;
        const body = [
          ml?.n ? btRec('&nbsp;&nbsp;moneyline', ml)
            : btRow('&nbsp;&nbsp;moneyline', `— <span class="bt-tag nu">${q ? `${q} logged · no results yet` : 'no finished games yet'}</span>`),
          sub('against the spread', det.atsBySport[k], ATS_SPORTS.has(k)),
          sub('totals (O/U)', det.totalsBySport[k], true),
        ].join('');
        return head + body;
      }).join('');
    const card = el('div', 'bt-card');
    card.innerHTML = `<div class="bt-h">By league — three separate markets<span>tap to open</span></div>${rows}${
      det.legacy ? `<div class="bt-warn">${det.legacy} older graded pick${det.legacy === 1 ? '' : 's'} stored no confidence, so ${det.legacy === 1 ? 'it counts' : 'they count'} toward the headline but can't be calibrated.</div>` : ''}`;
    card.addEventListener('click', (e) => {
      const row = e.target.closest('.bt-lg');
      if (row?.dataset.league) { setAiSport(row.dataset.league); }
    });
    box.appendChild(card);
  }

  // ---- 📥 logged, awaiting results ----
  // Everything else on this panel is the GRADED record, which by definition
  // can't show a pick made an hour ago — so a slate that was just logged looked
  // identical to one that was never logged at all. This is the app answering
  // "did you store my game?".
  box.appendChild(el('div', 'rep-sec', '📥 Logged, awaiting results'));
  if (pend.total) {
    const pRows = Object.entries(pend.by).sort((a, b) => b[1].n - a[1].n).map(([s, r]) => {
      const bits = [r.ml ? `${r.ml} moneyline` : '', r.ats ? `${r.ats} spread` : '', r.tot ? `${r.tot} total${r.tot === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
      return repRow(lgLabel(s), `${r.n} <span class="rep-cf">${esc(bits)}</span>`);
    }).join('');
    // v200: the fastest read on whether the sharp factor is reaching the
    // recorder RIGHT NOW, days before anything grades.
    const pShRow = !pend.shMl ? '' : repRow('💰 Splits feed live at pick time',
      `${pend.shLive} of ${pend.shMl} <span class="rep-cf">${pend.shLive ? `${Math.round((pend.shLive / pend.shMl) * 100)}%` : 'backend asleep when logged'}</span>`);
    // Named, not counted: "22 picks" is not the same reassurance as
    // "SJSU @ USC · USC Trojans 90%".
    const pendRows = pend.list.slice(0, 8).map((e) => {
      const d = String(e.date || '');
      const dd = d.length === 8 ? `${Number(d.slice(4, 6))}/${Number(d.slice(6, 8))}` : '';
      const mark = e.a ? '📐' : e.t ? '🎯' : '';
      const pk = pendingPickText(e);
      return `<div class="rep-pick" style="opacity:.72"><span class="rep-i">⏳${mark}</span><span class="rep-m">${esc(e.m || '')}</span><span class="rep-p">${esc(pk || '')}${e.conf ? ` <span class="rep-cf">${e.conf}%</span>` : ''}</span><span class="rep-d">${dd}</span></div>`;
    }).join('');
    box.insertAdjacentHTML('beforeend', pRows + pShRow + pendRows +
      aiWhy(`${pend.total} pick${pend.total === 1 ? '' : 's'} stored and waiting on final scores${pend.total > 8 ? ' (8 newest shown)' : ''} — they join the record automatically once the games finish, and appear under Recent results below once they do. Grading runs every time you open the app.`, ';padding-top:4px'));
  } else {
    box.insertAdjacentHTML('beforeend', aiWhy(`Nothing waiting${sport ? ` for ${lgLabel(sport)}` : ''} — every stored pick has been graded. New games are logged automatically whenever you open Home or a league tab; only games that haven't started yet can be picked, so a slate that has already finished logs nothing.`, ';padding-top:4px'));
  }

  // ---- recent results ----
  // Graded games only (v201). Sorted date → game → market (v202), so all three
  // markets of one game sit together: you see that Georgia won AND failed to
  // cover AND went under, instead of fifteen moneylines in a row.
  const RECENT_MAX = 15;
  const pickRow = (r) => {
    const d = String(r.d || '');
    const dd = d.length === 8 ? `${Number(d.slice(4, 6))}/${Number(d.slice(6, 8))}` : '';
    const pickTxt = (r.t || r.a) ? (r.p || '') : (r.p || '').split(' ').slice(-1)[0];
    const lg = !sport && r.s ? `<span class="rep-lg">${LEAGUES[r.s]?.emoji || ''}</span>` : '';
    return `<div class="rep-pick"><span class="rep-i">${r.pu ? '↔ Push' : r.c ? '✅' : '❌'}${r.e ? '⚡' : r.t ? '🎯' : r.a ? '📐' : ''}</span>${lg}<span class="rep-m">${esc(r.m || '')}</span><span class="rep-p">${esc(pickTxt)}${r.cf ? ` <span class="rep-cf">${r.cf}%</span>` : ''}</span><span class="rep-d">${dd}</span></div>`;
  };
  const pool = det.recent || [];
  box.appendChild(el('div', 'rep-sec', `Recent results${sport ? '' : ' — all leagues'} (⚡ = against the line · 🎯 = totals · 📐 = spread)`));
  if (pool.length) {
    box.insertAdjacentHTML('beforeend', pool.slice(0, RECENT_MAX).map(pickRow).join(''));
  } else {
    // A league with nothing graded says WHICH kind of nothing it is — logged
    // and waiting, or nothing yet. A blank reads as "not tracked".
    box.insertAdjacentHTML('beforeend', aiWhy(sport
      ? `No finished ${lgLabel(sport)} games in the record yet${pend.total ? ` — ${pend.total} logged and waiting on final scores (see 📥 above)` : ''}.`
      : 'Nothing graded yet. Picks are logged automatically and grade themselves once the games finish.', ';padding-top:4px'));
  }
  const archive = document.createElement('details');
  archive.className = 'desk-history-details';
  archive.innerHTML = '<summary>Full history &amp; device records<span>All-time totals, confidence buckets, pending picks and individual results</span></summary><p class="desk-caption">This combines cloud and device history, including older versions and unverified entries. It can differ from the official current-model record above.</p>';
  archive.appendChild(box); official.appendChild(archive);
  return official;
}

// ================== 🧠 The Model card (v213) ==============================
// The one genuinely new screen. Every number on it is read LIVE from the
// constants at the top of this file, because a hand-written description of a
// model is wrong the first time somebody tunes it. Only the prose — what was
// fitted, when, and what is still an open measurement — is kept here, and it
// mirrors CLAUDE.md's "⏳ Open measurements" table.
const MODEL_NOTES = {
  mlb: {
    fitted: [
      ['shrink ×0.5 · cap 72%', 'v138, fitted to 119 graded picks — the model was ~2× too confident and its Brier score was worse than saying "52%" every game'],
      ['starter anchor 4.30 ERA', 'v171, sized off a 32-of-43 OVER lean (p = 0.002)'],
      ['home edge 0.24', 'v126/v171 — post-shrink this is the real ~53% MLB home rate'],
    ],
    guesses: ['sharp money 0.30', 'park weight 0.7', 'ERA prior 60 IP', 'totals floor 1.5'],
    open: 'The totals projection should sit at <b>0.00 runs</b> off the book and the OVER/UNDER split near even. Last read: still about +0.3 and <b>74% OVER</b>. Read "model total vs the book" on 🧪 Calibration before touching the starter anchor — never the graded-picks row above it.',
  },
  cfb: {
    fitted: [
      ['tier points P4 +12 / G5 0 / FCS −12', 'v205, matched to the market across 19 games by matchup type — so a cupcake prices like a cupcake'],
      ['total −2.6 pts', 'v318, fitted to the book on 64 pre-change saved totals (raw total ran +2.58 above the line; 57 of 64 picks OVER) — totals show a projection only'],
    ],
    guesses: ['shrink 0.8', 'cap 90%', 'home field 3 pts', 'sharp 3 pts/unit', 'form ×0.25'],
    open: 'Margin vs the book should sit near <b>0.0</b> with the dog-side share near <b>50%</b>. Before v205 it read −11.8 with the model on the dog side of <b>19 of 19</b> spreads. Fit from that instrument on 🧪 Calibration — <b>never from the ATS picks this model itself produced.</b>',
  },
  nfl: {
    fitted: [
      ['Football engine', 'trained 2018–2023; selected on 2024; replayed on 2025'],
      ['QB and matchup inputs', 'opponent-adjusted pass/rush efficiency, QB changes and accuracy, protection, explosives and pace'],
      ['Historical result', 'total MAE 10.59 vs old 10.87; margin 10.24 vs 10.14; winner Brier .226 vs .218 (lower is better)'],
    ],
    guesses: ['ATS floor 2 pts', 'Future calibration remains unproven'],
    open: 'The former challenger is now <b>the live NFL model</b> by owner choice. The historical performance gate has not passed. New official results start with nfl-football-v1; v239 remains the saved comparison. Coaching, clutch and weather add zero extra points. No betting profitability is established.',
  },
  nba: {
    fitted: [['NBA engine', 'Chronological training, validation and holdout; full weights in Model info']],
    guesses: ['Spread filter 3 points', 'Total filter 6 points'],
    open: 'Historical forecast testing is separate from the new live record. Player availability is not modeled; betting profitability remains unproven.',
  },
};

function modelPanel(sport) {
  if (sport === 'cbb') return globalThis.SportsHubCBBPage.modelPanel();
  if (sport === 'nba') return globalThis.SportsHubNBAPage.modelPanel();
  const box = el('div', 'mc-wrap');
  const row = (k, v) => `<div class="mc-row"><span class="k">${k}</span><span class="v">${v}</span></div>`;
  const sec = (t) => `<div class="mc-sec">${t}</div>`;
  const pill = (t, cls) => `<span class="mc-pill${cls ? ' ' + cls : ''}">${t}</span>`;
  const n = (v) => `<b>${v}</b>`;

  // ---- the cumulative view: how the thing works at all, then a row in ----
  if (!sport) {
    const sports = sortedSports({ teamOnly: true });
    let h = `${sec('What the model does')}
      ${row('Inputs', 'Team records, scoring margin, recent form, home/road splits, rest — plus per-sport matchup factors and DraftKings money-vs-tickets splits. NFL combines public nflverse play-by-play with ESPN personnel evidence; the other leagues use ESPN. Scheduled capture shares the model code.')}
      ${row('Output', 'Three different questions: win probability, scoring margin, combined score. NFL has separately fitted paths. CFB derives probability from a team-rating margin; MLB uses pitcher-aware winner and total forecasts. Spread and total probabilities are not calibrated.')}
      ${row('Markets', `Moneyline everywhere · <b>spread</b> for ${[...ATS_SPORTS].map((s) => LEAGUES[s]?.label || s).join(' and ')} · totals everywhere a line is posted. Each keeps its OWN record — a model can pick winners well and still lose to the number.`)}
      ${sec('When it calls a play')}
      ${row('vs the book', `Both moneyline quotes are required to remove the bookmaker's margin. The model must also show positive expected value at the actual price and pass data checks. Gap tiers are experimental: lean ${n(EDGE_BAR.lean + '–' + (EDGE_BAR.edge - 1))} · edge ${n(EDGE_BAR.edge + '–' + (EDGE_BAR.best - 1))} · largest gap ${n(EDGE_BAR.best + '+')} percentage points. A larger gap is not proof of a better bet.`)}
      ${row('🚨 Red Alert', `Favorite value is eligible too. Red Alert is the subset where the model's outright winner is priced at ${n('+' + ALERT_DOG_ML)} or longer and clears the ${EDGE_BAR.best}-point gap. It is experimental, not a stronger guarantee.`)}
      ${sec('The honesty rules')}
      ${row('Thin', `Under ${n(THIN_N)} graded picks nothing gets a percentage — it says "thin" instead, because 2-0 rendering as 100% reads like a finding.`)}
      ${row('Read-only', 'A look-back slate is shown but never recorded: freshly predicting a game that already finished is look-ahead, and it would flatter the record.')}
      ${row('Not advice', 'The vs-the-line record is the model\'s least validated output and is stated on the Board every day. This is for fun.')}
      ${sec('The models, one per league')}`;
    h += '<div class="mc-list">';
    sports.forEach((s) => {
      const w = MODEL_W[s] || MODEL_W.default;
      const shr = MODEL_SHRINK[s] ?? MODEL_SHRINK.default;
      const bits = s === 'cbb' ? 'Opponent-adjusted D1 schedule ratings · research' : s === 'nba' ? 'Fitted NBA winner, margin and total models' : s === 'cfb'
        ? `team rating → margin · cap ${CONF_CAP.cfb}%`
        : s === 'nfl' && NFL_FIT
        ? 'Live football engine · QB and matchup inputs'
        : `${Object.keys(w).length} factors · shrink ×${shr} · cap ${CONF_CAP[s] || CONF_CAP.default}%`;
      const mk = ['ML', ATS_SPORTS.has(s) ? 'spread' : '', 'totals'].filter(Boolean).join(' · ');
      const fit = (MODEL_NOTES[s]?.fitted || []).length;
      h += `<button type="button" class="mc-lg" data-league="${s}"><span class="mc-lg-n">${lgLabel(s)}</span>
        <span class="mc-lg-d">${bits} · plays ${mk}</span>
        <span class="mc-lg-f">${s === 'cfb' ? 'Market-matched priors; outcome validation pending' : fit ? `${fit} calibration evidence item${fit === 1 ? '' : 's'}` : '⚠️ nothing fitted to results yet'}</span></button>`;
    });
    h += '</div>';
    box.innerHTML = h;
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.mc-lg');
      if (b?.dataset.league) setAiSport(b.dataset.league);
    });
    return box;
  }

  // ---- one league ----
  const w = MODEL_W[sport] || MODEL_W.default;
  const shr = MODEL_SHRINK[sport] ?? MODEL_SHRINK.default;
  const cap = CONF_CAP[sport] || CONF_CAP.default;
  const notes = MODEL_NOTES[sport] || { fitted: [], guesses: [], open: '' };
  let h = `${sec('What it plays')}
    ${row('Markets', `Moneyline · ${ATS_SPORTS.has(sport) ? '<b>Spread</b>' : '<s>Spread</s> (no spread market here)'} · Totals`)}`;

  if (sport === 'cfb') {
    // 🎓 CFB runs backwards to every other sport and the card has to say so.
    h += `${row('Direction', 'A <b>team rating produces the CFB margin first</b>; win probability comes from that margin. NFL instead fits its market paths separately. College tiers remain experimental and are not validated betting advantages.')}
      ${sec('How it rates a team')}
      ${row('Source', `<b>ESPN FPI</b> when that feed answers, otherwise conference tier + the team's own scoring margin. <span class="mc-src" id="mc-fpi">checking which is live…</span>`)}
      ${row('Tier prior', `P4 ${n('+' + CFB_TIER_PTS.p4)} · G5 ${n(CFB_TIER_PTS.g5)} · FCS ${n(CFB_TIER_PTS.fcs)} points, against a G5-average team`)}
      ${row('Own margin', `×${n(CFB_MARGIN_K.fbs)} of the team's own points-per-game differential (FBS) · ×${n(CFB_MARGIN_K.fcs)} for FCS, because an FCS margin was earned against FCS competition`)}
      ${row('Margin', `rating gap + home field ${n(CFB_HFA)} + recent form (×${CFB_FORM_K}) + sharp money (${n(CFB_SHARP_PTS)} pts per unit)`)}
      ${sec('Turning that into a price')}
      ${row('Probability', `Φ(margin ÷ ${n(PD_SD.cfb)}), bounded by the ${cap}% confidence guard for BOTH display and price calculations. The scoring margin itself remains unbounded.`)}
      ${row('Confidence', `capped at ${n(cap + '%')}. The ×${shr} shrink only applies if the rating path can't run at all.`)}`;
    h += row('Data safeguards', 'Neutral sites receive no home-field boost. Missing conference entries stay unknown, not FCS, and block signals. Tier priors are not opponent-adjusted schedule ratings; early-season and mixed-source estimates need caution.');
  } else if (sport === 'nfl') {
    h += `${row('Live model', '<b>NFL football engine · nfl-football-v1</b>. The former v4 challenger now drives official winner, spread and total forecasts.')}
      ${nflModelWeightsHTML()}
      ${row('Team strength', 'Opponent-adjusted passing and rushing efficiency, success and explosive-play rates; two years of history with recent games weighted more.')}
      ${row('QB &amp; matchup', 'Expected QB efficiency and accuracy, the change from the QBs already measured in team history, sack/protection matchups and expected pace.')}
      ${row('Retained context', 'Home field, neutral sites, rest and recent performance remain in the engine. The old record/margin model runs alongside it as a benchmark; its full prediction is not added twice.')}
      ${row('Uncertainty', 'Missing, stale or unresolved QB/personnel evidence withholds the forecast. Backup scenarios are conditional. There is no silent fallback to the old model.')}
      ${row('Observed context', 'Coaching tendencies, clutch samples, weather and non-QB personnel are visible evidence with zero extra point bonuses.')}
      ${row('Sources', 'Public nflverse play-by-play aggregates and QB identities; current ESPN depth charts, injuries and conditions. Browser and scheduled capture share the same engine.')}
      ${row('Probabilities', 'Winner probability is the fitted engine output (bounded 2–98%). Spread/total probabilities await engine-specific calibration; older-model residual fits are not reused.')}
      ${row('Sharp money', 'Monitor only; no prediction weight.')}`;
  } else {
    const fw = [
      ['Record', w.record, 'season win% gap'],
      ['Scoring margin', w.margin, `points/runs per game, scaled by ${PD_SCALE[sport] ?? '—'}`],
      ['Recent form', w.form, 'last 5 games'],
      ['Home/road split', w.split, HR_GAP[sport] ? `centred on the ${HR_GAP[sport]} typical home gap` : 'raw split, damped by sample'],
      ['Home field', w.homeEdge, 'standard home edge'],
      ['Rest', 0.05, 'per day of extra rest'],
      ['Sharp money', w.sharp, `DK dollars vs tickets, past a ${SHARP_MIN_DIV}-point deadband`],
    ];
    if (sport === 'mlb') {
      fw.push(['Starting pitcher', MLB_MATCH_W.sp, `ERA/WHIP edge — each ERA shrunk toward ${MLB_SP_ERA} by innings pitched (${SP_ERA_PRIOR_IP} IP of prior)`]);
      fw.push(['SP recent form', MLB_MATCH_W.spForm, 'last 3 starts']);
      fw.push(['Lineup OPS', MLB_MATCH_W.ops, 'team OPS gap']);
    }
    h += `${sec('How it picks')}
      ${row('Method', `A weighted sum of the factors below in log-odds, shrunk ×${n(shr)}, through a logistic, capped at ${n(cap + '%')}.`)}
      <div class="mc-fac">${fw.filter(([, v]) => v != null).map(([l, v, d]) =>
        `<div class="mc-f"><span class="mc-fw">${v}</span><span class="mc-fl">${l}</span><span class="mc-fd">${d}</span></div>`).join('')}</div>
      ${row('⚠️ Read as', `pre-shrink coefficients. The ×${shr} multiplies the whole sum, so each weight's effect on the quoted probability is ${shr === 1 ? 'exactly what it says' : `${shr === 0.5 ? 'halved' : `×${shr}`}`}.`)}`;
  }

  // Totals + the play thresholds — same for every league.
  if (sport === 'mlb') h += row('Data safeguards', 'Baseball innings use outs (12.2 = 12⅔). Missing ERA stays missing; no fake zero ERA. Unknown innings use the prior, not a wins/losses proxy. Without both starter ERAs, forecasts stay visible but signals are blocked. Team OPS is not a confirmed batting lineup; bullpen, weather and lineup changes remain limitations.');
  const totFloor = TOT_EDGE_MIN[sport] ?? 1;
  const totMax = TOT_MAX_DIFF[sport] ?? 4;
  const unit = sport === 'mlb' ? 'runs' : 'points';
  h += `${sec('When it calls a play')}
    ${row('vs the book', `Both moneyline quotes, positive expected value at the actual price and passing data checks are required. Experimental gap tiers: lean ${n(EDGE_BAR.lean + '–' + (EDGE_BAR.edge - 1))} · edge ${n(EDGE_BAR.edge + '–' + (EDGE_BAR.best - 1))} · largest gap ${n(EDGE_BAR.best + '+')} percentage points above the no-vig market probability. Red Alert additionally requires a ${n('+' + ALERT_DOG_ML)} or longer underdog the model has winning outright and a ${EDGE_BAR.best}-point gap. These are signals, not guarantees.`)}
    ${ATS_SPORTS.has(sport)
      ? row('Spread', `plays at ${n(ATS_EDGE_MIN[sport] + '+')} points off the number${sport === 'nfl' && NFL_FIT ? '. The NFL margin is fitted directly in points and has no artificial probability ceiling.' : sport === 'nfl' ? `. The fallback projected margin comes back out of the win probability (spread SD ${PD_SD.nfl}), so it tops out around ${(PD_SD.nfl * 2.054).toFixed(1)} points — past that the model is pinned and refuses the play.` : ''}`)
      : row('Spread', 'not played — the model only takes a spread where the market is a spread market first.')}
    ${projectionOnly(sport, 'total')
      ? row('Total', 'a projection beside the line, never an over or under. On football totals the betting line has been closer than the model. <b>Performance › Football totals test</b> has the numbers.')
      : row('Total', `plays at ${n(totFloor + '+')} ${unit} off the O/U · <b>refused</b> past ${n(totMax)} ${unit}, where the projection is a data hole rather than a bold call${sport === 'mlb' ? `. Park run environment is applied at ×${PARK_WEIGHT}.` : ''}`)}
    ${sec('How much to trust the numbers')}`;
  h += row('Calibration evidence', notes.fitted.length
    ? notes.fitted.map(([t, why]) => `${pill(t, 'fit')}<span class="mc-why">${why}</span>`).join('')
    : '<span class="mc-none">⚠️ Nothing. Every constant below is a principled guess, not a measurement.</span>');
  h += row('Still guesses', notes.guesses.map((g) => pill(g, 'guess')).join(''));
  h += row('Open read', notes.open);
  h += `<div class="ai-note" style="margin-top:12px">The rule this app has followed since v126: <b>measure, then fit — and never refit on a sample the change itself produced.</b> The instruments to measure with are on 🧪 Calibration.</div>`;
  box.innerHTML = h;

  // Which CFB rating source is actually live. This is the question the owner
  // asked in v206 ("how do I do the fpi check") and until now the only answer
  // was one tap into a game modal's factor breakdown.
  if (sport === 'cfb') {
    const tok = aiViewToken;
    cfbFpi().then((f) => {
      if (tok !== aiViewToken) return;                 // view changed under us
      const slot = box.querySelector('#mc-fpi');
      if (!slot) return;
      slot.textContent = f?.ok ? `live now: ESPN FPI (${f.map.size} teams)` : 'live now: conference tier + own margin';
      slot.classList.add(f?.ok ? 'ok' : 'fb');
    }).catch(() => {});
  }
  return box;
}

// ======================= The conviction ladder (v164) ======================
// The model used to emit a binary: a game was an "edge" (the model disagreed
// with the book AND the de-vigged gap cleared 5 points) or it was nothing. A
// 4-point disagreement was computed and thrown away. That binary is why there
// was nothing to promote to Home and nothing left over for depth here.
//
// Same math, graded into tiers. This changes NOTHING about which side the
// model takes or how confident it is — it only decides where a pick is shown
// and how loudly. Home gets the top of the ladder across every sport; this tab
// gets the whole thing plus the history.
const EDGE_BAR = { best: 10, edge: 5, lean: 2 };
// The vs-line record has always been graded at the 5-point bar, and still is:
// best + edge both clear it, leans deliberately don't (they're under the bar,
// which is the entire reason they're a separate tier).
const MIN_EDGE_GAP = EDGE_BAR.edge;
// Totals edge: model's projected total vs the posted O/U, sport-scaled floor.
// MLB raised 1.0 → 1.5 (v138): at 1.0 the model fired 23 totals picks in a
// month and went 13-10 — near coin-flip volume off a season-average total.
// CFB totals sit near 55 with far more spread than the NFL's ~45, so the
// floor scales with them rather than inheriting the NFL's 4.
const TOT_EDGE_MIN = { mlb: 1.5, nba: 6, nfl: 4, cfb: 6, cbb: 6 };
// 🚨 v204 — past this the projection is BROKEN, not bold. The owner's export
// carried a 17.3-run MLB total against a line of 7 — tagged a best bet by the
// tier ladder, which read a blown starter ERA as conviction. A sane model does
// not disagree with the book by ten runs; when it does, the honest read is
// "data hole", and the ladder must refuse it rather than promote it. These
// are guards, not fitted constants: roughly 3× the recording floor.
const TOT_MAX_DIFF = { mlb: 4, nba: 20, nfl: 14, cfb: 21, cbb: 20 };
// 🚨 RED ALERT (v180) — the owner's rule: "if we ever have an underdog on the
// Vegas DK line and our model picks them to win, that's a red alert play moved
// to the top of the board."
//
// Worth knowing before tuning this: v231 allows ordinary favorite value into
// best/edge/lean. ALERT remains different: the book has to be pricing the
// model's outright winner as a real underdog, not a coin-flip that happens to
// be a nominal favorite.
//
// ALERT_DOG_ML = +150 → the book gives them ~40% or less and the model says
// they win outright. Note the arithmetic makes every alert a superset case of
// `best`: a 40% book price against a >50% model price is already a 10+ gap.
const ALERT_DOG_ML = 150;
// The book's price on the side the model picked, or null when no moneylines
// were posted (routine on MLB, where the price lives only in the details text).
function pickedPrice(pred, info) {
  return pred ? AI_MATH.priceFor(info, !!pred.homePick) : null;
}
const TIER_META = {
  alert: { label: '🚨 RED ALERT', cls: 't0', head: '🚨 Red Alert', note: 'live dog the model has winning outright' },
  best: { label: '🔥 LARGEST GAP', cls: 't1', head: '🔥 Largest model gaps', note: '10+ percentage points · experimental' },
  edge: { label: '⚡ MODEL GAP', cls: 't2', head: '⚡ Mid-size model gaps', note: '5–9 percentage points · experimental' },
  lean: { label: '👀 LEAN', cls: 't3', head: '👀 Leans', note: '2–4 percentage points · watch only' },
};
const TIER_ORDER = ['alert', 'best', 'edge', 'lean'];

// Which tier a game's positive model-vs-market value lands in. A model can
// agree that the favorite is likelier to win and still find its posted price
// too cheap; the old disagreement gate threw every such value bet away and
// left the ladder populated only by outright upset calls.
function pickTier(pred, info, gap) {
  if (!pred || !info || pred.researchOnly || pred.thin || pred.blockedReasons?.length || gap == null || gap < EDGE_BAR.lean) return null;
  const val = AI_MATH.value(pred.homePick ? pred.probHome : 1 - pred.probHome, pickedPrice(pred, info));
  if (!val || val.ev <= 0) return null;
  // 🚨 A genuine plus-money dog the model has winning outright, not just
  // covering. Rarest thing the model produces and the owner's top-of-board
  // play. Checked BEFORE the gap ladder so it can never be filed as a plain
  // best bet.
  const price = pickedPrice(pred, info);
  if (price != null && price >= ALERT_DOG_ML && (gap == null || gap >= EDGE_BAR.best)) return 'alert';
  if (gap >= EDGE_BAR.best) return 'best';
  if (gap >= EDGE_BAR.edge) return 'edge';
  if (gap >= EDGE_BAR.lean) return 'lean';
  return null;
}

// The model's against-the-spread call for one game, or null. Football only:
// ATS_SPORTS gates it, so MLB/NBA rows simply carry ats: null and every
// consumer's optional chaining does the rest.
// The model's RAW spread read — always returned whenever the sport has a
// spread market and the book posted a number, however small the difference.
//
// 🚨 v181 split this out of atsCall. atsCall returns null below the noise
// band, which is right for RECORDING (a 0.6-point difference is not a pick
// worth grading) but was wrong for DISPLAY: the card showed "inside the 2-pt
// noise band, no play" and dropped the read entirely, when the owner wants to
// see which side the model is on and by how much. Model SEA -2.9 against a
// book asking SEA -3.5 IS a read — NE +3.5 by 0.6 — it just isn't a bet.
//
// So: show everything, record only what clears the bar.
function atsRead(sport, g, pred, info) {
  if (!ATS_SPORTS.has(sport) || !pred || info?.spread == null) return null;
  const sp = Number(info.spread);                  // home-oriented: -3.5 = home favored by 3.5
  if (!isFinite(sp) || pred.projMargin == null) return null;
  const edge = pred.projMargin + sp;               // >0 → model likes HOME to cover
  if (!isFinite(edge)) return null;
  const home = edge > 0;
  const team = home ? g.home : g.away;
  const teamSpread = home ? sp : -sp;              // that side's own number
  // 🚨 v178: the projected margin is PINNED when projMarginFor's [0.02, 0.98]
  // clamp bites (33.9 pts in CFB, 27.7 in the NFL). Past that the model can't
  // express a number that big, so it would "like the dog" on every game of
  // that shape having measured nothing.
  const pinned = !!pred.marginSat && Math.abs(sp) > Math.abs(pred.projMargin);
  return {
    home, team: team.name, abbr: team.abbr || (team.name || '').split(' ').pop(),
    spread: teamSpread, homeSpread: sp, proj: pred.projMargin, edge, pinned,
    // Whether this is a PLAY (recorded + graded) or just the read.
    qualifies: !pred.researchOnly && !pred.thin && !pred.blockedReasons?.length && !pinned && Math.abs(edge) >= (ATS_EDGE_MIN[sport] ?? 2),
    // "PHI +2.5" — the bet as it would be written on a ticket.
    label: `${team.abbr || team.name} ${teamSpread > 0 ? '+' : ''}${teamSpread}`,
  };
}
// The ATS PLAY: the read, but only when it clears the bar. Everything that
// records, grades or ranks a pick goes through this, so the noise band and the
// saturation guard still gate the record exactly as before.
function atsCall(sport, g, pred, info) {
  const r = atsRead(sport, g, pred, info);
  return r && r.qualifies ? r : null;
}
// 🌡️ Heat scale for an edge (v182). The owner: "maybe you should colour code
// these numbers based on cold leads and increasingly hot."
//
// The number itself isn't comparable across markets — 0.6 points of spread,
// 2.1 points of total and a 9-point moneyline gap are different units against
// different bars. So heat is measured in **units of the bar that market has to
// clear**: ratio 1.0 is exactly the recording threshold. That makes the colour
// mean one thing everywhere ("how far past the bar is this?"), and it keeps
// working if a bar is ever re-fitted.
//
// Below 1.0 the play is a read, not a recorded pick — the cold end of the ramp
// carries that, so the colour and the threshold never disagree.
const HEAT_STEPS = [
  { under: 0.5, cls: 'h0' },   // cold — barely a lean
  { under: 1.0, cls: 'h1' },   // cool — approaching the bar, still not a play
  { under: 1.75, cls: 'h2' },  // warm — clears it
  { under: 3.0, cls: 'h3' },   // hot
  { under: Infinity, cls: 'h4' }, // blazing
];
function heatCls(edge, bar) {
  const e = Math.abs(Number(edge)), b = Number(bar);
  if (!isFinite(e) || !isFinite(b) || b <= 0) return 'h0';
  const r = e / b;
  return (HEAT_STEPS.find((h) => r < h.under) || HEAT_STEPS[HEAT_STEPS.length - 1]).cls;
}

// v401: which markets show a projection and never a side (market-check-status.js).
function projectionOnly(sport, market) { return !!globalThis.SportsHubMarketStatus?.projectionOnly(sport, market); }
function projectionText(projection, line) { return globalThis.SportsHubMarketStatus.projectionText(projection, line); }
// One row of the "Logged, awaiting results" list.
function pendingPickText(e) {
  if (!e.t) return e.pick;
  return projectionOnly(e.sport, 'total') ? projectionText(e.proj, e.line) : `${e.pick} ${e.line}`;
}

// The model's raw totals read, same idea: always computed, flagged for whether
// it clears the sport's own floor.
//
// v401: a football total is a projection, not a pick, so its read carries no
// side. `forRecord` is the raw read this device has always saved and graded.
function totalRead(sport, pred, info, forRecord = false) {
  if (pred?.projTotal == null || info?.ou == null) return null;
  const line = Number(info.ou);
  if (!isFinite(line)) return null;
  const diff = pred.projTotal - line;
  if (!isFinite(diff)) return null;
  // broken (v204): past TOT_MAX_DIFF the projection is a data hole, not a
  // read. Shown so the card can say so; never a play.
  const broken = Math.abs(diff) > (TOT_MAX_DIFF[sport] ?? 4);
  if (!forRecord && projectionOnly(sport, 'total')) {
    return { side: null, projectionOnly: true, qualifies: false, line, proj: pred.projTotal, diff, broken };
  }
  if (diff === 0) return null;
  return { side: diff > 0 ? 'OVER' : 'UNDER', line, proj: pred.projTotal, diff, broken,
    qualifies: !pred.researchOnly && !pred.thin && !pred.blockedReasons?.length && !broken && Math.abs(diff) >= (TOT_EDGE_MIN[sport] ?? 1) };
}

// Everything the model has to say about one sport's slate: the pick, the
// book's line, the gap between them, the tier that falls out, and the totals
// edge. Shared by Home and AI Picks — deliberately, so the two views can never
// disagree about what the model said for the same game. Both use the same
// SHARP_WAIT.picks leash so the sharp-money factor is in (or out of) both.
//
// This function is pure: it renders nothing and records nothing. Grading and
// recordPick stay in renderPredictions, so a pick is stored exactly once and
// always by the caller that waited the full leash.
async function buildBoard(sport, games, opts = {}) {
  // Preseason games are excluded entirely: backups play, results predict
  // nothing, and grading them would pollute the model's record.
  const playable = games.filter((g) => g.id && g.seasonType !== 1);
  if (!playable.length) return { rows: [], playable, report: null };
  const report = await raceReport(getBettingReport(sport).catch(() => null), opts.wait ?? SHARP_WAIT.picks);
  const preds = await Promise.all(playable.map((g) =>
    predictGame(sport, g, { splits: splitsFor(report, g) }).catch(() => null)));
  const rows = playable.map((g, i) => {
    const p = preds[i];
    const info = p?.locked ? p.lockedOdds : p ? normOdds(g.odds, g.home.name, g.away.name, g.home.abbr, g.away.abbr) : null;
    const gap = p && info ? marketGap(p, info) : null;
    const tier = pickTier(p, info, gap);
    let tot = null, totRec = null;
    if (p?.projTotal != null && info?.ou != null) {
      const diff = p.projTotal - Number(info.ou);
      // Sample EVERY priced game: the floor below decides what becomes a PICK,
      // so measuring bias only on picks measures the floor, not the model.
      // Scheduled games only, so re-rendering a final can't skew it.
      if (sport === 'mlb' && gameState(g) === 'scheduled' && !g.__stale) recordTotalBias(g.id, p.projTotal, info.ou, sport);
      const floor = TOT_EDGE_MIN[sport] ?? 1;
      // v204: a projection past TOT_MAX_DIFF is refused here, not promoted —
      // the tier ladder is what turned a 17.3-run total into a "best bet".
      if (totalRead(sport, p, info, true)?.qualifies) {
        // Totals are tiered on the same ladder as the moneyline, in units of
        // the sport's own floor: 2× the floor is a best bet, 1× an edge. A
        // totals disagreement is an edge like any other, and without a tier it
        // could never reach Home or be measured against the side picks.
        tot = { side: diff > 0 ? 'OVER' : 'UNDER', line: Number(info.ou), proj: p.projTotal, diff,
                researchOnly: sport === 'cfb',
                tier: sport !== 'cfb' ? (Math.abs(diff) >= floor * 2 ? 'best' : 'edge') : null };
        // v401: every lane, badge and pick count reads `tot`, so a football
        // total leaves all of them here. commitRow still saves it from totRec.
        if (projectionOnly(sport, 'total')) { totRec = tot; tot = null; }
      }
    }
    // ATS (football only). `spread` is home-oriented, so the market's implied
    // home margin is -spread; the model's is projMargin. The difference is
    // how many points of cover the model thinks the line is off by, and its
    // sign picks the side.
    // v204: sample the model's margin against the book on EVERY priced
    // football game (scheduled only, so a repaint of a final can't skew it) —
    // the untruncated spread-side instrument. See recordMarginBias.
    if (ATS_SPORTS.has(sport) && gameState(g) === 'scheduled' && !g.__stale && p?.projMargin != null && info?.spread != null) {
      recordMarginBias(sport, g.id, p.projMargin, info.spread);
    }
    const ats = atsCall(sport, g, p, info);
    // isEdge keeps its old meaning — a QUALIFIED edge, i.e. what the vs-line
    // record counts. Leans are picks, but they are not edges.
    // isEdge keeps its meaning across v180: a QUALIFIED edge, i.e. what the
    // vs-line record counts. 'alert' is a strict subset of what used to be
    // 'best', so it must stay inside isEdge or the record would silently drop
    // the strongest plays and stop being comparable to its own history.
    // v187: the raw reads ride alongside the qualifying ones so a card can
    // name all three markets EVERY time — including "shown, not recorded"
    // when the number is under the bar, and "no play" when the model is
    // pinned or the book posted nothing. Recording still reads ats/tot only,
    // so nothing here can change what enters the record.
    // 🚨 DISPLAY vs RECORD, and the split is the whole safety of this feature.
    // `info`/`gap`/`tier`/`ats`/`tot`/`isEdge` above stay on the LIVE feed and
    // are what commitRow writes, so the record is byte-identical to before.
    // `shownInfo` is the same thing with the device's pregame snapshot standing
    // in once the game has kicked off (see shownOdds) — and only the raw reads,
    // which were already display-only by design, are computed from it.
    const shown = shownOdds(sport, g, info);
    const atsR = atsRead(sport, g, p, shown.info);
    const totR = totalRead(sport, p, shown.info);
    // 🚨 v200 — shLive says the DK splits feed was READABLE for this slate,
    // which is a different fact from `p.sharp` (this game had a qualifying
    // 7+ point divergence). Without it the two are indistinguishable in the
    // record: a pick with no `sh` could mean "the money was balanced" or
    // "the backend was asleep and the factor never ran", and it was the
    // second one ~99% of the time without anything saying so. That ambiguity
    // is exactly what hid this bug for forty versions.
    return { g, sport, p, info, gap, tier, tot, totRec, ats, atsR, totR,
      shownInfo: shown.info, shownGap: p && shown.info ? marketGap(p, shown.info) : null,
      linePregame: shown.pregame, lineAt: shown.at,
      shLive: !!report?.splits?.ok,
      isEdge: tier === 'alert' || tier === 'best' || tier === 'edge' };
  });
  return { rows, playable, report };
}

// 🚨 v183 — the ONE place a board row is written to the record. Until now this
// logic lived inline in renderPredictions, which meant a pick only ever existed
// if you happened to have the AI Picks tab open, on that sport, on the day of
// the game. The owner opened a CFB game from the CFB tab, read all three of its
// markets in the modal, and none of it was ever stored: the tab shows only
// TODAY's slate (`ymd(sportsDate())`), so by the time they looked the game was
// two days gone and unreachable forever.
//
// It is extracted rather than copied because the two callers MUST agree — v177
// is the standing lesson here: two identical copies of the slate-grouping code
// meant one tab could be fixed while the other stayed broken. One function, one
// set of keys, one meta shape.
//
// Returns {graded, hit} when it graded a final, else null.
//
// v199: `opts.record === false` renders the read without writing any of it.
// That is for the look-back slate the AI tab falls to when nothing is on
// today — those games are already final, so predicting them now is look-ahead
// and must never reach the record.
// Immutable evidence attached to each new pick. No synthetic -110 prices.
function marketProbabilityFor(r, market) {
  if (r.p?.locked) return r.p.lockedProbabilities?.[market] || null;
  if (r.sport === 'nba' || r.sport === 'cbb') return null; // NBA has no fitted spread/total residual probabilities yet.
  // Old model residual calibration must not be reused for the promoted engine.
  if (r.p?.modelVersion && r.p.modelVersion === globalThis.SportsHubNFLLive?.VERSION) return null;
  const read = market === 'spread' ? (r.ats || r.atsR) : (r.tot || r.totR);
  if (!read || read.qualifies === false || r.p?.thin || r.p?.blockedReasons?.length || gameState(r.g) !== 'scheduled') return null;
  return globalThis.SportsHubMarketProbability?.estimate({sport:r.sport,market,
    projection:market === 'spread' ? r.p.projMargin : r.p.projTotal,
    line:market === 'spread' ? read.homeSpread : read.line,home:read.home,side:read.side,at:new Date().toISOString()}) || null;
}
function marketProbabilityHTML(estimate) {
  if (!estimate) return '<p>Probability needs a qualifying pregame forecast and enough past results.</p>';
  return `<p><b>${(estimate.prob * 100).toFixed(1)}% model win chance</b> excluding pushes · <b>Experimental</b>${estimate.push > .001 ? `<br>${(estimate.push * 100).toFixed(1)}% estimated push chance` : ''}<br><small>${estimate.prob < .5 ? 'Past forecast errors weaken this pick. ' : ''}Based on ${estimate.n} past forecast errors; ${estimate.validationN} separate test results. Not used for pick ranking or stakes.</small></p>`;
}
function pickSnapshot(r, market) {
  const { p, g, info, sport } = r;
  const home = market === 'spread' ? r.ats.home : p.homePick;
  const price = market === 'moneyline' ? pickedPrice(p, info)
    : market === 'spread' ? (home ? info?.hSpreadPrice : info?.aSpreadPrice)
    : r.tot.side === 'OVER' ? info?.overPrice : info?.underPrice;
  const probability = market === 'moneyline' ? null : marketProbabilityFor(r, market);
  return { researchOnly: sport === 'cbb' || market === 'total' && sport === 'cfb', historyPolicy: sport === 'mlb' ? 'current-season-regular-plus-post-v1' : null, ...(probability ? { probability } : {}), v: p.modelVersion || modelVersionFor(sport), app: APP_VERSION, at: new Date().toISOString(), start: g.date, market,
    home, price: price ?? null, provider: info?.provider || null,
    prob: market === 'moneyline' ? (home ? p.probHome : 1 - p.probHome) : probability?.prob ?? null,
    marketProb: marketHomeProb(info),
    line: market === 'spread' ? r.ats.homeSpread : market === 'total' ? r.tot.line : null,
    proj: market === 'spread' ? p.projMargin : market === 'total' ? p.projTotal : null,
    odds: info, neutral: !!g.neutralSite, quality: p.blockedReasons || [],
    forecast: { margin:p.projMargin, total:p.projTotal },
    decisions: { spread: r.ats ? 'Qualifying pick missing' : (r.atsR?.pinned || p.thin || p.blockedReasons?.length) ? 'Data quality blocked bet' : 'No qualifying edge',
      total: r.tot ? 'Qualifying pick missing' : (r.totR?.broken || p.thin || p.blockedReasons?.length) ? 'Data quality blocked bet' : 'No qualifying edge' },
    ...(sport === 'nfl' ? { promotion:p.promotion } : {}),
    sharpMode: p.sharp?.monitor ? 'monitor' : p.sharp ? 'applied' : 'absent',
    ...(market === 'moneyline' ? { features: p.features, rating: p.rating } : {}) };
}
function commitRow(r, dateStr, opts = {}) {
  const { g, sport, p, info, gap, tier, isEdge, shLive } = r;
  if (!p || !g?.id) return null;
  if (gameState(g) === 'final') {
    const saved = getTally()[g.id];
    r.resultTag = saved
      ? `<div class="ai-result ${saved.c ? 'win' : saved.pu ? '' : 'loss'}">${saved.pu ? 'Push' : saved.c ? '✓ Pregame pick won' : '× Pregame pick lost'} · ${esc(saved.p || '')}</div>`
      : '<div class="ai-result">No saved pregame pick — not scored</div>';
    return saved && !saved.pu ? { graded: true, hit: !!saved.c } : null;
  }
  // Check both the state and the clock: cached "pre" data can outlive kickoff.
  // v307: a restored saved forecast is already on record where it was made.
  // A saved copy of the scores carries an old price, so nothing is recorded from it.
  if (opts.record === false || !AI_MATH.pregame(g) || p?.savedFallback || g.__stale) return null;
  const row = r.totRec ? { ...r, tot: r.totRec } : r, tot = row.tot;
  const label = matchupLabel(sport, g);
  recordPick(g.id, sport, dateStr, p.winner.name, info?.favName, p.conf, isEdge,
    { sh: p.sharp?.pts ?? null, sr: shLive ? 1 : null, gp: gap, tr: tier, m: label,
      st: g.seasonType ?? null, q: pickSnapshot(row, 'moneyline') });
  if (tot) recordTotalPick(g.id, sport, dateStr, tot.side, tot.line, tot.proj, tot.tier, label, g.seasonType, pickSnapshot(row, 'total'));
  if (r.ats) recordAtsPick(g.id, sport, dateStr, r.ats, label, g.seasonType, pickSnapshot(row, 'spread'));
  return null;
}

// Match a saved result by ESPN event id first, then by immutable metadata.
// The fallback preserves legacy/imported records whose key changed while the
// saved sport, slate date and matchup still identify exactly one game.
function savedPickForGame(saved, g, sport, market = 'moneyline') {
  const suffix = market === 'spread' ? ':s' : market === 'total' ? ':t' : '';
  const exact = saved?.[`${g?.id || ''}${suffix}`];
  if (exact) return exact;
  const isMarket = (r) => market === 'spread' ? !!r.a : market === 'total' ? !!r.t : !r.a && !r.t;
  const date = Number(slateDateFor(g));
  const matchup = matchupLabel(sport, g).replace(/\s+/g, ' ').trim().toUpperCase();
  return Object.values(saved || {}).find((r) => r && isMarket(r) && r.s === sport
    && Number(r.d) === date
    && String(r.m || '').replace(/\s+/g, ' ').trim().toUpperCase() === matchup) || null;
}

// The slate date a game belongs to, by the SAME 4 AM ET rule sportsDate() uses
// for "today". This is not cosmetic: gradePending re-fetches
// getGames(sport, date) to find the game again, so a date that doesn't match
// the scoreboard the game is listed on means the pick never grades and is
// silently purged at the 14-day cutoff — the exact shape of the v171 `:s` bug.
// A 7:30pm PT Saturday kickoff is 10:30pm ET, still Saturday; the -4h keeps a
// game that runs past midnight ET on the day it started.
function slateDateFor(g) {
  const t = g?.date ? new Date(g.date) : null;
  if (!t || isNaN(t.getTime())) return ymd(sportsDate());
  const et = new Date(t.toLocaleString('en-US', { timeZone: 'America/New_York' }));
  if (isNaN(et.getTime())) return ymd(sportsDate());
  et.setHours(et.getHours() - 4);
  return ymd(et);
}

// 🚨 v184 — EVERY posted game is logged, not just the ones the owner opened.
// v183 fixed "a game you tap is tracked"; the owner's follow-up was blunter:
// "every posted game is logged and saved for optimizing in the future. Not just
// ones I click." That is the right instinct and it is what the model's own
// method needs — the record is what every constant in this file gets fitted
// against (see "⏳ Open measurements"), and a record built only from games the
// owner happened to tap is a SELECTED sample. Interesting games get tapped;
// boring ones don't. Fitting a model on the interesting half is how you get a
// number that looks good and predicts nothing.
//
// So this walks a whole slate and writes a pick for every eligible game.
//
//   • It goes through buildBoard + commitRow like every other writer, so a
//     game logged here is identical to one logged from the tab or the modal.
//   • It waits the FULL SHARP_WAIT.record leash even when its caller displayed
//     at a shorter one (Home's board uses 3s). `sh` must mean "the sharp factor
//     moved this pick N points", never "we didn't wait" — so the recording pass
//     re-runs the model rather than reusing rows built on a short leash. Team
//     schedules are already in fetchJSON's cache by then, so the cost is CPU,
//     not another round of requests. v200 raised that leash from 8s to the full
//     45s cold-start window: 8s was a display budget on a pass that displays
//     nothing, and it lost that race on essentially every launch.
//   • PREGAME AND LIVE ONLY, same rule as the modal: freshly predicting a game
//     that already ended is look-ahead (v138), and a game picked pregame is
//     graded by gradePending on boot regardless of which tab is open.
//
// `slateLogged` lets a repaint skip work it already did — but a game is only
// marked done once its LINE was actually posted, because the ATS and totals
// picks can't exist without one. A game seen before its number is up is
// retried on the next render instead of being silently written off with only
// its moneyline.
const slateLogged = new Set();
// Runaway guard, not a policy: after the Top-25 gate a CFB Saturday is ~25
// games and the NFL is 16, so this never bites in practice — it exists so a
// feed that suddenly returns everything can't fan out into hundreds of
// profile fetches. If it ever does bite, the ceiling is the thing to raise.
const SLATE_LOG_MAX = 60;
// Passes are serialized: Home builds a board for every in-season sport at once,
// and the NFL/CFB tabs fire their own. Running them concurrently would stack
// dozens of predictGame calls on top of whatever the user is waiting for.
let slateLogQueue = Promise.resolve();
function recordSlate(sport, games) {
  const todo = (games || []).filter((g) => g.id && g.seasonType !== 1 && !g.__stale
    && AI_MATH.pregame(g) && !slateLogged.has(g.id) && globalThis.SportsHubKnownTeams?.both(g) !== false);
  if (!todo.length || !LEAGUES[sport] || LEAGUES[sport].type === 'golf') return slateLogQueue;
  const batch = todo.slice(0, SLATE_LOG_MAX);
  slateLogQueue = slateLogQueue.then(async () => {
    try {
      // PASS 1 — log promptly. A pick that never gets written is worse than a
      // pick written without its sharp read, and a session can easily end
      // before a sleeping Render container has finished booting.
      const first = await buildBoard(sport, batch, { wait: SHARP_WAIT.picks });
      first.rows.forEach((r) => {
        if (!r.p) return;
        commitRow(r, slateDateFor(r.g));
        // Only "done" once there was a line to read — otherwise come back for
        // the spread and total once the book posts them.
        if (r.info) slateLogged.add(r.g.id);
      });
      // PASS 2 — if pass 1 went in blind, wait out the rest of the cold start
      // and upgrade. This is the half that was missing: 8s never beat a 30-60s
      // wake-up, so every pick was logged blind and, being first-write-wins,
      // could never gain the read afterwards. That is why the sharp-money row
      // sat at 6 graded picks while the record passed 400.
      if (first.report?.splits?.ok) return;
      const late = await raceReport(getBettingReport(sport).catch(() => null), SHARP_WAIT.record);
      if (!late?.splits?.ok) return;
      // Pregame and live only — re-predicting a game that has since ended would
      // be look-ahead (v138). Anything already graded is skipped by recordPick.
      const still = batch.filter((g) => AI_MATH.pregame(g));
      if (!still.length) return;
      const second = await buildBoard(sport, still, { wait: SHARP_WAIT.record });
      second.rows.forEach((r) => {
        if (!r.p || gameState(r.g) === 'final') return;
        commitRow(r, slateDateFor(r.g), { upgrade: true });
        if (r.info) slateLogged.add(r.g.id);
      });
    } catch (_) { /* logging must never break a render */ }
  }).catch(() => {});
  return slateLogQueue;
}

// 🚨 v183 — recording from the game modal, so a game you LOOK at is a game the
// model is held to. The modal is where the owner actually reads a pick (the
// slate cards open it from Home, NFL and CFB), but it never wrote anything, and
// the AI Picks tab only ever renders today's slate. Result: every game the
// owner studied on a team tab, on any day they didn't also open AI Picks on
// that sport, was computed, displayed and thrown away.
//
// Three rules, all deliberate:
//   1. It goes through buildBoard on a one-game slate, NOT its own copy of the
//      tier/edge/totals math, so a pick recorded here is byte-for-byte the pick
//      the tab would have recorded.
//   2. It hands the game to recordSlate, which is the ONE recording pass in the
//      app (v200). `sh` is meant to read "the sharp factor moved this pick N
//      points", and an absent `sh` means "no qualifying split" — writing that
//      when the truth is "we didn't wait" would quietly corrupt the one open
//      measurement the sharp factor is waiting on. So the two-phase pass there
//      logs immediately and then upgrades the entry once the splits feed wakes.
//      All of it runs after paint, so it costs the user nothing (v157's rule is
//      about render time, not background work).
//   3. It records PREGAME AND LIVE GAMES ONLY — never a final. The tab grades
//      finals it meets on today's slate, but the modal can open a game from any
//      date, and freshly predicting a game that already ended is look-ahead
//      (v138's lesson): teamProfile cuts at g.date, but the season-stat feeds it
//      leans on can't be rewound. A final that was picked pregame is already
//      handled by gradePending on boot.
async function recordFromModal(sport, g) {
  try {
    if (!g?.id || !AI_MATH.pregame(g)) return;
    if (!LEAGUES[sport] || LEAGUES[sport].type === 'golf') return;
    // A one-game slate. recordSlate skips games it has already logged, so
    // opening the same card twice costs nothing — and going through it means
    // the modal gets the same two-phase sharp-money handling as everything
    // else, from one place rather than a second copy of the rule (v177).
    await recordSlate(sport, [g]);
  } catch (_) { /* recording is never allowed to break the modal */ }
}

// One board card. `compact` (Home) drops the factor breakdown; the AI tab
// keeps it. Tapping opens the same game modal a slate card does.
// ===================== the three-market block (v187) =======================
// Every card names ALL THREE markets, every time. A market the model has no
// play in says so — "no play", "no line posted", "under the bar — shown, not
// recorded" — rather than vanishing, because an absent row and an absent
// market look identical and only one of them is the model's fault.
//
// The edge number carries the heat ramp (heatCls), so the colour means the
// same thing in all three: how far past that market's own bar this is. Under
// 1× there is no ring, which is how the colour and the threshold stay honest
// with each other.
// A shared scale makes model/market disagreement visible without confusing it
// with confidence. Exact values remain in text; color is never the only cue.
function comparisonGraphic(model, book, unit, signed = false, game = null) {
  if (!Number.isFinite(model) || !Number.isFinite(book)) return '';
  const bound = Math.max(Math.abs(model), Math.abs(book), 1) * 1.2;
  const low = signed ? -bound : 0;
  const x = (v) => 8 + ((v - low) / (bound - low)) * 264;
  const display = v => signed && game ? (v === 0 ? 'Even' : `${esc((v > 0 ? game.home : game.away)?.name || (v > 0 ? 'Home team' : 'Away team'))} by ${Math.abs(v).toFixed(1)} pts`) : `${v.toFixed(1)}${unit}`;
  const label = `Model ${display(model)}; book ${display(book)}`;
  return `<div class="ai-compare"><div><span>● Model <b>${display(model)}</b></span><span>◆ Book <b>${display(book)}</b></span></div>
    <svg viewBox="0 0 280 36" role="img" aria-label="${esc(label)}"><path d="M8 10H272 M8 26H272" class="ai-track"/>
      <path d="M${x(0)} 2V34" class="ai-zero"/>
      <path d="M${x(0)} 10H${x(model)}" class="ai-model-line"/><circle cx="${x(model)}" cy="10" r="4" class="ai-model-dot"/>
      <path d="M${x(0)} 26H${x(book)}" class="ai-book-line"/><path d="M${x(book)} 21l5 5-5 5-5-5z" class="ai-book-dot"/>
    </svg></div>`;
}
function moneylineValuesHTML(p, g, info) {
  if (!p) return '';
  if (p.researchOnly) return '<p class="ai-why">CBB research forecast: price gaps are comparisons, not validated betting edges.</p>';
  return `<details class="ai-value-detail"><summary>Compare both moneyline prices</summary><div class="ai-price-table" role="table" aria-label="Moneyline price comparison">
    <div role="row"><b role="columnheader">Team</b><b role="columnheader">Price</b><b role="columnheader">Model / needed</b><b role="columnheader">Model EV</b></div>
    ${[false, true].map((home) => {
      const team = home ? g.home : g.away;
      const prob = home ? p.probHome : 1 - p.probHome;
      const v = AI_MATH.value(prob, AI_MATH.priceFor(info, home));
      return `<div role="row"><span role="cell">${esc(team.abbr || team.name)}</span><span role="cell">${fmtML(v?.price)}</span><span role="cell">${(prob * 100).toFixed(1)}% / ${v ? (v.breakeven * 100).toFixed(1) + '%' : '—'}</span><span role="cell">${v ? (v.ev >= 0 ? '+' : '') + (v.ev * 100).toFixed(1) + '%' : '—'}</span></div>`;
    }).join('')}</div><p>Needed = win rate to break even at that price. EV = hypothetical return per unit staked if the model probability is right; it is not measured ROI. Both sides are shown, including underdogs below 50%. This comparison does not create a second tracked pick.</p></details>`;
}
// v303 display-only calibration filter (Oct 2026 read): NFL winners under 60%
// went 7-15 since v231. (Its totals half left in v401: football totals no
// longer show a side.) Labels only — nothing about what is
// computed, saved or graded changes, and no model constant moves.
function nflNoBet(sport, market, p) {
  const NFL_NOBET_CONF = 60;
  if (sport !== 'nfl' || !p) return '';
  if (market === 'winner' && p.conf < NFL_NOBET_CONF) return `No-bet: NFL winners under ${NFL_NOBET_CONF}% are 7-15 this season`;
  return '';
}
// Compact slate reads use the same raw market calculations as the full report.
function compactMarketsHTML({ g, sport, p, info, atsR, totR, tier }) {
  const status = (market, ready) => p.researchOnly ? 'Research' : p.locked || gameState(g) !== 'scheduled' ? 'Locked'
    : p.blockedReasons?.length ? 'Data check' : p.provisional || p.football?.candidate?.provisional ? 'Provisional' : mcWord(sport, market, ready);
  const cell = (label, value, badge) => `<div class="slate-market"><span>${label}</span><b>${value}</b>${badge ? `<small>${badge}</small>` : ''}</div>`;
  const winner = p.winner.abbr || (p.homePick ? g.home.abbr : g.away.abbr) || p.winner.name;
  const spread = ATS_SPORTS.has(sport);
  return `<div class="slate-markets${spread ? '' : ' two-markets'}" aria-label="Model leans">${ 
    cell('Winner', `${esc(winner)} <strong>${p.conf}%</strong>`, nflNoBet(sport, 'winner', p) ? 'No-bet' : status('moneyline', !!tier && tier !== 'lean'))}${
    spread ? cell('Spread', atsR ? esc(atsR.label) : '—', atsR ? (atsR.pinned ? 'Model limit' : status('spread', atsR.qualifies)) : info?.spread != null ? 'Unavailable' : 'No line') : ''}${
    projectionOnly(sport, 'total') && p.projTotal != null ? cell('Total', `Model ${p.projTotal.toFixed(1)}`, totR?.broken ? 'Data check' : totR ? `line ${esc(totR.line)}` : 'no line')
      : cell('Total', totR ? `${totR.side === 'OVER' ? 'O' : 'U'}${esc(totR.line)}` : '—', totR ? (p.locked || gameState(g) !== 'scheduled' ? 'Locked' : p.blockedReasons?.length || totR.broken ? 'Data check' : status('total', totR.qualifies)) : p.locked ? 'Not saved' : info?.ou != null ? 'No lean' : 'No line')}</div>${p.provisional || p.football?.candidate?.provisional ? `<p class="ai-read-foot">${esc(p.football?.candidate?.mainUncertainty || 'Lineup or conditions uncertain')}</p>` : ''}`;
}

function marketRowsHTML(r) {
  const { g, sport, p } = r;
  if (!p) return `<div class="ai-note">${globalThis.SportsHubKnownTeams?.waiting(g) ? 'Waiting for both teams' : globalThis.SportsHubForecastLock.eligible(g) ? sport === 'nfl' ? 'Forecast withheld: ' + esc(globalThis.SportsHubNFLLiveClient?.reason(g) || 'Required football evidence unavailable') : 'Model data unavailable for this game.' : 'No saved pregame forecast — model locked.'}</div>`;
  const info = r.shownInfo !== undefined ? r.shownInfo : r.info;
  const ar = r.atsR, tr = r.totR;
  const blocked = p.blockedReasons?.length;
  const live = !!p.locked || gameState(g) !== 'scheduled';
  const prob = p.homePick ? p.probHome : 1 - p.probHome;
  const noVig = marketHomeProb(info);
  const marketP = noVig == null ? null : p.homePick ? noVig : 1 - noVig;
  const value = AI_MATH.value(prob, pickedPrice(p, info));
  const gap = marketP == null ? null : (prob - marketP) * 100;
  const status = (market, ready) => p.researchOnly ? 'Research' : live ? 'Locked' : blocked ? 'Data check' : mcWord(sport, market, ready);
  const marginWinner = p.projMargin >= 0 ? g.home : g.away;
  const tier = r.tier ?? pickTier(p, info, marketGap(p, info));
  const section = (name, question, selection, badge, body) => `<section class="ai-market-read"><details class="ai-market-expand"><summary aria-label="${name}: ${esc(question)} Show analysis"><div class="market-row-main"><b class="market-row-label">${name}</b><div class="ai-market-selection">${selection}</div></div>${badge ? `<span class="ai-status">${badge}</span>` : ''}<span class="market-row-chevron" aria-hidden="true">⌄</span></summary><div class="ai-market-analysis"><p class="ai-market-question">${question}</p>${body}</div></details></section>`;
  const ml = section('Moneyline', 'Who wins the game?', `${esc(p.winner.abbr || (p.homePick ? g.home.abbr : g.away.abbr) || p.winner.name)} <strong>${p.conf}%</strong>`, nflNoBet(sport, 'winner', p) ? 'No-bet' : status('moneyline', !!tier && tier !== 'lean'),
    `${nflNoBet(sport, 'winner', p) ? `<p class="ai-nobet">${esc(nflNoBet(sport, 'winner', p))}. Still tracked and graded.</p>` : ''}<p><b>${esc(p.winner.name)}</b>. ${value ? `Price <b>${fmtML(value.price)}</b> needs ${(value.breakeven * 100).toFixed(1)}% wins to break even.` : 'No usable price for this side — value is unknown.'} ${gap != null ? `Model gap: ${gap >= 0 ? '+' : ''}${gap.toFixed(1)} percentage points vs no-vig market.` : 'Both prices are needed for a no-vig market comparison.'}</p>
    ${marketP != null ? comparisonGraphic(prob * 100, marketP * 100, '%') : ''}${moneylineValuesHTML(p, g, info)}`);
  const spreadProbability = marketProbabilityFor(r, 'spread'), totalProbability = marketProbabilityFor(r, 'total');
  const spread = section('Spread', 'Who covers the handicap?', !ATS_SPORTS.has(sport) ? 'Not modeled for this league' : ar ? `${esc(ar.label)}${spreadProbability ? ` · ${(spreadProbability.prob * 100).toFixed(0)}% experimental` : ''}` : 'Waiting for a usable spread', status('spread', !!ar?.qualifies),
    ar ? `<p>Projected winner: ${esc(marginWinner.abbr || marginWinner.name)} by ${Math.abs(ar.proj).toFixed(1)}. Difference: <b>${Math.abs(ar.edge).toFixed(1)} points</b> toward ${esc(ar.abbr)} covering. ${ar.pinned ? 'Projection limit reached; no signal.' : ''}</p>
      ${comparisonGraphic(ar.proj, -ar.homeSpread, '', true, g)}<small>${ATS_EDGE_MIN[sport]}-point signal threshold. Probability estimates are experimental.</small>${marketProbabilityHTML(spreadProbability)}`
      : '<p>A winner forecast is not a spread pick.</p>');
  const total = tr?.projectionOnly ? section('Total', 'How much will both teams score?', projectionText(tr.proj, tr.line), tr.broken ? 'Data check' : 'Projection',
    `<p>${tr.broken ? '<b>Too far from the line to trust. Check the inputs.</b> ' : ''}A projection, not a pick. On football totals the betting line has been closer than the model.</p>${comparisonGraphic(tr.proj, tr.line, '')}`)
    : section('Total', 'How much will both teams score?', tr ? `${tr.side} ${tr.line}${totalProbability ? ` · ${(totalProbability.prob * 100).toFixed(0)}% experimental` : ''}` : p.projTotal != null && info?.ou != null ? 'No difference / no signal' : 'Waiting for a total', live ? 'Locked' : blocked || tr?.broken ? 'Data check' : status('total', !!tr?.qualifies),
    tr ? `<p>${Math.abs(tr.diff).toFixed(1)} ${sport === 'mlb' ? 'runs' : 'points'} ${tr.diff > 0 ? 'above' : 'below'} the book. ${tr.broken ? '<b>Outside the sanity limit — not a signal.</b>' : ''}</p>
      ${comparisonGraphic(tr.proj, tr.line, '')}<small>${TOT_EDGE_MIN[sport] ?? 1}-${sport === 'mlb' ? 'run' : 'point'} signal threshold. Probability estimates are experimental.</small>${marketProbabilityHTML(totalProbability)}`
      : '<p>No total signal without both a projection and a line.</p>');
  const provenance = r.linePregame ? `Saved pregame line${lineAtLabel(r.lineAt) ? ' · ' + lineAtLabel(r.lineAt) : ''}. Model and lines are locked to saved pregame evidence.` : info?.provider ? `Odds source: ${info.provider}.` : 'Odds source unavailable.';
  return `${p.modelVersion && p.modelVersion === globalThis.SportsHubNFLLive?.VERSION ? '<p class="ai-read-foot"><b>Live NFL football model</b> · formerly the challenger</p>' : ''}<div class="ai-market-grid compact-market-rows">${ml}${ATS_SPORTS.has(sport) ? spread : ''}${total}</div><p class="ai-read-foot">${esc(provenance)} ${live ? 'Game started: no new pregame pick is recorded.' : 'Different markets answer different questions; winner and cover sides can differ.'}</p>${sport === 'nfl' && p.football ? (globalThis.SportsHubNFLFootballUI?.detail(p.football, g) || '') : ''}`;
}

// The model's confidence against the market's own implied number for the same
// side. A bar alone says "68% — of what?"; the tick says what the book thinks,
// and the distance between them IS the play.
function confVsMarketHTML(r) {
  const { p } = r;
  const info = r.shownInfo !== undefined ? r.shownInfo : r.info;
  if (!p?.conf) return '';
  const mkt = marketHomeProb(info);
  const mktPick = mkt == null ? null
    : Math.round((p.winner.name === r.g.home.name ? mkt : 1 - mkt) * 100);
  return `<div class="cvm"><div class="cvm-bar"><i style="width:${p.conf}%"></i>` +
    (mktPick != null ? `<u style="left:${mktPick}%"></u>` : '') + `</div>` +
    `<span class="cvm-l">MODEL ${p.conf}%${mktPick != null ? ` · MKT ${mktPick}%` : ''}</span></div>`;
}

// Market Check (lab) lookups for the cards below. No snapshot = no badge.
function mcBadge(sport, market) {
  const b = globalThis.SportsHubMarketStatus?.badge(sport, market);
  return b ? { word: b.text.toUpperCase(), label: b.status === 'edge' ? '⚡ EDGE' : '👁 WATCH', cls: b.status === 'edge' ? 't2' : 't3', status: b.status } : null;
}
function mcShown(sport, market) { return globalThis.SportsHubMarketStatus?.shown(sport, market) !== false; }
// The status word on a slate chip and a full market row (lab). "Watch" and
// "Edge" are Market Check words and come only from the snapshot's league ×
// market status. The model's own threshold says "Model gap"; anything else is a
// plain "Forecast". A Pass unit gets no word. No snapshot promotes nothing.
function mcWord(sport, market, ready) {
  const b = globalThis.SportsHubMarketStatus?.badge(sport, market);
  if (b) return b.text;
  if (!mcShown(sport, market)) return '';
  return ready ? 'Model gap' : 'Forecast';
}

function boardCard(r, opts = {}) {
  const { g, sport, p, tier } = r;
  const info = r.shownInfo !== undefined ? r.shownInfo : r.info;
  const gap = r.shownGap !== undefined ? r.shownGap : r.gap;
  // A game can reach the board on its SPREAD or its TOTAL while the model is
  // with the book on the winner. Falling through to the Edge badge would have
  // called that an edge it isn't — the badge names the market that actually
  // put the card here.
  // Market Check (lab) decides the badge. A saved tier is a model gap, not an
  // edge: only a league × market the snapshot has at Edge or Watch is marked,
  // and a Pass unit never puts its market's name on the card.
  const mcMl = mcBadge(sport, 'moneyline'), mcSp = mcBadge(sport, 'spread'), mcTot = mcBadge(sport, 'total');
  const meta = (TIER_META[tier] && (mcMl ? { label: mcMl.label, cls: mcMl.cls } : { label: 'MODEL GAP', cls: 't3' }))
    || (r.ats && mcShown(sport, 'spread') ? { label: `📐 SPREAD${mcSp ? ' · ' + mcSp.word : ''}`, cls: 'ats' }
      : r.tot && !r.tot.researchOnly && mcShown(sport, 'total') ? { label: `🎯 TOTAL${mcTot ? ' · ' + mcTot.word : ''}`, cls: 'tot' }
      : { label: 'MODEL READ', cls: 't3' });
  const cfg = LEAGUES[sport];
  const card = el('div', `brd-card ${meta.cls}`);
  const when = gameState(g) === 'final' ? 'Final' : gameState(g) === 'live' ? (g.statusText || 'LIVE') : scheduledLabel(g);
  const line = info?.details || (info?.hML != null || info?.aML != null
    ? [info.aML != null ? `${g.away.abbr || 'Away'} ${fmtML(info.aML)}` : '',
       info.hML != null ? `${g.home.abbr || 'Home'} ${fmtML(info.hML)}` : ''].filter(Boolean).join(' / ')
    : null);
  const bookBits = [line ? `Book has <b>${esc(line)}</b>` : '', info?.ou != null ? `O/U ${info.ou}` : '']
    .filter(Boolean).join(' · ');
  card.classList.add('board-compact');
  const away = g.away.abbr || g.away.name, home = g.home.abbr || g.home.name;
  const scores = gameState(g) === 'scheduled' ? '' : ` <span class="compact-score">${g.away.score ?? '–'}–${g.home.score ?? '–'}</span>`;
  const shownInfo = r.shownInfo !== undefined ? r.shownInfo : info;
  card.innerHTML = `<span class="brd-rib"></span>
    <div class="brd-top"><span class="brd-tier ${meta.cls}">${meta.label}</span>
      <span class="brd-meta">${cfg.emoji} ${cfg.label} · ${esc(when)}</span></div>
    <div class="compact-matchup" title="${esc(g.away.name)} at ${esc(g.home.name)}">${logoHTML(g.away)}<b>${rankHTML(g.away)}${esc(away)}</b><span>at</span>${logoHTML(g.home)}<b>${rankHTML(g.home)}${esc(home)}</b>${scores}</div>
    ${bookBits ? `<div class="compact-book">${bookBits}</div>` : ''}
    ${sport === 'nfl' && p.modelVersion === globalThis.SportsHubNFLLive?.VERSION ? '<div class="ai-read-foot"><b>Live football model</b></div>' : ''}
    ${compactMarketsHTML({...r,info:shownInfo,atsR:r.atsR || r.ats,totR:r.totR || r.tot})}
    ${gap != null ? `<div class="compact-gap">Winner vs market: <b>${gap >= 0 ? '+' : ''}${gap} pp</b></div>` : ''}
    ${p.blockedReasons?.length ? '<div class="compact-warning">Data check · see report before using this read</div>' : ''}`;
  if (['nfl','cfb'].includes(sport) && g.id) globalThis.SportsHubFootballDevelopment?.mountGame(card, g.id, sport);
  if (['nfl','cfb'].includes(sport) && g.id && signalsEnabled()) {
    signalGames.set(String(g.id), {...g,signalSport:sport});
    const host = el('div'); host.dataset.bsSummary = String(g.id);host.dataset.bsSport=sport;
    host.innerHTML = globalThis.SportsHubSignalsUI.signalsSummaryHTML(signalVM(g.id,undefined,sport));
    const disclosure = el('details', 'compact-signals');
    disclosure.appendChild(el('summary', '', 'Betting signals'));
    disclosure.appendChild(host);
    card.appendChild(disclosure); queueSignalSummary(g.id,sport);
  }
  if (g.id) {
    const button = el('button', 'ai-detail-button', 'Full game report →');
    button.type = 'button'; button.onclick = () => openGameDetail(sport, g.id, g);
    button.setAttribute('aria-label', `Full game report: ${g.away.name} at ${g.home.name}`);
    card.onclick = (event) => {
      if (!event.target.closest('button,a,details,input,select')) openGameDetail(sport, g.id, g);
    };
    card.appendChild(button);
    if (['nfl','cfb'].includes(sport)) {
      button.className = 'fc-report-link'; button.textContent = '›';
      card.querySelector('.compact-matchup')?.appendChild(button);
    }
  }
  globalThis.SportsHubDesk?.addWatchControl(card, sport, g);
  bindLiveScore(card, sport, g);
  return card;
}

// Totals get their own card shape — there's no "side" to pick, so the pill is
// the O/U call and the number that matters is the model total vs the line.
function totalsCard(r) {
  const { g, sport, tot } = r;
  const cfg = LEAGUES[sport];
  const mcTot = mcBadge(sport, 'total');
  const card = el('div', 'brd-card tot');
  const when = gameState(g) === 'final' ? 'Final' : gameState(g) === 'live' ? (g.statusText || 'LIVE') : scheduledLabel(g);
  const res = (() => {
    if (gameState(g) !== 'final' || g.home.score == null || g.away.score == null) return '';
    const total = g.home.score + g.away.score;
    if (total === tot.line) return '<div class="ai-result">⬜ Push</div>';
    const hit = tot.side === 'OVER' ? total > tot.line : total < tot.line;
    return `<div class="ai-result ${hit ? 'win' : 'loss'}">${hit ? '✅ Hit' : '❌ Miss'} (${total})</div>`;
  })();
  card.innerHTML = `<span class="brd-rib"></span>
    <div class="brd-top"><span class="brd-tier tot">🎯 TOTAL${mcTot ? ' · ' + mcTot.word : ''}</span>
      <span class="brd-meta">${cfg.emoji} ${cfg.label} · ${esc(when)}</span></div>
    <div class="brd-mu">${esc(g.away.name)} @ ${esc(g.home.name)}</div>
    <div class="brd-pick"><span class="p tot">${tot.side} ${tot.line}</span>
      <span class="cf">model ${tot.proj.toFixed(1)}</span>
      <span class="gp">${tot.diff > 0 ? '+' : '−'}${Math.abs(tot.diff).toFixed(1)} vs line</span></div>
    <div class="brd-row">Book has <b>${tot.line}</b> · model projects <b>${tot.proj.toFixed(1)}</b></div>
    ${res}`;
  if (g.id) card.onclick = () => openGameDetail(sport, g.id, g);
  return card;
}

// ATS card (football). The pill carries the bet as it'd be written on a
// ticket — "PHI +2.5" — and the number under it is how many points of cover
// the model thinks the book is off by.
function atsCard(r) {
  const { g, sport, ats } = r;
  const cfg = LEAGUES[sport];
  const card = el('div', 'brd-card ats');
  const when = gameState(g) === 'final' ? 'Final' : gameState(g) === 'live' ? (g.statusText || 'LIVE') : scheduledLabel(g);
  const res = (() => {
    if (gameState(g) !== 'final') return '';
    const hit = atsResult(g, ats.homeSpread, ats.home);
    if (hit == null) return '<div class="ai-result">⬜ Push</div>';
    return `<div class="ai-result ${hit ? 'win' : 'loss'}">${hit ? '✅ Covered' : '❌ Did not cover'}</div>`;
  })();
  card.innerHTML = `<span class="brd-rib"></span>
    <div class="brd-top"><span class="brd-tier ats">📐 SPREAD${mcBadge(sport, 'spread') ? ' · ' + mcBadge(sport, 'spread').word : ''}</span>
      <span class="brd-meta">${cfg.emoji} ${cfg.label} · ${esc(when)}</span></div>
    <div class="brd-mu">${esc(g.away.name)} @ ${esc(g.home.name)}</div>
    <div class="brd-pick"><span class="p ats">${esc(ats.label)}</span>
      <span class="cf">model ${ats.proj > 0 ? '+' : ''}${ats.proj}</span>
      <span class="gp">${Math.abs(ats.edge).toFixed(1)} pts of value</span></div>
    <div class="brd-row">Book has <b>${esc(g.home.abbr || 'Home')} ${ats.homeSpread > 0 ? '+' : ''}${ats.homeSpread}</b> · model projects ${esc((ats.proj >= 0 ? g.home.abbr : g.away.abbr) || (ats.proj >= 0 ? 'home' : 'away'))} by ${Math.abs(ats.proj)}</div>
    ${res}`;
  if (g.id) card.onclick = () => openGameDetail(sport, g.id, g);
  return card;
}

// The honest header. Edges are the model's least validated output — 44.7%
// against the line all-time as of v159, under the 52.4% break-even — so the
// board says so in its own header rather than burying it in the report card.
// Promoting picks to the front page without their record would be the app
// lying to its owner.
function boardNote() {
  const ts = tallyStats();
  if (!ts.en) return 'Where the model disagrees with the book. No graded edges yet — treat this as a watchlist, not advice.';
  const pct = Math.round((ts.eh / ts.en) * 100);
  return `Experimental watchlist. <b>Qualified moneyline picks: ${ts.eh}-${ts.el} (${pct}%)</b> all-time. Win rate is not ROI: break-even depends on each recorded price, not a universal 52.4%.`;
}

// ===================== the day's model read (v187) =========================
// The Board already prices every in-season slate. Stashing what it found means
// the rail and the bottom bar can state the model's read WITHOUT running the
// model a second time — no extra ESPN calls, and the three surfaces can't
// disagree about what the model said, which is the same reason buildBoard is
// shared by Home and AI Picks in the first place.
// Lab: the group a game is listed under. A provisional forecast (an unconfirmed quarterback,
// for example) keeps its pick and its own tier, but its gap leads nothing and takes no rank.
const shownTier = (r) => (r.p?.provisional || r.p?.football?.candidate?.provisional ? null : r.tier);
const MODEL_TODAY = { byGame: new Map(), line: '' };
// Saved gap tiers, named as gaps. "Edge" is a Market Check word only.
const RAIL_TIER = {
  alert: { cls: 'lean', label: 'MODEL GAP' }, best: { cls: 'lean', label: 'MODEL GAP' },
  edge: { cls: 'lean', label: 'MODEL GAP' }, lean: { cls: 'lean', label: 'LEAN' },
};
function noteModelToday(rows) {
  rows.forEach((r) => {
    if (!r.g?.id || !r.p) return;
    const t = RAIL_TIER[shownTier(r)];
    // A game with no side play still has a read worth carrying — the spread or
    // the total that put it on the board.
    const pick = t ? `${(r.p.winner.abbr || r.p.winner.name)} ${r.p.conf}%`
      : r.ats ? r.ats.label
      : r.tot ? `${r.tot.side} ${r.tot.line}`
      : null;
    if (!pick) return;
    MODEL_TODAY.byGame.set(String(r.g.id), {
      cls: t ? t.cls : r.ats ? 'edge' : 'edge',
      label: t ? t.label : r.ats ? 'SPREAD' : 'TOTAL',
      pick,
    });
  });
}
// One line for the bottom bar: what the model has today, and whether the money
// is on the same side. Counts only, because a bar that names a pick is a bar
// that is wrong the moment the slate turns over.
function paintBotBar(rows) {
  const live = rows.filter((r) => AI_MATH.pregame(r.g));
  const n = (t) => live.filter((r) => shownTier(r) === t).length;
  const bits = [];
  const a = n('alert'), b = n('best'), e = n('edge'), l = n('lean');
  const gaps = a + b + e;
  if (gaps) bits.push(`${gaps} model gap${gaps === 1 ? '' : 's'} of 5+ pts`);
  if (l) bits.push(`${l} lean${l === 1 ? '' : 's'}`);
  const spreads = live.filter((r) => r.ats).length, totals = live.filter((r) => r.tot && !r.tot.researchOnly).length;
  if (spreads) bits.push(`${spreads} spread signal${spreads === 1 ? '' : 's'}`);
  if (totals) bits.push(`${totals} total signal${totals === 1 ? '' : 's'}`);
  const agree = live.filter((r) => r.p?.sharp?.agree).length;
  if (agree) bits.push(`sharp agrees on ${agree}`);
  MODEL_TODAY.line = bits.length ? bits.join(' · ')
    : live.length ? 'No qualified signals — price or data checks may be incomplete.'
    : 'No games left to price today.';
  const readEl = $('#bb-read');
  if (readEl) readEl.textContent = MODEL_TODAY.line;
}

// Why a board has no plays to show, for Home and both Models boards.
// 'over': nothing is left to price. By evening every game has started and the
// feed has dropped its lines, so "none posted yet" would blame the books.
// 'lines': there are lines, just no qualified signal. 'none': no line anywhere.
// A row carries its line only when the model has a forecast, so the game is
// asked too: a withheld forecast says nothing about the book.
function whyNoPlays(upcoming) {
  const line = (r) => (r.info || normOdds(r.g.odds, r.g.home.name, r.g.away.name, r.g.home.abbr, r.g.away.abbr))?.favName;
  return !upcoming.length ? 'over' : upcoming.some(line) ? 'lines' : 'none';
}

// ===================== Home: 🎲 The Board (v164) ===========================
// The top of the ladder, across every in-season sport — the thing worth
// looking at before the slate. AI Picks is per-sport by design (its chips);
// a board that only showed MLB wouldn't be a board, so this one runs them all
// and sorts purely by gap.
const BOARD_HOME_MAX = 4;          // moneyline cards before the "see all" footer
const BOARD_ATS_MAX = 2;           // spread cards alongside them
const BOARD_TOT_MAX = 2;           // and totals — three markets, all on the board
const BOARD_SPORT_CAP = 24;        // per sport, so a college Saturday can't fan out
async function renderHomeBoard() {
  const box = $('#home-board');
  if (!box) return;
  box.innerHTML = `<h2 class="section-title acc-open">🎲 The Board <span class="season-tag">today</span></h2>
    <div class="empty">Crunching the numbers…</div>`;
  const sports = sortedSports({ teamOnly: true });
  const built = await Promise.allSettled(sports.map(async (s) => {
    const today = ymd(sportsDate());
    // Football is a weekly market. The old recorder displayed the full week
    // but saved only the exact calendar day, so opening on Tuesday did nothing
    // for Sunday's NFL/CFB games. Use the weekly payload for recording and
    // filter it back to today only for Home's visual board.
    const weekly = WEEK_SPORTS.has(s) ? await weekSlate(s, true).catch(() => null) : null;
    const games = weekly ? weekly.games.filter((g) => slateDateFor(g) === today)
      : await getGames(s, today, { fresh: true });
    // Home is the automatic writer: one visit saves every still-pregame game
    // in the current football week, and today's slate for daily sports. The
    // uncapped list is recorded; BOARD_SPORT_CAP trims only what is displayed.
    recordSlate(s, weekly?.games || games);
    return buildBoard(s, games.slice(0, BOARD_SPORT_CAP), { wait: SHARP_WAIT.board });
  }));
  const rows = [];
  built.forEach((b) => { if (b.status === 'fulfilled') rows.push(...b.value.rows); });
  // Hand the day's read to the rail and the bottom bar before anything is
  // filtered for display — they speak for the whole slate, not the top of it.
  noteModelToday(rows);
  paintBotBar(rows);
  renderLiveRail().catch(() => {});
  // Finals are done — their numbers belong in the modal, not on a board of
  // things to look at.
  const live = rows.filter((r) => AI_MATH.pregame(r.g));
  // 🚨 Red alerts sort ABOVE everything, whatever their gap — that's the
  // owner's rule, and it's why they sort by tier first rather than by gap.
  const plays = live.filter((r) => ['alert', 'best', 'edge'].includes(shownTier(r)))
    .sort((a, b) => (b.tier === 'alert' ? 1 : 0) - (a.tier === 'alert' ? 1 : 0)
      || (b.gap ?? -1) - (a.gap ?? -1) || (b.p?.conf || 0) - (a.p?.conf || 0));
  // Football is a spread market first, so ATS calls sit on the board beside
  // the moneyline plays rather than being buried a tab away.
  const spreads = live.filter((r) => r.ats).sort((a, b) => Math.abs(b.ats.edge) - Math.abs(a.ats.edge));
  // Best-bet totals first, then by how far the projection sits from the line.
  const totals = live.filter((r) => r.tot && !r.tot.researchOnly).sort((a, b) =>
    (b.tot.tier === 'best' ? 1 : 0) - (a.tot.tier === 'best' ? 1 : 0)
    || Math.abs(b.tot.diff) - Math.abs(a.tot.diff));
  const leans = live.filter((r) => shownTier(r) === 'lean').length;
  const watchOnly = live.filter((r) => r.p && !shownTier(r) && !r.ats && (!r.tot || r.tot.researchOnly)).length;

  box.innerHTML = '';
  const head = el('div', 'brd-head');
  head.innerHTML = `<h2 class="section-title acc-open" style="margin-bottom:0">🎲 The Board <span class="season-tag">today</span></h2>`;
  box.appendChild(head);
  if (!plays.length && !spreads.length && !totals.length) {
    box.appendChild(el('div', 'ai-note', {
      over: '📭 Nothing on the board — no games left to price today.',
      lines: 'No qualified signals today. Prices, data checks or signal thresholds may be incomplete; see every forecast on 🤖 AI Picks.',
      none: '📭 No betting lines posted yet — the board fills in once the books hang numbers.',
    }[whyNoPlays(live)]));
    return;
  }
  box.appendChild(el('div', 'brd-note', boardNote()));
  // v187: ONE card per game. Every card now names all three markets, so a
  // game with an edge on the moneyline AND a spread play used to appear
  // twice — the same two-near-identical-lists problem v176 took off the
  // NFL/CFB slates. The order is unchanged (tier, then gap), and a game that
  // reaches the board only on its spread or its total still reaches it.
  const seen = new Set();
  const shownRows = [];
  const take = (list, max) => {
    let n = 0;
    for (const r of list) {
      if (n >= max) break;
      const k = r.g.id || `${r.sport}:${r.g.away.name}@${r.g.home.name}`;
      n++;
      if (seen.has(k)) continue;
      seen.add(k);
      shownRows.push(r);
    }
  };
  take(plays, BOARD_HOME_MAX);
  take(spreads, BOARD_ATS_MAX);
  take(totals, BOARD_TOT_MAX);
  shownRows.forEach((r) => box.appendChild(boardCard(r, { compact: true })));
  const hidden = Math.max(0, plays.length - BOARD_HOME_MAX)
    + Math.max(0, spreads.length - BOARD_ATS_MAX) + Math.max(0, totals.length - BOARD_TOT_MAX);
  const bits = [];
  if (hidden) bits.push(`${hidden} more play${hidden === 1 ? '' : 's'}`);
  if (leans) bits.push(`👀 ${leans} lean${leans === 1 ? '' : 's'}`);
  if (watchOnly) bits.push(`${watchOnly} watch-only game${watchOnly === 1 ? '' : 's'} — see prices & data checks`);
  const more = el('button', 'brd-more',
    `${bits.join(' · ') || 'Model record, calibration and the full ladder'}<b>See all on 🤖 AI Picks →</b>`);
  more.type = 'button';
  more.onclick = () => {
    // The Board spans every league, so it hands over to the Overview board —
    // landing on one league's ladder would hide most of what was just shown.
    state.aiSub = 'board';           // Overview is renderPredictions' own landing
    showTab('predictions');
  };
  box.appendChild(more);
}

// 🚦 v199 built self-routing here: the tab used to open on the first in-season
// sport in BASE_ORDER and then say "No games today for this sport", so it swept
// the slates and picked a league that actually had games.
//
// ⚠️ SUPERSEDED in v215 — the tab opens on 🌐 Overview instead, which answers
// the same problem better: it prices every in-season league at once rather than
// guessing which one the owner meant. `aiSweep` below is what survives (the
// counts still have two readers), and the constants here still serve the
// on-tap 📅 "Last {league} slate" button in a league's empty state.
const AI_LOOKBACK_DAYS = 7;
const aiDayBack = (n) => { const d = sportsDate(); d.setDate(d.getDate() - n); return ymd(d); };
const aiDateLabel = (s) => new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8))
  .toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

// One day's slate size per sport. `open` = games not yet final, i.e. games the
// model can still be judged on going forward.
async function aiSlateCounts(sports, dateStr) {
  // 🗓️ v214 — for NFL and CFB, "does this league have games" is a WEEK
  // question: counting a Tuesday would report the NFL as empty for most of the
  // week, and the Overview strip reads these counts. Past dates still use the
  // day query — a look-back is about one slate.
  const isToday = dateStr === ymd(sportsDate());
  const lists = await Promise.all(sports.map((s) =>
    (isToday && WEEK_SPORTS.has(s) ? weekSlate(s).then((w) => w.games) : getGames(s, dateStr)).catch(() => [])));
  return sports.map((sport, i) => {
    const playable = lists[i].filter((g) => g.id && g.seasonType !== 1);
    return { sport, n: playable.length, open: playable.filter((g) => gameState(g) !== 'final').length };
  });
}

// 🌐 v215 — the tab OPENS ON OVERVIEW, every time. The owner: "Have ai picks
// open to overview everytime from now on not the live games like before."
//
// So this no longer PICKS a league — it only sweeps the slates, because the
// counts still have two readers: the Overview per-league strip, and the
// empty-state jump chips inside a league. The v199 routing it replaces existed
// to stop the tab landing on "No games today for this sport"; 🌐 Overview
// answers that better, because it prices every in-season league at once
// instead of guessing which one the owner wanted.
//
// ⚠️ The day-by-day LOOKBACK went with it, deliberately. It only ever ran when
// nothing was on anywhere, and it cost up to 7 scoreboard reads per league on
// exactly the days the app has least to say. The 📅 "Last {league} slate"
// button in a league's empty state still does it, on tap — which is where
// v199 already put the expensive version.
async function aiSweep() {
  const sports = sortedSports({ teamOnly: true });
  state.aiSlates = await aiSlateCounts(sports, ymd(sportsDate()));
}

// The most recent day this ONE league played, for the "show the last slate"
// button in the empty state. Run on tap rather than on render — it is up to
// AI_LOOKBACK_DAYS scoreboard reads and most visits never need it.
async function aiRecentFor(sport) {
  for (let back = 1; back <= AI_LOOKBACK_DAYS; back++) {
    const d = aiDayBack(back);
    const games = await getGames(sport, d).catch(() => []);
    if (games.some((g) => g.id && g.seasonType !== 1)) return d;
  }
  return null;
}

// ===================== AI Picks: the ladder + the history ==================
// ================= AI Picks: the two-level shell (v213) ====================
// The tab used to be ONE column that answered three different questions —
// what does the model say today, how has it done, and what is it actually
// computing — with the second buried under the whole ladder and behind a
// collapsed button, and the third answered nowhere. Worse, the sport chip only
// ever changed the LADDER: every record, chart and instrument on the tab was
// all-sport, so "how is the MLB model calibrated" had no answer anywhere.
//
// Now: level 1 picks the league (or 🌐 Overview = everything), level 2 picks
// the question. Nothing was dropped — every element of the old tab is on one
// of the model sub-tabs, and the Board sub-tab is the old ladder untouched.
const AI_SUBS = [['board', 'Forecasts'], ['props', 'Player props'], ['record', 'Performance'], ['trends', 'Trends'], ['recent', 'Game history'], ['model', 'Model info'], ['backtest', 'Calibration']];
const AI_BLURB = {
  board: 'Start with the market, compare the numbers, then check the data. Larger gaps are not guarantees.',
  record: '',
  trends: '',
  recent: '',
  backtest: 'Does a 60% prediction win about 60% of the time? Compare saved predictions with their results.',
  model: 'Inputs, formulas, limitations and validation — the detail behind every forecast.',
};
function aiGuideHTML(sub, sport) {
  if (sub !== 'board') return '';
  const cloud = globalThis.SportsHubCloudAI?.cached?.();
  const run = cloud?.run;
  const cloudLine = run
    ? `☁️ Automatic capture ${run.status === 'ok' ? 'is healthy' : `last reported ${run.status}`} · last run ${timeAgo(Date.parse(run.finished_at || run.started_at))}. You do not need to open the app to save future picks.`
    : '☁️ Automatic cloud capture is starting. The page still keeps its device history while the first scheduled run arrives.';
  return `<details class="desk-model-guide"><summary>How to read this board <span>Markets, evidence &amp; saved forecasts</span></summary><div class="ai-guide-card"><div class="ai-guide-top"><span class="ai-eyebrow">READ THE PICK, NOT JUST THE COLOR</span><span>${sport === 'all' ? 'All leagues' : esc(LEAGUES[sport]?.label || sport)} · ${APP_VERSION}</span></div>
    <div class="ai-note">${esc(cloudLine)}</div>
    <div class="ai-guide-steps"><div><b>1 · Choose the market</b><p>Winner, cover and total are three different predictions.</p></div><div><b>2 · Compare model & book</b><p>A gap is a disagreement. It does not prove an advantage.</p></div><div><b>3 · Check the evidence</b><p>Missing data means watch only. Review results before trusting a signal.</p></div></div>
    <details><summary>Quick glossary & what gets saved</summary><div class="ai-glossary"><p><b>Moneyline:</b> pick the winner. 60% means about 6 wins in 10 similar games if calibrated, not certainty.</p><p><b>Spread:</b> the handicap. +7.5 can cover even in a loss by 7; −7.5 needs a win by 8 or more.</p><p><b>Total:</b> combined score. OVER 8.5 needs 9+ runs; UNDER needs 8 or fewer. Football totals show the model’s projection and the line, with no over or under.</p><p><b>pp vs points:</b> 60% vs 55% is +5 percentage points. A projected margin of 7 vs a line of 3 is 4 scoring points.</p><p><b>Tracking:</b> first pregame forecasts are frozen with version, timestamp and inputs. Missing prices may be filled before kickoff only at the same saved line and provider. The scheduled collector runs even when the app is closed; official performance uses cloud history; device-only history is retained separately.</p><p><b>Experimental signals:</b> moneyline tiers require a positive model return at a real quote and two-sided market odds. Spread/total signals use projection thresholds. Their experimental probabilities are tracked separately and do not change signal ranking. No market has proven profit.</p></div></details></div></details>`;
}
// Display the same frozen coefficients used by the live football engine.
function nflModelWeightsHTML() {
  const models = globalThis.SportsHubNFLFootballConfig?.models;
  if (!models) return '<p class="ai-note">Model weights are unavailable. Reload to load the model configuration.</p>';
  const labels = {
    home: ['Home field', '1 at a home venue; 0 at a neutral site'],
    passGap: ['Passing matchup gap', 'Home minus away passing efficiency, adjusted for the opposing defense'],
    rushGap: ['Rushing matchup gap', 'Home minus away rushing efficiency, adjusted for the opposing defense'],
    passSum: ['Combined passing matchup', 'Sum of both teams’ defense-adjusted passing efficiency'],
    rushSum: ['Combined rushing matchup', 'Sum of both teams’ defense-adjusted rushing efficiency'],
    restGap: ['Rest advantage', 'Home minus away rest days; each team is bounded to 3–14 days'],
    qbGap: ['QB change gap', 'Home minus away QB efficiency change from each team’s historical QB baseline'],
    qbSum: ['Combined QB change', 'Sum of both QB efficiency changes from their team baselines'],
    accuracyGap: ['QB accuracy gap', 'Home minus away QB completion percentage over expectation'],
    accuracySum: ['Combined QB accuracy', 'Sum of both QBs’ completion percentage over expectation'],
    sackGap: ['Sack matchup gap', 'Home minus away expected sack rate, blending protection and opposing defense'],
    sackSum: ['Combined sack matchup', 'Sum of both expected sack rates'],
    successGap: ['Success rate gap', 'Home minus away offensive success rate'],
    successSum: ['Combined success rate', 'Sum of both offensive success rates'],
    pace: ['Game pace', 'Average of both teams’ estimated drives per game'],
    explosiveGap: ['Explosive-play gap', 'Home minus away explosive-play rate'],
    explosiveSum: ['Combined explosive plays', 'Sum of both teams’ explosive-play rates'],
  };
  const number = value => `${value > 0 ? '+' : ''}${value.toFixed(4).replace(/\.?0+$/, '')}`;
  return `<section class="nfl-model-weights"><h3>How it picks · actual weights</h3><p>Each weight multiplies its factor. These are coefficients, not percentages of importance: factors use different units. Values below are rounded to four decimals; calculations use full precision.</p>${[
    ['moneyline', 'Winner · win probability', 'Weights add to a home-win log-odds score, converted to probability and bounded to 2–98%.'],
    ['margin', 'Spread · projected margin', 'Weights add to the projected home scoring margin in points. Positive means home leads; the saved spread determines the cover pick.'],
    ['total', 'Total · combined points', 'Weights add to projected combined points. Shown beside the line as a projection, not a pick.'],
  ].map(([key,title,description],index) => {
    const model = models[key];
    return `<details class="nfl-weight-market"${index === 0 ? ' open' : ''}><summary>${title}</summary><p>${description}</p><div class="mc-fac">${[['Baseline',model.intercept,'Starting value before the weighted factors are added'],...model.features.map((key,i) => [labels[key]?.[0] || key,model.coefficients[i],labels[key]?.[1] || key])].map(([label,value,description]) => `<div class="mc-f"><span class="mc-fw">${number(value)}</span><span class="mc-fl">${esc(label)}</span><span class="mc-fd">${esc(description)}</span></div>`).join('')}</div></details>`;
  }).join('')}<p>Formula: baseline + sum of (weight × factor). A negative coefficient reduces that output when its factor increases, holding other factors fixed.</p></section>`;
}
function forecastEvaluationHTML(records, pending) {
  const forecasts = [...records, ...pending].filter(r => !r.a && !r.t);
  const markets = [['moneyline','Winner'],['spread','Spread'],['total','Total']];
  return `<div class="ai-guide-top"><b>All pregame forecasts</b><span>Model evaluation</span></div><p>Every available saved pregame forecast. Spread and total results use the original saved line.</p><div class="ai-evidence-grid">${markets.map(([market,label]) => {
    const rows = forecasts.map(r => AI_MATH.forecastGrade(r, market, modelVersionFor));
    const graded = rows.filter(r => r.result), w = graded.filter(r => r.result === 'win').length, l = graded.filter(r => r.result === 'loss').length, pushes = graded.length-w-l;
    const errors = rows.map(r => r.error).filter(Number.isFinite);
    const waiting = rows.filter(r => r.status === 'Awaiting result').length;
    const gaps = rows.filter(r => r.status.startsWith('Missing')).length;
    return `<div class="desk-evidence-market"><div class="desk-evidence-heading"><b>${label}</b><span>${graded.length} graded</span></div><strong>${graded.length ? `${w}W · ${l}L${pushes ? ` · ${pushes}P` : ''}` : 'Collecting'}</strong><p>${w+l ? `${(100*w/(w+l)).toFixed(1)}% hit rate · ` : ''}${waiting} awaiting result${gaps ? ` · ${gaps} missing evidence` : ''}${errors.length ? `<br>Mean absolute error ${(errors.reduce((sum,x)=>sum+Math.abs(x),0)/errors.length).toFixed(1)} · ${errors.length} forecasts` : ''}${rows.some(r=>r.status==='No directional edge') ? '<br>Exact-line forecasts have no side to grade.' : ''}</p></div>`;
  }).join('')}</div>`;
}
function evaluationHTML(sport, forecastsOnly = false) {
  const all = Object.values(globalThis.SportsHubCloudAI?.maps()?.tally || {}).filter((r) => !sport || sport === 'all' || r.s === sport);
  const upcoming = Object.values(globalThis.SportsHubCloudAI?.maps()?.pending || {}).filter(r => !sport || sport === 'all' || r.sport === sport);
  if (forecastsOnly) return `<section class="ai-evidence"><div class="ai-guide-top"><b>Model record</b><span>${esc(modelVersionFor(sport))}</span></div>${forecastEvaluationHTML(all, upcoming)}</section>`;
  const markets = [['moneyline', 'Winner', (r) => !r.a && !r.t], ['spread', 'Spread', (r) => !!r.a], ['total', 'Total', (r) => !!r.t]];
  const oldNFL = (!sport || sport === 'all' || sport === 'nfl') ? Object.values(globalThis.SportsHubCloudAI?.maps(true)?.tally || {}).filter(r => r.s === 'nfl' && r.q?.v === 'v239') : [];
  const archive = oldNFL.length ? `<details class="desk-history-details"><summary>Previous NFL model · v239</summary><p>Preserved results from the former official model. These do not count toward the new football engine.</p>${markets.map(([,title,filter])=>{const e=AI_MATH.evaluate(oldNFL.filter(filter),'v239');return `<p><b>${title}:</b> ${e.w}W · ${e.l}L · ${e.pushes}P (${e.n} settled)</p>`;}).join('')}<details><summary>Saved previous-model results</summary>${oldNFL.map(r=>`<p>${esc(r.m)} · ${esc(r.p)} · ${r.pu?'Push':r.c?'Win':'Loss'}</p>`).join('')}</details></details>` : '';
  return `<section class="ai-evidence"><div class="ai-guide-top"><b>Official model record</b><span>${sport && sport !== 'all' ? modelVersionFor(sport) : 'Current version for each league'}</span></div>${forecastEvaluationHTML(all, upcoming)}<div class="ai-guide-top"><b>Qualifying bets</b><span>Separate paper ROI</span></div><p>Only saved betting signals count below. Watch-only forecasts, CBB research forecasts and CFB research totals are excluded.</p><div class="ai-evidence-grid">${markets.map(([key, title, filter]) => {
    const e = AI_MATH.evaluate(all.filter(filter).filter(AI_MATH.qualifyingBet), modelVersionFor);
    const decided = e.w + e.l;
    const pending = upcoming.filter(filter).filter(AI_MATH.qualifyingBet).filter(r => r.q?.v === modelVersionFor(r.sport)), pricedPending = pending.filter(r => AI_MATH.american(r.q?.price) != null);
    const pendingProbs = pending.map(r => AI_MATH.number(r.q?.prob)).filter(p => p != null && p >= 0 && p <= 1);
    const upcomingProbability = pendingProbs.length ? pendingProbs.reduce((a,b) => a+b,0) / pendingProbs.length : null;
    const notStarted = pending.filter(r => Date.parse(r.q?.start) > Date.now()).length;
    return `<div class="desk-evidence-market"><div class="desk-evidence-heading"><b>${title}</b><span>${e.n} settled</span></div><strong>${e.n ? `${e.w}W · ${e.l}L${e.pushes ? ` · ${e.pushes}P` : ''}` : 'Collecting'}</strong><div class="ai-result-track" role="img" aria-label="${e.w} wins, ${e.l} losses, ${e.pushes} pushes"><i style="width:${decided ? e.w / decided * 100 : 0}%"></i></div><div class="desk-return"><b>${e.priced ? `${e.roi>=0?'+':''}${(e.roi*100).toFixed(1)}%` : '—'}</b><span>${e.priced?'paper ROI':'ROI awaiting prices'}</span></div><p>${e.priced}/${e.n} results with saved odds${e.priced ? ` · ${e.units >= 0 ? '+' : ''}${e.units.toFixed(2)} units` : ''}<br>${decided ? (e.w / decided * 100).toFixed(1) + '% hit rate' : 'Awaiting results'} · ${notStarted} upcoming · ${pending.length-notStarted} awaiting grading</p><details class="desk-probability-details"><summary>Probability &amp; evidence</summary><p>${e.probabilityN ? `Avg model probability ${(e.meanProbability * 100).toFixed(1)}% · ${e.probabilityN} forecasts${key !== 'moneyline' ? ' · experimental, excluding pushes' : ''}` : key === 'moneyline' ? 'Model probability not saved for this sample' : 'New model probabilities awaiting settled results'}<br>${e.priced ? `Avg odds-implied probability ${(e.meanImplied * 100).toFixed(1)}% (includes vig)` : 'Odds-implied probability awaiting saved odds'}${e.probabilityN ? `<br><small>Brier ${e.brier.toFixed(3)} · log loss ${e.logLoss.toFixed(3)}</small>` : ''}<br>${pending.length} pending · ${pricedPending.length} with odds${upcomingProbability != null ? `<br>Avg pending model probability ${(upcomingProbability * 100).toFixed(1)}% · ${pendingProbs.length} forecasts${key !== 'moneyline' ? ' · experimental, excluding pushes' : ''}` : ''}<br>${e.legacy} older/unverified excluded</p></details></div>`;
  }).join('')}</div><p class="desk-evidence-caption">Paper ROI risks one unit at each saved quote; unpriced results stay outside ROI. NFL uses the live football engine. Football totals now show a projection, not a pick; past results stay in this record.</p><details class="desk-probability-details"><summary>How to read these results</summary><p>Official cloud record across devices. Picks and results save automatically—even with the app closed. No manual logging. Device-only history stays separate.</p><p>Spread/total percentages are experimental estimates, excluding pushes. Validation is still limited. NFL spread/total probabilities await calibration for the new engine; older-model error fits are not reused. Hit rate is past results, not a future probability. Model and odds-implied probabilities are different. Pushes return the stake. No assumed −110 prices. Markets on the same game are correlated. Older unpriced results remain in the record but are excluded from ROI. Closing-line value needs closing quotes.</p></details>${archive}</section>`;
}
// Bumped on every view paint so an async fill (the CFB rating probe) that
// lands after the user has moved on can't paint over the new view.
let aiViewToken = 0;

function setAiSport(s) {
  // A chip tap is a decision, and nothing overrides it while you are on the
  // tab — the Overview reset happens on ENTRY (renderPredictions), not here.
  state.aiSport = s; state.aiDate = null;
  buildAiChips(); paintAiView(); globalThis.SportsHubDesk?.syncAI();
}
function setAiSub(t) { state.aiSub = t; buildAiSubs(); paintAiView(); globalThis.SportsHubDesk?.syncAI(); }

function buildAiChips() {
  const box = $('#ai-sport');
  if (!box) return;
  const cur = state.aiSport;
  box.innerHTML = '';
  const add = (key, label) => {
    const c = el('button', 'chip' + (key === cur ? ' active' : ''), label);
    c.type = 'button';
    c.setAttribute('aria-pressed', String(key === cur));
    c.onclick = () => setAiSport(key);
    box.appendChild(c);
  };
  add('all', 'All');
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Model league');
  sortedSports({ teamOnly: true }).forEach((s) => add(s, LEAGUES[s].label));
}
function buildAiSubs() {
  const box = $('#ai-sub');
  if (!box) return;
  const cur = state.aiSub || 'board';
  box.innerHTML = AI_SUBS.filter(([k]) => state.aiSport !== 'cbb' || k !== 'props').map(([k, l]) =>
    `<button type="button" role="tab" class="${k === cur ? 'on' : ''}" aria-selected="${k === cur}" data-sub="${k}">${l}</button>`).join('');
  if (!box.dataset.wired) {
    box.dataset.wired = '1';
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-sub]');
      if (b && b.dataset.sub !== (state.aiSub || 'board')) setAiSub(b.dataset.sub);
    });
  }
}

// The header line: the record for whatever scope is on screen, so it can never
// claim an all-sport number while a single league is being read.
function renderAiTally(sport, todayTxt) {
  const rows = Object.values(globalThis.SportsHubCloudAI?.maps()?.tally || {}).filter(r => !sport || r.s === sport);
  const parts = [['Winner', r => !r.a && !r.t], ['Spread', r => !!r.a], ['Total', r => !!r.t]].map(([name, filter]) => {
    const e = AI_MATH.evaluate(rows.filter(filter), modelVersionFor);
    return e.n ? `${name} ${e.w}–${e.l}${e.pushes ? `–${e.pushes}P` : ''}` : null;
  }).filter(Boolean);
  // The weekly device tally may contain the previous NFL engine's Thursday
  // result. It must not be presented as this newly promoted model's record.
  if (todayTxt && sport !== 'nfl') parts.push(todayTxt);
  const box = $('#ai-score');
  if (box) box.textContent = parts.length ? `Saved forecast record · ${parts.join(' · ')}` : sport === 'nfl' ? 'Live NFL football model · results collecting' : 'Official results are collecting';
}

// Paint whichever view is selected. Record / Backtest / Model read ONLY
// localStorage — no network, no model run — so they must never show the
// "crunching" state and must switch instantly.
async function paintAiView() {
  const container = $('#ai-picks');
  if (!container) return;
  if (container.dataset) delete container.dataset.propToken;
  const tok = ++aiViewToken;
  const sport = state.aiSport, sub = state.aiSub || 'board';
  const all = sport === 'all';
  const guide = $('#ai-guide');
  if (guide) guide.innerHTML = sub === 'board' ? `<details class="desk-board-details"><summary>Board details <span>Guide · research · tracking</span></summary><div id="desk-model-notes"><p class="ai-why">${esc(AI_BLURB.board)}</p>${aiGuideHTML(sub, sport)}</div></details>` : '';
  const blurb = $('#ai-blurb');
  if (blurb) { blurb.textContent = AI_BLURB[sub] || ''; blurb.hidden = !AI_BLURB[sub] || sub === 'board'; }
  const head = $('#ai-head');
  if (head) {
    const scope = all ? '🌐 Everything' : `${LEAGUES[sport]?.emoji || ''} ${LEAGUES[sport]?.label || sport}`;
    // 🗓️ v214 — football is weekly, so its board says so. paintSportBoard
    // replaces "This week" with the real week number once the payload lands.
    const when = sub !== 'board' ? ''
      : state.aiDate && state.aiDate !== ymd(sportsDate()) ? ` — ${aiDateLabel(state.aiDate)}`
      : (!all && WEEK_SPORTS.has(sport)) ? ' — This week'
      : ' — Today';
    head.textContent = `🤖 ${scope}${when}`;
  }
  if (sub === 'board') {
    if(signalsEnabled() && (all || ['nfl','cfb'].includes(sport))) $('#desk-model-notes')?.insertAdjacentHTML('beforeend',researchLinksHTML(sport));
    renderAiTally(all ? null : sport, '');
    // Do not leave the previous league's cards under the newly selected heading.
    container.innerHTML = `<div class="empty" role="status">Loading ${all ? 'all-sport' : esc(LEAGUES[sport]?.label || sport)} forecasts…</div>`;
    return all ? paintOverviewBoard(tok) : paintSportBoard(tok);
  }
  if (sub === 'props' && sport === 'cbb') { container.innerHTML='<p>College basketball tracks game forecasts. Choose Forecasts or Performance above.</p>'; return; }
  if (sub === 'props') {
    $('#ai-score').textContent='Player props · saved lines and automatic results';
    return globalThis.SportsHubProps.panel(container,sport);
  }
  const s = all ? null : sport;
  const det = tallyDetails(s), pend = pendingSummary(s);
  renderAiTally(s, '');
  container.innerHTML = '';
  container.appendChild(
    sub === 'record' ? recordPanel(det, pend, s)
    : ['trends','recent'].includes(sub) ? globalThis.SportsHubPerformanceUI.panel({sport,view:sub,versionFor:modelVersionFor,cache:globalThis.SportsHubCloudAI?.cached()})
    : sub === 'backtest' ? backtestPanel(det, s)
    : modelPanel(s));
  if (sub === 'record' && (all || ['nfl','cfb'].includes(sport))) container.insertAdjacentHTML('beforeend', '<div class="desk-record-research"><b>Want to test a different model?</b><span>Matched current vs challenger results live in Research.</span><button type="button" class="desk-link" data-desk-route="research">Compare models →</button></div>');
  if (sport !== 'cbb' && ['record','recent','model'].includes(sub)) container.insertAdjacentHTML('beforeend', `<div class="desk-record-research"><b>Player prop model</b><span>Saved player projections, original prop lines and a separate results record.</span><button type="button" class="desk-link" data-desk-route="models/${sport}/props">Player props & results →</button></div>`);
  if (signalsEnabled() && (all || ['nfl','cfb'].includes(sport))) {
    if (sub === 'record') {
      container.insertAdjacentHTML('beforeend', researchLinksHTML(sport));
    } else if (sub === 'model') container.insertAdjacentHTML('beforeend', globalThis.SportsHubSignalsUI.methodologyHTML());
  }
  applySections('predictions');
  injectJumpNav('predictions');
}

async function renderPredictions() {
  const container = $('#ai-picks');
  container.innerHTML = '<div class="empty">Crunching the numbers…</div>';
  // Clearing the board cache is safe on ANY run of this function: entering the
  // tab should be fresh, and a stale-cache repaint should pick up the new data.
  // Switching sub-tabs does not come through here, so it still costs no fetch
  // and no model run. ⚠️ The Overview reset is NOT here — it hangs off
  // TAB_ENTER, by showTab, because this function also runs on that repaint.
  state.aiBoard = null;
  if (state.aiSport !== 'all' && !LEAGUES[state.aiSport]) state.aiSport = FEATURED.sport;
  // Chips BEFORE the sweep. Until v215 the sweep chose the landing league, so
  // the chips could not be drawn until it resolved; it chooses nothing now, and
  // on a slow network that await left the tab with no controls at all for over
  // a second. Drawing them first makes the tab interactive immediately — and a
  // tap during the wait is safe, because paintAiView reads the CURRENT state
  // and its aiViewToken retires whichever paint is no longer wanted.
  buildAiChips();
  buildAiSubs();
  await aiSweep().catch(() => {});
  await paintAiView();
}

// 🌐 Overview board — the day's plays across every in-season league at once.
//
// 🚨 It does NOT record, and that is deliberate: Home's renderHomeBoard already
// logs the full slate through recordSlate at the FULL sharp-money leash, and a
// second writer running at the board's short leash would re-create the exact
// v200 bug — picks written blind, then frozen by first-write-wins. So this view
// prices and renders; it never calls commitRow or recordSlate.
async function paintOverviewBoard(tok) {
  const container = $('#ai-picks');
  const sports = sortedSports({ teamOnly: true });
  const dateStr = ymd(sportsDate());
  const key = `all|${dateStr}`;
  let cached = state.aiBoard?.key === key ? state.aiBoard.data : null;
  if (!cached) {
    const built = await Promise.allSettled(sports.map(async (s) => {
      const games = await getGames(s, dateStr).catch(() => []);
      const playable = games.filter((g) => g.id && g.seasonType !== 1);
      const b = await buildBoard(s, playable.slice(0, BOARD_SPORT_CAP), { wait: SHARP_WAIT.board });
      return { sport: s, n: playable.length, rows: b.rows };
    }));
    cached = built.filter((b) => b.status === 'fulfilled').map((b) => b.value);
    state.aiBoard = { key, data: cached };
  }
  if (tok !== aiViewToken) return;                       // view changed under us
  const rows = cached.flatMap((c) => c.rows);
  const live = rows.filter((r) => AI_MATH.pregame(r.g));
  const byTier = (t) => live.filter((r) => shownTier(r) === t)
    .sort((a, b) => (b.gap ?? -1) - (a.gap ?? -1) || (b.p?.conf || 0) - (a.p?.conf || 0));
  const alerts = byTier('alert'), best = byTier('best'), edges = byTier('edge'), leans = byTier('lean');
  const ats = live.filter((r) => r.ats).sort((a, b) => Math.abs(b.ats.edge) - Math.abs(a.ats.edge));
  const tots = live.filter((r) => r.tot && !r.tot.researchOnly).sort((a, b) =>
    (b.tot.tier === 'best' ? 1 : 0) - (a.tot.tier === 'best' ? 1 : 0) || Math.abs(b.tot.diff) - Math.abs(a.tot.diff));
  const passes = live.filter((r) => r.p && r.info?.favName && !shownTier(r)).length;

  container.innerHTML = '';
  const notes = $('#desk-model-notes') || container;
  for (const league of ['cfb','nfl']) globalThis.SportsHubFootballDevelopment?.mountSummary(notes, league);
  // 🗓️ v214 — the Overview board itself stays DAILY: it is the cross-sport
  // read for today, and pricing a whole football week here would flood it and
  // cost 40 model runs on a view that records nothing. But a league with no
  // game today can still have a week's slate one tap away, so the per-league
  // strip counts the WEEK for NFL and CFB (state.aiSlates already does), and
  // a league is listed if it has games in EITHER window. Otherwise a Tuesday
  // shows "no games anywhere" while the NFL has sixteen — the v199 dead end.
  const slateN = (sp) => (state.aiSlates || []).find((c) => c.sport === sp)?.n || 0;
  const listed = cached.filter((c) => c.n || slateN(c.sport));
  const played = cached.filter((c) => c.n);
  if (!listed.length) {
    container.appendChild(el('div', 'ai-note', '📭 No games on anywhere today. Tap a league above to read its record, or 🧠 How it works to see what each one is computing.'));
    container.appendChild(historyLinks(null));
    applySections('predictions'); injectJumpNav('predictions');
    return;
  }
  if (!played.length) {
    container.appendChild(el('div', 'ai-note', `📭 Nothing on today. ${listed.filter((c) => WEEK_SPORTS.has(c.sport) && slateN(c.sport)).map((c) => `${lgLabel(c.sport)} has ${slateN(c.sport)} game${slateN(c.sport) === 1 ? '' : 's'} on this week's slate`).join(' · ') || 'Open a league below for its board.'} — tap it below.`));
  }
  notes.appendChild(el('div', 'brd-note', boardNote()));
  // 🚨 ONE card per game, exactly as Home's board does it (v187). Every card
  // names all three markets, so a game with a moneyline tier AND a spread play
  // would otherwise be drawn twice — the two-near-identical-lists problem this
  // app has already fixed twice (v176 on the slates, v187 on Home).
  const seen = new Set();
  const gid = (r) => r.g.id || `${r.sport}:${r.g.away.name}@${r.g.home.name}`;
  const fresh = (list) => list.filter((r) => !seen.has(gid(r)));
  const drawn = (list) => { list.forEach((r) => { seen.add(gid(r)); container.appendChild(boardCard(r, { compact: true })); }); };
  const section = (key2, list) => {
    if (!list.length) return;
    const m = TIER_META[key2];
    const h = el('div', `lad-sec${key2 === 'alert' ? ' alert acc-open' : key2 === 'best' ? ' hot acc-open' : ''}`);
    h.innerHTML = `${m.head} <span class="n">${m.note}</span> <span class="n">${list.length}</span>`;
    container.appendChild(h);
    drawn(list);
  };
  if (alerts.length || best.length || edges.length) {
    section('alert', alerts); section('best', best); section('edge', edges);
  } else {
    container.appendChild(el('div', 'ai-note', {
      over: '📭 No games left to price today. Tap a league below for its games and record.',
      lines: 'No qualified moneyline signals. Check each league for price comparisons, data cautions, spread/total reads and watch-only games.',
      none: '📭 No betting lines posted yet — edges appear once the books hang numbers.',
    }[whyNoPlays(live)]));
  }
  // Only games not already drawn above — a spread play on a game that is
  // already a Red Alert is on that card, in its own SPREAD row.
  const atsNew = fresh(ats).slice(0, BOARD_ATS_MAX);
  if (atsNew.length) {
    container.appendChild(el('div', 'lad-sec', `📐 Against the spread <span class="n">every league</span> <span class="n">${ats.length}</span>`));
    drawn(atsNew);
  }
  const totNew = fresh(tots).slice(0, BOARD_TOT_MAX);
  if (totNew.length) {
    container.appendChild(el('div', 'lad-sec', `🎯 Totals <span class="n">every league</span> <span class="n">${tots.length}</span>`));
    drawn(totNew);
  }
  // Per-league strip: the counts, and one tap into that league's own board.
  container.appendChild(el('div', 'lad-sec', `🏟️ By league <span class="n">today</span> <span class="n">${listed.length}</span>`));
  const strip = el('div', 'ai-lgstrip');
  strip.innerHTML = listed.map((c) => {
    const plays = c.rows.filter((r) => gameState(r.g) !== 'final' && ['alert', 'best', 'edge'].includes(shownTier(r))).length;
    const mkts = c.rows.filter((r) => gameState(r.g) !== 'final' && (r.ats || (r.tot && !r.tot.researchOnly))).length;
    return `<button type="button" class="ai-lgrow" data-league="${c.sport}">
      <span class="lgn">${lgLabel(c.sport)}</span>
      <span class="lgd">${WEEK_SPORTS.has(c.sport) ? `${slateN(c.sport)} game${slateN(c.sport) === 1 ? '' : 's'} this week` : `${c.n} game${c.n === 1 ? '' : 's'} today`}${plays ? ` · ${plays} play${plays === 1 ? '' : 's'}` : ''}${mkts ? ` · ${mkts} number market${mkts === 1 ? '' : 's'}` : ''}</span>
      <span class="lgc">›</span></button>`;
  }).join('');
  strip.addEventListener('click', (e) => {
    const b = e.target.closest('.ai-lgrow');
    if (b?.dataset.league) setAiSport(b.dataset.league);
  });
  container.appendChild(strip);
  if (leans.length || passes) {
    container.appendChild(el('div', 'ai-why', `Also today: ${[leans.length ? `👀 ${leans.length} lean${leans.length === 1 ? '' : 's'} under the ${EDGE_BAR.edge}-point bar` : '', passes ? `${passes} game${passes === 1 ? '' : 's'} without a qualified moneyline signal` : ''].filter(Boolean).join(' · ')}. Open a league for all reads and data cautions.`));
  }
  container.appendChild(el('div', 'ai-why', '🌐 This view prices every league but records nothing — the day\'s picks are logged from Home and from each league\'s own board, at the full sharp-money wait.'));
  container.appendChild(historyLinks(null));
  applySections('predictions');
  injectJumpNav('predictions');
}

// 📋 One league's board — the conviction ladder, unchanged. This is the ONLY
// view that records picks.
async function paintSportBoard(tok) {
  const container = $('#ai-picks');
  const sport = state.aiSport;

  const today = ymd(sportsDate());
  const dateStr = state.aiDate || today;
  const isToday = dateStr === today;
  // 🗓️ v214 — football is weekly. The board shows the whole week for NFL and
  // CFB; an explicit look-back (state.aiDate) is still ONE day, because that
  // is what "show me the last slate" means.
  const weekMode = WEEK_SPORTS.has(sport) && isToday;

  // Cached per sport+date so flipping to 📈 Results and back costs no fetch and
  // no second model run. renderPredictions clears it, so ENTERING the tab is
  // always fresh; only sub-tab switching reuses it.
  const key = `${sport}|${weekMode ? 'week' : dateStr}`;
  let built = state.aiBoard?.key === key ? state.aiBoard.data : null;
  if (!built) {
    const w = weekMode ? await weekSlate(sport).catch(() => null) : null;
    const games = w ? w.games : await getGames(sport, dateStr).catch(() => []);
    built = { games, label: w?.label || null, ...(await buildBoard(sport, games)) };
    state.aiBoard = { key, data: built };
  }
  if (tok != null && tok !== aiViewToken) return;        // view changed under us
  const { games, rows, playable, report, label: weekLabel } = built;
  // The head is set by paintAiView before the fetch, so it can only say
  // "this week"; now that the payload is here, name the week.
  if (weekMode && weekLabel) {
    const h = $('#ai-head');
    if (h) h.textContent = `🤖 ${LEAGUES[sport].emoji} ${LEAGUES[sport].label} — ${weekLabel}`;
  }
  const period = weekMode ? 'this week' : isToday ? 'today' : 'that day';
  const allPreseason = games.length > 0 && !playable.length;
  const renderTally = (todayTxt) => renderAiTally(sport, todayTxt);
  // 🚨 v213 — the five stat tiles moved to the 📈 Results sub-tab. They are
  // RECORD facts and they were sitting on top of the day's plays, pushing the
  // ladder down; the board keeps only what is a board fact, the play count.
  const playsLine = (playCount, playSub) => {
    const d = el('div', `ai-plays${playCount ? ' on' : ''}`);
    d.innerHTML = `<b>${playCount}</b> <span>play${playCount === 1 ? '' : 's'} ${period}</span> <i>${esc(playSub || '')}</i>`;
    return d;
  };
  if (!playable.length) {
    container.innerHTML = '';
    container.appendChild(el('div', 'empty', allPreseason
      ? 'Preseason only today — the model sits these out (backups play; results don\'t predict anything).'
      : `No ${esc(LEAGUES[sport].label)} games ${weekMode ? 'on this week\'s slate' : isToday ? 'today' : `on ${esc(aiDateLabel(dateStr))}`}.`));
    // An empty league is a dead end unless the tab says where the games ARE.
    // These counts come from the same sweep that does the routing, so they are
    // accurate even when the owner has pinned a league by tapping its chip.
    const others = (state.aiSlates || []).filter((c) => c.n && c.sport !== sport);
    const jump = el('div', 'ai-jump');
    if (others.length) {
      jump.innerHTML = others.map((c) =>
        `<button type="button" class="chip" data-jump="${c.sport}">${LEAGUES[c.sport].emoji} ${esc(LEAGUES[c.sport].label)} — ${c.n} game${c.n === 1 ? '' : 's'} ${WEEK_SPORTS.has(c.sport) ? 'this week' : 'today'}</button>`).join('');
    }
    const backBtn = el('button', 'chip', `📅 Last ${esc(LEAGUES[sport].label)} slate`);
    backBtn.addEventListener('click', async () => {
      backBtn.disabled = true; backBtn.textContent = '📅 Looking back…';
      const d = await aiRecentFor(sport).catch(() => null);
      if (!d) { backBtn.textContent = `📅 Nothing in the last ${AI_LOOKBACK_DAYS} days`; return; }
      state.aiDate = d; state.aiBoard = null; paintAiView();
    });
    if (isToday) jump.appendChild(backBtn);
    jump.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-jump]');
      if (b) setAiSport(b.dataset.jump);
    });
    if (jump.children.length) container.appendChild(jump);
    renderTally('');
    // A sport with no slate still has to clear the previous sport's ladder off
    // the jump rail — otherwise the rail lists sections that aren't there.
    applySections('predictions');
    injectJumpNav('predictions');
    return;
  }

  container.innerHTML = '';
  const notes = $('#desk-model-notes') || container;
  if (ATS_SPORTS.has(sport)) globalThis.SportsHubFootballDevelopment?.mount(notes, sport);
  if (['nfl','cfb'].includes(sport)) globalThis.SportsHubFootballDevelopment?.mountSummary(notes, sport);
  let right = 0, graded = 0;
  const upcoming = rows.filter((r) => AI_MATH.pregame(r.g));

  // Grade finals inline and stash everything else for deferred grading. This
  // is the ONLY place picks are recorded — Home renders the same rows but
  // never writes, so a pick can't be stored twice or stored with a different
  // sharp-money state than the one shown here.
  // 🚨 A past slate is READ-ONLY. Every game on it is already final, so freshly
  // predicting one and grading it is look-ahead (the v138 lesson): teamProfile
  // cuts at g.date, but the season-stat feeds it leans on cannot be rewound.
  // The read is still shown — it just never enters the record.
  rows.forEach((r) => {
    // 🚨 In week mode each game commits under ITS OWN slate date, never the
    // week's. gradePending re-fetches getGames(sport, date) to find a game
    // again, so a Thursday game filed under Sunday would never grade and would
    // be purged in silence at the 14-day cutoff — the exact v183 `:s` shape.
    const d = weekMode ? slateDateFor(r.g) : dateStr;
    // v237: every still-pregame game on the CURRENT weekly board is recorded,
    // even when its kickoff is later in the week. That is a timestamped,
    // legitimate pregame forecast and is much better evidence than losing the
    // game because the app was not reopened on Sunday. Finals and live games
    // still cannot enter: commitRow checks state plus the kickoff clock.
    const c = commitRow(r, d, { record: isToday });
    if (c?.graded) { graded++; if (c.hit) right++; }
  });

  // No line ≠ no disagreement: if ESPN sent no odds, say so instead of
  // claiming the model agrees with a book that never posted.
  const why = whyNoPlays(upcoming);
  const byTier = (t) => upcoming.filter((r) => shownTier(r) === t)
    .sort((a, b) => (b.gap ?? -1) - (a.gap ?? -1) || (b.p?.conf || 0) - (a.p?.conf || 0));
  const alerts = byTier('alert'), best = byTier('best'), edges = byTier('edge'), leans = byTier('lean');
  const passes = upcoming.filter((r) => r.p && r.info?.favName && !shownTier(r));
  const gradedEdges = rows.filter((r) => r.isEdge && gameState(r.g) === 'final');
  const upTot = upcoming.filter((r) => r.tot && !r.tot.researchOnly).length;
  const upAts = upcoming.filter((r) => r.ats).length;
  const mlPlays = alerts.length + best.length + edges.length;
  const playCount = mlPlays + upAts + upTot;
  const playBits = [mlPlays ? `${mlPlays} ML` : '',
                    upAts ? `${upAts} ATS` : '', upTot ? `${upTot} O/U` : ''].filter(Boolean).join(' · ');
  container.appendChild(playsLine(playCount,
    playCount ? `${playBits} · experimental signals, not guarantees`
      : { over: 'no games left to price', lines: 'no qualified signals — inspect the reads below', none: 'no lines posted yet' }[why]));
  if (upcoming.length) {
    const pending = getPending(), gradedNow = getTally();
    const cloudPending = globalThis.SportsHubCloudAI?.maps()?.pending || {};
    const logged = upcoming.filter((r) => sport === 'nfl' ? cloudPending[r.g.id]?.q?.v === modelVersionFor('nfl') : pending[r.g.id] || gradedNow[r.g.id]).length;
    notes.appendChild(el('div', 'ai-note',
      `📥 Pregame winner snapshots saved for ${logged} of ${upcoming.length} upcoming game${upcoming.length === 1 ? '' : 's'} ${sport === 'nfl' ? 'by the live-model cloud collector; withheld games stay unrecorded' : 'on this browser'}. Spread and total snapshots save only when their posted line produces a qualifying signal.`));
  }
  // Say which day this is and why, so a slate of finished games can't be
  // mistaken for today's board.
  if (!isToday) {
    container.appendChild(el('div', 'ai-note',
      `🗓️ Nothing on anywhere today — this is the most recent slate, ${esc(aiDateLabel(dateStr))}. These games are final, so it is a look-back read: nothing here is added to the model's record.`));
  }
  // Say plainly whether the sharp-money input was live for this slate — a
  // sleeping backend silently dropping a model factor is exactly the kind of
  // thing that should be visible, not guessed at.
  const sharpRows = rows.filter((r) => r.p?.sharp);
  if (sharpRows.length) {
    const monitor = sport === 'nfl' ? 'tracked (monitor only; not applied) on' : 'folded into';
    notes.appendChild(el('div', 'ai-note',
      `💰 Sharp money ${monitor} ${sharpRows.length} of ${rows.length} pick${rows.length === 1 ? '' : 's'} — DraftKings dollars vs tickets (via VSiN).`));
  } else if (BETTING_SPORTS.has(sport) && !report) {
    notes.appendChild(el('div', 'ai-note',
      '💰 Sharp-money splits unavailable right now (betting backend asleep or down) — these picks are model-only.'));
  }
  renderTally(graded ? `${weekMode ? 'this week' : isToday ? 'today' : aiDateLabel(dateStr)} ${right}-${graded - right}` : '');

  // ---- the ladder ----
  const displayed = new Set();
  const section = (key, list) => {
    if (!list.length) return;
    const m = TIER_META[key];
    // Red Alert and Best Bets are the quick view on this tab, so they stay
    // open by default; the rest of the ladder folds.
    const h = el('div', `lad-sec${key === 'alert' ? ' alert acc-open' : key === 'best' ? ' hot acc-open' : ''}`);
    h.innerHTML = `${m.head} <span class="n">${m.note}</span> <span class="n">${list.length}</span>`;
    container.appendChild(h);
    list.forEach((r) => {
      displayed.add(r.g.id);
      const card = boardCard(r);
      if (r.resultTag) card.insertAdjacentHTML('beforeend', r.resultTag);
      container.appendChild(card);
    });
  };
  if (alerts.length || best.length || edges.length) {
    notes.appendChild(el('div', 'brd-note', boardNote()));
    // 🚨 Red alerts lead the ladder — the owner's rule. They are a strict
    // subset of what used to be 'best', so nothing is lost from that section.
    section('alert', alerts);
    section('best', best);
    section('edge', edges);
  } else if (why === 'lines') {
    container.appendChild(el('div', 'ai-note', 'No qualified moneyline signals. This can mean a small gap, an unfavorable price or missing data — it does not necessarily mean the model agrees with the book.'));
  } else if (why === 'none') {
    container.appendChild(el('div', 'ai-note', '📭 No betting lines posted for this slate yet — edges appear once the books hang lines. Check the trends below.'));
  }

  // Watch-only reads follow all qualifying markets; each game appears once.

  // 📐 Against the spread (football). Its own section and its own record —
  // the model can be good at picking winners and bad at beating the number,
  // and one blended figure would hide exactly that.
  // 🗓️ In week mode a finished game is NOT a play — it is a result, and it
  // already has its own row (with the graded 📐 mark) in 📋 Finished below. On
  // a one-day board the two lists barely overlap; across a football week the
  // Thursday game would sit in both, which is the two-near-identical-lists
  // problem this app has fixed three times. Day mode is unchanged.
  const marketPool = upcoming;
  const atsRows = marketPool.filter((r) => r.ats && !displayed.has(r.g.id)).sort((a, b) => Math.abs(b.ats.edge) - Math.abs(a.ats.edge));
  if (atsRows.length) {
    const at = tallyStats(sport);
    container.appendChild(el('div', 'lad-sec',
      `📐 Against the spread <span class="n">${ATS_SPORTS.has(sport) ? `${ATS_EDGE_MIN[sport]}+ pts off the line` : ''}</span> <span class="n">${atsRows.length}</span>`));
    if (at.an) container.appendChild(el('div', 'ai-note',
      `ATS record ${at.aw}-${at.al} (${Math.round((at.aw / at.an) * 100)}%) all-time${at.an < 20 ? ' — too thin to lean on yet.' : '.'}`));
    else container.appendChild(el('div', 'ai-note',
      'New in v164 — no graded ATS picks yet. The record starts building from today.'));
    atsRows.forEach((r) => { displayed.add(r.g.id); container.appendChild(boardCard(r)); });
  }

  // Totals edges — the model's projected total vs the posted O/U. Finished
  // games show the graded result inline.
  // 🎯 Totals. Rendered as full cards like the other two markets — they used
  // to be one-line text rows, which quietly said "this one matters less". It
  // is the same kind of call: the model's number against the book's.
  const totRows = marketPool.filter((r) => r.tot && !r.tot.researchOnly && !displayed.has(r.g.id)).sort((a, b) =>
    (b.tot.tier === 'best' ? 1 : 0) - (a.tot.tier === 'best' ? 1 : 0)
    || Math.abs(b.tot.diff) - Math.abs(a.tot.diff));
  if (totRows.length) {
    const ts2 = tallyStats(sport);
    container.appendChild(el('div', 'lad-sec',
      `🎯 Totals <span class="n">${TOT_EDGE_MIN[sport] ?? 1}+ off the O/U</span> <span class="n">${totRows.length}</span>`));
    if (ts2.tn) {
      const tp = Math.round((ts2.tw / ts2.tn) * 100);
      container.appendChild(el('div', 'ai-note',
        `Totals record ${ts2.tw}-${ts2.tl} (${tp}%) all-time${det0OverLean(tallyDetails(sport))}`));
    }
    totRows.forEach((r) => { displayed.add(r.g.id); container.appendChild(boardCard(r)); });
  }

  const withheld = rows.filter(r => sport === 'nfl' && !r.p && globalThis.SportsHubForecastLock.eligible(r.g));
  if (withheld.length) {
    const d = el('details', 'lad-fold');
    d.innerHTML = `<summary>Forecast withheld · ${withheld.length} games</summary>${withheld.map(r=>`<p><b>${esc(r.g.away.abbr)} @ ${esc(r.g.home.abbr)}</b>: ${esc(globalThis.SportsHubKnownTeams?.waiting(r.g) ? 'Waiting for both teams' : globalThis.SportsHubNFLLiveClient?.reason(r.g) || 'Required football evidence unavailable')}</p>`).join('')}`;
    container.appendChild(d);
  }
  const watch = rows.filter((r) => r.p && gameState(r.g) !== 'final' && !displayed.has(r.g.id));
  if (watch.length) {
    const d = el('details', 'lad-fold');
    d.innerHTML = `<summary>Watch-only & live reference · ${watch.length} games — see every model read</summary>`;
    watch.forEach((r) => d.appendChild(boardCard(r)));
    container.appendChild(d);
  }
  const finals = rows.filter((r) => gameState(r.g) === 'final');
  if (finals.length) {
    const saved = getTally(), pending = { ...getPending(), ...(globalThis.SportsHubCloudAI?.maps()?.pending || {}) };
    const results = finals.map((r) => ({ row: r,
      ml: savedPickForGame(saved, r.g, sport),
      sp: savedPickForGame(saved, r.g, sport, 'spread'),
      tot: savedPickForGame(saved, r.g, sport, 'total') }));
    const missing = results.filter((r) => !r.ml && !r.sp && !r.tot).length;
    const d = el('details', 'lad-fold');
    d.open = !upcoming.length;
    const result = (label, r, market, row, ml) => {
      const pendingPick = pending[`${row.g.id}${market === 'spread' ? ':s' : market === 'total' ? ':t' : ''}`];
      const evidence = ml || pending[row.g.id];
      const grade = AI_MATH.forecastGrade(evidence, market, modelVersionFor, row.g.date);
      const reason = r ? (AI_MATH.qualifyingBet(r) ? 'Qualifying bet' : market === 'moneyline' ? AI_MATH.missingBetReason(evidence, market, modelVersionFor, row.g.date) : 'Research only') : pendingPick ? 'Awaiting result' : AI_MATH.missingBetReason(evidence, market, modelVersionFor, row.g.date);
      const forecast = grade.result ? `Forecast ${grade.result === 'win' ? 'won' : grade.result === 'loss' ? 'lost' : 'push'} · ${grade.selection || ''}` : grade.status;
      const state = !r ? 'empty' : r.pu ? 'push' : r.c ? 'win' : 'loss';
      const icon = state === 'win' ? '✓' : state === 'loss' ? '×' : state === 'push' ? '=' : '—';
      const outcome = state === 'win' ? 'Won' : state === 'loss' ? 'Lost' : state === 'push' ? 'Push' : reason;
      return `<span class="ai-final-result ${state}"><i aria-hidden="true">${icon}</i><span><small>${label}</small><b>${r ? esc(r.p || '') : outcome}</b></span>${r ? `<em>${outcome}</em>` : ''}<small class="ai-final-explanation">${esc(forecast)} · ${esc(reason)}</small></span>`;
    };
    d.innerHTML = `<summary>Finished games · forecasts &amp; bets (${finals.length})</summary><p class="ai-why">${missing
      ? `${missing} game${missing === 1 ? ' has' : 's have'} no settled pregame record available yet. Pending records await results; missing forecasts are never recreated after kickoff.`
      : 'Every finished game below matched saved pregame evidence.'} Legacy entries retain their original provenance; new snapshots are versioned in Results.</p>
      ${results.map(({ row: r, ml, sp, tot }) => `<div class="lad-row ai-final-row"><span class="lm">${esc(matchupLabel(sport, r.g))}</span><span class="ai-final-results">${result('Winner', ml, 'moneyline', r, ml)}${result('Spread', sp, 'spread', r, ml)}${result('Total', tot, 'total', r, ml)}</span></div>`).join('')}`;
    container.appendChild(d);
  }

  // ---- the history lives on its own sub-tabs now (v213) ----
  // It used to sit HERE, at the bottom of the ladder, behind a collapsed
  // button — twenty cards down on a college Saturday. The pointer is what
  // replaces it; the content itself moved, none of it was dropped.
  container.appendChild(historyLinks(sport));

  await renderAiTrends(container, sport, playable, rows);
  applySections('predictions');
  injectJumpNav('predictions');
}

// "Trends to pay attention to" — team form/scoring pulled from cached profiles,
// plus MLB starting-pitcher and hot-hitter props. Fills the space under the
// edges so AI Picks is useful even on a day with no edges.
const TOTALS = { mlb: [7.5, 9.5, 'runs'], nba: [216, 233, 'pts'], nfl: [40.5, 48.5, 'pts'], cfb: [46.5, 62.5, 'pts'] };
async function renderAiTrends(container, sport, games, rows) {
  if (!games.length) return;
  // unique teams in today's slate
  const teams = [], seenT = new Set();
  games.forEach((g) => [g.home, g.away].forEach((t) => { if (t.id && !seenT.has(t.id)) { seenT.add(t.id); teams.push(t); } }));
  const profs = await Promise.all(teams.map((t) => teamProfile(sport, t.id).catch(() => null)));

  // ---- team trends ----
  const tot = TOTALS[sport], only = projectionOnly(sport, 'total');
  const teamTrends = [];
  teams.forEach((t, i) => {
    const p = profs[i]; if (!p || p.gp < 6) return;
    const nm = t.name;
    const { w, l } = p.last10 || { w: 0, l: 0 };
    if (w - l >= 4) teamTrends.push({ s: (w - l) + Math.abs(p.streak), t: `🔥 <b>${nm}</b> — ${w}-${l} last 10${p.streak >= 3 ? `, won ${p.streak} straight` : ''}` });
    else if (l - w >= 4) teamTrends.push({ s: (l - w) + Math.abs(p.streak), t: `❄️ <b>${nm}</b> — ${w}-${l} last 10${p.streak <= -3 ? `, lost ${-p.streak} straight` : ''}` });
    else if (p.streak >= 4) teamTrends.push({ s: p.streak, t: `🔥 <b>${nm}</b> — riding a ${p.streak}-game win streak` });
    else if (p.streak <= -4) teamTrends.push({ s: -p.streak, t: `❄️ <b>${nm}</b> — ${-p.streak}-game skid` });
    if (tot && p.ppg != null && p.papg != null) {
      const g = p.ppg + p.papg;
      if (g >= tot[1]) teamTrends.push({ s: (g - tot[1]) * 2, t: `📈 <b>${nm}</b> games averaging ${g.toFixed(1)} ${tot[2]}${only ? '' : ' — overs trending'}` });
      else if (g <= tot[0]) teamTrends.push({ s: (tot[0] - g) * 2, t: `📉 <b>${nm}</b> games averaging ${g.toFixed(1)} ${tot[2]}${only ? '' : ' — unders trending'}` });
    }
  });
  teamTrends.sort((a, b) => b.s - a.s);

  // ---- render ----
  if (teamTrends.length) {
    container.appendChild(el('div', 'ai-section-head', '📈 Team Trends to Watch'));
    const box = el('div', 'trend-list');
    teamTrends.slice(0, 6).forEach((x) => box.appendChild(el('div', 'trend-row', x.t)));
    container.appendChild(box);
  }
  if (!teamTrends.length) {
    container.appendChild(el('div', 'ai-note', 'Trends populate once teams have played enough games this season.'));
  }
}

// --- FANTASY --------------------------------------------------------------
const MLB_TEAMS = ['Arizona Diamondbacks','Athletics','Atlanta Braves','Baltimore Orioles','Boston Red Sox','Chicago Cubs','Chicago White Sox','Cincinnati Reds','Cleveland Guardians','Colorado Rockies','Detroit Tigers','Houston Astros','Kansas City Royals','Los Angeles Angels','Los Angeles Dodgers','Miami Marlins','Milwaukee Brewers','Minnesota Twins','New York Mets','New York Yankees','Philadelphia Phillies','Pittsburgh Pirates','San Diego Padres','San Francisco Giants','Seattle Mariners','St. Louis Cardinals','Tampa Bay Rays','Texas Rangers','Toronto Blue Jays','Washington Nationals'];
const NFL_TEAMS = ['Arizona Cardinals','Atlanta Falcons','Baltimore Ravens','Buffalo Bills','Carolina Panthers','Chicago Bears','Cincinnati Bengals','Cleveland Browns','Dallas Cowboys','Denver Broncos','Detroit Lions','Green Bay Packers','Houston Texans','Indianapolis Colts','Jacksonville Jaguars','Kansas City Chiefs','Las Vegas Raiders','Los Angeles Chargers','Los Angeles Rams','Miami Dolphins','Minnesota Vikings','New England Patriots','New Orleans Saints','New York Giants','New York Jets','Philadelphia Eagles','Pittsburgh Steelers','San Francisco 49ers','Seattle Seahawks','Tampa Bay Buccaneers','Tennessee Titans','Washington Commanders'];

// Pre-loaded from the Duran Duran ESPN roster (teams pre-filled where known;
// set the rest with the dropdown to enable live game tracking).
const DEFAULT_ROSTERS = {
  baseball: [
    { name: 'C. Jensen', slot: 'C', pos: 'C, DH', status: 'active', team: '' },
    { name: 'K. Clemens', slot: '1B', pos: '1B, 2B, OF', status: 'active', team: '' },
    { name: 'O. Lopez', slot: '2B', pos: 'SS, 2B', status: 'active', team: '' },
    { name: 'E. Suarez', slot: '3B', pos: '3B, DH', status: 'active', team: 'Arizona Diamondbacks' },
    { name: 'M. Betts', slot: 'SS', pos: 'SS', status: 'active', team: 'Los Angeles Dodgers' },
    { name: 'L. Garcia Jr.', slot: '2B/SS', pos: '2B, 1B', status: 'active', team: 'Washington Nationals' },
    { name: 'S. Antonacci', slot: '1B/3B', pos: '2B, 3B, OF', status: 'active', team: '' },
    { name: 'J. Caballero', slot: 'OF', pos: 'OF, 2B, 3B, SS', status: 'active', team: 'Tampa Bay Rays' },
    { name: 'C. Carroll', slot: 'OF', pos: 'OF', status: 'active', team: 'Arizona Diamondbacks' },
    { name: 'J. Duran', slot: 'OF', pos: 'OF', status: 'active', team: 'Boston Red Sox' },
    { name: 'J. Lee', slot: 'OF', pos: 'OF', status: 'active', team: '' },
    { name: 'K. Schwarber', slot: 'UTIL', pos: 'DH', status: 'active', team: 'Philadelphia Phillies' },
    { name: 'S. Baz', slot: 'SP', pos: 'SP', status: 'active', team: 'Tampa Bay Rays' },
    { name: 'D. Bednar', slot: 'RP', pos: 'RP', status: 'active', team: 'Pittsburgh Pirates' },
    { name: 'J. Duran', slot: 'RP', pos: 'RP', status: 'active', team: 'Minnesota Twins' },
    { name: 'F. Griffin', slot: 'SP', pos: 'SP', status: 'active', team: '' },
    { name: 'D. Martin', slot: 'SP', pos: 'SP', status: 'active', team: '' },
    { name: 'J. Ritchie', slot: 'SP', pos: 'SP', status: 'active', team: '' },
    { name: 'E. Rodriguez', slot: 'SP', pos: 'SP', status: 'active', team: 'Arizona Diamondbacks' },
    { name: 'B. Young', slot: 'SP', pos: 'SP', status: 'active', team: '' },
    { name: 'J. Wilson', slot: 'BE', pos: 'SS', status: 'bench', team: '' },
    { name: 'Z. Gallen', slot: 'BE', pos: 'SP', status: 'bench', team: 'Arizona Diamondbacks' },
    { name: 'J. Leiter', slot: 'BE', pos: 'SP', status: 'bench', team: 'Texas Rangers' },
    { name: 'C. Rodon', slot: 'BE', pos: 'SP', status: 'bench', team: 'New York Yankees' },
    { name: 'R. Sasaki', slot: 'BE', pos: 'SP', status: 'bench', team: 'Los Angeles Dodgers' },
    { name: 'R. Anthony', slot: 'IL', pos: 'OF, DH', status: 'il', team: 'Boston Red Sox' },
    { name: 'M. Murakami', slot: 'IL', pos: '3B, 1B', status: 'il', team: '' },
    { name: 'C. Estevez', slot: 'IL', pos: 'RP', status: 'il', team: '' },
  ],
  football: [],
};

const fanState = { sport: 'football', gamesByTeam: {} };
const fanKey = (s) => `sportshub:fantasy:${s}`;
function loadRoster(sport) {
  const saved = localStorage.getItem(fanKey(sport));
  if (saved) { try { return JSON.parse(saved); } catch (_) {} }
  return JSON.parse(JSON.stringify(DEFAULT_ROSTERS[sport]));
}
const saveRoster = (sport, roster) => localStorage.setItem(fanKey(sport), JSON.stringify(roster));

// Map every team playing today -> its game, so we can attach a game to each player.
function buildGameIndex(games) {
  const idx = {};
  (games || []).forEach((g) => {
    if (g.home.name) idx[g.home.name] = { g, side: 'home', opp: g.away };
    if (g.away.name) idx[g.away.name] = { g, side: 'away', opp: g.home };
  });
  return idx;
}
function playerGame(player) {
  if (!player.team) return null;
  return fanState.gamesByTeam[player.team] || null;
}
function gameLabel(pg) {
  if (!pg) return { text: 'No game today', cls: 'off' };
  const st = gameState(pg.g);
  const vs = (pg.side === 'home' ? 'vs ' : '@ ') + (pg.opp.abbr || pg.opp.name || 'TBD');
  if (st === 'live') return { text: `${vs} · ${pg.g.statusText || 'LIVE'}`, cls: 'live' };
  if (st === 'final') {
    const me = pg.side === 'home' ? pg.g.home.score : pg.g.away.score;
    const them = pg.side === 'home' ? pg.g.away.score : pg.g.home.score;
    const res = me != null && them != null ? (me > them ? 'W' : me < them ? 'L' : 'T') : '';
    return { text: `${vs} · Final ${res} ${me ?? ''}-${them ?? ''}`.trim(), cls: 'final' };
  }
  return { text: `${vs} · ${fmtTime(pg.g.date) || 'Today'}`, cls: '' };
}

// Per-player live stat lines from each game's box score (baseball).
function parseName(name) {
  const parts = (name || '').replace(/\b(Jr\.?|Sr\.?|II|III|IV)\b/g, '').trim().split(/\s+/).filter(Boolean);
  return { init: (parts[0] || '')[0] || '', last: (parts[parts.length - 1] || '') };
}
function nameMatches(full, init, last) {
  const f = parseName(full);
  return f.last.toLowerCase() === last.toLowerCase() && f.init.toLowerCase() === init.toLowerCase();
}
function parseBoxscore(data) {
  const out = [];
  (data.boxscore?.players || []).forEach((tb) => {
    (tb.statistics || []).forEach((grp) => {
      const labels = grp.labels || grp.names || [];
      const type = (grp.type || grp.name || '').toLowerCase();
      (grp.athletes || []).forEach((a) => {
        const dict = {};
        labels.forEach((l, i) => (dict[l] = (a.stats || [])[i]));
        out.push({ name: a.athlete?.displayName || a.athlete?.shortName || '', type, dict });
      });
    });
  });
  return out;
}
async function loadStatLines(roster) {
  const ids = new Set();
  roster.forEach((p) => { const pg = playerGame(p); if (pg && gameState(pg.g) !== 'scheduled' && pg.g.id) ids.add(pg.g.id); });
  const path = LEAGUES['mlb'].espnPath;
  const map = {};
  await Promise.allSettled([...ids].map(async (id) => {
    try { map[id] = parseBoxscore(await fetchJSON(`${SITE}/${path}/summary?event=${id}`, 30000)); } catch (_) { map[id] = []; }
  }));
  return map;
}
const isPitcher = (p) => /\b(SP|RP|P)\b/.test(p.pos || '') || ['SP', 'RP', 'P'].includes(p.slot);
function playerLine(p, entries) {
  const { init, last } = parseName(p.name);
  const want = isPitcher(p) ? 'pitching' : 'batting';
  const e = (entries || []).find((x) => x.type === want && nameMatches(x.name, init, last));
  if (!e) return null;
  const d = e.dict;
  if (want === 'pitching') return { text: `${d.IP ?? '0.0'} IP · ${d.K ?? 0} K · ${d.ER ?? 0} ER`, d, pitcher: true };
  const hr = Number(d.HR || 0), rbi = Number(d.RBI || 0);
  return { text: `${d.H ?? 0}-${d.AB ?? 0}${hr ? `, ${hr} HR` : ''}${rbi ? `, ${rbi} RBI` : ''}`, d, pitcher: false };
}

// --- Fantasy: NFL preseason prep ------------------------------------------
// Everything here is client-side (no backend league needed): a kickoff
// countdown, an offseason timeline, and a personal draft board saved on-device.
const NFLBOARD_KEY = 'sportshub:fantasy:nflboard';
const NFLRANK_META_KEY = 'sportshub:fantasy:nflboard:src';
const loadNflBoard = () => { try { return JSON.parse(localStorage.getItem(NFLBOARD_KEY)) || []; } catch (_) { return []; } };
const saveNflBoard = (list) => { try { localStorage.setItem(NFLBOARD_KEY, JSON.stringify(list)); } catch (_) {} };
const loadNflRankMeta = () => { try { return JSON.parse(localStorage.getItem(NFLRANK_META_KEY)) || null; } catch (_) { return null; } };

// Position-rank -> tier (best few at a position = T1). Mirrors the backend's
// _ffl_tier so the built-in fallback and the live ranks tier the same way.
const nflTierFor = (posrank) => (posrank <= 4 ? 1 : posrank <= 10 ? 2 : posrank <= 20 ? 3 : posrank <= 32 ? 4 : 5);

// Built-in fallback board: reuse the maintained fantasy MOCK_POOL (already
// ranked, with positions) so auto-fill ALWAYS populates a real board even when
// the backend is down / not yet deployed. Tiered per position.
function nflFallbackRanks() {
  const seen = {};
  return MOCK_POOL.filter((p) => NFL_POS.includes(p.pos)).map((p) => {
    seen[p.pos] = (seen[p.pos] || 0) + 1;
    return { name: p.name, pos: p.pos, tier: nflTierFor(seen[p.pos]) };
  });
}

// 🚨 A kept player must never reach the draft board (v173). This board is the
// list of players the owner intends to DRAFT, and all 22 `LEAGUE_KEEPERS` —
// rivals' and the owner's own — are off the board before the draft starts. The
// ⭐ turn-target merge (v148) and the player modal's Draft Plans card (v158)
// both already refuse kept players; `autoFillNflBoard` predates
// `LEAGUE_KEEPERS` (it shipped in v128) and was never taught the rule, so every
// auto-fill quietly seeded ~20 undraftable names — Chase Brown, Ja'Marr Chase,
// Puka, Bowers, JSN — onto the board. Filtering happens at the MERGE point, not
// inside either source, so it covers ESPN's live ranks and the built-in
// fallback with one guard that can't drift apart.
// Removes kept players already saved on the board by a pre-v173 auto-fill.
// Returns the names removed so the UI can say what happened rather than
// silently shrinking the list under the owner.
function pruneKeptFromBoard() {
  const board = loadNflBoard();
  const gone = board.filter((p) => keptEntry(p.name)).map((p) => p.name);
  if (gone.length) saveNflBoard(board.filter((p) => !keptEntry(p.name)));
  return gone;
}

// Fill the board from real fantasy draft rankings. Prefers ESPN's live ranks
// (via the backend — the browser can't read ESPN's fantasy API directly), and
// falls back to the built-in board when the backend is unreachable, so it never
// comes up empty. Merges WITHOUT clobbering the user's own picks/edited tiers,
// and never adds a player somebody in the league is keeping.
async function autoFillNflBoard() {
  let players = null, source = 'espn';
  try {
    const data = await fetchJSON(`${FANTASY_API}/api/fantasy/football/rankings?year=2026&limit=150`, 12 * 60 * 60000);
    if (data && Array.isArray(data.players) && data.players.length) players = data.players;
  } catch (_) {}
  if (!players) { players = nflFallbackRanks(); source = 'builtin'; }
  const board = loadNflBoard();
  const have = new Set(board.map((p) => (p.name || '').toLowerCase()));
  let added = 0, kept = 0;
  players.forEach((p) => {
    if (!p.name || !NFL_POS.includes(p.pos) || have.has(p.name.toLowerCase())) return;
    if (keptEntry(p.name)) { kept++; return; } // off the board — never enters the draft
    board.push({ name: p.name, pos: p.pos, tier: Math.min(5, Math.max(1, p.tier || 3)) });
    have.add(p.name.toLowerCase());
    added++;
  });
  if (added) {
    saveNflBoard(board);
    try { localStorage.setItem(NFLRANK_META_KEY, JSON.stringify({ at: Date.now(), source, kept })); } catch (_) {}
    return { ok: true, added, kept, source };
  }
  return { ok: false, added: 0, kept, source, msg: 'Every ranked player is already on your board.' };
}

// --- 📰 Latest fantasy advice (FantasyPros) ---------------------------------
// fantasypros.com sends no CORS headers, so the browser CANNOT read their
// articles page or feeds directly — the backend scrapes it server-side and
// hands us clean JSON (`/api/articles/nfl`, see server/main.py). The last good
// payload is stashed on-device so the section paints instantly instead of
// waiting out a Render cold start, and still shows something when the backend
// is asleep. Articles open on FantasyPros (we can't fetch their body text for
// an in-app summary the way we do with ESPN's news feed).
const FP_KEY = 'sportshub:fparticles';
const FP_PAGE = 'https://www.fantasypros.com/nfl/articles/';
const loadArticleCache = () => { try { return JSON.parse(localStorage.getItem(FP_KEY)) || null; } catch (_) { return null; } };
const saveArticleCache = (items) => { try { localStorage.setItem(FP_KEY, JSON.stringify({ at: Date.now(), items })); } catch (_) {} };

function articleRowHTML(a) {
  const when = a.ts ? timeAgo(a.ts * 1000) : (a.published ? timeAgo(a.published) : '');
  const meta = [a.category, a.author, when].filter(Boolean).map(esc).join(' · ');
  return `
    <a href="${esc(a.url)}" target="_blank" rel="noopener" style="display:block;padding:9px 11px;margin:5px 0;border:1px solid var(--line);border-radius:10px;background:var(--card);text-decoration:none;color:inherit">
      <div style="font-size:13px;font-weight:700;line-height:1.35">${esc(a.title)} <span style="color:var(--muted);font-weight:500">↗</span></div>
      ${meta ? `<div style="font-size:11px;color:var(--muted);margin-top:3px">${meta}</div>` : ''}
      ${a.summary ? `<div style="font-size:11.5px;color:var(--muted);margin-top:4px;line-height:1.45">${esc(a.summary)}</div>` : ''}
    </a>`;
}

// Honest fallback: no scrape, no invented content — say why and hand over the
// link. `stale` = we're showing a previously-cached list, not today's.
const articleNoteHTML = (msg) => `
  <div style="padding:10px 12px;border:1px dashed var(--line);border-radius:10px;font-size:11.5px;color:var(--muted);line-height:1.5">
    ${msg} <a href="${FP_PAGE}" target="_blank" rel="noopener" style="color:var(--accent)">Open FantasyPros ↗</a>
  </div>`;

function paintArticles(items, note) {
  const box = $('#pp-articles');
  if (!box) return;
  if (!items || !items.length) {
    box.innerHTML = articleNoteHTML(note || "Couldn't load articles right now.");
    return;
  }
  const head = items.slice(0, 6), rest = items.slice(6);
  box.innerHTML = `
    ${note ? `<div style="font-size:11px;color:var(--muted);margin:0 0 6px">${note}</div>` : ''}
    ${head.map(articleRowHTML).join('')}
    ${rest.length ? `<details class="tp-r" style="margin:6px 0;border:1px solid var(--line);border-radius:10px;background:var(--card)">
      <summary class="tp-sum" style="display:flex;align-items:center;gap:8px;padding:11px 12px;cursor:pointer;list-style:none;min-height:44px;box-sizing:border-box">
        <b style="font-size:13px;flex:1">+ ${rest.length} more article${rest.length === 1 ? '' : 's'}</b>
        <span class="tp-chev" style="color:var(--muted);flex:none">▸</span>
      </summary>
      <div style="padding:0 12px 10px">${rest.map(articleRowHTML).join('')}</div>
    </details>` : ''}
    <div style="font-size:11px;color:var(--muted);margin-top:6px">From <a href="${FP_PAGE}" target="_blank" rel="noopener" style="color:var(--accent)">FantasyPros ↗</a> — headlines only; tap one to read it there.</div>`;
}

async function renderFantasyArticles() {
  const box = $('#pp-articles');
  if (!box) return;
  const cached = loadArticleCache();
  // Paint the cached list first (instant), then refresh in the background.
  if (cached?.items?.length) paintArticles(cached.items, `Saved list — checking for new articles…`);
  else box.innerHTML = '<div class="muted" style="font-size:11.5px;padding:8px 2px">Loading fantasy articles…</div>';
  let data = null;
  try { data = await fetchJSON(`${FANTASY_API}/api/articles/nfl?limit=20`, 30 * 60000); } catch (_) {}
  if (fanState.sport !== 'football' || !$('#pp-articles')) return; // view moved on
  if (data?.ok && data.items?.length) {
    saveArticleCache(data.items);
    paintArticles(data.items, `Updated ${timeAgo(data.fetched * 1000)}`);
    return;
  }
  // Backend unreachable, or reachable but the scrape came back empty — those
  // are different problems, so say which one.
  const why = data
    ? "FantasyPros didn't return any articles (they may be blocking the scrape, or changed their layout)."
    : 'The backend is asleep or unreachable, so new articles could not be fetched.';
  if (cached?.items?.length) paintArticles(cached.items, `⚠️ Showing a saved list from ${timeAgo(cached.at)} — ${why}`);
  else paintArticles(null, `📰 ${why}`);
}

// 2026 NFL calendar (expected).
//
// 🚨 KICKOFF IS A WEDNESDAY THIS YEAR — 9 Sep 2026, NE @ SEA, the Super Bowl LX
// rematch and the league's first Wednesday opener since 2012. This was set to
// the 10th on the reasonable assumption that Week 1 always opens on a Thursday,
// and that one day off SILENTLY DELETED THE SEASON OPENER FROM THE RECORD:
// clearNflPreseason() drops every NFL entry dated before this constant, on
// EVERY launch, so the pick that was logged live during NE @ SEA was purged
// from both the tally and the pending queue and could never grade.
//
// ⚠️ So this is not a display constant. It is the boundary the purge runs on,
// which means a wrong date here destroys real results rather than merely
// mislabelling a countdown. Check it against the actual schedule each season,
// and see the seasonType guard in clearNflPreseason for why a future slip can
// no longer do this.
const NFL_KICKOFF = '2026-09-09';
const NFL_DATES = [
  ['Training camps open', '2026-07-22'],
  ['Hall of Fame Game', '2026-07-30'],
  ['Preseason Week 1', '2026-08-07'],
  ['Preseason Week 2', '2026-08-14'],
  ['Preseason Week 3', '2026-08-21'],
  ['Cutdown to 53', '2026-08-26'],
  ['Kickoff — Week 1', NFL_KICKOFF],
];
// Quick-add starter names by position (NOT a ranking — a seed list to edit).
const NFL_SUGGEST = {
  QB: ['Josh Allen', 'Lamar Jackson', 'Jalen Hurts', 'Patrick Mahomes', 'Jayden Daniels'],
  RB: ['Bijan Robinson', 'Saquon Barkley', 'Jahmyr Gibbs', 'Christian McCaffrey', "De'Von Achane"],
  WR: ["Ja'Marr Chase", 'Justin Jefferson', 'CeeDee Lamb', 'Amon-Ra St. Brown', 'A.J. Brown'],
  TE: ['Brock Bowers', 'Trey McBride', 'George Kittle', 'Sam LaPorta'],
};
const NFL_POS = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DST'];
// Owner's 🎯 Draft-Turn Plan: 12-team half-PPR snake from slot 10, keepers
// Trey McBride (costs R7 · #82) and Drake Maye (costs R11 · #130 — an ~ADP-52
// consensus QB2/3 for an 11th; Kyren is NOT kept, so R6 is live). One entry
// per round R1–R11 — `pick` is the overall pick number, `tag` the one-line
// summary on the collapsed row, `groups` the tiered target lists (tier = board
// priority for the ⭐ merge), `keeper` rows render locked. Targets are
// consensus-style and aligned with the app's built-in ranked board (rank ≈
// pick number); edit here as the offseason moves.
// League-wide keepers (2026 "Nectars Bologna", 12-team keep-the-round league).
// Reported by the commissioner; the owner's own team is `you: true`. Only the
// PLAYER and the ROUND matter here — the league's 1st/2nd/final-keep bookkeeping
// (how many years a player has been held) doesn't affect the draft board, so
// it isn't modeled. Names must match MOCK_POOL_RAW spelling so the mock draft
// can pull them off the board.
// ✅ COMPLETE and reconciled against the commissioner's FINAL Aug-2026 sheet
// (v173): all 12 teams reported, 22 players. Cummish (Hurd) reported NO keepers
// — that's a real answer, not a missing one, so it has no rows here and
// `LEAGUE_ORDER` still names the team.
// ⚠️ A keeper missing from THIS list is silently draftable by every CPU team in
// the mock sim — that's exactly how Chris Olave (Samrizz, R5) stayed in the
// pool until v173. When a new sheet arrives, diff every row, not just the
// teams you think changed.
// Append/edit here and everything downstream (turn-plan strikeouts, the keepers
// card, the mock draft pool, the ⭐ board merges) updates from this one list.
const LEAGUE_TEAMS_TOTAL = 12;
const LEAGUE_KEEPERS = [
  { team: 'CC', n: 'Chase Brown', p: 'RB', r: 6 },
  { team: 'CC', n: 'Brock Bowers', p: 'TE', r: 7 },
  { team: 'Future champ', n: 'Puka Nacua', p: 'WR', r: 6 },
  { team: 'Future champ', n: 'Nico Collins', p: 'WR', r: 11 },
  { team: 'Morning Woods', n: 'Cam Skattebo', p: 'RB', r: 6 },
  { team: 'Morning Woods', n: 'Chuba Hubbard', p: 'RB', r: 7 },
  { team: 'Thurgood Marshall', n: 'Jaxon Smith-Njigba', p: 'WR', r: 4 },
  { team: 'Thurgood Marshall', n: 'Colston Loveland', p: 'TE', r: 7 },
  { team: 'Slob On My Cobb', n: 'Ladd McConkey', p: 'WR', r: 6 },
  { team: 'Slob On My Cobb', n: 'Javonte Williams', p: 'RB', r: 7 },
  { team: 'Current Champ', n: 'Trey McBride', p: 'TE', r: 7, you: true },
  { team: 'Current Champ', n: 'Drake Maye', p: 'QB', r: 11, you: true },
  { team: 'GMDD', n: "Ja'Marr Chase", p: 'WR', r: 3 },
  { team: 'GMDD', n: 'Quinshon Judkins', p: 'RB', r: 5 },
  { team: 'Christel', n: 'Jaylen Waddle', p: 'WR', r: 5 },
  { team: 'Christel', n: "De'Von Achane", p: 'RB', r: 11 },
  { team: 'Samrizz', n: 'Justin Jefferson', p: 'WR', r: 8 },
  { team: 'Samrizz', n: 'Chris Olave', p: 'WR', r: 5 },
  { team: 'Cheeky Clapz', n: 'Kyle Pitts', p: 'TE', r: 9 },
  { team: 'Cheeky Clapz', n: 'Seahawks D/ST', p: 'DST', r: 15 },
  { team: 'Goff Hits Women', n: 'Bhayshul Tuten', p: 'RB', r: 10 },
  { team: 'Goff Hits Women', n: 'Rachaad White', p: 'RB', r: 11 },
];
// 2026 draft order (slot 1–12) with the manager ↔ team-name mapping, so the
// keeper board reads in real draft order and the mock sim can use real names.
// The owner drafts at slot 10 ("McD" / Current Champ) — the 1.10 + 2.15 turn
// the Draft-Turn Plan is built around. `team: null` = hasn't reported keepers
// (all 12 have, as of the Aug-2026 sheet — Hurd/Cummish reported zero).
const LEAGUE_ORDER = [
  { slot: 1, mgr: 'Gotch', team: 'Thurgood Marshall' },
  { slot: 2, mgr: 'Riz', team: 'Samrizz' },
  { slot: 3, mgr: 'Hurd', team: 'Cummish' },
  { slot: 4, mgr: 'Hyman', team: 'Cheeky Clapz' },
  { slot: 5, mgr: 'Christel', team: 'Christel' },
  { slot: 6, mgr: 'Slemp', team: 'Slob On My Cobb' },
  { slot: 7, mgr: 'Woods', team: 'Morning Woods' },
  { slot: 8, mgr: 'Zach', team: 'Goff Hits Women' },
  { slot: 9, mgr: 'CC', team: 'CC' },
  { slot: 10, mgr: 'McD', team: 'Current Champ', you: true },
  { slot: 11, mgr: 'Buley', team: 'GMDD' },
  { slot: 12, mgr: 'Jew', team: 'Future champ' }, // Jew = Wolff
];
const keepNorm = (s) => (s || '').toLowerCase().replace(/[^a-z]/g, '');
// name -> keeper entry, for "is this player already off the board?" lookups.
const KEPT_BY = (() => {
  const m = {};
  LEAGUE_KEEPERS.forEach((k) => { m[keepNorm(k.n)] = k; });
  return m;
})();
const keptEntry = (name) => KEPT_BY[keepNorm(name)] || null;
// Sanity guard (v153). A keeper name that isn't in MOCK_POOL doesn't error —
// mockStart quietly synthesizes a `rank:900, team:''` stub for it, so the sim
// looks fine while the player has no team label, sorts to the bottom of the
// board, and is undraftable in any sim with keepers toggled off. Kyle Pitts sat
// in exactly that state until v153 and nothing surfaced it. MOCK_POOL is
// defined further down the file, so this stays a function (called at render).
const keepersMissingFromPool = () => LEAGUE_KEEPERS.filter((k) => !MOCK_POOL.some((p) => keepNorm(p.name) === keepNorm(k.n)));
// "Reported" = the manager answered the commissioner, which includes answering
// "none" (Cummish). Counting distinct teams in LEAGUE_KEEPERS would wrongly
// file a zero-keeper team as still-outstanding.
const LEAGUE_TEAMS_IN = LEAGUE_ORDER.filter((t) => t.team).length;
const LEAGUE_TEAMS_OUT = LEAGUE_TEAMS_TOTAL - LEAGUE_TEAMS_IN;

const TURN_ROUNDS = [
  { r: 1, pick: '#10', tag: '🎯 your RB1 — Love or Saquon', note: 'The keeper board helps you: Chase, JSN, Jefferson, Puka, Achane, Nico and Bowers are all kept, so ~7 top-20 players never enter the draft while every team still picks in R1 — the board at #10 runs deep. Measured over 300 sims of the real keeper board (v156, after the pool was re-ranked to live ADP): 🟢 Derrick Henry 99% · Jeremiyah Love 79% · Drake London 67% · Saquon Barkley 55% · A.J. Brown 46% — and 🔴 Jeanty only 25%, BTJ 28%, CMC 1%, Jonathan Taylor 0%. Saquon is the change: real ADP has him ~14th, not top-5, so he now reaches you in over half of drafts. Take the RB here — Love and Jeanty survive to your 2.15 essentially never (0%), while the WR tier below is 93–100% to come back to you.', groups: [
    { label: '🎁 Rare falls — take instantly', tier: 1, players: [{ n: 'Ashton Jeanty', p: 'RB' }, { n: 'Brian Thomas Jr.', p: 'WR' }, { n: 'A.J. Brown', p: 'WR' }] },
    { label: '🎯 Your realistic RB1 — this is the pick', tier: 2, players: [{ n: 'Jeremiyah Love', p: 'RB' }, { n: 'Saquon Barkley', p: 'RB' }, { n: 'Derrick Henry', p: 'RB' }] },
    { label: 'WR instead — only if all three backs are gone', tier: 2, players: [{ n: 'Drake London', p: 'WR' }] },
  ] },
  { r: 2, pick: '#15', tag: 'the RB tier broke — take the value that fell', note: 'Only 4 picks happen between your two, but they clear the top RB tier: Love and Jeanty reach #15 in 0% of sims. Measured availability at #15: Terry McLaurin + Marvin Harrison Jr. + George Pickens 100% · Malik Nabers 99% · Davante Adams 98% · Garrett Wilson 97% · Kyren Williams 93% · Tee Higgins 75% · Bucky Irving 67% · Josh Jacobs 49%. Kyren is the value (back in the pool now that you keep Maye instead), and Pickens is new to the board — ESPN grades the Lamb/Pickens duo as two top-10 WRs after his 1,400-yard first year in Dallas.', groups: [
    { label: 'RB2 — if you went WR at 1.10, this is mandatory', tier: 2, players: [{ n: 'Kyren Williams', p: 'RB' }, { n: 'Bucky Irving', p: 'RB' }, { n: 'Josh Jacobs', p: 'RB' }] },
    { label: 'WR — the real value pocket', tier: 3, players: [{ n: 'Garrett Wilson', p: 'WR' }, { n: 'George Pickens', p: 'WR' }, { n: 'Malik Nabers', p: 'WR' }, { n: 'Tee Higgins', p: 'WR' }] },
  ] },
  { r: 3, pick: '#34', tag: 'RB2/RB3 + the WR value pocket', note: 'Aim to leave R3 with 2 RB + 1 WR — your QB and TE are already rostered, so every early pick goes to RB/WR. Measured at #34: Alvin Kamara + TreVeyon Henderson + DeVonta Smith 100% · Omarion Hampton 99% · Zay Flowers 99% · Courtland Sutton 97% · Rashee Rice 93%. ⚠️ Breece Hall is out of the plan — he survives to #34 only 6% of the time. Nabers is the R2 swing now, not R3.', groups: [
    { label: 'RB — round out the backfield', tier: 3, players: [{ n: 'Omarion Hampton', p: 'RB' }, { n: 'Alvin Kamara', p: 'RB' }, { n: 'TreVeyon Henderson', p: 'RB' }] },
    { label: 'WR — all of these are 93%+ to be here', tier: 3, players: [{ n: 'Rashee Rice', p: 'WR' }, { n: 'Courtland Sutton', p: 'WR' }, { n: 'Zay Flowers', p: 'WR' }, { n: 'DeVonta Smith', p: 'WR' }] },
  ] },
  { r: 4, pick: '#39', tag: '🆕 the Jadarian Price pick — HERE, not R5', note: 'Price moved up a round (v156). Nationally his ADP is 57.8 (Underdog) to 63.3, which is why the old plan put him at #58 — but national ADP does not know YOUR league, which keeps 8 running backs (Achane, Chase Brown, Skattebo, Hubbard, Javonte, Judkins, Tuten, White). Strip 8 backs out and the rest go earlier: measured, Price is on the board at #39 in 100% of sims but at #58 in only 12%. If you want the Seahawks rookie with the lead-back path (Walker left for KC, Charbonnet coming off a knee), this is the pick. No QB — ever; Maye is your R11 keeper.', groups: [
    { label: '🎯 The rookie with a lead-back path', tier: 3, players: [{ n: 'Jadarian Price', p: 'RB' }] },
    { label: 'RB depth — all 100% to be here (⚠️ Conner opens on IR, out 4+)', tier: 3, players: [{ n: 'TreVeyon Henderson', p: 'RB' }, { n: 'Aaron Jones', p: 'RB' }, { n: 'Tony Pollard', p: 'RB' }] },
    { label: 'WR if the backfield is set', tier: 3, players: [{ n: 'DeVonta Smith', p: 'WR' }, { n: 'Zay Flowers', p: 'WR' }, { n: 'Jerry Jeudy', p: 'WR' }, { n: 'Calvin Ridley', p: 'WR' }] },
  ] },
  { r: 5, pick: '#58', tag: 'RB volume + WR3', note: 'Assume Price is gone (88%). What actually survives to #58: David Montgomery 90% · Jakobi Meyers 86% · Tony Pollard 78% · Jordan Addison 74% · RJ Harvey 59% · Xavier Worthy 55%. Travis Hunter (37%) and a second TE are luxuries you do not need — McBride is kept.', groups: [
    { label: 'RB volume', tier: 4, players: [{ n: 'David Montgomery', p: 'RB' }, { n: 'Tony Pollard', p: 'RB' }, { n: 'RJ Harvey', p: 'RB' }] },
    { label: 'WR upside', tier: 4, players: [{ n: 'Jakobi Meyers', p: 'WR' }, { n: 'Jordan Addison', p: 'WR' }, { n: 'Xavier Worthy', p: 'WR' }] },
  ] },
  { r: 6, pick: '#63', tag: 'bonus pick — Kyren’s old slot', note: 'This pick is live again now that Kyren isn’t kept. Only 4 picks after your #58, so the R5 names thin fast (Montgomery 49%, Addison 63%, Worthy 40%) — behind them sits a wall of players who are on the board in 100% of sims. Take volume. (v173: Deebo Samuel and Brian Robinson Jr. were dropped from this round — Deebo is an unsigned free agent and B-Rob is now Bijan&rsquo;s backup in Atlanta.)', groups: [
    { label: 'RB volume swings — 100% available', tier: 4, players: [{ n: "D'Andre Swift", p: 'RB' }, { n: 'Isiah Pacheco', p: 'RB' }, { n: 'Jaylen Warren', p: 'RB' }] },
    { label: 'WR upside — 100% available', tier: 4, players: [{ n: 'Rome Odunze', p: 'WR' }, { n: 'Chris Godwin', p: 'WR' }, { n: 'Jayden Reed', p: 'WR' }] },
  ] },
  { r: 7, pick: '#82', keeper: 'Trey McBride', kpos: 'TE' },
  { r: 8, pick: '#87', tag: 'skip the QB run — stack RB/WR', note: 'This used to be your QB1 window. Others will spend R8–R10 chasing Nix/Baker/Herbert — you have Maye for an 11th. Take the best RB/WR they pass over.', groups: [
    { label: 'Best available RB/WR', tier: 4, players: [{ n: 'Jaylen Warren', p: 'RB' }, { n: 'Keon Coleman', p: 'WR' }, { n: 'Chris Olave', p: 'WR' }] },
  ] },
  { r: 9, pick: '#106', tag: 'upside swings', note: 'Judkins and Skattebo are KEPT (GMDD R5, Morning Woods R6) — they never enter this draft, so ignore the struck-through names below. Corum is no longer YOUR handcuff either — he backs up a Kyren you didn’t keep — but he’s still a value/trade chip if he slides.', groups: [
    { label: 'Upside swings', tier: 4, players: [{ n: 'Quinshon Judkins', p: 'RB' }, { n: 'Cam Skattebo', p: 'RB' }, { n: 'Jayden Reed', p: 'WR' }, { n: 'Josh Downs', p: 'WR' }] },
  ] },
  { r: 10, pick: '#111', tag: 'handcuff your RB1 + darts', note: 'If you took Jeremiyah Love at 2.15, Trey Benson (ARI) is now YOUR handcuff — grab him here. Otherwise best dart standing.', groups: [
    { label: 'Your handcuff (if you drafted Love)', tier: 4, players: [{ n: 'Trey Benson', p: 'RB' }] },
    { label: 'Best dart on the board', tier: 5, players: [{ n: 'Braelon Allen', p: 'RB' }, { n: 'Blake Corum', p: 'RB' }, { n: 'Rashid Shaheed', p: 'WR' }, { n: 'Marvin Mims Jr.', p: 'WR' }] },
  ] },
  { r: 11, pick: '#130', keeper: 'Drake Maye', kpos: 'QB' },
];
// R12+ (picks #135 · #154 · #159 · #178) — late-round sleeper pools, not
// per-round: draft whoever's left by group priority. K/DST stay out of the ⭐
// board merge. Deliberately skipped: Ricky Pearsall (knee — 2026 season in
// doubt) and Isaac Guerendo (PUP, pec).
const TURN_SLEEPERS = [
  { label: '🧢 Handcuff lottery tickets — bell-cow upside one injury away', tier: 5, players: [{ n: 'Jaylen Wright', p: 'RB' }, { n: 'Tank Bigsby', p: 'RB' }, { n: 'Tyjae Spears', p: 'RB' }] },
  { label: '🚀 WR darts & rookie fliers', tier: 5, players: [{ n: 'Carnell Tate', p: 'WR' }, { n: 'Zachariah Branch', p: 'WR' }, { n: 'Jauan Jennings', p: 'WR' }] },
  { label: '🧊 Maye insurance — one cheap QB2 at the very end, or just stream', tier: 5, players: [{ n: 'Kyler Murray', p: 'QB' }, { n: 'Jordan Love', p: 'QB' }, { n: 'Dak Prescott', p: 'QB' }] },
  { label: '🦵 K & 🛡 DST — your last two picks, never earlier', tier: 5, players: [{ n: 'Brandon Aubrey', p: 'K' }, { n: 'Jake Bates', p: 'K' }, { n: 'Eagles D/ST', p: 'DST' }, { n: 'Broncos D/ST', p: 'DST' }] },
];
// 💰 Contract Angle — players whose 2026 contract situation is a reason to
// target them: either just signed/re-signed for big money (team commitment =
// locked-in role and volume) or in a contract year playing for the next deal.
// Curated from verified Aug-2026 reporting (web-checked like the v141 plan
// facts); `deal` is the one-line why, `tier` feeds the ⭐ board merge. Edit
// here as extensions get signed — a contract-year guy who gets paid moves up
// to the `paid` group.
const CONTRACT_WATCH = [
  { key: 'paid', label: '💰 Just paid — big new money, locked-in role', color: '#3ad29f',
    note: 'A big signing is the team telling you its plans: guaranteed money buys guaranteed touches. These deals all closed this offseason.',
    players: [
      { n: 'Jaxon Smith-Njigba', p: 'WR', tier: 1, deal: '4yr/$168.6M extension (SEA) — highest-paid WR in NFL history' },
      { n: "De'Von Achane", p: 'RB', tier: 2, deal: 'Extended — Miami named him one of three "pillars" to build around' },
      { n: 'Kenneth Walker III', p: 'RB', tier: 2, deal: '3yr/$43M with the Chiefs, fresh off the Super Bowl LX MVP' },
      { n: 'Mike Evans', p: 'WR', tier: 3, deal: '3yr deal in San Francisco — a real target-earner move at 32' },
      { n: 'Aaron Jones', p: 'RB', tier: 4, deal: 'Re-upped in Minnesota — committee, but the trusted half of it' },
      { n: 'Alec Pierce', p: 'WR', tier: 5, deal: 'Re-signed IND 4yr/$114M ($84M gtd) — paid like a true WR1' },
    ] },
  { key: 'year', label: '🔥 Contract year — playing for the next deal', color: '#d9b341',
    note: 'Final-year guys with no extension done. The incentive is obvious — and their teams will feed them to see what they have before paying.',
    players: [
      { n: 'Puka Nacua', p: 'WR', tier: 1, deal: 'Last year of a Day-3 rookie deal ($1.2M cap hit), no extension yet' },
      { n: 'Chase Brown', p: 'RB', tier: 3, deal: 'Unextended in CIN — 22 TDs the last two years, tag talk looming' },
      { n: 'Rashee Rice', p: 'WR', tier: 3, deal: 'Final rookie year; KC has said no extension before the season' },
      { n: 'Sam LaPorta', p: 'TE', tier: 4, deal: 'Final year of his rookie deal — elite per-route numbers when healthy' },
      { n: 'Kyler Murray', p: 'QB', tier: 5, deal: '1-yr prove-it in Minnesota after the ARI release' },
    ] },
];
// Why a pick was interesting beyond its board rank: the contract angle it fits
// (💰 just paid / 🔥 contract year) and whether it was on the Draft-Turn Plan.
// Powers the mock draft's post-draft footnotes — a "-13 reach" on a guy you
// deliberately targeted for a real reason isn't the same as a random reach.
function pickAngles(name) {
  const out = [];
  CONTRACT_WATCH.forEach((g) => {
    const p = (g.players || []).find((x) => keepNorm(x.n) === keepNorm(name));
    if (p) out.push({ icon: g.key === 'paid' ? '💰' : '🔥', color: g.color, kind: g.key === 'paid' ? 'Just paid' : 'Contract year', note: p.deal });
  });
  let planned = null;
  TURN_ROUNDS.forEach((rd) => {
    (rd.groups || []).forEach((grp) => {
      if (!planned && (grp.players || []).some((x) => keepNorm(x.n) === keepNorm(name))) {
        planned = { icon: '🎯', color: '#8fb0ff', kind: `Plan target · R${rd.r}`, note: grp.label };
      }
    });
  });
  if (!planned) {
    TURN_SLEEPERS.forEach((grp) => {
      if (!planned && (grp.players || []).some((x) => keepNorm(x.n) === keepNorm(name))) {
        planned = { icon: '🎯', color: '#8fb0ff', kind: 'Sleeper-pool target', note: grp.label };
      }
    });
  }
  if (planned) out.push(planned);
  return out;
}
// Owner's league scoring (edit here if the league settings change).
const NFL_SCORING = 'Half-PPR (0.5 per reception)';
const daysUntil = (iso) => Math.ceil((new Date(iso + 'T12:00:00') - new Date()) / 86400000);
// The kickoff day, written out. Derived, never typed: the NFL hero used to
// carry a hardcoded "Thu Sep 10" beside a countdown computed from
// NFL_KICKOFF, so the two could disagree — and in 2026 they did, because the
// opener was a Wednesday.
const kickoffLabel = () => new Date(NFL_KICKOFF + 'T12:00:00')
  .toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

function renderFantasyFootball() {
  const box = $('#fantasy-football');
  if (!box) return;
  // Clean out any kept player a pre-v173 auto-fill left behind. Runs every
  // render, but it's a no-op once the board is clean, and it has to run here
  // rather than once at boot because the board is also editable by hand.
  const pruned = pruneKeptFromBoard();
  if (pruned.length) fanState.bdPruned = pruned;
  const board = loadNflBoard();
  const filter = fanState.nflFilter || 'ALL';
  // First open with an empty board: pull ESPN's real draft rankings once, then
  // re-render. Guarded so re-renders (filter/tier taps) don't re-fetch.
  if (!board.length && !fanState.nflRankTried) {
    fanState.nflRankTried = true;
    // Re-render ONLY if we're still on the Football sub-view — this resolves
    // async (network + fallback), and without the guard a late resolution would
    // repaint football content over the baseball view the user switched to.
    autoFillNflBoard().then((r) => { if (r.ok && fanState.sport === 'football') renderFantasyFootball(); });
  }
  const kick = daysUntil(NFL_KICKOFF);
  const status = kick > 0
    ? `<span class="pp-big">${kick}</span> day${kick === 1 ? '' : 's'} until Week 1 kickoff`
    : (kick === 0 ? '<span class="pp-big">🏈</span> Kickoff is today!' : 'Season underway — live league sync will light up here.');

  const tl = NFL_DATES.map(([label, iso]) => {
    const n = daysUntil(iso);
    const when = n > 0 ? `in ${n}d` : (n === 0 ? 'today' : 'done');
    const cls = n > 0 ? '' : (n === 0 ? ' now' : ' past');
    const md = new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `<div class="tl-row${cls}"><span class="tl-date">${md}</span><span class="tl-label">${esc(label)}</span><span class="tl-when">${when}</span></div>`;
  }).join('');

  const shown = board.filter((p) => filter === 'ALL' || p.pos === filter)
    .sort((a, b) => (a.pos === b.pos ? (a.tier - b.tier || a.name.localeCompare(b.name)) : NFL_POS.indexOf(a.pos) - NFL_POS.indexOf(b.pos)));
  const boardHTML = shown.length
    ? shown.map((p) => `<div class="bd-row"><select class="bd-tier-sel t${p.tier}" data-name="${esc(p.name)}" aria-label="Tier for ${esc(p.name)}">${[1, 2, 3, 4, 5].map((t) => `<option value="${t}"${t === p.tier ? ' selected' : ''}>T${t}</option>`).join('')}</select><span class="bd-name">${esc(p.name)}</span><span class="bd-pos">${esc(p.pos)}</span><button class="bd-rm" data-name="${esc(p.name)}" aria-label="Remove ${esc(p.name)}">×</button></div>`).join('')
    : '<div class="muted" style="padding:8px 2px">No targets yet — add players below, or tap a suggestion.</div>';

  const rMeta = loadNflRankMeta();
  const rankNote = (!rMeta
    ? "Tap to pre-fill the board from real fantasy draft ranks (then edit tiers freely)."
    : (rMeta.source === 'builtin'
      ? "Pre-filled from a built-in ranked board (ESPN live ranks weren't reachable). Tiers are editable — tap to add any missing names."
      : "Ranked from ESPN's real fantasy draft ranks. Tiers are editable — tap to add any missing names."))
    + " League keepers are never added — they don't enter the draft."
    + (fanState.bdPruned && fanState.bdPruned.length
      ? ` <b style="color:#e0655f">Removed ${fanState.bdPruned.length} kept player${fanState.bdPruned.length === 1 ? '' : 's'}</b> an earlier auto-fill had added: ${fanState.bdPruned.map((n) => esc(n)).join(', ')}.`
      : '');
  const filterChips = ['ALL', 'QB', 'RB', 'WR', 'TE'].map((f) =>
    `<button class="chip${f === filter ? ' active' : ''}" data-filter="${f}">${f === 'ALL' ? 'All' : f}</button>`).join('');
  const sugg = Object.entries(NFL_SUGGEST).map(([pos, names]) =>
    `<div class="pp-sugg-row"><span class="pp-sugg-pos">${pos}</span>${names.map((n) =>
      `<button class="chip sm" data-add="${esc(n)}" data-pos="${pos}">${esc(n)}</button>`).join('')}</div>`).join('');

  // 🎯 Draft-Turn Plan — round-by-round plan, each round a collapsed
  // tap-to-expand <details> row (native, no JS wiring; inline styles so it
  // always renders regardless of stylesheet state — see the v74 note).
  const tierColor = { 1: '#3ad29f', 2: '#d9b341', 3: '#8fb0ff', 4: '#c9a2e8', 5: '#9fb3c8' };
  // A target that another team has KEPT can't be drafted — render it struck
  // through with who holds it, so a stale plan can't send you hunting a player
  // who was never going to be there.
  const tpGroup = (g) => `
    <div style="margin:8px 0">
      <div style="font-size:12px;font-weight:700;color:${tierColor[g.tier] || 'var(--muted)'};margin-bottom:5px">${esc(g.label)}</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">${g.players.map((pl) => {
        const k = keptEntry(pl.n);
        if (k) return `<span style="display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border:1px dashed var(--line);border-radius:999px;font-size:12.5px;background:transparent;opacity:.6"><b style="text-decoration:line-through">${esc(pl.n)}</b><span style="color:var(--muted);font-size:11px">🔒 ${esc(k.you ? 'your keeper' : k.team)}</span></span>`;
        return `<span style="display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border:1px solid var(--line);border-radius:999px;font-size:12.5px;background:var(--card)"><b>${esc(pl.n)}</b><span style="color:var(--muted);font-size:11px">${esc(pl.p)}</span></span>`;
      }).join('')}</div>
    </div>`;
  const tpSummary = (left, pick, tag) => `
    <summary class="tp-sum" style="display:flex;align-items:center;gap:8px;padding:11px 12px;cursor:pointer;list-style:none;min-height:44px;box-sizing:border-box">
      <b style="font-size:13px;flex:none">${left}</b>
      <span style="color:var(--muted);font-size:11.5px;font-variant-numeric:tabular-nums;flex:none">${esc(pick)}</span>
      <span style="flex:1;font-size:12.5px;font-weight:700;min-width:0">${esc(tag)}</span>
      <span class="tp-chev" style="color:var(--muted);flex:none">▸</span></summary>`;
  const turnPlanHTML = TURN_ROUNDS.map((rd) => {
    if (rd.keeper) return `
      <div style="display:flex;align-items:center;gap:8px;padding:10px 12px;margin:6px 0;border:1px dashed var(--line);border-radius:10px;font-size:12.5px;background:var(--card)">
        <b style="font-size:13px;flex:none">R${rd.r}</b>
        <span style="color:var(--muted);font-size:11.5px;font-variant-numeric:tabular-nums;flex:none">${esc(rd.pick)}</span>
        <span style="flex:1;min-width:0">🔒 Keeper — <b>${esc(rd.keeper)}</b> <span style="color:var(--muted);font-size:11px">${esc(rd.kpos)}</span></span>
      </div>`;
    return `
      <details class="tp-r" style="margin:6px 0;border:1px solid var(--line);border-radius:10px;background:var(--card)">
        ${tpSummary('R' + rd.r, rd.pick, rd.tag)}
        <div style="padding:0 12px 10px">
          ${rd.note ? `<div style="font-size:11.5px;color:var(--muted)">${esc(rd.note)}</div>` : ''}
          ${rd.groups.map(tpGroup).join('')}
        </div>
      </details>`;
  }).join('') + `
      <details class="tp-r" style="margin:6px 0;border:1px solid var(--line);border-radius:10px;background:var(--card)">
        ${tpSummary('R12+', '#135+', '😴 late-round sleepers')}
        <div style="padding:0 12px 10px">
          <div style="font-size:11.5px;color:var(--muted)">Picks #135 · #154 · #159 · #178 (R11 #130 goes to your Maye keeper) — draft whoever's left, in group order.</div>
          ${TURN_SLEEPERS.map(tpGroup).join('')}
        </div>
      </details>`;

  // 💰 Contract Angle — one row per player (name · pos · the deal detail),
  // grouped paid vs contract-year. Inline styles per the v74 lesson.
  const contractHTML = CONTRACT_WATCH.map((g) => `
    <div style="margin:10px 0 14px">
      <div style="font-size:12.5px;font-weight:700;color:${g.color};margin-bottom:3px">${esc(g.label)}</div>
      <div style="font-size:11.5px;color:var(--muted);margin-bottom:7px">${esc(g.note)}</div>
      ${g.players.map((pl) => `
        <div style="display:flex;align-items:baseline;gap:8px;padding:7px 10px;margin:4px 0;border:1px solid var(--line);border-radius:10px;background:var(--card);flex-wrap:wrap">
          <b style="font-size:13px;flex:none">${esc(pl.n)}</b>
          <span style="color:var(--muted);font-size:11px;flex:none">${esc(pl.p)}</span>
          <span style="flex:1;min-width:180px;font-size:11.5px;color:var(--muted)">${esc(pl.deal)}</span>
        </div>`).join('')}
    </div>`).join('');

  // 🔒 League Keepers — the whole league in real draft order, so it reads like
  // the draft room: who picks where, what they've locked up, and who hasn't
  // reported. Keep-the-round means a keeper costs that team that round's pick.
  const keepersOf = (team) => LEAGUE_KEEPERS.filter((k) => k.team === team).sort((a, b) => a.r - b.r);
  const keeperHTML = LEAGUE_ORDER.map((t) => {
    const ks = t.team ? keepersOf(t.team) : [];
    const body = !t.team
      ? '<span style="font-size:11.5px;color:var(--muted)">keepers not reported yet</span>'
      : ks.length
        ? ks.map((k) => `<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 9px;margin:2px 3px 2px 0;border:1px solid var(--line);border-radius:999px;font-size:12px;background:var(--card)"><b>${esc(k.n)}</b><span style="color:var(--muted);font-size:11px">${esc(k.p)} · R${k.r}</span></span>`).join('')
        : '<span style="font-size:11.5px;color:var(--muted)">no keepers</span>';
    return `
      <div style="display:flex;gap:9px;padding:9px 10px;margin:4px 0;border:1px solid ${t.you ? 'var(--accent)' : 'var(--line)'};border-radius:10px;background:var(--card);align-items:flex-start">
        <b style="font-size:12.5px;flex:none;width:22px;text-align:right;color:var(--muted);font-variant-numeric:tabular-nums">${t.slot}</b>
        <div style="flex:1;min-width:0">
          <div style="font-size:12.5px;font-weight:700;margin-bottom:3px">${esc(t.mgr)}${t.you ? ' <span style="color:var(--accent);font-weight:600">— you</span>' : ''}${t.team ? ` <span style="color:var(--muted);font-weight:500;font-size:11px">${esc(t.team)}</span>` : ''}</div>
          <div>${body}</div>
        </div>
      </div>`;
  }).join('');
  // Who actually picks between your two turn picks (snake: R1 …10,11,12 →
  // R2 12,11,10). Knowing their keepers tells you what they still NEED.
  const missingFromPool = keepersMissingFromPool();
  const turnFoes = [11, 12].map((s) => LEAGUE_ORDER.find((t) => t.slot === s)).filter(Boolean);
  const turnInsight = turnFoes.map((t) => {
    const ks = t.team ? keepersOf(t.team) : [];
    const pos = [...new Set(ks.map((k) => k.p))];
    return `<b>${esc(t.mgr)}</b> ${ks.length ? `has ${esc(pos.join('/'))} locked (${ks.map((k) => esc(k.n)).join(', ')})` : 'hasn\'t reported keepers'}`;
  }).join(' · ');

  const liveOn = !!(fanState.cfg && fanState.cfg.football);
  box.innerHTML = `
    ${liveOn ? '<div style="margin-bottom:10px"><button id="pp-live" class="fan-btn ghost">← Back to live league</button></div>' : ''}
    <div class="setup-card pp-hero">
      <div class="pp-kicker">🏈 NFL Fantasy — ${liveOn ? 'Draft Tools' : 'Preseason Prep'}</div>
      <div class="pp-count">${status}</div>
      <div class="pp-scoring">🏆 League scoring: <b>${esc(NFL_SCORING)}</b></div>
      <div class="muted" style="margin-top:8px">${liveOn ? 'Your live league is connected — tap “Back to live league” for matchups, standings & roster. These draft tools stay here year-round.' : 'Your live ESPN league — matchups, roster, standings — will sync here once the season starts and the league is connected. Until then, get your draft ready below.'}</div>
    </div>

    <h2 class="section-title">📰 Fantasy Advice</h2>
    <div class="muted" style="font-size:11.5px;margin:2px 0 8px">Latest draft strategy, sleepers and waiver advice from <b>FantasyPros</b>, pulled through the backend (their site can't be read from the browser). Opens on their site.</div>
    <div id="pp-articles"></div>

    <h2 class="section-title">Team Research</h2>
    <div id="tr-nav" class="tr-nav"></div>
    <div class="tr-bar"><label for="tr-team">Team</label><select id="tr-team"><option>Loading teams…</option></select></div>
    <div class="muted" style="font-size:11.5px;margin:2px 0 8px">Projected offensive fantasy starters from the latest depth chart (QB · RB · WR · TE). Tap a player for more info.</div>
    <div id="tr-content" class="tr-content"></div>

    <h2 class="section-title">🔒 League Keepers &amp; Draft Order</h2>
    <div class="muted" style="font-size:11.5px;margin:2px 0 8px">The league in draft order — <b>${LEAGUE_KEEPERS.length} players off the board</b>, ${LEAGUE_TEAMS_OUT ? `from ${LEAGUE_TEAMS_IN} of ${LEAGUE_TEAMS_TOTAL} teams <b>(${LEAGUE_TEAMS_OUT} still to report)</b>` : `<b>all ${LEAGUE_TEAMS_TOTAL} teams reported</b>`}. Keep-the-round: a keeper costs that team that round's pick, so R1–R2 stay full while this much talent is gone — the board at your <b>1.10</b> is <b>deeper than a normal draft</b>.</div>
    <div class="setup-card" style="padding:12px 14px">${keeperHTML}
      ${missingFromPool.length ? `<div style="margin-top:10px;padding:9px 11px;border:1px dashed #e0655f;border-radius:10px;font-size:11.5px;line-height:1.5">
        <b style="color:#e0655f">⚠️ Not on the mock-draft board:</b> ${missingFromPool.map((k) => `<b>${esc(k.n)}</b>`).join(', ')}. The sim still places ${missingFromPool.length > 1 ? 'them' : 'him'} as ${missingFromPool.length > 1 ? 'keepers' : 'a keeper'}, but with no pro team and a bottom-of-board rank — add to <code>MOCK_POOL_RAW</code> to fix.
      </div>` : ''}
      <div style="margin-top:10px;padding:9px 11px;border:1px dashed var(--gold);border-radius:10px;font-size:11.5px;line-height:1.5">
        <b style="color:var(--gold)">🔄 Your turn (1.10 → 2.15):</b> only <b>4 picks</b> happen in between, from just two managers — ${turnInsight}. Read what they still need to guess what survives back to you.
      </div>
    </div>

    <h2 class="section-title">🎯 Draft-Turn Plan</h2>
    <div class="muted" style="font-size:11.5px;margin:2px 0 8px">Your full draft from <b>slot 10</b> (12-team half-PPR snake; keepers <b>McBride R7</b> + <b>Maye R11</b> — Kyren goes back in the pool). Tap a round to expand its targets — R12+ is the sleeper pool.</div>
    <div class="setup-card" style="padding:12px 14px">${turnPlanHTML}
      <div style="margin-top:10px"><button id="tp-add" class="fan-btn">⭐ Add these targets to my board</button> <span id="tp-note" class="muted" style="font-size:11.5px"></span></div>
    </div>

    <h2 class="section-title">💰 Contract Angle</h2>
    <div class="muted" style="font-size:11.5px;margin:2px 0 8px">Follow the money: guys who just got <b>paid big</b> (the team is committing volume) and guys in a <b>contract year</b> with everything to play for. Verified this offseason — an extension moves a player up a group.</div>
    <div class="setup-card" style="padding:12px 14px">${contractHTML}
      <div style="margin-top:4px"><button id="cw-add" class="fan-btn">⭐ Add contract targets to my board</button> <span id="cw-note" class="muted" style="font-size:11.5px"></span></div>
    </div>

    <h2 class="section-title">My Draft Board</h2>
    <details class="tp-r" id="bd-wrap"${fanState.bdOpen ? ' open' : ''} style="border:1px solid var(--line);border-radius:10px;background:var(--card);margin-bottom:4px">
      <summary class="tp-sum" style="display:flex;align-items:center;gap:8px;padding:11px 12px;cursor:pointer;list-style:none;min-height:44px;box-sizing:border-box">
        <b style="font-size:13px;flex:none">📋 ${board.length} player${board.length === 1 ? '' : 's'}</b>
        <span style="flex:1;font-size:11.5px;color:var(--muted);min-width:0">tap to ${fanState.bdOpen ? 'collapse' : 'open'} · add, re-tier, filter</span>
        <span class="tp-chev" style="color:var(--muted);flex:none">▸</span>
      </summary>
      <div style="padding:0 12px 12px">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
          <button id="bd-autofill" class="fan-btn">⚡ Auto-fill ESPN rankings</button>
          <span id="bd-rank-note" class="muted" style="font-size:11.5px">${rankNote}</span>
        </div>
        <div class="chips" style="margin-bottom:10px">${filterChips}</div>
        <div class="bd-list">${boardHTML}</div>
        <div class="muted" style="font-size:11px;margin:4px 0 0">Tap a player's <b>tier</b> dropdown to re-rank them; the board re-sorts by position then tier.</div>
        <div class="pp-add">
          <input id="bd-name" type="text" placeholder="Add a player…" autocomplete="off" />
          <select id="bd-pos">${NFL_POS.map((p) => `<option>${p}</option>`).join('')}</select>
          <select id="bd-tier">${[1, 2, 3, 4, 5].map((t) => `<option value="${t}"${t === 3 ? ' selected' : ''}>Tier ${t}</option>`).join('')}</select>
          <button id="bd-add" class="fan-btn">Add</button>
        </div>
        <div class="muted" style="font-size:12px;margin:12px 0 6px">Quick add — popular names to start (tap to add, then edit freely; not a ranking):</div>
        ${sugg}
      </div>
    </details>

    <h2 class="section-title">Prep Tips</h2>
    <ul class="pp-tips">
      <li>Your league is <b>half-PPR</b> (0.5/reception) — a middle ground: pass-catching backs and slot receivers get a modest bump, but volume and TDs still rule. Value receptions; don't over-chase them.</li>
      <li>Plan the early rounds as <b>tiers</b>, not exact names — your slot and position runs will move the board.</li>
      <li>Track <b>bye weeks</b> so you don't stack too many starters on the same week.</li>
      <li>Don't reach for <b>QB or TE</b> early unless it's a truly elite one — both are deep.</li>
      <li><b>Handcuff</b> your stud RB late, and save a bench spot for a Week-1 waiver dart.</li>
    </ul>

    <h2 class="section-title">Offseason Timeline</h2>
    <div class="tl-list">${tl}</div>
    <div class="muted" style="font-size:11px;margin-top:6px">Expected 2026 dates — may shift when the official calendar is set.</div>`;

  const addPlayer = (name, pos, tier) => {
    name = (name || '').trim();
    if (!name) return;
    const list = loadNflBoard();
    if (list.some((p) => p.name.toLowerCase() === name.toLowerCase())) return;
    list.push({ name, pos, tier });
    fanState.bdOpen = true;
    saveNflBoard(list);
    renderFantasyFootball();
  };
  // Remember whether the Draft Board is expanded — every edit (add, remove,
  // re-tier, filter, auto-fill) re-renders the view, and collapsing the board
  // out from under you mid-edit would be maddening.
  const bdWrap = box.querySelector('#bd-wrap');
  if (bdWrap) bdWrap.addEventListener('toggle', () => { fanState.bdOpen = bdWrap.open; });
  box.querySelectorAll('[data-filter]').forEach((b) => (b.onclick = () => { fanState.bdOpen = true; fanState.nflFilter = b.dataset.filter; renderFantasyFootball(); }));
  box.querySelectorAll(".bd-rm").forEach((b) => (b.onclick = () => { fanState.bdOpen = true; saveNflBoard(loadNflBoard().filter((p) => p.name !== b.dataset.name)); renderFantasyFootball(); }));
  box.querySelectorAll('.bd-tier-sel').forEach((s) => (s.onchange = () => {
    const list = loadNflBoard();
    const pl = list.find((p) => p.name === s.dataset.name);
    if (pl) { pl.tier = Number(s.value) || pl.tier; fanState.bdOpen = true; saveNflBoard(list); renderFantasyFootball(); }
  }));
  box.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => addPlayer(b.dataset.add, b.dataset.pos, 3)));
  const addBtn = box.querySelector('#bd-add');
  if (addBtn) addBtn.onclick = () => addPlayer(box.querySelector('#bd-name').value, box.querySelector('#bd-pos').value, Number(box.querySelector('#bd-tier').value) || 3);
  const afBtn = box.querySelector('#bd-autofill');
  if (afBtn) afBtn.onclick = async () => {
    afBtn.disabled = true; afBtn.textContent = '⚡ Loading…';
    const r = await autoFillNflBoard();
    if (r.ok) { renderFantasyFootball(); return; } // re-render rebuilds the button
    const note = box.querySelector('#bd-rank-note');
    if (note) note.textContent = r.msg;
    afBtn.disabled = false; afBtn.textContent = '⚡ Auto-fill ESPN rankings';
  };
  // Merge every round's targets + the sleeper pool into the editable board
  // (non-destructive; tier = draft priority). Skips K/DST (board noise) and the
  // keepers (already rostered).
  const tpBtn = box.querySelector('#tp-add');
  if (tpBtn) tpBtn.onclick = () => {
    const list = loadNflBoard();
    const have = new Set(list.map((p) => (p.name || '').toLowerCase()));
    let added = 0;
    const groups = TURN_ROUNDS.flatMap((rd) => rd.groups || []).concat(TURN_SLEEPERS);
    let skipped = 0;
    groups.forEach((g) => g.players.forEach((pl) => {
      if (pl.p === 'K' || pl.p === 'DST') return;
      if (have.has(pl.n.toLowerCase())) return;
      if (keptEntry(pl.n)) { skipped++; return; } // kept by a league team — undraftable
      list.push({ name: pl.n, pos: pl.p, tier: g.tier });
      have.add(pl.n.toLowerCase());
      added++;
    }));
    const n = box.querySelector('#tp-note');
    if (added) {
      saveNflBoard(list);
      if (skipped) fanState.tpSkipped = skipped;
      renderFantasyFootball();
    } else if (n) {
      n.textContent = skipped
        ? `All draftable turn targets are already on your board (${skipped} skipped — kept by other teams).`
        : 'All turn targets are already on your board.';
    }
  };
  // Same non-destructive merge for the 💰 Contract Angle names (tier comes
  // from each player's entry; skips anyone already on the board).
  const cwBtn = box.querySelector('#cw-add');
  if (cwBtn) cwBtn.onclick = () => {
    const list = loadNflBoard();
    const have = new Set(list.map((p) => (p.name || '').toLowerCase()));
    let added = 0, skipped = 0;
    CONTRACT_WATCH.forEach((g) => g.players.forEach((pl) => {
      if (have.has(pl.n.toLowerCase())) return;
      // Same guard the turn-plan merge has had since v148 — a player another
      // team KEEPS never enters the draft, so putting him on the board is a
      // trap. (JSN, Achane, Puka and Chase Brown are all kept in this league.)
      if (keptEntry(pl.n)) { skipped++; return; }
      list.push({ name: pl.n, pos: pl.p, tier: pl.tier });
      have.add(pl.n.toLowerCase());
      added++;
    }));
    const n = box.querySelector('#cw-note');
    if (added) {
      if (skipped) fanState.cwSkipped = skipped;
      fanState.bdOpen = true;
      saveNflBoard(list); renderFantasyFootball();
    } else if (n) {
      n.textContent = skipped
        ? `All draftable contract targets are already on your board (${skipped} skipped — kept by other teams).`
        : 'All contract targets are already on your board.';
    }
  };
  const liveBtn = box.querySelector('#pp-live');
  if (liveBtn) liveBtn.onclick = () => { fanState.footballView = 'live'; renderFantasy(); };
  initTeamResearch();
  renderFantasyArticles();
}

// --- Fantasy: Team Research (any NFL team's projected offensive starters) ---
// Static ESPN NFL team ids (stable) so the picker never hangs on a network
// call — only each team's roster/depth loads on demand (same feeds the Eagles
// tab uses). Alphabetical by name.
const NFL_TEAM_LIST = [
  { id: '22', name: 'Arizona Cardinals' }, { id: '1', name: 'Atlanta Falcons' }, { id: '33', name: 'Baltimore Ravens' },
  { id: '2', name: 'Buffalo Bills' }, { id: '29', name: 'Carolina Panthers' }, { id: '3', name: 'Chicago Bears' },
  { id: '4', name: 'Cincinnati Bengals' }, { id: '5', name: 'Cleveland Browns' }, { id: '6', name: 'Dallas Cowboys' },
  { id: '7', name: 'Denver Broncos' }, { id: '8', name: 'Detroit Lions' }, { id: '9', name: 'Green Bay Packers' },
  { id: '34', name: 'Houston Texans' }, { id: '11', name: 'Indianapolis Colts' }, { id: '30', name: 'Jacksonville Jaguars' },
  { id: '12', name: 'Kansas City Chiefs' }, { id: '13', name: 'Las Vegas Raiders' }, { id: '24', name: 'Los Angeles Chargers' },
  { id: '14', name: 'Los Angeles Rams' }, { id: '15', name: 'Miami Dolphins' }, { id: '16', name: 'Minnesota Vikings' },
  { id: '17', name: 'New England Patriots' }, { id: '18', name: 'New Orleans Saints' }, { id: '19', name: 'New York Giants' },
  { id: '20', name: 'New York Jets' }, { id: '21', name: 'Philadelphia Eagles' }, { id: '23', name: 'Pittsburgh Steelers' },
  { id: '25', name: 'San Francisco 49ers' }, { id: '26', name: 'Seattle Seahawks' }, { id: '27', name: 'Tampa Bay Buccaneers' },
  { id: '10', name: 'Tennessee Titans' }, { id: '28', name: 'Washington Commanders' },
];

// Division quick-nav: 8 division chips → that division's 4 teams as chips.
const NFL_DIVISIONS = [
  ['AFC East', ['2', '15', '17', '20']], ['AFC North', ['33', '4', '5', '23']],
  ['AFC South', ['34', '11', '30', '10']], ['AFC West', ['7', '12', '13', '24']],
  ['NFC East', ['6', '19', '21', '28']], ['NFC North', ['3', '8', '9', '16']],
  ['NFC South', ['1', '29', '18', '27']], ['NFC West', ['22', '14', '25', '26']],
];
const NFL_NAME = Object.fromEntries(NFL_TEAM_LIST.map((t) => [t.id, t.name]));
const DIVISIONS = NFL_DIVISIONS.map(([name, ids]) => ({
  name, teams: ids.map((id) => ({ id, name: NFL_NAME[id], short: (NFL_NAME[id] || '').split(' ').pop() })),
}));
const divisionOf = (id) => (DIVISIONS.find((d) => d.teams.some((t) => t.id === id)) || DIVISIONS[0]).name;

function paintTeamNav() {
  const nav = $('#tr-nav');
  if (!nav) return;
  const cur = fanState.researchTeam;
  const activeDiv = fanState.researchDiv || (fanState.researchDiv = divisionOf(cur));
  const divs = DIVISIONS.map((d) => `<button class="chip sm tr-div${d.name === activeDiv ? ' active' : ''}" data-div="${esc(d.name)}">${esc(d.name)}</button>`).join('');
  const teams = (DIVISIONS.find((d) => d.name === activeDiv)?.teams || [])
    .map((t) => `<button class="chip sm tr-team-chip${t.id === cur ? ' active' : ''}" data-team="${t.id}">${esc(t.short)}</button>`).join('');
  nav.innerHTML = `<div class="tr-divs">${divs}</div><div class="tr-teams">${teams}</div>`;
  nav.querySelectorAll('[data-div]').forEach((b) => (b.onclick = () => { fanState.researchDiv = b.dataset.div; paintTeamNav(); }));
  nav.querySelectorAll('[data-team]').forEach((b) => (b.onclick = () => selectResearchTeam(b.dataset.team)));
}
function selectResearchTeam(id) {
  fanState.researchTeam = id;
  fanState.researchDiv = divisionOf(id);
  const sel = $('#tr-team');
  if (sel) sel.value = id;
  paintTeamNav();
  renderTeamResearch();
}
function initTeamResearch() {
  const sel = $('#tr-team');
  if (!sel) return;
  if (!fanState.researchTeam) fanState.researchTeam = '21'; // Eagles by default
  fanState.researchDiv = divisionOf(fanState.researchTeam);
  // Full list, grouped by division (keeps the dropdown but easier to scan).
  sel.innerHTML = DIVISIONS.map((d) => `<optgroup label="${esc(d.name)}">${d.teams
    .map((t) => `<option value="${t.id}"${t.id === fanState.researchTeam ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</optgroup>`).join('');
  sel.onchange = () => selectResearchTeam(sel.value);
  paintTeamNav();
  renderTeamResearch();
}

// Fantasy positions we surface as "starters", with how many start at each.
const FANTASY_STARTERS = { QB: 1, RB: 2, WR: 3, TE: 1 };
async function renderTeamResearch() {
  const c = $('#tr-content');
  if (!c) return;
  const id = fanState.researchTeam;
  if (!id) return;
  fanState.researchCache = fanState.researchCache || {};
  fanState.researchAthletes = fanState.researchAthletes || {};
  if (fanState.researchCache[id]) { paintResearch(c, fanState.researchCache[id]); return; }
  c.innerHTML = '<div class="muted">Loading projected starters…</div>';
  const [rosterR, dcR, newsR] = await Promise.all([
    fetchJSON(`${SITE}/football/nfl/teams/${id}/roster`, 12 * 3600000).catch(() => null),
    fbSeasonData((y) => `${FBCORE}/seasons/${y}/teams/${id}/depthcharts`, 24 * 3600000,
      (d) => (d.items || []).length).then((r) => r.data),
    fetchJSON(`${SITE}/football/nfl/news?team=${id}`, 30 * 60000).catch(() => null),
  ]);
  const idMap = {};
  (rosterR?.athletes || []).forEach((grp) => (grp.items || []).forEach((a) => { if (a.id) { idMap[a.id] = a; fanState.researchAthletes[a.id] = a; } }));
  const groups = {};
  (dcR?.items || []).forEach((u) => Object.values(u.positions || {}).forEach((pos) => {
    const label = (pos.position?.abbreviation || '').toUpperCase();
    if (!FANTASY_STARTERS[label] || groups[label]) return;
    const players = (pos.athletes || []).sort((a, b) => (a.rank || 99) - (b.rank || 99))
      .map((a) => idMap[refId(a.athlete?.$ref)]).filter(Boolean);
    if (players.length) groups[label] = players;
  }));
  // Fallback: derive by roster position if the depth chart is unavailable.
  let fallback = false;
  if (!Object.keys(groups).length && Object.keys(idMap).length) {
    fallback = true;
    Object.values(idMap).forEach((a) => {
      const p = (a.position?.abbreviation || '').toUpperCase();
      if (FANTASY_STARTERS[p]) (groups[p] = groups[p] || []).push(a);
    });
  }
  // ESPN team news → match a recent headline to each shown player (real beat
  // context: injuries, "first-team reps", "named starter", IR moves, etc.).
  // Keep the raw ESPN article objects so the player modal can show an in-app
  // summary (openNewsSummary) instead of linking out.
  const articles = (newsR?.articles || []).filter((a) => a.headline);
  fanState.researchNews = fanState.researchNews || {};
  const news = {};
  const shown = [];
  Object.entries(groups).forEach(([pos, arr]) => arr.slice(0, FANTASY_STARTERS[pos] + 3).forEach((a) => shown.push(a)));
  shown.forEach((a) => { const n = playerNews(a, articles); if (n) { news[a.id] = n; fanState.researchNews[a.id] = n; } });

  const data = { groups, error: !Object.keys(groups).length, fallback, news };
  fanState.researchCache[id] = data;
  if (fanState.researchTeam === id) paintResearch(c, data);
}

// Most recent team-news article that mentions this player + a role/injury
// signal, if any. Matching is deliberately conservative to avoid false hits.
const NEWS_DOWNGRADE = ['out for the season', 'season-ending', 'injured reserve', 'placed on ir', 'to ir', 'ruled out', 'will miss', 'expected to miss', 'suspended', 'carted off', 'torn ', 'acl', 'achilles', 'undergo surgery', 'out indefinitely'];
const NEWS_PROMOTE = ['first-team', 'first team', 'expected to start', 'named the starter', 'named starter', 'will start', 'gets the start', 'starting job', 'taking over', 'promoted to', 'ahead of', 'atop the depth', 'first string'];
function classifyNews(text) {
  if (NEWS_DOWNGRADE.some((k) => text.includes(k))) return 'downgrade';
  if (NEWS_PROMOTE.some((k) => text.includes(k))) return 'promote';
  return 'note';
}
// Normalize for name matching: drop periods/apostrophes (so "A.J."→"aj",
// "De'Von"→"devon"), turn other punctuation into spaces, collapse whitespace.
const newsNorm = (s) => (s || '').toLowerCase().replace(/[.'’]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
function playerNews(a, articles) {
  const fullN = newsNorm(a.displayName);
  const lastN = newsNorm(lastName(a.displayName));
  if (!fullN || !lastN) return null;
  for (const art of articles) { // articles arrive newest-first
    const raw = (art.headline || '') + ' ' + (art.description || '');
    const T = ` ${newsNorm(raw)} `;
    // Require the FULL name (word-bounded); allow last-name-only ONLY when it's
    // distinctive (≥6 chars) — this stops common-word surnames like "Price",
    // "Love", "Green", "Chase" from matching generic article words.
    const hit = T.includes(` ${fullN} `) || (lastN.length >= 6 && T.includes(` ${lastN} `));
    if (!hit) continue;
    return { headline: art.headline, when: art.published, signal: classifyNews(raw.toLowerCase()), article: art };
  }
  return null;
}

// Active injury label for an athlete (from the roster object), if any.
const injOf = (a) => a?.injuries?.find((i) => i.status && i.status !== 'Active')?.status || '';
// 0 healthy · 1 questionable · 2 doubtful · 3 out/IR/suspended.
function injSeverity(status) {
  const s = (status || '').toLowerCase();
  if (!s) return 0;
  if (/out|reserve|\bir\b|suspend|\bpup\b|non-football/.test(s)) return 3;
  if (/doubtful/.test(s)) return 2;
  if (/questionable|day-to-day/.test(s)) return 1;
  return 0;
}
// Estimated chance a backup takes over the starting job this season. Heuristic,
// NOT a real probability: base rate by position × depth-rank decay × the
// starter's injury severity × the starter's age (older = more likely replaced).
const POS_BASE = { QB: 9, RB: 30, WR: 16, TE: 13 };
const rankDecay = (d) => (d <= 1 ? 1 : d === 2 ? 0.42 : d === 3 ? 0.18 : 0.08);
const sevMult = (sev) => [1, 1.5, 2.3, 3.4][sev] || 1;
function ageMult(pos, age) {
  if (!age) return 1;
  if (pos === 'RB') return age >= 31 ? 1.7 : age >= 29 ? 1.4 : age >= 27 ? 1.15 : 1;
  if (pos === 'WR') return age >= 32 ? 1.4 : age >= 30 ? 1.2 : 1;
  if (pos === 'QB') return age >= 37 ? 1.4 : age >= 35 ? 1.2 : 1;
  if (pos === 'TE') return age >= 33 ? 1.4 : age >= 31 ? 1.2 : 1;
  return 1;
}
function stealOdds(pos, depth, starters, backup) {
  const worstSev = Math.max(0, ...starters.map((s) => injSeverity(injOf(s))));
  const oldest = Math.max(0, ...starters.map((s) => s.age || 0));
  let pct = (POS_BASE[pos] || 12) * rankDecay(depth) * sevMult(worstSev) * ageMult(pos, oldest);
  if (injOf(backup)) pct *= 0.4; // a hurt backup is itself less able to step in
  pct = Math.round(pct);
  if (depth === 1) { // primary backup gets a floor when the starter is hurt
    if (worstSev === 3) pct = Math.max(pct, 75);
    else if (worstSev === 2) pct = Math.max(pct, 55);
    else if (worstSev === 1) pct = Math.max(pct, 36);
  }
  pct = Math.max(2, Math.min(94, pct));
  const note = worstSev >= 1 ? 'starter banged up' : ageMult(pos, oldest) > 1.15 ? 'aging starter' : (pos === 'RB' ? 'committee risk' : 'depth');
  return { pct, note, cls: pct >= 45 ? 'hi' : pct >= 22 ? 'mid' : 'lo' };
}

function paintResearch(c, data) {
  if (data.error) { c.innerHTML = '<div class="muted">Depth chart unavailable for this team right now.</div>'; return; }
  fanState.researchRole = fanState.researchRole || {}; // per-athlete depth-chart role, read by the player modal's 2026 outlook
  const order = ['QB', 'RB', 'WR', 'TE'];
  const POSNAME = { QB: 'Quarterback', RB: 'Running Back', WR: 'Wide Receiver', TE: 'Tight End' };
  const avatar = (a) => a.headshot?.href
    ? `<img src="${esc(a.headshot.href)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'tr-ph',textContent:'${esc((a.position?.abbreviation || '').slice(0, 3))}'}))">`
    : `<span class="tr-ph">${esc((a.position?.abbreviation || '').slice(0, 3))}</span>`;
  const newsIcon = (sig) => (sig === 'downgrade' ? '🔻' : sig === 'promote' ? '🔼' : '🗞');
  const row = (a, starter, odds, nw) => {
    const inj = injOf(a);
    const bits = [starter ? 'Projected starter' : 'Backup', a.jersey ? '#' + esc(a.jersey) : '', inj ? '🩹 ' + esc(inj) : '', odds ? esc(odds.note) : ''].filter(Boolean);
    const right = odds
      ? `<span class="tr-odds ${odds.cls}" title="Estimated chance to take over the starting job">${odds.pct}%<small>to start</small></span>`
      : '<span class="tr-arrow">›</span>';
    const newsLine = nw ? `<span class="tr-news">${newsIcon(nw.signal)} ${esc(nw.headline)}</span>` : '';
    return `<button class="tr-player${starter ? ' starter' : ''}${nw && nw.signal !== 'note' ? ' news' : ''}" data-aid="${esc(a.id)}">
      ${avatar(a)}
      <span class="tr-info"><span class="tr-name">${esc(a.displayName)}</span><span class="tr-meta">${bits.join(' · ')}</span>${newsLine}</span>
      ${right}</button>`;
  };
  const nwOf = (a) => data.news && data.news[a.id];
  c.innerHTML = order.filter((p) => data.groups[p]).map((pos) => {
    const n = FANTASY_STARTERS[pos];
    const starters = data.groups[pos].slice(0, n);
    const backups = data.groups[pos].slice(n, n + 3);
    const starterDown = starters.some((s) => nwOf(s) && nwOf(s).signal === 'downgrade');
    return `<div class="tr-pos"><div class="tr-pos-h">${POSNAME[pos]}</div>`
      + starters.map((a) => {
        fanState.researchRole[a.id] = { pos, starter: true, slots: n };
        return row(a, true, null, nwOf(a));
      }).join('')
      + backups.map((a, i) => {
        const o = stealOdds(pos, i + 1, starters, a);
        const nw = nwOf(a);
        let { pct, note } = o;
        if (starterDown && i === 0) { pct = Math.max(pct, 80); note = 'starter sidelined (news)'; }
        if (nw && nw.signal === 'promote') { pct = Math.max(pct, i === 0 ? 66 : 46); note = 'beat buzz: first-team reps'; }
        pct = Math.min(94, pct);
        const cls = pct >= 45 ? 'hi' : pct >= 22 ? 'mid' : 'lo';
        fanState.researchRole[a.id] = { pos, starter: false, depth: i + 1, slots: n, pct };
        return row(a, false, { pct, note, cls }, nw);
      }).join('')
      + '</div>';
  }).join('')
    + '<div class="muted" style="font-size:11px;margin-top:6px">“% to start” is our estimate from depth-chart rank, the starter’s injury status, age &amp; recent ESPN news — not a real probability.'
    + (data.fallback ? ' Depth order unavailable, so it’s roster-by-position here.' : '') + '</div>';
  c.querySelectorAll('.tr-player').forEach((b) => (b.onclick = () => openPlayerModal(b.dataset.aid)));
}

// --- Player health (live) + 2026 outlook -----------------------------------
// ESPN's common-v3 athlete card carries much richer injury objects than the
// roster feed: status + body part/detail/side + an expected return date + a
// written beat-report comment. Same CORS-open ESPN family as SITE. The modal
// paints instantly from the roster injury, then this refreshes it live;
// unreachable → the roster read stands, honestly labeled.
const WEBAPI = 'https://site.web.api.espn.com/apis/common/v3/sports';
async function athleteHealth(aid) {
  const r = await fetchJSON(`${WEBAPI}/football/nfl/athletes/${aid}`, 15 * 60000);
  const ath = r?.athlete || r || {};
  const list = (ath.injuries || []).filter((i) => i && (i.status || i.longComment || i.shortComment));
  if (!list.length) return { status: 'Active', healthy: true, checked: true };
  const i = list[0]; // newest first
  const d = i.details || {};
  const side = d.side && !/not specified/i.test(d.side) ? ` (${d.side.toLowerCase()})` : '';
  return {
    status: i.status || 'Injured',
    healthy: false,
    type: d.type ? d.type + side : '',
    detail: d.detail && d.detail !== d.type ? d.detail : '',
    comment: i.longComment || i.shortComment || '',
    date: i.date || '',
    returnDate: d.returnDate || '',
    checked: true,
  };
}
// Date-only strings ("2026-10-01") parse as UTC midnight and can shift a day
// locally — anchor them to noon before formatting.
const fmtHDate = (s) => {
  if (!s) return '';
  const dt = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T12:00' : s);
  return isNaN(dt) ? '' : dt.toLocaleDateString([], { month: 'short', day: 'numeric' });
};
const healthSev = (h) => (h.healthy ? 0 : (injSeverity(h.status) || 1));
function healthCardHTML(h) {
  const sev = healthSev(h);
  const cls = sev >= 3 ? 'out' : sev >= 1 ? 'warn' : 'ok';
  const icon = sev >= 3 ? '🩹' : sev >= 1 ? '⚠️' : '✅';
  const src = h.checked ? 'live from ESPN' : h.failed ? 'from team roster (live check unreachable)' : 'from team roster · checking latest…';
  const meta = [h.returnDate ? 'Est. return ' + fmtHDate(h.returnDate) : '', h.date ? 'reported ' + fmtHDate(h.date) : '', src].filter(Boolean).join(' · ');
  return `<div class="pl-health ${cls}">
    <div class="pl-h-top"><span class="pl-h-pill">${icon} ${esc(h.status || 'Active')}</span>${h.type ? `<span class="pl-h-type">${esc(h.type)}${h.detail ? ' — ' + esc(h.detail) : ''}</span>` : ''}</div>
    ${h.comment ? `<div class="pl-h-desc">${esc(h.comment)}</div>` : (sev === 0 ? '<div class="pl-h-desc">No injuries reported.</div>' : '')}
    <div class="pl-h-meta">${esc(meta)}</div>
  </div>`;
}
// Short auto-generated 2026 fantasy read: depth-chart role + age curve +
// health + news signal. A heuristic, clearly labeled — not a scouting report.
function outlook2026(a, role, sev, nw) {
  const pos = (role?.pos || a.position?.abbreviation || '').toUpperCase();
  const posName = { QB: 'quarterback', RB: 'running back', WR: 'receiver', TE: 'tight end' }[pos] || 'the position';
  const age = a.age, exp = a.experience?.years;
  const s = [];
  if (role && !role.starter) {
    const slot = (role.slots || 1) + (role.depth || 1);
    if (role.pct >= 45) s.push(`Sits ${pos}${slot} on the depth chart but is one injury from a lead role — we estimate a ${role.pct}% shot at starter duties in 2026.`);
    else s.push(`Sits ${pos}${slot} on the depth chart (~${role.pct}% shot at the starting job by our estimate) — a watch-list name for 2026 unless the picture changes.`);
  } else if (role?.starter) {
    s.push(`Projected 2026 starter at ${posName} on the latest depth chart.`);
  }
  if (exp === 0) s.push('Rookie season ahead, so the range of outcomes is wide — early-season usage will tell the story.');
  else if (pos === 'RB' && age >= 29) s.push(`Age ${age} is real risk at running back — production at the position tends to fall off fast.`);
  else if (pos === 'WR' && age >= 31) s.push(`At ${age}, on the back side of the age curve for a receiver.`);
  else if (pos === 'TE' && age >= 32) s.push(`At ${age}, on the back side of the age curve at tight end.`);
  else if (pos === 'QB' && age >= 37) s.push(`At ${age}, age is the thing to watch — though quarterbacks tend to age gracefully.`);
  else if (age && ((pos === 'RB' && age <= 26) || (pos === 'WR' && age <= 28) || (pos === 'TE' && age <= 29) || (pos === 'QB' && age <= 33))) s.push(`At ${age}, squarely in the prime window for ${posName}.`);
  if (sev >= 3) s.push('The current injury designation is the swing factor — confirm the recovery timeline before investing a pick.');
  else if (sev >= 1) s.push('Carrying an injury tag — worth monitoring, not necessarily disqualifying.');
  if (nw?.signal === 'promote') s.push('Recent team news points the right way on the role — see the headline below.');
  else if (nw?.signal === 'downgrade') s.push('Recent team news is a red flag — read the latest headline below.');
  return s.slice(0, 3).join(' ') || `In the mix at ${posName} for 2026.`;
}

// --- Player modal → My Draft Board ----------------------------------------
// Team Research is where you're actually sizing a guy up, so the modal can put
// him straight onto the SAME on-device draft board the Fantasy → Football view
// edits (`sportshub:fantasy:nflboard`) — no scrolling back down to retype the
// name. Kept players are refused, not silently added: they can't be drafted.
const BOARD_POS = { QB: 'QB', RB: 'RB', HB: 'RB', FB: 'RB', WR: 'WR', TE: 'TE', K: 'K', PK: 'K', DEF: 'DST', DST: 'DST' };
const boardPosFor = (abbr) => BOARD_POS[(abbr || '').toUpperCase()] || 'FLEX';
// If he's already a Draft-Turn Plan target, add him at that group's tier so
// this button and "⭐ Add these targets to my board" agree; else neutral T3.
function planTierFor(name) {
  let t = null;
  TURN_ROUNDS.forEach((rd) => (rd.groups || []).forEach((g) => {
    if (t == null && (g.players || []).some((x) => keepNorm(x.n) === keepNorm(name))) t = g.tier;
  }));
  if (t == null) TURN_SLEEPERS.forEach((g) => {
    if (t == null && (g.players || []).some((x) => keepNorm(x.n) === keepNorm(name))) t = g.tier;
  });
  return t || 3;
}
const onBoard = (name) => loadNflBoard().find((p) => keepNorm(p.name) === keepNorm(name)) || null;

// Inline styles (see the v74 lesson) so the card renders regardless of
// stylesheet state.
function draftPlanHTML(name, pos) {
  const kept = keptEntry(name);
  const on = onBoard(name);
  const tier = on ? on.tier : planTierFor(name);
  const pills = pickAngles(name).map((x) =>
    `<span style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border:1px solid ${x.color};border-radius:999px;font-size:11px;font-weight:700;color:${x.color}">${x.icon} ${esc(x.kind)}</span>`).join('');
  const tierSel = `<select id="pl-bd-tier" aria-label="Tier" style="font:inherit;font-size:13px;padding:8px 10px;min-height:44px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--text)">${[1, 2, 3, 4, 5].map((t) => `<option value="${t}"${t === tier ? ' selected' : ''}>Tier ${t}</option>`).join('')}</select>`;
  let body;
  if (kept) {
    body = `<div style="padding:9px 11px;border:1px dashed #e0655f;border-radius:10px;font-size:12.5px;line-height:1.5">
      <b style="color:#e0655f">🔒 ${kept.you ? 'Your keeper' : 'Kept by ' + esc(kept.team)}</b> — costs round <b>R${kept.r}</b>, so he never enters the draft. Nothing to plan here.</div>`;
  } else if (on) {
    body = `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span style="font-size:13px;font-weight:700;color:var(--accent);flex:1;min-width:130px">✅ On your draft board</span>
        ${tierSel}
        <button id="pl-bd-rm" class="fan-btn ghost" type="button">Remove</button>
      </div>
      <div style="font-size:11px;color:var(--muted);margin-top:6px">Listed as <b>${esc(on.pos)}</b>. Change the tier here or on the board.</div>`;
  } else {
    body = `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        ${tierSel}
        <button id="pl-bd-add" class="fan-btn" type="button" style="flex:1;min-width:170px">⭐ Add to my draft board</button>
      </div>
      <div style="font-size:11px;color:var(--muted);margin-top:6px">Adds as <b>${esc(pos)}</b> — editable on the board any time.</div>`;
  }
  return `<div style="border:1px solid var(--line);border-radius:10px;background:var(--card);padding:10px 12px;margin-bottom:4px">
    ${pills ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">${pills}</div>` : ''}
    ${body}
    <div style="font-size:11px;color:var(--muted);font-weight:700;margin-top:7px">Saved on this device with your Fantasy → Football draft board.</div>
  </div>`;
}

async function openPlayerModal(aid) {
  const a = (fanState.researchAthletes || {})[aid];
  modal().classList.remove('hidden');
  const body = $('#modal-body');
  if (!a) { body.innerHTML = '<div class="muted" style="padding:20px">Player info unavailable.</div>'; return; }
  body.dataset.aid = String(aid);
  const head = a.headshot?.href;
  const exp = a.experience?.years;
  const bio = [
    ['Position', a.position?.displayName || a.position?.abbreviation],
    ['Age', a.age],
    ['Height', a.displayHeight],
    ['Weight', a.displayWeight],
    ['College', a.college?.name],
    ['Experience', exp != null ? (exp === 0 ? 'Rookie' : exp + ' yrs') : null],
  ].filter(([, v]) => v != null && v !== '');
  const inj = a.injuries?.find((i) => i.status && i.status !== 'Active');
  const rosterH = inj ? {
    status: inj.status,
    healthy: false,
    type: inj.details?.type || '',
    detail: inj.details?.detail && inj.details.detail !== inj.details.type ? inj.details.detail : '',
    comment: inj.longComment || inj.shortComment || '',
    date: inj.date || '',
    returnDate: inj.details?.returnDate || '',
  } : { status: 'Active', healthy: true };
  const role = (fanState.researchRole || {})[aid];
  const nw = (fanState.researchNews || {})[aid];
  // Canonical ESPN player URL (id + name slug) — the slugged URL universal-links
  // into the ESPN app, whereas a bare /id/N redirects and falls back to a browser.
  const slug = (a.displayName || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const espn = `https://www.espn.com/nfl/player/_/id/${esc(a.id)}/${esc(slug)}`;
  const nwWhen = nw?.when ? new Date(nw.when).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
  body.innerHTML = `
    <div class="pl-head">
      ${head ? `<img class="pl-shot" src="${esc(head)}" alt="" onerror="this.style.display='none'">` : ''}
      <div><div class="pl-name">${esc(a.displayName)}</div>
      <div class="pl-sub">${esc([a.position?.abbreviation, a.jersey ? '#' + a.jersey : ''].filter(Boolean).join(' · '))}</div></div>
    </div>
    <div class="md-section-title">Health Status</div>
    <div id="pl-health">${healthCardHTML(rosterH)}</div>
    <div class="md-section-title">2026 Outlook</div>
    <div class="pl-outlook"><span id="pl-outlook">${esc(outlook2026(a, role, healthSev(rosterH), nw))}</span>
      <div class="pl-o-note">Auto-generated from the depth chart, age &amp; injury data — not a scouting report.</div></div>
    <div class="md-section-title">Draft Plans</div>
    <div id="pl-draft"></div>
    ${nw ? `<div class="md-section-title">Latest News</div><button class="pl-news-card" id="pl-news-open" type="button"><div class="pl-news-h">${esc(nw.headline)}</div><div class="pl-news-w">${nwWhen ? esc(nwWhen) + ' · ' : ''}tap for in-app summary</div></button>` : ''}
    <div class="pl-bio">${bio.map(([k, v]) => `<div class="pl-b"><span class="pl-bk">${k}</span><span class="pl-bv">${esc(String(v))}</span></div>`).join('')}</div>
    <a class="fan-btn" href="${espn}" target="_blank" rel="noopener" style="display:inline-block;margin-top:14px;text-decoration:none">Full profile &amp; stats on ESPN ↗</a>`;
  if (nw?.article) {
    const btn = body.querySelector('#pl-news-open');
    if (btn) btn.onclick = () => openNewsSummary(nw.article, () => openPlayerModal(aid));
  }
  // Draft Plans card — repaints itself in place (so the modal doesn't jump)
  // and re-renders the prep view underneath, keeping the board count honest.
  const pname = a.displayName || '';
  const bpos = boardPosFor(role?.pos || a.position?.abbreviation);
  const paintPlan = () => {
    if (body.dataset.aid !== String(aid)) return;
    const host = body.querySelector('#pl-draft');
    if (!host) return;
    host.innerHTML = draftPlanHTML(pname, bpos);
    const tierSel = host.querySelector('#pl-bd-tier');
    const addBtn = host.querySelector('#pl-bd-add');
    const rmBtn = host.querySelector('#pl-bd-rm');
    // Keep the board (and its collapsed/expanded state) in sync behind the modal.
    // Only repaint when the prep view is what's actually mounted (#bd-wrap is
    // its board) — never over the live-league view.
    const sync = () => {
      fanState.bdOpen = true;
      const view = $('#fantasy-football');
      if (fanState.sport === 'football' && view && view.querySelector('#bd-wrap')) renderFantasyFootball();
    };
    if (addBtn) addBtn.onclick = () => {
      const list = loadNflBoard();
      if (!list.some((p) => keepNorm(p.name) === keepNorm(pname))) {
        list.push({ name: pname, pos: bpos, tier: Number(tierSel && tierSel.value) || 3 });
        saveNflBoard(list);
      }
      paintPlan(); sync();
    };
    if (rmBtn) rmBtn.onclick = () => {
      saveNflBoard(loadNflBoard().filter((p) => keepNorm(p.name) !== keepNorm(pname)));
      paintPlan(); sync();
    };
    if (tierSel && !addBtn) tierSel.onchange = () => {
      const list = loadNflBoard();
      const pl = list.find((p) => keepNorm(p.name) === keepNorm(pname));
      if (!pl) return;
      pl.tier = Number(tierSel.value) || pl.tier;
      saveNflBoard(list); paintPlan(); sync();
    };
  };
  paintPlan();
  // Live health refresh — only touch the DOM if this modal still shows this player.
  const repaint = (h) => {
    if (body.dataset.aid !== String(aid)) return;
    const box = body.querySelector('#pl-health');
    if (box) box.innerHTML = healthCardHTML(h);
    const o = body.querySelector('#pl-outlook');
    if (o) o.textContent = outlook2026(a, role, healthSev(h), nw);
  };
  athleteHealth(aid).then(repaint).catch(() => repaint({ ...rosterH, failed: true }));
}

// --- Fantasy: NFL mock draft (client-side snake draft vs CPU GMs) ----------
// Built-in SAMPLE big board (~100 players) — for practice, not live ADP.
const MOCK_POOL_RAW = `Jahmyr Gibbs|RB|DET
Ja'Marr Chase|WR|CIN
Jaxon Smith-Njigba|WR|SEA
Bijan Robinson|RB|ATL
Justin Jefferson|WR|MIN
CeeDee Lamb|WR|DAL
Christian McCaffrey|RB|SF
Jonathan Taylor|RB|IND
Amon-Ra St. Brown|WR|DET
Puka Nacua|WR|LAR
Ashton Jeanty|RB|LV
Omarion Hampton|RB|LAC
De'Von Achane|RB|MIA
Saquon Barkley|RB|PHI
Jeremiyah Love|RB|ARI
Nico Collins|WR|HOU
Brian Thomas Jr.|WR|JAX
A.J. Brown|WR|NE
Drake London|WR|ATL
Derrick Henry|RB|BAL
Brock Bowers|TE|LV
Josh Jacobs|RB|GB
Bucky Irving|RB|TB
Ladd McConkey|WR|LAC
Tee Higgins|WR|CIN
Kyren Williams|RB|LAR
Chase Brown|RB|CIN
Trey McBride|TE|ARI
Garrett Wilson|WR|NYJ
Davante Adams|WR|LAR
Terry McLaurin|WR|WSH
Malik Nabers|WR|NYG
George Pickens|WR|DAL
James Cook|RB|BUF
Kenneth Walker III|RB|KC
Breece Hall|RB|NYJ
DK Metcalf|WR|PIT
DJ Moore|WR|CHI
Josh Allen|QB|BUF
Lamar Jackson|QB|BAL
Jayden Daniels|QB|WSH
Jalen Hurts|QB|PHI
George Kittle|TE|SF
Alvin Kamara|RB|NO
Rashee Rice|WR|KC
Courtland Sutton|WR|DEN
Jaylen Waddle|WR|DEN
Zay Flowers|WR|BAL
DeVonta Smith|WR|PHI
Chuba Hubbard|RB|CAR
TreVeyon Henderson|RB|NE
Drake Maye|QB|NE
Sam LaPorta|TE|DET
Aaron Jones|RB|MIN
Jerry Jeudy|WR|CLE
Calvin Ridley|WR|TEN
Mike Evans|WR|SF
Jameson Williams|WR|DET
Tetairoa McMillan|WR|CAR
Jadarian Price|RB|SEA
Patrick Mahomes|QB|KC
Joe Burrow|QB|CIN
RJ Harvey|RB|DEN
Tony Pollard|RB|TEN
David Montgomery|RB|HOU
Travis Hunter|WR|JAX
Xavier Worthy|WR|KC
Jordan Addison|WR|MIN
Jakobi Meyers|WR|JAX
Marvin Harrison Jr.|WR|ARI
T.J. Hockenson|TE|MIN
Mark Andrews|TE|BAL
D'Andre Swift|RB|CHI
Isiah Pacheco|RB|DET
Brian Robinson Jr.|RB|ATL
Rome Odunze|WR|CHI
Chris Godwin|WR|TB
Stefon Diggs|WR|FA
Bo Nix|QB|DEN
Baker Mayfield|QB|TB
Kaleb Johnson|RB|PIT
Tyrone Tracy Jr.|RB|NYG
Jaylen Warren|RB|PIT
Khalil Shakir|WR|BUF
Deebo Samuel|WR|FA
Keon Coleman|WR|BUF
Dallas Goedert|TE|PHI
David Njoku|TE|LAC
Evan Engram|TE|DEN
Caleb Williams|QB|CHI
Kyler Murray|QB|MIN
Justin Fields|QB|KC
Najee Harris|RB|NYG
Rhamondre Stevenson|RB|NE
Jauan Jennings|WR|MIN
Cooper Kupp|WR|SEA
Jordan Mason|RB|MIN
Tyler Warren|TE|IND
Colston Loveland|TE|CHI
Travis Kelce|TE|KC
Dak Prescott|QB|DAL
Brock Purdy|QB|SF
Chris Olave|WR|NO
Quinshon Judkins|RB|CLE
Cam Skattebo|RB|NYG
Dalton Kincaid|TE|BUF
Juwan Johnson|TE|NO
Kyle Pitts|TE|ATL
Brenton Strange|TE|JAX
Jayden Reed|WR|GB
Keenan Allen|WR|IND
Tank Bigsby|RB|PHI
Josh Downs|WR|IND
Michael Wilson|WR|ARI
Tyjae Spears|RB|TEN
Marvin Mims Jr.|WR|DEN
Braelon Allen|RB|NYJ
Rashid Shaheed|WR|SEA
Trey Benson|RB|ARI
Blake Corum|RB|LAR
Jaylen Wright|RB|MIA
Isaac Guerendo|RB|SF
Justin Herbert|QB|LAC
Jordan Love|QB|GB
Jared Goff|QB|DET
Michael Pittman Jr.|WR|PIT
Emeka Egbuka|WR|TB
Darnell Mooney|WR|NYG
Matthew Golden|WR|GB
Zach Charbonnet|RB|SEA
Rachaad White|RB|WSH
Javonte Williams|RB|DAL
Luther Burden III|WR|CHI
Tucker Kraft|TE|GB
Chig Okonkwo|TE|WSH
Jonnu Smith|TE|GB
Dalton Schultz|TE|HOU
Tre Harris|WR|LAC
Rashod Bateman|WR|BAL
Isaiah Likely|TE|NYG
Alec Pierce|WR|IND
Austin Ekeler|RB|FA
Jake Ferguson|TE|DAL
Terrance Ferguson|TE|LAR
Quentin Johnston|WR|LAC
Bhayshul Tuten|RB|JAX
Kyle Williams|WR|NE
Denzel Boston|WR|CLE
Trevor Lawrence|QB|JAX
C.J. Stroud|QB|HOU
Aaron Rodgers|QB|PIT
Ray Davis|RB|BUF
Romeo Doubs|WR|NE
Malik Washington|WR|MIA
Hunter Henry|TE|NE
Elijah Arroyo|TE|SEA
Xavier Legette|WR|CAR
Dylan Sampson|RB|CLE
Wan'Dale Robinson|WR|TEN
Michael Penix Jr.|QB|ATL
Cam Ward|QB|TEN
Jaxson Dart|QB|NYG
Trevor Etienne|RB|CAR
Adonai Mitchell|WR|NYJ
Cade Otton|TE|TB
Mike Gesicki|TE|CIN
Woody Marks|RB|HOU
Troy Franklin|WR|DEN
J.J. McCarthy|QB|MIN
Daniel Jones|QB|IND
Jack Bech|WR|LV
Mason Taylor|TE|NYJ
DJ Giddens|RB|IND
Christian Kirk|WR|SF
Tua Tagovailoa|QB|ATL
Tyler Shough|QB|NO
Kimani Vidal|RB|LAC
Pat Freiermuth|TE|PIT
Greg Dulcich|TE|MIA
Dontayvion Wicks|WR|PHI
Jalen Tolbert|WR|MIA
Devin Neal|RB|NO
Elic Ayomanor|WR|TEN
Matthew Stafford|QB|LAR
Harold Fannin Jr.|TE|CLE
Jarquez Hunter|RB|MIA
DeMario Douglas|WR|NE
Sam Darnold|QB|SEA
Shedeur Sanders|QB|CLE
Roschon Johnson|RB|CHI
Zach Ertz|TE|FA
Tommy Tremble|TE|CAR
Ollie Gordon II|RB|MIA
Geno Smith|QB|NYJ
Jacoby Brissett|QB|ARI
Sean Tucker|RB|TB
Bryce Young|QB|CAR
Emanuel Wilson|RB|SEA
Brandon Aubrey|K|DAL
Jake Bates|K|DET
Cameron Dicker|K|LAC
Harrison Butker|K|KC
Chris Boswell|K|PIT
Jake Elliott|K|PHI
Ka'imi Fairbairn|K|HOU
Tyler Bass|K|BUF
Younghoe Koo|K|NYJ
Wil Lutz|K|DEN
Jason Sanders|K|NYG
Evan McPherson|K|CIN
Eagles D/ST|DST|PHI
Ravens D/ST|DST|BAL
Broncos D/ST|DST|DEN
Texans D/ST|DST|HOU
Steelers D/ST|DST|PIT
Vikings D/ST|DST|MIN
Bills D/ST|DST|BUF
Packers D/ST|DST|GB
Lions D/ST|DST|DET
Chiefs D/ST|DST|KC
49ers D/ST|DST|SF
Chargers D/ST|DST|LAC
Seahawks D/ST|DST|SEA
James Conner|RB|ARI`;
const MOCK_POOL = MOCK_POOL_RAW.trim().split('\n').map((l, i) => {
  const [name, pos, team] = l.split('|');
  return { name, pos, team, rank: i + 1 };
});
const MOCK_CAP = { QB: 2, RB: 6, WR: 7, TE: 2, K: 1, DST: 1, FLEX: 9 };

// Owner's 2-keeper league: kept players cost the round they're kept in, so the
// user forfeits their pick in that round and the keeper fills it. Edit here if
// the keepers change. (2026: Maye in the 11th replaced Kyren in the 6th — an
// ~ADP-52 QB for pick #130; Kyren went back into the draft pool.)
const MOCK_KEEPERS = [
  { name: 'Trey McBride', round: 7, pos: 'TE', team: 'ARI' },
  { name: 'Drake Maye', round: 11, pos: 'QB', team: 'NE' },
];
// The user's 0-based overall pick number in a given (1-based) snake round.
function mockUserOverallInRound(m, round) {
  return mockOverallFor(m, m.userIdx, round);
}
// Any team's 0-based overall pick number in a given (1-based) snake round.
function mockOverallFor(m, teamIdx, round) {
  const rnd = round - 1;
  const pos = rnd % 2 === 0 ? teamIdx : m.teams - 1 - teamIdx;
  return rnd * m.teams + pos;
}

const mockTeamOnClock = (overall, teams) => {
  const rnd = Math.floor(overall / teams);
  const pos = overall % teams;
  return rnd % 2 === 0 ? pos : teams - 1 - pos;
};
const mockCounts = (roster) => { const c = {}; roster.forEach((p) => { c[p.pos] = (c[p.pos] || 0) + 1; }); return c; };

function mockFiller(m) { m._f = (m._f || 0) + 1; return { name: 'Best Available ' + m._f, pos: 'FLEX', team: '', rank: 900 + m._f }; }

// How many of each position a team wants starting — drives the need boost.
const MOCK_NEED = { QB: 1, RB: 2, WR: 3, TE: 1, K: 1, DST: 1 };
// Score a player for a team: steep rank value × positional need × a reach/slide
// factor. Returns -1 for an illegal pick (position full, or K/DST too early) so
// drafts vary by team need and don't play out identically every time.
function mockScore(p, counts, round, rounds) {
  const have = counts[p.pos] || 0;
  if (have >= (MOCK_CAP[p.pos] || 9)) return -1;
  if ((p.pos === 'K' || p.pos === 'DST') && round < rounds - 1) return -1;
  const value = Math.exp(-(p.rank - 1) / 14); // tier-shaped: nearby ranks close, far ranks fall off
  const need = MOCK_NEED[p.pos] || 1;
  let mult = have < need ? 1.5 - 0.12 * have : Math.max(0.2, 0.8 - 0.28 * (have - need));
  if ((p.pos === 'QB' || p.pos === 'TE') && have >= 1 && round < 8) mult *= 0.25; // one early is plenty
  if (p.pos === 'QB' && round < 3) mult *= 0.6;                                    // rarely a top-2-round QB
  const reach = Math.exp((Math.random() - 0.5) * 0.7); // ~0.70–1.42, simulates differing team boards
  return value * mult * reach;
}
// Keepers a team hasn't received yet still fill a roster spot, so they have to
// count toward positional need — otherwise the sim hands you a round-3 QB when
// your QB keeper is already locked in for round 11.
function mockPendingKeepers(m, teamIdx) {
  const out = [];
  if (teamIdx === m.userIdx && m.keeperAt) {
    Object.entries(m.keeperAt).forEach(([ov, pl]) => { if (Number(ov) > m.onClock) out.push(pl); });
  }
  if (m.leagueKeeperAt) {
    Object.entries(m.leagueKeeperAt).forEach(([ov, e]) => {
      if (e.teamIdx === teamIdx && Number(ov) > m.onClock) out.push(e.player);
    });
  }
  return out;
}
function mockCpuChoose(m) {
  if (!m.pool.length) return mockFiller(m);
  const t = mockTeamOnClock(m.onClock, m.teams);
  const counts = mockCounts(m.rosters[t].concat(mockPendingKeepers(m, t)));
  const round = Math.floor(m.onClock / m.teams) + 1;
  let best = null, bestScore = -Infinity;
  for (const p of m.pool) {
    const s = mockScore(p, counts, round, m.rounds);
    if (s >= 0 && s > bestScore) { bestScore = s; best = p; }
  }
  return best || m.pool.find((p) => (counts[p.pos] || 0) < (MOCK_CAP[p.pos] || 9)) || m.pool[0];
}

function mockAssign(m, teamIdx, player, keeper) {
  m.pool = m.pool.filter((p) => p !== player);
  m.picks.push({ overall: m.onClock, round: Math.floor(m.onClock / m.teams) + 1, teamIdx, player, keeper: !!keeper });
  m.rosters[teamIdx].push(player);
  m.onClock++;
}
// Auto-run CPU picks until it's the user's turn (or the draft is done). The
// user's keeper rounds auto-fill with the kept player instead of stopping.
function mockAdvance(m) {
  const total = m.teams * m.rounds;
  while (m.onClock < total) {
    const t = mockTeamOnClock(m.onClock, m.teams);
    if (t === m.userIdx) {
      const kept = m.keeperAt && m.keeperAt[m.onClock];
      if (!kept) break; // real user pick — hand control back
      mockAssign(m, m.userIdx, kept, true);
      continue;
    }
    const rival = m.leagueKeeperAt && m.leagueKeeperAt[m.onClock];
    mockAssign(m, t, rival ? rival.player : mockCpuChoose(m), !!rival);
  }
}
const mockDone = (m) => m.onClock >= m.teams * m.rounds;

function mockStart(m) {
  m.userIdx = Math.max(0, Math.min(m.teams - 1, (m.slot || 1) - 1));
  m.pool = MOCK_POOL.slice();
  // League-wide keepers (real league shape only — 12 teams). Keep-the-round
  // means a rival who keeps a player in R6 does NOT pick in R6: that slot is
  // consumed by the keeper. Modelling only the pool removal (and letting rivals
  // still make every pick) would drain the board faster than the real draft, so
  // each rival keeper is scheduled at its owner's slot in that round.
  // Rivals are mapped by draft slot (LEAGUE_ORDER[i] → team index i); the
  // user's own index is skipped, since m.keepers drives their side and can be
  // toggled off.
  m.leagueKeeperAt = {};
  if (m.teams === LEAGUE_TEAMS_TOTAL) {
    const mineNames = new Set((m.keepers || []).map((k) => keepNorm(k.name)));
    LEAGUE_ORDER.forEach((t, idx) => {
      if (!t.team || idx === m.userIdx) return; // unreported, or that's you
      LEAGUE_KEEPERS.filter((k) => k.team === t.team).forEach((k) => {
        if (mineNames.has(keepNorm(k.n))) return; // don't double-assign your own
        let pl = m.pool.find((p) => keepNorm(p.name) === keepNorm(k.n));
        if (pl) m.pool = m.pool.filter((p) => p !== pl);
        else pl = { name: k.n, pos: k.p || 'FLEX', team: '', rank: 900 };
        pl._keeper = true;
        // Keeper rounds beyond the sim's length just stay off the board.
        if (k.r <= (m.rounds || 0)) m.leagueKeeperAt[mockOverallFor(m, idx, k.r)] = { teamIdx: idx, player: pl };
      });
    });
  }
  // Keepers: pull each kept player off the board (so no CPU can draft them) and
  // schedule them to fill the user's pick in the round they cost. Any keeper
  // whose round is beyond the draft length is simply pre-rostered up front.
  m.keeperAt = {};
  (m.keepers || []).forEach((k) => {
    let pl = m.pool.find((p) => p.name.toLowerCase() === (k.name || '').toLowerCase());
    if (pl) m.pool = m.pool.filter((p) => p !== pl);
    else pl = { name: k.name, pos: k.pos || 'FLEX', team: k.team || '', rank: 900 };
    pl._keeper = true;
    if (k.round <= (m.rounds || 0)) m.keeperAt[mockUserOverallInRound(m, k.round)] = pl;
    else k._pre = pl; // round beyond draft — roster it at start
  });
  // The sample board (~100 names) can be shorter than a deep draft needs
  // (e.g. 12 teams × 10 rounds = 120 picks). Pad with generic depth players so
  // the board never empties mid-draft. Filler carries rank ≥900 → shown as "–"
  // and excluded from the draft grade.
  const need = m.teams * m.rounds + 4;
  const fillPos = ['WR', 'RB', 'WR', 'RB', 'TE', 'QB'];
  // Number each filler PER POSITION — the old `i / fillPos.length` math reused
  // a number for the two WR (and two RB) slots in every group of six, so the
  // draft log showed two different players both called "Depth WR 1".
  const fillN = {};
  for (let i = 0; m.pool.length < need; i++) {
    const pos = fillPos[i % fillPos.length];
    fillN[pos] = (fillN[pos] || 0) + 1;
    m.pool.push({ name: `Depth ${pos} ${fillN[pos]}`, pos, team: 'FA', rank: 901 + i });
  }
  m.rosters = Array.from({ length: m.teams }, () => []);
  m.picks = [];
  m.onClock = 0;
  m.setup = false;
  // Keepers whose round is beyond the draft length: just put them on the roster.
  (m.keepers || []).forEach((k) => { if (k._pre) { m.rosters[m.userIdx].push(k._pre); delete k._pre; } });
  mockAdvance(m);
}
function mockUserPick(m, player) { mockAssign(m, m.userIdx, player); mockAdvance(m); }
function mockSimRest(m) {
  const total = m.teams * m.rounds;
  while (m.onClock < total) {
    const t = mockTeamOnClock(m.onClock, m.teams);
    const kept = t === m.userIdx
      ? (m.keeperAt && m.keeperAt[m.onClock])
      : (m.leagueKeeperAt && m.leagueKeeperAt[m.onClock] || {}).player;
    mockAssign(m, t, kept || mockCpuChoose(m), !!kept);
  }
}
function mockGrade(m) {
  // Keepers aren't draft decisions, so they don't count toward the value grade.
  const mine = m.picks.filter((p) => p.teamIdx === m.userIdx && !p.keeper && p.player.rank < 900);
  if (!mine.length) return { letter: '—', diff: 0 };
  const diff = mine.reduce((s, p) => s + ((p.overall + 1) - p.player.rank), 0) / mine.length;
  const letter = diff >= 8 ? 'A+' : diff >= 5 ? 'A' : diff >= 2 ? 'B+' : diff >= -1 ? 'B' : diff >= -4 ? 'C' : diff >= -8 ? 'D' : 'F';
  return { letter, diff };
}

// Lives in the About → Labs card (rendered into #labs-mock).
function closeMockDraft() { fanState.mock = null; const b = $('#labs-mock'); if (b) b.innerHTML = ''; }
function renderMockDraft() {
  const box = $('#labs-mock');
  const m = fanState.mock;
  if (!box || !m) return;

  // Setup screen
  if (m.setup) {
    const slotOpts = () => Array.from({ length: m.teams }, (_, i) => `<option value="${i + 1}"${i + 1 === m.slot ? ' selected' : ''}>${i + 1}</option>`).join('');
    box.innerHTML = `
      <h2 class="section-title">Mock Draft — Setup</h2>
      <div class="setup-card">
        <div class="mock-setrow"><label>Teams</label><select id="mk-teams">${[8, 10, 12, 14].map((n) => `<option value="${n}"${n === m.teams ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="mock-setrow"><label>Your pick</label><select id="mk-slot">${slotOpts()}</select></div>
        <div class="mock-setrow"><label>Rounds</label><select id="mk-rounds">${[8, 10, 12, 15].map((n) => `<option value="${n}"${n === m.rounds ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="mock-setrow"><label>Keepers</label><label class="mk-keep-toggle"><input type="checkbox" id="mk-keepers"${(m.keepers || []).length ? ' checked' : ''}> Use mine</label></div>
        ${MOCK_KEEPERS.length ? `<div class="muted" style="font-size:11.5px;margin-top:2px">Keeping <b>${MOCK_KEEPERS.map((k) => `${esc(k.name)} (R${k.round})`).join('</b>, <b>')}</b>. Those rounds are auto-filled with your keeper. Your league-mates' keepers (${LEAGUE_KEEPERS.filter((k) => !k.you).length} players from ${LEAGUE_TEAMS_IN - 1} teams) are pulled off the board too, so the pool matches your real draft.</div>` : ''}
        <div class="fan-actions">
          <button id="mk-go" class="fan-btn">Start draft</button>
          <button id="mk-cancel" class="fan-btn ghost">Cancel</button>
        </div>
      </div>`;
    const teamsSel = box.querySelector('#mk-teams');
    teamsSel.onchange = () => { m.teams = Number(teamsSel.value); if (m.slot > m.teams) m.slot = m.teams; renderMockDraft(); };
    box.querySelector('#mk-slot').onchange = (e) => { m.slot = Number(e.target.value); };
    box.querySelector('#mk-rounds').onchange = (e) => { m.rounds = Number(e.target.value); };
    box.querySelector('#mk-go').onclick = () => {
      m.slot = Number(box.querySelector('#mk-slot').value);
      m.rounds = Number(box.querySelector('#mk-rounds').value);
      m.keepers = box.querySelector('#mk-keepers').checked ? MOCK_KEEPERS.map((k) => ({ ...k })) : [];
      mockStart(m);
      renderMockDraft();
    };
    box.querySelector('#mk-cancel').onclick = closeMockDraft;
    return;
  }

  const done = mockDone(m);
  const round = Math.floor(m.onClock / m.teams) + 1;
  const inRound = (m.onClock % m.teams) + 1;
  // Real league managers when the sim matches the real league shape (12 teams),
  // so the draft room reads like the actual room; generic otherwise.
  const teamLabel = (i) => {
    if (i === m.userIdx) return 'You';
    const t = m.teams === LEAGUE_TEAMS_TOTAL ? LEAGUE_ORDER[i] : null;
    return t ? t.mgr : `Team ${i + 1}`;
  };

  // Your roster panel. Keepers you haven't received yet (their round hasn't come
  // up) are shown alongside the real picks, dimmed with the round they land —
  // they're already yours, so drafting without seeing them invites doubling up.
  const mine = m.rosters[m.userIdx];
  const pendingRows = [];
  if (m.keeperAt) {
    Object.entries(m.keeperAt).forEach(([ov, pl]) => {
      if (Number(ov) > m.onClock) pendingRows.push({ p: pl, round: Math.floor(Number(ov) / m.teams) + 1 });
    });
  }
  const posOrder = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DST'];
  const teamHTML = posOrder.map((pos) => {
    const list = mine.filter((p) => p.pos === pos);
    const pend = pendingRows.filter((x) => x.p.pos === pos);
    if (!list.length && !pend.length) return '';
    return `<div class="pos-h">${pos}</div>`
      + list.map((p) => `<div class="mk-pick-line">${esc(p.name)} <span class="mk-meta">${esc(p.team || '')}${p._keeper ? ' · 🔒 kept' : ''}</span></div>`).join('')
      + pend.map((x) => `<div class="mk-pick-line" style="opacity:.65">${esc(x.p.name)} <span class="mk-meta">${esc(x.p.team || '')} · 🔒 keeper, lands R${x.round}</span></div>`).join('');
  }).join('') || '<div class="muted">No picks yet.</div>';

  // Recent picks log (last 8)
  const log = m.picks.slice(-8).reverse().map((pk) =>
    `<div class="mk-log-row"><span class="mk-meta">R${pk.round} · ${teamLabel(pk.teamIdx)}</span> ${esc(pk.player.name)} <span class="mk-meta">${esc(pk.player.pos)}</span></div>`).join('');

  if (done) {
    const g = mockGrade(m);
    // Every one of your picks, in draft order, with its value vs the slot it was
    // taken (+ = fell to you past its board rank, − = a reach).
    const myPicks = m.picks.filter((p) => p.teamIdx === m.userIdx).sort((a, b) => a.overall - b.overall);
    const noteRows = [];
    const picksHTML = myPicks.map((pk) => {
      const slot = pk.overall + 1;
      const real = pk.player.rank < 900;
      const val = pk.keeper ? null : (real ? slot - pk.player.rank : null);
      const cls = pk.keeper ? 'na' : val == null ? 'na' : val > 0 ? 'pos' : val < 0 ? 'neg' : 'zero';
      const txt = pk.keeper ? '🔒 kept' : val == null ? '–' : (val > 0 ? '+' : '') + val;
      const angles = pickAngles(pk.player.name);
      angles.forEach((a) => noteRows.push({ ...a, name: pk.player.name, round: pk.round }));
      const badges = angles.length
        ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px">${angles.map((a) =>
            `<span style="font-size:11px;font-weight:700;padding:1px 6px;border-radius:999px;border:1px solid ${a.color};color:${a.color}">${a.icon} ${esc(a.kind)}</span>`).join('')}</div>`
        : '';
      return `<div class="mk-pick"><span class="mk-pk-slot">R${pk.round} · #${slot}</span><span class="mk-pk-name">${esc(pk.player.name)} <span class="mk-meta">${esc(pk.player.pos)}·${esc(pk.player.team || '')}</span>${badges}</span><span class="mk-pk-val ${cls}">${txt}</span></div>`;
    }).join('');
    // Footnotes: the story behind the tagged picks, since +/- vs board rank
    // says nothing about WHY a player was worth taking.
    const notesHTML = noteRows.length ? `
      <h2 class="section-title">Why These Picks</h2>
      <div class="muted" style="font-size:11.5px;margin:2px 0 8px">The value column only compares to board rank. These are the angles you actually drafted for.</div>
      <div class="setup-card" style="padding:10px 12px">
        ${noteRows.map((n) => `
          <div style="display:flex;gap:8px;padding:7px 2px;border-bottom:1px solid var(--line);align-items:baseline;flex-wrap:wrap">
            <span style="flex:none;font-size:11px;font-weight:700;color:${n.color};min-width:104px">${n.icon} ${esc(n.kind)}</span>
            <b style="flex:none;font-size:12.5px">${esc(n.name)}</b>
            <span style="flex:1;min-width:160px;font-size:11.5px;color:var(--muted)">${esc(n.note)}</span>
          </div>`).join('')}
      </div>` : '';
    box.innerHTML = `
      <div class="setup-card pp-hero"><div class="pp-kicker">🏈 Draft Complete</div>
        <div class="pp-count"><span class="pp-big">${g.letter}</span> your draft grade</div>
        <div class="muted" style="margin-top:6px">Value vs slot: ${g.diff >= 0 ? '+' : ''}${g.diff.toFixed(1)} per pick (positive = you landed players below where they went).</div>
      </div>
      <h2 class="section-title">Your Picks</h2>
      <div class="mk-picks">${picksHTML}</div>
      <div class="muted" style="font-size:11px;margin-top:6px"><b class="mk-pk-val pos">+</b> value (fell to you) · <b class="mk-pk-val neg">−</b> reach vs board rank · badges = the angle you targeted</div>
      ${notesHTML}
      <div class="fan-actions">
        <button id="mk-new" class="fan-btn">New draft</button>
        <button id="mk-exit" class="fan-btn ghost">Close</button>
      </div>`;
    box.querySelector('#mk-new').onclick = () => { fanState.mock = { setup: true, teams: m.teams, slot: m.slot, rounds: m.rounds, keepers: m.keepers }; renderMockDraft(); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    box.querySelector('#mk-exit').onclick = closeMockDraft;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  const filter = m.filter || 'ALL';
  const filterChips = ['ALL', 'QB', 'RB', 'WR', 'TE'].map((f) =>
    `<button class="chip sm${f === filter ? ' active' : ''}" data-mf="${f}">${f === 'ALL' ? 'All' : f}</button>`).join('');

  box.innerHTML = `
    <div class="mk-head">
      <div class="mk-clock">🕐 On the clock: <b>${teamLabel(mockTeamOnClock(m.onClock, m.teams))}</b></div>
      <div class="mk-sub">Round ${round} · Pick ${inRound}/${m.teams} · #${m.onClock + 1} overall</div>
    </div>
    <div class="fan-actions">
      <button id="mk-auto" class="fan-btn">Auto-pick best</button>
      <button id="mk-sim" class="fan-btn ghost">Sim rest</button>
      <button id="mk-exit" class="fan-btn ghost">Exit</button>
    </div>
    <h2 class="section-title">Your Team <span class="season-tag">${mine.length} pick${mine.length === 1 ? '' : 's'}</span></h2>
    <div class="mk-team">${teamHTML}</div>
    <h2 class="section-title">Recent Picks</h2>
    <div class="mk-log">${log || '<div class="muted">Draft just started.</div>'}</div>
    <h2 class="section-title">Best Available</h2>
    <div class="chips" style="margin-bottom:8px">${filterChips}
      <input id="mk-search" type="text" placeholder="Search…" autocomplete="off" style="flex:1 1 120px;min-width:100px" />
    </div>
    <div id="mk-list" class="mk-board"></div>`;

  const listBox = box.querySelector('#mk-list');
  const searchEl = box.querySelector('#mk-search');
  const paint = () => {
    const q = (searchEl.value || '').toLowerCase().trim();
    const shown = m.pool.filter((p) => (filter === 'ALL' || p.pos === filter) && (!q || p.name.toLowerCase().includes(q))).slice(0, 40);
    listBox.innerHTML = shown.length
      ? shown.map((p) => `<div class="mk-row"><span class="mk-rank">${p.rank < 900 ? p.rank : '–'}</span><span class="mk-nm">${esc(p.name)} <span class="mk-meta">${esc(p.pos)}·${esc(p.team || '')}</span></span><button class="mk-draft" data-rank="${p.rank}">Draft</button></div>`).join('')
      : '<div class="muted" style="padding:8px 2px">No players match.</div>';
    listBox.querySelectorAll('.mk-draft').forEach((b) => (b.onclick = () => {
      const player = m.pool.find((p) => String(p.rank) === b.dataset.rank);
      if (player) { mockUserPick(m, player); renderMockDraft(); }
    }));
  };
  paint();
  box.querySelectorAll('[data-mf]').forEach((b) => (b.onclick = () => { m.filter = b.dataset.mf; renderMockDraft(); }));
  searchEl.oninput = paint;
  box.querySelector('#mk-auto').onclick = () => { mockUserPick(m, mockCpuChoose(m)); renderMockDraft(); };
  box.querySelector('#mk-sim').onclick = () => { mockSimRest(m); renderMockDraft(); };
  box.querySelector('#mk-exit').onclick = closeMockDraft;
}

async function renderFantasy() {
  // Baseball has a live category league; Football is shown year-round for
  // preseason prep (its live-league sections will come once an NFL league is
  // wired up and in season). NOTE: we do NOT hit the backend here — the health
  // check is deferred to the baseball branch so the Football prep view (and the
  // sport chips) render instantly even when the free backend is cold-starting.
  // ⚾ SHELVED (Aug 2026): the owner's fantasy-baseball season is done, so the
  // baseball live-league view is parked until next spring. ALL baseball code
  // (syncFromLeague, matchup/projection/opponent/waivers/standings/playoffs
  // renderers, the backend wiring) is intact and dormant — to bring it back,
  // re-add ['baseball', '⚾ Baseball'] to this list and flip the fanState
  // default back to 'baseball' if wanted. Nothing else needs to change.
  const sports = [['football', '🏈 Football']];
  if (!sports.some(([s]) => s === fanState.sport)) fanState.sport = 'football';


  // sport chips (hidden while only one sport is live — see shelf note above)
  const chips = $('#fantasy-sport');
  chips.innerHTML = '';
  chips.style.display = sports.length > 1 ? '' : 'none';
  sports.forEach(([s, label]) => {
    const c = el('button', 'chip' + (s === fanState.sport ? ' active' : ''), label);
    c.onclick = () => { fanState.sport = s; renderFantasy(); };
    chips.appendChild(c);
  });

  // Football = preseason-prep view for now. Swap out the live-league (baseball)
  // sections and render the prep tools, then rebuild the jump nav and stop.
  const liveWrap = $('#fantasy-live');
  const fbBox = $('#fantasy-football');
  if (fanState.sport === 'football') {
    if (liveWrap) liveWrap.style.display = 'none';
    const known = fanState.cfg;
    // Trust the device's remembered answer on launch so the right view paints
    // at once; `known === undefined` still triggers the real check below.
    const cfg = known || cachedCfg() || undefined;
    // Live NFL league configured on the backend → show the points-based live
    // view (unless the user opened the draft-prep tools). Otherwise the prep view.
    if (cfg && cfg.football && fanState.footballView !== 'prep') {
      fanState.synced = fanState.synced || {};
      const savedAt = fanState.league?.football?.coreSyncedAt || fanState.league?.football?.syncedAt || 0;
      if (!fanState.synced.football || fanState.forceSync || Date.now()-savedAt>300000) {
        // Keep the assembled snapshot visible even during a manual refresh.
        // Only a complete network matchup may replace it.
        const snap = leagueSnap('football');
        if (snap) {
          fanState.league = fanState.league || {};
          if (!fanState.league.football) fanState.league.football = snap;
        }
        const force = !!fanState.forceSync;
        fanState.forceSync = false;
        const done = syncFromLeague('football', force).then((ok) => {
          fanState.synced.football = ok;
          return ok;
        });
        if ((fanState.league || {}).football) {
          // Something real is on screen, so nothing waits on the backend.
          done.then((ok) => {
            if (!ok || fanState.sport !== 'football' || fanState.footballView === 'prep') return;
            paintFootballView().then(() => { applySections('fantasy'); paintStaleNote(); });
          }).catch(() => {});
        } else {
          // Nothing saved yet (first launch) — say what is happening instead
          // of leaving the tab blank for up to 45 seconds.
          if (fbBox && !fbBox.innerHTML.trim()) fbBox.innerHTML = '<div class="ffp-card"><div class="ffp-empty"><b>Loading your league…</b>Waking the ESPN sync — the free-tier backend takes ~30s after it has been idle. It is saved once it lands, so the next launch is instant.</div></div>';
          await done;
        }
      }
      await paintFootballView();
      // Verify the remembered answer; drop back to prep if the league is gone.
      if (known === undefined) leagueConfig().then((c) => {
        if (!c.football && fanState.sport === 'football') renderFantasy();
      });
      return;
    }
    renderFantasyFootball();
    injectJumpNav('fantasy');
    applySections('fantasy');
    // Haven't checked config yet? Learn it, and upgrade to the live view if a
    // league exists (deferred so the prep view still paints instantly).
    if (known === undefined) leagueConfig().then((c) => {
      if (c.football && fanState.sport === 'football' && fanState.footballView !== 'prep') renderFantasy();
    });
    return;
  }
  if (liveWrap) liveWrap.style.display = '';
  if (fbBox) fbBox.innerHTML = '';

  // Baseball needs the backend league — check it now (long timeout so a Render
  // cold-start is awaited rather than instantly falling back to "offline").
  const cfg = await leagueConfig();

  const leagueKey = fanState.sport === 'baseball' ? 'mlb' : 'nfl';
  let games = [];
  try { games = await getGames(leagueKey, ymd(sportsDate())); } catch (_) {}
  fanState.gamesByTeam = buildGameIndex(games);

  // Pull the real ESPN league once per session (overwrites the saved roster).
  // Falls back silently to the locally-saved/manual roster if the backend is
  // unreachable or this sport's league isn't configured.
  fanState.synced = fanState.synced || {};
  if (cfg[fanState.sport] && (!fanState.synced[fanState.sport] || fanState.forceSync)) {
    await syncFromLeague(fanState.sport, !!fanState.forceSync);
    fanState.synced[fanState.sport] = true;
    fanState.forceSync = false;
  }
  renderLeagueHeader(fanState.sport);
  renderMatchup(fanState.sport);
  renderProjection(fanState.sport);
  renderFantasyStandings(fanState.sport);
  renderPlayoffs(fanState.sport);
  // Reset cross-render state that the add/drop pairing + category strengths
  // build up asynchronously, so stale data from another sport can't leak in.
  fanState.faHot = null; fanState.dropCandidates = null; fanState.dropPool = null; fanState.catNeeds = null;
  const adBox = $('#fantasy-adddrop'); if (adBox) adBox.innerHTML = '';
  const csBox = $('#fantasy-strength'); if (csBox) csBox.innerHTML = '';
  renderWaivers(fanState.sport);
  renderOpponent(fanState.sport);

  const roster = loadRoster(fanState.sport);

  // live per-player stat lines (baseball only) + team totals
  const statMap = fanState.sport === 'baseball' ? await loadStatLines(roster) : {};
  const lineFor = (p) => {
    const pg = playerGame(p);
    if (!pg || !pg.g.id || gameState(pg.g) === 'scheduled') return null;
    return playerLine(p, statMap[pg.g.id]);
  };
  const tot = { H: 0, HR: 0, RBI: 0, R: 0, K: 0 };
  let hasTotals = false;
  roster.filter((p) => p.status === 'active').forEach((p) => {
    const ln = lineFor(p);
    if (!ln) return;
    hasTotals = true;
    if (ln.pitcher) tot.K += Number(ln.d.K || 0);
    else { tot.H += Number(ln.d.H || 0); tot.HR += Number(ln.d.HR || 0); tot.RBI += Number(ln.d.RBI || 0); tot.R += Number(ln.d.R || 0); }
  });

  // snapshot + hot/cold are filled asynchronously (need recent-form data)
  $('#fantasy-analytics').innerHTML = '<div class="fan-card"><div class="big">…</div><div class="lbl">Analyzing recent form</div></div>';

  // roster grouped by Hitters / Pitchers
  const teamOpts = (fanState.sport === 'baseball' ? MLB_TEAMS : NFL_TEAMS);
  const groups = fanState.sport === 'baseball'
    ? [['Hitters', (p) => !isPitcher(p)], ['Pitchers', (p) => isPitcher(p)]]
    : [['Offense', (p) => /QB|RB|HB|FB|WR|TE/.test((p.pos || p.slot || '').toUpperCase())], ['Other', (p) => !/QB|RB|HB|FB|WR|TE/.test((p.pos || p.slot || '').toUpperCase())]];
  const container = $('#fantasy-roster');
  container.innerHTML = '';
  if (!roster.length) {
    container.appendChild(el('div', 'empty', 'No players yet. Tap “Add player” to build your roster.'));
  }
  groups.forEach(([label, match]) => {
    const rows = roster.map((p, i) => ({ p, i })).filter(({ p }) => match(p));
    if (!rows.length) return;
    container.appendChild(el('div', 'roster-group', label));
    rows.forEach(({ p, i }) => {
      const pg = playerGame(p);
      const gl = gameLabel(pg);
      const ln = lineFor(p);
      const teamAbbr = MLB_ABBR[p.team] || (p.team ? p.team.split(' ').slice(-1)[0].slice(0, 3).toUpperCase() : '');
      const item = el('div', 'fan-item');
      const teamSel = `<select data-i="${i}" data-f="team"><option value="">— set team —</option>${teamOpts.map((t) => `<option ${t === p.team ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
      const statSel = `<select data-i="${i}" data-f="status">${['active','bench','il'].map((s) => `<option value="${s}" ${s === p.status ? 'selected' : ''}>${s === 'active' ? 'Starter' : s === 'bench' ? 'Bench' : 'IL'}</option>`).join('')}</select>`;
      item.innerHTML = `
        <div class="fan-head">
          <span class="arrow" id="farrow-${i}"></span>
          <span class="fh-name">${esc(p.name)}</span>
          <span class="fh-meta">${esc(p.slot)}${teamAbbr ? ' · ' + esc(teamAbbr) : ''}</span>
          <span class="fh-lead" id="flead-${i}"></span>
          <span class="chev">▸</span>
        </div>
        <div class="fan-body">
          <div class="pgame ${gl.cls}">${gl.text}${ln ? ` <b style="color:var(--accent)">— ${ln.text}</b>` : ''}</div>
          <div class="seas" id="fseas-${i}">${p.team ? 'loading season stats…' : 'set a team to load stats'}</div>
          <div id="ftrend-${i}"></div>
          <div class="fan-edit"><label>Team ${teamSel}</label><label>Role ${statSel}</label><button class="rm" data-i="${i}">Remove</button></div>
        </div>`;
      item.querySelector('.fan-head').onclick = () => item.classList.toggle('open');
      container.appendChild(item);
    });
  });

  // wire row controls (stop clicks from toggling the row)
  container.querySelectorAll('select').forEach((sel) => {
    sel.onclick = (e) => e.stopPropagation();
    sel.onchange = () => {
      const r = loadRoster(fanState.sport);
      r[+sel.dataset.i][sel.dataset.f] = sel.value;
      saveRoster(fanState.sport, r);
      renderFantasy();
    };
  });
  container.querySelectorAll('.rm').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const r = loadRoster(fanState.sport);
      r.splice(+btn.dataset.i, 1);
      saveRoster(fanState.sport, r);
      renderFantasy();
    };
  });

  // auto-detect any missing MLB teams, then fill stats
  if (fanState.sport === 'baseball' && roster.some((p) => !p.team)) {
    autoResolveTeams(roster).then((changed) => { if (changed && fanState.sport === 'baseball') renderFantasy(); else fillSeasonStats(roster, fanState.sport); });
  } else {
    fillSeasonStats(roster, fanState.sport);
  }

  scheduleLiveRefresh();
}

// While any roster game is live AND the Fantasy tab is open, re-pull every 5
// min so the matchup scoreboard + live stat lines stay current without the user
// tapping 🔄. Cleared/re-armed on each render; stops once no game is live or the
// user leaves the tab. 5-min cadence matches the backend's league cache TTL.
function scheduleLiveRefresh() {
  if (fanState.refreshTimer) { clearTimeout(fanState.refreshTimer); fanState.refreshTimer = null; }
  const anyLive = Object.values(fanState.gamesByTeam || {}).some((pg) => gameState(pg.g) === 'live');
  const onTab = document.getElementById('fantasy')?.classList.contains('active');
  if (!anyLive || !onTab) return;
  fanState.refreshTimer = setTimeout(() => {
    if (document.getElementById('fantasy')?.classList.contains('active')) {
      fanState.forceSync = true;
      renderFantasy();
    }
  }, 300000);
}

// --- fantasy season stats -------------------------------------------------
const norm = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const nameKey = (name) => { const p = parseName(name); return `${norm(p.last)}|${norm(p.init)}`; };

async function leagueTeamIds(sport) {
  const path = LEAGUES[sport].espnPath;
  const data = await fetchJSON(`${SITE}/${path}/teams`, 24 * 3600000).catch(() => null);
  const map = {};
  const teams = data?.sports?.[0]?.leagues?.[0]?.teams || [];
  teams.forEach((t) => { const tm = t.team || t; if (tm.displayName) map[tm.displayName.toLowerCase()] = tm.id; });
  return map;
}

// Auto-detect each player's MLB team by scanning all 30 rosters (by stable
// abbreviation, so it doesn't depend on the teams endpoint). Cached a day.
const MLB_ABBR = {
  'Arizona Diamondbacks': 'ARI', 'Athletics': 'OAK', 'Atlanta Braves': 'ATL', 'Baltimore Orioles': 'BAL',
  'Boston Red Sox': 'BOS', 'Chicago Cubs': 'CHC', 'Chicago White Sox': 'CHW', 'Cincinnati Reds': 'CIN',
  'Cleveland Guardians': 'CLE', 'Colorado Rockies': 'COL', 'Detroit Tigers': 'DET', 'Houston Astros': 'HOU',
  'Kansas City Royals': 'KC', 'Los Angeles Angels': 'LAA', 'Los Angeles Dodgers': 'LAD', 'Miami Marlins': 'MIA',
  'Milwaukee Brewers': 'MIL', 'Minnesota Twins': 'MIN', 'New York Mets': 'NYM', 'New York Yankees': 'NYY',
  'Philadelphia Phillies': 'PHI', 'Pittsburgh Pirates': 'PIT', 'San Diego Padres': 'SD', 'San Francisco Giants': 'SF',
  'Seattle Mariners': 'SEA', 'St. Louis Cardinals': 'STL', 'Tampa Bay Rays': 'TB', 'Texas Rangers': 'TEX',
  'Toronto Blue Jays': 'TOR', 'Washington Nationals': 'WSH',
};

// --- live league sync (real ESPN fantasy league via the Sports-Hub backend) ---
// Invert MLB_ABBR so the backend's proTeam codes (e.g. "LAD") map to the full
// team names the stat pipeline expects (e.g. "Los Angeles Dodgers").
const MLB_ABBR2FULL = Object.fromEntries(Object.entries(MLB_ABBR).map(([full, ab]) => [ab.toUpperCase(), full]));
const proTeamToFull = (ab) => MLB_ABBR2FULL[(ab || '').toUpperCase()] || '';

// Which sports have a real league wired up on the backend (from /api/health).
// ⚠️ `fanState.cfg` is in-memory only, so EVERY app launch started out not
// knowing whether a football league exists — and the code renders the draft-prep
// view while it finds out. On Render's free tier /api/health cold-starts in
// 30-60s, so the owner sat on draft prep for up to a minute on every launch.
// The answer changes about once a year, so it is cached on the device and the
// live view paints immediately; the real check still runs and corrects it.
const CFG_KEY = 'sportshub:cfg';
function cachedCfg() {
  try { const r = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); return (r && r.configured) || null; } catch (_) { return null; }
}
function saveCfg(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify({ at: Date.now(), configured: c })); } catch (_) {} }

async function leagueConfig() {
  if (fanState.cfg) return fanState.cfg;
  try {
    fanState.cfg = (await fetchJSON(`${FANTASY_API}/api/health`, 300000)).configured || {};
    fanState.backendDown = false;
    saveCfg(fanState.cfg);
  } catch (_) { fanState.cfg = cachedCfg() || {}; fanState.backendDown = true; }
  return fanState.cfg;
}

// 🚨 v207 — start the fantasy league loading at BOOT, not on the tab tap.
// Nothing fantasy-side was fetched until the Fantasy button was pressed, so
// the whole chain — Render's 30-60s free-tier cold start, /api/health, then
// the roster and everything hanging off it — began from zero at the moment the
// owner was already looking at the tab. wakeBettingFeeds() has woken the same
// container at boot since v200, but only for the betting endpoints, so the
// fantasy pulls still started cold-ish and always started late.
//
// This is the v200 pattern applied to the other half of the backend: overlap
// the wait with the app's own load. Fire-and-forget — it paints nothing, blocks
// nothing, and is never awaited.
//
// ⚠️ Gated on the DEVICE's remembered answer (cachedCfg), so a device that has
// never had a league configured doesn't pull a roster it will never show. On a
// first-ever launch the health check alone still runs, which both caches the
// answer for next time and means the tab's own check is already resolved.
function warmFantasy() {
  try {
    const cfg = cachedCfg();
    // Refresh the config either way — it also wakes the container.
    leagueConfig().catch(() => {});
    if (!cfg || !cfg.football) return;
    syncFromLeague('football').then((ok) => {
      // Mark it done so the tab doesn't re-sync a league it already has. The
      // in-flight share covers the overlapping case; this covers the case where
      // the warm finished before the tab was ever opened.
      if (ok) { fanState.synced = fanState.synced || {}; fanState.synced.football = true; }
    }).catch(() => {});
  } catch (_) {}
}

// Pull the real roster (+ this week's matchup) and overwrite the saved roster.
// Returns true if a real roster was loaded. Teams left blank fall through to
// the existing name-based autoResolveTeams backfill.
//
// 🚨 v207 — in-flight dedupe, the same fix reportInFlight got in v200 and for
// the same reason. Nothing fantasy-side was fetched until the Fantasy tab was
// tapped, so warmFantasy() now starts this at boot — which means the tab's own
// call can land while the boot pass is still waiting on a cold container. Two
// concurrent syncs would be two full sets of ESPN pulls, and the loser's work
// would be thrown away. Sharing the promise makes the boot pass's wait the
// tab's wait, so tapping Fantasy mid-warm costs nothing extra.
/* 🚨 v212: the assembled league, kept on the device in its own key.
   The generic disk cache (v210) already saves each raw response, but it is a
   shared, evictable budget — and the Fantasy view does not read raw responses,
   it reads the object syncLeagueOnce assembles out of the endpoint set. Storing the
   assembled result means the tab can paint the last load with no network at
   all and nothing to reassemble, exactly like powerlab:season and
   sportshub:fparticles already do for their own payloads.
   ⚠️ It carries syncedAt, so the header keeps saying how old it is — a saved
   copy that reads as current is the v202/v203 lie. */
const LEAGUE_SNAP = 'sportshub:league:';
function saveLeagueSnap(sport, obj) {
  try { localStorage.setItem(LEAGUE_SNAP + sport, JSON.stringify(obj)); } catch (_) {}
}
function leagueSnap(sport) {
  try {
    const o = JSON.parse(localStorage.getItem(LEAGUE_SNAP + sport) || 'null');
    if (!o || !o.rosterFull) return null;
    // A month-old league is not worth painting; it would be last season's.
    if (o.syncedAt && Date.now() - o.syncedAt > 30 * 24 * HR) return null;
    return o;
  } catch (_) { return null; }
}

const syncInFlight = new Map();
const autoRetry = {}; // v312: automatic re-syncs used per sport since the last complete one
let footballSync, footballRetryTimer;
let footballRetries = 0;
function fantasySyncStatus() {
  return fanState.syncStatus || {busy:false,message:''};
}
function paintFantasySyncStatus() {
  const s = fantasySyncStatus();
  document.querySelectorAll('[data-fantasy-sync-status]').forEach(n => {n.textContent=s.message;n.hidden=!s.message;});
  document.querySelectorAll('[data-fantasy-refresh], #fbl-resync, .gm-retry').forEach(b => {
    b.disabled=!!s.busy; b.textContent=s.busy?'🔄 Refreshing…':'🔄 Refresh from ESPN';
  });
}
function syncFootball(force) {
  if (!footballSync) footballSync = globalThis.SportsHubFantasySync.create({
    read: () => fanState.league?.football || leagueSnap('football'),
    // The assembled snapshot handles instant/offline display. A refresh itself
    // must use the network, never reassemble an old raw-response disk cache.
    request: path => fetchLive(`${FANTASY_API}/api/fantasy/football/${path}`,60000),
    invalidate: async () => {
      const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),10000);
      try {await fetch(`${FANTASY_API}/api/refresh`,{cache:'no-store',signal:ctrl.signal});}
      finally {clearTimeout(timer);}
    },
    publish: L => {
      fanState.league=fanState.league || {}; fanState.league.football=L;
      saveLeagueSnap('football',L);
      saveRoster('football',L.rosterFull.map(p=>({name:p.name,slot:p.lineupSlot||p.pos||'BE',pos:p.pos||'',status:p.status||'active',team:p.proTeam||''})));
      window.dispatchEvent(new CustomEvent('sportshub:league-updated'));
      if(currentTab==='fantasy' && fanState.footballView!=='prep') paintFootballView();
    },
    status: s => {
      fanState.syncStatus=s;paintFantasySyncStatus();
      if(s.busy) {clearTimeout(footballRetryTimer);return;}
      if(s.phase==='ready') {footballRetries=0;return;}
      if(footballRetries<2) {
        footballRetries++;
        footballRetryTimer=setTimeout(() => {
          if(document.hidden || !navigator.onLine || currentTab!=='fantasy') return;
          syncFootball(false).then(ok=>{fanState.synced={...fanState.synced,football:ok};});
        },20000);
      }
    },
  });
  return footballSync.sync(force);
}
function syncFromLeague(sport, force = false) {
  if (sport === 'football') return syncFootball(force);
  // A forced refresh must not be served by an in-flight ordinary sync — the
  // whole point is to bypass both cache layers.
  if (!force && syncInFlight.has(sport)) return syncInFlight.get(sport);
  const p = syncLeagueOnce(sport, force).finally(() => {
    if (syncInFlight.get(sport) === p) syncInFlight.delete(sport);
  });
  if (!force) syncInFlight.set(sport, p);
  return p;
}

function resumeFantasySync() {
  if(document.hidden || !navigator.onLine || currentTab!=='fantasy' || fanState.sport!=='football' || fanState.footballView==='prep') return;
  const L=fanState.league?.football;
  if((fanState.cfg || cachedCfg())?.football && Date.now()-(L?.coreSyncedAt || L?.syncedAt || 0)>300000) renderFantasy();
}
document.addEventListener('visibilitychange',resumeFantasySync);
window.addEventListener('online',resumeFantasySync);
async function syncLeagueOnce(sport, force) {
  try {
    // On a forced refresh, clear the backend's in-memory league cache first,
    // then cache-bust our own fetchJSON cache so we truly re-pull from ESPN
    // instead of getting a stale snapshot from either layer.
    let bust = '';
    if (force) {
      try { await fetch(`${FANTASY_API}/api/refresh`, { cache: 'no-store' }); } catch (_) {}
      bust = `_=${Date.now()}`;
    }
    const q = (extra) => { const p = [bust, extra].filter(Boolean); return p.length ? `?${p.join('&')}` : ''; };
    // 🚨 The roster call is awaited ALONE, deliberately, and the rest fan out
    // behind it. Every endpoint reads the backend's cached League object, and
    // `_build_league` is a plain lru_cache with no lock — FastAPI runs these
    // sync handlers in a threadpool, so several requests arriving together on a
    // cold cache would each build their OWN League and hit ESPN six times.
    // One call warms it; the remaining calls then hit a warm cache in parallel.
    const rosterUrl = `${FANTASY_API}/api/fantasy/${sport}/roster${q()}`;
    let data = await fetchJSON(rosterUrl, 60000);
    /* v312: a roster served from disk returns instantly, which let the fan-out
       below hit a still-cold container all at once — seven League builds in
       parallel, every call ~43s, right at the timeout. The saved league is
       already painted, so wait for the live roster (it shares the in-flight
       revalidate) and only then fan out against a warm cache. */
    if (isStale(data)) { try { data = await fetchLive(rosterUrl, 60000); } catch (_) {} }
    const roster = (data.roster || []).map((p) => ({
      name: p.name,
      slot: p.lineupSlot || p.pos || 'BE',
      pos: p.pos || '',
      status: p.status || 'active',
      team: sport === 'baseball' ? proTeamToFull(p.proTeam) : (p.proTeam || ''),
    }));
    if (!roster.length) return false;
    saveRoster(sport, roster);
    // Each one still degrades on its own — a soft fetch resolves to null rather
    // than rejecting, so one dead endpoint can't take the whole sync down (the
    // per-call try/catch this replaces did the same job serially).
    // v306: one retry before giving up. The free host answers a cold call
    // slowly and a single dropped request used to blank a whole section.
    const soft = (url, ttl) => fetchJSON(url, ttl)
      .catch(() => new Promise((r) => setTimeout(r, 1500)).then(() => fetchJSON(url, ttl)))
      .catch(() => null);
    // catranks/playoffs are category-league (baseball) concepts — skip for
    // football, whose equivalent is /season: per-week scores, ESPN's OWN
    // playoff odds and the all-play record, off the cached League snapshot.
    const isBb = sport === 'baseball';
    const [matchup, standings, freeAgents, opponent, catranks, playoffs, season, rosters] = await Promise.all([
      soft(`${FANTASY_API}/api/fantasy/${sport}/matchup${q()}`, 60000),
      soft(`${FANTASY_API}/api/fantasy/${sport}/standings${q()}`, 60000),
      soft(`${FANTASY_API}/api/fantasy/${sport}/freeagents${q(isBb ? 'size=40' : 'size=80')}`, 300000),
      soft(`${FANTASY_API}/api/fantasy/${sport}/opponent${q()}`, 60000),
      isBb ? soft(`${FANTASY_API}/api/fantasy/${sport}/catranks${q()}`, 60000) : null,
      isBb ? soft(`${FANTASY_API}/api/fantasy/${sport}/playoffs${q('slots=6')}`, 60000) : null,
      isBb ? null : soft(`${FANTASY_API}/api/fantasy/${sport}/season${q()}`, 60000),
      isBb ? null : soft(`${FANTASY_API}/api/fantasy/${sport}/rosters${q()}`, 300000),
    ]);
    fanState.league = fanState.league || {};
    /* 🚨 syncedAt is the age of the DATA, not of the assembly. Since v210 any
       of these responses can come back off the disk cache, so stamping Date.now()
       would have a league assembled entirely from saved copies announce itself
       as "synced just now" — the v202/v203 lie, in the one place the user
       looks to find out whether to trust the numbers. Caught by looking at the
       render: a copy deliberately aged 9 hours still read as fresh. */
    let at = 0;
    [data, matchup, standings, freeAgents, opponent, catranks, playoffs, season, rosters].forEach((d) => {
      if (isStale(d) && d.__at && (!at || d.__at < at)) at = d.__at;
    });
    /* v306: a failed secondary call must not erase the last good copy. The
       GM Waiver Plan and Trade Targets read freeAgents/rosters; before this a
       single dropped request (typically a cold Render start) saved null over
       yesterday's data and both sections went blank until a manual refresh.
       Carry the previous copy forward for up to 3 days and record its age, so
       the section can say it is a saved copy rather than pass it off as live.
       Matchup and opponent are never carried: a stale one would describe the
       wrong week. (v308 added standings and season, below.) */
    const prev = fanState.league[sport] || leagueSnap(sport) || null;
    const carried = {};
    const carry = (key, fresh) => {
      if (fresh) return fresh;
      const old = prev && prev[key];
      const oldAt = (prev && prev.carried && prev.carried[key]) || (prev && prev.syncedAt) || 0;
      if (old && oldAt && Date.now() - oldAt < 3 * 24 * HR) { carried[key] = oldAt; return old; }
      return null;
    };
    const fa = carry('freeAgents', freeAgents);
    const lr = carry('rosters', rosters);
    // v308 (bug-echo): standings and season had the same null-over-good bug,
    // blanking the League table, playoff odds and Luck & All-Play. They change
    // at most weekly, so a carried copy is labelled, not wrong.
    const st = carry('standings', standings);
    const se = carry('season', season);
    const built = { team: data.team, record: data.record, rosterFull: data.roster || [], rules: data.rules || null, live: !!data.live, matchup, standings: st, freeAgents: fa, opponent, catranks, playoffs, season: se, rosters: lr, carried, syncedAt: at || Date.now() };
    fanState.league[sport] = built;
    saveLeagueSnap(sport, built);
    window.dispatchEvent(new CustomEvent('sportshub:league-updated'));
    /* v312: if a section came back empty (usually a cold Render start, where
       the fan-out hits a container still building its league), try again on
       its own once the backend is warm instead of waiting for a manual tap.
       At most two automatic retries, reset by a complete sync. */
    const missing = !fa || !st || (!isBb && (!se || !lr));
    autoRetry[sport] = missing ? (autoRetry[sport] || 0) : 0;
    if (missing && autoRetry[sport] < 2) {
      autoRetry[sport]++;
      setTimeout(() => {
        fanState.synced = fanState.synced || {};
        fanState.synced[sport] = false;
        if (currentTab === 'fantasy' && fanState.sport === sport) renderFantasy();
      }, 20000);
    }
    return true;
  } catch (_) { return false; }
}

// Header card above the roster: team name, record, live matchup, resync button.
function renderLeagueHeader(sport) {
  const box = $('#fantasy-league');
  if (!box) return;
  const L = (fanState.league || {})[sport];
  if (!L) {
    // Backend confirmed unreachable → say so, instead of leaving the live-league
    // sections blank (which reads as broken). Roster + Snapshot still work locally.
    // The free host cold-starts, so offer a wake-and-retry that waits it out.
    box.innerHTML = fanState.backendDown
      ? `<div class="lg-card"><div style="font-size:12.5px;line-height:1.55;color:var(--muted)">⚠️ <b style="color:var(--text)">Live league sync is offline.</b> The fantasy backend isn't reachable right now, so this week's <b>matchup, waivers, standings &amp; opponent</b> can't load. Your <b>roster and snapshot</b> below still work from your saved team.</div><button id="lg-wake" class="fan-btn ghost" style="margin-top:8px">🔄 Wake backend &amp; retry</button></div>`
      : '';
    const wb = $('#lg-wake');
    if (wb) wb.onclick = async () => {
      wb.textContent = '🔄 Waking… (can take a minute)'; wb.disabled = true;
      fanState.cfg = null; fanState.synced = {}; fanState.forceSync = true;
      await renderFantasy();
    };
    return;
  }
  const r = L.record || {};
  const rec = [r.wins, r.losses, r.ties].every((x) => x == null) ? ''
    : `${r.wins ?? 0}-${r.losses ?? 0}${r.ties ? '-' + r.ties : ''}`;
  const syncedTxt = L.syncedAt
    ? (Date.now() - L.syncedAt < 60000 ? 'synced just now' : `synced ${timeAgo(L.syncedAt)}`)
    : 'synced from ESPN';
  box.innerHTML = `<div class="lg-card">
      <div class="lg-top"><span class="lg-name">${esc(L.team || 'My Team')}</span>${rec ? `<span class="lg-rec">${rec}</span>` : ''}<span class="lg-live">● ${syncedTxt}</span></div>
      <button id="lg-resync" class="fan-btn ghost">🔄 Refresh from ESPN</button>
    </div>`;
  const btn = $('#lg-resync');
  if (btn) btn.onclick = async () => { btn.textContent = '🔄 Refreshing…'; fanState.forceSync = true; await renderFantasy(); };
}

// --- Live football league view (points H2H) --------------------------------
// Rendered into #fantasy-football when an NFL league is configured on the
// backend (health → configured.football). Football is POINTS-based (not
// categories like baseball), so it's its own compact view: a weekly points
// matchup, standings, roster with weekly/projected points, and top waiver adds.
// All fields are read defensively (the shapes come from espn-api's football
// League, which couldn't be tested here — no league existed at build time).
// ⚠️ 'RB/WR/TE' is the slot ESPN actually sends for a three-way flex (espn_api
// football POSITION_MAP 23) — 'FLEX' is our own label and never arrives. Its
// absence here sent every flex starter to the BOTTOM of the Starters list,
// below the kicker, because posRank falls back to 90 for an unlisted slot.
const NFL_SLOT_ORDER = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'RB/WR/TE', 'RB/WR', 'WR/TE', 'D/ST', 'DST', 'K'];

// 🚨 WHO IS ACTUALLY IN THE LINEUP. Every football view used to test
// `status === 'active'` and nothing else — and `status` is derived on the
// BACKEND from a slot table that was written for baseball. ESPN's football
// reserve slot is **IR** (espn_api football POSITION_MAP 21); baseball's is
// **IL** (17). So `IR` matched neither the IL test nor the BE test, fell
// through to `active`, and a player the owner had stashed on injured reserve
// was counted as a STARTER — in the position-group totals on the This Week
// card, the win probability, Proj wk, the bye/injury alerts and the Starters
// list. Every number on the page still looked plausible, which is why it went
// unreported: the RB row simply read three names where two were playing.
// Fixed at the source in b15, and read from the SLOT here as well, because the
// slot is the fact and `status` is only somebody's reading of it — a device on
// a cached payload, an un-redeployed backend, or a reserve slot ESPN adds
// later must not be able to put a bench player back in the lineup.
// ⚠️ Reserve and bench are NOT the same thing and the difference is load-
// bearing: a bench player CAN be started (Start/Sit may recommend it), a
// reserve player cannot be started at all.
const RESERVE_SLOTS = new Set(['IR', 'IL', 'NA', 'ER']);
const BENCH_SLOTS = new Set(['BE', 'BENCH']);
const slotOf = (p) => String((p && p.lineupSlot) || (p && p.slot) || '').toUpperCase().trim();
const isReserve = (p) => RESERVE_SLOTS.has(slotOf(p)) || (p && p.status) === 'il';
const isBenched = (p) => !isReserve(p) && (BENCH_SLOTS.has(slotOf(p)) || (p && p.status) === 'bench');
const isStarting = (p) => !isReserve(p) && !isBenched(p) && ((p && p.status) || 'active') === 'active';
const NFL_BUCKETS = ['QB', 'RB', 'WR', 'TE', 'K', 'DST'];
const fpts = (v) => (v == null || v === '' || Number.isNaN(Number(v))) ? null : Math.round(Number(v) * 10) / 10;
// Bucket a fantasy player into a scoring position (from pos/eligibility, so a
// FLEX or benched player still lands in their real position group).
// ⚠️ Bucket a player by an EXACT single-position slot, never by scanning a
// concatenated string. ESPN sends combo slots like "RB/WR/TE" for the flex, and
// a substring scan matched "RB" inside it — so every flex player (and every WR
// whose eligibility list contains "RB/WR") was counted as a running back. That
// silently skewed Opponent Scouting from v137 and Roster Shape in v195.
// `pos` is no help here: ESPN's real payload sends "UTIL" for every player.
const NFL_EXACT = { QB: 'QB', RB: 'RB', WR: 'WR', TE: 'TE', K: 'K', PK: 'K', 'D/ST': 'DST', DST: 'DST', DEF: 'DST' };
function nflBucket(p) {
  const slot = String((p && p.lineupSlot) || '').toUpperCase().trim();
  if (NFL_EXACT[slot]) return NFL_EXACT[slot];
  // Bench/IL players carry no positional slot, so read their eligibility list —
  // but only entries that name ONE position ("WR"), never a combo ("RB/WR").
  const elig = ((p && p.eligibleSlots) || []).map((x) => String(x).toUpperCase().trim());
  for (const e of elig) { if (NFL_EXACT[e]) return NFL_EXACT[e]; }
  const s = `${(p && p.pos) || ''} ${slot} ${elig.join(' ')}`.toUpperCase();
  if (/\bQB\b/.test(s)) return 'QB';
  if (/D\/ST|\bDST\b|\bDEF\b/.test(s)) return 'DST';
  if (/\bRB\b/.test(s)) return 'RB';
  if (/\bWR\b/.test(s)) return 'WR';
  if (/\bTE\b/.test(s)) return 'TE';
  if (/\bK\b|\bPK\b/.test(s)) return 'K';
  return String((p && p.pos) || '?').toUpperCase();
}
const nflPlayed = (p) => { const pt = fpts(p.points); return pt != null && pt !== 0; };
const nflProjOrPts = (p) => { const pt = fpts(p.points); if (pt != null && pt !== 0) return pt; const pr = fpts(p.projected); return pr != null ? pr : 0; };
// P(win the week) from projected-or-actual totals and how many players are still
// to play (more left → more variance). A heuristic estimate, not ESPN's.
function footballWinProb(myS, opS) {
  const myTot = myS.reduce((s, p) => s + nflProjOrPts(p), 0);
  const opTot = opS.reduce((s, p) => s + nflProjOrPts(p), 0);
  const remaining = myS.filter((p) => !nflPlayed(p)).length + opS.filter((p) => !nflPlayed(p)).length;
  const sd = Math.max(6, Math.sqrt(Math.max(remaining, 1)) * 8);
  const prob = 1 / (1 + Math.exp(-1.702 * ((myTot - opTot) / sd)));
  return { myTot: Math.round(myTot * 10) / 10, opTot: Math.round(opTot * 10) / 10, prob: Math.round(prob * 100), remaining };
}
// Start/Sit: bench players who out-project a startable starter at the same slot
// (incl. a FLEX swap for RB/WR/TE). Returns the top upgrades by projected gain.
function startSitAdvice(full) {
  const starters = full.filter(isStarting);
  // ⚠️ Reserve players are excluded from BOTH sides here. You cannot start an
  // IR player, so one must never be recommended — and one must never be the
  // "sit" either: an IR player is the lowest-projected name on the roster, so
  // he'd become the `worst` starter for every bucket and every recommendation
  // would read "start X over <a guy who isn't playing>".
  const bench = full.filter(isBenched);
  const prj = (p) => fpts(p.projected);
  const recs = [];
  bench.forEach((b) => {
    const bp = prj(b); if (bp == null) return;
    const bb = nflBucket(b);
    const cands = starters.filter((s) => nflBucket(s) === bb
      || (['RB', 'WR', 'TE'].includes(bb) && String(s.lineupSlot || '').toUpperCase().includes('FLEX')));
    let worst = null;
    cands.forEach((s) => { const sp = prj(s); if (sp == null) return; if (worst == null || sp < prj(worst)) worst = s; });
    if (worst && prj(worst) != null && bp - prj(worst) >= 1.5) recs.push({ start: b, sit: worst, gain: Math.round((bp - prj(worst)) * 10) / 10 });
  });
  recs.sort((a, b) => b.gain - a.gain);
  const seen = new Set(), out = [];
  recs.forEach((r) => { if (!seen.has(r.sit.name)) { seen.add(r.sit.name); out.push(r); } });
  return out.slice(0, 4);
}
// This week's NFL games keyed by team abbrev, from ESPN's FREE public scoreboard
// (no fantasy backend needed). Teams absent from the map are on bye this week.
async function nflWeekGames() {
  try {
    const games = await getGames('nfl'); // no date → ESPN's current-week slate
    const map = {};
    games.forEach((g) => {
      const h = g.home || {}, a = g.away || {};
      if (h.abbr) map[String(h.abbr).toUpperCase()] = { opp: a.abbr || '', at: false, date: g.date, state: g.state };
      if (a.abbr) map[String(a.abbr).toUpperCase()] = { opp: h.abbr || '', at: true, date: g.date, state: g.state };
    });
    return map;
  } catch (_) { return {}; }
}
const gameChipText = (g) => {
  if (!g) return 'BYE';
  let when = '';
  try { const d = new Date(g.date); if (!isNaN(d)) when = d.toLocaleDateString([], { weekday: 'short' }) + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (_) {}
  return `${g.at ? '@' : 'vs'} ${g.opp}${when ? ' · ' + when : ''}`;
};

// Projected points for one position bucket. Was a local inside
// renderFootballLive; the mirrored matchup rows need it too, so it is a real
// helper now rather than two copies that can drift (the v177 lesson).
// Last name for a compact group label. The final token is NOT always the
// surname — "Marvin Harrison Jr." would render as "Jr.".
const NAME_SUFFIX = /^(JR|SR|II|III|IV|V)\.?$/i;
function surname(full) {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  let i = parts.length - 1;
  while (i > 0 && NAME_SUFFIX.test(parts[i])) i--;
  return parts[i];
}

function sumB(list, b) {
  return Math.round((list || []).filter((p) => nflBucket(p) === b)
    .reduce((s, p) => s + (fpts(p.projected) || 0), 0) * 10) / 10;
}

// --- Fantasy football visuals (v195) ----------------------------------------
// Every helper here is PURE: it takes data and returns an HTML string. Nothing
// fetches, nothing renders. Colours come from tokens only — see the layer-6
// note in styles.css for why a hardcoded hex is a bug in this app.

// A player's per-week history, oldest first. The backend sends `weeks` off
// Player.stats; absent (or pre-season) it's an empty array, never faked.
function fbWeeks(p) {
  const w = Array.isArray(p && p.weeks) ? p.weeks : [];
  return w.filter((r) => r && typeof r.pts === 'number');
}

// Sparkline of recent scoring. Deliberately renders a FLAT DASHED line when
// there are fewer than 2 real points: interpolating through one point (or
// zero-filling missing weeks) would draw a trend that does not exist.
function fbSpark(vals, tone) {
  const W = 60, H = 20, pad = 2;
  if (!vals || vals.length < 2) {
    return `<svg class="ffp-spark" viewBox="0 0 ${W} ${H}" width="54" height="20" aria-hidden="true">
      <line x1="${pad}" y1="${H / 2}" x2="${W - pad}" y2="${H / 2}" stroke="var(--tr)" stroke-width="2" stroke-dasharray="3 3"/></svg>`;
  }
  const col = tone === 'cold' ? 'var(--mu2)' : 'var(--ac)';
  const lo = Math.min(...vals), hi = Math.max(...vals), span = (hi - lo) || 1;
  const x = (i) => pad + (i * (W - pad * 2)) / (vals.length - 1);
  const y = (v) => (H - 4) - ((v - lo) / span) * (H - 8) + 2;
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const lx = x(vals.length - 1).toFixed(1), ly = y(vals[vals.length - 1]).toFixed(1);
  return `<svg class="ffp-spark" viewBox="0 0 ${W} ${H}" width="54" height="20" role="img" aria-label="Last ${vals.length} games: ${vals.join(', ')} points">
    <polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${lx}" cy="${ly}" r="3" fill="${col}" stroke="var(--sf)" stroke-width="2"/></svg>`;
}

// Hot / cold from the last three weeks vs the season average. Returns null
// when there isn't enough history to say anything — the app's standing rule.
function fbTrend(p) {
  const w = fbWeeks(p);
  if (w.length < 3) return null;
  const last = w.slice(-3).map((r) => r.pts);
  const avg = w.reduce((a, r) => a + r.pts, 0) / w.length;
  const recent = last.reduce((a, v) => a + v, 0) / last.length;
  if (!avg) return null;
  const d = (recent - avg) / Math.abs(avg);
  if (d >= 0.18) return 'hot';
  if (d <= -0.18) return 'cold';
  return null;
}

// ESPN's PRK: how the upcoming pro defense ranks against this position.
// 1 = most generous. Anything ESPN didn't send comes back null, not a guess.
function fbMatchupBadge(p) {
  const prk = Number(p && p.prk);
  if (!prk || prk < 1) return '';
  const cls = prk <= 10 ? 'mu-easy' : prk <= 22 ? 'mu-mid' : 'mu-hard';
  const word = prk <= 10 ? 'easy' : prk <= 22 ? 'even' : 'tough';
  return `<span class="ffp-badge ${cls}" title="ESPN rank of this defense vs this position — 1 is the most generous">#${prk} ${word}</span>`;
}

// Roster strength by position vs the league average, as a diverging bar.
// Uses SEASON points per team so it measures the roster, not one lucky week.
function fbDepthHTML(myRoster) {
  const buckets = ['QB', 'RB', 'WR', 'TE', 'K', 'DST'];
  const agg = {};
  buckets.forEach((b) => { agg[b] = { pts: 0, n: 0, scored: 0 }; });
  (myRoster || []).forEach((p) => {
    const b = nflBucket(p);
    if (!agg[b]) return;
    agg[b].n += 1;
    const t = Number(p.total);
    if (Number.isFinite(t) && t > 0) { agg[b].pts += t; agg[b].scored += 1; }
  });
  const live = buckets.filter((b) => agg[b].scored > 0);
  if (!live.length) {
    return `<div class="ffp-card"><div class="ffp-empty"><b>No scoring yet</b>Roster shape compares points per player, so it fills in once games are played.</div></div>`;
  }
  // ⚠️ Per PLAYER, not per position group. Summing a group's points would make
  // WR look enormous purely because you roster four of them and one QB — that
  // measures roster counts, not strength. Dividing by the number of players at
  // the position is what makes the comparison mean anything.
  const perPlayer = {};
  live.forEach((b) => { perPlayer[b] = agg[b].pts / agg[b].scored; });
  const base = live.reduce((a, b) => a + perPlayer[b], 0) / live.length;
  const rows = buckets.map((b) => {
    const a = agg[b];
    const depth = `${a.n} rostered`;
    if (!a.scored) {
      return `<div class="ffp-dc-row" data-dir="flat" style="--v:0"><span class="ffp-dc-pos">${b}</span><div class="ffp-dc-track"><div class="ffp-dc-mid"></div><div class="ffp-dc-fill"></div></div><span class="ffp-dc-val">–</span></div>`;
    }
    const pct = Math.round(((perPlayer[b] - base) / base) * 100);
    const dir = pct > 5 ? 'pos' : pct < -5 ? 'neg' : 'flat';
    const mag = Math.max(0, Math.min(1, Math.abs(pct) / 70));
    return `<div class="ffp-dc-row" data-dir="${dir}" style="--v:${mag.toFixed(2)}" title="${Math.round(perPlayer[b] * 10) / 10} pts per player · ${depth}"><span class="ffp-dc-pos">${b}</span><div class="ffp-dc-track"><div class="ffp-dc-mid"></div><div class="ffp-dc-fill"></div></div><span class="ffp-dc-val">${pct > 0 ? '+' : ''}${pct}%</span></div>`;
  }).join('');
  // Depth is a separate question from strength, and it is the one that bites:
  // two good backs and no third is a season-ending injury away from a hole.
  const thin = ['RB', 'WR', 'TE'].filter((b) => agg[b].n > 0 && agg[b].n <= 2);
  const thinNote = thin.length
    ? `<div class="ffp-cap" style="color:var(--neg)"><b>Thin: ${thin.map((b) => `${b} (${agg[b].n})`).join(', ')}.</b> One injury there and you are starting a waiver pickup.</div>` : '';
  const counts = buckets.filter((b) => agg[b].n).map((b) => `${b} ${agg[b].n}`).join(' · ');
  return `<div class="ffp-card">${rows}
    <div class="ffp-cap">Fantasy points <b style="color:var(--ink)">per player</b> at each position, against your roster-wide average — so a position isn't rated highly just because you roster more of them. Depth: ${esc(counts)}.</div>
    ${thinNote}</div>`;
}

// Weekly scoring chart: your bars, the league median as a dashed line, and the
// opponent you actually faced that week as a diamond.
function fbWeeklyHTML(season) {
  const teams = (season && season.teams) || [];
  const me = teams.find((t) => t.isMe);
  const scores = (me && me.scores) || [];
  const played = scores.filter((v) => typeof v === 'number' && v > 0);
  if (played.length < 1) {
    return `<div class="ffp-card"><div class="ffp-empty"><b>Season hasn't started</b>Your first bar appears once Week 1 games are final.</div></div>`;
  }
  const n = played.length;
  const medians = [];
  for (let i = 0; i < n; i++) {
    const col = teams.map((t) => (t.scores || [])[i]).filter((v) => typeof v === 'number' && v > 0).sort((a, b) => a - b);
    medians.push(col.length ? col[Math.floor(col.length / 2)] : null);
  }
  const all = played.concat(medians.filter((v) => v != null));
  const hi = Math.max(...all) * 1.08, lo = 0;
  const W = 320, H = 108, base = 92, top = 8;
  const step = W / Math.max(n, 4);
  const bw = Math.min(28, step * 0.56);
  const y = (v) => base - ((v - lo) / (hi - lo || 1)) * (base - top);
  const bars = played.map((v, i) => {
    const cx = step * i + step / 2;
    return `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - y(v)).toFixed(1)}" rx="4" fill="var(--ac)"/>`;
  }).join('');
  const medPts = medians.map((v, i) => (v == null ? null : `${(step * i + step / 2).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(' ');
  const medLine = medPts.split(' ').length > 1
    ? `<polyline points="${medPts}" fill="none" stroke="var(--mu2)" stroke-width="2" stroke-dasharray="4 3" stroke-linecap="round"/>` : '';
  const labels = played.map((v, i) => `<text x="${(step * i + step / 2).toFixed(1)}" y="${H - 2}" text-anchor="middle" font-size="11" fill="var(--gy)">${i + 1}</text>`).join('');
  return `<div class="ffp-card">
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Points scored by week">
      <line x1="0" y1="${base}" x2="${W}" y2="${base}" stroke="var(--tr)" stroke-width="1"/>
      ${bars}${medLine}${labels}
    </svg>
    <div class="ffp-legend"><span><b><i style="background:var(--ac)"></i>Your score</b></span><span><b><i style="background:var(--mu2)"></i>League median</b></span></div>
  </div>`;
}

// All-play record + the luck read. A team can be 1-3 while outscoring most of
// the league — that says the schedule was unkind, not that the roster is bad.
function fbLuckHTML(season) {
  const teams = (season && season.teams) || [];
  const me = teams.find((t) => t.isMe);
  const ap = (season && season.allPlay) || {};
  if (!me || !teams.length) return '';
  const mine = ap[me.teamId];
  const played = (me.scores || []).filter((v) => typeof v === 'number' && v > 0).length;
  if (!mine || (mine.w + mine.l) === 0 || played < 2) {
    return `<div class="ffp-card"><div class="ffp-empty"><b>Not enough games yet</b>Luck needs a couple of weeks of results before the read means anything.</div></div>`;
  }
  const pfRank = teams.slice().sort((a, b) => (b.pointsFor || 0) - (a.pointsFor || 0)).findIndex((t) => t.isMe) + 1;
  const recRank = teams.slice().sort((a, b) => (b.wins || 0) - (a.wins || 0) || (b.pointsFor || 0) - (a.pointsFor || 0)).findIndex((t) => t.isMe) + 1;
  const gap = recRank - pfRank; // positive = record worse than scoring = unlucky
  const apPct = Math.round((100 * mine.w) / (mine.w + mine.l));
  const tone = gap >= 2 ? 'good' : gap <= -2 ? 'bad' : 'even';
  const say = gap >= 2 ? `${gap} spot${gap === 1 ? '' : 's'} unlucky` : gap <= -2 ? `${-gap} spot${gap === -1 ? '' : 's'} lucky` : 'record matches scoring';
  const cls = tone === 'good' ? 'pos' : tone === 'bad' ? 'wm' : '';
  const note = gap >= 2
    ? 'Your scoring ranks better than your record does — the record should improve if nothing changes.'
    : gap <= -2
      ? 'Your record is ahead of your scoring — some of those wins were the schedule, not the roster.'
      : 'Your record is an honest reflection of how much you have scored.';
  return `<div class="ffp-card">
    <div class="ffp-strip" style="margin:0">
      <div class="ffp-tile"><div class="v">${mine.w}-${mine.l}</div><div class="k">All-play</div></div>
      <div class="ffp-tile"><div class="v">${apPct}%</div><div class="k">vs field</div></div>
      <div class="ffp-tile"><div class="v">#${pfRank}</div><div class="k">Points for</div></div>
      <div class="ffp-tile"><div class="v ${cls}">#${recRank}</div><div class="k">Record</div></div>
    </div>
    <div class="ffp-cap"><b style="color:var(--ink)">${esc(say)}.</b> ${esc(note)} All-play scores you against every team each week, not just the one you were scheduled against.</div>
  </div>`;
}

// League table with ESPN's OWN playoff odds (Team.playoff_pct) — no simulator
// needed on our side, unlike baseball, where ESPN publishes nothing.
function fbLeagueHTML(season, standings) {
  const st = (season && season.teams) || [];
  const rows = st.length ? st : ((standings || {}).teams || []);
  if (!rows.length) return `<div class="ffp-card"><div class="ffp-empty"><b>Standings not in yet</b>They appear on the first sync after Week 1.</div></div>`;
  const anyOdds = rows.some((t) => Number(t.playoffPct) > 0);
  const cut = Number(season && season.playoffTeams) || 0;
  const sorted = rows.slice().sort((a, b) => (b.wins || 0) - (a.wins || 0) || (b.pointsFor || 0) - (a.pointsFor || 0));
  const body = sorted.map((t, i) => {
    const odds = Number(t.playoffPct);
    const cutRow = cut && i === cut ? `<tr class="ffp-cut"><td colspan="${anyOdds ? 5 : 4}"><span>PLAYOFF CUT</span></td></tr>` : '';
    return `${cutRow}<tr class="${t.isMe ? 'me' : ''}">
      <td>${esc(t.team || '')}</td>
      <td class="num">${t.wins ?? 0}-${t.losses ?? 0}${t.ties ? '-' + t.ties : ''}</td>
      <td class="num">${t.pointsFor != null ? Math.round(t.pointsFor) : '–'}</td>
      ${anyOdds ? `<td class="num" style="min-width:62px"><div class="ffp-odds"><i style="width:${Math.max(2, Math.min(100, odds))}%"></i></div><span style="font-size:11px;color:var(--gy)">${Math.round(odds)}%</span></td>` : ''}
    </tr>`;
  }).join('');
  return `<div class="ffp-card" style="overflow-x:auto">
    <table class="ffp-tbl"><thead><tr><th>Team</th><th class="num">W-L</th><th class="num">PF</th>${anyOdds ? '<th class="num">Playoffs</th>' : ''}</tr></thead><tbody>${body}</tbody></table>
    <div class="ffp-cap">${anyOdds ? 'Playoff odds are ESPN’s own simulation, read straight from the league — not our estimate.' : 'Playoff odds appear once ESPN starts publishing them, usually a few weeks in.'}</div></div>`;
}

// --- Fantasy GM decision engine (v242) -------------------------------------
// Transparent roster heuristics, not player-value claims. ESPN's league-
// scored production supplies the inputs; depth and replacement level decide
// which position deserves attention first.
//
// ⚠️ v241 ranked free agents by raw pts/g. Quarterbacks score ~20 a week and
// flex players ~10, so the Waiver Plan printed six QB copies and "ADD over"
// the same bench WR every time — comparing a QB's points to a receiver's.
// v242 takes one primary offer, then flex (RB/WR) options, and only pairs a
// drop at the same position (or flex-for-flex).
const FB_CORE = ['QB', 'RB', 'WR', 'TE'];
const FB_FLEX = ['RB', 'WR', 'TE'];
const fbValue = (p) => {
  for (const raw of [p && p.avg, p && p.projAvg, p && p.projected]) {
    const v = Number(raw); if (Number.isFinite(v) && v > 0) return v;
  }
  const w = fbWeeks(p).map((r) => r.pts).filter(Number.isFinite);
  return w.length ? w.reduce((a, v) => a + v, 0) / w.length : 0;
};
function fbRules(rules) {
  const raw = rules && rules.lineupSlotCounts;
  const counts = raw || { 0: 1, 2: 2, 4: 2, 6: 1, 23: 1, 20: 7 };
  const n = (id) => Math.max(0, Math.floor(Number(counts[id]) || 0));
  const targets = { QB: n(0), RB: n(2), WR: n(4), TE: n(6) };
  const flex = [];
  [[3, ['RB', 'WR']], [5, ['WR', 'TE']], [7, ['QB', 'RB', 'WR', 'TE']], [23, FB_FLEX]].forEach(([id, positions]) => {
    for (let i = 0; i < n(id); i++) flex.push(positions);
  });
  const eligible = [...new Set(flex.flat())];
  // Bench allocation is a transparent heuristic constrained to actual bench
  // capacity; QB depth is not automatically a need in a one-QB league.
  const bench = n(20), weights = { QB: targets.QB > 1 ? 1 : 0, RB: targets.RB, WR: targets.WR, TE: targets.TE * .5 };
  flex.forEach((positions) => positions.forEach((pos) => { weights[pos] += 1 / positions.length; }));
  const sum = Object.values(weights).reduce((a, v) => a + v, 0);
  const allocation = FB_CORE.map((pos) => ({ pos, exact: sum ? bench * weights[pos] / sum : 0 }));
  allocation.forEach((x) => { x.n = Math.floor(x.exact); });
  let left = bench - allocation.reduce((a, x) => a + x.n, 0);
  allocation.sort((a, b) => (b.exact - b.n) - (a.exact - a.n)).forEach((x) => { if (left > 0 && sum) { x.n++; left--; } });
  allocation.forEach((x) => { targets[x.pos] += x.n; });
  // Allocate shared starter capacity once, toward RB/WR depth when eligible.
  flex.forEach((positions) => {
    const pos = positions.slice().sort((a, b) => targets[a] - targets[b]).find((p) => p === 'RB' || p === 'WR') || positions[0];
    targets[pos]++;
  });
  return { targets, flex: eligible, verified: !!raw, bench };
}
function fbUnavailable(p) {
  return /^(IR|OUT|O|SUSPENDED|SUSPENSION|PUP|DOUBTFUL)$/i.test((p && p.injuryStatus) || '');
}
function fbNeeds(roster, freeAgents, rules) {
  const target = fbRules(rules).targets;
  return FB_CORE.map((pos) => {
    const mine = (roster || []).filter((p) => nflBucket(p) === pos && !isReserve(p));
    const vals = mine.filter((p) => !fbUnavailable(p)).map(fbValue).filter((v) => v > 0).sort((a, b) => b - a);
    const fa = (freeAgents || []).filter((p) => nflBucket(p) === pos && !fbUnavailable(p)).map(fbValue).filter((v) => v > 0).sort((a, b) => b - a);
    const replacement = fa.length ? fa[Math.min(2, fa.length - 1)] : 0;
    const starter = vals[0] || 0, depthGap = Math.max(0, target[pos] - mine.length);
    const qualityGap = target[pos] === 0 ? 0 : replacement > 0 && starter > 0 ? Math.max(0, (replacement - starter) / replacement) : (starter ? 0 : .7);
    const injury = mine.filter(fbUnavailable).length;
    const score = Math.min(100, Math.round(depthGap * 18 + qualityGap * 55 + injury * 12));
    const grade = score >= 55 ? 'Critical' : score >= 30 ? 'Need' : score >= 15 ? 'Watch' : 'Strong';
    const reason = !mine.length && target[pos] ? `No active ${pos}` : depthGap ? `${mine.length} rostered; depth target ${target[pos]}` : injury ? `${injury} unavailable` : starter && replacement ? `${starter.toFixed(1)} comparison value vs ${replacement.toFixed(1)} replacement` : `${mine.length} rostered`;
    return { pos, score, grade, reason, target: target[pos] };
  }).sort((a, b) => b.score - a.score);
}
function fbValueLabel(p) {
  if (Number(p.avg) > 0) return `${Number(p.avg).toFixed(1)} season pts/g`;
  if (Number(p.projAvg) > 0) return `${Number(p.projAvg).toFixed(1)} projected pts/g`;
  if (Number(p.projected) > 0) return `${Number(p.projected).toFixed(1)} weekly projection`;
  return fbValue(p) ? `${fbValue(p).toFixed(1)} past pts/g` : 'Scoring unavailable';
}
function fbAcquisitionLabel(p) {
  if (p.acquisitionState === 'free_agent') return 'Free agent';
  if (p.acquisitionState !== 'waivers') return 'Availability timing unconfirmed';
  const time = p.waiverClearsAt && new Date(p.waiverClearsAt);
  return time && Number.isFinite(time.getTime())
    ? `On waivers · clears ${time.toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} ET`
    : 'On waivers · clearing time unavailable';
}

function fbReplacement(freeAgents) {
  const out = {};
  FB_CORE.forEach((pos) => {
    const fa = (freeAgents || []).filter((p) => nflBucket(p) === pos && !fbUnavailable(p)).map(fbValue).filter((v) => v > 0).sort((a, b) => b - a);
    out[pos] = fa.length ? fa[Math.min(2, fa.length - 1)] : 0;
  });
  return out;
}
function fbWaiverScore(p, need, replacement) {
  const value = fbValue(p);
  const owned = Number(p.owned) || 0;
  const surplus = value - (replacement || 0);
  return (need ? need.score * 0.7 : 0) + surplus * 4 + value * 0.3 + Math.min(owned, 60) * 0.12 + (fbTrend(p) === 'hot' ? 8 : 0);
}
function fbPickWaivers(roster, freeAgents, rules) {
  const config = fbRules(rules);
  const needs = fbNeeds(roster, freeAgents, rules);
  const needMap = Object.fromEntries(needs.map((n) => [n.pos, n]));
  const replacement = fbReplacement(freeAgents);
  const candidates = (freeAgents || []).map((p) => {
    const pos = nflBucket(p);
    if (!FB_CORE.includes(pos) || fbUnavailable(p) || isReserve(p)) return null;
    const need = needMap[pos];
    return { p, pos, value: fbValue(p), need, flex: config.flex.includes(pos), score: fbWaiverScore(p, need, replacement[pos]) };
  }).filter(Boolean).sort((a, b) => b.score - a.score);

  const plan = [];
  const used = new Set();
  const counts = { QB: 0, RB: 0, WR: 0, TE: 0 };
  const take = (x) => {
    if (!x || used.has(x.p.name)) return false;
    if (x.pos === 'QB' && counts.QB >= 1) return false;
    if (x.pos === 'TE' && counts.TE >= 1) return false;
    used.add(x.p.name);
    counts[x.pos] += 1;
    plan.push(x);
    return true;
  };
  const mixFlex = (pool) => {
    const leftover = pool.filter((x) => !used.has(x.p.name));
    if (!leftover.length) return null;
    const pick = leftover[0];
    if (pick.flex && counts.RB >= counts.WR + 2) {
      const wr = leftover.find((x) => x.pos === 'WR');
      if (wr && wr.score >= pick.score * 0.65) return wr;
    }
    if (pick.flex && counts.WR >= counts.RB + 2) {
      const rb = leftover.find((x) => x.pos === 'RB');
      if (rb && rb.score >= pick.score * 0.65) return rb;
    }
    return pick;
  };

  const bestFlex = candidates.find((x) => x.flex);
  const bestStream = candidates.find((x) => !x.flex && x.need && x.need.score >= 30);
  take(bestStream || bestFlex || candidates[0]);

  while (plan.length < 6) {
    const leftover = candidates.filter((x) => !used.has(x.p.name));
    if (!leftover.length) break;
    const flexLeft = leftover.filter((x) => x.flex);
    const teLeft = leftover.filter((x) => x.pos === 'TE' && counts.TE < 1);
    const pool = flexLeft.length ? flexLeft : (teLeft.length ? teLeft : leftover.filter((x) => {
      if (x.pos === 'QB' && counts.QB >= 1) return false;
      if (x.pos === 'TE' && counts.TE >= 1) return false;
      return true;
    }));
    if (!pool.length) break;
    if (!take(mixFlex(pool))) break;
  }
  return { needs, needMap, plan };
}
function fbCanReplace(roster, drop, add, rules) {
  const counts = (rules && rules.lineupSlotCounts) || { 0: 1, 2: 2, 4: 2, 6: 1 };
  const minimum = { QB: Number(counts[0]) || 0, RB: Number(counts[2]) || 0, WR: Number(counts[4]) || 0, TE: Number(counts[6]) || 0 };
  const pos = nflBucket(drop);
  if (pos === nflBucket(add)) return true;
  return roster.filter((p) => p !== drop && nflBucket(p) === pos && !isReserve(p) && !fbUnavailable(p)).length >= (minimum[pos] || 0);
}
function fbPairDrop(add, drops, usedDrops, rules) {
  const flex = fbRules(rules).flex;
  const available = (drops || []).filter((d) => !usedDrops.has(d.p.name));
  const same = available.find((d) => d.pos === add.pos && d.value + 1 < add.value);
  if (same) return same;
  if (flex.includes(add.pos)) {
    return available
      .filter((d) => flex.includes(d.pos) && d.value + 1.5 < add.value)
      .sort((a, b) => a.value - b.value)[0] || null;
  }
  return null;
}
function fbGMHTML(roster, freeAgents, leagueRosters, rules, meta = {}) {
  const config = fbRules(rules);
  // v306: say WHY a section is empty. "Not loaded" (the call failed and
  // nothing was saved) and "loaded, nothing qualifies" are opposite facts.
  const faLoaded = meta.faLoaded ?? ((freeAgents || []).length > 0);
  const rostersLoaded = meta.rostersLoaded ?? !!(leagueRosters && Array.isArray(leagueRosters.teams));
  const ago = (t) => { const m = Math.max(1, Math.round((Date.now() - t) / 60000)); return m < 60 ? `${m}m` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
  const savedNote = (t) => t ? `<div class="ffp-cap">Saved copy from ${ago(t)} ago — the latest pull from ESPN failed. Tap Refresh to retry.</div>` : '';
  const retryBtn = '<button class="fan-btn ghost gm-retry" style="margin-top:8px">🔄 Refresh from ESPN</button>';
  const { needs, needMap, plan } = fbPickWaivers(roster, freeAgents, rules);
  const drops = (roster || []).filter((p) => isBenched(p) && !isReserve(p)).map((p) => ({ p, pos: nflBucket(p), value: fbValue(p) })).filter((x) => !['K', 'DST'].includes(x.pos)).sort((a, b) => a.value - b.value);
  const usedDrops = new Set();
  const row = (x, i, kind) => {
    const cut = fbPairDrop(x, drops.filter((d) => fbCanReplace(roster, d.p, x.p, rules)), usedDrops, rules);
    if (cut) usedDrops.add(cut.p.name);
    const delta = cut && Number(x.p.avg) > 0 && Number(cut.p.avg) > 0 ? Number(x.p.avg) - Number(cut.p.avg) : 0;
    const tag = kind === 'offer' ? '<span class="gm-role">The offer</span>' : (x.flex ? '<span class="gm-role">Flex</span>' : '');
    const why = x.need && x.need.score >= 30
      ? `Fills your #${needs.indexOf(x.need) + 1} need`
      : (x.flex ? 'Flex value' : 'Best available value');
    return `<div class="gm-move${kind === 'offer' ? ' offer' : ''}"><div class="gm-rank${kind === 'offer' ? ' offer' : ''}">${i}</div><div class="gm-main"><div><b>${esc(x.p.name)}</b> <span class="ffp-slot">${x.pos}</span>${tag}${fbMatchupBadge(x.p)}</div><div class="gm-why">${why} · ${esc(fbValueLabel(x.p))}${x.p.owned != null ? ` · ${Math.round(x.p.owned)}% ESPN-wide rostered` : ''}</div><div class="gm-why">${esc(fbAcquisitionLabel(x.p))}</div>${cut ? `<div class="gm-cut">Consider replacing ${esc(cut.p.name)}${delta ? ` · past average +${delta.toFixed(1)} pts/g` : ''}</div>` : '<div class="gm-cut hold">Add only with an open spot; no clear cut</div>'}</div></div>`;
  };
  let waiverRows = '';
  if (plan.length) {
    waiverRows = row(plan[0], 1, 'offer');
    if (plan.length > 1) {
      waiverRows += `<div class="gm-sub">Flex options</div>${plan.slice(1).map((x, i) => row(x, i + 2, 'flex')).join('')}`;
    }
  }
  const tradeLeads = [];
  (((leagueRosters || {}).teams) || []).filter((t) => !t.isMe).forEach((t) => {
    const counts = {}; (t.roster || []).filter((p) => !isReserve(p) && !fbUnavailable(p)).forEach((p) => { const b = nflBucket(p); counts[b] = (counts[b] || 0) + 1; });
    const partnerNeeds = fbNeeds(t.roster || [], freeAgents, rules);
    const returnFit = partnerNeeds.find((n) => n.score >= 15 && roster.filter((p) => nflBucket(p) === n.pos && !isReserve(p) && !fbUnavailable(p)).length > config.targets[n.pos]);
    (t.roster || []).forEach((p) => {
      const pos = nflBucket(p), need = needMap[pos], value = fbValue(p); if (!need || need.score < 15 || !value || isReserve(p) || fbUnavailable(p)) return;
      const surplus = (counts[pos] || 0) > (config.targets[pos] ?? 99);
      tradeLeads.push({ p, pos, value, team: t.team, need, surplus, returnFit: returnFit && returnFit.pos, score: need.score + value * 2 + (surplus ? 18 : 0) + (returnFit ? 20 : 0) });
    });
  });
  tradeLeads.sort((a, b) => b.score - a.score);
  const trades = tradeLeads.slice(0, 8).map((x) => `<div class="gm-trade"><div><b>${esc(x.p.name)}</b> <span class="ffp-slot">${x.pos}</span></div><div class="gm-owner">${esc(x.team)} · ${esc(fbValueLabel(x.p))}</div><div class="gm-fit">${x.surplus ? '✓ Manager has depth here' : 'Targets your roster need'} · ${x.need.grade} ${x.pos} need. ${x.returnFit ? `They need ${esc(x.returnFit)}; you have depth to discuss` : 'No clear matching surplus on your roster'}</div></div>`).join('');
  const needRows = needs.map((n) => `<div class="gm-need ${n.grade.toLowerCase()}"><div class="gm-need-top"><b>${n.pos}</b><span>${n.grade}</span></div><div class="gm-need-track"><i style="width:${Math.max(6, n.score)}%"></i></div><div class="gm-why">${esc(n.reason)}</div></div>`).join('');
  const first = needs[0];
  return `<div class="gm-hero"><div><div class="pp-kicker">GM COMMAND CENTER</div><h3>${first && first.score >= 15 ? `Priority: improve ${esc(first.pos)}` : 'Roster is balanced'}</h3><p>${first && first.score >= 15 ? esc(first.reason) + '. Waiver and trade lists are ranked around that need.' : 'No major hole is showing. Prioritize upside and injury insurance.'}</p></div><div class="gm-score"><b>${first ? first.score : 0}</b><span>top need</span></div></div><div class="gm-needs">${needRows}</div><div class="gm-grid"><section><h3>Waiver Plan</h3>${waiverRows || (faLoaded ? '<div class="ffp-empty"><b>No pickup beats your roster</b>None of the available players at a position you need clears your current options.</div>' : `<div class="ffp-empty"><b>Couldn't load free agents</b>The league didn't answer on the last sync — usually the free server waking up.${retryBtn}</div>`)}${savedNote(meta.faSavedAt)}<div class="ffp-cap">One primary add, then league-eligible flex options. Past scoring differences are not projected lineup gains.</div></section><section><h3>Trade Targets</h3>${trades || (rostersLoaded ? '<div class="ffp-empty"><b>No trade leads right now</b>No other roster has a usable player at your top need positions.</div>' : `<div class="ffp-empty"><b>Couldn't load league rosters</b>The other teams' rosters didn't come back on the last sync.${retryBtn}</div>`)}${savedNote(meta.rostersSavedAt)}<div class="ffp-cap">Conversation starters, not one-for-one values. Depth targets allocate your league’s bench spots; they are guidelines, not roster requirements. ${config.verified ? 'ESPN roster rules loaded.' : 'Standard roster assumptions until league rules load.'}</div></section></div>`;
}

// v319: the live football league has two views — the long GM page and
// Matchup HQ, the weekly matchup analysis (matchup-hq.js). `fanState.
// footballView` picks: 'live' (default), 'hq', or 'prep' (draft tools, handled
// earlier in renderFantasy). Every repaint after a sync comes through here so
// a refresh never drops the owner out of the view he was on.
function paintFootballView() {
  return Promise.resolve(fanState.footballView === 'hq' ? renderMatchupHQ() : renderFootballLive()).then(paintFantasySyncStatus);
}

// The saved league must not wait on a separate NFL scoreboard request to paint.
function fantasySlate() {
  if (!fanState.nflSlate) {
    const url = `${SITE}/${LEAGUES.nfl.espnPath}/scoreboard`;
    const json = cache.get(url)?.data || dcRead(url)?.d || {};
    fanState.nflSlate = {json,games:(json.events || []).map(normEvent)};
  }
  if (!fanState.nflSlateLoading && Date.now()-(fanState.nflSlateChecked || 0)>60000) {
    fanState.nflSlateChecked=Date.now(); fanState.nflSlateLoading=true;
    scoreboard('nfl').then(next => {
      const changed=JSON.stringify(next)!==JSON.stringify(fanState.nflSlate);
      fanState.nflSlate=next;
      if(changed && currentTab==='fantasy' && fanState.footballView!=='prep') paintFootballView();
    }).catch(()=>{}).finally(()=>{fanState.nflSlateLoading=false;});
  }
  return fanState.nflSlate;
}
// Load League History's archive scripts ON DEMAND for the rivalry panel.
// ⚠️ Linked, not copied (CLAUDE.md: the 13-season archive exists exactly once).
// Both files expose one global each (`LeagueHistory`, `LeagueESPN`) and touch
// nothing else; loaded once per session, never stored.
const LEAGUE_HISTORY_ORIGIN = 'https://mcdermottj639.github.io/League-History/';
let leagueHistoryLoad = null;
function loadLeagueHistory() {
  if (leagueHistoryLoad) return leagueHistoryLoad;
  const one = (file) => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = LEAGUE_HISTORY_ORIGIN + file; s.async = true;
    s.onload = res; s.onerror = () => rej(new Error('League History script failed: ' + file));
    document.head.appendChild(s);
  });
  leagueHistoryLoad = Promise.all([one('history.js'), one('espn.js')]).then(() => {
    const LH = window.LeagueHistory, LE = window.LeagueESPN;
    if (!LH || !LH._stats) throw new Error('LeagueHistory global missing');
    const mgrFor = (team) => {
      if (LE && typeof LE.mgrFor === 'function') { try { const m = LE.mgrFor(team); if (m) return m; } catch (_) {} }
      const map = (LE && LE.MANAGERS) || {};
      return map[String(team || '').toLowerCase().trim()] || null;
    };
    return { stats: LH._stats, mgrFor, career: typeof LH.career === 'function' ? (m) => { try { return LH.career(m); } catch (_) { return null; } } : null };
  }).catch((e) => { leagueHistoryLoad = null; throw e; });
  return leagueHistoryLoad;
}
let matchupHQPage = 'overview';
async function renderMatchupHQ() {
  const box = $('#fantasy-football');
  if (!box) return;
  const L = (fanState.league || {}).football || {};
  if (!window.SportsHubMatchupHQ) { box.innerHTML = '<div class="ffp-card"><div class="ffp-empty"><b>Matchup HQ did not load</b>matchup-hq.js is missing from this build.</div></div>'; return; }
  // The current NFL week with its lines — the same read the NFL tab makes.
  const sb = fantasySlate(), games = sb.games || [], weekLabel = weekLabelOf(sb.json, games);
  const season = Number(((games[0] || {}).season)) || new Date().getFullYear();
  const resync = async () => { fanState.synced = fanState.synced || {}; fanState.synced.football = false; fanState.forceSync = true; await renderFantasy(); };
  window.SportsHubMatchupHQ.render(box, {
    L, games, weekLabel, season, page: matchupHQPage,
    fetchJSON, timeAgo, loadHistory: loadLeagueHistory, syncStatus: fantasySyncStatus,
    onPage: (p) => { matchupHQPage = p; },
    onBack: () => { fanState.footballView = 'live'; renderFantasy(); },
    onResync: resync,
  });
  injectJumpNav('fantasy');
  window.dispatchEvent(new CustomEvent('sportshub:fantasy-rendered'));
}

async function renderFootballLive() {
  const box = $('#fantasy-football');
  if (!box) return;
  const L = (fanState.league || {}).football || {};
  const r = L.record || {};
  const rec = [r.wins, r.losses, r.ties].every((x) => x == null) ? ''
    : `${r.wins ?? 0}-${r.losses ?? 0}${r.ties ? '-' + r.ties : ''}`;
  const synced = L.syncedAt ? (Date.now() - L.syncedAt < 60000 ? 'synced just now' : `synced ${timeAgo(L.syncedAt)}`) : '';
  const week = {};
  fantasySlate().games.forEach(g => {
    if(g.home?.abbr) week[g.home.abbr.toUpperCase()]={opp:g.away?.abbr || '',at:false,date:g.date,state:g.state};
    if(g.away?.abbr) week[g.away.abbr.toUpperCase()]={opp:g.home?.abbr || '',at:true,date:g.date,state:g.state};
  });
  // ⚠️ An empty map means the scoreboard call FAILED, not that all 32 teams are
  // on bye. Without this every starter would be flagged BYE on any ESPN hiccup —
  // a maximally alarming false alert. `weekOK` gates every bye read below.
  const weekOK = week && Object.keys(week).length > 0;

  const full = L.rosterFull || [];
  const starters = full.filter(isStarting);
  const bench = full.filter(isBenched);
  const reserve = full.filter(isReserve);
  const oppFull = ((L.opponent || {}).roster) || [];
  const oppStarters = oppFull.filter(isStarting);
  const oppEff = oppStarters.length ? oppStarters : oppFull;
  const season = L.season || null;
  const projFor = (list) => { let s = 0, any = false; list.forEach((p) => { const v = fpts(p.projected); if (v != null) { s += v; any = true; } }); return any ? Math.round(s * 10) / 10 : null; };
  const isBye = (p) => weekOK && p.proTeam && week[String(p.proTeam).toUpperCase()] === undefined;

  // --- This week: mirrored comparison + win probability ---
  const M = L.matchup || null;
  const meScore = M && M.me ? fpts(M.me.score) : null;
  const opScore = M && M.opponent ? fpts(M.opponent.score) : null;
  // ⚠️ ESPN sends 0, not null, for a matchup that hasn't kicked off. Testing
  // `!= null` therefore treated a pregame week as LIVE and printed a 0-0 total
  // above rows full of real projections. A week is only live once SOMEBODY has
  // scored; until then the projected totals are the honest number.
  const started = (meScore || 0) > 0 || (opScore || 0) > 0;
  const meVal = started ? meScore : projFor(starters);
  const opVal = started ? opScore : projFor(oppEff);
  const oppName = (M && M.opponent && M.opponent.team) || (L.opponent || {}).opponent || 'Opponent';
  const matchupIssue = globalThis.SportsHubFantasySync.snapshotIssue(L);
  let matchupHTML;
  if (M && M.me && !matchupIssue) {
    // Win% only renders when BOTH sides have real numbers. Before v195 my side
    // was structurally zero (the backend's roster carried no points at all), so
    // the meter read ~8% while the card above it said "Leading" — the two
    // disagreed because only one of them had data. Better to show nothing.
    const projectionsReady = weekOK && [starters,oppEff].every(list=>list.length && list.every(p=>isBye(p) || week[String(p.proTeam).toUpperCase()]?.state==='post' || fpts(p.projected)!=null));
    const wp = (projectionsReady && meVal != null && opVal != null && (meVal + opVal) > 0) ? footballWinProb(starters, oppEff) : null;
    const pct = wp ? wp.prob : null;
    const tone = pct == null ? '' : pct >= 55 ? 'good' : pct >= 45 ? 'even' : 'bad';
    const rowsHTML = NFL_BUCKETS.map((b) => {
      const mv = sumB(starters, b), ov = sumB(oppEff, b);
      if (!mv && !ov) return '';
      const top = Math.max(mv, ov) || 1;
      // ⚠️ sumB is a POSITION-GROUP total, so naming only the top player made
      // "30.7" read as A.J. Brown's own projection when it was Brown + Harrison
      // + Sutton. Say how many players are in the number.
      // The number is a GROUP total, so name everyone in it. "A.J. Brown +2"
      // still put one player's name next to a number that wasn't his; listing
      // surnames removes that reading entirely.
      const nm = (list) => {
        const g = list.filter((p) => nflBucket(p) === b).sort((x, y) => (fpts(y.projected) || 0) - (fpts(x.projected) || 0));
        if (!g.length) return '';
        if (g.length === 1) return g[0].name;
        return g.map((x) => surname(x.name)).join(' · ');
      };
      return `<div class="ffp-mu-row">
        <div class="ffp-mu-side"><b>${mv || '–'}</b><span>${esc(nm(starters))}</span></div>
        <div class="ffp-mu-bar"><div class="ffp-mu-pos">${b}</div><div class="ffp-mu-track">
          <div class="ffp-mu-fill you" style="width:${Math.round((mv / top) * 50)}%"></div>
          <div class="ffp-mu-fill opp" style="width:${Math.round((ov / top) * 50)}%"></div></div></div>
        <div class="ffp-mu-side opp"><b>${ov || '–'}</b><span>${esc(nm(oppEff))}</span></div></div>`;
    }).join('');
    matchupHTML = `<div class="ffp-card">
      <div class="ffp-mu-head"><span class="you">${esc(M.me.team || 'My Team')}</span><span class="ffp-mu-state">${started ? 'LIVE' : 'PROJ'}</span><span>${esc(oppName)}</span></div>
      ${rowsHTML || ''}
      <div class="ffp-mu-tot"><b>${meVal != null ? meVal : '–'}</b><span>${started ? 'total' : 'projected total'}</span><b>${opVal != null ? opVal : '–'}</b></div>
      ${pct != null ? `<div class="ffp-wp">
        <div class="ffp-wp-track"><div class="ffp-wp-fill" style="width:${Math.max(2, Math.min(98, pct))}%"></div><div class="ffp-wp-mid"></div></div>
        <div class="ffp-wp-read ${tone}">${pct}% to win${wp && wp.remaining ? ` <span style="font-weight:400;font-size:11px;color:var(--gy)">· ${wp.remaining} still to play</span>` : ''}</div></div>` : ''}
      <div class="ffp-cap">Each row is the <b style="color:var(--ink)">combined</b> projection for every starter at that position — all the names listed, not one player. ESPN's own projections, already scored to your league (half-PPR). ${synced ? esc(synced) + ' · ' : ''}${pct != null ? 'Win% is our estimate, not ESPN’s.' : 'Win% shows once both lineups carry projections.'}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button id="fbl-hq2" class="fan-btn" type="button">📊 Open Matchup HQ</button><button id="fbl-resync" class="fan-btn ghost">🔄 Refresh from ESPN</button></div></div>`;
  } else {
    matchupHTML = `<div class="ffp-card"><div class="ffp-empty"><b>Waiting for a complete matchup</b>${esc(matchupIssue || 'The full matchup has not loaded yet.')}</div><button id="fbl-resync" class="fan-btn ghost">🔄 Refresh from ESPN</button></div>`;
  }

  // --- Stat strip ---
  const seasonTeams = (season && season.teams) || [];
  const meT = seasonTeams.find((t) => t.isMe);
  const played = meT ? (meT.scores || []).filter((v) => typeof v === 'number' && v > 0) : [];
  const avgPts = played.length ? Math.round((played.reduce((a, v) => a + v, 0) / played.length) * 10) / 10 : null;
  const injCount = full.filter((p) => p.injuryStatus && !/ACTIVE|NORMAL/i.test(p.injuryStatus)).length;
  const byeCount = starters.filter(isBye).length;
  const projWk = projFor(starters);
  const stripHTML = `<div class="ffp-strip">
    <div class="ffp-tile"><div class="v">${rec || '0-0'}</div><div class="k">Record</div></div>
    <div class="ffp-tile"><div class="v">${avgPts != null ? avgPts : '–'}</div><div class="k">Pts/wk</div></div>
    <div class="ffp-tile"><div class="v">${meT && meT.pointsFor != null ? Math.round(meT.pointsFor) : '–'}</div><div class="k">Points for</div></div>
    <div class="ffp-tile"><div class="v">${projWk != null ? projWk : '–'}</div><div class="k">Proj wk</div></div>
    <div class="ffp-tile"><div class="v ${injCount ? 'neg' : ''}">${injCount}</div><div class="k">Injuries</div></div>
    <div class="ffp-tile"><div class="v ${byeCount ? 'wm' : ''}">${weekOK ? byeCount : '–'}</div><div class="k">On bye</div></div>
  </div>`;

  // --- Lineup alerts ---
  const byeS = starters.filter(isBye);
  const injS = starters.filter((p) => p.injuryStatus && !/ACTIVE|NORMAL/i.test(p.injuryStatus));
  let alertHTML = '';
  if (byeS.length || injS.length) {
    const parts = [];
    if (byeS.length) parts.push(`<div>🛌 <b>${byeS.length}</b> starter${byeS.length === 1 ? '' : 's'} on <b>bye</b>: ${byeS.map((p) => esc(p.name)).join(', ')}</div>`);
    if (injS.length) parts.push(`<div style="margin-top:5px">🩹 <b>${injS.length}</b> injury flag${injS.length === 1 ? '' : 's'}: ${injS.map((p) => `${esc(p.name)} <span style="color:var(--neg)">${esc(p.injuryStatus)}</span>`).join(', ')}</div>`);
    alertHTML = `<h2 class="section-title">⚠️ Lineup Alerts</h2><div class="ffp-card" style="font-size:12.5px;line-height:1.55">${parts.join('')}</div>`;
  } else if (!weekOK) {
    alertHTML = `<h2 class="section-title">⚠️ Lineup Alerts</h2><div class="ffp-card"><div class="ffp-empty"><b>Couldn’t load this week’s NFL schedule</b>Bye weeks can’t be checked right now — this is a failed feed, not an all-clear.</div></div>`;
  }

  // --- Start / Sit ---
  const ss = startSitAdvice(full);
  const anyProj = full.some((p) => fpts(p.projected) != null);
  const startSitHTML = ss.length
    ? `<div class="ffp-card">${ss.map((r) => `<div class="ffp-prow"><div class="ffp-prow-l1"><span class="ffp-slot" style="color:var(--pos)">START</span><span class="ffp-pname">${esc(r.start.name)}</span><span class="ffp-badge mu-easy">+${r.gain}</span></div><div class="ffp-prow-l2"><span class="ffp-meta">over ${esc(r.sit.name)} · ${fpts(r.sit.projected)} proj</span><span class="ffp-pts">${fpts(r.start.projected)}</span></div></div>`).join('')}<div class="ffp-cap">By ESPN projection only — matchup and gut are still your call.</div></div>`
    : anyProj
      ? `<div class="ffp-card"><div class="ffp-empty"><b>✅ Lineup looks optimal</b>No bench player out-projects a starter at the same slot.</div></div>`
      : `<div class="ffp-card"><div class="ffp-empty"><b>No projections yet</b>Start/Sit needs ESPN’s weekly projections, which land in game week. It is not claiming your lineup is optimal.</div></div>`;

  // --- Roster ---
  const posRank = (p) => { const i = NFL_SLOT_ORDER.indexOf((p.lineupSlot || p.pos || '').toUpperCase()); return i < 0 ? 90 : i; };
  const rosterRow = (p) => {
    const pts = fpts(p.points), proj = fpts(p.projected);
    const g = weekOK ? week[String(p.proTeam || '').toUpperCase()] : null;
    const bye = isBye(p);
    const inj = (p.injuryStatus && !/ACTIVE|NORMAL/i.test(p.injuryStatus)) ? p.injuryStatus : '';
    // ⚠️ ESPN spells injured reserve `INJURY_RESERVE`, which contains no "IR"
    // substring — so the MOST severe status was the one taking the amber
    // "warn" tone while a plain OUT went red (the v189 semantic-colour rule,
    // inverted). It also truncated to a meaningless `INJU`.
    const injCls = /OUT|INJURY_RESERVE|\bIR\b|SUSPEND/i.test(inj) ? 'out' : 'warn';
    const injTxt = /INJURY_RESERVE|RESERVE/i.test(inj) ? 'IR' : inj.slice(0, 4);
    const tone = fbTrend(p);
    const hist = fbWeeks(p).map((w) => w.pts);
    const val = pts != null ? `<span class="ffp-pts">${pts}</span>`
      : proj != null ? `<span class="ffp-pts proj">${proj}</span>` : `<span class="ffp-pts proj">–</span>`;
    const ctx = bye ? 'on bye this week' : (g ? gameChipText(g) : (p.proTeam || ''));
    const avg = p.avg != null ? ` · ${Math.round(p.avg * 10) / 10} avg` : '';
    return `<div class="ffp-prow${bye ? ' bye' : ''}">
      <div class="ffp-prow-l1">
        <span class="ffp-slot">${esc(p.lineupSlot || p.pos || '')}</span>
        <span class="ffp-pname">${esc(p.name)}</span>
        ${tone ? `<span class="ffp-badge ${tone === 'hot' ? 'mu-easy' : 'warn'}" title="last 3 weeks vs season average">${tone === 'hot' ? '▲ hot' : '▼ cold'}</span>` : ''}
        ${inj ? `<span class="ffp-badge ${injCls}" title="${esc(inj)}">${esc(injTxt)}</span>` : ''}
        ${bye ? '<span class="ffp-badge bye">BYE</span>' : fbMatchupBadge(p)}
      </div>
      <div class="ffp-prow-l2">
        <span class="ffp-meta">${esc(p.proTeam || '')}${ctx && ctx !== p.proTeam ? ' · ' + esc(ctx) : ''}${avg}</span>
        ${fbSpark(hist, tone === 'cold' ? 'cold' : 'hot')}
        ${val}</div></div>`;
  };
  // ⚠️ Reserve gets its OWN group rather than being folded into Bench or
  // dropped. Dropping it would make the roster list silently shorter than the
  // roster; folding it into Bench would say a player who cannot be started is
  // startable. The heading is what tells the owner WHY he isn't in the totals
  // above — which is the whole question this section has to answer.
  const rosterHTML = full.length
    ? `<div class="ffp-card"><div class="ffp-grp st">Starters</div>${starters.slice().sort((a, b) => posRank(a) - posRank(b)).map(rosterRow).join('')}${bench.length ? `<div class="ffp-grp bn" style="margin-top:12px">Bench</div>${bench.map(rosterRow).join('')}` : ''}${reserve.length ? `<div class="ffp-grp ir" style="margin-top:12px">Injured reserve — not in your lineup</div>${reserve.map(rosterRow).join('')}` : ''}${L.live ? '' : '<div class="ffp-cap">Weekly points appear once ESPN posts a box score for the current week.</div>'}</div>`
    : `<div class="ffp-card"><div class="ffp-empty"><b>Roster not loaded</b>Tap Refresh from ESPN above.</div></div>`;

  // --- Waiver wire ---
  const fas = ((L.freeAgents || {}).players) || [];
  const waiverHTML = fas.length
    ? `<div class="ffp-card">${fas.slice(0, 12).map((p) => `<div class="ffp-prow"><div class="ffp-prow-l1"><span class="ffp-slot">${esc(p.pos || '')}</span><span class="ffp-pname">${esc(p.name)}</span>${fbMatchupBadge(p)}</div><div class="ffp-prow-l2"><span class="ffp-meta">${esc(p.proTeam || '')}${p.owned != null ? ' · ' + Math.round(p.owned) + '% rostered' : ''}</span>${fbSpark(fbWeeks(p).map((w) => w.pts), 'hot')}<span class="ffp-pts proj">${fpts(p.projected) != null ? fpts(p.projected) : '–'}</span></div></div>`).join('')}<div class="ffp-cap">Top available by ESPN projection. Waivers run Wed &amp; Sun 11 PM ET.</div></div>`
    : `<div class="ffp-card"><div class="ffp-empty"><b>Waiver wire empty</b>Available players appear after the next sync.</div></div>`;
  const gmHTML = fbGMHTML(full, fas, L.rosters, L.rules, { faLoaded: !!(L.freeAgents && Array.isArray(L.freeAgents.players)), rostersLoaded: !!(L.rosters && Array.isArray(L.rosters.teams)), faSavedAt: (L.carried || {}).freeAgents, rostersSavedAt: (L.carried || {}).rosters });

  box.innerHTML = `
    <div class="setup-card pp-hero">
      <div class="pp-kicker">🏈 ${esc(L.team || 'My Team')}</div>
      <div class="muted" style="margin-top:4px">Live ESPN league — points scoring, ${esc(NFL_SCORING)}.</div>
      <div class="muted" style="margin-top:4px;font-size:11px">${esc(synced)}${synced ? ' · ' : ''}<button id="fbl-top-resync" class="fan-btn ghost" data-fantasy-refresh type="button">🔄 Refresh from ESPN</button></div>
      <p class="ffp-cap" data-fantasy-sync-status role="status" aria-live="polite"></p>
      <div style="margin-top:10px"><button id="fbl-hq" class="fan-btn" type="button">📊 Matchup HQ — this week's full breakdown →</button></div>
    </div>
    ${stripHTML}
    <h2 class="section-title" id="desk-fantasy-gm">What Should I Do?</h2>
    ${gmHTML}
    <h2 class="section-title" id="desk-fantasy-matchup">This Week</h2>
    ${matchupHTML}
    ${alertHTML}
    <h2 class="section-title" id="desk-fantasy-lineup">Start / Sit</h2>
    ${startSitHTML}
    <h2 class="section-title" id="desk-fantasy-roster">My Roster</h2>
    ${rosterHTML}
    <h2 class="section-title">Roster Shape</h2>
    ${fbDepthHTML(full)}
    <h2 class="section-title" id="desk-fantasy-season">Scoring by Week</h2>
    ${fbWeeklyHTML(season)}
    <h2 class="section-title">Luck &amp; All-Play</h2>
    ${fbLuckHTML(season)}
    <h2 class="section-title">League</h2>
    ${fbLeagueHTML(season, L.standings)}${(L.carried || {}).standings || (L.carried || {}).season ? `<div class="ffp-cap">Saved league table from ${esc(timeAgo((L.carried.standings || L.carried.season)))} — the latest pull from ESPN failed. Tap Refresh to retry.</div>` : ''}
    <h2 class="section-title" id="desk-fantasy-waivers">Waiver Wire</h2>
    ${waiverHTML}
    <div style="margin-top:14px"><button id="fbl-prep" class="fan-btn ghost">🏈 Draft board &amp; prep tools →</button></div>`;

  const rs = box.querySelector('#fbl-resync');
  if (rs) rs.onclick = async () => { rs.textContent = '🔄 Refreshing…'; rs.disabled = true; fanState.synced = fanState.synced || {}; fanState.synced.football = false; fanState.forceSync = true; await renderFantasy(); };
  /* ⚠️ v212: `synced` was COMPUTED and never rendered — the v206 dead-output
     bug again, dropped by the v195 rebuild. It has to be on the page now: this
     view routinely paints a saved copy, and a copy that reads as current is
     exactly the lie the whole cache design is trying not to tell. */
  box.querySelectorAll('.gm-retry').forEach((b) => { b.onclick = async () => { b.textContent = '🔄 Refreshing…'; b.disabled = true; fanState.synced = fanState.synced || {}; fanState.synced.football = false; fanState.forceSync = true; await renderFantasy(); }; });
  const rt = $('#fbl-top-resync');
  if (rt) rt.onclick = async () => { rt.textContent = '🔄 Refreshing…'; fanState.synced = fanState.synced || {}; fanState.synced.football = false; fanState.forceSync = true; await renderFantasy(); };
  const pp = box.querySelector('#fbl-prep');
  if (pp) pp.onclick = () => { fanState.footballView = 'prep'; renderFantasy(); };
  box.querySelectorAll('#fbl-hq, #fbl-hq2').forEach((b) => { b.onclick = () => { fanState.footballView = 'hq'; renderFantasy(); }; });
  injectJumpNav('fantasy');
  applySections('fantasy');
  window.dispatchEvent(new CustomEvent('sportshub:fantasy-rendered'));
}

// Format a category value (ERA/WHIP → 2dp, rate stats → .XXX, counting → int).
function fmtCat(cat, v) {
  if (v == null || v === '') return '–';
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  const c = (cat || '').toUpperCase();
  if (/ERA|WHIP/.test(c)) return n.toFixed(2);
  if (/AVG|OBP|SLG|OPS|PCT/.test(c)) return n.toFixed(3).replace(/^0(?=\.)/, '');
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

// Live category-by-category matchup scoreboard (H2H categories leagues).
// Canonical display order for category-league stats: ALL hitting first
// (R, HR, RBI, OPS, SB, then other bat cats), then ALL pitching (counting:
// QS/SV/K, then ratios: ERA/WHIP). ESPN sends them in scoring-config order,
// which interleaves the two — this regroups them the way you'd read a box.
const CAT_ORDER = {
  R: 1, HR: 2, RBI: 3, OPS: 4, SB: 5, AVG: 6, OBP: 7, SLG: 8, H: 9, TB: 10, '2B': 11, '3B': 12, BB: 13, CS: 14, SO: 15,
  W: 30, QS: 31, SV: 32, SVHD: 33, HD: 34, K: 35, 'K/9': 36, ERA: 40, WHIP: 41, 'K/BB': 42,
};
const catRank = (c) => { const k = String(c || '').toUpperCase(); return CAT_ORDER[k] != null ? CAT_ORDER[k] : 25; };
const orderCats = (cats) => (cats || []).slice().sort((a, b) => catRank(a) - catRank(b));

function renderMatchup(sport) {
  const box = $('#fantasy-matchup');
  if (!box) return;
  const m = ((fanState.league || {})[sport] || {}).matchup;
  if (!m || !m.me || !m.categories || !m.categories.length) { box.innerHTML = ''; return; }
  const won = m.me.catsWon ?? 0, lost = m.opponent.catsWon ?? 0, tied = m.tied ?? 0;
  const cats = m.categories.slice().sort((a, b) => catRank(a.cat) - catRank(b.cat)).map((c) => {
    const cls = c.result === 'WIN' ? 'win' : c.result === 'LOSS' ? 'loss' : 'tie';
    return `<div class="cat ${cls}"><div class="cat-name">${esc(c.cat)}</div>
      <div class="cat-vals"><b>${fmtCat(c.cat, c.me)}</b><span>${fmtCat(c.cat, c.opp)}</span></div></div>`;
  }).join('');
  box.innerHTML = `<div class="mu-card">
      <div class="mu-top">
        <span class="mu-team you">${esc(m.me.team)}</span>
        <span class="mu-score"><b class="${won > lost ? 'lead' : ''}">${won}</b> – <b class="${lost > won ? 'lead' : ''}">${lost}</b>${tied ? ` <small>(${tied} tied)</small>` : ''}</span>
        <span class="mu-team">${esc(m.opponent.team)}</span>
      </div>
      <div class="mu-cats">${cats}</div>
      <div class="mu-legend">This week · your value vs opponent · <span class="win">green = winning the category</span></div>
    </div>`;
}

// --- weekly win-probability meter -------------------------------------------
// How far through the Mon–Sun fantasy week we are (ET), by the hour.
function weekProgress() {
  const et = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const dayIdx = (et.getDay() + 6) % 7; // Mon=0 … Sun=6
  return clamp((dayIdx + et.getHours() / 24) / 7, 0.02, 0.98);
}
// Typical week-to-week spread of each rate cat — normalizes "how big is this lead".
const RATE_SD = { ERA: 1.2, WHIP: 0.18, OPS: 0.09, AVG: 0.035, OBP: 0.04, SLG: 0.055 };
const isRateCat = (c) => /ERA|WHIP|OPS|AVG|OBP|SLG|PCT/i.test(c);
// Estimate P(win the week) from the current category margins and time left:
// counting cats = can the margin survive the remaining volume (Poisson-ish
// variance on what's still to be played); rate cats = does the lead hold as
// the remaining sample shrinks. Per-cat probabilities combine via a
// Poisson-binomial DP into P(more cats won than lost); 50/50 on exact splits
// and per-cat ties. A pace-free heuristic — NOT an official ESPN projection.
function matchupWinProb(m) {
  const phi = (z) => 1 / (1 + Math.exp(-1.702 * z)); // logistic ≈ normal CDF
  const prog = weekProgress(), rem = 1 - prog;
  const ps = [];
  (m.categories || []).forEach((c) => {
    const me = Number(c.me), opp = Number(c.opp);
    if (Number.isNaN(me) || Number.isNaN(opp)) return;
    const name = (c.cat || '').toUpperCase();
    let p;
    if (me === opp) { p = 0.5; }
    else if (isRateCat(name)) {
      const margin = /ERA|WHIP/.test(name) ? opp - me : me - opp; // reverse cats: lower wins
      const sd = RATE_SD[name] ?? Math.max(Math.abs(me), Math.abs(opp), 0.1) * 0.12;
      p = phi(clamp((margin / sd) * Math.sqrt(prog / (rem + 0.08)), -3.5, 3.5));
    } else {
      const margin = me - opp;
      const expRem = Math.max(((me + opp) * rem) / Math.max(prog, 0.05), 0.5); // volume still to come
      p = phi(clamp(margin / Math.sqrt(expRem + 2), -3.5, 3.5));
    }
    // ESPN can score a cat against the raw values (e.g. pitching rate cats
    // lost to the weekly innings minimum). When its result contradicts the
    // value-implied leader, call the cat a coin flip rather than pretend the
    // raw margin is winning.
    const res = (c.result || '').toUpperCase();
    if ((res === 'LOSS' && p > 0.5) || (res === 'WIN' && p < 0.5)) p = 0.5;
    ps.push(p);
  });
  if (!ps.length) return null;
  let dp = [1];
  ps.forEach((p) => {
    const nd = new Array(dp.length + 1).fill(0);
    dp.forEach((v, k) => { nd[k] += v * (1 - p); nd[k + 1] += v * p; });
    dp = nd;
  });
  let win = 0;
  dp.forEach((v, k) => { if (k * 2 > ps.length) win += v; else if (k * 2 === ps.length) win += v / 2; });
  return { p: win, prog, daysLeft: rem * 7 };
}

// Project this week's category matchup: a quick verdict (leading/trailing/tied)
// plus which CLOSE categories are still in play to target (flip) or defend.
// Pure client-side read of the same weekly totals renderMatchup already shows —
// no projection of remaining games, just "where the week is winnable right now".
function renderProjection(sport) {
  const box = $('#fantasy-projection');
  if (!box) return;
  const m = ((fanState.league || {})[sport] || {}).matchup;
  if (!m || !m.me || !m.categories || !m.categories.length) { box.innerHTML = ''; return; }
  const won = m.me.catsWon ?? 0, lost = m.opponent.catsWon ?? 0, tied = m.tied ?? 0;
  const target = [], defend = [];
  m.categories.forEach((c) => {
    const me = Number(c.me), opp = Number(c.opp);
    if (Number.isNaN(me) || Number.isNaN(opp)) return;
    const rel = Math.abs(me - opp) / (Math.max(Math.abs(me), Math.abs(opp)) || 1);
    const bothInt = Number.isInteger(me) && Number.isInteger(opp);
    const close = rel <= 0.10 || (bothInt && Math.abs(me - opp) <= 2);
    if (!close) return;
    if (c.result === 'WIN') defend.push(c.cat);   // winning but within a hair
    else target.push(c.cat);                       // losing/tied but reachable
  });
  const verdict = won > lost ? `Leading ${won}–${lost}` : won < lost ? `Trailing ${won}–${lost}` : `Tied ${won}–${lost}`;
  const vcls = won > lost ? 'win' : won < lost ? 'loss' : 'tie';
  const chips = (arr) => arr.map((c) => `<span class="pj-chip">${esc(c)}</span>`).join('');
  const hasSwing = target.length || defend.length;
  // win-probability meter: current margins vs the time left in the week
  const wp = matchupWinProb(m);
  let meter = '';
  if (wp) {
    const pct = Math.round(wp.p * 100);
    const cls = pct >= 55 ? 'win' : pct >= 45 ? 'tie' : 'loss';
    const days = wp.daysLeft >= 1 ? `${wp.daysLeft.toFixed(1).replace(/\.0$/, '')} days` : 'final day';
    meter = `<div class="pj-prob">
        <div class="pj-prob-top"><span class="pj-lbl">📊 Projected win probability</span><b class="pj-prob-val ${cls}">${pct}%</b></div>
        <div class="pj-meter"><span class="pj-meter-fill ${cls}" style="width:${pct}%"></span><span class="pj-meter-mid"></span></div>
        <div class="pj-prob-note">${days} left · from current category margins vs time remaining — an estimate, not ESPN's projection</div>
      </div>`;
  }
  box.innerHTML = `<div class="pj-card">
      <div class="pj-top"><span class="pj-verdict ${vcls}">${verdict}</span>${tied ? `<span class="pj-tied">${tied} tied</span>` : ''}</div>
      ${meter}
      ${target.length ? `<div class="pj-row"><span class="pj-lbl">🎯 Target</span><span class="pj-chips">${chips(target)}</span></div>` : ''}
      ${defend.length ? `<div class="pj-row"><span class="pj-lbl">🛡 Defend</span><span class="pj-chips">${chips(defend)}</span></div>` : ''}
      <div class="pj-note">${hasSwing ? 'Close categories still in play — focus adds & start/sit here.' : 'No close categories — this week looks decided.'}</div>
    </div>`;
}

// League standings / power rankings table (toggle between the two sorts).
function renderFantasyStandings(sport) {
  const box = $('#fantasy-standings');
  if (!box) return;
  const S = ((fanState.league || {})[sport] || {}).standings;
  if (!S || !S.teams || !S.teams.length) { box.innerHTML = ''; return; }

  // Category power (from /catranks): how much a team's SEASON category totals
  // dominate the league — sum of (teams beaten + 1) across every scored cat, so
  // a #1 finish is worth the most. A roster-strength read that record alone
  // misses early in the year. Keyed by teamId.
  const C = ((fanState.league || {})[sport] || {}).catranks;
  const catPow = {};
  if (C && Array.isArray(C.teams)) {
    C.teams.forEach((t) => {
      let p = 0;
      Object.values(t.cats || {}).forEach((c) => { if (c && c.rank && c.of) p += (c.of - c.rank + 1); });
      catPow[String(t.teamId)] = p;
    });
  }
  const haveCats = Object.keys(catPow).length > 0;

  let sortBy = fanState.standSort || 'standing';
  if (sortBy === 'cats' && !haveCats) sortBy = 'standing';
  const teams = [...S.teams].sort((a, b) => {
    if (sortBy === 'power') return (b.powerScore || 0) - (a.powerScore || 0);
    if (sortBy === 'cats') return (catPow[String(b.teamId)] || 0) - (catPow[String(a.teamId)] || 0);
    return (a.standing || 99) - (b.standing || 99);
  });

  // Last column is dynamic: Power score, or Category power when that sort is on.
  const lastHead = sortBy === 'cats' ? 'CatPwr' : 'Power';
  const maxPow = Math.max(...teams.map((t) => t.powerScore || 0), 1);
  const maxCat = Math.max(...Object.values(catPow), 1);
  const rows = teams.map((t, i) => {
    const rec = `${t.wins ?? 0}-${t.losses ?? 0}${t.ties ? '-' + t.ties : ''}`;
    const l5 = (t.last5 || '').split('').map((c) => `<span class="f-${c.toLowerCase()}">${c}</span>`).join('');
    const useCat = sortBy === 'cats';
    const val = useCat ? (catPow[String(t.teamId)] ?? null) : (t.powerScore ?? null);
    const barW = Math.round(100 * ((useCat ? (catPow[String(t.teamId)] || 0) / maxCat : (t.powerScore || 0) / maxPow)));
    return `<tr class="${t.isMe ? 'me' : ''}">
        <td class="st-rank">${i + 1}</td>
        <td class="st-team">${esc(t.team)}${t.isMe ? ' <span class="st-you">you</span>' : ''}</td>
        <td class="st-rec">${rec}</td>
        <td class="st-l5">${l5 || '—'}</td>
        <td class="st-pow"><span class="pow-bar" style="width:${barW}%"></span><span class="pow-num">${val ?? '–'}</span></td>
      </tr>`;
  }).join('');
  box.innerHTML = `
    <h2 class="section-title" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">League Analyzer
      <span class="chips st-toggle" style="margin:0">
        <button class="chip ${sortBy === 'standing' ? 'active' : ''}" data-s="standing">Standings</button>
        <button class="chip ${sortBy === 'power' ? 'active' : ''}" data-s="power">Power</button>
        ${haveCats ? `<button class="chip ${sortBy === 'cats' ? 'active' : ''}" data-s="cats">Category</button>` : ''}
      </span></h2>
    <table class="st-table"><thead><tr><th></th><th>Team</th><th>Rec</th><th>L5</th><th>${lastHead}</th></tr></thead>
      <tbody>${rows}</tbody></table>
    <div class="none" style="margin-top:6px">${sortBy === 'cats'
      ? 'Category power = how much each team’s season totals dominate the league across all scored cats (higher = stronger roster).'
      : sortBy === 'power' ? 'Power = 60% record + 40% recent form.' : 'Sorted by league standing.'}</div>`;
  box.querySelectorAll('.st-toggle .chip').forEach((b) => {
    b.onclick = () => { fanState.standSort = b.dataset.s; renderFantasyStandings(sport); };
  });
}

// Playoff Predictor: Monte-Carlo odds from the backend /playoffs sim (each
// remaining matchup decided by season category strength). Rows are pre-sorted
// by odds; a dashed line marks the playoff cut (top `slots`). Inline styles
// (per the v74 visibility lesson) so it renders regardless of stylesheet.
function renderPlayoffs(sport) {
  const box = $('#fantasy-playoffs');
  if (!box) return;
  const P = ((fanState.league || {})[sport] || {}).playoffs;
  if (sport !== 'baseball' || !P || !Array.isArray(P.teams) || !P.teams.length) { box.innerHTML = ''; return; }
  const slots = P.slots || 6;
  const wkLeft = P.gamesLeft || 0;
  const me = P.teams.find((t) => t.isMe);
  const oddColor = (o) => o >= 85 ? '#3ad29f' : o >= 50 ? '#ffd166' : o >= 15 ? '#e0a458' : '#8a93a3';
  const tag = (t) => t.clinched ? ' 🔒' : t.eliminated ? ' ❌' : '';
  const rows = P.teams.map((t, i) => {
    const rec = `${t.wins ?? 0}-${t.losses ?? 0}${t.ties ? '-' + t.ties : ''}`;
    const o = t.playoffOdds;
    const col = oddColor(o);
    const cut = i === slots ? 'border-top:2px dashed rgba(224,164,88,.7);' : '';
    const bg = t.isMe ? 'background:rgba(58,210,159,.14);' : '';
    return `<div style="${cut}${bg}display:grid;grid-template-columns:22px 1fr auto;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid var(--line)">
        <div style="color:var(--muted);font-size:max(11px,.85em);text-align:center">${i + 1}</div>
        <div style="min-width:0">
          <div style="font-weight:700;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.team)}${t.isMe ? ' <span style="color:var(--accent);font-size:max(11px,.8em)">you</span>' : ''}${tag(t)}</div>
          <div style="height:5px;border-radius:3px;background:rgba(128,128,128,.22);margin-top:4px;overflow:hidden"><span style="display:block;height:100%;width:${Math.max(2, Math.round(o))}%;background:${col}"></span></div>
        </div>
        <div style="text-align:right;min-width:92px">
          <div style="font-weight:800;color:${col}">${o}%</div>
          <div style="color:var(--muted);font-size:max(11px,.78em)">${rec} · proj ${t.projWins}</div>
        </div>
      </div>`;
  }).join('');
  const model = P.usedCategoryModel ? 'category-strength model' : 'record-based';
  const verdict = me ? `You: <b style="color:${oddColor(me.playoffOdds)}">${me.playoffOdds}% to make it</b> (proj seed ${me.avgSeed}). ` : '';
  box.innerHTML = `<h2 class="section-title">Playoff Predictor</h2>
    <div class="none" style="margin-bottom:8px">${verdict}${slots}-team playoff · ${wkLeft} ${wkLeft === 1 ? 'week' : 'weeks'} to go · ${(P.sims || 0).toLocaleString()} sims · ${model}. Dashed line = playoff cut.</div>
    <div style="border:1px solid var(--line);border-radius:12px;overflow:hidden">${rows}</div>`;
}

// Run any player list through the same recent-form engine the roster uses;
// returns each player annotated with its hot/cold tag (baseball only).
async function computeRosterForm(players, fSport) {
  if (fSport !== 'baseball') return [];
  const sport = 'mlb';
  const idx = await baseballPlayerIndex().catch(() => ({}));
  players.forEach((p) => { p._team = p.team || idx[nameKey(p.name)] || ''; });
  const teams = [...new Set(players.map((p) => p._team).filter(Boolean))];
  // Resolve team IDs the same way fillSeasonStats does: start from the /teams
  // endpoint, then overlay today's live scoreboard IDs (the source proven to
  // work in-browser). Without the scoreboard overlay, resolution often fails.
  const ids = await leagueTeamIds(sport).catch(() => ({}));
  Object.entries(fanState.gamesByTeam || {}).forEach(([name, pg]) => {
    const id = pg.side === 'home' ? pg.g.home.id : pg.g.away.id;
    if (id) ids[name.toLowerCase()] = id;
  });
  const idMaps = {};
  await Promise.all(teams.map(async (t) => {
    const id = ids[t.toLowerCase()]; if (!id) return;
    idMaps[t] = await rosterIdMap(sport, id).catch(() => ({}));
  }));
  const out = [];
  await Promise.all(players.map(async (p) => {
    const aid = p._team ? (idMaps[p._team] || {})[nameKey(p.name)] : null;
    const hc = aid ? hotCold(fSport, await athleteGamelog(sport, aid).catch(() => null), p.isPitcher) : null;
    out.push({ ...p, team: p._team, hc });
  }));
  return out;
}

// Sort key: hot first, then steady, then cold.
const formRank = (p) => (p.hc && p.hc.tag === 'hot') ? 0 : (p.hc && p.hc.tag === 'cold') ? 2 : 1;

// One row: name (+ hot/cold icon), position·team·meta, recent-form line.
function playerFormRow(p, meta) {
  const tag = p.hc && p.hc.tag;
  const icon = tag === 'hot' ? '🔥 ' : tag === 'cold' ? '🥶 ' : '';
  const abbr = MLB_ABBR[p.team] || '';
  const line = p.hc ? (p.hc.lead || p.hc.detail || '') : '';
  return `<div class="wv-item ${tag || ''}">
      <div class="wv-main"><span class="wv-name">${icon}${esc(p.name)}</span>
        <span class="wv-meta">${esc(p.pos)}${abbr ? ' · ' + esc(abbr) : ''}${meta ? ' · ' + esc(meta) : ''}</span></div>
      <div class="wv-hot">${line ? `<span class="hc-tag ${tag || 'flat'}">${line}</span>` : '<span class="hc-detail">recent form n/a</span>'}</div>
    </div>`;
}

async function renderWaivers(sport) {
  const box = $('#fantasy-waivers');
  if (!box) return;
  const fa = ((fanState.league || {})[sport] || {}).freeAgents;
  if (sport !== 'baseball' || !fa || !fa.players || !fa.players.length) { box.innerHTML = ''; return; }
  box.innerHTML = '<h2 class="section-title">Waiver Wire — Top Available</h2><div class="none">Scanning available players for recent form…</div>';
  const form = await computeRosterForm(fa.players.slice(0, 30), sport);
  if (fanState.sport !== sport) return; // user switched away while scanning
  // Hot pickups first, then by ownership (most-rostered = most relevant).
  form.sort((a, b) => formRank(a) - formRank(b) || (b.owned ?? 0) - (a.owned ?? 0));
  const hotCount = form.filter((p) => p.hc && p.hc.tag === 'hot').length;
  const rows = form.slice(0, 12).map((p) => {
    const owned = p.owned != null && p.owned >= 0 ? `${Math.round(p.owned)}% owned` : '';
    return playerFormRow(p, owned);
  }).join('');
  const runLbl = nextWaiverRunLabel();
  box.innerHTML = `<h2 class="section-title">Waiver Wire — Top Available</h2>
    <div class="none" style="margin-bottom:8px">Best available players in your league${hotCount ? ` — <span style="color:var(--accent)">🔥 ${hotCount} trending hot</span>` : ''}. Hot streaks listed first.${runLbl ? ` <span class="wv-run">⏰ ${runLbl}</span>` : ''}</div>
    <div class="wv-list">${rows}</div>`;

  // Stash the hottest available players so renderAddDrop can pair them with the
  // coldest droppable roster players (the other half comes from fillSeasonStats;
  // whichever finishes last renders the pairing).
  fanState.faHot = form.filter((p) => p.hc && p.hc.tag === 'hot')
    .map((p) => ({ name: p.name, isPitcher: !!p.isPitcher, lead: (p.hc && p.hc.lead) || '', owned: p.owned }));
  renderAddDrop(sport);
}

// Waivers in the owner's league process Wed & Sun at 11 PM ET. Surface the next
// run so pickups are framed around when they'd actually go through (you can't
// stream a player for "today" — adds clear only on those two nights).
function nextWaiverRun() {
  const et = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  for (let add = 0; add < 8; add++) {
    const d = new Date(et);
    d.setDate(et.getDate() + add);
    d.setHours(23, 0, 0, 0);
    if ((d.getDay() === 0 || d.getDay() === 3) && d > et) return d; // Sun=0, Wed=3
  }
  return null;
}
function nextWaiverRunLabel() {
  const d = nextWaiverRun();
  if (!d) return '';
  const et = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const sameDay = d.toDateString() === et.toDateString();
  const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()];
  return `Next waiver run: ${sameDay ? 'tonight' : day} 11 PM ET`;
}

// Turn the hottest available free agents into concrete suggestions. Each hot
// pickup is paired with a same-type roster player to drop (hitter↔hitter,
// pitcher↔pitcher): a cold/drop-watch player first, else the weakest droppable
// roster spot. If you have hot pickups but no clearly droppable player, we still
// surface the add with an "open a roster spot" note rather than show a bare,
// empty heading. Needs faHot (renderWaivers); dropPool/dropCandidates come from
// fillSeasonStats — whichever finishes last renders the suggestions.
function renderAddDrop(sport) {
  const box = $('#fantasy-adddrop');
  if (!box) return;
  if (sport !== 'baseball' || fanState.sport !== sport) { box.innerHTML = ''; return; }
  const head = '<h2 class="section-title">Suggested Moves</h2>';
  const note = (msg) => { box.innerHTML = `${head}<div class="none" style="margin-bottom:4px">${msg}</div>`; };
  try {
    const adds = (fanState.faHot || []).slice();
    // No hot pickups loaded yet → say so plainly rather than leave a blank gap.
    if (!adds.length) { note('No hot free agents to suggest right now — check the Waiver Wire below.'); return; }
    const cold = fanState.dropCandidates || [], pool = fanState.dropPool || [];
    const needs = fanState.catNeeds || { hitters: [], pitchers: [] };
    const needLabel = (a) => (a.isPitcher ? needs.pitchers : needs.hitters).join('/');
    const helpsNeed = (a) => !!needLabel(a);
    // Pickups that fill a THIN category (from Category Strengths) sort first.
    adds.sort((a, b) => (helpsNeed(b) ? 1 : 0) - (helpsNeed(a) ? 1 : 0));
    const used = new Set();
    const pickDrop = (a) => {
      let d = cold.find((x) => x.isPitcher === a.isPitcher && !used.has(x.name));
      if (!d) d = pool.find((x) => x.isPitcher === a.isPitcher && !used.has(x.name));
      if (d) used.add(d.name);
      return d || null;
    };
    const moves = adds.slice(0, 3).map((a) => ({ a, drop: pickDrop(a) }));
    // NOTE: rendered with INLINE styles (no class dependency). An identical
    // class-based version rendered invisibly on the owner's device despite the
    // cards being present in the DOM and the CSS being valid — cause unknown, so
    // we inline the essentials to guarantee they show regardless of stylesheet.
    const chip = (color, bg, label) => `<span style="display:inline-block;color:${color};background:${bg};font-weight:800;font-size:11px;padding:1px 6px;border-radius:6px;margin-right:5px">${label}</span>`;
    const lineCss = 'font-size:13.5px;color:#e8efed;line-height:1.45';
    const leadCss = 'color:#a5acaf;font-size:12px';
    const dropLine = (drop) => drop
      ? `<div style="${lineCss}">${chip('#ffd166', 'rgba(255,209,102,.16)', '－ DROP')}${esc(drop.name)}${drop.lead ? ` <span style="${leadCss}">${esc(drop.lead)}</span>` : ''}</div>`
      : `<div style="${lineCss};color:#a5acaf">${chip('#a5acaf', 'rgba(255,255,255,.1)', '🆓 OPEN')}open a roster spot to add</div>`;
    const rows = moves.map(({ a, drop }) => {
      const need = helpsNeed(a) ? ` <span style="color:#3ad29f;font-size:11.5px;font-weight:700">🎯 fills ${esc(needLabel(a))} need</span>` : '';
      return `<div style="background:#16211f;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:10px 12px;margin-bottom:8px">`
        + `<div style="${lineCss};margin-bottom:4px">${chip('#3ad29f', 'rgba(58,210,159,.16)', '＋ ADD')}<b>${esc(a.name)}</b>${a.lead ? ` <span style="${leadCss}">${esc(a.lead)}</span>` : ''}${need}</div>`
        + `${dropLine(drop)}</div>`;
    }).join('');
    const needLine = (needs.hitters.length || needs.pitchers.length)
      ? `Prioritizing your thin categories (${esc([...needs.hitters, ...needs.pitchers].join(', '))}). `
      : '';
    box.innerHTML = `${head}
    <div class="none" style="margin-bottom:8px">${needLine}Hot free agents worth adding, paired with a cold or weak same-position player to drop where you have one. Adds clear ${esc(nextWaiverRunLabel().replace('Next waiver run: ', '') || 'on waiver night')}.</div>
    <div>${rows}</div>`;
  } catch (e) {
    note(`Couldn’t build suggestions: ${esc(String((e && e.message) || e))}`);
  }
  // Async fantasy sections (Waiver Wire, Category Strengths, Suggested Moves)
  // finish after the initial jump-nav is built, so refresh it now that their
  // headings exist. This is the terminal call in each async flow.
  injectJumpNav('fantasy');
  applySections('fantasy');
}

// Opponent overview: a head-to-head SEASON comparison — my team vs this week's
// opponent in each scored category, so you can see at a glance where you stack
// up. Totals + league rank come from the backend /catranks endpoint; lower rank
// = better (reverse categories like ERA/WHIP are already handled server-side).
function renderOpponent(sport) {
  const box = $('#fantasy-opponent');
  if (!box) return;
  const C = ((fanState.league || {})[sport] || {}).catranks;
  if (sport !== 'baseball' || !C || !C.categories || !C.categories.length || !Array.isArray(C.teams)) {
    box.innerHTML = ''; return;
  }
  const me = C.teams.find((t) => t.isMe);
  const opp = C.teams.find((t) => t.isOpp);
  if (!me || !opp) { box.innerHTML = ''; return; }

  let win = 0, lose = 0, tie = 0;
  const rows = orderCats(C.categories).map((cat) => {
    const mc = (me.cats || {})[cat], oc = (opp.cats || {})[cat];
    const mr = mc ? mc.rank : null, or_ = oc ? oc.rank : null;
    // Lower rank wins. Missing data → no verdict for that row.
    let meWins = null;
    if (mr != null && or_ != null) { meWins = mr < or_ ? true : mr > or_ ? false : null; if (meWins === true) win++; else if (meWins === false) lose++; else tie++; }
    const cell = (c, isWin) => {
      const val = c ? fmtCat(cat, c.value) : '–';
      const rk = c ? ` <span style="opacity:.6;font-size:max(11px,.8em)">#${c.rank}</span>` : '';
      const col = isWin === true ? 'var(--accent)' : isWin === false ? 'var(--muted,#8a93a3)' : 'var(--text,#e6e9ef)';
      return `<span style="font-weight:700;color:${col}">${val}${rk}</span>`;
    };
    return `<div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid rgba(255,255,255,.06)">
        <div style="text-align:right">${cell(mc, meWins === true)}</div>
        <div style="text-align:center;font-size:max(11px,.78em);letter-spacing:.04em;opacity:.7;min-width:46px">${esc(cat)}</div>
        <div style="text-align:left">${cell(oc, meWins === false)}</div>
      </div>`;
  }).join('');

  box.innerHTML = `<h2 class="section-title">How You Stack Up — vs ${esc(opp.team)}</h2>
    <div class="none" style="margin-bottom:8px">Season category totals · <b>you ${win}</b> – ${lose} ${opp.team ? '' : ''}${tie ? `· ${tie} even ` : ''}vs ${esc(opp.team)} (across ${C.teamCount || '–'} teams; <span style="opacity:.6">#rank</span>). <span style="color:var(--accent)">Green = you're ahead.</span></div>
    <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding:4px 10px;font-size:max(11px,.74em);letter-spacing:.04em;opacity:.7">
        <div style="text-align:right;font-weight:700">YOU</div><div style="text-align:center">CAT</div><div style="text-align:left;font-weight:700">${esc(opp.team).toUpperCase()}</div>
      </div>
    ${rows}`;
}

let MLB_INDEX = null;
async function baseballPlayerIndex() {
  if (MLB_INDEX) return MLB_INDEX;
  try { const c = JSON.parse(localStorage.getItem('sportshub:mlbidx') || 'null'); if (c && Date.now() - c.t < 86400000 && c.m) { MLB_INDEX = c.m; return MLB_INDEX; } } catch (_) {}
  const idx = {};
  let loaded = 0;
  await Promise.all(Object.entries(MLB_ABBR).map(async ([name, abbr]) => {
    const data = await fetchJSON(`${SITE}/baseball/mlb/teams/${abbr}/roster`, 24 * 3600000).catch(() => null);
    if (data?.athletes?.length) loaded++;
    (data?.athletes || []).forEach((grp) => (grp.items || grp.athletes || [grp]).forEach((a) => {
      const nm = a?.displayName || a?.fullName; if (nm) { const k = nameKey(nm); if (!idx[k]) idx[k] = name; }
    }));
  }));
  // v308 (bug-echo): only a COMPLETE index is cached. A partial or empty one
  // (failed roster fetches) used to be saved for 24h and pinned in memory, so
  // players on the missing teams stayed unmatched all day. Use it for this
  // render only and try again next time.
  if (loaded === Object.keys(MLB_ABBR).length) {
    MLB_INDEX = idx;
    try { localStorage.setItem('sportshub:mlbidx', JSON.stringify({ t: Date.now(), m: idx })); } catch (_) {}
  }
  return idx;
}
async function autoResolveTeams(roster) {
  const idx = await baseballPlayerIndex();
  let changed = false;
  roster.forEach((p) => { if (!p.team) { const t = idx[nameKey(p.name)]; if (t) { p.team = t; changed = true; } } });
  if (changed) saveRoster('baseball', roster);
  return changed;
}
// Season stats from the team-leaders feed (the proven path that already
// powers Top Hitters) -> nameKey -> { ABBR: value }. Covers players who
// appear in their team's leader lists (stars/regulars).
const STAT_CATS = {
  mlb: { AVG: /batting average|^avg$/i, HR: /home runs|^hr$|homeruns/i, RBI: /\brbi\b|runs batted/i, OPS: /ops/i, ERA: /earned run average|^era$/i, WHIP: /whip|walks.*hits/i, W: /^wins$|^w$/i, K: /strikeouts|^so$|^k$/i },
  nfl: { PYDS: /passing yards/i, PTD: /passing touchdowns/i, INT: /interceptions/i, RYDS: /rushing yards/i, RTD: /rushing touchdowns/i, REC: /receptions/i, RECYDS: /receiving yards/i, RECTD: /receiving touchdowns/i },
};
async function teamSeasonMap(sport, teamId) {
  const y = new Date().getFullYear();
  const core = sport === 'mlb' ? BBCORE : FBCORE;
  const path = LEAGUES[sport].espnPath;
  const [lead, roster] = await Promise.all([
    safeJSON(`${core}/seasons/${y}/types/2/teams/${teamId}/leaders`, 6 * 3600000),
    safeJSON(`${SITE}/${path}/teams/${teamId}/roster`, 12 * 3600000),
  ]);
  const idName = {};
  (roster?.athletes || []).forEach((grp) => (grp.items || grp.athletes || [grp]).forEach((a) => { if (a?.id) idName[a.id] = nameKey(a.displayName || a.fullName); }));
  const cats = lead?.categories || [];
  const stat = {};
  Object.entries(STAT_CATS[sport] || {}).forEach(([abbr, re]) => {
    const c = cats.find((c) => [c.abbreviation, c.name, c.displayName].some((v) => v && re.test(v)));
    (c?.leaders || []).forEach((L) => { const k = idName[refId(L.athlete?.$ref)]; if (k) (stat[k] = stat[k] || {})[abbr] = L.displayValue ?? L.value; });
  });
  return stat;
}
function seasonLine(fSport, player, s) {
  if (!s) return '';
  const bits = [];
  if (fSport === 'baseball') {
    if (isPitcher(player)) { if (s.W != null) bits.push(`${s.W} W`); if (s.ERA != null) bits.push(`${s.ERA} ERA`); if (s.WHIP != null) bits.push(`${s.WHIP} WHIP`); if (s.K != null) bits.push(`${s.K} K`); }
    else { if (s.AVG != null) bits.push(`${s.AVG} AVG`); if (s.HR != null) bits.push(`${s.HR} HR`); if (s.RBI != null) bits.push(`${s.RBI} RBI`); if (s.OPS != null) bits.push(`${s.OPS} OPS`); }
  } else {
    const pos = (player.pos || player.slot || '').toUpperCase();
    if (/QB/.test(pos)) { if (s.PYDS != null) bits.push(`${s.PYDS} yds`); if (s.PTD != null) bits.push(`${s.PTD} TD`); if (s.INT != null) bits.push(`${s.INT} INT`); }
    else if (/RB|HB|FB/.test(pos)) { if (s.RYDS != null) bits.push(`${s.RYDS} rush`); if (s.RTD != null) bits.push(`${s.RTD} TD`); }
    else if (/WR|TE/.test(pos)) { if (s.REC != null) bits.push(`${s.REC} rec`); if (s.RECYDS != null) bits.push(`${s.RECYDS} yds`); if (s.RECTD != null) bits.push(`${s.RECTD} TD`); }
  }
  return bits.join(' · ');
}
// nameKey -> athlete id, from a team roster.
async function rosterIdMap(sport, teamId) {
  const path = LEAGUES[sport].espnPath;
  const data = await fetchJSON(`${SITE}/${path}/teams/${teamId}/roster`, 12 * 3600000).catch(() => null);
  const map = {};
  (data?.athletes || []).forEach((grp) => (grp.items || grp.athletes || [grp]).forEach((a) => {
    if (a?.id && (a.displayName || a.fullName)) map[nameKey(a.displayName || a.fullName)] = a.id;
  }));
  return map;
}
// Game-by-game log for an athlete (recent-form source).
async function athleteGamelog(sport, athleteId) {
  const path = LEAGUES[sport].espnPath;
  const data = await fetchJSON(`https://site.web.api.espn.com/apis/common/v3/sports/${path}/athletes/${athleteId}/gamelog`, 3 * 3600000).catch(() => null);
  if (!data) return null;
  const names = (data.names || data.labels || []).map((n) => (n || '').toLowerCase());
  const meta = data.events || {};
  const games = [];
  (data.seasonTypes || []).forEach((stp) => (stp.categories || []).forEach((cat) => (cat.events || []).forEach((e) => {
    const id = e.eventId || e.id; const m = meta[id] || {};
    const d = m.gameDate || m.date;
    const dict = {}; (e.stats || []).forEach((v, i) => { if (names[i]) dict[names[i]] = v; });
    games.push({ date: d ? new Date(d) : null, dict });
  })));
  return games;
}
const numv = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const ipToOuts = (v) => { const f = numv(v); const w = Math.floor(f); return w * 3 + Math.round((f - w) * 10); };
// pull a stat from a (lowercased-key) game dict by trying several names
const gv = (d, ...keys) => { for (const k of keys) if (d[k] != null && d[k] !== '') return numv(d[k]); return 0; };
const gvRaw = (d, ...keys) => { for (const k of keys) if (d[k] != null && d[k] !== '') return d[k]; return 0; };
// Recent-form trend + a game-log-computed season line (works for everyone,
// not just team leaders). Hitters: last 20 days. Pitchers: last 5 outings.
function hotCold(fSport, games, pitcher) {
  if (!games || games.length < 2) return null;
  const dated = games.filter((g) => g.date && !isNaN(g.date));
  const now = Date.now(), day = 86400000;
  const within = (d) => dated.filter((g) => now - g.date.getTime() <= d * day);
  const desc = [...dated].sort((a, b) => b.date - a.date);
  const lastN = (n) => desc.slice(0, n);
  if (fSport === 'baseball') {
    if (pitcher) {
      const agg = (gs) => {
        let er = 0, o = 0, bb = 0, h = 0, k = 0;
        gs.forEach((g) => {
          const d = g.dict;
          er += gv(d, 'earnedruns', 'er');
          o += ipToOuts(gvRaw(d, 'inningspitched', 'ip', 'innings'));
          bb += gv(d, 'walks', 'bb', 'baseonballs');
          h += gv(d, 'hits', 'h');
          k += gv(d, 'strikeouts', 'k', 'so');
        });
        return o ? { era: (er * 27) / o, whip: ((bb + h) * 3) / o, o, k, g: gs.length, ip: (o / 3).toFixed(1) } : null;
      };
      const s = agg(games), w = agg(lastN(5));
      if (!s) return null;
      const e = (x) => (x ? x.era.toFixed(2) : '–'), wh = (x) => (x ? x.whip.toFixed(2) : '–');
      let tag = '';
      if (w && w.o >= 9) { const eImp = s.era - w.era, whImp = s.whip - w.whip; tag = (eImp >= 0.75 || whImp >= 0.15) ? 'hot' : (eImp <= -0.75 || whImp <= -0.15) ? 'cold' : ''; }
      const detail = [
        `Last 5 outings: ${e(w)} ERA · ${wh(w)} WHIP${w ? ` · ${w.k} K in ${w.ip} IP` : ''}`,
        `Season: ${e(s)} ERA · ${wh(s)} WHIP · ${s.k} K in ${s.ip} IP`,
      ].join('<br>');
      const lead = w ? `${e(w)} ERA · ${wh(w)} WHIP (L5)` : '';
      const season = `${e(s)} ERA · ${wh(s)} WHIP · ${s.k} K`;
      return { tag, detail, lead, season };
    }
    // hitters by OPS
    const agg = (gs) => {
      let h = 0, ab = 0, d = 0, t = 0, hr = 0, bb = 0, hbp = 0, sf = 0, rbi = 0;
      gs.forEach((g) => {
        const x = g.dict;
        h += gv(x, 'hits', 'h'); ab += gv(x, 'atbats', 'ab');
        d += gv(x, 'doubles', '2b'); t += gv(x, 'triples', '3b'); hr += gv(x, 'homeruns', 'hr');
        bb += gv(x, 'walks', 'bb'); hbp += gv(x, 'hitbypitch', 'hbp'); sf += gv(x, 'sacrificeflies', 'sacflies', 'sf');
        rbi += gv(x, 'rbis', 'rbi', 'runsbattedin');
      });
      if (!ab) return null;
      const tb = h + d + 2 * t + 3 * hr;
      return { ops: (h + bb + hbp) / ((ab + bb + hbp + sf) || ab) + tb / ab, avg: h / ab, hr, rbi, h, ab, g: gs.length };
    };
    const s = agg(games), w = agg(within(20));
    if (!s) return null;
    const o = (x) => (x ? ops3(x.ops) : '–'), a = (x) => (x ? ops3(x.avg) : '–');
    let tag = '';
    if (w && w.ab >= 20) { const diff = w.ops - s.ops; tag = diff >= 0.060 ? 'hot' : diff <= -0.060 ? 'cold' : ''; }
    const detail = [
      `Last 20d: ${o(w)} OPS · ${a(w)} AVG${w ? ` · ${w.hr} HR · ${w.rbi} RBI (${w.h}-${w.ab}, ${w.g}g)` : ''}`,
      `Season: ${o(s)} OPS · ${a(s)} AVG · ${s.hr} HR · ${s.rbi} RBI`,
    ].join('<br>');
    const lead = w ? `${o(w)} OPS (20d)` : '';
    const season = `${o(s)} OPS · ${a(s)} AVG · ${s.hr} HR · ${s.rbi} RBI`;
    return { tag, detail, lead, season };
  }
  return null; // football trends added when the season has data
}

async function fillSeasonStats(roster, fSport) {
  const sport = fSport === 'baseball' ? 'mlb' : 'nfl';
  // Resolve team IDs: start from the teams endpoint, then override with the
  // live scoreboard IDs (the source that's proven to work in-browser).
  const ids = await leagueTeamIds(sport).catch(() => ({}));
  Object.entries(fanState.gamesByTeam || {}).forEach(([name, pg]) => {
    const id = pg.side === 'home' ? pg.g.home.id : pg.g.away.id;
    if (id) ids[name.toLowerCase()] = id;
  });
  const teams = [...new Set(roster.filter((p) => p.team).map((p) => p.team))];
  const sMaps = {}, idMaps = {};
  await Promise.all(teams.map(async (t) => {
    const id = ids[t.toLowerCase()]; if (!id) return;
    [sMaps[t], idMaps[t]] = await Promise.all([teamSeasonMap(sport, id).catch(() => ({})), rosterIdMap(sport, id).catch(() => ({}))]);
  }));

  const hot = [], cold = [], drops = [], dropPool = [], hitStats = [], pitStats = [];
  await Promise.all(roster.map(async (p, i) => {
    const seasEl = document.getElementById(`fseas-${i}`);
    const trendEl = document.getElementById(`ftrend-${i}`);
    const arrowEl = document.getElementById(`farrow-${i}`);
    const leadEl = document.getElementById(`flead-${i}`);
    if (!seasEl) return;
    if (!p.team) { seasEl.textContent = 'set a team to load stats'; return; }
    const sraw = (sMaps[p.team] || {})[nameKey(p.name)];
    let season = seasonLine(fSport, p, sraw);
    // Roster category profile (baseball): collect each player's season stats.
    if (fSport === 'baseball' && sraw) {
      const num = (v) => { const n = parseFloat(v); return Number.isNaN(n) ? null : n; };
      if (isPitcher(p)) pitStats.push({ ERA: num(sraw.ERA), WHIP: num(sraw.WHIP), K: num(sraw.K), W: num(sraw.W) });
      else hitStats.push({ HR: num(sraw.HR), RBI: num(sraw.RBI), OPS: num(sraw.OPS), AVG: num(sraw.AVG) });
    }
    // Season value — so Suggested Moves NEVER tells you to drop a real contributor.
    // `essential` = a genuine producer (a good rate stat or real counting totals);
    // `weakKey` ranks the rest weakest-first. Rate stats (OPS/ERA/WHIP) are the safe
    // signal. A player with no season stats stays OUT of the drop pool entirely, so
    // we never recommend cutting someone we simply couldn't match/value.
    let essential = false, weakKey = null, weakHint = '';
    if (fSport === 'baseball' && sraw) {
      const num = (v) => { const n = parseFloat(v); return Number.isNaN(n) ? null : n; };
      if (isPitcher(p)) {
        const era = num(sraw.ERA), whip = num(sraw.WHIP), k = num(sraw.K), w = num(sraw.W);
        essential = (era != null && era <= 3.90) || (whip != null && whip <= 1.25) || (k != null && k >= 100) || (w != null && w >= 8);
        weakKey = era != null ? -era : -99;          // higher ERA → weaker → sorted first
        if (era != null) weakHint = `${era.toFixed(2)} ERA`;
      } else {
        const ops = num(sraw.OPS), hr = num(sraw.HR), rbi = num(sraw.RBI);
        essential = (ops != null && ops >= 0.760) || (hr != null && hr >= 16) || (rbi != null && rbi >= 50);
        weakKey = ops != null ? ops : -1;            // lower OPS → weaker → sorted first
        if (ops != null) weakHint = `${ops.toFixed(3)} OPS`;
      }
    }
    let tag = '', lead = '';
    const aid = (idMaps[p.team] || {})[nameKey(p.name)];
    if (aid) {
      const hc = hotCold(fSport, await athleteGamelog(sport, aid).catch(() => null), isPitcher(p));
      if (hc) {
        if (!season && hc.season) season = hc.season; // gamelog fallback for non-leaders
        tag = hc.tag; lead = hc.lead || '';
        if (trendEl) trendEl.innerHTML = `<div class="hc ${hc.tag}"><span class="hc-tag">${hc.tag === 'hot' ? '🔥 Hot' : hc.tag === 'cold' ? '🥶 Cold' : '📊 Steady'}</span><span class="hc-detail">${hc.detail}</span></div>`;
        if (arrowEl) { arrowEl.textContent = hc.tag === 'hot' ? '▲' : hc.tag === 'cold' ? '▼' : '▬'; arrowEl.className = `arrow ${hc.tag || 'flat'}`; }
        if (leadEl) leadEl.textContent = hc.lead || '';
        if (hc.tag === 'hot') hot.push({ name: p.name, lead: hc.lead });
        else if (hc.tag === 'cold' && p.status !== 'il') {
          cold.push({ name: p.name, lead: hc.lead });                 // drop-watch display (still accurate)
          if (!essential) drops.push({ name: p.name, lead: hc.lead, isPitcher: isPitcher(p) }); // but never SUGGEST dropping a star
        }
      }
    }
    // Broader droppable pool (not just cold) so Suggested Moves can still pair a
    // hot pickup with a weak roster spot when nobody is icy-cold. Excludes IL, hot,
    // essential (real contributors), and players we couldn't value; weakest-first
    // ordering is applied after the loop.
    if (p.status !== 'il' && tag !== 'hot' && !essential && weakKey != null) {
      dropPool.push({ name: p.name, isPitcher: isPitcher(p), tag, status: p.status, lead: lead || weakHint, weakKey });
    }
    seasEl.innerHTML = season ? `<b>Season:</b> ${season}` : 'season stats unavailable';
  }));

  // snapshot cards
  const card = (val, lbl, cls) => `<div class="fan-card ${cls || ''}"><div class="big">${val}</div><div class="lbl">${lbl}</div></div>`;
  const ilCount = roster.filter((p) => p.status === 'il').length;
  const needTeam = roster.filter((p) => !p.team).length;
  $('#fantasy-analytics').innerHTML =
    card(hot.length, 'Hot 🔥', hot.length ? 'good' : '') +
    card(cold.length, 'Cold 🥶', cold.length ? 'warn' : '') +
    card(ilCount, 'On IL') +
    (needTeam ? card(needTeam, 'Need team set', 'warn') : '');

  // (Hot & Cold list and Today's Lineup Check removed — the per-player ▲/▼ form
  // arrows live on each roster row, and the hot/cold counts remain in Snapshot.)
  renderCatStrength(fSport, hitStats, pitStats);
  // Fill the cold half of the add/drop pairing, then (re)render it — the hot
  // half (faHot) was set by renderWaivers; whichever finished last completes it.
  fanState.dropCandidates = drops;
  // Weakest-first: cold/drop-watch, then bench, then steady; within a tier, the
  // worst season value (lowest OPS / highest ERA) is the first to go.
  const dropRank = (x) => x.tag === 'cold' ? 0 : x.status === 'bench' ? 1 : 2;
  fanState.dropPool = dropPool.sort((a, b) => dropRank(a) - dropRank(b) || (a.weakKey - b.weakKey));
  renderAddDrop(fSport);
}

// Roster category profile (baseball): where your roster is built to score, from
// each player's season stats. This is a roster profile (NOT league-relative) —
// it counts how many players are strong contributors in each scoring category.
function renderCatStrength(fSport, hitStats, pitStats) {
  const box = $('#fantasy-strength');
  if (!box) return;
  if (fSport !== 'baseball' || (!hitStats.length && !pitStats.length)) { box.innerHTML = ''; return; }
  const atLeast = (arr, key, thr) => arr.filter((s) => s[key] != null && s[key] >= thr).length;
  const atMost = (arr, key, thr) => arr.filter((s) => s[key] != null && s[key] <= thr).length;
  const rate = (n) => (n >= 4 ? 'strong' : n >= 2 ? 'solid' : 'thin');
  const gauges = [
    { cat: 'Power (HR)', n: atLeast(hitStats, 'HR', 18) },
    { cat: 'RBI', n: atLeast(hitStats, 'RBI', 55) },
    { cat: 'Avg / OPS', n: atLeast(hitStats, 'OPS', 0.780) },
    { cat: 'ERA', n: atMost(pitStats, 'ERA', 3.80) },
    { cat: 'WHIP', n: atMost(pitStats, 'WHIP', 1.20) },
    { cat: 'Strikeouts', n: atLeast(pitStats, 'K', 110) },
    { cat: 'Wins', n: atLeast(pitStats, 'W', 8) },
  ];
  // Surface the THIN categories as roster "needs", split hitter vs pitcher, so
  // Suggested Moves can prioritize pickups of the type that addresses a gap.
  const HIT_CATS = ['Power (HR)', 'RBI', 'Avg / OPS'];
  const shortCat = { 'Power (HR)': 'HR', 'RBI': 'RBI', 'Avg / OPS': 'OPS', 'ERA': 'ERA', 'WHIP': 'WHIP', 'Strikeouts': 'K', 'Wins': 'W' };
  const thin = gauges.filter((g) => rate(g.n) === 'thin');
  fanState.catNeeds = {
    hitters: thin.filter((g) => HIT_CATS.includes(g.cat)).map((g) => shortCat[g.cat]),
    pitchers: thin.filter((g) => !HIT_CATS.includes(g.cat)).map((g) => shortCat[g.cat]),
  };
  renderAddDrop(fSport); // re-rank suggestions now that needs are known
  const rows = gauges.map((g) => {
    const r = rate(g.n);
    const icon = r === 'strong' ? '🟢' : r === 'solid' ? '🟡' : '🔴';
    return `<div class="cs-row"><span class="cs-cat">${g.cat}</span><span class="cs-rate ${r}">${icon} ${r}</span><span class="cs-n">${g.n} contributor${g.n === 1 ? '' : 's'}</span></div>`;
  }).join('');
  box.innerHTML = `<h2 class="section-title">Category Strengths</h2>
    <div class="none" style="margin-bottom:8px">From your players’ season stats — where your roster is built to score. Counts strong contributors per category (a guide, not league-relative).</div>
    <div class="cs-list">${rows}</div>`;
}

$('#fan-add').addEventListener('click', () => {
  const name = prompt('Player name?');
  if (!name) return;
  const r = loadRoster(fanState.sport);
  r.push({ name: name.trim(), slot: 'BE', pos: '', status: 'bench', team: '' });
  saveRoster(fanState.sport, r);
  renderFantasy();
});
$('#fan-reset').addEventListener('click', () => {
  if (!confirm('Reset this roster to the default? Your edits will be lost.')) return;
  localStorage.removeItem(fanKey(fanState.sport));
  renderFantasy();
});

// ===================== Collapsible sections (v165) ========================
// Every section in the app folds away. This used to be four tabs only (Eagles,
// Red Sox, NFL, CFB); Fantasy — the longest tab in the app — had no way to
// collapse anything, and neither did Home, AI Picks, Labs or About.
//
// Three things the old version couldn't do, all of which matter once Fantasy
// is in scope:
//   1. REMEMBER. Fantasy re-renders constantly (its sections finish async), and
//      a collapse that pops back open on the next repaint isn't a collapse. The
//      choice is stored per tab + heading and survives re-render and restart.
//   2. NOT EAT CONTROL TAPS. Some headings carry their own controls — the
//      League heading has a Standings/Power toggle inside it — so a click that
//      lands on a nested button/select/link must not also fold the section.
//   3. BE REACHABLE BY KEYBOARD. The chevron is now a real <button> with
//      aria-expanded. The heading itself stays a heading (putting role="button"
//      on an element that contains a button would be invalid), so pointer users
//      can still tap anywhere on the row.
const SECS_KEY = 'sportshub:secs';
const getSecs = () => { try { return JSON.parse(localStorage.getItem(SECS_KEY) || '{}'); } catch (_) { return {}; } };
// Both states are stored (1 = open, 0 = closed). v165 stored only "closed",
// which worked while everything defaulted open — but from v166 most sections
// default CLOSED, so "the owner opened this one" is a choice that has to
// persist too. An absent key still means "use the tab's default", so a newly
// added section behaves like the rest of its tab.
function setSecState(key, open) {
  try {
    const m = getSecs();
    m[key] = open ? 1 : 0;
    localStorage.setItem(SECS_KEY, JSON.stringify(m));
  } catch (_) {}
}
// Stable identity for a section, so a collapse survives a re-render and a
// restart. Its own id is used only when that id came from the markup —
// injectJumpNav assigns POSITIONAL ids (`fantasy-sec-3`) to headings that
// lack one, and those shift whenever an async section lands earlier or later,
// which would silently reattach a saved state to a different section. Heading
// text is the stable identity in that case.
const AUTO_ID = /-sec-\d+$/;
function secKey(scope, h) {
  if (h.id && !AUTO_ID.test(h.id)) return `${scope}|#${h.id}`;
  const c = h.cloneNode(true);
  c.querySelectorAll('.sec-chev, button, select, .chips').forEach((n) => n.remove());
  return `${scope}|${(c.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60)}`;
}
// v272: long pages start with the most useful sections open. Existing saved
// choices win, and jump links open a requested section before scrolling.
const SEC_OPEN_DEFAULT = { eagles:2, redsox:2, nfl:1, cfb:1, nba:1, fantasy:2, pulse:1, predictions:1, labs:1 };
const SEC_OPEN_ALL = Infinity;

// Saved section choices now survive reloads. Do not clear them on startup.
const SEC_RESET_ALL = false;
const SEC_RESET_ON_LOAD = []; // v272: the owner's open/closed choices survive relaunches.
function resetTabSections() {
  try {
    if (SEC_RESET_ALL) { localStorage.removeItem(SECS_KEY); return; }
    const m = getSecs();
    let changed = false;
    Object.keys(m).forEach((k) => {
      if (SEC_RESET_ON_LOAD.includes(k.split('|')[0])) { delete m[k]; changed = true; }
    });
    if (changed) localStorage.setItem(SECS_KEY, JSON.stringify(m));
  } catch (_) {}
}

// Turn a container's headers into tap-to-expand accordion sections.
// Headers with class "acc-open" start expanded (in addition to the first
// openCount). Idempotent: safe to re-run after any partial re-render.
function makeAccordion(container, headerSel, openCount = 0, scope = null) {
  if (!container) return;
  const saved = scope ? getSecs() : null;
  [...container.querySelectorAll(headerSel)].filter((h) => !h.classList.contains('no-acc')).forEach((h, idx) => {
    // Walk forward to the next heading — but stop early at any sibling that
    // CONTAINS a heading of its own. Several sections are rendered into their
    // own wrapper div (#home-board, #fantasy-waivers, #fantasy-strength…), and
    // without this the section above them would swallow them whole: collapsing
    // "My Teams" would take The Board with it.
    const content = []; let n = h.nextElementSibling;
    while (n && !n.matches('[data-acc-boundary]') && !n.matches(headerSel) && !n.querySelector(headerSel)) { content.push(n); n = n.nextElementSibling; }
    h.classList.add('acc-h');
    let chev = h.querySelector('.sec-chev');
    if (!chev) {
      chev = el('button', 'sec-chev', '▸');
      chev.type = 'button';
      chev.setAttribute('aria-label', 'Collapse or expand this section');
      h.appendChild(chev);
    }
    const key = scope ? secKey(scope, h) : null;
    const set = (o, persist) => {
      h.classList.toggle('open', o);
      chev.setAttribute('aria-expanded', String(o));
      content.forEach((c) => { c.style.display = o ? '' : 'none'; });
      if (persist && key) setSecState(key, o);
    };
    // Saved choice wins; otherwise fall back to the tab's default.
    const dflt = idx < openCount || h.classList.contains('acc-open');
    const savedState = key && saved && Object.prototype.hasOwnProperty.call(saved, key) ? saved[key] === 1 : null;
    set(savedState == null ? dflt : savedState, false);
    const toggle = () => set(!h.classList.contains('open'), true);
    h.onclick = (e) => {
      // A tap on a control that lives inside the heading (the League tab's
      // Standings/Power toggle, a chip row, a link) is not a request to fold
      // the section — unless it's our own chevron.
      if (e.target !== chev && e.target.closest('button, select, input, a, .chips')) return;
      toggle();
    };
    h._accSet = set;
  });
}

// Run the accordion over a whole tab panel. Called after every tab render and
// again when Fantasy's async sections land, so late-arriving headings fold too
// and an already-collapsed section stays collapsed through a repaint.
function applySections(name) {
  const panel = document.getElementById(name);
  if (!panel) return;
  makeAccordion(panel, '.section-title, .lad-sec, .ai-section-head',
    SEC_OPEN_DEFAULT[name] ?? SEC_OPEN_ALL, name);
  wireSectionToggle(panel);
  // wireSectionToggle is what decides .sec-all's visibility, so the row's own
  // emptiness can only be settled here, after it has run.
  syncCtlRow(panel.querySelector(':scope > .ctl-row'));
}

// Collapse-all / expand-all for a whole tab (v172). Re-wired on every render —
// the AI Picks tab rebuilds its sections constantly (async trends, a sport
// change), so the label has to be derived from the CURRENT state each time
// rather than remembered. A tab opts in simply by having a `.sec-all` button
// in its markup; there is no list to keep in sync.
//
// The action is whatever is NOT already true of every section: if anything is
// collapsed the button expands, otherwise it collapses. That way one tap
// always changes something, and a half-open tab has an unambiguous next step.
function wireSectionToggle(panel) {
  // v187: the button moved into the tab's control row, so it is no longer a
  // direct child of the panel.
  const btn = panel.querySelector('.sec-all');
  if (!btn) return;
  /* 🚨 VISIBLE sections only — injectJumpNav has had this filter since the
     Football prep view started hiding the baseball half, and this function
     never got it. So the button already read "⌄ ALL 16" over the 14 sections
     you could actually see, and the League History view (which hides the
     whole of #fantasy-now) would have made it far worse: one tap would fold
     14 sections nobody was looking at and relabel itself as though it had
     done nothing. */
  const heads = [...panel.querySelectorAll('.acc-h')].filter((h) => h._accSet && h.offsetParent !== null);
  // One section is not worth a bulk control, and zero means nothing rendered.
  if (heads.length < 2) { btn.hidden = true; return; }
  const closed = heads.filter((h) => !h.classList.contains('open')).length;
  const expand = closed > 0;
  btn.hidden = false;
  btn.textContent = expand ? 'Expand all' : 'Collapse all';
  btn.setAttribute('title', expand ? `Expand all ${heads.length} sections` : `Collapse all ${heads.length} sections`);
  btn.setAttribute('aria-expanded', String(!expand));
  btn.onclick = () => {
    // persist:true on each, so the choice survives the next render exactly the
    // way an individual tap does.
    heads.forEach((h) => h._accSet(expand, true));
    wireSectionToggle(panel);   // relabel for the state we just moved to
    wireScrollSpy.run?.();      // every section just moved; re-spy
  };
}

// --- EAGLES ---------------------------------------------------------------
const NFL_TEAM = `${SITE}/football/nfl/teams/${EAGLES.teamId}`;
const FBCORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues/nfl';
// The season ESPN files football stats under. It rolls over in the summer, so
// from July onward we ask for the new one. (v161: this was hardcoded to 2025 —
// which meant that on kickoff weekend the Eagles tab and Team Research would
// still have been serving last season's numbers.)
const footballSeason = (d = new Date()) => (d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1);
const STAT_SEASON = footballSeason();      // live season (stats/leaders/depth)
const SCHEDULE_SEASON = STAT_SEASON;       // schedule year = the live season
const SCHEDULE_LABEL = `${SCHEDULE_SEASON}-${String((SCHEDULE_SEASON + 1) % 100).padStart(2, '0')}`;
// Current-season stats, leaders and depth charts don't exist until games are
// played, so every core-stats read asks for the live season FIRST and falls
// back to the last completed one. It returns which season actually answered so
// the UI can label it honestly rather than passing last year's numbers off as
// this year's — and it flips itself over the moment real data lands, with no
// code change needed on kickoff weekend.
async function fbSeasonData(urlFor, ttl, hasData) {
  for (const yr of [STAT_SEASON, STAT_SEASON - 1]) {
    const data = await safeJSON(urlFor(yr), ttl);
    if (data && (!hasData || hasData(data))) return { data, season: yr };
  }
  return { data: null, season: STAT_SEASON };
}
const refId = (ref) => (ref || '').match(/\/(?:athletes|teams)\/(\d+)/)?.[1];
const safeJSON = (url, ttl) => fetchJSON(url, ttl).catch(() => null);

// Build a row of quick "form" stat chips for a team-tab hero from the ESPN team
// object's record items — current streak, home/away split, last-10 (MLB), and
// run/point differential. Replaces the old "Next:" line, which just duplicated
// the Next Game section right below the hero. Only chips with data are shown;
// returns '' when nothing is available so the hero stays clean.
function heroFormChips(t, sport) {
  const items = t?.record?.items || [];
  const byType = (types) => items.find((r) => types.includes(String(r.type || '').toLowerCase()));
  const totalItem = byType(['total']) || items[0];
  const statObj = (names) => (totalItem?.stats || []).find((x) => names.includes(String(x.name || '').toLowerCase()));
  const numOf = (names) => {
    const s = statObj(names);
    if (!s) return null;
    const v = s.value != null ? Number(s.value) : parseFloat(s.displayValue);
    return isNaN(v) ? null : v;
  };
  const chips = [];

  // Streak — ESPN sometimes gives displayValue "W3"/"L2", sometimes a bare/signed
  // number (positive = wins, negative = losses). Derive the W/L prefix either way.
  const sk = statObj(['streak']);
  if (sk) {
    const dv = sk.displayValue != null ? String(sk.displayValue) : '';
    let label = null;
    if (/^[WLT]\s*\d/i.test(dv)) label = dv.replace(/\s+/g, '').toUpperCase();
    else {
      const n = sk.value != null ? Number(sk.value) : parseFloat(dv);
      if (!isNaN(n) && n !== 0) label = (n > 0 ? 'W' : 'L') + Math.abs(Math.round(n));
    }
    if (label) chips.push(['Streak', label, 'streak']);
  }

  const home = byType(['home'])?.summary;
  if (home) chips.push(['Home', home, 'home']);
  const away = (byType(['road', 'away']) || {}).summary;
  if (away) chips.push(['Away', away, 'away']);
  // Last 10 is appended by injectHeroLastGame from the schedule (ESPN's team
  // object doesn't reliably carry a "last ten" record item), so it's not here.

  // Run/Point differential — prefer a clean total from pointsFor − pointsAgainst.
  // ESPN's `differential` is often a per-game AVERAGE (e.g. 0.2999…), so convert
  // it to a season total using games played and round to a whole number.
  const gp = (String(totalItem?.summary || '').match(/\d+/g) || []).reduce((n, x) => n + +x, 0) || null; // W + L + T
  const pf = numOf(['pointsfor']);
  const pa = numOf(['pointsagainst']);
  let diffN = null;
  if (pf != null && pa != null) {
    diffN = pf - pa;
  } else {
    let d = numOf(['pointdifferential', 'pointdiff', 'differential', 'rundifferential', 'avgpointdifferential']);
    if (d != null) diffN = (Math.abs(d) < 3 && gp) ? d * gp : d; // per-game avg → season total
  }
  if (diffN != null) {
    const r = Math.round(diffN);
    if (r !== 0) chips.push([sport === 'mlb' ? 'Run Diff' : 'Pt Diff', (r > 0 ? '+' : '') + r, 'diff']);
  }

  if (!chips.length) return '';
  return '<div class="hero-chips">' + chips.map(([l, v, k]) =>
    `<div class="hero-chip" data-chip="${k}"><span class="hc-v">${esc(String(v))}</span><span class="hc-l">${esc(l)}</span></div>`
  ).join('') + '</div>';
}

// Fixed left-to-right order for the hero chips regardless of which render path
// (sync record chips vs async schedule chips) added them.
const HERO_CHIP_ORDER = ['last', 'streak', 'last10', 'home', 'away', 'diff'];
function orderHeroChips(wrap) {
  if (!wrap) return;
  const rank = (el) => { const i = HERO_CHIP_ORDER.indexOf(el.dataset.chip); return i < 0 ? 99 : i; };
  [...wrap.children].sort((a, b) => rank(a) - rank(b)).forEach((el) => wrap.appendChild(el));
}

// Async companion to heroFormChips: fetch the team's schedule and inject two
// chips computed from it — a "Last · vs OPP  W 5-3" chip at the FRONT of the
// hero's chip row (most recent completed game, within ~15 days so an offseason
// team doesn't surface a months-old result), and a "Last 10  7-3" chip at the
// END. Creates the chip row if the record chips were empty.
async function injectHeroLastGame(sport, path, teamId, heroSel, ttl = 3 * HR) {
  try {
    const data = await safeJSON(`${SITE}/${path}/teams/${teamId}/schedule`, ttl);
    const now = Date.now();
    // Completed games, newest first.
    const done = (data?.events || [])
      .filter((e) => e.date)
      .map((ev) => ({ ev, t: new Date(ev.date).getTime(), comp: ev.competitions?.[0] || {} }))
      .filter((x) => x.t < now && x.comp.status?.type?.completed)
      .sort((a, b) => b.t - a.t);
    if (!done.length) return;
    // Skip ALL schedule chips (last game + last 10 together) when the most recent
    // completed game is stale, so an offseason team never shows a partial/stale
    // subset. Keeps the Eagles and Red Sox heroes behaving identically.
    if (now - done[0].t > 15 * 86400000) return;

    const heroEl = $(heroSel);
    if (!heroEl) return;
    const ensureWrap = () => {
      let w = heroEl.querySelector('.hero-chips');
      if (!w) { heroEl.insertAdjacentHTML('beforeend', '<div class="hero-chips"></div>'); w = heroEl.querySelector('.hero-chips'); }
      return w;
    };

    // Last game.
    const last = done[0];
    {
      const me = (last.comp.competitors || []).find((c) => String(c.team?.id) === String(teamId));
      const opp = (last.comp.competitors || []).find((c) => String(c.team?.id) !== String(teamId));
      if (me) {
        const res = gameResult(me, opp);
        const ms = me.score?.displayValue ?? me.score?.value ?? '';
        const os = opp?.score?.displayValue ?? opp?.score?.value ?? '';
        const home = me.homeAway === 'home';
        const oppAbbr = opp?.team?.abbreviation || opp?.team?.shortDisplayName || 'OPP';
        ensureWrap().insertAdjacentHTML('beforeend',
          `<div class="hero-chip last" data-chip="last"><span class="hc-v ${res.toLowerCase()}">${res} ${esc(String(ms))}-${esc(String(os))}</span><span class="hc-l">Last · ${home ? 'vs' : '@'} ${esc(oppAbbr)}</span></div>`);
      }
    }

    // Last 10 — the record over the 10 most recent completed games.
    const last10 = recordOf(done.slice(0, 10).map(({ comp }) => {
      const me = (comp.competitors || []).find((c) => String(c.team?.id) === String(teamId));
      return me && gameResult(me, comp.competitors.find((c) => c !== me));
    }));
    if (gamesOf(last10) > 0) {
      ensureWrap().insertAdjacentHTML('beforeend',
        `<div class="hero-chip" data-chip="last10"><span class="hc-v">${recordText(last10)}</span><span class="hc-l">Last ${gamesOf(last10)}</span></div>`);
    }
    // Put every chip in the fixed order: Last · Streak · Last 10 · Home · Away · Diff.
    orderHeroChips(heroEl.querySelector('.hero-chips'));
  } catch (e) { /* schedule unreachable — hero still shows record chips */ }
}

async function renderEagles() {
  const id = EAGLES.teamId;
  const [teamR, rosterR, newsR] = await Promise.allSettled([
    fetchJSON(NFL_TEAM, 5 * 60000),
    fetchJSON(`${NFL_TEAM}/roster`, 30 * 60000),
    fetchJSON(`${SITE}/football/nfl/news?team=${id}`, 10 * 60000),
  ]);

  // hero
  const t = teamR.status === 'fulfilled' ? teamR.value.team : null;
  const logo = t?.logos?.[0]?.href;
  const rec = t?.record?.items?.[0]?.summary;
  const standing = t?.standingSummary;
  const next = t?.nextEvent?.[0];
  let hero = `<h2>${logo ? `<img src="${logo}" style="height:30px;vertical-align:middle;margin-right:8px">` : '🦅 '}${t?.displayName || 'Philadelphia Eagles'}</h2>`;
  if (rec || standing) hero += `<div class="muted">${[rec ? `Record ${rec}` : '', standing].filter(Boolean).join(' • ')}</div>`;
  hero += heroFormChips(t, 'nfl');
  $('#eagles-hero').innerHTML = hero;
  injectHeroLastGame('nfl', 'football/nfl', EAGLES.teamId, '#eagles-hero', scheduleTTL(t, 3));

  // coaching staff
  $('#eagles-staff').innerHTML = EAGLES.staff
    .map((s) => `<div class="staff-card"><div class="role">${s.role}</div><div class="who">${s.name}</div></div>`)
    .join('');

  // roster map (id -> player) used by depth chart + leaders
  const groups = rosterR.status === 'fulfilled' ? (rosterR.value.athletes || []) : [];
  const allPlayers = [];
  const idMap = {};
  groups.forEach((grp) => (grp.items || []).forEach((a) => {
    allPlayers.push(a);
    if (a.id) idMap[a.id] = a;
  }));
  const card = (val, lbl) => `<div class="fan-card"><div class="big">${val}</div><div class="lbl">${lbl}</div></div>`;

  // analytics (by the numbers)
  const ages = allPlayers.map((a) => a.age).filter((n) => typeof n === 'number');
  const avgAge = ages.length ? (ages.reduce((s, n) => s + n, 0) / ages.length).toFixed(1) : '–';
  const youngest = allPlayers.filter((a) => a.age).sort((a, b) => a.age - b.age)[0];
  const oldest = allPlayers.filter((a) => a.age).sort((a, b) => b.age - a.age)[0];
  $('#eagles-analytics').innerHTML = allPlayers.length
    ? card(allPlayers.length, 'Players on roster') + card(avgAge, 'Average age') +
      (youngest ? card(`${youngest.age}`, `Youngest · ${esc(youngest.displayName)}`) : '') +
      (oldest ? card(`${oldest.age}`, `Oldest · ${esc(oldest.displayName)}`) : '')
    : card('–', 'Roster loading');

  // news — tap a headline for an in-app summary instead of leaving the app
  const articles = newsR.status === 'fulfilled' ? (newsR.value.articles || []) : [];
  const newsEl = $('#eagles-news');
  if (!articles.length) {
    newsEl.innerHTML = '<div class="empty">No recent Eagles news right now — check back as camp opens.</div>';
  } else {
    newsEl.innerHTML = articles.slice(0, 12).map((a, idx) => {
      const img = a.images?.[0]?.url;
      const when = a.published ? new Date(a.published).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
      return `<div class="news-item" data-news="${idx}">
        ${img ? `<img src="${esc(img)}" alt="" onerror="this.style.display='none'">` : ''}
        <div><div class="nh">${esc(a.headline || '')}</div><div class="nd">${esc(a.description || '')}</div><div class="nt">${when} · tap for summary</div></div></div>`;
    }).join('');
    newsEl.querySelectorAll('.news-item').forEach((it) => { it.onclick = () => openNewsSummary(articles[+it.dataset.news]); });
  }

  // quick-jump nav widgets (all visible — they wrap to multiple rows)
  const navItems = [['sec-nextopp', 'Next Opp'], ['sec-standings', 'Standings'], ['sec-playoff', 'Playoff'], ['sec-news', 'News'], ['sec-stats', 'Stats'], ['sec-schedule', 'Schedule'], ['sec-depth', 'Depth'], ['sec-leaders', 'Leaders'], ['sec-numbers', 'Numbers'], ['sec-staff', 'Staff']];
  const navEl = $('#eagles-nav');
  navEl.innerHTML = navItems.map(([t, l]) => `<button class="chip" data-target="${t}">${l}</button>`).join('');
  navEl.querySelectorAll('button').forEach((b) =>
    (b.onclick = () => { const t = document.getElementById(b.dataset.target); if (t?._accSet) t._accSet(true); t?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));

  // collapsible sections (scannable; tap a header to expand)
  applySections('eagles');
  injectJumpNav('eagles');

  // fire off the heavier analytics in parallel; each renders independently
  renderEaglesDepth(idMap, groups);
  renderEaglesTeamStats();
  renderEaglesLeaders(idMap);
  renderEaglesSchedule(scheduleTTL(t, 6));
  renderEaglesNextOpp(t, isStale(teamR.value));
  renderStandingsBlock('nfl', (teamR.status === 'fulfilled' && teamR.value.team?.displayName) || 'Philadelphia Eagles', '#eagles-standings', '#eagles-playoff');
}

// Classify a position abbreviation into offense / defense / special teams.
const DEPTH_OFF = new Set(['QB', 'RB', 'FB', 'HB', 'WR', 'TE', 'OL', 'OT', 'OG', 'C', 'G', 'T', 'LT', 'LG', 'RG', 'RT']);
const DEPTH_DEF = new Set(['DL', 'DE', 'DT', 'NT', 'EDGE', 'LB', 'ILB', 'OLB', 'MLB', 'WLB', 'SLB', 'DB', 'CB', 'S', 'FS', 'SS', 'NB', 'LCB', 'RCB', 'WDE', 'SDE']);
const DEPTH_SPEC = new Set(['K', 'PK', 'P', 'LS', 'H', 'KR', 'PR', 'ST']);
function unitOf(pos) {
  const u = (pos || '').toUpperCase();
  if (DEPTH_SPEC.has(u)) return 'special';
  if (DEPTH_DEF.has(u)) return 'defense';
  if (DEPTH_OFF.has(u)) return 'offense';
  if (/CB|LB|DT|DE|NT|FS|SS|DB|SAF/.test(u)) return 'defense';
  if (/^K$|PK|^P$|LS|RET|^H$/.test(u)) return 'special';
  return 'offense';
}

// Field-view layout: rows top->bottom per unit, and L->R order within a row.
const FIELD_ROWS = {
  offense: [['WR', 'TE', 'SLOT', 'SWR', 'LWR', 'RWR', 'FL', 'SE'], ['LT', 'LG', 'C', 'RG', 'RT', 'OL', 'OT', 'OG', 'G', 'T'], ['QB'], ['RB', 'FB', 'HB']],
  // Secondary on top (corners flanking the safeties, + any nickel back),
  // linebackers in the middle, D-line on the bottom — a base 3-4-4 read
  // (bottom→top) instead of a lopsided middle row of corners+LBs.
  defense: [['LCB', 'CB', 'RCB', 'FS', 'SS', 'S', 'DB', 'SAF', 'NB'], ['WLB', 'MLB', 'SLB', 'LB', 'ILB', 'OLB', 'LILB', 'RILB'], ['LDE', 'DE', 'DT', 'NT', 'DI', 'DL', 'RDE', 'EDGE', 'WDE', 'SDE']],
  special: [['PK', 'K', 'P', 'H', 'LS', 'KR', 'PR', 'ST']],
};
const FIELD_ORDER = { LT: 1, LG: 2, C: 3, RG: 4, RT: 5, LCB: 0, CB: 4, RCB: 9, FS: 4, SS: 5, NB: 7, WLB: 2, MLB: 4, SLB: 8, LB: 4, LILB: 4, RILB: 6, LDE: 1, DE: 2, DT: 3, NT: 4, DI: 4, RDE: 9, EDGE: 2 };
const expandCount = (label) => { const u = label.toUpperCase(); if (/WR/.test(u)) return 3; if (/^CB$/.test(u)) return 2; if (/^LB$|^S$|^DL$|^EDGE$/.test(u)) return 2; return 1; };
function rowIndex(unit, label) {
  const rows = FIELD_ROWS[unit] || FIELD_ROWS.offense;
  const u = label.toUpperCase();
  const i = rows.findIndex((keys) => keys.includes(u));
  return i >= 0 ? i : Math.min(1, rows.length - 1);
}
// Surname for the compact field tiles: the last name word, skipping a trailing
// generational suffix (Jr./Sr./II–V) so "Nolan Smith Jr." shows "Smith", not "Jr.".
const NAME_SUFFIXES = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv', 'v']);
function lastName(name) {
  const parts = (name || '').trim().split(/\s+/);
  while (parts.length > 1 && NAME_SUFFIXES.has(parts[parts.length - 1].toLowerCase())) parts.pop();
  return parts[parts.length - 1] || '';
}
function fieldHTML(entries, unit) {
  const spots = [];
  entries.filter((e) => e.unit === unit).forEach((e) =>
    e.players.slice(0, expandCount(e.label)).forEach((p) => spots.push({ label: e.label, name: p.name, jersey: p.jersey })));
  const rows = (FIELD_ROWS[unit] || [[]]).map(() => []);
  const extra = [];
  spots.forEach((s) => { const r = rowIndex(unit, s.label); (rows[r] || extra).push(s); });
  rows.forEach((r) => r.sort((a, b) => (FIELD_ORDER[a.label.toUpperCase()] ?? 50) - (FIELD_ORDER[b.label.toUpperCase()] ?? 50)));
  const spot = (s) => `<div class="field-spot"><div class="pl">${s.label}</div><div class="pn">${esc(lastName(s.name))}</div>${s.jersey ? `<div class="pj">#${s.jersey}</div>` : ''}</div>`;
  let html = '<div class="field">';
  rows.concat([extra]).forEach((r) => {
    if (!r.length) return;
    // A 5-wide row (the offensive line) won't fit across a phone at readable
    // size, so it wraps and the last man (RT) dangles onto his own line. Render
    // wide rows as a fixed N-column grid so the line stays intact and in order.
    if (r.length >= 5) {
      html += `<div class="field-row tight" style="grid-template-columns:repeat(${r.length},minmax(0,1fr))">${r.map(spot).join('')}</div>`;
    } else {
      html += `<div class="field-row">${r.map(spot).join('')}</div>`;
    }
  });
  return html + '</div>';
}

// Ordered depth chart from ESPN core API; falls back to roster-by-position.
// Rendered as Offense / Defense / Special Teams sub-tabs, Field or List view.
async function renderEaglesDepth(idMap, groups) {
  const elx = $('#eagles-depth');
  const dc = (await fbSeasonData((y) => `${FBCORE}/seasons/${y}/teams/${EAGLES.teamId}/depthcharts`,
    24 * 3600000, (d) => (d.items || []).length)).data;
  let entries = []; // { unit, label, ordered, players:[{name,jersey}] }
  const seen = new Set();
  (dc?.items || []).forEach((u) => {
    Object.values(u.positions || {}).forEach((pos) => {
      const label = pos.position?.abbreviation || pos.position?.displayName || '';
      if (!label || seen.has(label)) return;
      const players = (pos.athletes || []).sort((a, b) => (a.rank || 99) - (b.rank || 99))
        .map((a) => idMap[refId(a.athlete?.$ref)]).filter(Boolean)
        .map((p) => ({ name: p.displayName, jersey: p.jersey }));
      if (players.length) { seen.add(label); entries.push({ unit: unitOf(label), label, ordered: true, players }); }
    });
  });

  if (!entries.length) {
    // fallback: roster grouped by position (unit from the roster group)
    groups.forEach((grp) => {
      const unit = /def/i.test(grp.position) ? 'defense' : /special/i.test(grp.position) ? 'special' : 'offense';
      const byPos = {};
      (grp.items || []).forEach((a) => { const p = a.position?.abbreviation || '—'; (byPos[p] = byPos[p] || []).push(a); });
      Object.entries(byPos).forEach(([label, players]) =>
        entries.push({ unit, label, ordered: false, players: players.map((p) => ({ name: p.displayName || p.fullName, jersey: p.jersey })) }));
    });
  }

  if (!entries.length) { elx.innerHTML = '<div class="empty">Depth chart unavailable right now.</div>'; return; }

  const units = [['offense', 'Offense'], ['defense', 'Defense'], ['special', 'Special Teams']].filter(([u]) => entries.some((e) => e.unit === u));
  elx.innerHTML = `<div class="chips depth-tabs" id="depth-tabs"></div><div id="depth-content"></div>`;
  const tabsEl = $('#depth-tabs');
  let current = units[0][0];
  let view = 'field';
  const draw = () => {
    tabsEl.innerHTML = '';
    units.forEach(([u, label]) => {
      const c = el('button', 'chip' + (u === current ? ' active' : ''), label);
      c.onclick = () => { current = u; draw(); };
      tabsEl.appendChild(c);
    });
    const content = $('#depth-content');
    const toggle = `<div class="depth-toggle"><button class="chip ${view === 'field' ? 'active' : ''}" data-v="field">Field</button><button class="chip ${view === 'list' ? 'active' : ''}" data-v="list">List</button></div>`;
    if (view === 'field') {
      content.innerHTML = toggle + fieldHTML(entries, current);
    } else {
      const list = entries.filter((e) => e.unit === current);
      content.innerHTML = toggle + '<div class="depth-group">' + list.map((e) =>
        `<div class="depth-pos"><div class="pos-label">${e.label}</div>${e.players.map((p, i) =>
          `<span class="depth-player"><span class="jersey">${e.ordered ? (i === 0 ? '★' : i + 1) : (p.jersey ? '#' + p.jersey : '')}</span> ${esc(p.name)}${e.ordered && p.jersey ? ` #${p.jersey}` : ''}</span>`).join('')}</div>`).join('') + '</div>';
    }
    content.querySelectorAll('.depth-toggle button').forEach((b) => (b.onclick = () => { view = b.dataset.v; draw(); }));
  };
  draw();
}

// Team stats with league rankings.
async function renderEaglesTeamStats() {
  const elx = $('#eagles-teamstats');
  const { data, season } = await fbSeasonData(
    (y) => `${FBCORE}/seasons/${y}/types/2/teams/${EAGLES.teamId}/statistics`, 6 * 3600000,
    (d) => (d?.splits?.categories || []).some((c) => (c.stats || []).some((st) => st.rank)));
  $('#eagles-stats-season').textContent = `(${season}${season < STAT_SEASON ? ' — last season' : ''})`;
  const cats = data?.splits?.categories || [];
  const flat = [];
  cats.forEach((c) => (c.stats || []).forEach((s) => { if (s.rank) flat.push(s); }));
  const want = ['totalPointsPerGame', 'yardsPerGame', 'netPassingYardsPerGame', 'rushingYardsPerGame', 'totalTakeaways', 'sacks', 'thirdDownConvPct', 'totalGiveaways'];
  let picked = flat.filter((s) => want.includes(s.name));
  if (picked.length < 4) picked = flat.slice(0, 8);
  if (!picked.length) { elx.innerHTML = '<div class="empty">Team stats will appear once the season is underway.</div>'; return; }
  elx.innerHTML = picked.slice(0, 8).map((s) => {
    const rank = s.rank;
    const rc = rank <= 8 ? 'top' : rank >= 25 ? 'bot' : '';
    return `<div class="stat-row"><div class="sname">${s.displayName || s.name}</div>
      <div class="sval"><span class="v">${s.perGameDisplayValue || s.displayValue}</span>
      <span class="rank ${rc}">${s.rankDisplayValue || ('#' + rank)}</span></div></div>`;
  }).join('');
}

// Statistical leaders (passing/rushing/receiving, etc).
async function renderEaglesLeaders(idMap) {
  const elx = $('#eagles-leaders');
  const { data } = await fbSeasonData((y) => `${FBCORE}/seasons/${y}/types/2/teams/${EAGLES.teamId}/leaders`,
    6 * 3600000, (d) => (d?.categories || []).some((c) => (c.leaders || []).length));
  const cats = (data?.categories || []).filter((c) => (c.leaders || []).length);
  if (!cats.length) { elx.innerHTML = '<div class="empty">Player leaders will appear during the season.</div>'; return; }
  const rows = cats.slice(0, 8).map((c) => {
    const top = c.leaders[0];
    const who = idMap[refId(top.athlete?.$ref)]?.displayName || '';
    return `<div class="leader-row"><span class="cat">${c.displayName || c.name}</span>
      <span class="who">${who || '—'}</span><span class="val">${top.displayValue || top.value || ''}</span></div>`;
  });
  elx.innerHTML = rows.join('');
}

// Full schedule + results + W/L trend.
async function renderEaglesSchedule(ttl = 6 * HR) {
  $('#eagles-sched-season').textContent = `(${SCHEDULE_LABEL})`;
  const elx = $('#eagles-schedule');
  let data = await safeJSON(`${SITE}/football/nfl/teams/${EAGLES.teamId}/schedule?season=${SCHEDULE_SEASON}`, ttl);
  if (!data?.events?.length) data = await safeJSON(`${SITE}/football/nfl/teams/${EAGLES.teamId}/schedule`, ttl);
  const events = data?.events || [];
  if (!events.length) { elx.innerHTML = '<div class="empty">Schedule not available yet.</div>'; return; }
  const trend = [];
  const rowsHTML = events.map((ev) => {
    const comp = ev.competitions?.[0] || {};
    const me = (comp.competitors || []).find((c) => String(c.team?.id) === String(EAGLES.teamId));
    const opp = (comp.competitors || []).find((c) => String(c.team?.id) !== String(EAGLES.teamId));
    const wk = ev.week?.number ? `W${ev.week.number}` : '';
    const oppName = opp?.team?.abbreviation || opp?.team?.displayName || 'TBD';
    const home = me?.homeAway === 'home';
    const done = comp.status?.type?.completed;
    const when = eventDay(ev, { month: 'short', day: 'numeric' });
    let res = `<span class="res up">${when || '—'}</span>`;
    if (done && me) {
      const r = gameResult(me, opp);
      trend.push(r);
      const ms = me.score?.displayValue ?? me.score?.value ?? '';
      const os = opp?.score?.displayValue ?? opp?.score?.value ?? '';
      res = `<span class="res ${r.toLowerCase()}">${r} ${ms}-${os}</span>`;
    }
    return `<div class="sched-row"><span class="wk">${wk}</span><span class="opp">${home ? 'vs' : '@'} ${esc(oppName)}</span>${res}</div>`;
  }).join('');
  const trendHTML = trend.length
    ? `<div class="trend"><span class="rec">${recordText(recordOf(trend))}</span>${trendPills(trend)}</div>`
    : '';
  elx.innerHTML = trendHTML + rowsHTML;
}

// ESPN dates a game with no set time at midnight Eastern and says timeValid: false. That
// midnight is a placeholder, so the day is read in Eastern time and the time is not shown.
const eventDay = (ev, opts) => (ev?.date
  ? new Date(ev.date).toLocaleDateString([], { ...opts, ...(ev.timeValid === false ? { timeZone: 'America/New_York' } : {}) }) : '');
const eventTime = (ev) => (ev?.timeValid === false ? 'Time TBD' : fmtTime(ev?.date));
// How long a team's schedule may be reused. From three hours before a game until ESPN moves on
// to the next one, a new answer can hold the result, so it is asked for again.
const scheduleTTL = (team, hours) =>
  (Date.parse(team?.nextEvent?.[0]?.date) - Date.now() < 3 * HR ? 5 * 60000 : hours * HR);

/* The game line on the Eagles and Red Sox cards. ESPN's team feed keeps a game here from the end
   of the last one until some time after its own final, so the card has to serve before, during and
   after it. `g` is the newest read of that game; `saved` means it is an old one. */
function nextGameHTML(ev, g, saved) {
  const st = gameState(g), off = /postpon|cancel/i.test(g.statusText || '');
  const kind = ev.seasonType?.type !== 2 && ev.seasonType?.name; // "Spring Training", "Postseason"
  const about = [ev.name, eventDay(ev, { weekday: 'long', month: 'short', day: 'numeric' }), st === 'scheduled' && eventTime(ev), g.tv, kind];
  const score = (t) => `${t.abbr || t.name} ${t.score ?? 0}`;
  const status = `${saved && st === 'live' ? 'Saved · ' : ''}${g.statusText || (st === 'live' ? 'In progress' : 'Final')}`;
  return `${st === 'scheduled' ? '' : `<div class="opp-score">${off ? '' : `<b>${esc(score(g.away))} – ${esc(score(g.home))}</b> `}
    <span class="status ${st === 'final' ? 'final' : saved ? '' : 'live'}">${esc(status)}</span></div>`}
    <div class="od">${esc(about.filter(Boolean).join(' · '))}</div>`;
}
function paintNextGame(elx, sport, ev, opp, saved) {
  elx.innerHTML = `<div class="opp-card">${opp.logo ? `<img src="${esc(opp.logo)}" alt="">` : ''}<div>
    <div class="on">${esc(opp.name)}</div><div class="od">${esc(opp.about)}</div><div class="opp-game"></div></div></div>`;
  const card = elx.firstElementChild, line = card.querySelector('.opp-game');
  const own = normEvent(ev), poll = liveScoreRows?.get(`${sport}:${ev.id}`);
  let last = poll?.g || own;
  const paint = (old) => { line.innerHTML = nextGameHTML(ev, { ...last, tv: last.tv || own.tv }, old); };
  paint((poll ? poll.savedScore : saved) || navigator.onLine === false);
  followLiveScore(card, sport, ev.id, (g) => { last = g; paint(false); }, () => paint(true));
}

// Next opponent scouting (from the team's nextEvent).
async function renderEaglesNextOpp(team, saved) {
  const elx = $('#eagles-nextopp');
  const next = team?.nextEvent?.[0];
  const comp = next?.competitions?.[0];
  const opp = (comp?.competitors || []).find((c) => String(c.team?.id) !== String(EAGLES.teamId));
  if (!opp?.team) { elx.innerHTML = '<div class="empty">No upcoming opponent yet — the 2026 schedule will populate this.</div>'; return; }
  const oid = opp.team.id;
  const od = await safeJSON(`${SITE}/football/nfl/teams/${oid}`, 60 * 60000);
  const ot = od?.team;
  const rec = ot?.record?.items?.[0]?.summary;
  const standing = ot?.standingSummary;
  const logo = ot?.logos?.[0]?.href || opp.team.logo;
  paintNextGame(elx, 'nfl', next, { logo, name: ot?.displayName || opp.team.displayName,
    about: [rec ? `Record ${rec}` : '', standing].filter(Boolean).join(' • ') || 'Season not started' }, saved);
}

// --- Red Sox tab (MLB deep-dive, mirrors the Eagles tab) ------------------
const REDSOX = { teamId: 2, manager: 'Alex Cora' }; // ESPN MLB team id for BOS = 2
const MLB_TEAM = `${SITE}/baseball/mlb/teams/${REDSOX.teamId}`;
const MLB_SEASON = new Date().getFullYear();

async function renderRedSox() {
  const id = REDSOX.teamId;
  const [teamR, rosterR, newsR] = await Promise.allSettled([
    fetchJSON(MLB_TEAM, 5 * 60000),
    fetchJSON(`${MLB_TEAM}/roster`, 30 * 60000),
    fetchJSON(`${SITE}/baseball/mlb/news?team=${id}`, 10 * 60000),
  ]);

  // hero
  const t = teamR.status === 'fulfilled' ? teamR.value.team : null;
  const logo = t?.logos?.[0]?.href;
  const rec = t?.record?.items?.[0]?.summary;
  const standing = t?.standingSummary;
  const next = t?.nextEvent?.[0];
  let hero = `<h2>${logo ? `<img src="${esc(logo)}" style="height:30px;vertical-align:middle;margin-right:8px">` : '⚾ '}${esc(t?.displayName || 'Boston Red Sox')}</h2>`;
  if (rec || standing) hero += `<div class="muted">${[rec ? `Record ${rec}` : '', standing].filter(Boolean).join(' • ')}</div>`;
  hero += heroFormChips(t, 'mlb');
  $('#redsox-hero').innerHTML = hero;
  injectHeroLastGame('mlb', 'baseball/mlb', REDSOX.teamId, '#redsox-hero', scheduleTTL(t, 3));

  $('#redsox-staff').innerHTML = `<div class="staff-card"><div class="role">Manager</div><div class="who">${esc(REDSOX.manager)}</div></div>`;

  // roster map (id -> player)
  const groups = rosterR.status === 'fulfilled' ? (rosterR.value.athletes || []) : [];
  const allPlayers = [];
  const idMap = {};
  groups.forEach((grp) => (grp.items || grp.athletes || []).forEach((a) => { allPlayers.push(a); if (a.id) idMap[a.id] = a; }));
  const card = (val, lbl) => `<div class="fan-card"><div class="big">${val}</div><div class="lbl">${lbl}</div></div>`;

  const ages = allPlayers.map((a) => a.age).filter((n) => typeof n === 'number');
  const avgAge = ages.length ? (ages.reduce((s, n) => s + n, 0) / ages.length).toFixed(1) : '–';
  const youngest = allPlayers.filter((a) => a.age).sort((a, b) => a.age - b.age)[0];
  const oldest = allPlayers.filter((a) => a.age).sort((a, b) => b.age - a.age)[0];
  $('#redsox-analytics').innerHTML = allPlayers.length
    ? card(allPlayers.length, 'Players on roster') + card(avgAge, 'Average age') +
      (youngest ? card(`${youngest.age}`, `Youngest · ${esc(youngest.displayName)}`) : '') +
      (oldest ? card(`${oldest.age}`, `Oldest · ${esc(oldest.displayName)}`) : '')
    : card('–', 'Roster loading');

  const articles = newsR.status === 'fulfilled' ? (newsR.value.articles || []) : [];
  const newsEl = $('#redsox-news');
  if (!articles.length) {
    newsEl.innerHTML = '<div class="empty">No recent Red Sox news right now.</div>';
  } else {
    newsEl.innerHTML = articles.slice(0, 12).map((a, idx) => {
      const img = a.images?.[0]?.url;
      const when = a.published ? new Date(a.published).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
      return `<div class="news-item" data-news="${idx}">${img ? `<img src="${esc(img)}" alt="" onerror="this.style.display='none'">` : ''}<div><div class="nh">${esc(a.headline || '')}</div><div class="nd">${esc(a.description || '')}</div><div class="nt">${when} · tap for summary</div></div></div>`;
    }).join('');
    newsEl.querySelectorAll('.news-item').forEach((it) => { it.onclick = () => openNewsSummary(articles[+it.dataset.news]); });
  }

  const navItems = [['rs-nextgame', 'Next'], ['rs-standings', 'Standings'], ['rs-playoff', 'Playoff'], ['rs-news', 'News'], ['rs-stats', 'Stats'], ['rs-schedule', 'Schedule'], ['rs-roster', 'Roster'], ['rs-leaders', 'Leaders'], ['rs-numbers', 'Numbers'], ['rs-staff', 'Manager']];
  const navEl = $('#redsox-nav');
  navEl.innerHTML = navItems.map(([tg, l]) => `<button class="chip" data-target="${tg}">${l}</button>`).join('');
  navEl.querySelectorAll('button').forEach((b) => (b.onclick = () => { const elx = document.getElementById(b.dataset.target); if (elx?._accSet) elx._accSet(true); elx?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));

  applySections('redsox');
  injectJumpNav('redsox');

  renderRedSoxRoster(allPlayers, idMap);
  renderRedSoxTeamStats();
  renderRedSoxLeaders(idMap);
  renderRedSoxSchedule(scheduleTTL(t, 3));
  renderRedSoxNextGame(t, isStale(teamR.value));
  renderStandingsBlock('mlb', t?.displayName || 'Boston Red Sox', '#redsox-standings', '#redsox-playoff');
}

// Roster laid out the way a baseball fan reads a staff: Starting Rotation (in
// order) → Bullpen → Closer, then Catchers/Infielders/Outfielders/DH. Pitcher
// roles come from ESPN's position label (Starting Pitcher / Relief Pitcher /
// Closer); the rotation ORDER and the closer are refined with the season
// Games-Started and Saves leaders (a cache hit — the Leaders section fetches the
// same feed). Degrades gracefully: no role data → a single "Pitchers" group.
async function renderRedSoxRoster(allPlayers, idMap) {
  const elx = $('#redsox-roster');
  if (!allPlayers || !allPlayers.length) { elx.innerHTML = '<div class="empty">Roster not available right now.</div>'; return; }

  const posOf = (a) => {
    const p = a.position || {};
    return { abbr: String(p.abbreviation || '').toUpperCase(), name: String(p.displayName || p.name || '').toLowerCase() };
  };
  const isPitcher = (a) => { const { abbr, name } = posOf(a); return ['P', 'SP', 'RP', 'CP', 'CL'].includes(abbr) || name.includes('pitch'); };
  const isStarterPos = (a) => { const { abbr, name } = posOf(a); return abbr === 'SP' || name.includes('starting') || name.includes('starter'); };
  const isCloserPos = (a) => { const { abbr, name } = posOf(a); return ['CP', 'CL'].includes(abbr) || name.includes('closer'); };

  // Real rotation order (games started) + closer (saves) from the cached leaders feed.
  let gsIds = [], closerId = null;
  try {
    const ld = await safeJSON(`${BBCORE}/seasons/${MLB_SEASON}/types/2/teams/${REDSOX.teamId}/leaders`, 6 * 3600000);
    const cats = ld?.categories || [];
    const gsCat = cats.find((c) => /games.?started|gamesstart/i.test(String(c.name || c.displayName || '')) || /^gs$/i.test(String(c.abbreviation || '')));
    if (gsCat) gsIds = (gsCat.leaders || []).map((l) => refId(l.athlete?.$ref)).filter(Boolean);
    const svCat = cats.find((c) => /^(sv|svo)$/i.test(String(c.abbreviation || '')) || /\bsaves?\b/i.test(String(c.name || c.displayName || '')));
    if (svCat && (svCat.leaders || []).length) closerId = refId(svCat.leaders[0].athlete?.$ref);
  } catch (e) { /* leaders unavailable — fall back to position labels only */ }
  const gsIdx = {}; gsIds.forEach((id, i) => { if (id != null && gsIdx[id] == null) gsIdx[id] = i; });

  const pitchers = allPlayers.filter(isPitcher);
  const closer = pitchers.find((p) => String(p.id) === String(closerId)) || pitchers.find(isCloserPos) || null;
  const starters = pitchers.filter((p) => p !== closer && (gsIdx[p.id] != null || isStarterPos(p)))
    .sort((a, b) => (gsIdx[a.id] ?? 999) - (gsIdx[b.id] ?? 999));
  const bullpen = pitchers.filter((p) => p !== closer && !starters.includes(p));

  const posPlayers = allPlayers.filter((a) => !isPitcher(a));
  const inSet = (a, set) => set.includes(posOf(a).abbr);
  const catchers = posPlayers.filter((a) => posOf(a).abbr === 'C' || posOf(a).name.includes('catcher'));
  const infield = posPlayers.filter((a) => inSet(a, ['1B', '2B', '3B', 'SS', 'IF', 'INF']) || /base|shortstop|infield/.test(posOf(a).name));
  const outfield = posPlayers.filter((a) => inSet(a, ['LF', 'CF', 'RF', 'OF']) || posOf(a).name.includes('outfield'));
  const dh = posPlayers.filter((a) => posOf(a).abbr === 'DH' || posOf(a).name.includes('designated'));
  const used = new Set([...catchers, ...infield, ...outfield, ...dh]);
  const other = posPlayers.filter((a) => !used.has(a));

  const chip = (a, badge) => {
    const j = badge != null ? badge : (posOf(a).abbr || '—');
    const age = a.age ? ` <span class="age">${a.age}y</span>` : '';
    return `<span class="depth-player"><span class="jersey">${esc(j)}</span> ${esc(a.displayName || a.fullName || '')}${a.jersey ? ` #${esc(a.jersey)}` : ''}${age}</span>`;
  };
  const group = (label, arr, opts = {}) => {
    if (!arr.length) return '';
    const body = arr.map((a, i) => chip(a, opts.number ? `SP${i + 1}` : (opts.badge != null ? opts.badge : undefined))).join('');
    return `<div class="depth-group"><h4>${esc(label)} <span class="grp-n">${arr.length}</span></h4><div>${body}</div></div>`;
  };

  let html = '';
  if (!starters.length && !closer) {
    html += group('Pitchers', bullpen);
  } else {
    html += group('Starting Rotation', starters, { number: true });
    html += group('Bullpen', bullpen);
    if (closer) html += group('Closer', [closer], { badge: '🔒' });
  }
  html += group('Catchers', catchers);
  html += group('Infielders', infield);
  html += group('Outfielders', outfield);
  html += group('Designated Hitter', dh);
  html += group('Other', other);
  elx.innerHTML = html || '<div class="empty">Roster not available right now.</div>';
}

async function renderRedSoxTeamStats() {
  $('#redsox-stats-season').textContent = `(${MLB_SEASON})`;
  const elx = $('#redsox-teamstats');
  const data = await safeJSON(`${BBCORE}/seasons/${MLB_SEASON}/types/2/teams/${REDSOX.teamId}/statistics`, 6 * 3600000);
  const flat = [];
  (data?.splits?.categories || []).forEach((c) => (c.stats || []).forEach((s) => { if (s.displayValue != null) flat.push(s); }));
  if (!flat.length) { elx.innerHTML = '<div class="empty">Team stats will appear once the season is underway.</div>'; return; }
  const WANT = ['AVG', 'R', 'HR', 'RBI', 'OBP', 'SLG', 'OPS', 'SB', 'ERA', 'WHIP', 'SO', 'K', 'SV', 'W'];
  const seen = new Set();
  const take = (s) => { const k = (s.abbreviation || s.name || '').toUpperCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; };
  let picked = flat.filter((s) => WANT.includes((s.abbreviation || '').toUpperCase())).filter(take);
  if (picked.length < 6) flat.filter((s) => s.rank).forEach((s) => { if (picked.length < 10 && take(s)) picked.push(s); });
  if (picked.length < 6) flat.forEach((s) => { if (picked.length < 10 && take(s)) picked.push(s); });
  elx.innerHTML = picked.slice(0, 10).map((s) => {
    const rank = s.rank;
    const rc = rank ? (rank <= 8 ? 'top' : rank >= 23 ? 'bot' : '') : '';
    const rankHtml = rank ? `<span class="rank ${rc}">${esc(s.rankDisplayValue || ('#' + rank))}</span>` : '';
    return `<div class="stat-row"><div class="sname">${esc(s.displayName || s.name)}</div><div class="sval"><span class="v">${esc(s.displayValue)}</span>${rankHtml}</div></div>`;
  }).join('');
}

async function renderRedSoxLeaders(idMap) {
  const elx = $('#redsox-leaders');
  const data = await safeJSON(`${BBCORE}/seasons/${MLB_SEASON}/types/2/teams/${REDSOX.teamId}/leaders`, 6 * 3600000);
  const cats = (data?.categories || []).filter((c) => (c.leaders || []).length);
  if (!cats.length) { elx.innerHTML = '<div class="empty">Player leaders will appear during the season.</div>'; return; }
  // The core leaders feed gives the athlete only as a $ref; resolve names from
  // the roster map first, and fetch any that aren't on it (deduped + cached) so
  // rows don't fall back to "—".
  const entries = cats.slice(0, 12).map((c) => {
    const top = c.leaders[0];
    const ref = top.athlete?.$ref ? top.athlete.$ref.replace(/^http:/, 'https:') : null;
    const who = idMap[refId(top.athlete?.$ref)]?.displayName || top.athlete?.displayName || top.athlete?.fullName || '';
    return { cat: c.displayName || c.name, who, ref, val: top.displayValue ?? top.value ?? '' };
  });
  const missing = [...new Set(entries.filter((e) => !e.who && e.ref).map((e) => e.ref))];
  const nameByRef = {};
  await Promise.all(missing.map(async (u) => { const a = await safeJSON(u, 24 * 3600000); nameByRef[u] = a?.displayName || a?.fullName || ''; }));
  elx.innerHTML = entries.map((e) => {
    const who = e.who || (e.ref ? nameByRef[e.ref] : '') || '—';
    return `<div class="leader-row"><span class="cat">${esc(e.cat)}</span><span class="who">${esc(who)}</span><span class="val">${esc(e.val)}</span></div>`;
  }).join('');
}

async function renderRedSoxSchedule(ttl = 3 * HR) {
  const elx = $('#redsox-schedule');
  const data = await safeJSON(`${MLB_TEAM}/schedule`, ttl);
  const events = (data?.events || []).filter((e) => e.date);
  if (!events.length) { elx.innerHTML = '<div class="empty">Schedule not available.</div>'; return; }
  const now = Date.now();
  const sorted = events.map((ev) => ({ ev, t: new Date(ev.date).getTime() })).sort((a, b) => a.t - b.t);
  const past = sorted.filter((x) => x.t < now);
  const future = sorted.filter((x) => x.t >= now);
  const show = [...past.slice(-6), ...future.slice(0, 8)].map((x) => x.ev);
  const trend = [];
  past.slice(-10).forEach(({ ev }) => {
    const comp = ev.competitions?.[0] || {};
    const me = (comp.competitors || []).find((c) => String(c.team?.id) === String(REDSOX.teamId));
    if (comp.status?.type?.completed && me) trend.push(gameResult(me, comp.competitors.find((c) => c !== me)));
  });
  const trendHTML = trend.length ? `<div class="trend"><span class="rec">Last ${trend.length}: ${recordText(recordOf(trend))}</span>${trendPills(trend)}</div>` : '';
  const rows = show.map((ev) => {
    const comp = ev.competitions?.[0] || {};
    const me = (comp.competitors || []).find((c) => String(c.team?.id) === String(REDSOX.teamId));
    const opp = (comp.competitors || []).find((c) => String(c.team?.id) !== String(REDSOX.teamId));
    const home = me?.homeAway === 'home';
    const done = comp.status?.type?.completed;
    const when = eventDay(ev, { month: 'numeric', day: 'numeric' });
    const oppName = opp?.team?.abbreviation || opp?.team?.displayName || 'TBD';
    let res = `<span class="res up">${ev.date ? eventTime(ev) : '—'}</span>`;
    if (done && me) {
      const r = gameResult(me, opp);
      const ms = me.score?.displayValue ?? me.score?.value ?? '';
      const os = opp?.score?.displayValue ?? opp?.score?.value ?? '';
      res = `<span class="res ${r.toLowerCase()}">${r} ${ms}-${os}</span>`;
    }
    return `<div class="sched-row"><span class="wk">${esc(when)}</span><span class="opp">${home ? 'vs' : '@'} ${esc(oppName)}</span>${res}</div>`;
  }).join('');
  elx.innerHTML = trendHTML + rows;
}

async function renderRedSoxNextGame(team, saved) {
  const elx = $('#redsox-nextgame');
  const next = team?.nextEvent?.[0];
  const comp = next?.competitions?.[0];
  const opp = (comp?.competitors || []).find((c) => String(c.team?.id) !== String(REDSOX.teamId));
  if (!opp?.team) { elx.innerHTML = '<div class="empty">No upcoming game scheduled.</div>'; return; }
  const od = await safeJSON(`${SITE}/baseball/mlb/teams/${opp.team.id}`, 60 * 60000);
  const ot = od?.team;
  const rec = ot?.record?.items?.[0]?.summary;
  const standing = ot?.standingSummary;
  const oLogo = ot?.logos?.[0]?.href || opp.team.logo;
  paintNextGame(elx, 'mlb', next, { logo: oLogo, name: ot?.displayName || opp.team.displayName,
    about: [rec ? `Record ${rec}` : '', standing].filter(Boolean).join(' • ') }, saved);
}

// --- mode badge + tabs + boot --------------------------------------------
function setMode(live) {
  /* 🚨 v210: a feed "loading" is no longer proof we reached the network — it
     may have come off the disk cache. Without this the badge read LIVE while
     the line directly beneath it said "Offline — showing your last saved
     copy", which is two pieces of chrome contradicting each other on the same
     screen. SAVED is its own state: we have data and it is honest data, we
     just did not get it from ESPN just now. */
  if (live && staleFailed.size && netDead()) live = 'saved';
  state.liveOK = live === true;
  const b = $('#mode-badge');
  const st = $('#about-status');
  if (live === 'saved') {
    b.textContent = 'SAVED'; b.className = 'badge demo';
    if (st) st.textContent = 'Status: could not reach ESPN — showing your last saved data.';
  } else if (live) {
    b.textContent = 'LIVE'; b.className = 'badge live';
    if (st) st.textContent = '';
  } else {
    b.textContent = 'OFFLINE'; b.className = 'badge demo';
    if (st) st.textContent = 'Status: could not reach ESPN — saved records remain available; live feeds can be retried.';
  }
}

// Build a "jump to section" widget bar at the top of a tab from its headings.
// (Eagles has its own curated nav, so it's skipped here.)
// v187: one control row per tab. The per-tab sport chips, the section jump
// rail and the collapse-all control were three separate strips stacked above
// the content; they are one row now. The row wraps rather than scrolling —
// a chip past the right edge is a chip that isn't there, which is exactly how
// three tabs went missing for a version.
function buildControlRow(name) {
  const panel = document.getElementById(name);
  if (!panel) return null;
  let row = panel.querySelector(':scope > .ctl-row');
  if (!row) {
    row = el('div', 'ctl-row');
    row.innerHTML = '<div class="ctl-chips"></div>';
    panel.insertBefore(row, panel.querySelector(':scope > .sport-view-switch')?.nextSibling || panel.firstChild);
  }
  const chips = row.querySelector('.ctl-chips');
  // Adopt whatever this tab already had: its sport chips, its hand-built nav
  // (#eagles-nav and friends) and the generated jump rail. Moving the nodes
  // keeps their ids, so every renderer that fills them by id still does.
  panel.querySelectorAll(':scope > .controls > .chips, :scope > .fantasy-head > .chips, :scope > .chips, :scope > .eagles-nav, :scope > #nfl-games-view > .eagles-nav, :scope > #cfb-games-view > .eagles-nav, :scope > .jump-nav')
    .forEach((n) => { if (n.parentElement !== chips) chips.appendChild(n); });
  // The collapse-all button lived only in the AI Picks markup. Every tab has
  // sections, so every tab gets the control — wireSectionToggle hides it again
  // wherever there are fewer than two.
  let all = panel.querySelector('.sec-all');
  if (!all) { all = el('button', 'sec-all'); all.type = 'button'; all.hidden = true; }
  if (all.parentElement !== row) row.appendChild(all);
  syncCtlRow(row);
  return row;
}

/* 👻 A control row with nothing in it is 18px of empty white bar (v218).
   Found by RENDERING the new Pick'em tab — and it turned out not to be new at
   all: **Labs and About have been painting that empty pill since v187**,
   because the row is built unconditionally while those two tabs have no sport
   chips, no jump nav (Labs has no .section-title at all) and fewer than two
   sections, so wireSectionToggle keeps .sec-all hidden. Nothing errored and no
   assertion could have caught it; it is the v217 ghost class of fault — a bar
   with no content still occupying a bar's worth of chrome.

   ⚠️ It has to be re-evaluated AFTER applySections, not just here: showTab
   runs injectJumpNav (→ buildControlRow) and only then applySections, which is
   what decides whether .sec-all is visible. Called from both. */
function syncCtlRow(row) {
  if (!row) return;
  const chips = row.querySelector('.ctl-chips');
  const hasChips = !!chips && [...chips.children].some((c) => c.children.length || (c.textContent || '').trim());
  const hasAll = !!row.querySelector('.sec-all:not([hidden])');
  row.hidden = !hasChips && !hasAll;
}

// Scroll-spy: the jump rail flags the section you are actually in. A rail that
// only ever jumps forgets to say where you already are, which on a ten-section
// team page is the question you have.
let spyWired = false;
function wireScrollSpy() {
  if (spyWired) return;
  spyWired = true;
  const run = () => {
    const panel = document.querySelector('.tab-panel.active');
    if (!panel) return;
    const chips = [...panel.querySelectorAll('.ctl-row .chip[data-target]')];
    if (!chips.length) return;
    let here = null;
    chips.forEach((c) => {
      const t = document.getElementById(c.dataset.target);
      // 70px clears the sticky tab grid, so a heading level with the rail
      // counts as reached rather than as still ahead.
      if (t && t.getBoundingClientRect().top - 70 <= 0) here = c;
    });
    chips.forEach((c) => c.classList.toggle('here', c === here));
  };
  window.addEventListener('scroll', run, { passive: true });
  window.addEventListener('resize', run, { passive: true });
  wireScrollSpy.run = run;
  run();
}

function injectJumpNav(name) {
  if (['home','research','watchlist','explore','leagues'].includes(name)) return;
  const panel = document.getElementById(name);
  if (!panel) return;
  buildControlRow(name);
  wireScrollSpy();
  // The team and league tabs build their own nav from a fixed section list
  // (paintTeamNav and friends), so the generated rail would duplicate it.
  if (name === 'eagles' || name === 'redsox' || name === 'nfl' || name === 'cfb') {
    wireScrollSpy.run?.();
    return;
  }
  // Derive each chip label from the heading text WITHOUT any nested controls
  // (e.g. the Standings/Power toggle inside the "League" heading) so labels stay
  // clean. Empty sections set their box to '' and emit no .section-title, so they
  // never produce a dead chip. Many fantasy sections render asynchronously, so
  // this runs again as they finish (see renderAddDrop) — it's idempotent and
  // rebuilds the bar in place.
  // Skip headings inside a hidden wrapper (e.g. the baseball sections while the
  // Football preseason view is showing) so they don't become dead chips.
  // The same header set applySections turns into accordions, so the rail can
  // never list a section that doesn't fold or miss one that does — AI Picks'
  // ladder is built from .lad-sec, not .section-title, and had no rail at all.
  const titles = [...panel.querySelectorAll('.section-title, .lad-sec, .ai-section-head')]
    .filter((h) => h.offsetParent !== null && !h.classList.contains('no-acc'));
  const items = titles.map((h, i) => {
    if (!h.id) h.id = `${name}-sec-${i}`;
    const clone = h.cloneNode(true);
    clone.querySelectorAll('.chips, button, .season-tag, .n').forEach((n) => n.remove());
    const label = clone.textContent.trim().replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+/u, '').trim()
      .replace(/^Against the spread$/i, 'Spread');
    return { id: h.id, label };
  }).filter((x) => x.label);
  const chips = panel.querySelector(':scope > .ctl-row .ctl-chips');
  let nav = panel.querySelector('.jump-nav');
  if (items.length < 2) { if (nav) nav.remove(); wireScrollSpy.run?.(); return; }
  if (!nav) { nav = el('div', 'jump-nav'); (chips || panel).appendChild(nav); }
  nav.innerHTML = items.map((it) => `<button class="chip" data-target="${it.id}">${it.label}</button>`).join('');
  nav.querySelectorAll('button').forEach((b) =>
    (b.onclick = () => {
      const t = document.getElementById(b.dataset.target);
      // Jumping to a folded section and landing on a bare heading is a dead
      // end — open it on the way, the way the team tabs already did.
      if (t?._accSet) t._accSet(true, true);
      t?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  wireScrollSpy.run?.();
}

// ================ Model read folded onto the slate (shared) ===============
// v176 merged the old standalone "Betting Board" INTO the weekly slate on the
// NFL and CFB tabs. It listed the same games a second time — same source
// array, same order, just a different card shape — so a week meant scrolling
// two near-identical lists. Now the gambling read (the book's line, the
// model's price and its gap vs the market, and where the money is) is folded
// onto the slate cards themselves.
//
// Nothing was dropped in the merge, and two things the board silently lost
// came back: it truncated the display at BB_MAX_GAMES and it excluded finals
// entirely. The slate shows EVERY game; the cap is now an ENRICHMENT cap, so
// on a big college Saturday the games past it still appear, just without the
// model strip.
//
// It obeys the v157 rule twice over: the slate is already painted before this
// runs, and the Render backend is raced under a hard cap on top of that — so a
// sleeping backend costs the sharp-money row and nothing else.
const BB_MAX_GAMES = 16; // enrichment cap: stops a full CFB Saturday firing 60 profile fetches

// Paint a week's slate into `box`, grouped by day. Shared by the NFL and CFB
// tabs so the two can't drift.
//
// 🚨 The order has to be imposed, not inherited. The first cut walked
// `Object.entries(byDay)` over a map built in ESPN's array order, so the day
// headings came out in whatever order the feed happened to list its games —
// which on a college week put **Saturday below Sunday**. Both levels are now
// sorted by kickoff: the days by their earliest game, and the games inside a
// day by start time. The ET calendar date is the grouping key (an en-CA
// date sorts as a string), with the pretty label kept alongside it.
function paintSlate(sport, games, box) {
  const byDay = new Map();
  games.forEach((g) => {
    const d = new Date(g.date);
    const key = d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    if (!byDay.has(key)) {
      byDay.set(key, { label: d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'America/New_York' }), games: [] });
    }
    byDay.get(key).games.push(g);
  });
  [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([, day]) => {
    box.appendChild(el('div', 'nfl-day', day.label));
    const grid = el('div', 'games-grid');
    day.games
      .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
      .forEach((g) => grid.appendChild(gameCard(sport, g, { odds: true, compact: true })));
    box.appendChild(grid);
  });
}

async function enrichSlate(sport, host, games) {
  if (!host) return;
  if (sport !== 'cbb') globalThis.SportsHubProps?.slate(host,sport);
  // Finals have no line left to read; the Game Report in the modal still
  // carries their closing numbers. Sorted by kickoff so that when the cap
  // below bites it keeps the games that haven't started yet, not whichever
  // ones ESPN happened to list first.
  const open = (games || []).filter((g) => g.id && gameState(g) !== 'final')
    .slice().sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const slate = sport === 'cbb' ? open : open.slice(0, BB_MAX_GAMES);
  // v184: log the WHOLE slate, not just the BB_MAX_GAMES the strips cover.
  // The cap is a display-cost cap — the record has no reason to inherit it,
  // and a record that stops at the 16th game of a college Saturday is a
  // sample selected by kickoff time. Not awaited: the strips are what the
  // user is waiting for.
  recordSlate(sport, open);
  // The NFL/CFB tabs read the slate through `scoreboard()` directly, which —
  // unlike getGames and weekSlate — does no line tracking. That left this tab
  // depending on Home or AI Picks having been rendered first for the pregame
  // line to ever reach the device, and the pregame line is what the card falls
  // back to once a game kicks off. Same today-only filter weekSlate uses.
  const todayY = ymd(sportsDate());
  trackLines(sport, (games || []).filter((g) => slateDateFor(g) === todayY));
  if (!slate.length) return;

  // The note goes in first as a placeholder so the section doesn't reflow when
  // the backend answers (or doesn't).
  const note = el('div', 'ai-why bb-note');
  note.textContent = '📊 Reading lines & money…';
  host.insertBefore(note, host.firstChild);

  const reportP = getBettingReport(sport).catch(() => null);
  const report = await raceReport(reportP, SHARP_WAIT.picks);
  const preds = await Promise.all(slate.map((g) => (g.seasonType === 1
    ? Promise.resolve(null)
    : predictGame(sport, g, { splits: splitsFor(report, g) }).catch(() => null))));

  // The slate may have been repainted (tab switch, refresh) while we waited.
  // Match by game id rather than by index so a stale strip can never land on
  // the wrong card.
  const cards = {};
  host.querySelectorAll('.game-card[data-gid]').forEach((c) => { cards[c.dataset.gid] = c; });

  let withSplits = 0, edges = 0;
  slate.forEach((g, i) => {
    const card = cards[g.id];
    if (!card || card.querySelector('.bb-strip')) return;
    const p = preds[i];
    const live = normOdds(g.odds, g.home.name, g.away.name, g.home.abbr, g.away.abbr);
    // ESPN drops the line at kickoff, so a game in progress falls back to this
    // device's own last pregame snapshot — see shownOdds. This strip renders
    // nothing to the record (recordSlate above is the writer, and it runs off
    // the raw feed), so the substitution is display-only here by construction.
    const shown = shownOdds(sport, g, live);
    const info = shown.info;
    const sp = splitsFor(report, g);
    if (sp) withSplits++;
    const gap = p && info ? marketGap(p, info) : null;
    // Market Check (lab) decides the gold border: only a league whose winner
    // market the snapshot has at Edge or Watch may mark a card, and never on a
    // forecast saved with a data flag. A gap alone marks nothing.
    const flagged = !!(p && (p.blockedReasons?.length || p.provisional || p.football?.candidate?.provisional));
    const isEdge = !!(p && !p.researchOnly && !flagged && mcBadge(sport, 'moneyline') && info && info.favName && p.winner.name !== info.favName && gap != null && gap >= 5);
    if (isEdge) edges++;

    // gameCard only prints the line on SCHEDULED games. The old board printed
    // it on live ones too, so add it back when the card hasn't got one.
    let lineRow = '';
    if (!card.querySelector('.game-odds')) {
      const ml = (v) => (Number(v) > 0 ? `+${v}` : `${v}`);
      let lineTxt = info?.details || '';
      if (!lineTxt && info && (info.hML != null || info.aML != null)) {
        lineTxt = [info.aML != null ? `${g.away.abbr || 'Away'} ${ml(info.aML)}` : '',
                   info.hML != null ? `${g.home.abbr || 'Home'} ${ml(info.hML)}` : ''].filter(Boolean).join(' / ');
      }
      const bits = [lineTxt, info?.ou != null ? `O/U ${info.ou}` : ''].filter(Boolean).join(' · ');
      // A live card gets the line back from the device's pregame snapshot, and
      // says so — an unlabelled number on an in-progress game would read as the
      // current market, which is the one thing it is not.
      const tag = shown.pregame ? ` <span class="bb-muted">· pregame${lineAtLabel(shown.at) ? ' ' + lineAtLabel(shown.at) : ''}</span>` : '';
      if (bits) lineRow = `<div class="bb-line">📊 ${esc(bits)}${tag}</div>`;
    }

    const markets = p ? compactMarketsHTML({ g, sport, p, info,
      atsR: atsRead(sport, g, p, info), totR: totalRead(sport, p, info) })
      : `<div class="slate-unavailable">${g.seasonType === 1 ? 'Preseason · model sits out' : globalThis.SportsHubKnownTeams?.waiting(g) ? 'Waiting for both teams' : !globalThis.SportsHubForecastLock.eligible(g) ? 'No saved pregame forecast · model locked' : sport === 'nfl' ? 'Forecast withheld: ' + esc(globalThis.SportsHubNFLLiveClient?.reason(g) || 'Required evidence unavailable') : 'Model data unavailable · tap for game report'}</div>`;
    const strip = el('div', 'bb-strip');
    strip.innerHTML = `${lineRow}${markets}`;
    // Sit above the "tap for game report →" hint so the hint stays last.
    const hint = card.querySelector('.fc-game') || card.querySelector('.tap-hint');
    if (hint) card.insertBefore(strip, hint); else card.appendChild(strip);
    if (isEdge) card.classList.add('bb-edge-card');
  });

  // Say plainly what the read is standing on. A missing backend is stated,
  // never papered over — the lines are ESPN's either way.
  const moneyNote = !BETTING_SPORTS.has(sport)
    ? 'No betting-splits feed for this league.'
    : report ? (withSplits
        ? `Dollars-vs-tickets from DraftKings via VSiN on ${withSplits} of ${slate.length} games.`
        : 'DraftKings splits loaded but none matched this slate yet.')
      : 'Splits feed asleep or unreachable — lines and model prices only.';
  // Only mention the cap when it actually bit. Finals are excluded by design,
  // not hidden, so they must never inflate this count.
  const capNote = open.length > slate.length
    ? ` Model read shown on the first ${slate.length} of ${open.length} games with a line — tap any other card for its own report.`
    : '';
  note.innerHTML = `<details><summary>Model leans · sources & coverage</summary>Lines are ESPN's. ${esc(moneyNote)} ${edges ? `Gold border = a Market Check ${mcBadge(sport, 'moneyline')?.status === 'edge' ? 'Edge' : 'Watch'} league and the model is 5+ points off the book's winner (${edges} today).` : 'No card is marked: Market Check has no Edge or Watch on winners here.'}${esc(capNote)} For fun — not betting advice.</details>`;
}

// =========================== College football tab =========================
// Top 25 only, by design (see LEAGUES.cfb): the ranked slate, the poll itself,
// the projected playoff field, the betting board and league news — the same
// surfaces the NFL tab carries, sized to the part of college football the
// owner actually watches.
async function renderCFB() {
  // No "Betting" chip: v176 folded the betting board into the ranked slate.
  const navItems = [['cfb-sec-week', 'Ranked Games'],
    ['cfb-sec-rank', 'Top 25'], ['cfb-sec-playoff', 'Playoff Field'], ['cfb-sec-news', 'News']];
  const navEl = $('#cfb-nav');
  navEl.innerHTML = navItems.map(([t, l]) => `<button class="chip" data-target="${t}">${l}</button>`).join('');
  navEl.querySelectorAll('button').forEach((b) =>
    (b.onclick = () => { const t = document.getElementById(b.dataset.target); if (t?._accSet) t._accSet(true); t?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  applySections('cfb');
  injectJumpNav('cfb');
  renderCFBWeek();
  renderCFBRankings();
  renderCFBNews();
}

// Hero + this week's ranked slate + the betting board built from it.
async function renderCFBWeek() {
  const heroEl = $('#cfb-hero'), box = $('#cfb-week');
  let sb = null;
  try { sb = await scoreboard('cfb'); } catch (_) {}
  const all = sb?.games || [];
  const games = all.length ? await onlyRanked('cfb', all).catch(() => []) : [];
  const stype = Number(sb?.json?.season?.type ?? sb?.json?.leagues?.[0]?.season?.type) || null;
  const week = sb?.json?.week?.number ?? null;
  const phase = stype === 3 ? 'Bowls & Playoff'
    : stype === 2 ? `Regular Season${week ? ` · Week ${week}` : ''}`
    : `${footballSeason()} Season`;
  heroEl.innerHTML = `
    <h2 style="margin:0">College Football</h2><div class="muted">${esc(phase)}</div>
    <div class="muted" style="margin-top:4px;font-size:.85rem">Ranked teams only — a game shows up here (and on the Home slate) when a Top 25 team is playing in it.</div>`;
  globalThis.SportsHubFootballDevelopment?.mountSummary(heroEl, 'cfb', 'append');
  if (setMode && games.length) setMode(true);

  renderCFBPlayoff();

  if (!games.length) {
    box.innerHTML = `<div class="empty">${all.length
      ? 'No Top 25 teams on this week\'s board yet.'
      : sb ? 'No games on the board right now.' : 'Scoreboard unreachable right now.'}</div>`;
    return;
  }
  box.innerHTML = '';
  paintSlate('cfb', games, box);
  // Not awaited — the slate is already on screen; the model read lands on top
  // of it whenever the backend answers (or gives up).
  enrichSlate('cfb', box, games);
}

// The poll itself. Movement is computed against each team's previous rank, so
// the table shows who is climbing without needing a second feed.
async function renderCFBRankings() {
  const box = $('#cfb-rankings');
  const rk = await cfbRankings().catch(() => null);
  if (!rk || !rk.entries.length) {
    box.innerHTML = '<div class="empty">Rankings feed unreachable right now — the ranked slate above falls back to the ranks ESPN stamps on each game.</div>';
    return;
  }
  const head = `<div class="ai-why" style="margin:2px 0 8px">${esc(rk.poll)}${rk.asOf ? ` · ${esc(String(rk.asOf))}` : ''}. Every other section on this tab is filtered to these teams.</div>`;
  box.innerHTML = head + rk.entries.map((e) => {
    const mv = e.prev && e.prev > 0 && e.prev !== e.rank ? e.prev - e.rank : 0;
    const mvTxt = mv > 0 ? `▲${mv}` : mv < 0 ? `▼${-mv}` : '—';
    return `<div class="pw-row">
      <span class="pw-rank">${e.rank}</span>
      <span class="pw-team">${e.logo ? `<img src="${esc(e.logo)}" alt="" loading="lazy">` : ''}${esc(e.name)}${e.votes ? ` <span class="cfb-votes">(${e.votes})</span>` : ''}</span>
      <span class="pw-rec">${esc(e.record || '')}</span>
      <span class="pw-diff ${mv > 0 ? 'up' : mv < 0 ? 'dn' : ''}">${mvTxt}</span>
    </div>`;
  }).join('') + (rk.others.length
    ? `<div class="ai-why" style="margin-top:8px">Also receiving votes: ${esc(rk.others.slice(0, 8).join(', '))}</div>` : '');
}

// Projected playoff field. The 12-team bracket takes the five highest-ranked
// conference champions plus seven at-large teams, which no free feed resolves —
// so this is honestly labelled a read of the poll's top 12, not a bracket.
async function renderCFBPlayoff() {
  const box = $('#cfb-playoff');
  if (!box) return;
  const rk = await cfbRankings().catch(() => null);
  if (!rk || rk.entries.length < 12) { box.innerHTML = '<div class="empty">Appears once a full poll is out.</div>'; return; }
  const isCFP = /playoff|cfp/i.test(rk.poll);
  const note = isCFP
    ? 'The committee\'s current top 12. The real bracket reserves five spots for conference champions, so seeding will shift — this is the field as ranked, not an official bracket.'
    : `Read off the ${esc(rk.poll)} — the committee's own rankings don't start until November. Top 12 make the playoff.`;
  box.innerHTML = `<div class="ai-why" style="margin:2px 0 8px">${note}</div>` +
    rk.entries.slice(0, 16).map((e, i) => `${i === 12 ? '<div class="npo-cut"></div>' : ''}<div class="npo-row">
      <span class="npo-seed">${i < 12 ? e.rank : '—'}</span>
      <span class="pw-team">${e.logo ? `<img src="${esc(e.logo)}" alt="" loading="lazy">` : ''}${esc(e.name)}</span>
      <span class="pw-rec">${esc(e.record || '')}</span></div>`).join('') +
    '<div class="ai-why" style="margin-top:6px">Dashed line = the cut. Below it: first teams out.</div>';
}

async function renderCFBNews() {
  const nb = $('#cfb-news');
  let arts = [];
  try { arts = (await fetchJSON(`${SITE}/football/college-football/news?limit=12`, 5 * 60000))?.articles || []; } catch (_) {}
  if (!arts.length) { nb.innerHTML = '<div class="empty">No college football news right now.</div>'; return; }
  nb.innerHTML = arts.slice(0, 12).map((a, idx) => {
    const img = a.images?.[0]?.url;
    const when = a.published ? new Date(a.published).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
    return `<div class="news-item" data-news="${idx}">
      ${img ? `<img src="${esc(img)}" alt="" onerror="this.style.display='none'">` : ''}
      <div><div class="nh">${esc(a.headline || '')}</div><div class="nd">${esc(a.description || '')}</div><div class="nt">${when} · tap for summary</div></div></div>`;
  }).join('');
  nb.querySelectorAll('.news-item').forEach((it) => { it.onclick = () => openNewsSummary(arts[+it.dataset.news]); });
}

// ============================== NFL tab ===================================
// League-wide NFL lens (the Eagles tab stays the team deep-dive): weekly
// slate, league headlines, a model-flavored Power Board, and the playoff
// picture. Everything degrades to honest empty-states when feeds are down.
async function renderNFL() {
  // No "Betting" chip: v176 folded the betting board into the weekly slate.
  const navItems = [['nfl-sec-week', 'Week'], ['nfl-sec-news', 'News'], ['nfl-sec-power', 'Power Board'], ['nfl-sec-playoff', 'Playoffs']];
  const navEl = $('#nfl-nav');
  navEl.innerHTML = navItems.map(([t, l]) => `<button class="chip" data-target="${t}">${l}</button>`).join('');
  navEl.querySelectorAll('button').forEach((b) =>
    (b.onclick = () => { const t = document.getElementById(b.dataset.target); if (t?._accSet) t._accSet(true); t?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  applySections('nfl');
  injectJumpNav('nfl');
  // each section fetches + renders independently, in parallel
  renderNFLWeek();
  renderNFLNews();
  renderNFLPower();
}

// Hero + this week's slate. NFL is a weekly sport — the bare scoreboard call
// returns the CURRENT week's full Thu–Mon slate plus week/season metadata,
// which is exactly the view the daily Home slate can't give.
async function renderNFLWeek() {
  const heroEl = $('#nfl-hero'), box = $('#nfl-week');
  let sb = null;
  try { sb = await scoreboard('nfl'); } catch (_) {}
  const json = sb?.json || null;
  const events = sb?.games || [];
  const stype = Number(json?.season?.type ?? json?.leagues?.[0]?.season?.type) || events.find((g) => g.seasonType)?.seasonType || null;
  const week = json?.week?.number ?? null;
  const kick = daysUntil(NFL_KICKOFF);
  const phase = stype === 3 ? 'Playoffs'
    : stype === 2 ? `Regular Season${week ? ` · Week ${week}` : ''}`
    : stype === 1 ? `Preseason${week ? ` · Week ${week}` : ''}`
    : '2026 Season';
  heroEl.innerHTML = `
    <h2 style="margin:0">NFL</h2><div class="muted">${esc(phase)}</div>
    ${stype !== 2 && stype !== 3 && kick > 0 ? `<div class="nfl-kick">🏈 Kickoff in <b>${kick} day${kick === 1 ? '' : 's'}</b> — ${esc(kickoffLabel())}</div>` : ''}
    ${stype === 1 ? '<div class="muted" style="margin-top:4px;font-size:.85rem">Preseason results don\'t feed the AI model — backups play, nothing predictive.</div>' : ''}`;
  globalThis.SportsHubFootballDevelopment?.mountSummary(heroEl, 'nfl', 'append');
  if (setMode && events.length) setMode(true);
  if (!events.length) {
    box.innerHTML = `<div class="empty">${json ? 'No games on this week\'s slate.' : 'Scoreboard unreachable right now.'}</div>`;
    return;
  }
  box.innerHTML = '';
  paintSlate('nfl', events, box);
  // Not awaited — the slate is already on screen; the model read lands on top
  // of it whenever the backend answers (or gives up).
  enrichSlate('nfl', box, events);
}

async function renderNFLNews() {
  const nb = $('#nfl-news');
  let arts = [];
  try { arts = (await fetchJSON(`${SITE}/football/nfl/news?limit=12`, 5 * 60000))?.articles || []; } catch (_) {}
  if (!arts.length) { nb.innerHTML = '<div class="empty">No league news right now.</div>'; return; }
  nb.innerHTML = arts.slice(0, 12).map((a, idx) => {
    const img = a.images?.[0]?.url;
    const when = a.published ? new Date(a.published).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
    return `<div class="news-item" data-news="${idx}">
      ${img ? `<img src="${esc(img)}" alt="" onerror="this.style.display='none'">` : ''}
      <div><div class="nh">${esc(a.headline || '')}</div><div class="nd">${esc(a.description || '')}</div><div class="nt">${when} · tap for summary</div></div></div>`;
  }).join('');
  nb.querySelectorAll('.news-item').forEach((it) => { it.onclick = () => openNewsSummary(arts[+it.dataset.news]); });
}

// Power Board (all 32 by record + per-game point diff — one standings pull,
// prior-season final standings until 2026 games count) and the Playoff
// Picture (seeds 1–7 per conference off ESPN's playoffSeed).
const NFL_CONF = (r) => {
  const s = `${r.league || ''} ${r.division || ''}`;
  return /American|^AFC|\bAFC\b/.test(s) ? 'AFC' : /National|^NFC|\bNFC\b/.test(s) ? 'NFC' : '?';
};
async function renderNFLPower() {
  const pb = $('#nfl-power'), po = $('#nfl-playoff');
  let rows = await getStandings('nfl').catch(() => []);
  const played = rows.some((r) => gamesOf(r) > 0);
  let src = 'live';
  if (!rows.length || !played) {
    const prev = await getStandings('nfl', STAT_SEASON - 1).catch(() => []);
    if (prev.length && prev.some((r) => gamesOf(r) > 0)) { rows = prev; src = 'prior'; }
  }
  if (!rows.length) {
    pb.innerHTML = '<div class="empty">Standings feed unreachable right now.</div>';
    po.innerHTML = '<div class="empty">Needs the standings feed — try again later.</div>';
    return;
  }
  const scored = rows.map((r) => {
    const g = gamesOf(r), wp = pctOf(r);
    const dpg = g && r.diff != null ? r.diff / g
      : g && r.pf != null && r.pa != null ? (r.pf - r.pa) / g : 0;
    return { ...r, g, wp, dpg, score: wp + dpg / 28 }; // ~14 pts/gm diff ≈ a .500 swing
  }).sort((a, b) => b.score - a.score);
  const note = src === 'prior'
    ? `No ${STAT_SEASON} games yet — ranked on final ${STAT_SEASON - 1} record + point diff until real games count.`
    : `Ranked on ${STAT_SEASON} record + per-game point differential (the same signals the AI model reads).`;
  pb.innerHTML = `<div class="ai-why" style="margin:2px 0 8px">${note}</div>` + scored.map((r, i) => {
    const barPct = clamp(((r.score + 0.45) / 1.9) * 100, 4, 100);
    const d = r.dpg ? (r.dpg > 0 ? '+' : '') + r.dpg.toFixed(1) : '—';
    return `<div class="pw-row${/eagles/i.test(r.team) ? ' you' : ''}">
      <span class="pw-rank">${i + 1}</span>
      <span class="pw-team">${r.logo ? `<img src="${esc(r.logo)}" alt="" loading="lazy">` : ''}${esc(r.team)}</span>
      <span class="pw-rec">${recordText(r)}</span>
      <span class="pw-diff ${r.dpg > 0 ? 'up' : r.dpg < 0 ? 'dn' : ''}">${d}</span>
      <span class="pw-bar"><i style="width:${barPct}%"></i></span>
    </div>`;
  }).join('');
  if (src === 'prior' || !played) {
    po.innerHTML = `<div class="empty">Appears once ${STAT_SEASON} regular-season games count — the Power Board carries the offseason read for now.</div>`;
    return;
  }
  const conf = { AFC: [], NFC: [] };
  scored.forEach((r) => { const c = NFL_CONF(r); if (conf[c]) conf[c].push(r); });
  const hasSeeds = scored.some((r) => r.seed != null && r.seed > 0);
  po.innerHTML = `<div class="ai-why" style="margin:2px 0 8px">${hasSeeds ? 'Seeds from ESPN standings.' : 'Approximate seeding by record — ESPN hasn\'t sent playoff seeds yet.'} Top 7 make it.</div>` +
    Object.entries(conf).map(([c, arr]) => {
      if (!arr.length) return '';
      const seeded = hasSeeds ? arr.slice().sort((a, b) => (a.seed || 99) - (b.seed || 99)) : arr;
      const field = seeded.slice(0, 7), hunt = seeded.slice(7, 10);
      const row = (r, i) => `<div class="npo-row${/eagles/i.test(r.team) ? ' you' : ''}">
        <span class="npo-seed">${hasSeeds && r.seed ? r.seed : i + 1}</span>
        <span class="pw-team">${r.logo ? `<img src="${esc(r.logo)}" alt="" loading="lazy">` : ''}${esc(r.team)}</span>
        <span class="pw-rec">${recordText(r)}</span></div>`;
      return `<div class="npo-conf">${c}</div>${field.map(row).join('')}<div class="npo-cut"></div>` +
        (hunt.length ? `<div class="ai-why" style="margin:2px 0 4px;font-size:.78rem">In the hunt</div>${hunt.map((r, i) => row(r, i + 7)).join('')}` : '');
    }).join('');
}

/* The About tab reports what the disk cache is actually holding and offers the
   one control it needs. A cache you cannot see the size of, or empty, is a
   cache that gets blamed for every stale-looking number. */
function renderAbout() {
  const s = $('#dc-status');
  if (s) {
    const idx = dcIdx();
    const keys = Object.keys(idx);
    let bytes = 0; for (const k of keys) bytes += idx[k].n || 0;
    s.textContent = keys.length
      ? `${keys.length} saved ${keys.length === 1 ? 'response' : 'responses'} · ${(bytes / 1024).toFixed(0)} KB of a ${Math.round(DC_BUDGET / 1024)} KB budget.`
      : 'Nothing saved yet — it fills as you use the app.';
  }
  const b = $('#dc-clear');
  if (b && !b.dataset.wired) {
    b.dataset.wired = '1';
    b.onclick = () => { dcClear(); cache.clear(); b.textContent = '✅ Cleared'; renderAbout(); setTimeout(() => { b.textContent = 'Clear feed cache'; }, 2000); };
  }
}
/* ==========================================================================
   🎯 PICK'EM — the owner's ATS pool, tracked against the model (v218)
   --------------------------------------------------------------------------
   The owner is in a season-long NFL pick'em league with their friends. Every
   game is picked AGAINST THE SPREAD, two games a week are nominated as KEY
   games worth double, and the Monday-night game carries a combined-score
   tiebreaker. The picks themselves are made in the league's own app; the ask
   here is "see my stats as I go and cross reference the ai model and other
   info we already have."
   So this is a TRACKER and a READ, not a replacement for the league's app.

   🚨 THE LEAGUE'S SPREAD IS THE SOURCE OF TRUTH, NOT ESPN'S — and getting
   this wrong would silently corrupt every record on the tab. The league locks
   its spreads on Wednesday (the owner's screenshot says so on the week
   header) and then never moves them; ESPN's number keeps moving all week and
   is a LIVE quote. Grading a Wednesday pick against Sunday's number would
   mark a pick wrong that the league scored as a win. So the number is
   SNAPSHOTTED onto the pick when it is made (`sp`), it is editable, and
   grading reads the stored copy and never the feed. `spDrift` surfaces the
   gap so a stale snapshot is visible rather than silent.

   Everything the model says here comes from the SAME functions the AI Picks
   tab uses — `weekSlate` → `buildBoard` → `atsRead` — deliberately, so the
   two views can never disagree about what the model said for one game. That
   is also why this lives in app.js rather than as a standalone Labs page: a
   second copy of the model would be a second answer (the v177/v183 lesson).

   ⚠️ It records NOTHING to the model's own tally. `buildBoard` is pure, and
   this calls it with `record:false` semantics by simply never calling
   commitRow — the owner's pool is not a source of model calibration data,
   and writing picks here at this leash would re-create the v200 blind-write
   bug.
   ========================================================================== */

const PK_KEY = 'sportshub:pickem';
const PK_MAX_KEYS = 2;          // the league nominates two key games a week
const PK_WEEKS = 18;            // NFL regular season
// Scoring, with the league's stated rules as the defaults. They are settings
// rather than constants because a pool's fine print (does a push pay? does a
// missed key game cost you?) varies and the owner should not need a deploy to
// correct it.
const PK_CFG_DEFAULT = { win: 1, key: 2, push: 0, keyMiss: 0, tbMode: 'total' };

function pkSeason() { return footballSeason(); }
function pkLoad() {
  try {
    const raw = JSON.parse(localStorage.getItem(PK_KEY) || '{}');
    const s = String(pkSeason());
    const st = raw[s] || {};
    return { all: raw, season: s, cfg: { ...PK_CFG_DEFAULT, ...(st.cfg || {}) }, weeks: st.weeks || {} };
  } catch { return { all: {}, season: String(pkSeason()), cfg: { ...PK_CFG_DEFAULT }, weeks: {} }; }
}
function pkSave(st) {
  const all = st.all || {};
  all[st.season] = { cfg: st.cfg, weeks: st.weeks };
  try { localStorage.setItem(PK_KEY, JSON.stringify(all)); } catch (e) { console.warn('pickem save failed', e); }
}
function pkWeek(st, w) {
  const k = String(w);
  if (!st.weeks[k]) st.weeks[k] = { picks: {}, keys: [], tb: null };
  const wk = st.weeks[k];
  wk.picks = wk.picks || {}; wk.keys = wk.keys || [];
  return wk;
}

/* The tab's own state. `week` is the week being READ, which is not always the
   current one — the owner will want to look back at a graded week — so it is
   held here rather than derived on every paint. */
const pkState = { week: null, curWeek: null, sub: 'week', slate: null, board: null, busy: false, tok: 0,
  // The import panel. Held here rather than in the DOM because pkPaint is a
  // full re-render and a tap anywhere on the tab would otherwise wipe a
  // half-typed paste.
  pasteOpen: false, pasteText: '', preview: null, fromLink: false };

/* ---------------------------------------------------------------- slate ---
   ESPN's NFL scoreboard takes `week` + `seasontype` + `dates` (the SEASON
   year, not a date, on this endpoint), which is how a past week is fetched.
   The bare call returns the current week — that is what `weekSlate` uses —
   so the current week goes through the shared helper and only a look-back
   pays for the extra parameters.
   ⚠️ It must not go through getGames: that asks for a calendar DATE and would
   return the single day's games, which is the exact v214 bug. */
async function pkSlate(week) {
  if (week == null || week === pkState.curWeek) {
    const w = await weekSlate('nfl');
    return { games: w.games, label: w.label, week: pkState.curWeek };
  }
  const url = `${SITE}/football/nfl/scoreboard?week=${week}&seasontype=2&dates=${pkSeason()}`;
  const json = await fetchJSON(url, 5 * 60000);
  return { games: (json.events || []).map(normEvent), label: `Week ${week}`, week };
}
// The current week number off the live scoreboard payload. Everything else
// keys off it (which week opens, which weeks are look-backs), so it is read
// once and cached on pkState.
async function pkCurrentWeek() {
  if (pkState.curWeek != null) return pkState.curWeek;
  try {
    const { json } = await scoreboard('nfl');
    const n = Number(json?.week?.number);
    const stype = Number(json?.season?.type ?? json?.leagues?.[0]?.season?.type);
    // Preseason weeks share the 1..4 numbering with the regular season, so a
    // preseason payload must not be read as "Week 3" of the pool.
    pkState.curWeek = (stype === 2 && n >= 1 && n <= PK_WEEKS) ? n : (stype === 1 ? 1 : (n || 1));
  } catch { pkState.curWeek = 1; }
  return pkState.curWeek;
}

/* Monday night: the tiebreaker game. Taken as the LAST kickoff of the week
   rather than by weekday, because a week can end on a Saturday (late season)
   or carry two Monday games, and "the last game" is what a pool means by the
   tiebreaker in every one of those cases. */
function pkTiebreakGame(games) {
  const sorted = (games || []).filter((g) => g.date).slice()
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  return sorted.length ? sorted[sorted.length - 1] : null;
}

/* The spread to GRADE against, home-oriented. The stored snapshot wins; the
   live feed is only a fallback for a game not yet picked. */
function pkSpread(wk, g, info) {
  const p = wk.picks[g.id];
  if (p && p.sp != null && isFinite(Number(p.sp))) return Number(p.sp);
  const live = info?.spread;
  return live != null && isFinite(Number(live)) ? Number(live) : null;
}
// How far ESPN's live number has moved off the snapshot the pick was made at.
// Shown, not corrected — the pool's number is the one that pays.
function pkDrift(wk, g, info) {
  const p = wk.picks[g.id];
  if (!p || p.sp == null || info?.spread == null) return null;
  const d = Number(info.spread) - Number(p.sp);
  return isFinite(d) && Math.abs(d) >= 0.5 ? d : null;
}
const pkSpTxt = (n) => (n == null || !isFinite(n) ? 'PK' : n === 0 ? 'PK' : `${n > 0 ? '+' : ''}${n}`);

/* Grade one pick. Returns 'win' | 'loss' | 'push' | null (not final / no
   number). It is atsResult — the same push rule and the same orientation the
   model's own ATS record is graded on. */
function pkGrade(wk, g) {
  const p = wk.picks[g.id];
  if (!p || gameState(g) !== 'final') return null;
  const sp = p.sp != null ? Number(p.sp) : null;
  if (sp == null || !isFinite(sp)) return null;
  const r = atsResult(g, sp, p.side === 'home');
  return r === null ? 'push' : r ? 'win' : 'loss';
}
function pkIsKey(wk, id) { return (wk.keys || []).includes(id); }

/* 🚨 What side was the model on, and where does that fact come from?
   ONE door, because there are two sources and they can disagree.

   The live read (`atsR`) is the model priced against the number showing right
   now. `pick.md` is the side the model was on AT PICK TIME, snapshotted by
   pkSetPick — and that is the fact the Season tab's you-vs-model split is
   built on, because the model's read moves all week as lines and injuries
   land. Two facts, so a card reading `atsR` while the record reads `md` can
   tell you "you are on the model's side" over a pick the Season tab is
   counting AGAINST it. The stored side therefore wins wherever one exists.

   🚨 And it is the whole answer for a COMPLETED game. ESPN drops `odds` at
   kickoff (v224) and this device's own line snapshot is purged to today's
   slate only, so a game played earlier in the week has no number left to
   price — `atsR` is null and the card went blank, saying "no spread posted"
   over a game the model had a clear opinion on all week. The opinion was
   never lost; it is on the pick. */
function pkModelSide(pick, ar) {
  if (pick?.md === 'home' || pick?.md === 'away') return pick.md;
  if (ar) return ar.home ? 'home' : 'away';
  return null;
}

/* Rebuild the pick-time read from the two numbers on the pick, in exactly the
   shape atsRead returns — so the stored path and the live path can share one
   renderer and cannot phrase the same read two different ways.

   ⚠️ The arithmetic is atsRead's own, deliberately: edge = projected margin +
   the home-oriented number the model priced against, positive means HOME
   covers. Copying the derived values into storage instead would give the same
   read two sources that drift (v177). */
function pkStoredRead(pick, g) {
  if (pick?.mp == null || pick?.msp == null || !g) return null;
  const proj = Number(pick.mp), sp = Number(pick.msp);
  if (!isFinite(proj) || !isFinite(sp)) return null;
  const edge = proj + sp;
  if (!isFinite(edge)) return null;
  const home = edge > 0;
  const team = home ? g.home : g.away;
  const teamSpread = home ? sp : -sp;
  return {
    home, team: team.name, abbr: team.abbr || (team.name || '').split(' ').pop(),
    spread: teamSpread, homeSpread: sp, proj, edge, pinned: false,
    qualifies: !!pick.mq,
    label: `${team.abbr || team.name} ${teamSpread > 0 ? '+' : ''}${teamSpread}`,
  };
}

/* Did the model's side cover? Derived, never stored — and derivable only
   because the model's side and yours are graded on the SAME number, so
   agreeing means the same result and disagreeing means the opposite one.
   That is exactly the rule pkScoreWeek already counts by; deriving it the
   same way here is what stops the card and the Season tab disagreeing. */
function pkModelRes(res, agree) {
  if (!res || res === 'push' || agree == null) return null;
  return agree === (res === 'win') ? 'win' : 'loss';
}

/* ---------------------------------------------------------------- import ---
   Paste a whole week of picks in as text.

   🚨 Why this had to exist. `sportshub:pickem` was written ONLY by tapping
   this tab, and localStorage is per browser AND per device — so picks that
   are actually MADE in the league's own app had to be re-tapped here one
   game at a time, and picks sent to Claude in a chat could never reach the
   app at all (no session can write to the owner's device). One paste is the
   whole week.

   🚨 THE PASTED NUMBER IS THE LEAGUE'S NUMBER, and that is the point of the
   feature, not a detail of it. A line carrying a spread stores it as `sp`,
   which is what grading reads — so a paste taken off the pool's own locked
   sheet is MORE correct than tapping the buttons here, which snapshot
   whatever ESPN happens to be quoting at the moment of the tap. A line with
   no number falls back to the feed exactly as a tap does, and the preview
   says which rows did which.

   ⚠️ ORIENTATION, and it is the one line that would silently corrupt a
   season: `sp` is HOME-oriented (negative = home favoured) while a pasted
   number is written from the PICKED team's side. An away pick is therefore
   stored NEGATED. Get it backwards and roughly half of every imported week
   grades inverted while every count on the page still looks right. */

// Abbreviations pools and sportsbooks write that ESPN does not. Everything
// else is derived from the slate itself, so this stays short and cannot drift
// out of date with the league.
const PK_ABBR_ALIAS = {
  was: 'WSH', wsh: 'WSH', wft: 'WSH', jac: 'JAX', lvr: 'LV', oak: 'LV', rai: 'LV',
  tam: 'TB', sfo: 'SF', gnb: 'GB', kan: 'KC', nor: 'NO', nwe: 'NE', ne: 'NE',
  sd: 'LAC', sdg: 'LAC', stl: 'LAR', bly: 'BAL', clv: 'CLE', hst: 'HOU', arz: 'ARI',
  crd: 'ARI', rav: 'BAL', htx: 'HOU', oti: 'TEN', clt: 'IND',
};
const pkNorm = (s) => String(s == null ? '' : s)
  .replace(/[‐-―−]/g, '-')      // en/em dashes a copy-paste brings
  .toLowerCase().replace(/[^a-z0-9+\-. ]+/g, ' ').replace(/\s+/g, ' ').trim();

/* Every string that identifies one team: its abbreviation, its full name, its
   nickname and its city — plus any alias pointing at that abbreviation. */
function pkTeamKeys(t) {
  const keys = new Set();
  const ab = String(t?.abbr || '').toUpperCase();
  const nm = pkNorm(t?.name);
  if (ab) keys.add(pkNorm(ab));
  if (nm) {
    keys.add(nm);
    const parts = nm.split(' ');
    if (parts.length > 1) { keys.add(parts[parts.length - 1]); keys.add(parts.slice(0, -1).join(' ')); }
  }
  for (const [k, v] of Object.entries(PK_ABBR_ALIAS)) if (v === ab) keys.add(k);
  keys.delete('');
  return keys;
}
const pkEscRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A key counts only as a WHOLE phrase, so "new england" cannot match inside
// another word — and its LENGTH is returned, because specificity is what
// resolves the shared-city collisions below.
function pkKeyHit(text, key) {
  if (!key) return 0;
  return new RegExp(`(^|[^a-z0-9])${pkEscRe(key)}([^a-z0-9]|$)`).test(text) ? key.length : 0;
}

/* 🚨 The MOST SPECIFIC match wins, and without that rule this is wrong on the
   two shared cities. "new york giants" hits the Giants' full name (15) and
   ALSO the Jets' city (8), so a plain candidate-count would call it ambiguous
   and refuse a line that is perfectly clear. Only a genuine TIE — "New York"
   or "LA" alone — is ambiguous, and that is reported rather than guessed.
   This is the v178 vsinMatches lesson pointed at the other direction. */
function pkMatchTeam(text, games) {
  let best = 0, hits = [];
  for (const g of games) {
    for (const which of ['home', 'away']) {
      let len = 0;
      for (const k of pkTeamKeys(g[which])) len = Math.max(len, pkKeyHit(text, k));
      if (!len) continue;
      if (len > best) { best = len; hits = [{ g, side: which }]; }
      else if (len === best) hits.push({ g, side: which });
    }
  }
  if (!best) return { ok: false, why: 'no team on this week\'s slate matched' };
  if (hits.length > 1) {
    const names = hits.map((h) => h.g[h.side].abbr || h.g[h.side].name).join(' / ');
    return { ok: false, why: `could be ${names} — write the nickname or the abbreviation` };
  }
  return { ok: true, ...hits[0] };
}

/* One line → the pick it describes. Pure and total: it never throws and never
   guesses a team, so `pkParsePicks` can report exactly why a line was skipped. */
function pkParseLine(raw, games) {
  const norm = pkNorm(raw);
  if (!norm) return null;
  if (/^(#|\/\/)/.test(String(raw).trim())) return null;   // a comment

  // A week header, so a paste can say which week it belongs to.
  const wk = norm.match(/^week\s*(\d{1,2})\b/);
  if (wk && !/[+-]\d/.test(norm.replace(/^week\s*\d{1,2}/, ''))) return { kind: 'week', week: Number(wk[1]) };

  /* ⚠️ The tiebreaker needs an explicit KEYWORD, because "TB" is Tampa Bay.
     A bare `TB 45` is deliberately read as a team line (and then reported as
     an implausible spread) rather than silently eaten as the tiebreaker. */
  const tb = norm.match(/\b(?:tiebreak(?:er)?|tie ?break|combined|total)\b\D{0,12}(\d{1,3})\b/);
  if (tb) return { kind: 'tb', tb: Number(tb[1]) };

  let s = norm;
  const star = /(⭐|★|🔒|\*|!!)/.test(String(raw)) || /\b(keys?|double|dbl)\b/.test(s);
  s = s.replace(/\b(keys?|double|dbl)\b/g, ' ');
  // "NE @ SEA: SEA -3" — the pick is what follows the colon.
  if (String(raw).includes(':')) {
    const tail = pkNorm(String(raw).split(':').pop());
    if (tail.replace(/[+\-.\d ]/g, '').length >= 2) s = tail.replace(/\b(keys?|double|dbl)\b/g, ' ');
  }

  let sp = null, signed = false;
  if (/\b(pk|pick ?em|even|nl)\b/.test(s)) { sp = 0; signed = true; s = s.replace(/\b(pk|pick ?em|even|nl)\b/g, ' '); }
  const toks = s.split(/\s+/).filter(Boolean);
  const num = (t) => t.replace(/[(),]/g, '');
  if (sp == null) {
    // A SIGNED token wins wherever it sits; an unsigned one is the fallback.
    for (let i = toks.length - 1; i >= 0; i--) {
      if (/^[+-]\d+(\.\d+)?$/.test(num(toks[i]))) { sp = Number(num(toks[i])); signed = true; toks.splice(i, 1); break; }
    }
    if (sp == null) for (let i = toks.length - 1; i >= 0; i--) {
      if (/^\d+(\.\d+)?$/.test(num(toks[i]))) { sp = Number(num(toks[i])); toks.splice(i, 1); break; }
    }
  }
  const text = toks.join(' ').replace(/\b(at|vs|v|@)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const m = pkMatchTeam(text || s, games);
  if (!m.ok) return { kind: 'bad', raw: String(raw).trim(), why: m.why };

  /* ⚠️ HOME-ORIENTED. The pasted number is from the picked team's side, so an
     away pick is negated. See the header note. */
  const home = m.side === 'home';
  const spHome = sp == null ? null : (home ? sp : -sp);
  return { kind: 'pick', g: m.g, side: m.side, sp: spHome, given: sp, signed, star, raw: String(raw).trim() };
}

/* A whole paste → what it would do, WITHOUT doing any of it. The preview this
   returns is the point: a paste that silently replaced a week of picks would
   be the worst kind of button on this tab. */
function pkParsePicks(text, games) {
  const out = { rows: [], bad: [], tb: null, week: null, dupes: 0 };
  const seen = new Map();
  for (const line of String(text || '').split(/\r?\n/)) {
    const r = pkParseLine(line, games);
    if (!r) continue;
    if (r.kind === 'week') { out.week = r.week; continue; }
    if (r.kind === 'tb') { out.tb = r.tb; continue; }
    if (r.kind === 'bad') { out.bad.push(r); continue; }
    // Two lines for one game: the later one wins, which is what a correction
    // pasted underneath an earlier line means.
    if (seen.has(r.g.id)) { out.rows[seen.get(r.g.id)] = r; out.dupes++; }
    else { seen.set(r.g.id, out.rows.length); out.rows.push(r); }
  }
  return out;
}

/* One week's scoring, from the picks and the finals. Pure — it takes the
   games so a look-back week and the live week score identically. */
function pkScoreWeek(cfg, wk, games) {
  const out = { w: 0, l: 0, p: 0, kw: 0, kl: 0, kp: 0, pts: 0, made: 0, graded: 0,
                withModel: { w: 0, l: 0 }, vsModel: { w: 0, l: 0 }, tbMiss: null, tbActual: null };
  for (const g of games || []) {
    const pick = wk.picks[g.id];
    if (!pick) continue;
    out.made++;
    const res = pkGrade(wk, g);
    if (!res) continue;
    out.graded++;
    const key = pkIsKey(wk, g.id);
    if (res === 'push') { out.p++; if (key) out.kp++; out.pts += Number(cfg.push) || 0; }
    else if (res === 'win') {
      out.w++; if (key) { out.kw++; out.pts += Number(cfg.key) || 0; } else out.pts += Number(cfg.win) || 0;
    } else {
      out.l++; if (key) { out.kl++; out.pts += Number(cfg.keyMiss) || 0; }
    }
    // 🚨 The cross-reference the owner asked for: was this pick the side the
    // model was on? `md` is snapshotted at pick time (the model's side then),
    // because the model's read moves all week as lines and injuries land —
    // re-deriving it at grade time would compare the pick against an opinion
    // the model did not hold when the pick was made.
    if (pick.md && res !== 'push') {
      const agree = pick.md === pick.side;
      (agree ? out.withModel : out.vsModel)[res === 'win' ? 'w' : 'l']++;
    }
  }
  const tbg = pkTiebreakGame(games);
  if (tbg && wk.tb != null && gameState(tbg) === 'final'
      && tbg.home.score != null && tbg.away.score != null) {
    out.tbActual = Number(tbg.home.score) + Number(tbg.away.score);
    out.tbMiss = Math.abs(out.tbActual - Number(wk.tb));
  }
  return out;
}

/* ------------------------------------------------------------- rendering -- */
const PK_SUBS = [['week', '📋 This Week'], ['season', '📊 Season'], ['setup', '⚙️ Setup']];
const PK_BLURB = {
  week: 'Every game against the spread, your pick beside the model\'s read. Two ⭐ key games count double.',
  season: 'How you are actually doing — and whether following the model has helped or hurt.',
  setup: 'The pool\'s scoring rules, and your saved picks.',
};

function renderPickem() { return pkPaint(); }

async function pkPaint() {
  const host = $('#pickem-body');
  if (!host) return;
  const tok = ++pkState.tok;
  pkBuildSubs();
  const blurb = $('#pk-blurb');
  if (blurb) blurb.textContent = PK_BLURB[pkState.sub] || '';
  const st = pkLoad();
  if (pkState.sub === 'setup') { host.innerHTML = pkSetupHTML(st); pkWireSetup(); return; }
  if (pkState.sub === 'season') { host.innerHTML = '<div class="ai-note">Adding up your season…</div>'; return pkPaintSeason(st, tok); }
  return pkPaintWeek(st, tok);
}
function pkBuildSubs() {
  const box = $('#pk-sub');
  if (!box) return;
  const cur = pkState.sub;
  box.innerHTML = PK_SUBS.map(([k, l]) =>
    `<button type="button" role="tab" class="${k === cur ? 'on' : ''}" aria-selected="${k === cur}" data-pksub="${k}">${l}</button>`).join('');
  if (!box.dataset.wired) {
    box.dataset.wired = '1';
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-pksub]');
      if (b && b.dataset.pksub !== pkState.sub) { pkState.sub = b.dataset.pksub; pkPaint(); }
    });
  }
}

/* --- This Week ----------------------------------------------------------- */
async function pkPaintWeek(st, tok) {
  const host = $('#pickem-body');
  const cur = await pkCurrentWeek();
  if (pkState.week == null) pkState.week = cur;
  const week = pkState.week;
  host.innerHTML = '<div class="ai-note">Loading the slate and running the model…</div>';
  let slate;
  try { slate = await pkSlate(week === cur ? null : week); } catch { slate = null; }
  if (tok !== pkState.tok) return;
  if (!slate || !slate.games.length) {
    host.innerHTML = pkWeekNavHTML(cur, week) +
      `<div class="ai-note">No NFL games came back for week ${week}. If the season hasn't reached it yet, that's expected — pick a week that has a slate.</div>`;
    pkWireWeekNav();
    return;
  }
  const games = slate.games.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  // The model, through the SAME door the AI Picks board uses.
  let board = null;
  try { board = await buildBoard('nfl', games, { wait: SHARP_WAIT.board }); } catch { board = null; }
  if (tok !== pkState.tok) return;
  const byId = new Map((board?.rows || []).map((r) => [r.g.id, r]));
  const wk = pkWeek(st, week);
  // A link is consumed ONCE, here, because parsing it needs the slate.
  if (pkPendingLink) {
    pkState.pasteOpen = true;
    pkState.pasteText = pkPendingLink.text;
    pkState.preview = pkParsePicks(pkPendingLink.text, games);
    pkState.fromLink = true;
    pkPendingLink = null;
  }
  const sc = pkScoreWeek(st.cfg, wk, games);
  const tbg = pkTiebreakGame(games);
  // Counts what the card can actually SHOW, which on a completed game is the
  // side stored on the pick rather than a live read — otherwise this note
  // under-reports the model on exactly the games it still has an answer for.
  const modelReads = games.filter((g) => pkModelSide(wk.picks[g.id], byId.get(g.id)?.atsR)).length;

  host.innerHTML = pkWeekNavHTML(cur, week, slate.label)
    + pkWeekHeadHTML(st, wk, sc, games, modelReads)
    + `<div class="pk-list">${games.map((g) => pkGameHTML(st, wk, g, byId.get(g.id), tbg && g.id === tbg.id)).join('')}</div>`
    + pkFootHTML(board);
  pkWireWeek(st, week, games, byId, tbg);
  pkWireWeekNav();
}

function pkWeekNavHTML(cur, week, label) {
  const opts = [];
  for (let i = 1; i <= PK_WEEKS; i++) {
    opts.push(`<option value="${i}"${i === week ? ' selected' : ''}>Week ${i}${i === cur ? ' (current)' : ''}</option>`);
  }
  return `<div class="pk-nav">
    <button type="button" class="pk-arrow" id="pk-prev" ${week <= 1 ? 'disabled' : ''} aria-label="Previous week">‹</button>
    <label class="pk-wsel"><span class="pk-wlab">${esc(label || `Week ${week}`)}</span>
      <select id="pk-week" aria-label="Choose week">${opts.join('')}</select></label>
    <button type="button" class="pk-arrow" id="pk-next" ${week >= PK_WEEKS ? 'disabled' : ''} aria-label="Next week">›</button>
  </div>`;
}

function pkWeekHeadHTML(st, wk, sc, games, modelReads) {
  const n = games.length;
  const keys = (wk.keys || []).length;
  const tbg = pkTiebreakGame(games);
  const tbSet = wk.tb != null && wk.tb !== '';
  const done = sc.made >= n && keys === PK_MAX_KEYS && tbSet;
  const bits = [];
  bits.push(`<span class="pk-cnt ${sc.made >= n ? 'ok' : ''}">${sc.made}/${n} picks</span>`);
  bits.push(`<span class="pk-cnt ${keys === PK_MAX_KEYS ? 'ok' : ''}">⭐ ${keys}/${PK_MAX_KEYS} key</span>`);
  bits.push(`<span class="pk-cnt ${tbSet ? 'ok' : ''}">🌙 ${tbSet ? `TB ${esc(String(wk.tb))}` : 'no tiebreaker'}</span>`);
  if (sc.graded) bits.push(`<span class="pk-cnt">${sc.w}-${sc.l}${sc.p ? `-${sc.p}` : ''} · <b>${sc.pts} pt${sc.pts === 1 ? '' : 's'}</b></span>`);
  const pct = n ? Math.round((sc.made / n) * 100) : 0;
  return `<div class="pk-head">
    <div class="pk-bar"><span style="width:${pct}%"></span></div>
    <div class="pk-cnts">${bits.join('')}</div>
    ${done ? '' : `<div class="pk-acts">
      <button type="button" class="pk-btn" id="pk-fill">🤖 Fill from the model</button>
      ${sc.made ? '<button type="button" class="pk-btn ghost" id="pk-clear">Clear week</button>' : ''}
    </div>`}
    ${pkImportHTML(st, wk, games)}
    ${modelReads < games.length ? `<div class="pk-mini">The model has a spread read on ${modelReads} of ${games.length} games — the rest have no number posted yet.</div>` : ''}
    ${tbg && !tbSet ? `<div class="pk-mini">Tiebreaker game: ${esc(tbg.away.abbr || tbg.away.name)} @ ${esc(tbg.home.abbr || tbg.home.name)} — its card has the box.</div>` : ''}
  </div>`;
}

/* One game. The owner's two pick buttons carry the number they are picking AT,
   the model's read sits underneath with its heat colour, and the sharp-money
   line rides along where DK published a split. */
function pkGameHTML(st, wk, g, row, isTB) {
  const pick = wk.picks[g.id];
  const info = row?.info || normOdds(g.odds, g.home.name, g.away.name, g.home.abbr, g.away.abbr);
  const sp = pkSpread(wk, g, info);
  const drift = pkDrift(wk, g, info);
  const key = pkIsKey(wk, g.id);
  const res = pkGrade(wk, g);
  const state = gameState(g);
  const ar = row?.atsR || null;
  const locked = state !== 'scheduled';
  const aAbbr = esc(g.away.abbr || g.away.name), hAbbr = esc(g.home.abbr || g.home.name);
  const side = (which) => {
    const on = pick?.side === which;
    const num = sp == null ? null : (which === 'home' ? sp : -sp);
    const mdOn = ar && (ar.home ? 'home' : 'away') === which;
    return `<button type="button" class="pk-side${on ? ' on' : ''}${mdOn ? ' md' : ''}" data-pick="${which}" data-gid="${esc(g.id)}"
      aria-pressed="${on}"><span class="pk-t">${which === 'home' ? hAbbr : aAbbr}</span><span class="pk-n">${esc(pkSpTxt(num))}</span></button>`;
  };
  const scoreLine = state === 'scheduled'
    ? esc(new Date(g.date).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }))
    : `${aAbbr} ${g.away.score ?? '–'} · ${hAbbr} ${g.home.score ?? '–'} · ${state === 'live' ? 'LIVE' : 'Final'}`;
  const mSide = pkModelSide(pick, ar);
  /* 🚨 WHICH read gets shown, and it is the same rule the number follows.
     The pool locks its spread on Wednesday and this card grades on the copy
     stored with the pick, never the live quote (v218). The model's read is
     locked the same way: `pkStoredRead` rebuilds the one the pick was actually
     made on, and it wins wherever it exists. The live read only stands in for
     a game with nothing stored — or one whose stored side it still agrees
     with, where the two cannot contradict each other.

     Getting this backwards is what v229 had to fix: the sentence was priced
     off the live read while the ✅/⚔️ badge and the Season tab counted the
     stored side, so a card could say the model liked LAR directly above a
     badge saying you went against it. */
  const stored = pkStoredRead(pick, g);
  const shown = stored
    || (ar && (!mSide || (ar.home ? 'home' : 'away') === mSide) ? ar : null);
  /* 🚨 Say which of the two it is. A completed game has no number left in the
     feed, so "no spread posted" was pointing at the wrong cause — the line was
     posted all week, it is simply gone now the game is over. The v228 lesson
     on the modal, one card over. And with a spread on the buttons above, only
     the model's own read is missing. */
  let mdLine = `<span class="pk-md-none">${locked
    ? 'The line is no longer posted now this game has started, and no model read was stored for it.'
    : sp == null ? 'No spread posted, so the model has no read here.'
    : 'The model has no spread read on this game right now.'}</span>`;
  if (shown) {
    const bar = ATS_EDGE_MIN.nfl ?? 2;
    const heat = heatCls(shown.edge, bar);
    /* 🚨 The margin's side is NOT the ATS side, and conflating them made this
       line say the opposite of what the model thinks. `shown.proj` is the
       HOME-oriented projected margin; `shown.abbr` is the side the model likes
       AGAINST THE SPREAD. On ATL @ PIT with PIT -3.5 the model had PIT by 2.4
       — which is a PIT win and an ATL cover — and the first cut rendered
       "model has it ATL by 2.4", i.e. the wrong team winning.
       This is the v179 confusion exactly (a moneyline read and a spread read
       are two different bets off one projection) and the v205 negative-"by"
       fix, so it is written the way v179 settled it: name the margin's own
       side, then say what that means for the number. */
    const mAbbr = shown.proj > 0 ? hAbbr : aAbbr;
    const mBy = Math.abs(shown.proj).toFixed(1);
    const off = Math.abs(shown.edge).toFixed(1);
    // Past tense once the pick is locked in against it, so a stored read never
    // reads as a live quote — the v224 rule, that an unlabelled number on a
    // game in progress reads as the current market.
    const was = !!stored && !!pick?.side;
    const mr = was ? pkModelRes(res, shown.home === (pick.side === 'home')) : null;
    mdLine = `<span class="pk-chip ${heat}">🤖 ${esc(shown.label)}</span>`
      + `<span class="pk-md-txt">${was ? 'when you picked, the ' : ''}model ${was ? 'made' : 'makes'} it ${mAbbr} by ${mBy}, so it `
      + `${was ? (shown.qualifies ? 'liked' : 'leaned') : (shown.qualifies ? 'likes' : 'leans')} `
      + `${esc(shown.label)} by ${off} pt${off === '1.0' ? '' : 's'}`
      + `${shown.qualifies ? '' : ' — under its own bar, a read not a play'}`
      + `${mr ? ` — it ${mr === 'win' ? 'covered' : 'did not cover'}` : ''}.</span>`;
  } else if (mSide) {
    /* A pick from before the numbers were stored (v229, side only), or one the
       model has since moved off. Either way the side is all there is. */
    const mAbbr = mSide === 'home' ? hAbbr : aAbbr;
    const mr = pick?.side ? pkModelRes(res, mSide === pick.side) : null;
    mdLine = `<span class="pk-chip">🤖 ${mAbbr}</span>`
      + `<span class="pk-md-txt">the model was on ${mAbbr}${pick?.side ? ' when you picked' : ''}`
      + `${mr ? ` — it ${mr === 'win' ? 'covered' : 'did not cover'}` : ''}`
      + `${locked || ar ? '' : ' — no line is posted right now, so there is no fresher read'}.</span>`;
  }
  /* 📈 The model-side twin of pkDrift. Showing the pick-time read as primary
     would otherwise let the card silently hide that the model has changed its
     mind while a game is still pickable — which is exactly the information a
     pick is still worth changing over. Side changes only: a shift in magnitude
     is not news, same as the 0.5-point floor on the number's own drift. */
  const flipped = ar && mSide && (ar.home ? 'home' : 'away') !== mSide;
  const flipLine = flipped
    ? `<div class="pk-drift">🤖 The model has since moved to ${esc(ar.label)} — you are compared against its pick-time read.</div>` : '';
  const sharp = row?.p?.sharp;
  const sharpLine = sharp
    ? `<div class="pk-sharp">💰 ${esc(sharp.abbr)} — ${sharp.handle}% of the money on ${sharp.bets}% of the bets</div>` : '';
  const agree = pick?.side && mSide ? (mSide === pick.side) : null;
  const tag = res ? `<span class="pk-res ${res}">${res === 'win' ? '✅' : res === 'loss' ? '❌' : '➖'} ${res === 'push' ? 'Push' : res === 'win' ? 'Win' : 'Loss'}</span>` : '';
  return `<div class="pk-game${key ? ' key' : ''}${res ? ` r-${res}` : ''}" data-gid="${esc(g.id)}">
    <div class="pk-top">
      <div class="pk-match">${aAbbr} @ ${hAbbr}${isTB ? ' <span class="pk-tb-tag">🌙 MNF</span>' : ''}</div>
      <div class="pk-when">${scoreLine}</div>
    </div>
    <div class="pk-sides">${side('away')}${side('home')}
      <button type="button" class="pk-star${key ? ' on' : ''}" data-key="${esc(g.id)}" aria-pressed="${key}"
        title="Key game (counts double)" aria-label="Mark as key game">${key ? '⭐' : '☆'}</button>
    </div>
    <div class="pk-md">${mdLine}</div>
    ${sharpLine}
    ${pick && agree !== null ? `<div class="pk-agree ${agree ? 'y' : 'n'}">${agree
      ? `✅ You ${res || flipped ? 'were' : 'are'} on the model's side`
      : `⚔️ You ${res || flipped ? 'went' : 'are going'} against the model`}</div>` : ''}
    ${flipLine}
    ${drift ? `<div class="pk-drift">📈 The book has moved ${drift > 0 ? '+' : ''}${drift} since you locked ${pkSpTxt(sp)} — you are graded on your number, not this one.</div>` : ''}
    <div class="pk-line">
      <label class="pk-sp">Your number
        <input type="number" step="0.5" inputmode="decimal" value="${sp == null ? '' : esc(String(sp))}"
          data-sp="${esc(g.id)}" ${locked && !pick ? 'disabled' : ''} aria-label="Home spread for this game" />
      </label>
      <span class="pk-sp-note">home-oriented — ${hAbbr} ${esc(pkSpTxt(sp))}</span>
      ${tag}
    </div>
    ${isTB ? pkTbHTML(wk, g, row) : ''}
  </div>`;
}
function pkTbHTML(wk, g, row) {
  const proj = row?.p?.projTotal;
  const actual = (gameState(g) === 'final' && g.home.score != null && g.away.score != null)
    ? Number(g.home.score) + Number(g.away.score) : null;
  const miss = actual != null && wk.tb != null ? Math.abs(actual - Number(wk.tb)) : null;
  return `<div class="pk-tb">
    <label class="pk-sp">🌙 Tiebreaker — combined score
      <input type="number" inputmode="numeric" min="0" value="${wk.tb == null ? '' : esc(String(wk.tb))}" data-tb="1" aria-label="Monday night combined score" />
    </label>
    <span class="pk-sp-note">${proj != null ? `model projects ${proj.toFixed(1)}` : 'no model total for this game'}${actual != null ? ` · actual ${actual}${miss != null ? ` · you were off by ${miss}` : ''}` : ''}</span>
  </div>`;
}
function pkFootHTML(board) {
  const live = board?.report?.splits?.ok;
  return `<div class="pk-mini pk-foot">The model read and the 💰 money split are the same ones the AI Picks tab uses — nothing here is written to the model's own record.${live ? '' : ' DraftKings splits were not reachable for this slate.'}</div>`;
}

/* 🔗 A week can arrive as a LINK — `index.html#pk=<base64url>` carrying the
   same text the paste box takes.

   Why: the owner's picks are made in the league's own app, and the honest
   answer to "can you just put them in" is that no session can write to their
   device. But reading a screenshot and handing back a LINK removes every part
   of that they were actually complaining about — no typing, no clipboard, no
   app-switching. One tap.

   ⚠️ It carries TEXT, not a parsed payload, deliberately: `pkParsePicks` stays
   the single parse path, so a link and a paste can never disagree about what a
   line means (the v177 one-implementation rule).

   🚨 It NEVER imports on its own. A URL that silently rewrote a week of picks
   would be the worst thing on this tab — the link fills the box and runs the
   preview, and the owner still taps Import. */
let pkPendingLink = null;

function pkB64ToStr(b64) {
  let t = String(b64).replace(/-/g, '+').replace(/_/g, '/');
  while (t.length % 4) t += '=';
  // ⚠️ atob is Latin-1, and the text is full of ⭐ — decode the bytes as UTF-8
  // rather than trusting the character values (the power-lab lesson, reversed).
  const bin = atob(t);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/* Read a `#pk=` hash at boot and clear it, so a reload cannot re-offer an
   import the owner already dealt with. Returns true when one was found. */
function pkReadLink() {
  let h = '';
  try { h = String(location.hash || ''); } catch (_) { return false; }
  const m = h.match(/[#&]pk=([A-Za-z0-9_\-=]+)/);
  if (!m) return false;
  let text = '';
  try { text = pkB64ToStr(m[1]); } catch (_) { text = ''; }
  try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
  if (!text.trim()) return false;
  const wk = text.match(/^\s*week\s*(\d{1,2})\b/im);
  // The link names its own week, so it SWITCHES to it rather than warning
  // about a mismatch the owner had no part in.
  pkPendingLink = { text, week: wk ? Number(wk[1]) : null };
  return true;
}

/* --- the import panel ---------------------------------------------------- */
const PK_PASTE_HELP = 'One pick a line — the team you took and the number you took it at: '
  + '<code>NE +3</code>, <code>Seahawks -3.5 ⭐</code>, <code>KC PK</code>. '
  + 'A <code>⭐</code> or <code>*</code> marks a key game, and <code>Tiebreaker 45</code> sets the Monday total. '
  + 'Leave the number off and it uses the book\'s current one instead.';

function pkImportHTML(st, wk, games) {
  if (!pkState.pasteOpen) {
    return `<div class="pk-acts"><button type="button" class="pk-btn ghost" id="pk-paste">📥 Paste my picks</button></div>`;
  }
  const pv = pkState.preview;
  return `<div class="pk-imp">
    <div class="pk-imp-head">${pkState.fromLink ? '🔗 Picks from a link' : '📥 Paste this week\'s picks'}</div>
    <div class="pk-mini">${pkState.fromLink
      ? 'These came in on the link you tapped. Nothing is saved until you tap Import — check them over first.'
      : PK_PASTE_HELP}</div>
    <textarea id="pk-paste-txt" class="pk-imp-txt" rows="6" spellcheck="false"
      placeholder="NE +3&#10;SEA -3 ⭐&#10;Tiebreaker 45">${esc(pkState.pasteText || '')}</textarea>
    <div class="pk-acts">
      <button type="button" class="pk-btn" id="pk-paste-read">Read it</button>
      <button type="button" class="pk-btn ghost" id="pk-paste-cancel">Cancel</button>
    </div>
    ${pv ? pkPreviewHTML(st, wk, pv, games) : ''}
  </div>`;
}

/* What the paste WOULD do. Every count here is a thing that could surprise
   the owner afterwards, so each one is stated before the button that does it:
   what is being overwritten, which number each row lands on, whose stars win,
   and every line that could not be read. */
function pkPreviewHTML(st, wk, pv, games) {
  if (!pv.rows.length && !pv.bad.length && pv.tb == null) {
    return `<div class="pk-mini pk-warn">Nothing in there looked like a pick. ${PK_PASTE_HELP}</div>`;
  }
  const over = pv.rows.filter((r) => wk.picks[r.g.id]?.side).length;
  const finals = pv.rows.filter((r) => gameState(r.g) === 'final').length;
  const stars = pv.rows.filter((r) => r.star);
  const capped = Math.max(0, stars.length - PK_MAX_KEYS);
  const nowKeys = (wk.keys || []).length;
  const bits = [];
  bits.push(`<span class="pk-cnt ok">${pv.rows.length} pick${pv.rows.length === 1 ? '' : 's'}</span>`);
  if (stars.length) bits.push(`<span class="pk-cnt ok">⭐ ${Math.min(stars.length, PK_MAX_KEYS)} key</span>`);
  if (pv.tb != null) bits.push(`<span class="pk-cnt ok">🌙 TB ${pv.tb}</span>`);
  if (pv.bad.length) bits.push(`<span class="pk-cnt">${pv.bad.length} unread</span>`);

  /* 🚨 THREE TONES, and the first render got this wrong: every note came out
     RED, so "the pool allows 2, so the first 2 are taken" — the app doing
     exactly its job — read as an error. Red is `--neg` and means a hazard
     (the v189 semantic-colour rule), so it is kept for the two notes that
     describe something the owner could lose: the wrong week, and picks being
     overwritten. `--wm` bronze is the app declining part of the input, and
     plain muted is information. Nothing here was assertable; only the render
     said which was which. */
  const notes = [];
  const warn = (t) => notes.push(['pk-warn', t]);
  const caut = (t) => notes.push(['pk-caut', t]);
  const info = (t) => notes.push(['', t]);
  if (pv.week != null && pv.week !== pkState.week) {
    warn(`This paste says <b>Week ${pv.week}</b> but you are looking at <b>Week ${pkState.week}</b> — it will import into Week ${pkState.week}. Switch weeks first if that is wrong.`);
  }
  if (over) warn(`<b>${over}</b> of these replace a pick you already made.`);
  if (stars.length && nowKeys) warn(`Your current ${nowKeys} key game${nowKeys === 1 ? '' : 's'} will be replaced by the ones in this paste.`);
  if (capped) caut(`The paste stars ${stars.length} games and the pool allows ${PK_MAX_KEYS}, so the first ${PK_MAX_KEYS} are taken — the ${capped === 1 ? 'other one is' : `other ${capped} are`} shown below without a ⭐.`);
  if (pv.dupes) caut(`${pv.dupes} game${pv.dupes === 1 ? ' was' : 's were'} listed twice — the last line for each wins.`);
  if (finals) info(`${finals} of these games ${finals === 1 ? 'has' : 'have'} already finished, so ${finals === 1 ? 'it grades' : 'they grade'} as soon as you import.`);

  const row = (r, i) => {
    const t = r.g[r.side];
    const abbr = esc(t.abbr || t.name);
    const own = r.sp == null ? null : (r.side === 'home' ? r.sp : -r.sp);
    const warn = [];
    if (r.sp != null && !r.signed) warn.push(`no + or − — read as ${own > 0 ? '+' : ''}${own}`);
    if (r.sp != null && Math.abs(r.sp) > 30) warn.push('that is not a football spread — check the line');
    /* 🚨 A row with NO pasted number must not render through `pkSpTxt`, which
       returns 'PK' for null — so "Patriots" with no number came out as
       "NE PK", i.e. a definite ZERO spread, when what will actually be stored
       is whatever the book is quoting. Show the book's own number instead,
       oriented to the side being picked, and say where it came from. Every
       assertion was green; only the render said this. */
    let shown;
    if (r.sp == null) {
      const info = normOdds(r.g.odds, r.g.home.name, r.g.away.name, r.g.home.abbr, r.g.away.abbr);
      const live = info?.spread != null && isFinite(Number(info.spread)) ? Number(info.spread) : null;
      const liveOwn = live == null ? null : (r.side === 'home' ? live : -live);
      shown = liveOwn == null ? '—' : pkSpTxt(liveOwn);
      warn.push(liveOwn == null
        ? 'no number given and the book has not posted one — you can type it on the card after'
        : 'no number given, so the book\'s current one is used');
    } else shown = pkSpTxt(own);
    const starOn = r.star && stars.indexOf(r) < PK_MAX_KEYS;
    return `<div class="pk-imp-row">
      <span class="pk-imp-pick">${starOn ? '⭐ ' : ''}${abbr} ${esc(shown)}</span>
      <span class="pk-imp-gm">${esc(r.g.away.abbr || r.g.away.name)} @ ${esc(r.g.home.abbr || r.g.home.name)}</span>
      ${warn.length ? `<span class="pk-imp-warn">${esc(warn.join(' · '))}</span>` : ''}
    </div>`;
  };
  return `<div class="pk-imp-pv">
    <div class="pk-cnts">${bits.join('')}</div>
    ${notes.map(([cls, n]) => `<div class="pk-mini ${cls}">${n}</div>`).join('')}
    <div class="pk-imp-rows">${pv.rows.map(row).join('')}</div>
    ${pv.bad.length ? `<div class="pk-imp-bad"><div class="pk-mini"><b>Couldn't read these lines</b> — they are left out, nothing else is affected:</div>
      ${pv.bad.map((b) => `<div class="pk-imp-row bad"><span class="pk-imp-pick">${esc(b.raw)}</span><span class="pk-imp-warn">${esc(b.why)}</span></div>`).join('')}</div>` : ''}
    ${pv.rows.length || pv.tb != null ? `<div class="pk-acts"><button type="button" class="pk-btn" id="pk-paste-go">✅ Import into Week ${pkState.week}</button></div>` : ''}
  </div>`;
}

/* Apply a parsed paste. It goes through `pkSetPick` — the one write path — so
   an imported pick carries the same `md`, `at` and `m` a tapped one does, and
   only the NUMBER is overridden afterwards, when the paste actually gave one. */
function pkApplyImport(week, wk, pv, byId) {
  let n = 0;
  for (const r of pv.rows) {
    pkSetPick(week, r.g, r.side, byId.get(r.g.id), wk);
    if (r.sp != null) wk.picks[r.g.id].sp = r.sp;   // ⚠️ already home-oriented
    n++;
  }
  const stars = pv.rows.filter((r) => r.star).slice(0, PK_MAX_KEYS).map((r) => r.g.id);
  // Stars are replaced only when the paste names any — a paste that mentions
  // no key game is not a claim that there are none.
  if (stars.length) wk.keys = stars;
  if (pv.tb != null) wk.tb = pv.tb;
  return n;
}

function pkWireWeekNav() {
  const sel = $('#pk-week');
  if (sel) sel.onchange = () => { pkState.week = Number(sel.value); pkPaint(); };
  const prev = $('#pk-prev'), next = $('#pk-next');
  if (prev) prev.onclick = () => { pkState.week = Math.max(1, (pkState.week || 1) - 1); pkPaint(); };
  if (next) next.onclick = () => { pkState.week = Math.min(PK_WEEKS, (pkState.week || 1) + 1); pkPaint(); };
}

/* Every mutation writes through one function so a pick can never be stored
   without the number it was made at, or without the model's side at the time.
   Both are what the season stats are computed from. */
function pkSetPick(week, g, side, row, wk) {
  const info = row?.info || normOdds(g.odds, g.home.name, g.away.name, g.home.abbr, g.away.abbr);
  const prev = wk.picks[g.id];
  const sp = prev?.sp != null ? Number(prev.sp) : (info?.spread != null ? Number(info.spread) : null);
  const ar = row?.atsR;
  // 🚨 The model's read AT PICK TIME, all three fields written as ONE unit and
  // never re-written afterwards. `md` alone survives a completed game (v229)
  // but only names a side; `mp`/`msp` are what let the card still say BY HOW
  // MUCH, because by then there is no number left in the feed to re-price
  // against. Storing them separately would let a side snapshotted on Wednesday
  // end up carrying Sunday's numbers, which is the one way this could lie.
  //
  // ⚠️ Two numbers, not five. Everything else in an atsRead — the side, the
  // edge, that side's own spread, the ticket label — DERIVES from the
  // projected margin and the number the model priced it against, so
  // pkStoredRead rebuilds them through the same arithmetic atsRead uses
  // rather than keeping a second copy that can drift (the v177 rule).
  // `mq` is the exception: it also depends on the v178 saturation guard,
  // which reads `marginSat` off a prediction we cannot recover later.
  const model = prev?.md !== undefined && prev?.md !== null
    ? { md: prev.md, ...(prev.mp != null ? { mp: prev.mp, msp: prev.msp, mq: prev.mq } : {}) }
    : (ar
        ? { md: ar.home ? 'home' : 'away',
            ...(Number.isFinite(ar.proj) && Number.isFinite(ar.homeSpread)
              ? { mp: ar.proj, msp: ar.homeSpread, mq: ar.qualifies ? 1 : 0 } : {}) }
        : { md: null });
  wk.picks[g.id] = {
    side, sp, ...model,
    at: prev?.at || Date.now(),
    m: `${g.away.abbr || g.away.name} @ ${g.home.abbr || g.home.name}`,
  };
}

function pkWireWeek(st, week, games, byId, tbg) {
  const host = $('#pickem-body');
  if (!host) return;
  const wk = pkWeek(st, week);
  const gameById = new Map(games.map((g) => [g.id, g]));
  const repaint = () => { pkSave(st); pkPaint(); };

  host.addEventListener('click', (e) => {
    const sideBtn = e.target.closest('button[data-pick]');
    if (sideBtn) {
      const g = gameById.get(sideBtn.dataset.gid);
      if (!g) return;
      const want = sideBtn.dataset.pick;
      // Tapping the side you already picked clears it, which is the only way
      // to un-pick a game without a separate control.
      if (wk.picks[g.id]?.side === want) {
        delete wk.picks[g.id];
        wk.keys = (wk.keys || []).filter((k) => k !== g.id);
      } else pkSetPick(week, g, want, byId.get(g.id), wk);
      return repaint();
    }
    const star = e.target.closest('button[data-key]');
    if (star) {
      const id = star.dataset.key;
      const keys = wk.keys || (wk.keys = []);
      if (keys.includes(id)) wk.keys = keys.filter((k) => k !== id);
      else if (keys.length >= PK_MAX_KEYS) {
        // 🚨 The cap is the league's rule, so it is enforced rather than
        // warned about — but silently refusing a tap reads as a broken
        // button, so it says which star to drop first.
        star.classList.add('shake');
        const note = $('#pk-keynote');
        if (note) note.remove();
        star.closest('.pk-game')?.insertAdjacentHTML('beforeend',
          `<div class="pk-mini pk-warn" id="pk-keynote">You already have ${PK_MAX_KEYS} key games this week — tap one of those ⭐ off first.</div>`);
        setTimeout(() => star.classList.remove('shake'), 400);
        return;
      } else {
        keys.push(id);
        // A key game must be a game you actually picked, or it can score
        // nothing — so starring an unpicked game takes the model's side if
        // there is one, and otherwise just waits for a pick.
        if (!wk.picks[id]) {
          const g = gameById.get(id), r = byId.get(id);
          if (g && r?.atsR) pkSetPick(week, g, r.atsR.home ? 'home' : 'away', r, wk);
        }
      }
      return repaint();
    }
    if (e.target.id === 'pk-fill') {
      let n = 0;
      for (const g of games) {
        const r = byId.get(g.id);
        if (!r?.atsR || wk.picks[g.id] || gameState(g) !== 'scheduled') continue;
        pkSetPick(week, g, r.atsR.home ? 'home' : 'away', r, wk);
        n++;
      }
      // The two key games go to the model's biggest edges among what it just
      // filled — that is the only defensible automatic choice, and the owner
      // can move the stars afterwards.
      if ((wk.keys || []).length < PK_MAX_KEYS) {
        const ranked = games.map((g) => byId.get(g.id)).filter((r) => r?.atsR?.qualifies && wk.picks[r.g.id])
          .sort((a, b) => Math.abs(b.atsR.edge) - Math.abs(a.atsR.edge));
        for (const r of ranked) {
          if ((wk.keys || []).length >= PK_MAX_KEYS) break;
          if (!wk.keys.includes(r.g.id)) wk.keys.push(r.g.id);
        }
      }
      if (!n && !(wk.keys || []).length) return;
      return repaint();
    }
    if (e.target.id === 'pk-clear') {
      st.weeks[String(week)] = { picks: {}, keys: [], tb: null };
      return repaint();
    }
    if (e.target.id === 'pk-paste') { pkState.pasteOpen = true; pkState.preview = null; pkState.fromLink = false; return pkPaint(); }
    if (e.target.id === 'pk-paste-cancel') {
      pkState.pasteOpen = false; pkState.pasteText = ''; pkState.preview = null; pkState.fromLink = false; return pkPaint();
    }
    if (e.target.id === 'pk-paste-read') {
      // Read whatever is in the box right now — the `input` handler keeps
      // pkState in step, but a paste that never fired one (autofill, a native
      // paste on some builds) would otherwise preview as empty.
      const ta = $('#pk-paste-txt');
      if (ta) pkState.pasteText = ta.value;
      pkState.preview = pkParsePicks(pkState.pasteText, games);
      return pkPaint();
    }
    if (e.target.id === 'pk-paste-go') {
      if (!pkState.preview) return;
      pkApplyImport(week, wk, pkState.preview, byId);
      pkState.pasteOpen = false; pkState.pasteText = ''; pkState.preview = null; pkState.fromLink = false;
      return repaint();
    }
  });

  // Keep the typed text in state so a repaint can never eat it.
  host.addEventListener('input', (e) => {
    if (e.target.id === 'pk-paste-txt') pkState.pasteText = e.target.value;
  });

  host.addEventListener('change', (e) => {
    const spIn = e.target.closest('input[data-sp]');
    if (spIn) {
      const id = spIn.dataset.sp, g = gameById.get(id);
      const v = spIn.value.trim();
      if (!wk.picks[id] && g) {
        // Setting a number before picking a side is legitimate — the league
        // locks spreads days before picks are due.
        wk.picks[id] = { side: null, sp: null, md: byId.get(id)?.atsR ? (byId.get(id).atsR.home ? 'home' : 'away') : null,
          at: Date.now(), m: `${g.away.abbr || g.away.name} @ ${g.home.abbr || g.home.name}` };
      }
      if (wk.picks[id]) wk.picks[id].sp = v === '' ? null : Number(v);
      return repaint();
    }
    const tbIn = e.target.closest('input[data-tb]');
    if (tbIn) {
      const v = tbIn.value.trim();
      wk.tb = v === '' ? null : Number(v);
      return repaint();
    }
  });
}

/* --- Season -------------------------------------------------------------- */
async function pkPaintSeason(st, tok) {
  const host = $('#pickem-body');
  const cur = await pkCurrentWeek();
  const weeks = Object.keys(st.weeks).map(Number).filter((n) => n >= 1 && n <= PK_WEEKS).sort((a, b) => a - b);
  if (!weeks.length) {
    host.innerHTML = `<div class="ai-note">No picks saved yet. Open <b>📋 This Week</b>, tap a side on each game and star your two key games — the record starts building the moment those games go final.</div>`;
    return;
  }
  // Every week with picks needs its slate to grade against. They are fetched
  // in parallel and each is independently allowed to fail, so one bad week
  // cannot empty the season.
  const slates = await Promise.all(weeks.map((w) =>
    pkSlate(w === cur ? null : w).then((s) => s.games).catch(() => null)));
  if (tok !== pkState.tok) return;
  const rows = [];
  const tot = { w: 0, l: 0, p: 0, kw: 0, kl: 0, kp: 0, pts: 0, made: 0, graded: 0,
                withModel: { w: 0, l: 0 }, vsModel: { w: 0, l: 0 }, tbMiss: [], failed: 0 };
  weeks.forEach((w, i) => {
    const games = slates[i];
    if (!games) { tot.failed++; rows.push({ w, failed: true }); return; }
    const sc = pkScoreWeek(st.cfg, st.weeks[String(w)], games);
    rows.push({ w, sc, n: games.length });
    tot.w += sc.w; tot.l += sc.l; tot.p += sc.p;
    tot.kw += sc.kw; tot.kl += sc.kl; tot.kp += sc.kp;
    tot.pts += sc.pts; tot.made += sc.made; tot.graded += sc.graded;
    tot.withModel.w += sc.withModel.w; tot.withModel.l += sc.withModel.l;
    tot.vsModel.w += sc.vsModel.w; tot.vsModel.l += sc.vsModel.l;
    if (sc.tbMiss != null) tot.tbMiss.push(sc.tbMiss);
  });
  if (tok !== pkState.tok) return;
  host.innerHTML = pkSeasonHTML(st, tot, rows, cur);
  const jump = $('#pickem-body');
  jump?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-gow]');
    if (b) { pkState.week = Number(b.dataset.gow); pkState.sub = 'week'; pkPaint(); }
  });
}

// A record under this many graded picks is noise dressed as precision — the
// same THIN_N bar the model's own record card uses, for the same reason.
const pkPct = (w, l) => (w + l >= THIN_N ? ` (${Math.round((w / (w + l)) * 100)}%)` : (w + l ? ' — thin' : ''));

function pkSeasonHTML(st, tot, rows, cur) {
  const tiles = [
    ['Points', String(tot.pts), `${st.cfg.win}/game · ⭐ ${st.cfg.key}`],
    ['ATS', `${tot.w}-${tot.l}${tot.p ? `-${tot.p}` : ''}`, `${tot.graded} graded${pkPct(tot.w, tot.l)}`],
    ['Key games', `${tot.kw}-${tot.kl}${tot.kp ? `-${tot.kp}` : ''}`, `worth ${st.cfg.key}× — ${tot.kw * (Number(st.cfg.key) || 0)} pts`],
    ['Weeks', String(rows.filter((r) => !r.failed).length), `${tot.made} picks made`],
    ['Tiebreaker', tot.tbMiss.length ? `±${(tot.tbMiss.reduce((a, b) => a + b, 0) / tot.tbMiss.length).toFixed(1)}` : '—',
      tot.tbMiss.length ? `avg miss over ${tot.tbMiss.length}` : 'none graded yet'],
    ['Best week', (() => {
      const best = rows.filter((r) => r.sc?.graded).sort((a, b) => b.sc.pts - a.sc.pts)[0];
      return best ? `${best.sc.pts} pts` : '—';
    })(), (() => {
      const best = rows.filter((r) => r.sc?.graded).sort((a, b) => b.sc.pts - a.sc.pts)[0];
      return best ? `Week ${best.w}` : 'nothing graded yet';
    })()],
  ];
  const wm = tot.withModel, vm = tot.vsModel;
  const n = wm.w + wm.l + vm.w + vm.l;
  let xref;
  if (!n) {
    xref = `<p class="pk-mini">Once your picks start grading, this is where you'll see whether siding with the model helped. Nothing has graded yet.</p>`;
  } else {
    const wp = wm.w + wm.l, vp = vm.w + vm.l;
    const rate = (o) => (o.w + o.l ? (o.w / (o.w + o.l)) * 100 : null);
    const rw = rate(wm), rv = rate(vm);
    const thin = wp < THIN_N || vp < THIN_N;
    let verdict;
    if (thin) verdict = `Too thin to read yet — ${THIN_N} graded picks on each side is the bar before a gap here means anything.`;
    else if (rw == null || rv == null) verdict = 'Only one of the two has a sample so far.';
    else {
      const d = rw - rv;
      verdict = Math.abs(d) < 5
        ? 'No real gap so far — following the model and fighting it are producing about the same result.'
        : d > 0
          ? `Siding with the model is running ${d.toFixed(0)} points better. On the current sample, its side is the one paying.`
          : `You are running ${Math.abs(d).toFixed(0)} points better on the games you FOUGHT the model. Worth knowing before you lean on it.`;
    }
    xref = `<div class="pk-xrow"><span class="pk-xlab">✅ With the model</span><span class="pk-xv">${wm.w}-${wm.l}${pkPct(wm.w, wm.l)}</span></div>
      <div class="pk-xrow"><span class="pk-xlab">⚔️ Against it</span><span class="pk-xv">${vm.w}-${vm.l}${pkPct(vm.w, vm.l)}</span></div>
      <p class="pk-mini">${esc(verdict)}</p>`;
  }
  const table = rows.map((r) => {
    if (r.failed) return `<div class="pk-wrow"><span class="pk-w">Week ${r.w}</span><span class="pk-wv muted">slate unavailable</span></div>`;
    const s = r.sc;
    return `<div class="pk-wrow"><button type="button" class="pk-w" data-gow="${r.w}">Week ${r.w}${r.w === cur ? ' •' : ''}</button>
      <span class="pk-wv">${s.graded ? `${s.w}-${s.l}${s.p ? `-${s.p}` : ''}` : `${s.made} picked`}${s.kw + s.kl ? ` · ⭐ ${s.kw}-${s.kl}` : ''}</span>
      <span class="pk-wp">${s.graded ? `${s.pts} pt${s.pts === 1 ? '' : 's'}` : '—'}</span>
      <span class="pk-wt">${s.tbMiss != null ? `TB ±${s.tbMiss}` : ''}</span></div>`;
  }).join('');
  return `<div class="pk-tiles">${tiles.map(([l, v, s]) =>
      `<div class="pk-tile"><div class="pk-tv">${esc(v)}</div><div class="pk-tl">${esc(l)}</div><div class="pk-ts">${esc(s)}</div></div>`).join('')}</div>
    <h2 class="section-title">🤖 You vs the model</h2>
    <div class="brd-card">${xref}</div>
    <h2 class="section-title">📅 Week by week</h2>
    <div class="brd-card pk-wtab">${table}</div>
    ${tot.failed ? `<p class="pk-mini">${tot.failed} week${tot.failed === 1 ? '' : 's'} could not be graded because its slate didn't load — those are missing from the totals above, not lost.</p>` : ''}`;
}

/* --- Setup --------------------------------------------------------------- */
function pkSetupHTML(st) {
  const c = st.cfg;
  const num = (k, label, note) =>
    `<label class="pk-cfg"><span class="pk-cfg-l">${esc(label)}</span>
      <input type="number" step="0.5" value="${esc(String(c[k]))}" data-cfg="${k}" />
      <span class="pk-cfg-n">${esc(note)}</span></label>`;
  const weeks = Object.keys(st.weeks).filter((w) => Object.keys(st.weeks[w].picks || {}).length).length;
  return `<div class="brd-card">
    <h3 class="pk-h3">Scoring</h3>
    <p class="pk-mini">Defaults match the rules you described — one point a game, key games double. Change them here if your pool's fine print differs; every stat on the Season tab recomputes from these, including weeks already graded.</p>
    ${num('win', 'Points for a correct pick', 'the standard game')}
    ${num('key', 'Points for a correct ⭐ key game', 'the double')}
    ${num('push', 'Points for a push', 'a game landing exactly on the number')}
    ${num('keyMiss', 'Points for a missed key game', 'negative if your pool penalises them')}
    <h3 class="pk-h3">Your data</h3>
    <p class="pk-mini">${weeks ? `${weeks} week${weeks === 1 ? '' : 's'} of picks saved on this device for the ${esc(st.season)} season.` : 'No picks saved yet.'} Picks live in this browser only — they never leave the device, so the phone and the home-screen app keep separate copies.</p>
    <p><button type="button" class="pk-btn" id="pk-export">📋 Copy my pick data</button>
      <button type="button" class="pk-btn ghost" id="pk-wipe">🗑️ Delete this season</button></p>
    <div id="pk-exp"></div>
    <h3 class="pk-h3">Restore</h3>
    <p class="pk-mini">Paste a copy made with the button above. That is how a season moves between Safari and the home-screen app, which keep <b>separate</b> storage — it is the same data, not a merge, so what you paste replaces this device's season outright.</p>
    <textarea id="pk-imp-json" class="pk-imp-txt" rows="3" spellcheck="false" placeholder='{"season":"2026","cfg":{…},"weeks":{…}}'></textarea>
    <p><button type="button" class="pk-btn ghost" id="pk-restore">♻️ Restore from that</button></p>
    <div id="pk-rest-note"></div>
  </div>`;
}
function pkWireSetup() {
  const host = $('#pickem-body');
  if (!host) return;
  host.addEventListener('change', (e) => {
    const inp = e.target.closest('input[data-cfg]');
    if (!inp) return;
    const st = pkLoad();
    const v = Number(inp.value);
    st.cfg[inp.dataset.cfg] = isFinite(v) ? v : PK_CFG_DEFAULT[inp.dataset.cfg];
    pkSave(st);
  });
  host.addEventListener('click', (e) => {
    if (e.target.id === 'pk-export') {
      const st = pkLoad();
      const txt = JSON.stringify({ season: st.season, cfg: st.cfg, weeks: st.weeks });
      const done = () => { e.target.textContent = '✅ Copied'; setTimeout(() => { e.target.textContent = '📋 Copy my pick data'; }, 2000); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).then(done).catch(() => pkExpFallback(txt));
      else pkExpFallback(txt);
    }
    /* ♻️ Restore. It replaces the season rather than merging: two devices
       that have both been picked on have no reconcilable truth, and a silent
       merge would invent one. The count is reported BEFORE it is written, and
       a payload that does not parse changes nothing at all. */
    if (e.target.id === 'pk-restore') {
      const ta = $('#pk-imp-json'), note = $('#pk-rest-note');
      const say = (cls, msg) => { if (note) note.innerHTML = `<div class="pk-mini ${cls}">${msg}</div>`; };
      let inc = null;
      try { inc = JSON.parse((ta?.value || '').trim()); } catch { inc = null; }
      if (!inc || typeof inc !== 'object' || !inc.weeks || typeof inc.weeks !== 'object') {
        return say('pk-warn', 'That is not a pick-data copy — use 📋 Copy my pick data on the other device and paste the whole thing.');
      }
      const wkCount = Object.keys(inc.weeks).filter((w) => Object.keys(inc.weeks[w]?.picks || {}).length).length;
      const picks = Object.values(inc.weeks).reduce((n, w) => n + Object.keys(w?.picks || {}).length, 0);
      if (e.target.dataset.armed !== '1') {
        e.target.dataset.armed = '1';
        e.target.textContent = '♻️ Tap again to replace this season';
        const season = inc.season ? esc(String(inc.season)) : 'unknown season';
        return say('pk-warn', `That copy holds <b>${picks}</b> pick${picks === 1 ? '' : 's'} across <b>${wkCount}</b> week${wkCount === 1 ? '' : 's'} (${season}). Importing replaces every pick saved on this device for ${esc(pkLoad().season)}.`);
      }
      const st = pkLoad();
      st.weeks = inc.weeks;
      if (inc.cfg && typeof inc.cfg === 'object') st.cfg = { ...PK_CFG_DEFAULT, ...inc.cfg };
      pkSave(st);
      pkState.week = null;                 // re-enter on the current week
      return pkPaint();
    }
    if (e.target.id === 'pk-wipe') {
      if (e.target.dataset.armed) {
        const st = pkLoad();
        delete st.all[st.season];
        try { localStorage.setItem(PK_KEY, JSON.stringify(st.all)); } catch {}
        pkPaint();
      } else {
        e.target.dataset.armed = '1';
        e.target.textContent = '⚠️ Tap again to delete every pick';
      }
    }
  });
}
function pkExpFallback(txt) {
  const box = $('#pk-exp');
  if (!box) return;
  box.innerHTML = '<textarea class="pk-exp" readonly rows="4"></textarea>';
  const ta = box.querySelector('textarea');
  ta.value = txt; ta.select();
}

const renderers = { 'matchup-lab': () => globalThis.SportsHubEvidence.mountLab(document.getElementById('matchup-lab-content')), home: renderHome, pulse: renderPulse, research: () => globalThis.SportsHubDesk.renderResearch(), watchlist: () => globalThis.SportsHubDesk.renderWatchlist(), explore: () => globalThis.SportsHubDesk.renderExplore(), leagues: () => {}, nba: () => globalThis.SportsHubNBAPage.render(), cbb: () => globalThis.SportsHubCBBPage.render(), eagles: renderEagles, nfl: renderNFL, cfb: renderCFB, redsox: renderRedSox, predictions: renderPredictions, fantasy: renderFantasy, pickem: renderPickem, labs: () => {}, about: renderAbout };

/* Per-tab ENTRY hooks (v216).
   🚨 A RENDERER IS NOT AN ENTRY SIGNAL, and assuming it was is what broke the
   v215 landing. `renderers[currentTab]()` is called from two places: showTab,
   which really is an entry, and the v210 stale-while-revalidate repaint, which
   fires a few SECONDS after a saved copy is shown. So AI Picks' "open on
   Overview" reset — which v215 put inside renderPredictions — ran again on
   that repaint and yanked the owner out of whatever league they had just
   tapped. Anything that must happen only when the user OPENS a tab goes here
   instead. */
const TAB_ENTER = {
  // 🌐 The tab's home is the cumulative Overview. A chip tap goes through
  // setAiSport → paintAiView and never comes through here, so a league chosen
  // mid-visit sticks for as long as you stay on the tab; leaving and coming
  // back is what returns you home. `aiSub` deliberately does NOT reset —
  // which LEAGUE resets, which QUESTION you were asking persists.
  predictions() { state.aiSport = 'all'; state.aiDate = null; },
  // 🎯 The pool opens on the CURRENT week, every time — the same reasoning as
  // AI Picks' Overview landing. A look-back week is a deliberate choice made
  // with the picker, and it should not still be showing days later; the week
  // you have picks to make is the one you opened the tab for. Which SUB-VIEW
  // you were reading persists, for the v215 reason: which week resets, which
  // question you were asking does not.
  pickem() { pkState.week = pkState.curWeek; },
};
let currentTab = 'home';
function showTab(name, options = {}) {
  if (!renderers[name]) return;
  currentTab = name;
  if (TAB_ENTER[name]) TAB_ENTER[name]();
  if (name === 'predictions') {
    if (options.aiSport) state.aiSport = options.aiSport;
    if (options.aiSub) state.aiSub = options.aiSub;
  }
  if(['nfl','cfb','nba'].includes(name))setSportView(name,options.sportView || 'games',false);
  globalThis.SportsHubDesk?.onTab(name,options);
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === name));
  document.querySelectorAll('#tabs button').forEach((b) => {
    const on = b.dataset.tab === name;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  return Promise.resolve(renderers[name]())
    .then(() => { injectJumpNav(name); applySections(name); paintStaleNote(); if(currentTab===name)globalThis.SportsHubDesk?.focusSection(); if(name==='matchup-lab'&&currentTab===name)document.querySelector('#matchup-lab h1')?.focus({preventScroll:true}); })
    .catch((e) => console.error(e));
}

/* ---------------------------------------------------------------- v210 ----
   The saved copy paints first; this is what replaces it. A tab that showed
   stale data repaints ONCE when the real payload lands, debounced so a burst
   of endpoints answering together costs one render rather than six.

   ⚠️ Gated on `staleServed` having actually been used, so an ordinary cold
   load — where nothing was served from disk — never triggers a second render
   of a view the user is already reading. */
let freshTimer = null, sawStale = false;
window.addEventListener('sportshub:fresh', (e) => {
  /* v312: a fresh BACKEND payload always counts. Since v220, staleServed (and
     so sawStale) only tracks ESPN feeds, so when the only stale copies were
     fantasy ones this handler returned early and the Fantasy tab stayed on a
     week-old saved league (record 0-3 after week 4) with free agents missing. */
  const u = (e && e.detail && e.detail.url) || '';
  const football = u.includes('/api/fantasy/football/');
  // Football publishes a complete network snapshot itself; a single raw
  // endpoint must never invalidate it or trigger another whole-league pull.
  if(football) return;
  const nflSlate = u === `${SITE}/${LEAGUES.nfl.espnPath}/scoreboard`;
  if(nflSlate && e.detail.data) {
    fanState.nflSlate={json:e.detail.data,games:(e.detail.data.events || []).map(normEvent)};
    if(currentTab==='fantasy' && fanState.footballView!=='prep') paintFootballView();
  }
  const fan = u.includes('/api/fantasy/');
  if (!sawStale && !fan) return;
  /* 🚨 A repaint alone is NOT enough for a view that copies the payload into
     its own state. Fantasy derives `fanState.league[sport]` from the roster
     call and then guards on `fanState.synced[sport]`, so re-running the
     renderer just re-drew the stale-derived state and the fresh data sat
     unused in the cache. Clearing the guard makes the next render re-sync —
     off the MEMORY cache, which now holds the fresh copy, so it costs no
     network. Anything else that caches derived state needs the same
     treatment; the raw-payload cache cannot see it. */
  if (u.includes('/api/fantasy/')) { try { fanState.synced = {}; } catch (_) {} }
  clearTimeout(freshTimer);
  freshTimer = setTimeout(() => {
    sawStale = staleServed.size > 0;
    const t = currentTab;
    Promise.resolve(renderers[t] && renderers[t]())
      .then(() => { injectJumpNav(t); applySections(t); paintStaleNote(); })
      .catch(() => {});
  }, 400);
});

/* A view built on a saved copy has to SAY so — the whole point of this cache
   is that it survives a dead network, and a slate that reads as current while
   offline is the v202/v203 lie in a new place. One line under the masthead,
   removed the moment the fresh data lands. */
let noteFrom = 0, noteTimer = null;
function paintStaleNote() {
  const host = $('#stale-note');
  if (!host) return;
  clearTimeout(noteTimer);
  const at = staleSince();
  if (!at) { host.hidden = true; host.textContent = ''; noteFrom = 0; return; }
  sawStale = true;
  // Only claim a refresh is running while one actually is — and only call it
  // offline when the network itself says so (see `netDead`).
  const dead = staleFailed.size > 0 && netDead();
  const waiting = [...staleServed.keys()].some((u) => !staleFailed.has(u));
  // Today marks every saved game itself. On a good signal the new scores are in
  // before anyone has read this line, and one that comes and goes moves the page
  // under a thumb. So there it waits a few seconds.
  noteFrom = noteFrom || Date.now();
  const wait = currentTab === 'home' && host.hidden && waiting && !dead ? noteFrom + 4000 - Date.now() : 0;
  if (wait > 0) { noteTimer = setTimeout(paintStaleNote, wait); return; }
  host.hidden = false;
  host.textContent = dead
    ? `💾 Offline — showing your last saved copy (${timeAgo(at)}).`
    : waiting ? `💾 Showing your last saved copy (${timeAgo(at)}) — refreshing…`
    : `💾 Part of this is still your last saved copy (${timeAgo(at)}).`;
}
window.addEventListener('sportshub:stalefail', () => {
  paintStaleNote();
  // Re-evaluate the badge: setMode ran once at first paint, before we knew a
  // refresh was going to fail, so it may still be claiming LIVE.
  if (state.liveOK) setMode(true);
});
// Horizontal rails (tabs, the live slate, the league filters) scroll sideways.
// A phone swipes them; a mouse has no sideways gesture and the scrollbars are
// hidden, so on a desktop a plain wheel over one of these does nothing and the
// content past the edge is unreachable. Translate vertical wheel to horizontal
// there — only while the rail actually overflows, and only when the wheel is
// predominantly vertical, so a trackpad's real horizontal swipe still works
// normally and the page keeps scrolling when the rail has nothing hidden.
function wheelScrollsSideways(sel) {
  document.querySelectorAll(sel).forEach((rail) => {
    if (rail.dataset.wheelWired) return;
    rail.dataset.wheelWired = '1';
    rail.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;      // already horizontal
      if (rail.scrollWidth <= rail.clientWidth + 1) return;       // nothing hidden
      const before = rail.scrollLeft;
      rail.scrollLeft += e.deltaY;
      // Only claim the gesture if it actually moved — at either end the page
      // should go on scrolling rather than the wheel dying over the rail.
      if (rail.scrollLeft !== before) e.preventDefault();
    }, { passive: false });
  });
}
wheelScrollsSideways('.tabs');

// The tab buttons wrap an icon and a label span (v163), so a tap lands on the
// span, not the button — resolve to the button before reading its dataset.
$('#tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tab]');
  if (btn) { showTab(btn.dataset.tab); window.scrollTo({top:0,behavior:'instant'}); }
});

// default the sport selectors to whatever's in season right now
// 🌐 The tab's home is the cumulative Overview (v215); renderPredictions
// re-asserts it on every entry.
state.aiSport = 'all';
// v213: which sub-tab AI Picks opens on. Board, always — the tab is opened to
// see today's plays; the record is one tap away, not the landing.
state.aiSub = 'board';
state.aiBoard = null;

const verEl = $('#app-version');
if (verEl) verEl.textContent = APP_VERSION;
// v311: the sidebar badge is hidden on phones, so Today carries the version too.
const homeVerEl = $('#home-version');
if (homeVerEl) homeVerEl.textContent = APP_VERSION;

/* --- one ground, no theme switch (v219) -------------------------------------
   The owner: "Remove dark mode completely it's a waste of time I never use
   it." So there is no palette machinery here any more — no PALETTES, no
   PALETTE_MIGRATE, no applyPalette/applyTheme, no masthead toggle and no
   OS-preference listener. `data-palette="champagne"` and `data-theme="light"`
   are written straight onto <html> in index.html, which is also why the
   before-first-paint inline script is gone: nothing is decided at runtime, so
   there is nothing to decide early.

   ⚠️ `theme-color` moved to the markup WITH IT. applyPalette used to overwrite
   the meta with the palette's own ground, so leaving the tag at its old
   #004c54 would have quietly changed the iOS status bar from cream to Eagles
   green. It carries #f3f1ec now.

   ⚠️ `sportshub:palette` and `sportshub:theme` are DEAD KEYS — nothing reads
   them, so a device that saved 'onyx' cannot resurrect a palette whose tokens
   no longer exist. Left on devices, harmless, like `sportshub:sharp`.

   ⚠️ What was deliberately NOT done: styles.css still SELECTS on
   `:root[data-palette]` and `:root[data-theme="light"]` in ~660 rules. Those
   are now constants that are always true, and stripping them would be a
   mechanical rewrite of a stylesheet whose layer order and specificity this
   file documents as load-bearing (layers 3-9 win only because they come last;
   see the v187/v189 specificity trap). That is a large risk for zero visible
   change. The dark GROUND is gone — the Onyx token block is deleted and
   nothing can set the attribute — which is what "remove dark mode" means. */

// v334: the SCORES toggle (paintRailToggle, sportshub:railhidden) went with
// the score rail; the header button now opens the ticker filter (ticker.js).

// v192: the 💰 masthead toggle is GONE. It hid the sharp-money read app-wide,
// but it was an unlabelled emoji competing with two text buttons, and because
// it only ever REMOVED content there was no feedback that it was on — the app
// just looked normal. The owner asked what it was for, which was the answer.
// The sharp read now always shows, as it did before v187. Nothing about what
// is fetched, recorded or graded ever depended on it.

// Labs: launch the fantasy mock draft (in the About → Labs card).
$('#labs-mock-start')?.addEventListener('click', () => {
  fanState.mock = { setup: true, teams: 12, slot: 10, rounds: 15, keepers: MOCK_KEEPERS.map((k) => ({ ...k })) };
  renderMockDraft();
  $('#labs-mock')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

$('#bb-go')?.addEventListener('click', () => {
  state.aiSub = 'board';             // Overview is renderPredictions' own landing
  showTab('predictions');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// back-to-top button
const toTop = $('#to-top');
if (toTop) {
  const onScroll = () => toTop.classList.toggle('show', window.scrollY > 300);
  window.addEventListener('scroll', onScroll, { passive: true });
  toTop.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  onScroll();
}

/* 🔗 A `#pk=` link opens straight onto Pick'em, on the week the link names.
   Read BEFORE the first showTab so the hash is gone by the time anything
   paints — and so a reload cannot re-offer an import already dealt with. */
globalThis.SportsHubMatchupContext?.configure({fetchJSON:url=>fetchLive(url,60000),normalizeOdds:normOdds,eventRows:(sport,id)=>globalThis.SportsHubCloudAI.eventRows(sport,id)});
globalThis.SportsHubDesk.init();
if (pkReadLink()) {
  if (pkPendingLink?.week) pkState.week = pkPendingLink.week;
  showTab('pickem');
} else if (!globalThis.SportsHubDesk.restoreRoute()) showTab('home',{replace:true});

// The live rail is chrome, not a tab — it starts here and refreshes itself on
// a timer (paused while the page is hidden) so it stays current no matter
// which tab you're on.
globalThis.SportsHubTicker?.init({ fetchJSON, SITE, LEAGUES, openGameDetail, gameState, isFav,
  when: railWhen, sports: () => sortedSports({ teamOnly: true }) });
startLiveRail();

// Drop NFL preseason results (see the note on clearNflPreseason). Runs before
// grading so a stale preseason pending pick can't be graded into the record on
// the way past. Last season's NFL games are kept.
clearNflPreseason();

// A bumped disk-cache namespace leaves its predecessor's entries stranded but
// still charged against the origin quota.
dcPurgeLegacy();

// NFL + CFB start each launch with just the week's slate open (see
// SEC_RESET_ON_LOAD). Must run before any tab renders.
resetTabSections();

// fold any finished picks from earlier days into the running model record
gradePending();

// Pull the durable Supabase record in the background. The cached cloud copy
// paints immediately; a successful refresh updates Results/Calibration without
// blocking the rest of the app or making capture depend on this page being open.
globalThis.SportsHubCloudAI?.sync?.().then(() => {
  if (currentTab === 'predictions') paintAiView().catch(() => {});
}).catch((e) => { console.warn('[cloud-ai] read failed; using cached/device history', e); window.dispatchEvent(new CustomEvent('sportshub:cloud-error')); });

// 🚨 v200 — start the betting backend waking NOW, not when something first
// needs it. Render's free tier sleeps after ~15 min idle and takes 30-60s to
// come back, and the day's slate gets logged within a few seconds of launch —
// so the recorder was always asking a container that hadn't finished booting.
// Kicking it here means the cold start runs in parallel with the app's own
// load and the recorder's wait (SHARP_WAIT.record) is mostly already spent by
// the time it starts. Fire-and-forget: it blocks nothing and paints nothing.
wakeBettingFeeds();

// 🚨 v207 — and the fantasy half of the same backend, for the same reason.
// The Fantasy tab used to start its whole load — health check, roster,
// matchup, standings, free agents, opponent, season — only once it was
// tapped, so every one of those waits happened while the owner was staring
// at the tab. Now they overlap with the app's own load. Fire-and-forget.
warmFantasy();

// Auto-update: register the service worker so new releases load on their own
// (including the home-screen app) — no manual cache-busting. See sw.js.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      const check = () => reg.update().catch(() => {}); // no signal is not an error
      check();
      setInterval(check, 30 * 60 * 1000); // re-check every 30 min
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    }).catch(() => {});
  });
}

// v339: a situation's tables are built the first time it is opened (toggle does not bubble → capture).
document.addEventListener('toggle',e=>{
 const d=e.target;if(!d.matches?.('details.bs-situation')||!d.open)return;
 const body=d.querySelector('[data-situation-body]');if(!body||body.dataset.filled)return;
 body.dataset.filled='1';body.innerHTML=globalThis.SportsHubSignalsUI.situationBodyHTML(d.dataset.situationId);
},true);
// Situation search is local: keep the currently loaded evidence and open matching categories.
// v350: plus sort + minimum-games filter. Rows are MOVED (not rebuilt) between their category list and a
// flat sorted list, so opened situations keep their built bodies. Choice remembered per device.
const SIT_SORT_KEY='sportshub:sit-sort:v1';
function applySituationView(host){
 if(!host)return;
 const q=(host.querySelector('[data-bs-situation-search]')?.value||'').trim().toLowerCase();
 const sortSel=host.querySelector('[data-bs-situation-sort]'),minSel=host.querySelector('[data-bs-situation-min]');
 const sort=sortSel?.value||'category',min=Number(minSel?.value||0);
 try{localStorage.setItem(SIT_SORT_KEY,JSON.stringify({sort,min}));}catch(_){}
 const flat=host.querySelector('[data-situation-flat]'),rows=[...host.querySelectorAll('details.bs-situation')];
 rows.forEach(r=>{if(!r.dataset.home)r.dataset.home=r.closest('[data-situation-category]')?.dataset.situationCategory??'';});
 const show=r=>r.dataset.situationSearch.includes(q)&&Number(r.dataset.sortGames||0)>=min;
 if(sort==='category'){
  flat.hidden=true;
  rows.forEach(r=>{const list=host.querySelector(`[data-situation-category="${r.dataset.home}"] .bs-situation-list`);if(list&&r.parentElement!==list)list.appendChild(r);});
  host.querySelectorAll('[data-situation-category]').forEach(group=>{
   const list=group.querySelector('.bs-situation-list');
   [...list.children].sort((a,b)=>rows.indexOf(a)-rows.indexOf(b)).forEach(r=>list.appendChild(r));
   let count=0;list.querySelectorAll('details.bs-situation').forEach(r=>{r.hidden=!show(r);if(!r.hidden)count++;});
   group.hidden=count===0;if(q&&count)group.open=true;
  });
 } else {
  const key={'ats-roi':'sortAtsRoi','ats-roi-low':'sortAtsRoi','ats-win':'sortAtsWin','ml-win':'sortMlWin','ou-win':'sortOuWin','games':'sortGames'}[sort];
  const val=r=>{const v=r.dataset[key];return v===''||v==null?null:Number(v);};
  const sorted=rows.slice().sort((a,b)=>{
   if(sort==='name')return a.dataset.sortName.localeCompare(b.dataset.sortName);
   const x=val(a),y=val(b);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;
   return sort==='ats-roi-low'?x-y:y-x;
  });
  sorted.forEach(r=>{flat.appendChild(r);r.hidden=!show(r);});
  flat.hidden=false;host.querySelectorAll('[data-situation-category]').forEach(g=>g.hidden=true);
 }
 host.querySelector('[data-situation-no-results]').hidden=rows.some(r=>!r.hidden);
}
document.addEventListener('input',e=>{
 if(!e.target.matches('[data-bs-situation-search]'))return;
 applySituationView(e.target.closest('.bs-situations'));
});
document.addEventListener('change',e=>{
 if(!e.target.matches('[data-bs-situation-sort],[data-bs-situation-min]'))return;
 applySituationView(e.target.closest('.bs-situations'));
});
// Restore the remembered sort whenever a situations list is painted.
new MutationObserver(()=>{
 const host=document.querySelector('.bs-situations:not([data-sort-ready])');if(!host)return;
 host.dataset.sortReady='1';
 let saved={};try{saved=JSON.parse(localStorage.getItem(SIT_SORT_KEY)||'{}')||{};}catch(_){}
 const sel=host.querySelector('[data-bs-situation-sort]'),min=host.querySelector('[data-bs-situation-min]');
 if(sel&&saved.sort&&[...sel.options].some(o=>o.value===saved.sort))sel.value=saved.sort;
 if(min&&saved.min!=null&&[...min.options].some(o=>o.value===String(saved.min)))min.value=String(saved.min);
 if((sel&&sel.value!=='category')||(min&&min.value!=='0'))applySituationView(host);
}).observe(document.body,{childList:true,subtree:true});
