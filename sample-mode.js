/* Offline sample mode: the real app, running on made-up feeds.
 *
 * WHAT IT IS. Open the app with ?sample=1 in the address and every screen runs
 * on the sample season built in this file: no network, no saved data. It exists
 * for test copies and screenshots, where the live feeds cannot be reached.
 *
 * HOW IT STARTS. index.html has one small inline check at the top of <head>. It
 * loads this file only when the address has ?sample=1. Nothing remembers the
 * choice: open the app without it and this file is never requested. If the file
 * does not load, the page stops there and never falls through to the real app.
 *
 * WHAT IT ISOLATES (install(), at the bottom), before any app script runs:
 *   - fetch / XHR / beacon / sockets answer from the pack below. Files the app
 *     ships itself still load. An address the pack does not know gets an empty
 *     answer, never the network.
 *   - localStorage and sessionStorage are empty in-memory copies; IndexedDB,
 *     the Cache API and the service worker are hidden. A visitor's own saved
 *     data is not read, changed or removed.
 *   - team crests, headshots and photos hosted elsewhere become letter badges.
 *   - a Content-Security-Policy tag backs all of that up in the browser itself.
 *
 * WHAT IT DOES NOT DO. It never replaces a screen, a model or a grade. The pack
 * holds raw feed-shaped payloads (ESPN, Supabase rows, the fantasy service) and
 * the app's own parsers, models and record math do the rest. Every saved pick
 * below is graded here from the same final score the scoreboard shows, so Today,
 * Models and the reports cannot disagree.
 *
 * Teams are real. Players, results, prices and the fantasy league are invented.
 * Tests: tests/sample-mode.test.js. */
