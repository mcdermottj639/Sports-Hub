/* Are both teams known? One rule for the scheduled collector and the app (v402).
 *
 * ESPN lists playoff and tournament games before the teams are set. The NFL and both
 * college leagues mark the open side with id "-1" (home) or "-2" (away) and the name "TBD".
 * Two baseball picks saved in October name both possible teams instead ("Phillies/Braves",
 * "CLE/CHW"); their ids were not kept. Checked Dec 23 2026 on 1,473 games and all 1,220
 * listed teams in five leagues: 91 games were open, every real id is a positive number, and
 * no real name is TBD or has a slash.
 *
 * A forecast against an open side is not a forecast, and saved picks are first-write-wins,
 * so it would also block the real one. No pick is made until both teams are known. Nothing
 * remembers the skip, so the game then goes through the normal path by itself.
 */
(function(root){
 'use strict';
 const open=text=>/\/|\bTBD\b/i.test(String(text??''));
 const known=t=>!!t&&!(Number(t.id??0)<=0)&&!!(t.abbr||t.name)&&!open(t.abbr)&&!open(t.name);
 const api=Object.freeze({
  // May this game get a pick? {home,away}, each with ESPN's id, abbr and name.
  both:g=>known(g?.home)&&known(g?.away),
  // Was a saved pick made too early? Only its matchup text says so, e.g. "TBD @ WAKE".
  open,
  // Should a screen say "Waiting for both teams"? By name: some stored games carry no ids.
  waiting:g=>[g?.home,g?.away].some(t=>open(t?.abbr||t?.name)),
 });
 root.SportsHubKnownTeams=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
