"""Lab measurement, not a bet. Builds one tidy row per game for the football totals lab.

Inputs (downloaded once, kept outside this repo; see lab/TOTALS-PLAN.md for licences):
  DATA/nfl-replay.json   node lab/totals/nfl-features.cjs HISTORY.json DATA/nfl-replay.json
  DATA/nfl-history.json  python3 scripts/nfl-data.py --start 2006 --end 2026 --output ...
  EXT/nflverse/games.csv nflverse/nfldata data/games.csv
  EXT/cfb/sched_YYYY.csv, cfb_line_odds.csv.gz   sportsdataverse/cfbfastR-data
  DATA/cfb_games.pkl, cfb_replay2.pkl, cfb_logs.csv    python3 lab/totals/prep_data.py college DATA EXT
  EXT/cfb/espn/betting_2026.csv                  sportsdataverse-data espn_cfb_betting
  DATA/quotes_total_changes.json                 the app's own saved quotes (read-only export)
Usage: python3 lab/totals/build_data.py nfl|cfb DATA EXT
Outcomes are written to the file but nothing here summarises them.
"""
import csv, datetime as dt, json, os, sys
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ratings import Ratings

UTC = dt.timezone.utc
ALIAS = {'OAK': 'LV', 'SD': 'LAC', 'STL': 'LA', 'LAR': 'LA', 'WSH': 'WAS'}
al = lambda t: ALIAS.get(t, t)
GRID = [(p, c, h) for p in (3, 6, 12) for c in (0.4, 0.7) for h in (None, 45)]
key = lambda g: f"p{g[0]}_c{g[1]}_h{g[2] or 0}"
PLACEHOLDER = 55.5  # ESPN's stand-in when it has no college total


def ts(s):
    return dt.datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()


def last_weekday(t, weekday, hour):
    """Latest `weekday` (Mon=0) at `hour` UTC strictly before timestamp t."""
    d = dt.datetime.fromtimestamp(t, UTC).replace(hour=hour, minute=0, second=0, microsecond=0)
    while d.weekday() != weekday or d.timestamp() >= t:
        d -= dt.timedelta(days=1)
    return d.timestamp()


def league_level(games, cutoff, days=365):
    x = [g['h']['pts'] + g['a']['pts'] for g in games if cutoff - days * 86400 < g['t'] and g['t'] + 6 * 3600 < cutoff]
    return float(np.mean(x)) if x else np.nan


def nfl(data, ext):
    H = json.load(open(f'{data}/nfl-history.json'))['games']
    R = {r['id']: r for r in json.load(open(f'{data}/nfl-replay.json'))}
    G = {g['game_id']: g for g in csv.DictReader(open(f'{ext}/nflverse/games.csv'))}
    games = [dict(t=ts(g['date']), season=g['season'], home=al(g['home']), away=al(g['away']), neutral=bool(g['neutral']), id=g['id'],
                  h=dict(pts=g['homeScore']), a=dict(pts=g['awayScore'])) for g in H]
    assert len({g['id'] for g in games}) == len(games), 'a game is counted twice'
    models = {key(k): Ratings(games, ['pts'], *k) for k in GRID}
    states, out = {}, []
    num = lambda v: float(v) if v not in ('', None, 'NA') else np.nan
    for g in games:
        if g['season'] < 2008:
            continue
        s, r = G[g['id']], R[g['id']]
        cut = last_weekday(g['t'], 1, 12)
        row = dict(id=g['id'], event=s['espn'], season=g['season'], week=int(s['week']), type=s['game_type'], start=g['t'], cutoff=cut, home=g['home'], away=g['away'],
                   total=g['h']['pts'] + g['a']['pts'], line=num(s['total_line']), over_odds=num(s['over_odds']), under_odds=num(s['under_odds']),
                   neutral=int(g['neutral']), indoor=int(s['roof'] in ('dome', 'closed', 'open')), division=int(s['div_game'] == '1'), overtime=int(num(s['overtime']) or 0),
                   short=int(num(s['home_rest']) <= 4 and num(s['away_rest']) <= 4), playoffs=int(s['game_type'] != 'REG'), early=int(int(s['week']) <= 4),
                   wind=num(s['wind']), temp=num(s['temp']), roof=s['roof'], level=league_level(games, cut))
        for k in ('cap', 'ko'):
            if r.get(k):
                row[f'official_{k}'] = r[k]['official']; row[f'ppp_{k}'] = r[k]['ppp']
        if r.get('cap'):
            for n in ('passSum', 'rushSum', 'qbSum', 'accuracySum', 'sackSum', 'successSum', 'explosiveSum', 'pace'):
                row[n] = r['cap']['f'][n]
        for name, m in models.items():
            k = (name, g['season'], cut)
            if k not in states:
                states[k] = m.solve(g['season'], cut)
            v = m.total(states[k], g['home'], g['away'])
            row['pts_' + name] = float(v[0]) if v is not None else np.nan
        out.append(row)
    return pd.DataFrame(out)


