"""Lab measurement, not a bet. First step for the football totals lab: raw downloads to tidy tables.

  python3 lab/totals/prep_data.py college DATA EXT       schedules + lines -> cfb_games.pkl, cfb_replay2.pkl, cfb_logs.csv
  python3 lab/totals/prep_data.py nfl-openers DATA EXT   third-party opener archive -> nfl_open.csv (needs nfl_rows.pkl)
Needs pandas, and pyarrow for the college team logs. Sources and licences: lab/TOTALS-PLAN.md.
Raw files and these tables stay outside the repo. Outcomes are carried along, never summarised.
"""
import glob, json, sys
import numpy as np
import pandas as pd

pd.set_option('mode.string_storage', 'python')  # so later steps can read the tables without pyarrow
HOUR = 3600
KEEP = ['game_id', 'season', 'week', 'season_type', 'start', 'start_time_tbd', 'neutral_site', 'conference_game', 'home_id', 'home_team', 'home_division', 'home_conference', 'hp',
        'away_id', 'away_team', 'away_division', 'away_conference', 'ap', 'close', 'open', 'nb', 'nopen', 'sd', 'lo', 'hi', 'completed', 'venue_id', 'notes', 'home_pregame_elo', 'away_pregame_elo']


def college(data, ext):
    s = pd.concat([pd.read_csv(f, low_memory=False) for f in sorted(glob.glob(f'{ext}/cfb/sched_*.csv'))], ignore_index=True)
    s['start'] = pd.to_datetime(s.start_date, utc=True, errors='coerce'); s['game_id'] = s.game_id.astype('Int64')
    assert not s.game_id.duplicated().any(), 'a game is listed twice'
    o = pd.read_csv(f'{ext}/cfb/cfb_line_odds.csv.gz', low_memory=False)
    t = o[(o.market_type == 'total') & (o.abbr == 'over') & o.lines.between(25, 100) & ~o.book.isin(['teamrankings', 'numberfire'])].copy()  # books only, not model sites
    t['game_id'] = t.game_id.astype('Int64')
    g = t.groupby('game_id').agg(close=('lines', 'median'), nb=('lines', 'size'), sd=('lines', 'std'), lo=('lines', 'min'), hi=('lines', 'max'))
    g = g.join(t[t.opening_lines.between(25, 100)].groupby('game_id').agg(open=('opening_lines', 'median'), nopen=('opening_lines', 'size')))
    m = s.merge(g, left_on='game_id', right_index=True, how='left').rename(columns={'home_points': 'hp', 'away_points': 'ap'})[KEEP]
    m.to_pickle(f'{data}/cfb_games.pkl')

    # The official formula replayed: season points for and against, last season blended in under six games.
    m = m[((m.home_division == 'fbs') | (m.away_division == 'fbs')) & (m.season >= 2006)].sort_values('start').reset_index(drop=True)
    hist = {}
    for r in m[m.hp.notna() & m.ap.notna()].itertuples():
        t0 = r.start.timestamp()
        hist.setdefault((r.home_id, r.season), []).append((t0, r.hp, r.ap)); hist.setdefault((r.away_id, r.season), []).append((t0, r.ap, r.hp))

    def profile(team, season, start):
        cur = [x for x in hist.get((team, season), []) if x[0] + 6 * HOUR < start]; n, prior, w = len(cur), None, 0
        if n < 6:
            p = hist.get((team, season - 1), [])
            if len(p) >= 8:
                prior = (np.mean([x[1] for x in p]), np.mean([x[2] for x in p])); w = (6 - n) / 6 * .75
        if not n:
            return (*prior, 0) if prior else None
        a = (np.mean([x[1] for x in cur]), np.mean([x[2] for x in cur]))
        return (a[0] * (1 - w) + prior[0] * w, a[1] * (1 - w) + prior[1] * w, n) if prior else (*a, n)
    raw, gp = [], []
    for r in m.itertuples():
        h, a = profile(r.home_id, r.season, r.start.timestamp()), profile(r.away_id, r.season, r.start.timestamp())
        raw.append((h[0] + h[1] + a[0] + a[1]) / 2 if h and a else np.nan); gp.append(min(h[2], a[2]) if h and a else np.nan)
    m['raw'], m['mingp'], m['tot'] = raw, gp, m.hp + m.ap
    # Ranked-game stand-in: either team in that week's top 25 by pregame Elo.
    m['k'] = m.season * 100 + np.where(m.season_type == 'postseason', 50, m.week)
    e = pd.concat([m[['k', f'{x}_pregame_elo']].rename(columns={f'{x}_pregame_elo': 'e'}) for x in ('home', 'away')]).dropna()
    cut = m.k.map(e.groupby('k').e.apply(lambda v: v.nlargest(25).min()))
    m['top'] = (m.home_pregame_elo >= cut) | (m.away_pregame_elo >= cut)
    m.to_pickle(f'{data}/cfb_replay2.pkl')

    cols = ['season', 'week', 'season_type', 'game_id', 'start_date', 'team_id', 'opponent_id', 'is_home', 'neutral_site', 'points_for', 'points_against', 'scrimmage_plays', 'EPA_per_play', 'yards_per_play']
    logs = pd.concat([pd.read_parquet(f)[cols] for f in sorted(glob.glob(f'{ext}/cfb/espn/adv_team_gamelog_*.parquet'))], ignore_index=True)
    assert not logs.duplicated(['game_id', 'team_id']).any(), 'a team log is listed twice'
    logs.to_csv(f'{data}/cfb_logs.csv', index=False)
    print('college', len(m), 'games,', int(m.close.notna().sum()), 'closing and', int(m.open.notna().sum()), 'opening totals,', len(logs), 'team logs')


