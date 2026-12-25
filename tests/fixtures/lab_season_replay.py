"""Run the real Matchup Lab job on a made-up date against a made-up ESPN. No real results in here.

usage: python3 lab_season_replay.py <job.py> <YYYY-MM-DD> <output.json> [league=fault ...]
faults: down (no answer), empty (an empty answer), short (one day or week comes back without its games)

The answers copy ESPN's own shapes, checked on Dec 24, 2026: an unscheduled season is an empty list, undecided
opponents are TBD with id -1, and All-Star games count as regular season with teams like WORLD and STARS.
"""
import importlib.util
import re
import sys
from datetime import datetime, timedelta

TEAMS = {'nfl': 'ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LAC LAR LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN WSH'.split(),
         'nba': 'ATL BKN BOS CHA CHI CLE DAL DEN DET GS HOU IND LAC LAL MEM MIA MIL MIN NO NY OKC ORL PHI PHX POR SA SAC TOR UTAH WSH'.split()}


def rounds(teams, n):
    """n rounds in which every team plays once."""
    for r in range(n):
        yield [(teams[i], teams[-1 - i])[::1 if (r + i) % 2 else -1] for i in range(len(teams) // 2)]
        teams = [teams[0], teams[-1]] + teams[1:-1]


def schedule(sport, season):
    """(id, start in UTC, week, ESPN season type, game type, away, home)"""
    out = []
    if sport == 'nfl':
        monday = next(datetime(season, 9, d) for d in range(1, 8) if datetime(season, 9, d).weekday() == 0)  # Labor Day
        for week, pairs in enumerate(rounds(TEAMS['nfl'], 18), 1):
            for i, (away, home) in enumerate(pairs):  # one game Thursday night, fourteen Sunday, one Monday night
                day, hour = (4, 0) if i == 0 else (8, 0) if i == 15 else (6, 18)
                out.append((monday + timedelta(days=7 * (week - 1) + day, hours=hour, minutes=15), week, 2, 'STD', away, home))
        out.append((datetime(season + 1, 2, 14, 23, 30), 4, 3, 'STD', 'KC', 'PHI'))
        out.append((datetime(season + 1, 2, 7, 23, 30), 3, 3, 'STD', 'TBD', 'TBD'))
    else:
        for r, pairs in enumerate(rounds(TEAMS['nba'], 45)):  # eight games one night, seven the next
            for i, (away, home) in enumerate(pairs):
                out.append((datetime(season, 10, 20) + timedelta(days=4 * r + (i > 7)), 0, 2, 'STD', away, home))
        out.append((datetime(season + 1, 2, 22), 0, 2, 'ALLSTAR', 'WORLD', 'STARS'))
        out.append((datetime(season + 1, 6, 12), 0, 3, 'FINAL', 'OKC', 'NY'))
    return [(f'{season}{i:04d}', *g) for i, g in enumerate(out)]


def number(text, low, span):
    return low + sum(ord(c) * (i + 7) for i, c in enumerate(text)) % span


class Espn:
    def __init__(self, now, faults):
        self.now, self.faults, self.seasons = now, faults, {}

    def games(self, sport, season):
        """One season's games by id, and by the week (NFL) or Eastern date (NBA) that ESPN lists them under."""
        if (sport, season) not in self.seasons:
            ids, listed = {}, {}
            for g in schedule(sport, season):
                ids[g[0]] = g
                listed.setdefault(g[2:4] if sport == 'nfl' else (g[1] - timedelta(hours=5)).date(), []).append(g)
            self.seasons[sport, season] = ids, listed
        return self.seasons[sport, season]

    def event(self, sport, season, game):
        gid, start, _, season_type, kind, away, home = game
        done, live = start + timedelta(hours=3) <= self.now, start <= self.now

        def side(where, abbr):
            tid = '-1' if abbr == 'TBD' else str(TEAMS[sport].index(abbr) + 1) if abbr in TEAMS[sport] else '132374'
            low, span = ((14, 20), (102, 24))[sport == 'nba']
            return {'homeAway': where, 'score': str(number(gid + where, low, span)) if done else '0',
                    'team': {'id': tid, 'abbreviation': abbr, 'name': abbr.title(), 'color': '123456'}}
        return {'id': gid, 'date': start.strftime('%Y-%m-%dT%H:%MZ'), 'season': {'year': season + (sport == 'nba'), 'type': season_type},
                'competitions': [{'type': {'abbreviation': kind}, 'competitors': [side('home', home), side('away', away)],
                                  'status': {'type': {'completed': done, 'state': 'post' if done else 'in' if live else 'pre'}}}]}

    def box(self, sport, gid):
        rows = []
        for abbr in self.games(sport, int(gid[:4]))[0][gid][5:]:
            n = lambda low, span: number(gid + abbr, low, span)
            stats = {'totalYards': n(260, 180), 'netPassingYards': n(150, 140), 'rushingYards': n(70, 90)} if sport == 'nfl' else {
                'fieldGoalsMade-fieldGoalsAttempted': f'{n(35, 11)}-{n(82, 11)}', 'freeThrowsMade-freeThrowsAttempted': f'{n(12, 9)}-{n(22, 9)}',
                'threePointFieldGoalsMade-threePointFieldGoalsAttempted': f'{n(8, 9)}-{n(30, 9)}', 'totalRebounds': n(38, 11), 'offensiveRebounds': n(7, 7),
                'defensiveRebounds': n(28, 9), 'assists': n(20, 11), 'steals': n(5, 7), 'blocks': n(2, 7), 'turnovers': n(9, 9)}
            rows.append({'team': {'abbreviation': abbr}, 'statistics': [{'name': k, 'displayValue': str(v)} for k, v in stats.items()]})
        return {'boxscore': {'teams': rows}}

    def get(self, url, tries=3):
        sport = 'nfl' if '/football/nfl/' in url else 'nba'
        fault = self.faults.get(sport)
        if fault == 'down':
            raise RuntimeError(f'{url}: HTTP Error 503: Service Unavailable')
        if fault == 'empty':
            return {}
        if '/summary' in url:
            return self.box(sport, url.split('event=')[1])
        if sport == 'nfl':
            season, season_type, week = map(int, re.search(r'dates=(\d+)&seasontype=(\d)&week=(\d+)', url).groups())
            if self.now < datetime(season, 5, 14) or (fault == 'short' and (season_type, week) == (2, 3)):  # the schedule comes out in May
                return {'events': []}
            listed = (week, season_type)
        else:
            day = datetime.strptime(re.search(r'dates=(\d{8})', url)[1], '%Y%m%d')
            season = day.year - (day.month < 8)
            if fault == 'short' and (day.month, day.day) == (10, 27):
                return {'events': []}
            listed = day.date()
        return {'events': [self.event(sport, season, g) for g in self.games(sport, season)[1].get(listed, [])]}


def main():
    path, date, output, *faults = sys.argv[1:]
    spec = importlib.util.spec_from_file_location('job', path)
    job = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(job)
    now = datetime.strptime(date, '%Y-%m-%d') + timedelta(hours=22)

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(now.year, now.month, now.day, now.hour, tzinfo=tz)
    job.datetime = Clock
    job.get = Espn(now, dict(f.split('=') for f in faults)).get
    sys.argv = [path, '--output', output]
    return job.main()


if __name__ == '__main__':
    sys.exit(main())