def cfb(data, ext):
    M = pd.read_pickle(f'{data}/cfb_games.pkl')
    L = pd.read_csv(f'{data}/cfb_logs.csv')
    M = M[(M.home_division == 'fbs') | (M.away_division == 'fbs')].copy()
    logs = {(int(r.game_id), int(r.team_id)): r for r in L.itertuples()}
    div = {}
    for r in M.itertuples():
        div[(int(r.home_id), r.season)] = r.home_division; div[(int(r.away_id), r.season)] = r.away_division
    low = lambda team, season: int(div.get((team, season)) != 'fbs')
    pts, eff = [], []
    for r in M.sort_values('start').itertuples():
        if np.isnan(r.hp) or np.isnan(r.ap):
            continue
        base = dict(t=r.start.timestamp(), season=int(r.season), home=int(r.home_id), away=int(r.away_id), neutral=bool(r.neutral_site), id=int(r.game_id))
        pts.append({**base, 'h': dict(pts=r.hp), 'a': dict(pts=r.ap)})
        h, a = logs.get((base['id'], base['home'])), logs.get((base['id'], base['away']))
        if h is None or a is None or min(h.scrimmage_plays, a.scrimmage_plays) < 25:
            continue
        f = lambda x: dict(plays=float(x.scrimmage_plays), ypp=float(x.yards_per_play), epa=float(x.EPA_per_play))
        eff.append({**base, 'h': f(h), 'a': f(a)})
    assert len({g['id'] for g in pts}) == len(pts), 'a game is counted twice'
    P = {key(k): Ratings(pts, ['pts'], *k, group=low) for k in GRID}
    E = {key(k): Ratings(eff, ['plays', 'ypp', 'epa'], *k, group=low) for k in GRID}
    fbs = [g for g in pts if not low(g['home'], g['season']) and not low(g['away'], g['season'])]
    raw = pd.read_pickle(f'{data}/cfb_replay2.pkl').set_index('game_id')
    # 2026 lines: the app's last pregame quote inside three hours, else ESPN's unless it is the placeholder
    quotes = {}
    for q in json.load(open(f'{data}/quotes_total_changes.json')):
        if q['sport'] == 'cfb' and q['line'] is not None and ts(q['observed_at']) < ts(q['scheduled_start_at']):
            quotes.setdefault(int(q['event_id']), []).append((ts(q['observed_at']), float(q['line']), ts(q['scheduled_start_at'])))
    espn = {int(r['game_id']): float(r['over_under']) for r in csv.DictReader(open(f'{ext}/cfb/espn/betting_2026.csv')) if r['over_under']}
    states, out, levels = {}, [], {}
    for r in M[(M.season >= 2008) & (M.home_division == 'fbs') & (M.away_division == 'fbs')].sort_values('start').itertuples():
        t = r.start.timestamp(); cut = last_weekday(t, 6, 10); s = int(r.season); gid = int(r.game_id)
        close, opened, src = r.close, r.open, 'archive'
        if s == 2026:
            q = sorted(quotes.get(gid, []))
            close, opened, src = np.nan, np.nan, ''
            if q:
                opened = q[0][1]
            if q and q[-1][2] - q[-1][0] <= 3 * 3600:
                close, src = q[-1][1], 'app'
            elif gid in espn and espn[gid] != PLACEHOLDER and 25 <= espn[gid] <= 100:
                close, src = espn[gid], 'espn'
        if cut not in levels:
            levels[cut] = league_level(fbs, cut)
        x = raw.loc[gid]
        row = dict(id=gid, event=str(gid), season=s, week=int(r.week), type=r.season_type, start=t, cutoff=cut, home=r.home_team, away=r.away_team,
                   total=r.hp + r.ap, line=close, open=opened, line_source=src, neutral=int(bool(r.neutral_site)), conference=int(bool(r.conference_game)),
                   postseason=int(r.season_type == 'postseason'), early=int(r.season_type == 'regular' and r.week <= 4), level=levels[cut],
                   official_raw=x['raw'], official=x['raw'] - 2.6, min_games=x['mingp'], top25=int(bool(x['top'])))
        for name in P:
            for tag, bank, cols in (('', P, ['pts']), ('e', E, ['plays', 'ypp', 'epa'])):
                k = (tag, name, s, cut)
                if k not in states:
                    states[k] = bank[name].solve(s, cut)
                v = bank[name].total(states[k], int(r.home_id), int(r.away_id))
                for i, c in enumerate(cols):
                    row[f'{c}_{name}'] = float(v[i]) if v is not None else np.nan
        out.append(row)
    return pd.DataFrame(out)


if __name__ == '__main__':
    sport, data, ext = sys.argv[1:4]
    d = {'nfl': nfl, 'cfb': cfb}[sport](data, ext)
    d.to_pickle(f'{data}/{sport}_rows.pkl')
    print(sport, len(d), 'rows,', d.shape[1], 'columns; with a line:', int(d.line.notna().sum()))