TEAMS = {'Packers': 'GB', 'Saints': 'NO', 'Ravens': 'BAL', 'Steelers': 'PIT', 'Buccaneers': 'TB', 'Lions': 'DET', 'Bears': 'CHI', 'Falcons': 'ATL', 'Chiefs': 'KC', 'Bills': 'BUF', 'Texans': 'HOU', 'Colts': 'IND', 'Rams': 'LA',
         'Eagles': 'PHI', 'Browns': 'CLE', 'Bengals': 'CIN', 'Jaguars': 'JAX', 'Titans': 'TEN', 'Redskins': 'WAS', 'Commanders': 'WAS', 'Football Team': 'WAS', 'Washington': 'WAS', 'Giants': 'NYG', 'Cardinals': 'ARI',
         'Panthers': 'CAR', 'Seahawks': 'SEA', '49ers': 'SF', 'Chargers': 'LAC', 'Vikings': 'MIN', 'Jets': 'NYJ', 'Cowboys': 'DAL', 'Broncos': 'DEN', 'Raiders': 'LV', 'Dolphins': 'MIA', 'Patriots': 'NE',
         'BuffaloBills': 'BUF', 'KCChiefs': 'KC', 'Kansas': 'KC', 'LVRaiders': 'LV', 'Oakland': 'LV', 'Fortyniners': 'SF', 'Tampa': 'TB', 'St.Louis': 'LA', 'SanDiego': 'LAC', 'Washingtom': 'WAS'}


def nfl_openers(data, ext):
    A = json.load(open(f'{ext}/nflopen/nfl_archive_10Y.json'))
    a = pd.DataFrame([dict(date=str(int(r['date'])), home=TEAMS.get(r['home_team']), away=TEAMS.get(r['away_team']), o=r['open_over_under'], c=r['close_over_under']) for r in A if r['date']])
    d = pd.read_pickle(f'{data}/nfl_rows.pkl'); d = d[d.season <= 2021]
    d['date'] = pd.to_datetime(d.start, unit='s', utc=True).dt.tz_convert('America/New_York').dt.strftime('%Y%m%d')
    x = d.merge(a, on=['date', 'home', 'away'], how='left'); y = d.merge(a.rename(columns={'home': 'away', 'away': 'home'}), on=['date', 'home', 'away'], how='left')
    x['o'], x['c'] = x.o.fillna(y.o), x.c.fillna(y.c)
    good = x.o.between(28, 70) & x.c.between(28, 70) & ((x.o - x.c).abs() <= 12)  # the archive mixes up some spreads and totals
    x.loc[good, ['id', 'o']].rename(columns={'o': 'open'}).to_csv(f'{data}/nfl_open.csv', index=False)
    print('NFL openers', int(good.sum()), 'of', int((d.season >= 2011).sum()), 'games 2011-2021')


if __name__ == '__main__':
    {'college': college, 'nfl-openers': nfl_openers}[sys.argv[1]](sys.argv[2], sys.argv[3])
