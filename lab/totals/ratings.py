"""Lab measurement, not a bet. Opponent-adjusted team ratings from past games only.

For one number per team per game (points, plays, yards per play ...):
    value = league + offence[team] + defence[opponent] + home edge
Offence and defence are pulled toward a share of last season's rating with the weight of
`prior` games, so an early-season rating is mostly last year's and fades as games arrive.
`half_life` (days) makes older games in the season count less; None counts them equally.
"""
import numpy as np

DAY = 86400.0


class Ratings:
    """games: list of dicts with t (end-safe timestamp, s), season, home, away, neutral,
    and h/a dicts holding the metrics. Sorted by time."""

    def __init__(self, games, metrics, prior=6.0, carry=0.7, half_life=None, group=None):
        self.games = sorted(games, key=lambda g: g['t'])
        self.metrics = list(metrics)
        self.prior, self.carry, self.hl = float(prior), float(carry), half_life
        self.group = group or (lambda team, season: 0)  # 0 = main division, 1 = pooled lower division
        self.by_season = {}
        for g in self.games:
            self.by_season.setdefault(g['season'], []).append(g)
        self._final = {}

    def final(self, season):
        """Ratings after every game of `season` (used only as next season's starting point)."""
        if season not in self._final:
            self._final[season] = self.solve(season, float('inf')) if season in self.by_season else None
        return self._final[season]

    def solve(self, season, cutoff):
        """Ratings from this season's games that finished before `cutoff` (seconds)."""
        prev = self.final(season - 1) if (season - 1) in self.by_season else None
        # a game counts only when it started at least six hours before the cutoff
        rows = [g for g in self.by_season.get(season, []) if g['t'] + 6 * 3600 < cutoff]
        teams = sorted({x for g in rows for x in (g['home'], g['away'])} | (set(prev['teams']) if prev else set()))
        idx = {t: i for i, t in enumerate(teams)}
        n, m = len(teams), len(self.metrics)
        # columns: offence n, defence n, then league, home edge, lower-division offence / defence
        p = 2 * n + 4
        A = np.zeros((p, p))
        B = np.zeros((p, m))
        prior = np.zeros((2 * n, m))
        if prev:
            for t, i in idx.items():
                j = prev['index'].get(t)
                if j is not None:
                    prior[i] = self.carry * prev['off'][j]
                    prior[n + i] = self.carry * prev['def'][j]
        base = prev['league'] if prev else None
        ref = cutoff if np.isfinite(cutoff) else (rows[-1]['t'] if rows else 0.0)
        for g in rows:
            w = 0.5 ** ((ref - g['t']) / DAY / self.hl) if self.hl else 1.0
            for me, op, side, sign in ((g['home'], g['away'], 'h', 1), (g['away'], g['home'], 'a', -1)):
                cols = [idx[me], n + idx[op], 2 * n]
                vals = [1.0, 1.0, 1.0]
                if not g['neutral']:
                    cols.append(2 * n + 1); vals.append(0.5 * sign)
                if self.group(me, season):
                    cols.append(2 * n + 2); vals.append(1.0)
                if self.group(op, season):
                    cols.append(2 * n + 3); vals.append(1.0)
                y = np.array([g[side][k] for k in self.metrics])
                for c, v in zip(cols, vals):
                    B[c] += w * v * y
                    for c2, v2 in zip(cols, vals):
                        A[c, c2] += w * v * v2
        d = np.arange(2 * n)
        A[d, d] += self.prior
        B[:2 * n] += self.prior * prior
        # The league level starts from last season's with the weight of ten games.
        A[2 * n, 2 * n] += 10.0 if base is not None else 1e-6
        if base is not None:
            B[2 * n] += 10.0 * base
        for c, k in ((2 * n + 1, 'home'), (2 * n + 2, 'low_off'), (2 * n + 3, 'low_def')):
            A[c, c] += 20.0 if prev else 1e-3
            if prev:
                B[c] += 20.0 * prev[k]
        x = np.linalg.solve(A, B) if p else np.zeros((0, m))
        return {'teams': teams, 'index': idx, 'off': x[:n], 'def': x[n:2 * n], 'league': x[2 * n], 'home': x[2 * n + 1],
                'low_off': x[2 * n + 2], 'low_def': x[2 * n + 3], 'n': len(rows),
                'count': self._count(rows)}

    @staticmethod
    def _count(rows):
        c = {}
        for g in rows:
            for t in (g['home'], g['away']):
                c[t] = c.get(t, 0) + 1
        return c

    def total(self, state, home, away):
        """Expected home + away value of each metric (home edge cancels in a sum)."""
        i, j = state['index'].get(home), state['index'].get(away)
        if i is None or j is None:
            return None
        return 2 * state['league'] + state['off'][i] + state['off'][j] + state['def'][i] + state['def'][j]
