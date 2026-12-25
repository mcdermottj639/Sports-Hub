# Sports Hub v402 feature map

The 175 IDs follow the v394 capability inventory in order. This is a structural review of routes, controls and source files. Full interactive acceptance still requires separate checks with device layouts, live feeds, saved history and connected leagues. **Parked** features stay disabled. **External** links leave the app.

## Layout contract

Full uses one scrolling page. On the open display, select a score to inspect its detail across the available width. Check the rank line against each ordinal, then switch to All ranks and Last five. On phone, check Close at the left of the sheet. Book remains a deliberate selection. Check the bottom of the agenda, model record, paper receipts, tables and secondary routes in both themes. Shared destination styles are in `duo-hub.css`. No route is retired.

## New entry points

| Open | What to inspect | Implementation |
| --- | --- | --- |
| Today · `#/today` | `#hub-today` score strip follows the ticker filters. Saved scores keep the last clock and a label in the strip, agenda, seated preview and detail. The cover and Your board follow. All games jumps to the original agenda. Header theme choice persists. | `duo-hub.js`, `duo-hub.css` |
| Today › game | Full-width selected game on the open display, compact sheet on phone or optional Book detail pane. Linked rank lines and radar. Overview and Market, plus NFL and NBA Team stats and Last five. Full report opens Matchup Lab for dated schedule snapshots. | `duo-hub.js`, `duo-ranks.js` |
| Today › Your board › replay | Historical football play controls, field and win probability | `duo-replay.js` |
| Models or Today › Your board | Market map compares pregame prices and forecasts. Return matrix opens game days, tickets and benchmarks. | `duo-models.js` |
| Fantasy › Lineup field | Starter, bench and opponent comparisons with player research when a synced roster is available | `duo-fantasy.js` |
| Leagues, Research, More and full reports | Existing panels and routing with updated section styles | `duo-sections.css`, `desk-core.js`, `desk.js` |
| Any address with `?sample=1` added | The same screens on a made-up season, for test copies and pictures. No network, no saved data, SAMPLE tag in the header. Never the default and never remembered. | `sample-mode.js` |

The tables point to the original implementation where a new view adds a second entry point. Tools & labs opens from More at `#/tools`. League research is available at `#/nfl/research`, `#/cfb/research` and `#/nba/research`.

## Navigation

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 001 | Primary navigation | Phone dock and desktop sidebar. Active tab and page title carry location. | `index.html` |
| 002 | All destinations | More › grouped directory and direct Fantasy section shortcuts | `desk.js` |
| 003 | League switcher | Leagues › teams, sports and supported props | `desk.js` |
| 004 | Global search | Header search or More › Search. Check shortcuts, results, notes and focus return. | `desk.js` |
| 005 | History and links | Any panel › hash link or report › Back to the prior scroll position | `desk.js` |
| 006 | Section controls | Section headers › expand, collapse, jump and return to top | `app.js` |
| 007 | Accessibility | Skip link › main panel. Check status text, keyboard focus and crest fallback. | `index.html` |

## Duo

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 008 | Layout settings | More › Fold layout. Check Full (default), Book, Top · bottom, Automatic, diagnostics and saved choice. | `duo.js` |
| 009 | Screen behavior | Header split toggle on inner screen. Check hinge, safe areas and compact outer screen. | `duo.js` |
| 010 | Reading position | Back or reload › document or active pane scroll restoration | `duo.js` |
| 011 | Split view | Today › Book list and detail. Top · bottom uses the lower agenda and upper featured game. | `duo.js` |

## Settings

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 012 | Sources | More › About & data. Today › Your board › Sources adds snapshot timing. | `index.html` |
| 013 | Data storage | About & data › feed cache count, space and separate clear action | `app.js` |
| 014 | Feed status | Today › refresh, retry, collection status, stale data and version footer | `desk.js` |
| 015 | Offline access | Installed app › versioned shell cache and network refresh | `sw.js` |
| 016 | History storage | Models › Performance › saved history and prior versions. Read-only official records. | `cloud-ai.js` |