(function (root) {
  'use strict';
  const isSample = (search) => /[?&]sample=1(?:&|$)/.test(String(search || ''));

  /* ---------------------------------------------------------------- tools */
  const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
  const iso = (ms) => new Date(ms).toISOString();
  const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  function dice(seed) {
    let a = hash(seed);
    const next = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return { next, bell: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()), int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: (list) => list[Math.floor(next() * list.length)] };
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const round = (v, step = 1) => Math.round(v / step) * step;
  const r1 = (v) => Math.round(v * 10) / 10;
  const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const sum = (list, f = (x) => x) => list.reduce((s, x) => s + f(x), 0);

  /* Every kickoff is an Eastern wall-clock time, in summer or winter time. */
  const ET = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  function eastern(ms) { const o = {}; for (const p of ET.formatToParts(new Date(ms))) o[p.type] = +p.value; return o; }
  function atEastern(y, m, d, h, mi = 0) {
    const guess = Date.UTC(y, m - 1, d, h + 5, mi), p = eastern(guess);
    return guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Date.UTC(y, m - 1, d, h, mi));
  }
  const onDay = (ms, plusDays, h, mi = 0) => { const p = eastern(ms); return atEastern(p.year, p.month, p.day + plusDays, h, mi); };
  const weekday = (ms) => { const p = eastern(ms); return new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(); };
  const dayKey = (ms) => { const p = eastern(ms); return `${p.year}${String(p.month).padStart(2, '0')}${String(p.day).padStart(2, '0')}`; };
  const dayDash = (ms) => dayKey(ms).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3');
  // The app's sports day rolls over at 4 AM Eastern.
  const sportsDay = (ms) => dayKey(ms - 4 * HOUR);

  /* ---------------------------------------------------------------- teams
   * abbreviation | ESPN team id | name | color | group | rating (points better
   * than average). Ratings only drive the invented results. */
  const table = (text) => text.trim().split('\n').map((line) => {
    const [abbr, id, name, color, group, rating] = line.trim().split('|');
    return { abbr, id, name, color, group, rating: +rating };
  });
  const TEAMS = {
    nfl: table(`
      BUF|2|Buffalo Bills|00338d|AFC East|6.5
      MIA|15|Miami Dolphins|008e97|AFC East|-1
      NE|17|New England Patriots|002a5c|AFC East|3
      NYJ|20|New York Jets|115740|AFC East|-5
      BAL|33|Baltimore Ravens|29126f|AFC North|4
      CIN|4|Cincinnati Bengals|fb4f14|AFC North|1
      CLE|5|Cleveland Browns|472a08|AFC North|-5
      PIT|23|Pittsburgh Steelers|101820|AFC North|1
      HOU|34|Houston Texans|00143f|AFC South|3
      IND|11|Indianapolis Colts|003b75|AFC South|1
      JAX|30|Jacksonville Jaguars|007487|AFC South|0
      TEN|10|Tennessee Titans|4b92db|AFC South|-6
      DEN|7|Denver Broncos|0a2343|AFC West|3
      KC|12|Kansas City Chiefs|e31837|AFC West|5
      LV|13|Las Vegas Raiders|101820|AFC West|-5
      LAC|24|Los Angeles Chargers|0080c6|AFC West|2
      DAL|6|Dallas Cowboys|002a5c|NFC East|1.5
      NYG|19|New York Giants|003c7f|NFC East|-4
      PHI|21|Philadelphia Eagles|06424d|NFC East|6
      WSH|28|Washington Commanders|5a1414|NFC East|-1
      CHI|3|Chicago Bears|0b1c3a|NFC North|1
      DET|8|Detroit Lions|0076b6|NFC North|5.5
      GB|9|Green Bay Packers|204e32|NFC North|4
      MIN|16|Minnesota Vikings|4f2683|NFC North|1
      ATL|1|Atlanta Falcons|a71930|NFC South|-1
      CAR|29|Carolina Panthers|0085ca|NFC South|-3
      NO|18|New Orleans Saints|8a7340|NFC South|-5
      TB|27|Tampa Bay Buccaneers|bd1c36|NFC South|1
      ARI|22|Arizona Cardinals|a40227|NFC West|-3
      LAR|14|Los Angeles Rams|003594|NFC West|4.5
      SF|25|San Francisco 49ers|aa0000|NFC West|3
      SEA|26|Seattle Seahawks|002a5c|NFC West|4`),
    nba: table(`
      ATL|1|Atlanta Hawks|c8102e|Eastern|1
      BOS|2|Boston Celtics|008348|Eastern|6
      CHI|4|Chicago Bulls|ce1141|Eastern|-2
      CLE|5|Cleveland Cavaliers|860038|Eastern|5
      DET|8|Detroit Pistons|1d428a|Eastern|4
      IND|11|Indiana Pacers|0c2340|Eastern|0
      MIA|14|Miami Heat|98002e|Eastern|1
      MIL|15|Milwaukee Bucks|00471b|Eastern|1
      BKN|17|Brooklyn Nets|101820|Eastern|-7
      NY|18|New York Knicks|1d428a|Eastern|5
      ORL|19|Orlando Magic|0150b5|Eastern|3
      PHI|20|Philadelphia 76ers|1d428a|Eastern|2
      WSH|27|Washington Wizards|e31837|Eastern|-8
      TOR|28|Toronto Raptors|d91244|Eastern|0
      CHA|30|Charlotte Hornets|008ca8|Eastern|-4
      NO|3|New Orleans Pelicans|0a2240|Western|-5
      DAL|6|Dallas Mavericks|0064b1|Western|0
      DEN|7|Denver Nuggets|0e2240|Western|5
      GS|9|Golden State Warriors|1d428a|Western|2
      HOU|10|Houston Rockets|ce1141|Western|5
      LAC|12|LA Clippers|12173f|Western|1
      LAL|13|Los Angeles Lakers|552583|Western|3
      MIN|16|Minnesota Timberwolves|266092|Western|4
      PHX|21|Phoenix Suns|29127a|Western|-1
      POR|22|Portland Trail Blazers|e03a3e|Western|-2
      SAC|23|Sacramento Kings|5a2d81|Western|-4
      SA|24|San Antonio Spurs|101820|Western|4
      OKC|25|Oklahoma City Thunder|007ac1|Western|10
      UTAH|26|Utah Jazz|4e008e|Western|-7
      MEM|29|Memphis Grizzlies|5d76a9|Western|0`),
    cfb: table(`
      OSU|194|Ohio State Buckeyes|ba0c2f|Big Ten Conference|22
      IND|84|Indiana Hoosiers|990000|Big Ten Conference|19
      UGA|61|Georgia Bulldogs|ba0c2f|Southeastern Conference|20
      ORE|2483|Oregon Ducks|007030|Big Ten Conference|19
      TEX|251|Texas Longhorns|af5c37|Southeastern Conference|18
      ALA|333|Alabama Crimson Tide|9e1632|Southeastern Conference|18
      ND|87|Notre Dame Fighting Irish|062340|FBS Independents|18
      TA&M|245|Texas A&M Aggies|500000|Southeastern Conference|16
      MISS|145|Ole Miss Rebels|13294b|Southeastern Conference|16
      TTU|2641|Texas Tech Red Raiders|cc0000|Big 12 Conference|16
      MIA|2390|Miami Hurricanes|005030|Atlantic Coast Conference|16
      OU|201|Oklahoma Sooners|841617|Southeastern Conference|14
      BYU|252|BYU Cougars|003da5|Big 12 Conference|13
      LSU|99|LSU Tigers|461d7c|Southeastern Conference|13
      PSU|213|Penn State Nittany Lions|061440|Big Ten Conference|13
      MICH|130|Michigan Wolverines|00274c|Big Ten Conference|13
      TENN|2633|Tennessee Volunteers|c2550a|Southeastern Conference|12
      USC|30|USC Trojans|9e2237|Big Ten Conference|12
      UTAH|254|Utah Utes|be0000|Big 12 Conference|12
      CLEM|228|Clemson Tigers|c4511f|Atlantic Coast Conference|11
      LOU|97|Louisville Cardinals|c9001f|Atlantic Coast Conference|10
      IOWA|2294|Iowa Hawkeyes|101820|Big Ten Conference|10
      ASU|9|Arizona State Sun Devils|8e0c3a|Big 12 Conference|9
      SMU|2567|SMU Mustangs|354ca1|Atlantic Coast Conference|9
      BOIS|68|Boise State Broncos|0033a0|Mountain West Conference|6
      WASH|264|Washington Huskies|33006f|Big Ten Conference|8
      AUB|2|Auburn Tigers|002b5c|Southeastern Conference|8
      FLA|57|Florida Gators|0021a5|Southeastern Conference|7
      ISU|66|Iowa State Cyclones|a71f3d|Big 12 Conference|7
      KSU|2306|Kansas State Wildcats|3c0969|Big 12 Conference|6
      UNC|153|North Carolina Tar Heels|3b7ea6|Atlantic Coast Conference|1
      PITT|221|Pittsburgh Panthers|003263|Atlantic Coast Conference|4
      WIS|275|Wisconsin Badgers|aa1e2e|Big Ten Conference|2
      TUL|2655|Tulane Green Wave|006547|American Conference|3
      MEM|235|Memphis Tigers|004991|American Conference|2
      ARMY|349|Army Black Knights|4a4a34|American Conference|0`),
    cbb: table(`
      DUKE|150|Duke Blue Devils|00539b|Atlantic Coast Conference|24
      HOU|248|Houston Cougars|c92a39|Big 12 Conference|23
      CONN|41|UConn Huskies|0c2340|Big East Conference|22
      ARIZ|12|Arizona Wildcats|0c234b|Big 12 Conference|21
      PUR|2509|Purdue Boilermakers|8e6f3e|Big Ten Conference|21
      MICH|130|Michigan Wolverines|00274c|Big Ten Conference|21
      FLA|57|Florida Gators|0021a5|Southeastern Conference|20
      KU|2305|Kansas Jayhawks|0051ba|Big 12 Conference|19
      UK|96|Kentucky Wildcats|0033a0|Southeastern Conference|19
      ALA|333|Alabama Crimson Tide|9e1632|Southeastern Conference|18
      TENN|2633|Tennessee Volunteers|c2550a|Southeastern Conference|18
      GONZ|2250|Gonzaga Bulldogs|041e42|West Coast Conference|18
      MSU|127|Michigan State Spartans|18453b|Big Ten Conference|17
      UNC|153|North Carolina Tar Heels|3b7ea6|Atlantic Coast Conference|17
      ILL|356|Illinois Fighting Illini|c2410c|Big Ten Conference|17
      ISU|66|Iowa State Cyclones|a71f3d|Big 12 Conference|17
      TTU|2641|Texas Tech Red Raiders|cc0000|Big 12 Conference|16
      LOU|97|Louisville Cardinals|c9001f|Atlantic Coast Conference|16
      SJU|2599|St. John's Red Storm|ba0c2f|Big East Conference|16
      BYU|252|BYU Cougars|003da5|Big 12 Conference|15
      ARK|8|Arkansas Razorbacks|9d2235|Southeastern Conference|15
      AUB|2|Auburn Tigers|002b5c|Southeastern Conference|15
      UCLA|26|UCLA Bruins|2d68c4|Big Ten Conference|14
      VILL|222|Villanova Wildcats|00205b|Big East Conference|13
      IND|84|Indiana Hoosiers|990000|Big Ten Conference|13
      MARQ|269|Marquette Golden Eagles|003366|Big East Conference|11
      CREI|156|Creighton Bluejays|005ca9|Big East Conference|11
      SDSU|21|San Diego State Aztecs|a6192e|Mountain West Conference|10
      WIS|275|Wisconsin Badgers|aa1e2e|Big Ten Conference|11
      MISS|145|Ole Miss Rebels|13294b|Southeastern Conference|10
      ORE|2483|Oregon Ducks|007030|Big Ten Conference|9
      CLEM|228|Clemson Tigers|c4511f|Atlantic Coast Conference|9
      PROV|2507|Providence Friars|1c1c1c|Big East Conference|6
      DAY|2168|Dayton Flyers|b1102b|Atlantic 10 Conference|7
      VCU|2670|VCU Rams|8a6500|Atlantic 10 Conference|7
      TEM|218|Temple Owls|9d2235|American Conference|2`),
    mlb: table(`
      BAL|1|Baltimore Orioles|df4601|American League East|0
      BOS|2|Boston Red Sox|0d2b56|American League East|.6
      NYY|10|New York Yankees|132448|American League East|.9
      TB|30|Tampa Bay Rays|092c5c|American League East|.1
      TOR|14|Toronto Blue Jays|134a8e|American League East|.7
      CHW|4|Chicago White Sox|27251f|American League Central|-1
      CLE|5|Cleveland Guardians|002b5c|American League Central|.2
      DET|6|Detroit Tigers|0a2240|American League Central|.4
      KC|7|Kansas City Royals|004687|American League Central|.1
      MIN|9|Minnesota Twins|031f40|American League Central|-.2
      HOU|18|Houston Astros|002d62|American League West|.4
      LAA|3|Los Angeles Angels|ba0021|American League West|-.6
      ATH|11|Athletics|003831|American League West|-.3
      SEA|12|Seattle Mariners|005c5c|American League West|.6
      TEX|13|Texas Rangers|003278|American League West|.2
      ATL|15|Atlanta Braves|ce1141|National League East|.3
      MIA|28|Miami Marlins|0077c8|National League East|-.4
      NYM|21|New York Mets|002d72|National League East|.4
      PHI|22|Philadelphia Phillies|e81828|National League East|.9
      WSH|20|Washington Nationals|ab0003|National League East|-.8
      CHC|16|Chicago Cubs|0e3386|National League Central|.6
      CIN|17|Cincinnati Reds|c6011f|National League Central|.1
      MIL|8|Milwaukee Brewers|13294b|National League Central|.8
      PIT|23|Pittsburgh Pirates|27251f|National League Central|-.4
      STL|24|St. Louis Cardinals|be0a14|National League Central|-.1
      ARI|29|Arizona Diamondbacks|aa182c|National League West|.1
      COL|27|Colorado Rockies|33006f|National League West|-1.4
      LAD|19|Los Angeles Dodgers|005a9c|National League West|1.2
      SD|25|San Diego Padres|2f241d|National League West|.5
      SF|26|San Francisco Giants|c2410c|National League West|.1`),
  };
  const PATHS = { nfl: 'football/nfl', cfb: 'football/college-football', mlb: 'baseball/mlb', nba: 'basketball/nba', cbb: 'basketball/mens-college-basketball' };
  const SPORTS = Object.keys(PATHS);
  const LABEL = { nfl: 'NFL', cfb: 'College football', mlb: 'MLB', nba: 'NBA', cbb: 'College basketball' };
  const byAbbr = (sport, abbr) => TEAMS[sport].find((t) => t.abbr === abbr);
  const byId = (sport, id) => TEAMS[sport].find((t) => t.id === String(id));
  const nick = (t, sport) => { const parts = t.name.split(' '); return sport === 'cfb' || sport === 'cbb' ? t.name : /Red Sox|White Sox|Blue Jays|Trail Blazers/.test(t.name) ? parts.slice(-2).join(' ') : parts.at(-1); };
  // Real crest addresses, as the feeds send them. install() turns each one into
  // a letter badge before the page can ask for it.
  const crest = (sport, t) => sport === 'cfb' || sport === 'cbb' ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${t.id}.png` : `https://a.espncdn.com/i/teamlogos/${sport}/500/${t.abbr.toLowerCase()}.png`;

  /* Invented people. No sample stat line belongs to a real player. */
  const FIRST = 'Adrian Ben Caleb Cole Dalton Dre Eli Evan Gavin Isaac Jalen Jonah Kai Leo Luis Malik Marcus Micah Miles Nolan Owen Reggie Sam Theo Trent Tyrell Victor Wes Xavier Zane'.split(' ');
  const LAST = 'Ames Barlow Boone Carver Crowe Dunn Ellery Fenwick Garrity Hale Hollis Ibarra Kline Lockett Marsh Mercer Navarro Ortega Pate Price Quill Reese Sadler Tate Torrance Vance Whitlock Winn Yates Zeller'.split(' ');
  const person = (seed) => { const d = dice('person ' + seed); return `${d.pick(FIRST)} ${d.pick(LAST)}`; };
  const personId = (seed) => String(7000000 + hash('id ' + seed) % 899999);

  /* ------------------------------------------------------------- calendar */
  function footballCalendar(now) {
    const p = eastern(now), year = p.month >= 7 ? p.year : p.year - 1;
    const sept1 = new Date(Date.UTC(year, 8, 1)).getUTCDay(), laborDay = 1 + (8 - sept1) % 7;
    const start = atEastern(year, 9, laborDay + 2, 4); // the Wednesday of Week 1
    return { year, start, week: clamp(Math.floor((now - start) / (7 * DAY)) + 1, 1, 18) };
  }
  /* The three NFL games. Kickoffs are always 1:00, 4:25 and 8:15 PM Eastern:
   * the live game takes the slot nearest the middle of a game, the finished one
   * the slot before it, the upcoming one the next slot still ahead. */
  const SLOTS = [[13, 0], [16, 25], [20, 15]];
  function kickoffs(now) {
    const all = [];
    for (let d = -3; d <= 3; d++) SLOTS.forEach(([h, m], slot) => all.push({ at: onDay(now, d, h, m), slot }));
    const past = all.filter((x) => x.at < now);
    const live = past.reduce((best, x) => (Math.abs(now - x.at - 110 * MIN) < Math.abs(now - best.at - 110 * MIN) ? x : best));
    const final = past[past.indexOf(live) - 1];
    const next = all.find((x) => x.slot === (live.slot + 1) % 3 && x.at > now + 45 * MIN);
    return { final: final.at, live: live.at, next: next.at };
  }

  /* --------------------------------------------------------------- season
   * One results generator for every league: round-robin rounds, a rating gap,
   * home advantage and a bell curve, on a fixed seed so a reload matches. */
  const RULES = {
    nfl: { code: 91, home: 1.6, spread: 11.5, total: 45, totalSpread: 8.5, hours: 3.4, ou: 1 },
    cfb: { code: 92, home: 2.5, spread: 13, total: 53, totalSpread: 11, hours: 3.6 },
    mlb: { code: 93, home: .2, spread: 3.6, total: 8.6, totalSpread: 3.6, hours: 3 },
    nba: { code: 94, home: 2.4, spread: 11, total: 228, totalSpread: 15, hours: 2.5 },
    cbb: { code: 95, home: 3, spread: 9.5, total: 148, totalSpread: 12, hours: 2.2 },
  };
  const FOOTBALL_SCORES = [0, 3, 6, 7, 10, 13, 14, 16, 17, 20, 21, 23, 24, 26, 27, 28, 30, 31, 33, 34, 35, 37, 38, 41, 42, 44, 45, 48, 49, 52, 55, 56, 59];
  const nearestScore = (v) => FOOTBALL_SCORES.reduce((b, x) => (Math.abs(x - v) < Math.abs(b - v) ? x : b));
  function pairs(teams, n) { // circle method: everyone plays once a round
    const list = teams.slice(), rest = list.slice(1), k = n % rest.length;
    const order = [list[0], ...rest.slice(k), ...rest.slice(0, k)], half = order.length / 2;
    return Array.from({ length: half }, (_, i) => [order[i], order[order.length - 1 - i]]);
  }
  /* The team that has hosted less often hosts. */
  const hostTurns = () => { const n = new Map(); return ([a, b]) => { const x = n.get(a) || 0, y = n.get(b) || 0, first = x < y || (x === y && hash(a.abbr + b.abbr + x) % 2 === 0), pair = first ? [a, b] : [b, a]; n.set(pair[0], (n.get(pair[0]) || 0) + 1); return pair; }; };
  function play(sport, g) {
    const R = RULES[sport], d = dice(`${sport} ${g.id} result`);
    // Centred between the ratings and the line, so neither the picks nor the book has an easy season.
    const own = g.home.rating - g.away.rating + (g.neutral ? 0 : R.home), edge = sport === 'mlb' ? own : (own - g.odds.spread) / 2;
    let margin = edge + d.bell() * R.spread, total = Math.max(R.total * .45, g.odds.ou + d.bell() * R.totalSpread);
    let hs = (total + margin) / 2, as = (total - margin) / 2;
    if (sport === 'nfl' || sport === 'cfb') { hs = nearestScore(hs); as = nearestScore(as); if (hs === as) { if (edge >= 0) hs += 3; else as += 3; } }
    else { hs = Math.max(sport === 'mlb' ? 0 : 60, Math.round(hs)); as = Math.max(sport === 'mlb' ? 0 : 60, Math.round(as)); if (hs === as) { if (edge >= 0) hs += 1; else as += 1; } }
    g.hs = hs; g.as = as;
    return g;
  }
  /* Team box-score numbers that follow the score (yards, or shooting). */
  function teamLine(sport, g, home) {
    const d = dice(`${sport} ${g.id} ${home ? 'h' : 'a'} line`), pts = home ? g.hs : g.as, opp = home ? g.as : g.hs;
    if (sport === 'nfl' || sport === 'cfb') {
      const pass = Math.round(clamp(212 + (pts - 22) * 4 + d.bell() * 38, 92, 420)), rush = Math.round(clamp(113 + (pts - opp) * 1.5 + d.bell() * 28, 38, 262));
      return { pass, rush, yards: pass + rush };
    }
    const fg = Math.round((pts - 17 - d.next() * 6) / 2.42), three = Math.round(pts * .115 + d.bell() * 2.4), fga = Math.round(fg / (.455 + (pts - 113) * .0012 + d.bell() * .02)), threeA = Math.round(three / (.355 + d.bell() * .03));
    const reb = Math.round(43 + d.bell() * 4 + (pts - opp) * .1), oreb = Math.round(clamp(11 + d.bell() * 2.4, 4, 19));
    return { fg, fga, three, threeA, ft: Math.max(4, pts - 2 * fg - three), reb, oreb, ast: Math.round(fg * .62 + d.bell() * 2.5), stl: Math.round(clamp(8 + d.bell() * 2, 3, 15)), blk: Math.round(clamp(5 + d.bell() * 2, 0, 12)), tov: Math.round(clamp(13.5 + d.bell() * 2.6, 6, 22)) };
  }
  /* A sportsbook line near the true gap, in the shape ESPN sends. */
  const american = (p) => { const v = p >= .5 ? -Math.round((100 * p) / (1 - p)) : Math.round((100 * (1 - p)) / p); return Math.abs(v) < 100 ? (v < 0 ? -100 : 100) : round(v, 5); };
  const phi = (x) => { const t = 1 / (1 + .2316419 * Math.abs(x)), d = .3989423 * Math.exp(-x * x / 2), p = 1 - d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x < 0 ? 1 - p : p; };
  function market(sport, g) {
    const R = RULES[sport], d = dice(`${sport} ${g.id} market`);
    const edge = g.home.rating - g.away.rating + (g.neutral ? 0 : R.home) + d.bell() * R.spread * .13;
    let spread = -round(edge, .5), ou = round(R.total + d.bell() * R.totalSpread * .35, .5);
    if (g.line) ({ spread, ou } = g.line);
    if (Number.isInteger(ou)) ou += .5;
    if (Object.is(spread, -0)) spread = 0;
    const p = clamp(phi(-spread / (R.spread * 1.13)), .06, .94), hML = american(clamp(p + .022, .04, .965)), aML = american(clamp(1 - p + .022, .04, .965));
    if (sport === 'mlb') spread = p >= .5 ? -1.5 : 1.5;
    const early = g.line ? g.early || { spread: 0, ou: 0 } : { spread: sport === 'mlb' ? 0 : d.int(-2, 2) * .5, ou: d.int(-2, 2) * .5 }; // points from the close when a pick was saved
    return { early, spread, ou, hML, aML, details: sport === 'mlb' ? `${p >= .5 ? g.home.abbr : g.away.abbr} ${p >= .5 ? hML : aML}` : spread === 0 ? 'PK' : `${spread < 0 ? g.home.abbr : g.away.abbr} -${Math.abs(spread)}`, p };
  }
  const oddsPayload = (g, at) => ({ ...(at ? { lastUpdated: iso(at) } : {}), provider: { id: '100', name: 'DraftKings', priority: 1 }, details: g.odds.details, spread: g.odds.spread, overUnder: g.odds.ou, overOdds: -110, underOdds: -110,
    homeTeamOdds: { favorite: g.odds.p >= .5, moneyLine: g.odds.hML, spreadOdds: -110 }, awayTeamOdds: { favorite: g.odds.p < .5, moneyLine: g.odds.aML, spreadOdds: -110 } });

  /* --------------------------------------------------------------- world */
  function build(now) {
    const cal = footballCalendar(now), kick = kickoffs(now), today = eastern(now), W = { now, cal, kick, leagues: {} };
    const league = (sport, year, type) => (W.leagues[sport] = { sport, year, type, games: [], prior: null });
    const add = (sport, L, at, home, away, extra = {}) => {
      const g = { sport, id: `${RULES[sport].code}${L.year}${String(L.games.length + 1).padStart(5, '0')}`, start: at, home, away, year: L.year, type: L.type, ...extra };
      g.odds = market(sport, g);
      if (g.state) { /* a featured game sets its own */ }
      else if (at + RULES[sport].hours * HOUR < now) { g.state = 'post'; play(sport, g); }
      else g.state = 'pre';
      L.games.push(g);
      return g;
    };

    // NFL: every completed week, this week's three games, then the rest of the schedule.
    const nfl = league('nfl', cal.year, 2), N = TEAMS.nfl, T = (a) => byAbbr('nfl', a);
    const host = hostTurns(), week = (L, w, start) => pairs(N, w - 1).map(host).forEach(([h, a], i) => add('nfl', L, onDay(start, 7 * (w - 1) + (i ? 4 : 1), ...(i === 0 || i === 15 ? [20, 15] : i < 10 ? [13, 0] : [16, 25])), h, a, { week: w }));
    for (let w = 1; w < cal.week; w++) week(nfl, w, cal.start);
    W.final = add('nfl', nfl, kick.final, T('PHI'), T('DAL'), { week: cal.week, state: 'post', feature: 'final', hs: 27, as: 20, line: { spread: -4.5, ou: 45.5 }, venue: 'Lincoln Financial Field', city: 'Philadelphia', region: 'PA', tv: 'FOX' });
    W.live = add('nfl', nfl, kick.live, T('BUF'), T('KC'), { week: cal.week, state: 'in', feature: 'live', hs: 20, as: 17, line: { spread: -2.5, ou: 48.5 }, venue: 'Highmark Stadium', city: 'Orchard Park', region: 'NY', tv: 'CBS' });
    W.next = add('nfl', nfl, kick.next, T('DET'), T('SF'), { week: cal.week, state: 'pre', feature: 'next', line: { spread: -3.5, ou: 47.5 }, early: { spread: .5, ou: -1 }, venue: 'Ford Field', city: 'Detroit', region: 'MI', indoor: true, tv: 'NBC' });
    for (let w = cal.week + 1; w <= 18; w++) week(nfl, w, cal.start);

    // One game a day for the other leagues, in season only. Its state follows the clock.
    const daily = (sport, L, at, home, away, extra) => {
      const since = now - at, len = RULES[sport].hours * HOUR, g = { feature: 'daily', ...extra };
      if (since >= len) return add(sport, L, at, home, away, g);
      if (since < 0) return add(sport, L, at, home, away, { ...g, state: 'pre' });
      const G = add(sport, L, at, home, away, { ...g, state: 'in', part: clamp(since / len, .04, .97) });
      play(sport, G); // the running score is the share of a full game played so far
      G.full = { hs: G.hs, as: G.as };
      G.hs = Math.round(G.hs * G.part); G.as = Math.round(G.as * G.part);
      return G;
    };
    const sd = onDay(now - 4 * HOUR, 0, 12); // noon on the current sports day
    const rounds = (sport, L, first, last, every, times) => {
      const teams = TEAMS[sport], hosts = hostTurns();
      for (let at = first, n = 0; at < last; at = onDay(at, every, 12), n++) {
        // Leave the days around today to the one featured game.
        if (at > sd - 2.4 * DAY && at < sd + 1.4 * DAY) continue;
        if (sport === 'mlb' && n % 8 === 7) continue; // off day: 162 games in 185 days
        pairs(teams, n).map(hosts).forEach(([h, a], i) => { const [hh, mm] = times[i % times.length]; add(sport, L, onDay(at, 0, hh, mm), h, a, { neutral: false }); });
      }
    };
    // NBA: late October to mid April. Season years are named for the spring.
    const nbaYear = today.month >= 9 ? today.year + 1 : today.year;
    const nba = league('nba', nbaYear, 2), tips = [[19, 0], [19, 30], [20, 0], [21, 0], [22, 0]];
    const nbaStart = atEastern(nbaYear - 1, 10, 21, 12), nbaEnd = atEastern(nbaYear, 4, 13, 12);
    rounds('nba', nba, nbaStart, Math.min(nbaEnd, now + 12 * DAY), 2, tips);
    if (sd >= nbaStart && sd < nbaEnd) W.nba = daily('nba', nba, onDay(sd, 0, 19, 30), byAbbr('nba', 'BOS'), byAbbr('nba', 'NY'), { line: { spread: -4.5, ou: 224.5 }, venue: 'TD Garden', city: 'Boston', region: 'MA', tv: 'ESPN' });
    // College basketball: early November to early April.
    const cbb = league('cbb', nbaYear, 2), cbbStart = atEastern(nbaYear - 1, 11, 3, 12), cbbEnd = atEastern(nbaYear, 4, 6, 12);
    rounds('cbb', cbb, cbbStart, Math.min(cbbEnd, now + 10 * DAY), 3, tips);
    if (sd >= cbbStart && sd < cbbEnd) W.cbb = daily('cbb', cbb, onDay(sd, 0, 19, 0), byAbbr('cbb', 'VILL'), byAbbr('cbb', 'CONN'), { line: { spread: 5.5, ou: 143.5 }, venue: 'Finneran Pavilion', city: 'Villanova', region: 'PA', tv: 'FS1' });
    // College football: Saturdays from late August, then the bowls.
    const cfbHost = hostTurns(), cfb = league('cfb', cal.year, 2), firstSat = onDay(cal.start, -4, 12), regularEnd = onDay(firstSat, 7 * 14, 12);
    for (let w = 1; w <= 14; w++) {
      const sat = onDay(firstSat, 7 * (w - 1), 12);
      if (sat > now + 9 * DAY) break;
      if (sat > sd - 6.6 * DAY && sat < sd + 6.6 * DAY && sat + 12 * HOUR > now) continue; // this week's Saturday belongs to the featured game
      pairs(TEAMS.cfb, w - 1).map(cfbHost).forEach(([h, a], i) => add('cfb', cfb, onDay(sat, 0, ...[[12, 0], [15, 30], [19, 30]][i % 3]), h, a, { week: w }));
    }
    const cfbEnd = atEastern(cal.year + 1, 1, 20, 12);
    if (sd >= onDay(firstSat, -5, 12) && sd < cfbEnd) {
      const bowl = sd > regularEnd, wait = (6 - weekday(sd) + 7) % 7;
      const at = onDay(sd, wait === 0 && now > onDay(sd, 0, 23) ? 7 : wait, 19, 30), w = bowl ? 1 : clamp(Math.round((onDay(at, 0, 12) - firstSat) / (7 * DAY)) + 1, 1, 15);
      W.cfb = daily('cfb', cfb, at, byAbbr('cfb', 'PSU'), byAbbr('cfb', 'ND'), { week: w, type: bowl ? 3 : 2, neutral: bowl, bowl: bowl ? 'Sample Bowl' : '', line: { spread: bowl ? 4.5 : 1.5, ou: 49.5 }, venue: bowl ? 'Camping World Stadium' : 'Beaver Stadium', city: bowl ? 'Orlando' : 'University Park', region: bowl ? 'FL' : 'PA', tv: 'ABC' });
    }
    // Baseball: late March through September, plus last season's record in winter.
    const mlbYear = today.month >= 3 ? today.year : today.year - 1, mlb = league('mlb', mlbYear, 2);
    const mlbStart = atEastern(mlbYear, 3, 27, 12), mlbEnd = atEastern(mlbYear, 9, 28, 12);
    rounds('mlb', mlb, mlbStart, Math.min(mlbEnd, now + 6 * DAY), 1, [[13, 10], [18, 40], [19, 5], [19, 10], [20, 10], [22, 10]]);
    if (sd >= mlbStart && sd < mlbEnd) W.mlb = daily('mlb', mlb, onDay(sd, 0, 19, 10), byAbbr('mlb', 'BOS'), byAbbr('mlb', 'NYY'), { line: { spread: -1.5, ou: 8.5 }, venue: 'Fenway Park', city: 'Boston', region: 'MA', tv: 'NESN' });

    for (const L of Object.values(W.leagues)) {
      L.games.sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1));
      L.of = new Map(TEAMS[L.sport].map((t) => [t.id, []]));
      for (const g of L.games) { L.of.get(g.home.id).push(g); L.of.get(g.away.id).push(g); }
    }
    W.game = new Map(Object.values(W.leagues).flatMap((L) => L.games.map((g) => [`${g.sport}:${g.id}`, g])));
    W.features = [W.final, W.live, W.next, W.nba, W.cbb, W.cfb, W.mlb].filter(Boolean);
    return W;
  }
  const finals = (W, sport, teamId = null, before = Infinity) => (teamId == null ? W.leagues[sport].games : W.leagues[sport].of.get(teamId)).filter((g) => g.state === 'post' && g.start < before);
  /* Last season, only when a page or a model asks for it. */
  function lastSeason(W, sport) {
    const y = W.leagues[sport].year, end = { nfl: [y, 2, 20], cfb: [y, 2, 20], nba: [y - 1, 6, 20], cbb: [y - 1, 6, 20], mlb: [y - 1, 11, 20] }[sport];
    W.past ||= {};
    return (W.past[end.join()] ||= build(atEastern(...end, 12))).leagues[sport];
  }
  function record(W, sport, t, before = Infinity) {
    const rec = { w: 0, l: 0, hw: 0, hl: 0, rw: 0, rl: 0, pf: 0, pa: 0, streak: 0, last: [] };
    for (const g of finals(W, sport, t.id, before)) {
      const home = g.home.id === t.id, own = home ? g.hs : g.as, opp = home ? g.as : g.hs, won = own > opp;
      rec[won ? 'w' : 'l']++; rec[(home ? 'h' : 'r') + (won ? 'w' : 'l')]++; rec.pf += own; rec.pa += opp; rec.last.push(won ? 'W' : 'L');
      rec.streak = won ? Math.max(1, rec.streak + 1) : Math.min(-1, rec.streak - 1);
    }
    rec.gp = rec.w + rec.l; rec.text = `${rec.w}-${rec.l}`;
    return rec;
  }


  /* ---------------------------------------------------------------- people
   * One small roster per team. The three featured NFL games have fixed names so
   * their box scores below add up by hand. */
  const NAMED = {
    PHI: { qb: 'Cole Mercer', rb: 'Dre Whitlock', rb2: 'Isaac Bloom', wr: 'Malik Torrance', wr2: 'Reggie Vance', wr3: 'Theo Kline', te: 'Owen Sadler' },
    DAL: { qb: 'Nolan Pryce', rb: 'Jalen Crowe', rb2: 'Micah Dunn', wr: 'Trent Hollis', wr2: 'Caleb Winn', te: 'Drew Pate' },
    BUF: { qb: 'Evan Marsh', rb: 'Tyrell Boone', wr: 'Kendrick Ames', wr2: 'Luis Ortega', te: 'Dalton Reese' },
    KC: { qb: 'Adrian Cole', rb: 'Marcus Hale', wr: 'Jonah Price', wr2: 'Sam Whitaker', te: 'Eli Navarro' },
    DET: { qb: 'Miles Carver', rb: 'Zane Lockett', wr: 'Kai Zeller', wr2: 'Ben Quill', te: 'Sam Barlow' },
    SF: { qb: 'Wes Garrity', rb: 'Leo Ibarra', wr: 'Xavier Tate', wr2: 'Gavin Ellery', te: 'Ben Fenwick' },
  };
  const POSITIONS = {
    football: [['qb', 'QB', 'Quarterback'], ['qb2', 'QB', 'Quarterback'], ['rb', 'RB', 'Running Back'], ['rb2', 'RB', 'Running Back'], ['wr', 'WR', 'Wide Receiver'], ['wr2', 'WR', 'Wide Receiver'], ['wr3', 'WR', 'Wide Receiver'], ['te', 'TE', 'Tight End'], ['te2', 'TE', 'Tight End'],
      ['lt', 'LT', 'Left Tackle'], ['lg', 'LG', 'Left Guard'], ['c', 'C', 'Center'], ['rg', 'RG', 'Right Guard'], ['rt', 'RT', 'Right Tackle'],
      ['lde', 'LDE', 'Left Defensive End'], ['ldt', 'LDT', 'Left Defensive Tackle'], ['rdt', 'RDT', 'Right Defensive Tackle'], ['rde', 'RDE', 'Right Defensive End'], ['wlb', 'WLB', 'Weakside Linebacker'], ['mlb', 'MLB', 'Middle Linebacker'], ['slb', 'SLB', 'Strongside Linebacker'], ['lcb', 'LCB', 'Left Cornerback'], ['rcb', 'RCB', 'Right Cornerback'], ['ss', 'SS', 'Strong Safety'], ['fs', 'FS', 'Free Safety'],
      ['pk', 'PK', 'Place Kicker'], ['p', 'P', 'Punter']],
    basketball: [['g1', 'G', 'Guard'], ['g2', 'G', 'Guard'], ['f1', 'F', 'Forward'], ['f2', 'F', 'Forward'], ['c1', 'C', 'Center'], ['g3', 'G', 'Guard'], ['f3', 'F', 'Forward'], ['g4', 'G', 'Guard'], ['c2', 'C', 'Center']],
    baseball: [['sp1', 'SP', 'Starting Pitcher'], ['sp2', 'SP', 'Starting Pitcher'], ['sp3', 'SP', 'Starting Pitcher'], ['sp4', 'SP', 'Starting Pitcher'], ['sp5', 'SP', 'Starting Pitcher'], ['rp1', 'RP', 'Relief Pitcher'], ['rp2', 'RP', 'Relief Pitcher'], ['rp3', 'RP', 'Relief Pitcher'], ['cp', 'RP', 'Relief Pitcher'],
      ['ca', 'C', 'Catcher'], ['b1', '1B', 'First Baseman'], ['b2', '2B', 'Second Baseman'], ['b3', '3B', 'Third Baseman'], ['sh', 'SS', 'Shortstop'], ['lf', 'LF', 'Left Fielder'], ['cf', 'CF', 'Center Fielder'], ['rf', 'RF', 'Right Fielder'], ['dh', 'DH', 'Designated Hitter']],
  };
  const kind = (sport) => PATHS[sport].split('/')[0];
  const rosters = new Map();
  function roster(sport, t) {
    const key = `${sport} ${t.abbr}`;
    if (!rosters.has(key)) {
      const used = new Set(), out = {};
      for (const [slot, pos, title] of POSITIONS[kind(sport)]) {
        let name = sport === 'nfl' && NAMED[t.abbr]?.[slot], n = 0;
        while (!name || used.has(name)) name = person(`${key} ${slot} ${n++}`);
        used.add(name);
        const d = dice(`${key} ${slot} bio`);
        out[slot] = { id: personId(`${key} ${slot}`), name, pos, title, slot, team: t, jersey: String(d.int(1, 98)), age: d.int(22, 33), years: d.int(0, 10) };
      }
      rosters.set(key, out);
    }
    return rosters.get(key);
  }
  const short = (name) => { const [a, ...b] = name.split(' '); return `${a[0]}. ${b.join(' ')}`; };
  const athlete = (p) => ({ id: p.id, displayName: p.name, fullName: p.name, shortName: short(p.name), jersey: p.jersey, position: { abbreviation: p.pos, name: p.title, displayName: p.title }, team: { id: p.team.id, abbreviation: p.team.abbr } });

  /* ------------------------------------------------------------ box scores */
  const FEATURED_BOX = {
    // completions, attempts, yards, TD, INT, sacks, sack yards | carries, yards, TD, long | catches, yards, TD, long, targets
    final: {
      home: { q: [7, 10, 3, 7], pass: [22, 31, 264, 2, 1, 2, 13], rush: [['rb', 19, 94, 1, 18], ['qb', 5, 22, 0, 9], ['rb2', 6, 21, 0, 8]], rec: [['wr', 7, 98, 1, 31, 10], ['te', 6, 71, 1, 22, 8], ['wr2', 4, 52, 0, 19, 6], ['rb', 3, 21, 0, 11, 4], ['wr3', 2, 22, 0, 14, 3]], fg: [2, 2, 44], firsts: 23, third: [6, 13], red: [3, 4], pens: [5, 38], poss: '31:18', lost: 0 },
      away: { q: [7, 3, 3, 7], pass: [24, 38, 251, 1, 2, 3, 22], rush: [['rb', 16, 73, 1, 14], ['rb2', 4, 14, 0, 6], ['qb', 3, 11, 0, 7]], rec: [['wr', 8, 101, 1, 27, 12], ['wr2', 6, 58, 0, 17, 9], ['te', 5, 49, 0, 16, 7], ['rb', 4, 31, 0, 12, 5], ['rb2', 1, 12, 0, 12, 2]], fg: [2, 2, 51], firsts: 20, third: [5, 14], red: [2, 3], pens: [7, 55], poss: '28:42', lost: 0 },
      plays: [['h', 1, '9:41', 'TD', '{wr} 31 yard pass from {qb}'], ['a', 1, '3:12', 'TD', '{wr} 18 yard pass from {qb}'], ['h', 2, '10:55', 'FG', '44 yard field goal'], ['h', 2, '5:26', 'TD', '{rb} 6 yard run'], ['a', 2, '0:04', 'FG', '51 yard field goal'], ['a', 3, '8:17', 'FG', '33 yard field goal'], ['h', 3, '1:49', 'FG', '38 yard field goal'], ['h', 4, '9:02', 'TD', '{te} 12 yard pass from {qb}'], ['a', 4, '3:35', 'TD', '{rb} 2 yard run']],
    },
    live: {
      home: { q: [3, 10, 7], pass: [17, 24, 198, 1, 0, 1, 7], rush: [['rb', 14, 66, 1, 15], ['qb', 4, 19, 0, 8]], rec: [['wr', 6, 84, 1, 29, 8], ['wr2', 5, 57, 0, 18, 7], ['rb', 3, 18, 0, 9, 3], ['te', 3, 39, 0, 21, 4]], fg: [2, 2, 47], firsts: 17, third: [5, 9], red: [2, 3], pens: [3, 25], poss: '20:06', lost: 0 },
      away: { q: [7, 10, 0], pass: [15, 23, 176, 2, 1, 2, 15], rush: [['rb', 11, 48, 0, 12], ['qb', 3, 14, 0, 9]], rec: [['wr', 5, 67, 1, 24, 7], ['te', 4, 49, 1, 19, 6], ['wr2', 3, 38, 0, 17, 5], ['rb', 3, 22, 0, 10, 4]], fg: [1, 1, 36], firsts: 13, third: [3, 8], red: [1, 2], pens: [4, 30], poss: '17:22', lost: 0 },
      plays: [['a', 1, '10:20', 'TD', '{wr} 24 yard pass from {qb}'], ['h', 1, '2:38', 'FG', '47 yard field goal'], ['h', 2, '11:14', 'TD', '{wr} 22 yard pass from {qb}'], ['a', 2, '6:01', 'FG', '36 yard field goal'], ['a', 2, '1:22', 'TD', '{te} 9 yard pass from {qb}'], ['h', 2, '0:02', 'FG', '42 yard field goal'], ['h', 3, '11:05', 'TD', '{rb} 4 yard run']],
    },
  };
  const touchdowns = (pts) => { for (let td = Math.floor(pts / 7); td >= 0; td--) if ((pts - td * 7) % 3 === 0 && (pts - td * 7) / 3 <= 5) return [td, (pts - td * 7) / 3]; return [0, Math.round(pts / 3)]; };
  const share = (total, weights, d) => { const w = weights.map((x) => x * (.75 + d.next() * .5)), s = sum(w), out = w.map((x) => Math.round((total * x) / s)); out[0] += total - sum(out); return out; };
  const boxes = new WeakMap(), once = (make) => (g) => { const k = boxes.get(g) || boxes.set(g, new Map()).get(g); if (!k.has(make)) k.set(make, make(g)); return k.get(make); };
  const footballBox = once(makeFootballBox), boxscore = once(makeBoxscore);
  function makeFootballBox(g) {
    if (FEATURED_BOX[g.feature]) return FEATURED_BOX[g.feature];
    const d = dice(`${g.sport} ${g.id} box`), box = { plays: [] };
    for (const [key, home] of [['home', true], ['away', false]]) {
      const line = teamLine(g.sport, g.full ? { ...g, ...g.full } : g, home), part = g.part || 1, pts = home ? g.hs : g.as, opp = home ? g.as : g.hs, [td, fg] = touchdowns(pts), q = [0, 0, 0, 0];
      const through = Math.round(td * .62), sacks = d.int(0, 4), sackYds = sacks * d.int(5, 8);
      const passYds = Math.round(line.pass * part) + sackYds, rushYds = Math.round(line.rush * part), att = Math.max(8, Math.round(passYds / 7.1 + d.int(0, 5))), comp = Math.min(att, Math.round(att * (.6 + d.next() * .1)));
      const car = Math.max(6, Math.round(rushYds / 4.3)), [c1, c2, c3] = share(car, [6, 2.4, 1.4], d), [y1, y2, y3] = share(rushYds, [6.4, 2.2, 1.4], d);
      const yards = share(passYds, [3.4, 2.6, 2.1, 1.1, .8], d), catches = share(comp, [3, 2.5, 2.1, 1.5, .9], d), slots = ['wr', 'te', 'wr2', 'rb', 'wr3'];
      const last = Math.max(1, Math.ceil(4 * part));
      for (let i = 0; i < td + fg; i++) { const k = d.int(1, last), isTd = i < td, mins = Math.floor(d.next() * 14); q[k - 1] += isTd ? 7 : 3; box.plays.push([home ? 'h' : 'a', k, `${mins}:${String(d.int(0, 59)).padStart(2, '0')}`, isTd ? 'TD' : 'FG', isTd ? (i < through ? `{${slots[i % 3]}} ${d.int(3, 34)} yard pass from {qb}` : `{rb} ${d.int(1, 9)} yard run`) : `${d.int(24, 53)} yard field goal`]); }
      const third = d.int(10, 15);
      box[key] = { q: q.slice(0, last), pass: [comp, att, passYds, through, opp > pts ? d.int(0, 2) : d.int(0, 1), sacks, sackYds], rush: [['rb', c1, y1, td - through, clamp(d.int(9, 26), 1, Math.max(3, y1))], ['rb2', c2, y2, 0, clamp(d.int(5, 12), 1, Math.max(3, y2))], ['qb', c3, y3, 0, clamp(d.int(4, 11), 1, Math.max(3, y3))]],
        rec: slots.map((s, i) => [s, Math.max(1, catches[i]), yards[i], i < 3 ? Math.floor((through + 2 - i) / 3) : 0, Math.max(8, Math.round(yards[i] / 2.6)), Math.max(1, catches[i]) + d.int(0, 3)]),
        fg: [fg, fg + (d.next() < .2 ? 1 : 0), d.int(33, 53)], firsts: Math.round((passYds + rushYds) / 17.5), third: [Math.round(third * (.28 + d.next() * .22)), third], red: [Math.min(td, 3), Math.max(td, 1) + d.int(0, 1)], pens: [d.int(3, 8), d.int(22, 68)], poss: '30:00', lost: 0 };
    }
    const lean = Math.round((box.home.rush.reduce((s, r) => s + r[1], 0) - box.away.rush.reduce((s, r) => s + r[1], 0)) * 12), half = 1800 * (g.part || 1), clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
    box.home.poss = clock(clamp(half + lean, half * .7, half * 1.3)); box.away.poss = clock(clamp(half - lean, half * .7, half * 1.3));
    const secs = (p) => { const [m, s] = p[2].split(':').map(Number); return p[1] * 900 - (m * 60 + s); };
    box.plays.sort((a, b) => secs(a) - secs(b));
    return box;
  }
  const rating = ([c, a, y, td, int]) => { const f = (v) => clamp(v, 0, 2.375); return (((f((c / a - .3) * 5) + f((y / a - 3) * .25) + f((td / a) * 20) + f(2.375 - (int / a) * 25)) / 6) * 100).toFixed(1); };
  function makeBoxscore(g) {
    const sport = g.sport, players = [], teams = [], sides = [['away', g.away], ['home', g.home]];
    const team = (t) => ({ id: t.id, abbreviation: t.abbr, displayName: t.name, shortDisplayName: nick(t, sport), color: t.color, logo: crest(sport, t) });
    if (kind(sport) === 'football') {
      const box = footballBox(g);
      for (const [key, t] of sides) {
        const b = box[key], o = box[key === 'home' ? 'away' : 'home'], R = roster(sport, t), [c, a, y, td, int, sk, skYds] = b.pass, car = sum(b.rush, (r) => r[1]), ry = sum(b.rush, (r) => r[2]), net = y - skYds;
        const plays = a + sk + car, row = (p, stats) => ({ athlete: athlete(p), stats: stats.map(String) }), avg = (x, n) => (n ? (x / n).toFixed(1) : '0.0');
        const tds = td + sum(b.rush, (r) => r[3]), tack = dice(`${g.id} ${key} tackles`), oCar = sum(o.rush, (r) => r[1]), stops = oCar + o.pass[0];
        const def = ['mlb', 'ss', 'wlb', 'rcb', 'rde'].map((s, i) => { const n = Math.max(1, Math.round(stops * [.17, .13, .12, .09, .06][i])), solo = Math.round(n * .6); return [R[s], [n, solo, i === 4 ? Math.min(o.pass[5], 2) : i === 2 && o.pass[5] > 2 ? 1 : 0, i === 4 ? 2 : i % 2, i === 3 ? tack.int(1, 3) : i % 2, i === 4 ? tack.int(1, 3) : 0, 0]]; });
        const groups = [
          { name: 'passing', text: `${t.name} Passing`, labels: ['C/ATT', 'YDS', 'AVG', 'TD', 'INT', 'SACKS', 'RTG'], athletes: [row(R.qb, [`${c}/${a}`, y, avg(y, a), td, int, `${sk}-${skYds}`, rating(b.pass)])], totals: [`${c}/${a}`, net, avg(y, a), td, int, `${sk}-${skYds}`, rating(b.pass)].map(String) },
          { name: 'rushing', text: `${t.name} Rushing`, labels: ['CAR', 'YDS', 'AVG', 'TD', 'LONG'], athletes: b.rush.map(([s, n, yd, t2, lg]) => row(R[s], [n, yd, avg(yd, n), t2, lg])), totals: [car, ry, avg(ry, car), sum(b.rush, (r) => r[3]), Math.max(...b.rush.map((r) => r[4]))].map(String) },
          { name: 'receiving', text: `${t.name} Receiving`, labels: ['REC', 'YDS', 'AVG', 'TD', 'LONG', 'TGTS'], athletes: b.rec.map(([s, n, yd, t2, lg, tg]) => row(R[s], [n, yd, avg(yd, n), t2, lg, tg])), totals: [c, y, avg(y, c), td, Math.max(...b.rec.map((r) => r[4])), sum(b.rec, (r) => r[5])].map(String) },
          { name: 'defensive', text: `${t.name} Defense`, labels: ['TOT', 'SOLO', 'SACKS', 'TFL', 'PD', 'QB HTS', 'TD'], athletes: def.map(([p, st]) => row(p, st)), totals: [stops, Math.round(stops * .62), o.pass[5], 5, 4, 5, 0].map(String) },
          ...(o.pass[4] ? [{ name: 'interceptions', text: `${t.name} Interceptions`, labels: ['INT', 'YDS', 'TD'], athletes: [row(R.fs, [1, 14, 0]), ...(o.pass[4] > 1 ? [row(R.rcb, [o.pass[4] - 1, 8, 0])] : [])], totals: [o.pass[4], o.pass[4] > 1 ? 22 : 14, 0].map(String) }] : []),
          { name: 'kicking', text: `${t.name} Kicking`, labels: ['FG', 'PCT', 'LONG', 'XP', 'PTS'], athletes: [row(R.pk, [`${b.fg[0]}/${b.fg[1]}`, b.fg[1] ? ((100 * b.fg[0]) / b.fg[1]).toFixed(1) : '0.0', b.fg[0] ? b.fg[2] : 0, `${tds}/${tds}`, b.fg[0] * 3 + tds])], totals: [] },
        ];
        players.push({ team: team(t), statistics: groups });
        const s = (name, label, displayValue) => ({ name, label, displayValue: String(displayValue) });
        teams.push({ homeAway: key, team: team(t), statistics: [s('totalYards', 'Total Yards', net + ry), s('netPassingYards', 'Passing', net), s('rushingYards', 'Rushing', ry), s('firstDowns', '1st Downs', b.firsts), s('thirdDownEff', '3rd down efficiency', b.third.join('-')), s('redZoneAttempts', 'Red Zone (Made-Att)', b.red.join('-')), s('turnovers', 'Turnovers', int + b.lost), s('possessionTime', 'Possession', b.poss), s('totalOffensivePlays', 'Total Plays', plays), s('yardsPerPlay', 'Yards per Play', avg(net + ry, plays)), s('sacksYardsLost', 'Sacks-Yards Lost', `${sk}-${skYds}`), s('totalPenaltiesYards', 'Penalties', b.pens.join('-'))] });
      }
    } else if (kind(sport) === 'basketball') {
      for (const [key, t] of sides) {
        const home = key === 'home', L = teamLine(sport, g.full ? { ...g, ...g.full } : g, home), part = g.part || 1, pts = home ? g.hs : g.as, opp = home ? g.as : g.hs, R = roster(sport, t), d = dice(`${g.id} ${key} players`), w = [5.2, 4.4, 4, 3.4, 2.8, 2.4, 2, 1.6, 1];
        const three = Math.min(Math.round(L.three * part), Math.floor(pts / 4)), ft = Math.min(Math.round(L.ft * part), pts - three * 3), rest = pts - three * 3 - ft, two = Math.floor(rest / 2), free = ft + (rest % 2), fg = two + three, fga = Math.max(fg, Math.round(L.fga * part)), ta = Math.max(three, Math.round(L.threeA * part));
        const cols = { two: share(two, w, d), three: share(three, [4, 5, 3, 2, .4, 3, 1.4, 2, .2], d), ft: share(free, w, d), reb: share(Math.round(L.reb * part), [2, 2, 3.4, 3.6, 4.6, 1.4, 2, 1, 1.8], d), ast: share(Math.round(L.ast * part), [5, 3.4, 2, 1.6, 1.4, 2.4, 1, 1.2, .4], d), tov: share(Math.round(L.tov * part), w, d), stl: share(Math.round(L.stl * part), [2, 2, 1.4, 1, .6, 1, .8, .8, .3], d), blk: share(Math.round(L.blk * part), [.3, .4, 1, 1.2, 3, .2, .6, .2, 1], d) };
        const miss2 = share(Math.max(0, fga - ta - two), w, d), miss3 = share(Math.max(0, ta - three), [4, 5, 3, 2, .4, 3, 1.4, 2, .2], d), minutes = [35, 34, 33, 31, 28, 25, 22, 18, 14];
        const lines = Object.values(R).map((p, i) => { const z = (v) => Math.max(0, v), m2 = z(cols.two[i]), m3 = z(cols.three[i]), f = z(cols.ft[i]), rb = z(cols.reb[i]), or = Math.round(rb * .24); return { athlete: athlete(p), starter: i < 5, didNotPlay: false, stats: [Math.max(2, Math.round(minutes[i] * part * (sport === 'cbb' ? .83 : 1))), m2 * 2 + m3 * 3 + f, `${m2 + m3}-${m2 + m3 + z(miss2[i]) + z(miss3[i])}`, `${m3}-${m3 + z(miss3[i])}`, `${f}-${f + (i % 3 === 1 ? 1 : 0)}`, rb, z(cols.ast[i]), z(cols.tov[i]), z(cols.stl[i]), z(cols.blk[i]), or, rb - or, 1 + (i * 7) % 4, `${pts >= opp ? '+' : '-'}${1 + (i * 5) % 11}`].map(String) }; });
        const fta = free + 3, reb = sum(cols.reb), or = Math.round(reb * .24), s = (name, label, v) => ({ name, label, displayValue: String(v) });
        players.push({ team: team(t), statistics: [{ names: [], labels: ['MIN', 'PTS', 'FG', '3PT', 'FT', 'REB', 'AST', 'TO', 'STL', 'BLK', 'OREB', 'DREB', 'PF', '+/-'], athletes: lines, totals: ['', pts, `${fg}-${fga}`, `${three}-${ta}`, `${free}-${fta}`, reb, sum(cols.ast), sum(cols.tov), sum(cols.stl), sum(cols.blk), or, reb - or, 18, ''].map(String) }] });
        teams.push({ homeAway: key, team: team(t), statistics: [s('fieldGoalsMade-fieldGoalsAttempted', 'FG', `${fg}-${fga}`), s('fieldGoalPct', 'Field Goal %', Math.round((100 * fg) / fga)), s('threePointFieldGoalsMade-threePointFieldGoalsAttempted', '3PT', `${three}-${ta}`), s('threePointFieldGoalPct', 'Three Point %', Math.round((100 * three) / Math.max(1, ta))), s('totalRebounds', 'Rebounds', reb), s('assists', 'Assists', sum(cols.ast)), s('steals', 'Steals', sum(cols.stl)), s('turnovers', 'Turnovers', sum(cols.tov))] });
      }
    } else {
      for (const [key, t] of sides) {
        const home = key === 'home', runs = home ? g.hs : g.as, against = home ? g.as : g.hs, R = roster(sport, t), d = dice(`${g.id} ${key} bats`), hits = runs + d.int(3, 6), order = ['cf', 'sh', 'dh', 'b1', 'rf', 'b3', 'lf', 'ca', 'b2'], h = share(hits, [3, 3, 3, 3, 2.6, 2.4, 2.2, 2, 1.8], d), rs = share(runs, [3, 3, 2.6, 2.4, 2, 1.6, 1.6, 1.2, 1.4], d), rbi = share(runs, [1.6, 2, 3, 3.4, 2.8, 2, 1.8, 1.2, 1], d), oppHits = against + d.int(3, 6);
        const z = (v) => Math.max(0, v), bats = order.map((s, i) => { const ab = Math.max(4, z(h[i])), hr = i === 3 && runs > 2 ? 1 : 0; return { athlete: athlete(R[s]), starter: true, stats: [`${z(h[i])}-${ab}`, ab, z(rs[i]), z(h[i]), z(rbi[i]), hr, i % 3 === 0 ? 1 : 0, (i * 5) % 3, 14 + ((i * 7) % 9), `.${240 + ((i * 37) % 62)}`, `.${310 + ((i * 23) % 60)}`, `.${390 + ((i * 41) % 120)}`].map(String) }; });
        const ab = sum(bats, (b) => +b.stats[1]), ip = home ? 9 : against > runs ? 8 : 9, sp = roster(sport, t)[`sp${1 + (hash(g.id) % 5)}`], ks = d.int(6, 11);
        const arms = [[sp, '6.0', Math.round(oppHits * .7), Math.round(against * .7), 1, ks - 3, 91], [R.rp1, `${ip - 7}.0`, oppHits - Math.round(oppHits * .7), against - Math.round(against * .7), 1, 2, 18], [R.cp, '1.0', 0, 0, 0, 1, 13]].map(([p, inn, hh, rr, bb, k, pc], i) => ({ athlete: athlete(p), starter: i === 0, stats: [inn, hh, rr, rr, bb, k, i ? 0 : 1, `${pc}-${Math.round(pc * .65)}`, ['3.42', '3.05', '2.61'][i], pc].map(String) }));
        players.push({ team: team(t), statistics: [{ type: 'batting', labels: ['H-AB', 'AB', 'R', 'H', 'RBI', 'HR', 'BB', 'K', '#P', 'AVG', 'OBP', 'SLG'], athletes: bats, totals: [`${hits}-${ab}`, ab, runs, hits, runs, runs > 2 ? 1 : 0, 3, 8, 150, '', '', ''].map(String) }, { type: 'pitching', labels: ['IP', 'H', 'R', 'ER', 'BB', 'K', 'HR', 'PC-ST', 'ERA', 'PC'], athletes: arms, totals: [`${ip}.0`, oppHits, against, against, 2, ks, 1, '122-79', '', 122].map(String) }] });
        teams.push({ homeAway: key, team: team(t), statistics: [{ name: 'batting', displayName: 'Batting', stats: [{ name: 'runs', displayValue: String(runs) }, { name: 'hits', displayValue: String(hits) }] }] });
      }
    }
    return { teams, players };
  }
  /* Points by period, adding up to the score. */
  function periods(g) {
    const kindOf = kind(g.sport);
    if (kindOf === 'football') { const b = footballBox(g); return { home: b.home.q, away: b.away.q }; }
    const n = g.sport === 'nba' ? 4 : g.sport === 'cbb' ? 2 : 9, played = Math.max(1, Math.ceil(n * (g.part || 1))), d = dice(`${g.id} periods`), out = {};
    for (const key of ['home', 'away']) {
      const pts = key === 'home' ? g.hs : g.as;
      if (kindOf === 'baseball') { const line = Array(played).fill(0); for (let i = 0; i < pts; i++) line[d.int(0, played - 1)]++; out[key] = line; } else out[key] = share(pts, Array(played).fill(1), { next: () => .4 + d.next() * .2 });
    }
    return out;
  }


  /* ------------------------------------------------------- ESPN payloads */
  const RANKED = { cfb: 1, cbb: 1 };
  const rank = (sport, t) => { const i = TEAMS[sport].indexOf(t); return RANKED[sport] && i < 25 ? i + 1 : 99; };
  const teamPayload = (sport, t) => ({ id: t.id, uid: `sample:${sport}:${t.id}`, slug: t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), location: t.name.replace(` ${nick(t, 'nfl')}`, ''), name: nick(t, 'nfl'), abbreviation: t.abbr, displayName: t.name, shortDisplayName: RANKED[sport] ? t.name.replace(/ (Buckeyes|Fighting Irish|Nittany Lions|Huskies|Wildcats)$/, '') : nick(t, sport), color: t.color, alternateColor: 'ffffff', logo: crest(sport, t), logos: [{ href: crest(sport, t), width: 500, height: 500, rel: ['full', 'default'] }] });
  const zone = (ms) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' }).formatToParts(new Date(ms)).find((x) => x.type === 'timeZoneName').value;
  const clockText = (ms) => new Date(ms).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
  function progress(g) {
    if (g.feature === 'live') return { period: 3, clock: '7:32', text: '7:32 - 3rd' };
    const f = g.part || 0, spec = { nba: [4, 12], cbb: [2, 20], cfb: [4, 15], nfl: [4, 15], mlb: [9, 0] }[g.sport], period = Math.min(spec[0], Math.floor(f * spec[0]) + 1);
    if (g.sport === 'mlb') return { period, clock: '0:00', text: `${(f * 9) % 1 < .5 ? 'Top' : 'Bot'} ${ordinal(period)}` };
    const left = Math.max(1, Math.round((1 - (f * spec[0] - (period - 1))) * spec[1] * 60)), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    return { period, clock, text: `${clock} - ${g.sport === 'cbb' ? `${ordinal(period)} Half` : ordinal(period)}` };
  }
  function statusPayload(g) {
    if (g.state === 'post') return { clock: 0, displayClock: '0:00', period: { mlb: 9, cbb: 2 }[g.sport] || 4, type: { id: '3', name: 'STATUS_FINAL', state: 'post', completed: true, description: 'Final', detail: 'Final', shortDetail: 'Final' } };
    if (g.state === 'in') { const p = progress(g); return { displayClock: p.clock, period: p.period, type: { id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false, description: 'In Progress', detail: p.text, shortDetail: p.text } }; }
    const e = eastern(g.start), when = `${clockText(g.start)} ${zone(g.start)}`;
    return { clock: 0, displayClock: '0:00', period: 0, type: { id: '1', name: 'STATUS_SCHEDULED', state: 'pre', completed: false, description: 'Scheduled', detail: `${new Date(g.start).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'long', day: 'numeric' })} at ${when}`, shortDetail: `${e.month}/${e.day} - ${when}` } };
  }
  const LIVE = { possession: '2', yardLine: 62, down: 2, distance: 6, shortDownDistanceText: '2nd & 6', downDistanceText: '2nd & 6 at KC 38', possessionText: 'KC 38', isRedZone: false, homeTimeouts: 3, awayTimeouts: 2 };
  const LIVE_WIN = .64;
  function situation(g) {
    if (g.state !== 'in') return undefined;
    if (g.feature === 'live') return { ...LIVE, lastPlay: { id: '1', type: { text: 'Rush' }, text: `${short(NAMED.BUF.rb)} run up the middle for 4 yards to the KC 38.`, probability: { homeWinPercentage: LIVE_WIN, awayWinPercentage: 1 - LIVE_WIN, tiePercentage: 0 }, drive: { description: '6 plays, 37 yards, 3:33', start: { yardLine: 25, text: 'BUF 25' }, end: { yardLine: 62, text: 'KC 38' }, timeElapsed: { displayValue: '3:33' } } } };
    if (g.sport === 'mlb') { const H = roster('mlb', g.home), A = roster('mlb', g.away); return { balls: 1, strikes: 2, outs: 1, onFirst: true, onSecond: false, onThird: false, pitcher: { athlete: athlete(H.sp1) }, batter: { athlete: athlete(A.cf) }, lastPlay: { text: 'Foul ball.' } }; }
    if (kind(g.sport) === 'football') return { possession: g.home.id, yardLine: 44, down: 1, distance: 10, shortDownDistanceText: '1st & 10', downDistanceText: `1st & 10 at ${g.home.abbr} 44`, possessionText: `${g.home.abbr} 44`, isRedZone: false, lastPlay: { text: `${short(roster(g.sport, g.home).rb.name)} run for 6 yards.`, probability: { homeWinPercentage: .55 } } };
    return { lastPlay: { text: `${roster(g.sport, g.home).g1.name} makes a jump shot.` } };
  }
  function competitor(W, g, key, full) {
    const home = key === 'home', t = home ? g.home : g.away, before = g.state === 'post' ? g.start + 1 : g.start, rec = g.type === 1 ? null : record(W, g.sport, t, before), r = rank(g.sport, t), pts = home ? g.hs : g.as, opp = home ? g.as : g.hs, line = g.state === 'pre' ? null : periods(g)[key];
    const records = rec ? [{ name: 'overall', abbreviation: 'Any', type: 'total', summary: rec.text, displayValue: rec.text }, { name: 'Home', type: 'home', summary: `${rec.hw}-${rec.hl}`, displayValue: `${rec.hw}-${rec.hl}` }, { name: 'Road', type: 'road', summary: `${rec.rw}-${rec.rl}`, displayValue: `${rec.rw}-${rec.rl}` }] : [];
    return { id: t.id, homeAway: key, order: home ? 0 : 1, ...(g.state !== 'pre' ? { score: String(pts) } : full ? {} : { score: '0' }), ...(g.state === 'post' ? { winner: pts > opp } : {}), ...(r < 99 ? { curatedRank: { current: r } } : {}), ...(full ? { rank: r < 99 ? r : undefined, record: records } : { records }), ...(line ? { linescores: line.map((v, i) => ({ value: v, displayValue: String(v), period: i + 1 })) } : {}),
      ...(g.sport === 'mlb' ? { probables: [{ name: 'probableStartingPitcher', athlete: athlete(roster('mlb', t)[`sp${1 + (hash(g.id) % 5)}`]), statistics: [{ name: 'ERA', abbreviation: 'ERA', displayValue: (3.1 + (hash(t.abbr + g.id) % 160) / 100).toFixed(2) }, { name: 'wins', abbreviation: 'W', displayValue: '11' }, { name: 'losses', abbreviation: 'L', displayValue: '7' }, { name: 'WHIP', abbreviation: 'WHIP', displayValue: '1.18' }, { name: 'inningsPitched', abbreviation: 'IP', displayValue: '142.1' }] }] } : {}),
      team: teamPayload(g.sport, t) };
  }
  function competition(W, g, full) {
    return { id: g.id, date: iso(g.start), neutralSite: !!g.neutral, status: statusPayload(g), type: { id: '1', abbreviation: g.bowl ? 'BOWL' : 'STD' }, venue: { fullName: g.venue || `${g.home.name.split(' ')[0]} Stadium`, indoor: !!g.indoor, address: { city: g.city || g.home.name.split(' ')[0], state: g.region || '' } }, notes: g.bowl ? [{ type: 'event', headline: g.bowl }] : [],
      geoBroadcasts: g.tv ? [{ type: { shortName: 'TV' }, media: { shortName: g.tv } }] : [], broadcasts: g.tv ? [{ market: 'national', names: [g.tv] }] : [], competitors: [competitor(W, g, 'home', full), competitor(W, g, 'away', full)], ...(full ? {} : { odds: [oddsPayload(g, g.state === 'pre' ? W.now - 4 * MIN : g.start - 6 * MIN)], ...(situation(g) ? { situation: situation(g) } : {}) }) };
  }
  const season = (g) => ({ year: g.year, type: g.type, slug: g.type === 3 ? 'post-season' : 'regular-season' });
  const eventPayload = (W, g) => ({ id: g.id, uid: `sample:${g.id}`, date: iso(g.start), name: `${g.away.name} at ${g.home.name}`, shortName: `${g.away.abbr} @ ${g.home.abbr}`, season: season(g), ...(g.week ? { week: { number: g.week } } : {}), status: statusPayload(g), competitions: [competition(W, g)] });
  function board(W, sport, q) {
    const L = W.leagues[sport], dates = q.get('dates'), n = Number(q.get('week')), type = Number(q.get('seasontype')) || null;
    let games, week = sport === 'nfl' ? W.cal.week : W.cfb?.week;
    if (n) { const from = dates && Number(dates.slice(0, 4)) === L.year - 1 ? lastSeason(W, sport) : L; games = from.games.filter((g) => g.week === n && (!type || g.type === type)); week = n; }
    else if (dates) { const [a, b = a] = dates.split('-'); games = L.games.filter((g) => dayKey(g.start) >= a.padEnd(8, '0') && dayKey(g.start) <= b.padEnd(8, '9')); }
    else games = sport === 'nfl' ? L.games.filter((g) => g.week === W.cal.week && g.type === 2) : sport === 'cfb' ? [W.cfb].filter(Boolean) : L.games.filter((g) => dayKey(g.start) === sportsDay(W.now));
    games = games.slice(0, Number(q.get('limit')) || 1000);
    const kindOf = games[0]?.type || (sport === 'cfb' && W.cfb?.type) || 2;
    return { leagues: [{ id: sport, name: LABEL[sport], season: { year: L.year, type: { type: kindOf, name: kindOf === 3 ? 'Postseason' : 'Regular Season' } } }], season: { type: kindOf, year: L.year }, ...(week ? { week: { number: week } } : {}), events: games.map((g) => eventPayload(W, g)) };
  }
  const gameInfo = (g) => ({ venue: { fullName: g.venue || '', indoor: !!g.indoor, address: { city: g.city || '', state: g.region || '' } }, attendance: g.state === 'post' ? 68214 : undefined, ...(kind(g.sport) === 'football' ? { weather: g.indoor ? { temperature: 70, windSpeed: 0, precipitation: 0 } : { temperature: [36, 38, 47, 58, 66, 75, 82, 80, 71, 59, 48, 41][eastern(g.start).month - 1], windSpeed: 5 + hash(g.id) % 7, precipitation: 10 * (hash(g.id) % 3) } } : {}) });
  function summary(W, sport, id, opts) {
    const g = W.game.get(`${sport}:${id}`) || Object.values(W.past || {}).map((w) => w.game.get(`${sport}:${id}`)).find(Boolean);
    if (!g) return { header: { id: String(id), competitions: [] }, boxscore: { teams: [], players: [] } };
    const H = roster(sport, g.home), A = roster(sport, g.away), foot = kind(sport) === 'football', home = saved(W, opts).find((r) => r.event_id === g.id && r.market === 'moneyline');
    const p = home ? (home.selection_home ? home.model_probability : 1 - home.model_probability) : g.odds.p, box = g.state === 'pre' ? null : boxscore(g), s = situation(g);
    const names = { h: H, a: A }, plays = box && foot ? footballBox(g).plays : [];
    let hs = 0, as = 0;
    return {
      header: { id: g.id, season: season(g), week: g.week, competitions: [competition(W, g, true)] },
      gameInfo: gameInfo(g),
      pickcenter: [oddsPayload(g, g.state === 'pre' ? W.now - 4 * MIN : g.start - 6 * MIN)], odds: [oddsPayload(g)],
      predictor: { header: 'Matchup Predictor', homeTeam: { id: g.home.id, gameProjection: (100 * p).toFixed(1) }, awayTeam: { id: g.away.id, gameProjection: (100 * (1 - p)).toFixed(1) } },
      boxscore: box || { teams: [{ homeAway: 'away', team: teamPayload(sport, g.away), statistics: [] }, { homeAway: 'home', team: teamPayload(sport, g.home), statistics: [] }], players: [] },
      leaders: foot ? [[g.home, H], [g.away, A]].map(([t, R]) => ({ team: teamPayload(sport, t), leaders: [['passingYards', 'Passing Yards', R.qb], ['rushingYards', 'Rushing Yards', R.rb], ['receivingYards', 'Receiving Yards', R.wr]].map(([name, displayName, who], i) => ({ name, displayName, leaders: [{ displayValue: ['248 YDS, 2 TD', '81 YDS, 1 TD', '77 YDS'][i], athlete: athlete(who) }] })) })) : [],
      injuries: [g.home, g.away].map((t) => ({ team: teamPayload(sport, t), injuries: injuryList(W, sport, t) })),
      ...(s ? { situation: s } : {}), ...(g.state === 'in' && foot ? { winprobability: [{ homeWinPercentage: g.feature === 'live' ? LIVE_WIN : .55, playId: '1' }], drives: { current: { description: '6 plays, 37 yards', start: { yardLine: g.feature === 'live' ? 25 : 30 }, end: { yardLine: g.feature === 'live' ? 62 : 44 }, team: teamPayload(sport, g.home), plays: [] }, previous: [] } } : {}),
      scoringPlays: plays.map(([side, quarter, clock, what, text], i) => { const pts = what === 'TD' ? 7 : 3; if (side === 'h') hs += pts; else as += pts; const R = names[side]; return { id: String(i + 1), type: { id: what === 'TD' ? '67' : '59', text: what === 'TD' ? 'Touchdown' : 'Field Goal Good' }, text: text.replace(/\{(\w+)\}/g, (_, slot) => R[slot].name).replace(/^(\d+ yard field goal)/, `${R.pk.name} $1`), homeScore: hs, awayScore: as, period: { number: quarter }, clock: { displayValue: clock }, team: teamPayload(sport, side === 'h' ? g.home : g.away), scoringType: { name: what === 'TD' ? 'touchdown' : 'field-goal', displayName: what === 'TD' ? 'Touchdown' : 'Field Goal', abbreviation: what } }; }),
      news: { articles: [] }, article: undefined,
    };
  }
  function injuryList(W, sport, t) {
    const d = dice(`${sport} ${t.abbr} injuries`), R = roster(sport, t), slots = { football: ['te2', 'wlb', 'rg', 'rcb'], basketball: ['c2', 'g4'], baseball: ['rp3', 'lf'] }[kind(sport)];
    return slots.slice(0, d.int(1, slots.length)).map((slot, i) => { const status = ['Questionable', 'Out', 'Questionable', 'Doubtful'][(i + d.int(0, 1)) % 4]; return { id: personId(`${t.abbr}${slot}`), status, date: iso(W.now - (20 + i * 9) * HOUR), type: { description: status.toLowerCase(), abbreviation: status[0] }, athlete: { ...athlete(R[slot]), links: [] }, details: { type: ['Ankle', 'Knee', 'Hamstring', 'Shoulder'][i % 4], returnDate: dayDash(W.now + 6 * DAY) }, shortComment: `${R[slot].name} was limited in practice (${['ankle', 'knee', 'hamstring', 'shoulder'][i % 4]}).`, longComment: `${R[slot].name} was limited in practice (${['ankle', 'knee', 'hamstring', 'shoulder'][i % 4]}). Sample report.` }; });
  }
  function schedule(W, sport, t, q) {
    const L = W.leagues[sport], want = Number(q.get('season')) || L.year, from = want === L.year ? L : want === L.year - 1 ? lastSeason(W, sport) : null, type = Number(q.get('seasontype')) || null, world = from === L ? W : from && Object.values(W.past).find((w) => w.leagues[sport] === from);
    const games = (from ? from.of.get(t.id) : []).filter((g) => !type || g.type === type);
    return { team: teamPayload(sport, t), season: { year: want, type: type || 2 }, requestedSeason: { year: want, type: type || 2 }, events: games.map((g) => ({ id: g.id, date: iso(g.start), name: `${g.away.name} at ${g.home.name}`, shortName: `${g.away.abbr} @ ${g.home.abbr}`, season: { year: g.year }, seasonType: { id: String(g.type), type: g.type, name: g.type === 3 ? 'Postseason' : 'Regular Season' }, ...(g.week ? { week: { number: g.week, text: `Week ${g.week}` } } : {}),
      competitions: [{ id: g.id, date: iso(g.start), neutralSite: !!g.neutral, status: statusPayload(g), broadcasts: g.tv ? [{ media: { shortName: g.tv } }] : [], competitors: ['home', 'away'].map((key) => { const o = key === 'home' ? g.home : g.away, pts = key === 'home' ? g.hs : g.as; return { id: o.id, homeAway: key, ...(g.state === 'post' ? { winner: pts > (key === 'home' ? g.as : g.hs) } : {}), team: teamPayload(sport, o), ...(g.state === 'pre' ? {} : { score: { value: pts, displayValue: String(pts) } }), record: world && g.state === 'post' && kind(sport) !== 'baseball' ? [{ type: 'total', displayValue: record(world, sport, o, g.start + 1).text }] : [] }; }) }] })) };
  }
  function table2(W, sport) {
    return TEAMS[sport].map((t) => ({ t, r: record(W, sport, t) })).map((x) => ({ ...x, pct: x.r.gp ? x.r.w / x.r.gp : 0, diff: x.r.pf - x.r.pa })).sort((a, b) => b.pct - a.pct || b.diff - a.diff);
  }
  function standings(W, sport, q) {
    const L = W.leagues[sport], want = Number(q.get('season')) || L.year;
    let world = W; if (want === L.year - 1) { lastSeason(W, sport); world = Object.values(W.past).find((w) => w.leagues[sport].year === want); }
    const rows = table2(world, sport), seeds = new Map(), conf = (t) => (sport === 'nfl' ? t.group.slice(0, 3) : sport === 'mlb' ? t.group.replace(/ \w+$/, '') : t.group);
    for (const c of new Set(rows.map((x) => conf(x.t)))) {
      const list = rows.filter((x) => conf(x.t) === c), winners = sport === 'nfl' || sport === 'mlb' ? [...new Set(list.map((x) => x.t.group))].map((g) => list.find((x) => x.t.group === g)) : [];
      [...list.filter((x) => winners.includes(x)), ...list.filter((x) => !winners.includes(x))].forEach((x, i) => seeds.set(x.t.id, i + 1));
    }
    const entry = (x, top) => { const st = (name, value, displayValue = String(value)) => ({ name, type: name.toLowerCase(), abbreviation: name, value, displayValue }), gb = ((top.r.w - x.r.w) + (x.r.l - top.r.l)) / 2;
      return { team: teamPayload(sport, x.t), stats: [st('wins', x.r.w), st('losses', x.r.l), st('ties', 0), st('winPercent', x.pct, x.pct.toFixed(3).replace(/^0/, '')), st('gamesBehind', gb, gb ? String(gb) : '-'), st('playoffSeed', seeds.get(x.t.id)), st('pointsFor', x.r.pf), st('pointsAgainst', x.r.pa), st('pointDifferential', x.diff, `${x.diff > 0 ? '+' : ''}${x.diff}`), st('differential', x.r.gp ? r1(x.diff / x.r.gp) : 0), st('gamesPlayed', x.r.gp), st('streak', x.r.streak, `${x.r.streak < 0 ? 'L' : 'W'}${Math.abs(x.r.streak)}`), { name: 'overall', type: 'total', summary: x.r.text, displayValue: x.r.text }] }; };
    const node = (name, list) => ({ name, abbreviation: name, standings: { season: want, seasonType: 2, entries: list.map((x) => entry(x, list[0])) } });
    const groups = [...new Set(TEAMS[sport].map((t) => t.group))], confs = [...new Set(TEAMS[sport].map(conf))];
    const title = (c) => (c === 'AFC' ? 'American Football Conference' : c === 'NFC' ? 'National Football Conference' : sport === 'nba' ? `${c} Conference` : c);
    return { name: LABEL[sport], season: { year: want }, children: sport === 'nfl' || sport === 'mlb' ? confs.map((c) => ({ name: title(c), abbreviation: c, children: groups.filter((g) => g.startsWith(c)).map((g) => node(g, rows.filter((x) => x.t.group === g))) })) : confs.map((c) => ({ ...node(title(c), rows.filter((x) => conf(x.t) === c)), abbreviation: c })) };
  }
  function rankings(W, sport) {
    const list = (name, shortName) => ({ id: '1', name, shortName, type: 'ap', occurrence: { number: W.cfb?.week || 1, displayValue: W.cfb?.type === 3 ? 'Final regular season' : `Week ${W.cfb?.week || 1}` }, season: { year: W.leagues[sport].year },
      ranks: TEAMS[sport].slice(0, 25).map((t, i) => ({ current: i + 1, previous: clamp(i + 1 + [0, 1, -1, 0, 2, -2, 0][i % 7], 1, 25), points: 1550 - i * 57, firstPlaceVotes: i === 0 ? 51 : i === 1 ? 9 : i === 2 ? 2 : 0, recordSummary: record(W, sport, t).text, team: teamPayload(sport, t) })), others: TEAMS[sport].slice(25, 30).map((t, i) => ({ points: 96 - i * 14, team: teamPayload(sport, t), recordSummary: record(W, sport, t).text })) });
    return { rankings: [list('AP Top 25', 'AP Poll')] };
  }
  function depth(W, sport, t, at, core) {
    const R = roster(sport, t), group = (name, slots) => ({ id: name, name, positions: Object.fromEntries(slots.map(([key, ...people]) => { const [, abbr, title] = POSITIONS[kind(sport)].find((x) => x[0] === people[0]); return [key, { position: { abbreviation: abbr, displayName: title, name: title }, athletes: people.map((x, i) => (core ? { slot: i + 1, rank: i + 1, athlete: { $ref: `https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/seasons/${W.cal.year}/athletes/${R[x].id}`, ...athlete(R[x]) } } : { ...athlete(R[x]) })) }]; })) });
    const charts = [group('Base 4-3 D', [['lde', 'lde'], ['ldt', 'ldt'], ['rdt', 'rdt'], ['rde', 'rde'], ['wlb', 'wlb'], ['mlb', 'mlb'], ['slb', 'slb'], ['lcb', 'lcb'], ['rcb', 'rcb'], ['ss', 'ss'], ['fs', 'fs']]), group('Special Teams', [['pk', 'pk'], ['p', 'p']]), group('3WR 1TE', [['qb', 'qb', 'qb2'], ['rb', 'rb', 'rb2'], ['wr1', 'wr'], ['wr2', 'wr2'], ['wr3', 'wr3'], ['te', 'te', 'te2'], ['lt', 'lt'], ['lg', 'lg'], ['c', 'c'], ['rg', 'rg'], ['rt', 'rt']])];
    return core ? { count: 3, items: charts } : { timestamp: iso(at), status: 'success', season: { year: W.cal.year, type: 2 }, team: { id: t.id, abbreviation: t.abbr, displayName: t.name }, depthchart: charts };
  }
  const injuries = (W, sport, at) => ({ timestamp: iso(at), status: 'success', season: { year: W.leagues[sport].year, type: 2 }, injuries: TEAMS[sport].map((t) => ({ id: t.id, displayName: t.name, injuries: injuryList(W, sport, t) })) });
  function rosterPayload(sport, t) {
    const R = Object.values(roster(sport, t)), full = (p) => ({ ...athlete(p), firstName: p.name.split(' ')[0], lastName: p.name.split(' ').slice(1).join(' '), age: p.age, displayHeight: `6' ${p.age % 6}"`, displayWeight: `${kind(sport) === 'football' ? 205 + (p.age * 7) % 90 : 190 + (p.age * 5) % 45} lbs`, experience: { years: p.years }, college: { name: 'Sample State' }, status: { type: 'active', name: 'Active' }, injuries: [] });
    const groups = kind(sport) === 'football' ? [['offense', R.slice(0, 14)], ['defense', R.slice(14, 25)], ['specialTeam', R.slice(25)]] : kind(sport) === 'baseball' ? [['Pitchers', R.slice(0, 9)], ['Catchers', R.slice(9, 10)], ['Infielders', R.slice(10, 14)], ['Outfielders', R.slice(14, 17)], ['Designated Hitter', R.slice(17)]] : [['players', R]];
    return { timestamp: iso(0), team: teamPayload(sport, t), season: { year: 0 }, coach: [], athletes: groups.map(([position, items]) => ({ position, items: items.map(full) })) };
  }
  function teamDetail(W, sport, t) {
    const r = record(W, sport, t), rows = table2(W, sport).filter((x) => x.t.group === t.group), place = rows.findIndex((x) => x.t === t) + 1, next = W.leagues[sport].of.get(t.id).filter((g) => g.state !== 'post').slice(0, 1), st = (name, value) => ({ name, value });
    const item = (type, summary2, stats = []) => ({ type, description: type, summary: summary2, stats });
    return { team: { ...teamPayload(sport, t), record: { items: [item('total', r.text, [st('wins', r.w), st('losses', r.l), st('gamesPlayed', r.gp), st('streak', r.streak), st('pointsFor', r.pf), st('pointsAgainst', r.pa), st('differential', r.gp ? r1((r.pf - r.pa) / r.gp) : 0), st('pointDifferential', r.pf - r.pa)]), item('home', `${r.hw}-${r.hl}`), item('road', `${r.rw}-${r.rl}`)] }, standingSummary: `${ordinal(place)} in ${t.group}`, nextEvent: next.map((g) => eventPayload(W, g)), links: [] } };
  }
  function news(W, sport, t) {
    const L = W.leagues[sport], recent = finals(W, sport, t?.id ?? null).slice(-7).reverse(), list = [];
    const put = (headline, description, ago) => list.push({ id: hash(headline), type: 'Story', headline, description, story: `<p>${description}</p><p>This is a sample story, written so the page has something to show. No real reporting is quoted here.</p>`, published: iso(W.now - ago * HOUR), lastModified: iso(W.now - ago * HOUR), images: [], links: { web: { href: 'https://www.espn.com/' } }, categories: t ? [{ type: 'team', teamId: Number(t.id), description: t.name }] : [] });
    recent.forEach((g, i) => { const home = g.hs > g.as, w = home ? g.home : g.away, l = home ? g.away : g.home; put(`${w.name} beat ${l.name} ${Math.max(g.hs, g.as)}-${Math.min(g.hs, g.as)}`, `${w.name} moved to ${record(W, sport, w, g.start + 1).text} with a win over ${l.name}.`, 3 + i * 5); });
    if (!list.length) put(`${t ? t.name : LABEL[sport]}: what to know before the season`, 'A short preview of the schedule ahead.', 4);
    const next = L.games.find((g) => g.state === 'pre' && (!t || g.home === t || g.away === t));
    if (next) put(`Preview: ${next.away.name} at ${next.home.name}`, `Kickoff details, the current line (${next.odds.details}) and the matchups to watch.`, 2);
    return { header: `${LABEL[sport]} News`, articles: list };
  }
  /* The three-times-a-day evidence file: season averages, league ranks, recent finals. */
  function evidence(W) {
    const at = W.now - 5 * HOUR, stamp = iso(at), leagues = {}, queries = [];
    for (const sport of ['nfl', 'nba']) {
      const L = finals(W, sport).length ? W.leagues[sport] : lastSeason(W, sport), done = L.games.filter((g) => g.state === 'post'), agg = new Map(TEAMS[sport].map((t) => [t.id, { n: 0 }]));
      const bump = (o, k, v) => { o[k] = (o[k] || 0) + v; };
      for (const g of done) for (const home of [true, false]) {
        const own = agg.get((home ? g.home : g.away).id), foe = agg.get((home ? g.away : g.home).id), line = featuredLine(g, home) || teamLine(sport, g, home), pts = home ? g.hs : g.as;
        own.n++; bump(own, 'pts', pts); bump(foe, 'dPts', pts);
        for (const [k, v] of Object.entries(line)) { bump(own, k, v); bump(foe, 'd_' + k, v); }
      }
      const spec = sport === 'nfl' ? [['Points - Offensive', 'pts', 1], ['Total Yards - Offensive', 'yards', 1], ['Passing Yards - Offensive', 'pass', 1], ['Rushing Yards - Offensive', 'rush', 1], ['Points - Defensive', 'dPts', -1], ['Total Yards - Defensive', 'd_yards', -1], ['Passing Yards - Defensive', 'd_pass', -1], ['Rushing Yards - Defensive', 'd_rush', -1]]
        : [['PPG', 'pts', 1], ['FG (%)', (o) => (100 * o.fg) / o.fga, 1], ['3PT FG', 'three', 1], ['3PT FG (%)', (o) => (100 * o.three) / o.threeA, 1], ['Rebounds', 'reb', 1], ['Offensive Rebounds', 'oreb', 1], ['Assists', 'ast', 1], ['Steals', 'stl', 1], ['Turnovers', 'tov', -1], ['Effective Field Goal (%)', (o) => (100 * (o.fg + .5 * o.three)) / o.fga, 1]];
      const stats = new Map(TEAMS[sport].map((t) => [t.id, []]));
      for (const [label, key, dir] of spec) {
        const vals = TEAMS[sport].map((t) => { const o = agg.get(t.id); return [t.id, r1(typeof key === 'function' ? key(o) : o[key] / Math.max(1, o.n)) || 0]; }).sort((a, b) => dir * (b[1] - a[1]));
        vals.forEach(([id, value], i) => stats.get(id).push({ label, value, rank: ordinal(i + 1), percent: r1((100 * (vals.length - i)) / vals.length), isPercentage: typeof key === 'function' }));
      }
      const ahead = W.features.filter((g) => g.sport === sport && g.state !== 'post'); // only games that have a saved forecast
      const games = [...done, ...ahead].map((g) => { const f = g.state === 'post', side = (t, score) => ({ abbr: t.abbr, name: nick(t, sport), score: f ? score : 0 }), h = f && (featuredLine(g, true) || teamLine(sport, g, true)), a = f && (featuredLine(g, false) || teamLine(sport, g, false)), rows = sport === 'nfl' ? [['Total Yards', 'yards'], ['Passing Yards', 'pass'], ['Rushing Yards', 'rush']] : [['Field Goals Made', 'fg'], ['3 Pointers Made', 'three'], ['Free Throws Made', 'ft'], ['Rebounds', 'reb'], ['Offensive Rebound', 'oreb'], ['Assists', 'ast'], ['Steals', 'stl'], ['Blocks', 'blk'], ['Turnovers', 'tov']]; return { id: g.id, start: iso(g.start).replace('.000', ''), status: f ? 'Final' : 'Upcoming', observedAt: stamp, away: side(g.away, g.as), home: side(g.home, g.hs), ...(f ? { stats: rows.map(([label, k]) => ({ label, home: h[k], away: a[k] })) } : {}) }; });
      leagues[sport] = { teams: TEAMS[sport].map((t) => ({ abbr: t.abbr, name: nick(t, sport), id: Number(t.id), logo: crest(sport, t), color: `#${t.color}`, observedAt: stamp, stats: stats.get(t.id) })), games };
      queries.push({ league: sport, source: 'ESPN public scoreboard API', start: games[0]?.start, end: games.at(-1)?.start, observedAt: stamp, note: 'Sample season', requestId: `sample-${sport}`, count: games.length });
    }
    return { schemaVersion: 1, source: 'ESPN public scoreboard API', kind: 'dated-snapshot', capturedAt: stamp, queries, leagues };
  }
  function featuredLine(g, home) {
    if (g.feature !== 'final') return null;
    const b = FEATURED_BOX.final[home ? 'home' : 'away'], pass = b.pass[2] - b.pass[6], rush = sum(b.rush, (r) => r[2]);
    return { pass, rush, yards: pass + rush };
  }
  /* Play-by-play totals for the app's own NFL model, one row per team and game. */
  const alias = (a) => ({ WSH: 'WAS', LAR: 'LA' }[a] || a);
  const passerId = (t) => `S-${t.abbr}`;
  function footballHistory(W, at) {
    const old = W.cal.week < 9 ? lastSeason(W, 'nfl').games.filter((g) => g.state === 'post') : [], games = [...old, ...finals(W, 'nfl').filter((g) => g.start + 4 * HOUR < at)];
    const side = (g, home) => {
      const t = home ? g.home : g.away, pts = home ? g.hs : g.as, d = dice(`${g.id} ${t.abbr} epa`), line = featuredLine(g, home) || teamLine('nfl', g, home), passN = clamp(Math.round(line.pass / 6.6), 20, 48), rushN = clamp(Math.round(line.rush / 4.3), 14, 42), epa = pts - 22.5, passEPA = r1(epa * .68 + d.bell() * 2.4), rushEPA = r1(epa * .24 - 1 + d.bell() * 1.6), plays = passN + rushN, lateN = d.int(5, 13), cpoeN = passN - d.int(2, 5);
      const own = { n: passN, epa: passEPA, cpoe: r1(cpoeN * (epa * .22 + d.bell() * 2.4)), cpoeN, sacks: d.int(0, 4), rushN: d.int(1, 6), lateN, lateEPA: r1(d.bell() * 2.5) };
      return { team: alias(t.abbr), passN, passEPA, rushN, rushEPA, success: Math.round(plays * clamp(.44 + epa * .004, .3, .6)), plays, rawPlays: plays, sacks: own.sacks, hits: d.int(2, 9), explosive: clamp(Math.round(pts / 6 + d.bell()), 0, 9), lateN, lateEPA: own.lateEPA, fourthN: d.int(5, 10), fourthGo: d.int(0, 3), fgN: d.int(1, 4), fgMade: 1, drives: d.int(9, 12), qbId: passerId(t), qbs: [{ id: passerId(t), name: short(roster('nfl', t).qb.name).replace(' ', ''), ...own }] };
    };
    return { schema: 1, generatedAt: iso(at - HOUR), source: 'Sample season', sourceURLs: [], historicalMode: 'sample', currentSeason: W.cal.year, coverage: { expected: games.length, available: games.length }, qbIdentities: Object.fromEntries(TEAMS.nfl.map((t) => [roster('nfl', t).qb.id, { id: passerId(t), name: roster('nfl', t).qb.name }])),
      games: games.map((g) => ({ id: `${g.year}_${String(g.week).padStart(2, '0')}_${alias(g.away.abbr)}_${alias(g.home.abbr)}`, espn: g.id, season: g.year, week: g.week, date: iso(g.start), home: alias(g.home.abbr), away: alias(g.away.abbr), homeScore: g.hs, awayScore: g.as, neutral: false, roof: ['DET', 'MIN', 'DAL', 'NO', 'ATL', 'IND', 'HOU', 'LV', 'ARI', 'LAR', 'LAC'].includes(g.home.abbr) ? 'dome' : 'outdoors', temperature: 48, wind: 8, homeCoach: person(`${g.home.abbr} coach`), awayCoach: person(`${g.away.abbr} coach`), sides: { [alias(g.home.abbr)]: side(g, true), [alias(g.away.abbr)]: side(g, false) } })) };
  }

  /* ------------------------------------------------------- saved forecasts
   * Rows in the shape the capture job writes. The NFL numbers come from the
   * app's own model running on the sample season; the other leagues use the
   * same rating gap that made their results. Results are graded here, from the
   * same final scores the scoreboard shows. */
  const VERSION = { nfl: 'nfl-football-v1', nba: 'nba-v1', cbb: 'cbb-v1', cfb: 'v239', mlb: 'v239' };
  const cents = (ml) => (ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100));
  function forecast(W, g, at, engine, keep) {
    if (g.sport === 'nfl' && engine) {
      const x = (t) => ({ id: t.id, abbr: t.abbr, name: t.name }), G = { id: g.id, date: iso(g.start), season: g.year, seasonType: 2, state: 'pre', status: 'pre', neutral: false, home: x(g.home), away: x(g.away) }, ok = (data) => ({ ...data, _sourceStatus: 200 });
      const hist = (W.hist ||= new Map()), key = Math.floor(at / HOUR); if (!hist.has(key)) hist.set(key, ok(footballHistory(W, at)));
      const e = engine.evidence(G, { homeDepth: ok(depth(W, 'nfl', g.home, at - 2 * HOUR)), awayDepth: ok(depth(W, 'nfl', g.away, at - 2 * HOUR)), injuries: ok(injuries(W, 'nfl', at - 2 * HOUR)), history: hist.get(key), summary: { header: { id: g.id }, gameInfo: gameInfo(g) }, overrides: { overrides: [] } }, iso(at)), p = engine.projection(e, G, iso(at));
      if (p) return { p: p.p, conf: p.conf, margin: p.margin, total: p.total, quality: p.quality, features: keep ? p.features : {}, promotion: p.promotion };
    }
    const R = RULES[g.sport], d = dice(`${g.id} model`), edge = g.home.rating - g.away.rating + (g.neutral ? 0 : R.home), margin = r1(edge * .9 + d.bell() * R.spread * .18) || .4, total = r1(g.odds.ou + d.bell() * R.totalSpread * .3), p = clamp(phi(margin / (R.spread * 1.13)), .05, .95);
    return { p, conf: Math.round(100 * Math.max(p, 1 - p)), margin: g.sport === 'mlb' ? null : margin, total, quality: [], features: {} };
  }
  const grade = (row, hs, as) => { const v = row.market === 'moneyline' ? (row.selection_home ? hs - as : as - hs) : row.market === 'spread' ? (row.selection_home ? 1 : -1) * (hs - as + row.line) : (row.selection.startsWith('OVER') ? 1 : -1) * (hs + as - row.line); return v > 0 ? 'win' : v < 0 ? 'loss' : 'push'; };
  function pickRows(W, g, engine) {
    const at = Math.min(W.now - 3 * HOUR, g.start - (g.sport === 'nfl' ? 30 : 20) * HOUR), keep = !!g.feature, f = forecast(W, g, at, engine, keep), o = { ...g.odds, spread: g.odds.spread + g.odds.early.spread, ou: g.odds.ou + g.odds.early.ou }, home = f.p >= .5, fair = cents(o.hML) / (cents(o.hML) + cents(o.aML)), blank = !!W.unpriced?.has(g), mine = home ? f.p : 1 - f.p, gap = blank ? 0 : 100 * (mine - (home ? fair : 1 - fair)), price = blank ? null : home ? o.hML : o.aML, juice = blank ? null : -110;
    const odds = { hML: blank ? null : o.hML, aML: blank ? null : o.aML, spread: o.spread, ou: o.ou, hSpreadPrice: juice, aSpreadPrice: juice, overPrice: juice, underPrice: juice, details: g.sport === 'mlb' ? o.details : o.spread === 0 ? 'PK' : `${o.spread < 0 ? g.home.abbr : g.away.abbr} -${Math.abs(o.spread)}`, provider: 'DraftKings' }, done = g.state === 'post', ended = iso(g.start + (RULES[g.sport].hours + .4) * HOUR), research = g.sport === 'cbb';
    const row = (market2, selection, side, line, projection, cost, tier) => { const r = { id: `sample-${g.id}-${market2}`, event_id: g.id, sport: g.sport, market: market2, model_version: VERSION[g.sport], app_version: 'sample', matchup: `${g.away.abbr} @ ${g.home.abbr}`, slate_date: sportsDay(g.start), starts_at: iso(g.start), captured_at: iso(at), selection, selection_home: side, confidence: market2 === 'moneyline' ? f.conf : null, tier: research ? null : tier, price: cost, line, projection, model_probability: market2 === 'moneyline' ? +mine.toFixed(4) : null, market_probability: blank ? null : +(market2 === 'moneyline' ? (home ? fair : 1 - fair) : .5).toFixed(4), provider: 'DraftKings', quality: f.quality, result: 'pending', final_home_score: null, final_away_score: null, graded_at: null, updated_at: iso(at), snapshot: { researchOnly: research || (market2 === 'total' && g.sport === 'cfb'), historyPolicy: null, odds, features: f.features, neutral: !!g.neutral, engine: `scheduled-${VERSION[g.sport]}`, forecast: { margin: f.margin, total: f.total }, ...(f.promotion ? { promotion: f.promotion } : {}) } }; if (done) Object.assign(r, { result: grade(r, g.hs, g.as), final_home_score: g.hs, final_away_score: g.as, graded_at: ended < iso(W.now) ? ended : iso(W.now - 5 * MIN), updated_at: ended < iso(W.now) ? ended : iso(W.now - 5 * MIN) }); return r; };
    const rows = [row('moneyline', (home ? g.home : g.away).name, home, null, null, price, gap >= 10 ? (price >= 150 ? 'alert' : 'best') : gap >= 5 ? 'edge' : gap >= 2 ? 'lean' : null)];
    if (g.sport !== 'mlb') { const cover = f.margin + o.spread > 0, n = cover ? o.spread : -o.spread; rows.push(row('spread', `${(cover ? g.home : g.away).abbr} ${n > 0 ? '+' : ''}${n}`, cover, o.spread, f.margin, juice, null)); }
    const over = f.total > o.ou, min = { nfl: 4, cfb: 6, nba: 6, cbb: 6, mlb: 1.5 }[g.sport], off = Math.abs(f.total - o.ou);
    rows.push(row('total', `${over ? 'OVER' : 'UNDER'} ${o.ou}`, null, o.ou, f.total, juice, g.sport === 'cfb' ? null : off >= min * 1.75 ? 'best' : off >= min ? 'edge' : null));
    return rows;
  }
  function saved(W, opts = {}) {
    if (W.saved) return W.saved;
    const take = [], tail = (sport, n, keep = () => true) => { const L = finals(W, sport).length ? W.leagues[sport] : ['mlb'].includes(sport) ? lastSeason(W, sport) : W.leagues[sport]; const last = L.games.filter((g) => g.state === 'post' && keep(g)).slice(-n); last.forEach((g, i) => { if (i % 14 === 5 && !g.feature) W.unpriced.add(g); }); take.push(...last); };
    W.unpriced = new Set();
    const ranked = (sport) => (g) => rank(sport, g.home) < 99 || rank(sport, g.away) < 99;
    tail('nfl', 1e4, (g) => g.week > W.cal.week - 7); tail('nba', 75); tail('cbb', 48, ranked('cbb')); tail('cfb', 48, ranked('cfb')); tail('mlb', 90);
    for (const g of W.features) if (g.state !== 'post') take.push(g);
    return (W.saved = take.flatMap((g) => pickRows(W, g, opts.engine)));
  }

  /* ----------------------------------------------- Supabase (read-only REST) */
  const TABLES = {
    ai_predictions: (W, o) => saved(W, o),
    ai_job_runs: (W, o) => { const at = W.now - 11 * MIN, rows = saved(W, o); return [{ id: 1, status: 'ok', started_at: iso(at), finished_at: iso(at + 24e3), captured: rows.filter((r) => r.result === 'pending').length, graded: rows.filter((r) => r.result !== 'pending' && Date.parse(r.graded_at) > W.now - DAY).length, details: {} }]; },
    betting_signals_config: () => [{ id: 1, ui_enabled: true }],
    betting_quote_snapshots: (W, o) => quotes(W, o),
  };
  function quotes(W, o) {
    if (W.quotes) return W.quotes;
    const ids = new Set(saved(W, o).map((r) => `${r.sport}:${r.event_id}`)), out = [];
    for (const key of ids) {
      const g = W.game.get(key); if (!g || !['nfl', 'cfb', 'nba'].includes(g.sport)) continue;
      const { spread: open, ou: openTotal } = g.odds.early, ahead = g.state === 'pre', until = ahead ? W.now - 5 * MIN : W.now, steps = [...(ahead ? [[150, 1], [120, 1], [96, 1]] : []), [60, 1], [36, 1], [20, 1], [5, 0], [.75, 0], [.15, 0]].filter(([h]) => g.start - h * HOUR <= until);
      if (ahead) steps.push([(g.start - W.now) / HOUR + 4 / 60, 0]);
      for (const [h, drift] of steps) {
        const at = g.start - h * HOUR;
        const base = { sport: g.sport, event_id: g.id, provider_id: '100', provider_name: 'DraftKings', source: 'sample', schedule_instance: iso(g.start), scheduled_start_at: iso(g.start), observed_at: iso(at), quality_flags: [] }, nudge = Math.round(open * drift * 12), stamp = { source_updated_at: iso(at - 2 * MIN), raw_payload_hash: null };
        Object.assign(base, stamp); out.push({ ...base, id: `${g.id}-ml-${h}`, market: 'moneyline', line: null, home_price: g.odds.hML + (Math.abs(g.odds.hML + nudge) > 100 ? nudge : 0), away_price: g.odds.aML - (Math.abs(g.odds.aML - nudge) > 100 ? nudge : 0), over_price: null, under_price: null }, { ...base, id: `${g.id}-sp-${h}`, market: 'spread', line: g.odds.spread + open * drift, home_price: -110, away_price: -110, over_price: null, under_price: null }, { ...base, id: `${g.id}-to-${h}`, market: 'total', line: g.odds.ou + openTotal * drift, home_price: null, away_price: null, over_price: -110, under_price: -110 });
      }
    }
    return (W.quotes = out);
  }
  const same = (a, b) => { const x = /^\d{4}-\d\d-\d\dT/.test(a) && /^\d{4}-\d\d-\d\dT/.test(b) ? [Date.parse(a), Date.parse(b)] : a !== '' && b !== '' && !isNaN(a) && !isNaN(b) ? [Number(a), Number(b)] : [String(a), String(b)]; return x[0] < x[1] ? -1 : x[0] > x[1] ? 1 : 0; };
  function matches(value, expr) {
    if (expr.startsWith('not.')) return !matches(value, expr.slice(4));
    const at = expr.indexOf('.'), op = expr.slice(0, at), want = expr.slice(at + 1);
    if (op === 'is') return want === 'null' ? value == null : String(value) === want;
    if (value == null) return false;
    if (op === 'in') return want.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(value));
    if (op === 'like' || op === 'ilike') return new RegExp(`^${want.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*')}$`, op === 'ilike' ? 'i' : '').test(String(value));
    const c = same(typeof value === 'boolean' ? String(value) : value, want);
    return { eq: c === 0, neq: c !== 0, gt: c > 0, gte: c >= 0, lt: c < 0, lte: c <= 0 }[op] ?? true;
  }
  const splitTop = (text) => { const out = []; let depthOf = 0, from = 0; for (let i = 0; i <= text.length; i++) { if (text[i] === '(') depthOf++; else if (text[i] === ')') depthOf--; else if ((text[i] === ',' && !depthOf) || i === text.length) { out.push(text.slice(from, i)); from = i + 1; } } return out; };
  function rest(rows, search) {
    let out = rows, pick = '*', order = [], limit = 1000, offset = 0;
    const clause = (c) => { const m = c.match(/^(and|or)\((.*)\)$/); if (m) { const parts = splitTop(m[2]).map(clause); return (r) => (m[1] === 'and' ? parts.every((f) => f(r)) : parts.some((f) => f(r))); } const at = c.indexOf('.'); return (r) => matches(r[c.slice(0, at)], c.slice(at + 1)); };
    for (const [key, value] of new URLSearchParams(search)) {
      if (key === 'select') pick = value; else if (key === 'order') order = value.split(',').map((x) => x.split('.')); else if (key === 'limit') limit = +value; else if (key === 'offset') offset = +value;
      else if (key === 'and' || key === 'or') { const f = clause(key + value); out = out.filter(f); } else out = out.filter((r) => matches(r[key], value));
    }
    if (order.length) out = out.slice().sort((a, b) => { for (const [col, dir] of order) { const c = (a[col] == null) - (b[col] == null) || same(a[col] ?? '', b[col] ?? ''); if (c) return dir === 'desc' ? -c : c; } return 0; });
    out = out.slice(offset, offset + limit);
    if (pick === '*' || pick.includes('*')) return out;
    const cols = splitTop(pick).map((c) => { if (c.includes('(')) return [c.slice(0, c.indexOf('(')), [c.slice(0, c.indexOf('('))]]; const [name, path] = /^[\w]+:/.test(c) ? [c.slice(0, c.indexOf(':')), c.slice(c.indexOf(':') + 1)] : [c.split('->').at(-1), c]; return [name, path.split(/->>?/)]; });
    return out.map((r) => Object.fromEntries(cols.map(([name, path]) => [name, path.reduce((v, k) => v?.[k], r) ?? null])));
  }

  /* --------------------------------------------- research and comparisons
   * The app's own signal rules and research sides, run over the sample season. */
  function studies(W, o) { // the second forecast saved beside each football pick
    if (W.studies) return W.studies;
    const core = o.studies, out = [];
    if (!core) return out;
    for (const m of saved(W, o).filter((r) => r.market === 'moneyline' && (r.sport === 'nfl' || r.sport === 'cfb'))) {
      const g = W.game.get(`${m.sport}:${m.event_id}`), nfl = m.sport === 'nfl', set = saved(W, o).filter((r) => r.event_id === m.event_id && r.sport === m.sport), first = m.snapshot.forecast, d = dice(`${g.id} study`), plain = forecast(W, { ...g, id: `${g.id}b` }, 0, null, false);
      const other = nfl ? { margin: plain.margin, total: plain.total, p: plain.p } : { margin: r1(first.margin + d.bell() * 3.2), total: first.total }, old = nfl ? other : { ...first, p: m.selection_home ? m.model_probability : 1 - m.model_probability }, study = nfl ? first : other;
      for (const phase of ['early', 'near']) {
        const at = phase === 'early' ? Date.parse(m.captured_at) : g.start - 40 * MIN; if (at > W.now) continue;
        const qb = nfl ? Object.fromEntries(['home', 'away'].map((k) => { const q = roster('nfl', g[k]).qb; return [k, { name: q.name, athleteId: q.id, status: 'No current restriction found; listed starter', depthUpdatedAt: iso(at - 2 * HOUR) }]; })) : null;
        const research = { phase, baseline: { home: old.margin >= 0, probHome: old.p, margin: old.margin, total: old.total }, candidateAvailable: true, evidence: { qb, candidate: m.snapshot.features.football?.candidate || null, candidateTotal: nfl ? study.total : null, context: m.snapshot.features.football?.context || null, fpi: nfl ? null : { home: r1(g.home.rating), away: r1(g.away.rating), updatedAt: iso(at - DAY) }, ...(nfl ? { efficiency: { used: finals(W, 'nfl').length, expected: finals(W, 'nfl').length, mean: null } } : {}) } };
        for (const r of set) {
          const value = r.market === 'total' ? study.total : study.margin, side = r.market === 'total' ? null : r.market === 'moneyline' ? value >= 0 : value + r.line > 0, text = r.market === 'total' ? `${value > r.line ? 'OVER' : 'UNDER'} ${r.line}` : r.market === 'moneyline' ? (side ? g.home : g.away).name : `${(side ? g.home : g.away).abbr} ${(side ? r.line : -r.line) > 0 ? '+' : ''}${side ? r.line : -r.line}`;
          const row = { ...r, id: `${r.id}-${phase}`, model_version: `${core.versionFor(m.sport)}-${phase}`, captured_at: iso(at), selection: text, selection_home: side, confidence: null, tier: null, projection: value, model_probability: null, market_probability: null, price: r.price == null ? null : r.market === 'moneyline' ? (side ? g.odds.hML : g.odds.aML) : -110, snapshot: { research, odds: r.snapshot.odds, neutral: !!g.neutral, oddsObservedAt: iso(at - 4 * MIN), features: {} } };
          if (g.state === 'post') row.result = grade(row, g.hs, g.as);
          out.push(row);
        }
      }
    }
    return (W.studies = out);
  }
  function decisions(W, o) {
    if (W.decisions) return W.decisions;
    const C = o.signals, out = [], settled = [], current = [];
    if (C) for (const m of saved(W, o).filter((r) => r.market === 'moneyline' && ['nfl', 'cfb', 'nba'].includes(r.sport))) {
      const g = W.game.get(`${m.sport}:${m.event_id}`), at = Math.min(g.start - 45 * MIN, W.now - MIN), instance = iso(g.start), all = quotes(W, o).filter((q) => q.sport === g.sport && q.event_id === g.id), seen = [...all].filter((q) => Date.parse(q.observed_at) <= at), latest = ['moneyline', 'spread', 'total'].map((k) => seen.filter((q) => q.market === k).at(-1)).filter(Boolean);
      const inputs = { sport: g.sport, season_type: g.type, week: g.week ?? null, matchup: `${g.away.abbr} @ ${g.home.abbr}`, neutral: !!g.neutral, scheduled_start_at: instance, provider_id: '100', provider_name: 'DraftKings', venue_name: g.venue || null, venue_country: 'USA', international: false, venue_zone: null, division_source: 'standings', conference_source: 'standings' };
      for (const [k, t] of [['home', g.home], ['away', g.away]]) {
        const past = finals(W, g.sport, t.id, g.start), last = past.at(-1), two = past.at(-2), r = record(W, g.sport, t, g.start), rk = rank(g.sport, t), own = last && (last.home === t ? last.hs - last.as : last.as - last.hs);
        Object.assign(inputs, { [`${k}_rank`]: rk < 99 ? rk : null, [`${k}_division`]: t.group, [`${k}_conference`]: t.group, [`${k}_independent`]: /Independents/.test(t.group), [`${k}_previous_game_at`]: last ? iso(last.start) : null, [`${k}_previous2_game_at`]: two ? iso(two.start) : null, [`${k}_post_bye`]: last ? g.start - last.start > 12 * DAY && g.sport !== 'nba' : null, [`${k}_previous_margin`]: own ?? null, [`${k}_previous_away`]: last ? last.away === t : null, [`${k}_previous_international`]: false, [`${k}_wins`]: r.w, [`${k}_losses`]: r.l, [`${k}_games`]: r.gp });
      }
      const f = m.snapshot.forecast, line = (k) => latest.find((q) => q.market === k)?.line, selections = { moneyline: m.selection_home ? 'home' : 'away', spread: line('spread') == null || f.margin == null ? null : f.margin + line('spread') > 0 ? 'home' : 'away', total: line('total') == null ? null : f.total > line('total') ? 'over' : 'under' }, context = { availability: 'available', calculated_at: iso(at - 2 * MIN), engine: `scheduled-${m.model_version}`, engine_version: m.model_version, projection: { moneyline: null, spread: f.margin, total: f.total }, selections, qualification: { moneyline: true, spread: f.margin != null, total: true }, confidence: m.confidence };
      const rules = g.sport === 'nfl' ? C.evaluateRules(inputs, latest, iso(at)) : [], sides = C.evaluateResearch(inputs, latest, iso(at));
      if (g.state === 'pre') current.push({ id: `sample-now-${g.id}`, sport: g.sport, event_id: g.id, schedule_instance: instance, scheduled_start_at: instance, observed_at: latest[0]?.observed_at || iso(at), inputs, rule_evaluations: rules, model_context: context, quality_flags: [], updated_at: iso(at) });
      if (g.start - 45 * MIN > W.now) continue; // rules freeze 30-60 minutes before the start
      for (const e of [...rules, ...sides]) {
        const q = latest.find((x) => x.market === e.market), firstLine = seen.find((x) => x.market === e.market)?.line, moved = q?.line != null && firstLine != null ? (q.line - firstLine) * (e.market === 'spread' && e.selection_side === 'away' ? -1 : 1) : null, value = context.projection[e.market];
        const row = { ...e, id: `sample-${g.id}-${e.rule_id}`, sport: g.sport, event_id: g.id, schedule_instance: instance, decision_policy: 'sample', decided_at: iso(at), observed_at: q?.observed_at || iso(at), scheduled_start_at: instance, quote_snapshot_id: q?.id || null, engine_version: 'sample', inputs: { ...inputs, ...e.inputs, opponent_price: e.selection_side === 'home' ? q?.away_price ?? null : e.selection_side === 'away' ? q?.home_price ?? null : null, observed_line_movement: moved, movement_first_observed_at: seen[0]?.observed_at || null }, model_context: { ...context, same_market_gap: value != null && q?.line != null ? Math.abs(e.market === 'spread' ? value + q.line : value - q.line) : null } };
        out.push(row);
        if (g.state === 'post') settled.push({ decision_id: row.id, result: C.grade(row, { status: 'Final', state: 'post', completed: true, home: { score: g.hs }, away: { score: g.as } }), final_home_score: g.hs, final_away_score: g.as, graded_at: iso(Math.min(W.now - 5 * MIN, g.start + 4 * HOUR)), correction_reason: null, audit_trail: [] });
      }
    }
    return (W.decisions = { rows: out, settled, current });
  }
  Object.assign(TABLES, {
    ai_predictions: (W, o) => [...saved(W, o), ...studies(W, o)],
    betting_system_decisions: (W, o) => decisions(W, o).rows,
    betting_system_settlements: (W, o) => decisions(W, o).settled,
    betting_signal_current: (W, o) => decisions(W, o).current,
    betting_capture_runs: (W) => [{ id: 1, status: 'ok', started_at: iso(W.now - 4 * MIN), finished_at: iso(W.now - 4 * MIN + 9e3), details: {} }],
  });
  /* The daily Market Check file, from the same saved picks. Nothing is promoted. */
  function marketCheck(W, o) {
    const rows = saved(W, o), leagues = SPORTS.map((sport) => ({ sport, name: { cfb: 'CFB Top 25', cbb: 'CBB' }[sport] || sport.toUpperCase(), units: ['moneyline', 'spread', 'total'].map((m) => { const done = rows.filter((r) => r.sport === sport && r.market === m && r.result !== 'pending'), n = (x) => done.filter((r) => r.result === x).length; return { sport, market: m, status: 'forecast', tier: 'none', need: 50, have: Math.min(50, done.length), decidedBy: 'history', history: { picks: done.length, w: n('win'), l: n('loss'), p: n('push'), close: { n: 0 } }, forward: { picks: 0, w: 0, l: 0, p: 0, close: { n: 0 } } }; }) }));
    return { schema: 1, rules: 'market-check-v1', generatedAt: iso(W.now - 5 * HOUR), forwardStart: iso(W.now - 4 * DAY), lockedAt: iso(W.now - 5 * DAY), summary: { edge: 0, watch: 0, forecast: 15, pass: 0, forwardPicks: 0 }, gate: { watch: 50, edge: 150, pass: 100, recent: 100, tierMin: 100, sigmaMin: 30 }, closeWindowMin: 180, leagues, upcoming: [], label: 'Sample', changes: [], coverage: {}, gaps: [] };
  }
  /* Season totals and leaders for the two team pages. */
  function seasonStats(W, sport, t) {
    const E = W.evidence ||= evidence(W), stat = (name, displayName, abbreviation, value, rk) => ({ name, displayName, abbreviation, value: Number(value), displayValue: String(value), perGameDisplayValue: String(value), rank: rk, rankDisplayValue: ordinal(rk) }), d = dice(`${sport} ${t.abbr} season`);
    if (sport === 'nfl') { const S = E.leagues.nfl.teams.find((x) => x.id === Number(t.id)).stats, of = (label) => S.find((x) => x.label === label), n = (name, title, label) => stat(name, title, name, of(label).value, parseInt(of(label).rank, 10)); return { splits: { categories: [{ name: 'scoring', stats: [n('totalPointsPerGame', 'Points per game', 'Points - Offensive'), n('yardsPerGame', 'Yards per game', 'Total Yards - Offensive'), n('netPassingYardsPerGame', 'Passing yards per game', 'Passing Yards - Offensive'), n('rushingYardsPerGame', 'Rushing yards per game', 'Rushing Yards - Offensive'), stat('totalTakeaways', 'Takeaways', 'TK', d.int(15, 26), d.int(4, 20)), stat('sacks', 'Sacks', 'SACK', d.int(28, 46), d.int(4, 20)), stat('thirdDownConvPct', 'Third down %', '3D', d.int(37, 45), d.int(4, 20)), stat('totalGiveaways', 'Giveaways', 'GV', d.int(11, 21), d.int(4, 20))] }] } }; }
    const r = record(W, sport, t), g = Math.max(1, r.gp), avg = (.244 + t.rating * .008).toFixed(3).slice(1), ops = (.722 + t.rating * .03).toFixed(3).slice(1);
    return { splits: { categories: [{ name: 'batting', stats: [stat('avg', 'Batting average', 'AVG', avg, 9), stat('runs', 'Runs', 'R', r.pf, 7), stat('homeRuns', 'Home runs', 'HR', Math.round(g * 1.2), 11), stat('RBIs', 'Runs batted in', 'RBI', Math.round(r.pf * .95), 8), stat('onBasePct', 'On-base percentage', 'OBP', '.329', 7), stat('OPS', 'On-base plus slugging', 'OPS', ops, 9), stat('stolenBases', 'Stolen bases', 'SB', Math.round(g * .7), 14)] }, { name: 'pitching', stats: [stat('ERA', 'Earned run average', 'ERA', ((r.pa / g) * .92).toFixed(2), 10), stat('WHIP', 'Walks plus hits per inning', 'WHIP', '1.24', 12), stat('saves', 'Saves', 'SV', Math.round(r.w * .46), 9), stat('strikeouts', 'Strikeouts', 'K', Math.round(g * 8.7), 13)] }] } };
  }
  function seasonLeaders(W, sport, t) {
    const R = roster(sport, t), gp = Math.max(1, record(W, sport, t).gp), path = sport === 'nfl' ? 'football/leagues/nfl' : 'baseball/leagues/mlb', d = dice(`${sport} ${t.abbr} leaders`), lead = (name, displayName, abbreviation, list) => ({ name, displayName, abbreviation, leaders: list.map(([slot, v]) => ({ value: Number(v), displayValue: String(v), athlete: { $ref: `https://sports.core.api.espn.com/v2/sports/${path}/seasons/${W.leagues[sport].year}/athletes/${R[slot].id}?lang=en`, id: R[slot].id, displayName: R[slot].name } })) }), per = (x) => Math.round(x * gp * (.94 + d.next() * .12));
    if (sport === 'nfl') return { categories: [lead('passingYards', 'Passing yards', 'YDS', [['qb', per(244)]]), lead('passingTouchdowns', 'Passing touchdowns', 'TD', [['qb', per(1.7)]]), lead('rushingYards', 'Rushing yards', 'YDS', [['rb', per(81)], ['rb2', per(26)]]), lead('receivingYards', 'Receiving yards', 'YDS', [['wr', per(74)], ['te', per(52)]]), lead('receptions', 'Receptions', 'REC', [['wr', per(5.6)]]), lead('totalTackles', 'Tackles', 'TOT', [['mlb', per(8.1)]]), lead('sacks', 'Sacks', 'SACK', [['rde', per(.7)]]), lead('interceptions', 'Interceptions', 'INT', [['fs', per(.3)]])] };
    return { categories: [lead('avg', 'Batting average', 'AVG', [['cf', '.301'], ['sh', '.284'], ['b1', '.271']]), lead('homeRuns', 'Home runs', 'HR', [['b1', per(.21)], ['dh', per(.18)], ['rf', per(.15)]]), lead('RBIs', 'Runs batted in', 'RBI', [['b1', per(.63)], ['dh', per(.55)]]), lead('OPS', 'On-base plus slugging', 'OPS', [['cf', '.888'], ['b1', '.861'], ['dh', '.829']]), lead('stolenBases', 'Stolen bases', 'SB', [['cf', per(.19)]]), lead('wins', 'Wins', 'W', [['sp1', per(.094)]]), lead('ERA', 'Earned run average', 'ERA', [['sp1', '2.98'], ['sp2', '3.41']]), lead('strikeouts', 'Strikeouts', 'K', [['sp1', per(1.22)]]), lead('saves', 'Saves', 'SV', [['cp', per(.21)]]), lead('gamesStarted', 'Games started', 'GS', [['sp1', per(.198)], ['sp2', per(.19)], ['sp3', per(.18)], ['sp4', per(.17)], ['sp5', per(.16)]])] };
  }

  /* -------------------------------------------------------- player props
   * Two saved picks per game. A player's history and result both come from the
   * box scores above, so the hit counts, projections and grades add up. */
  const PROP_MARKETS = {
    football: [['qb', 'passingYards', 'Passing yards', 14], ['rb', 'rushingYards', 'Rushing yards', 5], ['wr', 'receivingYards', 'Receiving yards', 6], ['te', 'receivingYards', 'Receiving yards', 5]],
    basketball: [['g1', 'points', 'Points', .6], ['c1', 'totalRebounds', 'Rebounds', .4], ['g2', 'assists', 'Assists', .4], ['f1', 'points', 'Points', .6]],
    baseball: Array(4).fill(['sp', 'pitcherStrikeouts', 'Pitcher strikeouts', .3]),
  };
  const PROP_COLUMN = { points: 1, totalRebounds: 5, assists: 6, pitcherStrikeouts: 5 }, starter = (g) => 1 + (hash(g.id) % 5);
  function statOf(g, t, slot, market) {
    if (kind(g.sport) !== 'football') return Number(boxscore(g).players.find((x) => x.team.id === t.id).statistics.at(-1).athletes.find((x) => x.athlete.id === roster(g.sport, t)[slot].id)?.stats[PROP_COLUMN[market]] ?? 0);
    const b = footballBox(g)[g.home.id === t.id ? 'home' : 'away'];
    return market === 'passingYards' ? b.pass[2] : (market === 'rushingYards' ? b.rush : b.rec).find((r) => r[0] === slot)?.[2] ?? 0;
  }
  const propsOpen = (W, g) => g.state !== 'pre' || g.start - W.now <= 24 * HOUR; // the app picks props within a day of the start
  function props(W) {
    if (W.props) return W.props;
    const ranked = (g) => g.sport !== 'cfb' || rank('cfb', g.home) < 99 || rank('cfb', g.away) < 99, recent = (sport, n) => finals(W, sport).filter((g) => !g.feature && ranked(g)).slice(-n), out = [];
    const list = [...W.leagues.nfl.games.filter((g) => !g.feature && g.state === 'post' && g.week > W.cal.week - 5), ...recent('nba', 14), ...recent('cfb', 12), ...recent('mlb', 14), ...W.features.filter((g) => g.sport !== 'cbb' && propsOpen(W, g))];
    for (const g of list) {
      const d = dice(`${g.id} props`), menu = PROP_MARKETS[kind(g.sport)], first = d.int(0, 3);
      [g.home, g.away].forEach((t, n) => {
        const [pos, market, label, step] = menu[(first + n * (1 + d.int(0, 1))) % 4], slot = pos === 'sp' ? `sp${starter(g)}` : pos, who = roster(g.sport, t)[slot], plays = (x) => pos !== 'sp' || starter(x) === starter(g), now = finals(W, g.sport, t.id, g.start).filter(plays), games = [...(now.length < 20 ? lastSeason(W, g.sport).of.get(t.id).filter((x) => x.state === 'post' && plays(x)) : []), ...now].slice(-20), log = games.map((x) => ({ date: iso(x.start), value: statOf(x, t, slot, market) })), values = log.map((x) => x.value);
        if (values.length < 8) return;
        const avg = (a) => r1(sum(a) / a.length), mean = avg(values), line = Math.max(0, Math.floor(mean + d.bell() * step)) + .5, overs = values.filter((v) => v > line).length, side = overs * 2 >= values.length ? 'over' : 'under', hits = side === 'over' ? overs : values.length - overs, price = [-118, -112, -108, 102, 106][d.int(0, 4)], book = cents(price) / 1.045, p = (hits + 80 * book) / (values.length + 80), at = Math.min(W.now - 2 * HOUR, g.start - 22 * HOUR);
        const actual = g.state === 'post' ? statOf(g, t, slot, market) : null, won = actual == null ? null : side === 'over' ? actual > line : actual < line;
        out.push({ id: `sample-prop-${g.id}-${n + 1}`, sport: g.sport, event_id: g.id, model_version: 'props-v2', rank: n + 1, starts_at: iso(g.start), captured_at: iso(at), quote_at: iso(at - 5 * MIN), athlete_id: who.id, athlete_name: who.name, team_id: t.id, team_abbr: t.abbr, market, market_label: label, side, line, price, provider: 'DraftKings', projection: mean, model_probability: +p.toFixed(4), push_probability: 0, expected_return: +(p * (price > 0 ? price / 100 : 100 / -price) - (1 - p)).toFixed(4), result: won == null ? 'pending' : won ? 'win' : 'loss', actual, settled_at: won == null ? null : iso(Math.min(W.now - 4 * MIN, g.start + 4 * HOUR)), settlement_note: won == null ? null : 'Final box score',
          features: { sample_size: values.length, hits, losses: values.length - hits, pushes: 0, mean, last5: avg(values.slice(-5)), last10: avg(values.slice(-10)), market_probability: +book.toFixed(4), hit_rate: +(hits / values.length).toFixed(4), market_weight: 80, candidates_evaluated: d.int(18, 30), quotes_observed: d.int(34, 52), history: log }, prop_games: { matchup: `${g.away.abbr} @ ${g.home.abbr}`, game: plainGame(g) } });
      });
    }
    return (W.props = out);
  }
  const plainGame = (g) => { const t = (x) => ({ id: x.id, name: x.name, abbr: x.abbr, short: nick(x, g.sport), color: x.color, logo: crest(g.sport, x) }); return { id: g.id, date: iso(g.start), season: g.year, seasonType: g.type, state: g.state, status: g.state, neutral: !!g.neutral, home: t(g.home), away: t(g.away) }; };
  const propGames = (W) => [...new Set([...props(W).map((p) => `${p.sport}:${p.event_id}`), ...W.features.filter((g) => g.sport !== 'cbb').map((g) => `${g.sport}:${g.id}`)])].map((key) => {
    const g = W.game.get(key), picks = props(W).filter((p) => p.event_id === g.id && p.sport === g.sport), f = picks[0]?.features;
    return { sport: g.sport, event_id: g.id, starts_at: iso(g.start), matchup: `${g.away.abbr} @ ${g.home.abbr}`, coverage_status: picks.length ? 'saved' : 'queued', coverage_note: picks.length ? `${picks.length} ranked props saved from ${f.candidates_evaluated} modeled selections` : 'Props are picked within 24 hours of the start', quote_count: f?.quotes_observed || 0, modeled_count: f?.candidates_evaluated || 0, pick_count: picks.length, checked_at: iso(Math.min(W.now - 14 * MIN, g.start - 20 * HOUR)), game: plainGame(g) };
  });
  TABLES.prop_picks = props;
  TABLES.prop_games = propGames;

  /* ------------------------------------------------------------- fantasy
   * An invented 12-team league in the current NFL week. Players in the three
   * sample games score from the same box scores the reports show (half-PPR). */
  const LINEUPS = {
    me: { name: 'Sample Squad', start: [['QB', 'BUF', 'qb'], ['RB', 'PHI', 'rb'], ['RB', 'DET', 'rb'], ['WR', 'PHI', 'wr'], ['WR', 'KC', 'wr'], ['TE', 'SF', 'te'], ['RB/WR/TE', 'SF', 'wr'], ['D/ST', 'PHI', 'dst'], ['K', 'BUF', 'pk']], bench: [['SF', 'qb'], ['PHI', 'rb2'], ['DAL', 'wr2'], ['BUF', 'wr2'], ['DET', 'wr2'], ['DET', 'te']], reserve: [['KC', 'wr2']] },
    them: { name: 'Team Maple', start: [['QB', 'DET', 'qb'], ['RB', 'DAL', 'rb'], ['RB', 'KC', 'rb'], ['WR', 'DET', 'wr'], ['WR', 'DAL', 'wr'], ['TE', 'KC', 'te'], ['RB/WR/TE', 'BUF', 'rb'], ['D/ST', 'BUF', 'dst'], ['K', 'DAL', 'pk']], bench: [['PHI', 'qb'], ['SF', 'rb'], ['DAL', 'rb2'], ['PHI', 'wr2'], ['DAL', 'te'], ['KC', 'rb2']], reserve: [] },
  };
  const OTHER_TEAMS = ['Team Oak', 'Team Birch', 'Team Cedar', 'Team Elm', 'Team Aspen', 'Team Willow', 'Team Pine', 'Team Spruce', 'Team Hazel', 'Team Juniper'];
  const BASE = { qb: 18.4, qb2: 9, rb: 14.2, rb2: 8.1, wr: 13.6, wr2: 10.2, wr3: 7.3, te: 9.4, te2: 4.6, pk: 8.3, dst: 7.4 };
  function fantasyPoints(g, slot, home) {
    if (g.state === 'pre') return null;
    const box = footballBox(g), b = box[home ? 'home' : 'away'], o = box[home ? 'away' : 'home'], given = home ? g.as : g.hs, tds = b.pass[3] + sum(b.rush, (r) => r[3]);
    if (slot === 'pk') return b.fg[0] * 3 + tds;
    if (slot === 'dst') return o.pass[5] + o.pass[4] * 2 + (given < 7 ? 7 : given < 14 ? 4 : given < 21 ? 1 : given < 28 ? 0 : -1);
    const run = b.rush.find((r) => r[0] === slot), got = b.rec.find((r) => r[0] === slot);
    return r1((slot === 'qb' ? b.pass[2] / 25 + b.pass[3] * 4 - b.pass[4] * 2 : 0) + (run ? run[2] / 10 + run[3] * 6 : 0) + (got ? got[1] * .5 + got[2] / 10 + got[3] * 6 : 0));
  }
  function fantasyPlayer(W, abbr, slot, lineupSlot = 'BE') {
    const t = byAbbr('nfl', abbr), dst = slot === 'dst', who = dst ? { id: String(-16000 - Number(t.id)), name: `${nick(t, 'nfl')} D/ST`, pos: 'D/ST' } : roster('nfl', t)[slot], pos = dst ? 'D/ST' : slot === 'pk' ? 'K' : who.pos, d = dice(`fantasy ${abbr} ${slot}`), avg = r1(Math.max(2, BASE[slot] + t.rating * .25 + d.bell() * 1.4)), w = W.cal.week, reserve = lineupSlot === 'IR';
    const past = Array.from({ length: Math.min(6, w - 1) }, (_, i) => ({ w: w - Math.min(6, w - 1) + i, pts: r1(Math.max(0, avg + d.bell() * avg * .38)), proj: r1(avg + d.bell()) })), g = [W.final, W.live, W.next].find((x) => x.home === t || x.away === t), points = g && !reserve ? fantasyPoints(g, slot, g.home === t) : null, projected = reserve ? 0 : r1(Math.max(1, avg + d.bell() * 1.2));
    return { id: who.id, name: who.name, pos, isPitcher: false, lineupSlot, status: reserve ? 'il' : lineupSlot === 'BE' ? 'bench' : 'active', eligibleSlots: dst || slot === 'pk' ? [pos] : pos === 'QB' ? ['QB'] : [pos, 'RB/WR/TE'], proTeam: t.abbr, injuryStatus: reserve ? 'INJURY_RESERVE' : slot === 'te2' ? 'QUESTIONABLE' : 'ACTIVE', owned: r1(clamp(avg * 6 + d.next() * 10, 4, 99)), started: r1(clamp(avg * 5, 2, 96)), points, projected, total: r1(avg * (w - 1)), avg, projAvg: r1(avg + .4), prk: 1 + d.int(0, 31), weeks: [...past, { w, pts: points, proj: projected }] };
  }
  const lineup = (W, L) => [...L.start.map(([slot, abbr, key]) => fantasyPlayer(W, abbr, key, slot)), ...L.bench.map(([abbr, key]) => fantasyPlayer(W, abbr, key)), ...L.reserve.map(([abbr, key]) => fantasyPlayer(W, abbr, key, 'IR'))];
  function fantasyLeague(W) {
    if (W.fantasy) return W.fantasy;
    const week = W.cal.week, regular = 14, names = [LINEUPS.me.name, LINEUPS.them.name, ...OTHER_TEAMS], d = dice(`fantasy ${W.cal.year}`), strength = names.map((_, i) => (i === 0 ? 6 : i === 1 ? 4 : d.bell() * 8)), scored = (L) => r1(sum(lineup(W, L).filter((p) => p.status === 'active'), (p) => p.points || 0)), now = [scored(LINEUPS.me), scored(LINEUPS.them)];
    const teams = names.map((team, i) => ({ teamId: String(i + 1), team, abbrev: team.replace('Team ', '').slice(0, 4).toUpperCase(), isMe: i === 0, wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0, playoffPct: 0, scores: [], outcomes: [], schedule: [] }));
    for (let w = 1; w <= 17; w++) {
      const games = pairs(teams, w - 1).map((x) => x.slice());
      if (w === week) { const mine = games.find((x) => x.includes(teams[0])), foe = mine.find((x) => x !== teams[0]); if (foe !== teams[1]) { const other = games.find((x) => x.includes(teams[1])); other[other.indexOf(teams[1])] = foe; mine[mine.indexOf(foe)] = teams[1]; } }
      for (const [a, b] of games) {
        const pts = (t) => { const i = teams.indexOf(t); return w < week ? r1(112 + strength[i] + d.bell() * 16) : w === week ? (i < 2 ? now[i] : r1(48 + d.next() * 30)) : 0; }, x = pts(a), y = pts(b);
        [[a, x, y, b], [b, y, x, a]].forEach(([t, own, opp, foe]) => { t.schedule.push(foe.teamId); t.scores.push(own); t.outcomes.push(w >= week ? 'U' : own > opp ? 'W' : 'L'); if (w < week && w <= regular) { t[own > opp ? 'wins' : 'losses']++; } if (w < week) { t.pointsFor = r1(t.pointsFor + own); t.pointsAgainst = r1(t.pointsAgainst + opp); } });
      }
    }
    const order = teams.slice().sort((a, b) => b.wins - a.wins || b.pointsFor - a.pointsFor);
    order.forEach((t, i) => { t.standing = i + 1; t.playoffPct = week > regular ? (i < 6 ? 100 : 0) : r1(clamp(96 - i * 8.6 + (week < 4 ? -20 + i * 3 : 0), 1, 99.5)); });
    const allPlay = Object.fromEntries(teams.map((t) => { let w = 0, l = 0; for (let k = 0; k < week - 1 && k < 17; k++) for (const o of teams) if (o !== t) { if (t.scores[k] > o.scores[k]) w++; else if (t.scores[k] < o.scores[k]) l++; } return [t.teamId, { w, l }]; }));
    // Everyone else's players: the rest of the pool, dealt out by position.
    const taken = new Set([LINEUPS.me, LINEUPS.them].flatMap((L) => [...L.start.map((x) => x.slice(1).join()), ...L.bench.map((x) => x.join()), ...L.reserve.map((x) => x.join())])), pool = (slot) => TEAMS.nfl.filter((t) => !taken.has(`${t.abbr},${slot}`)).sort((a, b) => b.rating - a.rating).map((t) => [t.abbr, slot]), deal = {};
    for (const slot of ['qb', 'rb', 'rb2', 'wr', 'wr2', 'te', 'dst', 'pk']) deal[slot] = pool(slot);
    const rosters = teams.map((t, i) => ({ teamId: t.teamId, team: t.team, isMe: i === 0, roster: i < 2 ? lineup(W, i ? LINEUPS.them : LINEUPS.me) : [['QB', 'qb'], ['RB', 'rb'], ['RB', 'rb2'], ['WR', 'wr'], ['WR', 'wr2'], ['TE', 'te'], ['RB/WR/TE', 'rb'], ['D/ST', 'dst'], ['K', 'pk'], ['BE', 'wr2'], ['BE', 'rb2'], ['BE', 'wr'], ['BE', 'qb']].map(([slot, key]) => { const x = deal[key].shift(); return x && fantasyPlayer(W, ...x, slot); }).filter(Boolean) }));
    const free = [...Object.values(deal).flat(), ...pool('wr3'), ...pool('te2')].map((x) => fantasyPlayer(W, ...x)).sort((a, b) => b.avg - a.avg).slice(0, 80).map((p, i) => ({ ...p, acquisitionState: i % 3 ? 'free_agent' : 'waivers', waiverClearsAt: i % 3 ? null : iso(onDay(W.now, 1, 4)) }));
    return (W.fantasy = { week, teams, order, allPlay, rosters, free, now });
  }
  function fantasy(W, path, q) {
    if (path === '/api/health') return { ok: true, version: 'sample', configured: { baseball: false, football: true }, origins: [] };
    if (path === '/api/refresh') return { ok: true };
    const L = fantasyLeague(W), me = L.teams[0], foe = L.teams[1], sport = 'football';
    switch (path.split('/').pop()) {
      case 'roster': return { sport, team: me.team, record: { wins: me.wins, losses: me.losses, ties: 0 }, live: true, roster: lineup(W, LINEUPS.me), rules: { lineupSlotCounts: { 0: 1, 2: 2, 4: 2, 6: 1, 16: 1, 17: 1, 20: 6, 21: 1, 23: 1 }, source: 'ESPN' } };
      case 'matchup': return { sport, me: { team: me.team, score: L.now[0] }, opponent: { team: foe.team, score: L.now[1] }, categories: [] };
      case 'opponent': return { sport, opponent: foe.team, roster: lineup(W, LINEUPS.them) };
      case 'season': return { sport, week: L.week, playoffTeams: 6, regularSeasonWeeks: 14, teams: L.teams, allPlay: L.allPlay };
      case 'standings': return { sport, teams: L.order.map((t) => { const form = t.outcomes.filter((x) => x !== 'U'), last = form.slice(-5), run = form.length ? form.length - 1 - form.findLastIndex((x) => x !== form.at(-1)) : 0, pct = t.wins / Math.max(1, t.wins + t.losses); return { teamId: Number(t.teamId), team: t.team, abbrev: t.abbrev, wins: t.wins, losses: t.losses, ties: 0, standing: t.standing, last5: last.join(''), streak: run ? `${form.at(-1)}${run}` : '', winPct: +pct.toFixed(3), powerScore: r1(100 * (.6 * pct + .4 * (last.filter((x) => x === 'W').length / Math.max(1, last.length)))), isMe: t.isMe }; }) };
      case 'freeagents': return { sport, players: L.free.slice(0, Number(q.get('size')) || 40) };
      case 'rosters': return { sport, teams: L.rosters };
      case 'rankings': return { ok: true, year: W.cal.year, scoring: 'PPR', players: Object.entries({ rb: 'RB', wr: 'WR', qb: 'QB', te: 'TE', rb2: 'RB', wr2: 'WR' }).flatMap(([slot, pos]) => TEAMS.nfl.map((t) => ({ name: roster('nfl', t)[slot].name, pos, team: t.abbr, v: BASE[slot] + t.rating * .25 }))).sort((a, b) => b.v - a.v).slice(0, 150).map((x, i) => ({ name: x.name, pos: x.pos, team: x.team, rank: i + 1, tier: Math.min(5, 1 + Math.floor(i / 30)) })) };
      default: return undefined;
    }
  }
  const articles = (W) => ({ ok: true, source: 'sample', site: 'Sample', items: [['Week {w} start and sit calls', 'Start/Sit'], ['Waiver adds worth a claim in Week {w}', 'Waivers'], ['Streaming defenses for Week {w}', 'Streaming'], ['Playoff lineups: floor or ceiling?', 'Strategy'], ['Injury notes that change Week {w} lineups', 'Injuries']].map(([title, category], i) => ({ title: title.replace('{w}', W.cal.week), url: 'https://www.fantasypros.com/nfl/', author: person(`writer ${i}`), date: iso(W.now - (5 + i * 9) * HOUR), summary: 'A sample article row, so the page has something to show.', category })) });
  /* DraftKings tickets-and-dollars splits plus the day's line moves. */
  function betting(W, sport) {
    const games = W.features.filter((g) => g.sport === sport), rows = quotes(W, W.opts);
    const side = (g, home) => { const d = dice(`${g.id} splits`), v = Array.from({ length: 6 }, () => d.int(34, 66)), s = home ? v.map((x) => 100 - x) : v; return { team: (home ? g.home : g.away).name, spread_handle: s[0], spread_bets: s[1], total_handle: s[2], total_bets: s[3], ml_handle: s[4], ml_bets: s[5] }; };
    const movement = Object.fromEntries(games.map((g) => { const at = [...new Set(rows.filter((r) => r.event_id === g.id).map((r) => r.observed_at))].sort(), hist = at.map((t) => { const r = (m) => rows.find((x) => x.event_id === g.id && x.observed_at === t && x.market === m); return { t: Date.parse(t) / 1000, hML: r('moneyline')?.home_price ?? null, aML: r('moneyline')?.away_price ?? null, sp: r('spread')?.line ?? null, ou: r('total')?.line ?? null, details: g.odds.details }; }); return [g.id, { home: g.home.abbr, away: g.away.abbr, first: hist[0], last: hist.at(-1), n: hist.length, hist }]; }).filter(([, m]) => m.n));
    return { ok: true, sport, splits: { ok: true, source: 'sample', book: 'DraftKings', error: null, fetched: Math.round((W.now - 9 * MIN) / 1000), games: games.map((g) => ({ away: side(g, false), home: side(g, true) })) }, movement, pollSeconds: 900 };
  }

  /* --------------------------------------------------------------- router
   * respond(address) returns the payload, or undefined for an address the pack
   * does not know. */
  function espn(W, rawPath, q, opts) {
    const path = rawPath.replace('/leagues/', '/');
    if (path.includes('/golf/')) return { events: [] };
    const sport = SPORTS.find((s) => path.includes(`/${PATHS[s]}/`) || path.endsWith(`/${PATHS[s]}`)); if (!sport) return undefined;
    const tail = path.split('/').pop(), key = path.match(/\/teams\/([^/]+)/)?.[1], t = key && (byId(sport, key) || TEAMS[sport].find((x) => x.abbr.toLowerCase() === key.toLowerCase())), core = rawPath.includes('/leagues/');
    if (tail === 'scoreboard') return board(W, sport, q);
    if (tail === 'summary') return summary(W, sport, q.get('event'), opts);
    if (tail === 'news') return news(W, sport, byId(sport, q.get('team')));
    if (tail === 'standings') return standings(W, sport, q);
    if (tail === 'rankings') return rankings(W, sport);
    if (tail === 'powerindex') return {}; // no power index: the app falls back to its own college rating
    if (tail === 'injuries') return injuries(W, sport, W.now - 40 * MIN);
    if (tail === 'teams') return { sports: [{ leagues: [{ teams: TEAMS[sport].map((x) => ({ team: teamPayload(sport, x) })) }] }] };
    if (t) {
      if (tail === 'schedule') return schedule(W, sport, t, q);
      if (tail === 'depthcharts') return depth(W, sport, t, W.now - 6 * HOUR, core);
      if (tail === 'roster') return rosterPayload(sport, t);
      if (tail === 'statistics') return seasonStats(W, sport, t);
      if (tail === 'leaders') return seasonLeaders(W, sport, t);
      if (tail === key) return teamDetail(W, sport, t);
    }
    return undefined;
  }
  function file(W, name) {
    if (name === 'draftkings-evidence.json') return (W.evidence ||= evidence(W));
    if (name === 'nfl-football-live.json') return footballHistory(W, W.now);
    if (name === 'market-check.json') return marketCheck(W, W.opts || {});
    if (name === 'nfl-qb-overrides.json') return { schema: 1, overrides: [] };
    if (name === 'cbb-history.json') { const L = [...lastSeason(W, 'cbb').games, ...W.leagues.cbb.games].filter((g) => g.state === 'post'); return { schema: 1, season: W.leagues.cbb.year, generatedAt: iso(W.now - 4 * HOUR), source: 'Sample season', games: L.map((g) => [g.id, iso(g.start), g.year, g.home.id, g.away.id, g.hs, g.as, !!g.neutral]) }; }
    return undefined;
  }
  function respond(address, W, opts = {}) {
    W.opts = opts;
    const u = new URL(address, 'https://app.invalid/'), path = decodeURIComponent(u.pathname), host = u.hostname;
    if (host.endsWith('.supabase.co')) {
      if (path.endsWith('/functions/v1/espn-teams')) return respond('https://site.api.espn.com' + u.searchParams.get('path'), W, opts);
      const name = path.match(/\/rest\/v1\/(\w+)$/)?.[1];
      return name && rest(TABLES[name] ? TABLES[name](W, opts) : [], u.search);
    }
    if (host.endsWith('.espn.com')) return espn(W, path, u.searchParams, opts);
    if (host.endsWith('.onrender.com')) { const bets = path.match(/^\/api\/betting\/(\w+)\/report$/); return bets ? betting(W, bets[1]) : path.startsWith('/api/articles/') ? articles(W) : fantasy(W, path, u.searchParams); }
    if (host === 'raw.githubusercontent.com' || host === 'app.invalid') return file(W, path.split('/').pop());
    return undefined;
  }

  const api = { isSample, build, kickoffs, footballCalendar, eastern, dayKey, finals, record, saved, grade, respond, TEAMS, SPORTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root.document && isSample(root.location?.search)) install(root);

  /* ------------------------------------------------------------- isolation */
  function badge(label, color) {
    // One or two letters: a crest is often drawn at 24px, where three do not read.
    const text = label.length > 2 ? label[0] : label;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><rect width="100" height="100" rx="24" fill="#${color}"/><text x="50" y="${text.length > 1 ? 69 : 73}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="${text.length > 1 ? 54 : 66}" fill="#ffffff">${text}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg).replace(/[()']/g, (c) => '%' + c.charCodeAt(0).toString(16))}`;
  }
  function picture(address) {
    const logo = address.match(/teamlogos\/(nfl|nba|mlb|ncaa)\/500(?:-dark)?\/(?:scoreboard\/)?([^/.]+)\.png/i);
    if (logo) {
      const t = logo[1] === 'ncaa' ? byId('cfb', logo[2]) || byId('cbb', logo[2]) : TEAMS[logo[1]].find((x) => x.abbr.toLowerCase() === logo[2].toLowerCase()) || byId(logo[1], logo[2]);
      return badge(t ? t.abbr.replace(/&.*/, '') : logo[2].slice(0, 2).toUpperCase(), t ? t.color : '4a5568');
    }
    const face = address.match(/headshots\/.*?(\d+)\.png/);
    if (face) for (const r of rosters.values()) for (const p of Object.values(r)) if (p.id === face[1]) return badge(p.name.split(' ').map((x) => x[0]).slice(0, 2).join(''), p.team.color);
    return badge('S', '4a5568');
  }
  function install(win) {
    const doc = win.document, here = win.location, realFetch = win.fetch.bind(win), put = (target, name, descriptor) => Object.defineProperty(target, name, { configurable: true, ...descriptor });
    const outside = (address) => { try { const u = new URL(address, doc.baseURI); return /^https?:$/.test(u.protocol) && u.origin !== here.origin; } catch (_) { return false; } };

    // 1. The browser's own backstop: nothing may be fetched from another site.
    const csp = doc.createElement('meta');
    csp.httpEquiv = 'Content-Security-Policy';
    csp.content = "default-src 'self' 'unsafe-inline' data: blob:; connect-src 'self'; form-action 'self'; frame-src 'self'; object-src 'none'";
    doc.head.append(csp);

    // 2. No saved data. If these cannot be replaced, stop rather than read the real ones.
    const memory = () => {
      const map = new Map(), own = { getItem: (k) => map.get(String(k)) ?? null, setItem: (k, v) => void map.set(String(k), String(v)), removeItem: (k) => void map.delete(String(k)), clear: () => map.clear(), key: (i) => [...map.keys()][i] ?? null };
      return new Proxy(own, {
        get: (o, k) => (k === 'length' ? map.size : k in o ? o[k] : typeof k === 'string' ? map.get(k) : undefined),
        set: (_, k, v) => (map.set(String(k), String(v)), true), has: (o, k) => k in o || map.has(k), deleteProperty: (_, k) => (map.delete(k), true),
        ownKeys: () => [...map.keys()], getOwnPropertyDescriptor: (_, k) => (map.has(k) ? { value: map.get(k), writable: true, enumerable: true, configurable: true } : undefined),
      });
    };
    for (const name of ['localStorage', 'sessionStorage']) {
      const store = memory();
      put(win, name, { get: () => store });
      if (win[name] !== store) { win.stop(); doc.documentElement.textContent = 'Sample mode cannot run in this browser.'; throw new Error('sample mode: storage could not be isolated'); }
    }
    for (const name of ['indexedDB', 'caches', 'WebSocket', 'EventSource', 'BroadcastChannel']) put(win, name, { value: undefined });
    delete win.Navigator.prototype.serviceWorker;
    put(win.navigator, 'sendBeacon', { value: () => true });
    put(win.navigator, 'onLine', { get: () => true });
    for (const type of ['storage', 'online', 'offline']) win.addEventListener(type, (e) => e.stopImmediatePropagation(), true);

    // 3. Feeds. The app's own files load; everything else is answered here.
    let world;
    const ready = new Promise((done) => (doc.readyState === 'loading' ? doc.addEventListener('DOMContentLoaded', done, { once: true }) : done()));
    const unknown = (win.sportsSampleUnknown = []); // addresses the pack had no answer for
    async function feed(input, init = {}) {
      const address = new URL(typeof input === 'string' ? input : input.url || String(input), doc.baseURI), local = address.origin === here.origin;
      if (local && !/\/data\/[\w-]+\.json$/.test(address.pathname)) return realFetch(input, init);
      await ready; // the app's own model scripts are part of the pack's forecasts
      if (init.signal?.aborted) throw new win.DOMException('Aborted', 'AbortError');
      world ||= build(Date.now());
      const data = respond(local ? address.pathname.split('/').slice(-2).join('/') : address.href, world, { engine: win.SportsHubNFLLive, signals: win.SportsHubSignalsCore, studies: win.SportsHubFootballResearch });
      if (data === undefined && local) return realFetch(input, init);
      if (data === undefined) unknown.push(address.href);
      return new win.Response(JSON.stringify(data ?? {}), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    win.fetch = feed;
    win.XMLHttpRequest = class extends win.EventTarget { open() {} setRequestHeader() {} abort() {} send() { setTimeout(() => { this.onerror?.(); this.dispatchEvent(new win.Event('error')); }); } };

    // Today's record card asks the record math for one model version, the one college football and
    // baseball use; Models asks for each league's own. Here both get each league's own, so the two
    // screens count the same sample rows. The real app is not changed.
    let math;
    put(win, 'SportsHubAI', { get: () => math, set: (v) => { math = Object.freeze({ ...v, evaluate: (rows, version) => v.evaluate(rows, typeof version === 'string' ? (sport) => win.SportsHubNFLLive?.versionFor(sport) ?? version : version) }); } });

    // 4. Pictures from other sites become letter badges before the page asks for them.
    const swap = (v) => (typeof v === 'string' && outside(v) ? picture(v) : v);
    const swapHtml = (html) => (typeof html === 'string' && /https?:\/\//.test(html) ? html.replace(/(<(?:img|image)\b[^>]*?\s(?:src|href|xlink:href)=)(["'])(https?:\/\/.*?)\2/gi, (m, pre, quote, url) => `${pre}"${swap(url.replace(/&amp;/g, '&'))}"`).replace(/url\((["']?)(https?:\/\/[^"')]+)\1\)/gi, (m, quote, url) => `url(${swap(url)})`) : html);
    for (const [proto, name] of [[win.Element.prototype, 'innerHTML'], [win.Element.prototype, 'outerHTML']]) { const d = Object.getOwnPropertyDescriptor(proto, name); put(proto, name, { ...d, set(v) { d.set.call(this, swapHtml(v)); } }); }
    const insert = win.Element.prototype.insertAdjacentHTML; win.Element.prototype.insertAdjacentHTML = function (where, html) { return insert.call(this, where, swapHtml(html)); };
    const src = Object.getOwnPropertyDescriptor(win.HTMLImageElement.prototype, 'src'); put(win.HTMLImageElement.prototype, 'src', { ...src, set(v) { src.set.call(this, swap(String(v))); } });
    const attribute = win.Element.prototype.setAttribute; win.Element.prototype.setAttribute = function (name, v) { return attribute.call(this, name, /^(img|image)$/i.test(this.tagName) && /^(src|href|xlink:href)$/i.test(name) ? swap(String(v)) : v); };

    // 5. Links that would leave the sample stay put.
    win.open = () => null;
    win.addEventListener('click', (e) => {
      const a = e.target.closest?.('a[href]'); if (!a) return;
      const u = new URL(a.href, doc.baseURI);
      if (u.origin === here.origin && u.pathname === here.pathname && isSample(u.search)) return;
      e.preventDefault(); e.stopPropagation(); note('Links to other pages are off in the sample.');
    }, true);
    function note(text) {
      doc.querySelector('.sample-note')?.remove();
      const n = doc.createElement('div'); n.className = 'sample-note'; n.setAttribute('role', 'status'); n.textContent = text; doc.body.append(n); setTimeout(() => n.remove(), 2600);
    }

    // 6. The tag in the header, in place of the app's LIVE badge: nothing here is live. The header
    // gives up its date and name a little sooner to fit it.
    const style = doc.createElement('style');
    style.textContent = '@container duo-header (max-width:430px){:root[data-palette] .desk-shell .topbar #hub-date{display:none}}@container duo-header (max-width:340px){:root[data-palette] body.desk-shell .topbar .desk-wordmark>span:last-child{display:none}}#mode-badge{display:none!important}.sample-tag{flex:none;margin:0 4px 0 12px;padding:3px 7px;border-radius:6px;background:#ffd34d;color:#1b1500;font:800 11px/1.2 system-ui,sans-serif;letter-spacing:.06em}.sample-note{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:9999;max-width:88vw;padding:10px 14px;border-radius:10px;background:#101b2d;color:#fff;font:600 13px/1.35 system-ui,sans-serif}';
    ready.then(() => { doc.head.append(style); const tag = doc.createElement('span'); tag.className = 'sample-tag'; tag.title = 'Made-up results. Nothing here is live or saved.'; tag.textContent = 'SAMPLE'; doc.querySelector('.topbar .desk-wordmark')?.after(tag); });
  }
})(globalThis);