## News & scores

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 017 | Ticker | Score rail › pause, open, filter by league or content, live only, reset. Score filters apply before the 40-game cap | `ticker.js` |
| 018 | Live scores | Score rail › visible live updates, reconnect and resume | `app.js` |
| 019 | Headlines | More › News & scores › headline › summary and source | `app.js` |
| 020 | My teams | News & scores › My Teams › game report | `app.js` |
| 021 | Golf | Parked · News & scores › seasonal leaderboard container stays empty | `app.js` |

## Today

Score strip references checked December 16, 2026, from published documentation.
The comparisons below describe the sources and how they informed this change.
No device-specific behavior was inferred from them.

| Reference | Documented pattern | Use in Sports Hub | Tradeoff |
| --- | --- | --- | --- |
| [Apple Sports](https://support.apple.com/guide/apple-sports-app/view-schedules-and-scores-apd5a38547d1/web) | Switch the schedule or scores to particular teams or leagues | Apply ticker choices to the Today strip immediately so the two views agree | The complete agenda keeps its own filters |
| [NBA](https://support.watch.nba.com/hc/en-us/articles/360057885713-Adjusting-Time-Settings) | Time zone settings affect the schedule a fan sees | Identify Eastern starts so the time is clear when traveling | Today keeps its existing Eastern clock |
| [Live Score US](https://live-score.us/about-us) | Names the selected time zone and shows the live game clock | Keep time, league and saved status visible even on a small screen | The second line adds 11 pixels on compact screens |


| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 022 | Shortcuts | Below the new board › Matchup Lab, Fantasy, saved games and results | `index.html` |
| 023 | Games ahead | Your board › All games › The games ahead. Weekly football, daily slates, times, TV and retry. | `desk.js` |
| 024 | Slate filters | The games ahead › day, saved, sport and edge filters, more rows and reset | `desk.js` |
| 025 | Game signals | Agenda row › saved and current lines, no-vig gap, underdog flip and guide | `desk.js` |
| 026 | Game probability | Agenda row › model and raw implied moneyline bars, including margin | `desk.js` |
| 027 | Biggest edge | Agenda › positive raw gap among visible games › exact row. Research only. | `desk.js` |
| 028 | Game detail | Score strip › game center › Full report. Agenda retains live field and NFL or NBA Lab access. | `desk.js` |
| 029 | Briefing counts | Below agenda › counts for games, saved forecasts, prices, pending grades and bookmarks | `desk.js` |
| 030 | Where to focus | Where to focus › forecasts, flagged fantasy starters and challenger | `desk.js` |
| 031 | Model signals | Collapsible model watchlist › frozen forecasts, separate from game bookmarks | `app.js` |
| 032 | Official record | Model record › winner, spread and total tiles, priced samples and paper ROI | `desk.js` |

## Watchlist

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 033 | Save and remove | Today, model board or reports › bookmark. Check 80-game limit and undo. | `desk.js` |
| 034 | Saved games | Today › Saved or More › Watchlist › Open game report | `desk.js` |
| 035 | Notes | Watchlist › game note. Check device autosave, 800-character limit and search. | `desk.js` |

## Matchup Lab

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 036 | Game selector | Today › Matchup Lab or Research › embedded comparison, separate NFL and NBA choices | `sports-evidence.js` |
| 037 | Browse and return | Lab › period, previous, next and exact game link. Back returns to the report. | `sports-evidence.js` |
| 038 | Evidence status | Lab › dated snapshot, stale warning, refresh and retry | `sports-evidence.js` |
| 039 | Team comparison | Lab › team profiles and ranks. Today › Team stats adds a quick comparison. | `sports-evidence.js` |
| 040 | Form history | Lab › pregame opponents, margins, rest and streak. Today › Last five adds recent form. | `sports-evidence.js` |
| 041 | Forecast comparison | Lab › saved score forecast and recent-form baseline | `sports-evidence.js` |
| 042 | Model and market | Lab › prediction rationale, market lines, price times and cautions | `matchup-context.js` |
| 043 | Game context | Lab › records, predictor, availability, venue, weather and final statistics | `matchup-context.js` |
| 044 | Final | Completed matchup › result, margin, total and saved grades | `sports-evidence.js` |
| 045 | Model check | Research › embedded Lab › Model check, matched errors and bias | `sports-evidence.js` |
| 046 | Score audit | Research › embedded Lab › Score audit, mismatched, pending and missing finals | `sports-evidence.js` |

## Markets

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 047 | Game report | League game or Today › Full report › matchup, status, clock and last play | `app.js` |
| 048 | Game report / Refresh | Open live report › updates retain pregame calls, expanded details and position | `app.js` |
| 049 | Game report / Field | NFL or ranked CFB report › field, possession, drive and probability | `football-field.js` |
| 050 | Game report / Box score | Live or completed report › periods, team stats, leaders and player lines | `app.js` |
| 051 | Game report / Markets | Report › moneyline, spread and total, prices, confidence and withheld reads | `app.js` |
| 052 | Game report / Saved picks | Report › locked forecast, revisions, study windows, archived inputs and settlement | `saved-game-report.js` |
| 053 | Line movement | Report › first and latest observations. Today › Market adds saved quote history. | `app.js` |
| 054 | Books | Report › available provider quotes and consensus | `app.js` |
| 055 | Betting splits | Report › ticket and handle percentages, differences and delays | `app.js` |
| 056 | Odds history | Report › price history by book and market with prediction marker | `betting-signals-ui.js` |
| 057 | Signals | Report › system inputs, missing evidence and linked results | `betting-signals-ui.js` |

## Models

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 058 | League selector | Models › All or league chips. Direct views use `#/models/all/picks` with a league in place of All. | `app.js` |
| 059 | Forecasts / Overview | All › Forecasts › daily counts and weekly football coverage | `app.js` |
| 060 | Forecasts / League | League › Forecasts › alerts, tiers, passes, missing prices and prior slate | `app.js` |
| 061 | Forecasts / Game | Forecasts › one card per game with sides, confidence, projected margin and total | `app.js` |
| 062 | Forecasts / Details | Game card › fair odds, expected return and factors. Market map adds ranked gaps. | `app.js` |
| 063 | Forecasts / Lock status | Forecasts › first saved call, price fills, lock and fallback status | `forecast-lock.js` |
| 064 | Board guide | Forecasts › capture status, glossary, units and evidence limits | `app.js` |
| 065 | Model info | Model info › league method, formulas, limitations and NFL weights | `app.js` |
| 066 | Player props | Player props › experimental selections for NFL, ranked CFB, NBA and MLB | `player-props.js` |
| 067 | Player props / Evidence | Prop › probabilities, recent samples, hit rates, saved lines and game logs | `player-props.js` |
| 068 | Player props / Results | Player props › version, method, settled record and paper profit | `player-props.js` |

## Performance

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 069 | Filters | Models › Performance, Trends or Game history › window, market, league and version | `performance-ui.js` |
| 070 | Official record | Performance › winner and spread headline, separate totals, prices, pushes and voids | `performance-ui.js` |
| 071 | Trends | Trends › league › cumulative units and weekly results. Return matrix adds day drilldown. | `performance-ui.js` |
| 072 | Benchmarks | League › Trends › matched baselines. Return matrix › selected market benchmark. | `performance-core.js` |
| 073 | Splits | League › Trends › venue, side, favorite and projected gap | `performance-core.js` |
| 074 | Underdog flips | Performance › Underdog flips › fair odds, outcomes and returns | `performance-ui.js` |
| 075 | Closing line value | NFL or CFB › Trends › last observed pregame spread and total | `performance-ui.js` |
| 176 | Market Check | Performance › Market Check table by league and market › Full Market Check page. Badges on Today rows and the ticker. | `market-check-status.js` |
| 177 | Football totals | NFL and college totals read “Model 46.1 · line 44.5” with no over or under on Today, reports, Models, the hub, Matchup Lab and Market Check. Performance › Football totals test has the reason. Past results stay in the records. | `market-check-status.js` |
| 178 | Waiting for both teams | A playoff or tournament game with a side still open (“TBD”, “CLE/CHW”) shows its line and “Waiting for both teams” on Today, league boards and reports, with no forecast, gap, headline or ticker entry. The pick is saved on the first run after ESPN names both teams. | `supabase/functions/_shared/known-teams.js` |
| 076 | Calibration and accuracy | League › Trends › calibration and projection errors by game | `performance-core.js` |
| 077 | Diagnostics | Models › Calibration › current and archived diagnostics, bins, tiers and bias | `app.js` |
| 078 | Game history | Game history › search, status and more games | `performance-ui.js` |
| 079 | Game history / Evidence | Game history › expand game for finals, original calls, inputs, grades and units | `performance-ui.js` |

## Research

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 080 | Research home | Research › league systems, model comparisons, history, methods and official results | `index.html` |
| 081 | Systems | League research › fixed NFL rules and exploratory conditions for NFL, ranked CFB and NBA | `betting-signals-ui.js` |
| 082 | Systems / Filters | Systems › dates, market, cohort, venue, side, rest, rank, matchup and line | `betting-signals-ui.js` |
| 083 | Situations | Situations › search, sort, minimum games and saved filters | `betting-signals-ui.js` |
| 084 | Situations / Details | Situation › coverage, conditions, comparison, returns and cumulative units | `betting-signals-ui.js` |
| 085 | Systems / Results | Rule › active matches, priced sample, quality and settled entries | `betting-signals-ui.js` |
| 086 | Challengers | Research › Current vs challenger › NFL or CFB matched games | `football-development.js` |
| 087 | Challengers / Development | League research › football development › early and late windows, model and book | `football-development.js` |
| 088 | Challengers / My reviews | Football development › device review, factors, blend and export | `football-development.js` |
| 089 | NFL validation | NFL research › historical replay and forward validation, Brier scores and blends | `nfl-football-ui.js` |
| 090 | Challengers / Archive | Football development › archived NFL versions and previous evidence | `football-development.js` |
| 091 | Scouting notes | NFL research › scouting notebook, source, expiry and fact or opinion | `nfl-football-ui.js` |
| 092 | Signals Lab | More › Signals Lab (`signals-lab.html`) › singles, fades, pairs, stacks and weekly results | `signals-lab.js` |
| 093 | Signals Lab / Log | Signals Lab › local entries, remove and final-score fill | `signals-lab.js` |

## Eagles

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 094 | Overview | Leagues or Today › Eagles › record, form, last result and section links | `app.js` |
| 095 | Schedule | Eagles › Next Opponent and schedule › results and game context | `app.js` |
| 096 | Playoff race | Eagles › Standings › division, projected pace and wild-card cut | `app.js` |
| 097 | News and staff | Eagles › headlines, analysis and coaching staff | `index.html` |
| 098 | Stats | Eagles › season rankings and player leaders | `app.js` |
| 099 | Depth chart | Eagles › depth chart › field, list, specialist units and roster fallback | `app.js` |

## Red Sox

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 100 | Overview | Leagues or Today › Red Sox › recent form, next game, news and manager | `app.js` |
| 101 | Schedule | Red Sox › schedule › recent results, trend and upcoming window | `app.js` |
| 102 | Playoff race | Red Sox › standings › division, projected pace and wild-card pool | `app.js` |
| 103 | Stats | Red Sox › batting, pitching, leaders and team analysis | `app.js` |
| 104 | Roster | Red Sox › rotation, bullpen, closer and position groups | `app.js` |

## NFL

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 105 | Games | Leagues › NFL › weekly schedule, market board, team detail, reports and news | `app.js` |
| 106 | Power rankings | NFL › power rankings › record, point differential and fallback season | `app.js` |
| 107 | Playoff picture | NFL › playoff picture › conference seeds, cut and teams in contention | `app.js` |
| 108 | Game report / Football read | NFL game › report › quarterback scenarios, drivers, personnel, weather and ranges | `nfl-football-ui.js` |
| 109 | Game report / Tendencies | NFL game › report › fourth-down, close-game and weather samples | `nfl-football-ui.js` |
| 110 | Picks and research | NFL › model board or Research › systems, prime time and development | `app.js` |

## CFB

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 111 | Top 25 games | Leagues › College football › weekly ranked slate, lines, future games and reports | `app.js` |
| 112 | Top 25 scope | Today, ticker, weekly board and forecasts › at least one rank 1–25. Retain prior grades. | `app.js` |
| 113 | Rankings and news | College football › poll source, records, movement, votes and news | `app.js` |
| 114 | Playoff field | College football › estimated top 12 and first teams out | `app.js` |
| 115 | Research | College research › ranked games, conferences, FPI challenger and baseline totals | `football-development.js` |

## NBA

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 116 | Games | Leagues › NBA › dates, next slate, preseason scores, playoffs and retry | `nba-page.js` |
| 117 | Standings and news | NBA › conference standings and headlines | `nba-page.js` |
| 118 | Model and research | NBA › Models or Research › tipoff locks, history, method, rest and back-to-backs | `index.html` |

## CBB

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 119 | Coverage | Leagues › College basketball › Top 25, D1 tournaments or both, independent of CFB | `index.html` |
| 120 | Games | College basketball › dates, counts, empty state, retry and game reports | `cbb-page.js` |
| 121 | Model and results | Models › CBB › research forecasts, three markets, results and method. Props excluded. | `index.html` |

## MLB

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 122 | Daily board | Leagues › MLB › model board, results, props and reports. News via News & scores. | `index.html` |
| 123 | Game report / Matchup | MLB report › probable starters, pitching form, hitters and OPS | `app.js` |
| 124 | Game report / Live | Live MLB report › diamond, runners, count, outs, batter, pitcher and inning lines | `app.js` |

## Fantasy HQ

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 125 | Connection | Fantasy › football sync status, refresh, retry and prior complete matchup | `fantasy-sync.js` |
| 126 | Football / Views | Fantasy › switch live league, Matchup HQ and draft prep | `app.js` |
| 127 | Football / This week | Live league › This Week › score, opponent, remaining projection and estimated odds | `app.js` |
| 128 | Football / Lineup | Start / Sit › alerts, byes, injuries and alternatives. Lineup field adds player comparisons. | `app.js` |
| 129 | Football / Roster | My Roster › reserves, position depth, roster shape and scoring context | `app.js` |
| 130 | GM / Needs | More › Waivers & trades › roster priorities, position grades and replacement levels | `app.js` |
| 131 | GM / Waivers | Waiver Wire › offers, drops, flex options and missing feed | `app.js` |
| 132 | GM / Trades | GM › trade targets, roster fit and potential returns. Lineup field links to trades. | `app.js` |
| 133 | Season / Scoring | Season › weekly scoring, schedule luck, all-play and rank comparison | `app.js` |
| 134 | Season / Standings | Season › standings, playoff cut and available odds | `app.js` |
| 135 | Matchup HQ / Overview | Matchup HQ › paths to victory, drivers, stacks, slots and spotlights | `matchup-hq.js` |
| 136 | Matchup HQ / Rooting guide | Matchup HQ › Rooting guide › both sides by kickoff window | `matchup-hq.js` |
| 137 | Matchup HQ / Lineup lab | Matchup HQ › What if? › change starters, reset, compare bench and ranges | `matchup-hq.js` |
| 138 | Matchup HQ / Player intel | Matchup HQ › Player intel › rosters, recent usage, availability, logs and matchup notes | `matchup-hq.js` |
| 139 | Matchup HQ / History | Matchup HQ › rivalry, postseason, scoring range, trend and standings | `matchup-hq.js` |
| 140 | Draft prep / Advice | Draft prep › advice articles, cached fallback and sources | `app.js` |
| 141 | Draft prep / Team research | Draft prep › division and team › depth, health, role, opportunity and news | `app.js` |
| 142 | Draft prep / Players | Draft prep › player profile › outlook, tier, news and board action | `app.js` |
| 143 | Draft prep / Strategy | Draft prep › keepers, order, turn plan, contract targets and timeline | `app.js` |
| 144 | Draft prep / My board | Draft prep › personal board, autofill, exclusions, positions, tiers and edits | `app.js` |
| 145 | Baseball / Roster | Parked · baseball roster, sync, manual edits and player lines | `app.js` |
| 146 | Baseball / Matchup | Parked · baseball category projections, opponent, league and postseason analysis | `app.js` |
| 147 | Baseball / Moves | Parked · baseball strength, free agents, add/drop and waiver timing | `app.js` |
| 148 | League History | External · Fantasy › league history and rankings link to the shared archive | `index.html` |

## Pick’em

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 149 | This week | More › Pick’em › week selector, sides, key limit and scoring | `app.js` |
| 150 | Game picks | Weekly game › locked pool line, market drift, splits, saved side and flips | `app.js` |
| 151 | Tiebreaker | Last kickoff › combined score, predicted total, final and miss | `app.js` |
| 152 | Pick entry | Weekly entry › optional pasted text or link, preview and confirm | `app.js` |
| 153 | Season | Season › week detail and model comparison graded on locked pool spreads | `app.js` |
| 154 | Setup | Setup › scoring, backup, restore and season deletion | `app.js` |

## Labs

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 155 | NFL mock / Setup | Tools & labs › NFL Mock Draft (`draft.html`) › team, rounds, order and class source | `draft.js` |
| 156 | NFL mock / War room | NFL mock › search, positions, simulation, CPU needs, log and autosave | `draft.js` |
| 157 | NFL mock / Trades | NFL mock › exchange picks, value chart and ledger | `draft.js` |
| 158 | NFL mock / Recap | NFL mock › grades, needs, reaches, position mix, rounds and restart | `draft.js` |
| 159 | Fantasy mock / Setup | Tools & labs › Fantasy Mock Draft › teams, rounds, slot and keepers | `app.js` |
| 160 | Fantasy mock / Picks | Fantasy mock › search, filter, pick, simulate, roster and log | `app.js` |
| 161 | Fantasy mock / Recap | Fantasy mock › grade, value, keeper flags, reasons and restart | `app.js` |
| 162 | Trivia / Daily | Tools & labs › Sports Trivia Lab (`trivia.html`) › daily challenge, streak and review | `trivia.js` |
| 163 | Trivia / Categories | Trivia › free play, football, baseball, basketball, college and mixed categories | `trivia.js` |
| 164 | Trivia / Beyond sports | Trivia › Sports Mix and general topics, attribution and cached fallback | `trivia.js` |
| 165 | Trivia / Live IQ | Trivia › Live Sports IQ › recent results, standouts and fallback | `trivia.js` |
| 166 | Trivia / Record | Trivia › lifetime accuracy, high scores, streak and saved results | `trivia.js` |
| 167 | Power Rankings Lab | External · Tools & labs › Power Rankings Lab opens the separate archive | `index.html` |

## Workout

| ID | Capability | Where to check in v402 | Source |
| --- | --- | --- | --- |
| 168 | Program | Tools & labs › Workout Lab (`workout.html`) › split, schedule and totals | `workout.js` |
| 169 | Coverage and add-ons | Workout Lab › muscle coverage, gap blocks, conditioning and add-ons | `workout.js` |
| 170 | Plan | Plan › warm-up, timed blocks, load, alternatives, cues, diagrams and cooldown | `workout.js` |
| 171 | Share plan | Plan › link or text, clipboard fallback, recipient view and session entry | `workout.js` |
| 172 | Session | Session › blocks, sets, elapsed time, previous loads, weights and progress | `workout.js` |
| 173 | Session / Settings | Session › rest timer, alerts, sound, vibration, auto-rest, units and appearance | `workout.js` |
| 174 | Session / Summary | Session › finish or discard, duration, sets, estimated tonnage and daily minutes | `workout.js` |
| 175 | History | History › weekly comparison, average session and 14-day minutes chart | `workout.js` |
