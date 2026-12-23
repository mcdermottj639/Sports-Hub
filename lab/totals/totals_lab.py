"""Lab measurement, not a bet. Football totals: choose, freeze, then test once.

Follows lab/TOTALS-PLAN.md. `choose` never sees season 2025 or 2026: those rows are
dropped on load. `freeze` refits the chosen settings on fit + choose seasons and writes the
config. `test` opens the sealed games and needs the frozen config to be committed.
Usage: python3 lab/totals/totals_lab.py choose nfl|cfb DATA
       python3 lab/totals/totals_lab.py walk DATA | freeze DATA | rehearse DATA | test DATA OUTFILE
       python3 lab/totals/totals_lab.py history DATA OUTFILE | view RESULTS HISTORY OUTFILE
"""
import json, os, sys
import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
SPLIT = pd.Timestamp('2026-12-01T00:00:00Z').timestamp()
FIT = {'nfl': (2010, 2021), 'cfb': (2012, 2021)}
CHOOSE = (2022, 2024)
GRID = [f'p{p}_c{c}_h{h}' for p in (3, 6, 12) for c in (0.4, 0.7) for h in (0, 45)]
A_NFL = ['passSum', 'rushSum', 'qbSum', 'accuracySum', 'sackSum', 'successSum', 'explosiveSum', 'pace']
FAMILIES = {
    'nfl': {'A': A_NFL, 'B': A_NFL + ['level', 'pts', 'ppp_cap'],
            'C': A_NFL + ['level', 'pts', 'ppp_cap', 'indoor', 'neutral', 'division', 'short', 'playoffs', 'early'],
            'D': A_NFL + ['level', 'pts', 'ppp_cap', 'indoor', 'neutral', 'division', 'short', 'playoffs', 'early', 'wind0', 'temp0']},
    'cfb': {'A': ['pts'], 'B': ['pts', 'plays', 'ypp', 'epa', 'level'],
            'C': ['pts', 'plays', 'ypp', 'epa', 'level', 'neutral', 'conference', 'postseason', 'early']},
}
SITUATIONS = {'nfl': ['indoor', 'neutral', 'division', 'short', 'playoffs', 'early'], 'cfb': ['neutral', 'conference', 'postseason', 'early']}
PENALTIES = (30, 100, 300, 1000, 3000)
ANCHOR_PENALTIES = (100, 300, 1000, 3000, 10000)
THRESHOLDS = (0, 1, 2, 3, 4)


def load(sport, data, sealed=False):
    d = pd.read_pickle(f'{data}/{sport}_rows.pkl')
    if not sealed:
        d = d[d.season <= CHOOSE[1]].copy()
    if sport == 'nfl':  # what-if weather: indoor games get the outdoor averages, so only outdoor weather moves the number
        out = d.indoor == 0
        d['wind0'] = d.wind.where(out).fillna(8.0)
        d['temp0'] = d.temp.where(out).fillna(60.0)
    d['wk'] = d.season * 1000 + ((d.start - 1.2e9) // (7 * 86400)).astype(int) % 1000
    return d.reset_index(drop=True)


def ridge(X, y, alpha):
    mu, sd = X.mean(0), X.std(0)
    sd = np.where(sd > 1e-9, sd, 1.0)
    Z = (X - mu) / sd
    b = np.linalg.solve(Z.T @ Z + alpha * np.eye(Z.shape[1]), Z.T @ (y - y.mean())) / sd
    return b, float(y.mean() - mu @ b)


def predict(X, model):
    return X @ model[0] + model[1]


def wilson(k, n, z=1.959964):
    if not n:
        return (np.nan, np.nan)
    p = k / n; q = z * z / n
    c = (p + q / 2) / (1 + q); h = z * np.sqrt(p * (1 - p) / n + q / (4 * n)) / (1 + q)
    return (c - h, c + h)


def record(edge, y):
    """edge > 0 picks the over; y = total - line. Pushes and zero edges are left out."""
    k = (edge != 0) & (y != 0) & np.isfinite(edge) & np.isfinite(y)
    n = int(k.sum()); w = int(((edge > 0) == (y > 0))[k].sum())
    lo, hi = wilson(w, n)
    return dict(n=n, wins=w, losses=n - w, rate=w / n if n else np.nan, low=lo, high=hi)


def boot(diff, weeks, reps=4000, seed=7):
    """95% range of a mean, resampling whole weeks."""
    diff = np.asarray(diff, float); codes, uniq = pd.factorize(pd.Series(np.asarray(weeks)))
    s = np.bincount(codes, diff); c = np.bincount(codes)
    r = np.random.default_rng(seed); i = r.integers(0, len(uniq), (reps, len(uniq)))
    m = s[i].sum(1) / c[i].sum(1)
    return float(np.percentile(m, 2.5)), float(np.percentile(m, 97.5))


def between(d, span):
    return d[d.season.between(*span)]


def best_ratings(sport, d):
    """Rating settings with the smallest squared error on the fit seasons, one simple line fit each."""
    fit = between(d, FIT[sport]); res = {}
    metrics = {'nfl': ['pts'], 'cfb': ['pts', 'plays', 'ypp', 'epa']}[sport]
    for m in metrics:
        s = []
        for g in GRID:
            x = fit[[f'{m}_{g}', 'total']].dropna()
            b = np.polyfit(x[f'{m}_{g}'], x.total, 1)
            s.append((float(np.sqrt(np.mean((np.polyval(b, x[f'{m}_{g}']) - x.total) ** 2))), g))
        res[m] = min(s)[1]
    return res


def apply_ratings(d, chosen):
    for m, g in chosen.items():
        d[m] = d[f'{m}_{g}']
    return d


def rmse(e):
    return float(np.sqrt(np.mean(np.square(e))))


def anchor_table(d, line, sport):
    X = pd.DataFrame({'gap': d.rebuilt - d[line], 'lineDev': d[line] - d.level})
    for s in SITUATIONS[sport]:
        X[s] = d[s]
    return X


def out_of_fold(fit, cols, alpha):
    """Rebuilt projection for each fit season from the other fit seasons, so the anchor step is not flattered."""
    p = np.zeros(len(fit))
    for yr in sorted(fit.season.unique()):
        k = (fit.season == yr).to_numpy()
        m = ridge(fit.loc[~k, cols].to_numpy(float), fit.loc[~k, 'total'].to_numpy(float), alpha)
        p[k] = predict(fit.loc[k, cols].to_numpy(float), m)
    return p


def prepare(sport, data, sealed=False, chosen=None):
    d = load(sport, data, sealed)
    chosen = chosen or best_ratings(sport, d)
    d = apply_ratings(d, chosen)
    need = sorted({f for name, fam in FAMILIES[sport].items() if name != 'D' for f in fam})
    if sport == 'nfl' and os.path.exists(f'{data}/nfl_open.csv'):  # early lines 2011-2021, third-party archive, local only
        d = d.merge(pd.read_csv(f'{data}/nfl_open.csv'), on='id', how='left')
    return d[d[need].notna().all(axis=1) & d.line.notna() & d.total.notna()].copy(), chosen


def show_record(r):
    return f"{r['wins']}-{r['losses']} {r['rate']:.1%} ({r['low']:.1%}-{r['high']:.1%}) n={r['n']}"


def choose(sport, data, line='line'):
    d, chosen = prepare(sport, data)
    d = d[d[line].notna()]
    fit, ch = between(d, FIT[sport]).copy(), between(d, CHOOSE).copy()
    off = 'official_cap' if sport == 'nfl' else 'official'
    print(f'== {sport} against "{line}" | rating settings (fit seasons): {chosen} | fit n={len(fit)} choose n={len(ch)}')
    e = lambda p: f'RMSE {rmse(p - ch.total):.3f} MAE {np.abs(p - ch.total).mean():.3f}'
    print('  line       choose', e(ch[line])); print('  official   choose', e(ch[off]))
    grid = []
    for fam, cols in FAMILIES[sport].items():
        for a in PENALTIES:
            m = ridge(fit[cols].to_numpy(float), fit.total.to_numpy(float), a)
            p = predict(ch[cols].to_numpy(float), m)
            grid.append((rmse(p - ch.total), fam, a, float(np.abs(p - ch.total).mean())))
    for fam in FAMILIES[sport]:
        g = min(x for x in grid if x[1] == fam); print(f'  rebuilt {fam}  penalty {g[2]:5d} choose RMSE {g[0]:.3f} MAE {g[3]:.3f}')
    _, fam, alpha, _ = min(g for g in grid if g[1] != 'D')
    cols = FAMILIES[sport][fam]
    m = ridge(fit[cols].to_numpy(float), fit.total.to_numpy(float), alpha)
    fit['rebuilt'] = out_of_fold(fit, cols, alpha); ch['rebuilt'] = predict(ch[cols].to_numpy(float), m)
    shift = float(np.median(fit.total - fit.rebuilt))
    print(f'  picked rebuilt {fam} penalty {alpha}; median error on fit {shift:+.2f}')
    yf, yc = (fit.total - fit[line]).to_numpy(float), (ch.total - ch[line]).to_numpy(float)
    A, C = anchor_table(fit, line, sport), anchor_table(ch, line, sport)
    base = rmse(yc); tab = [('no correction', 0, base, np.zeros(len(ch)), None)]
    b = ridge(A[['gap']].to_numpy(float), yf, 0.0); q = predict(C[['gap']].to_numpy(float), b)
    tab.append(('gap only', 0, rmse(yc - q), q, b))
    for a in ANCHOR_PENALTIES:
        b = ridge(A.to_numpy(float), yf, a); q = predict(C.to_numpy(float), b); tab.append(('full', a, rmse(yc - q), q, b))
    for t in tab:
        print(f'  anchored {t[0]:13s} penalty {t[1]:5d} choose RMSE {t[2]:.3f} ({t[2] - base:+.3f} vs line)')
    bg = tab[1][4]; print(f'  gap weight on fit seasons: {bg[0][0]:+.3f}, constant {bg[1]:+.2f}')
    best = min(tab, key=lambda t: t[2])
    if base - best[2] < 0.02:
        best = tab[0]
    print('  picked anchor:', best[0], best[1])
    full = min((t for t in tab if t[0] != 'no correction'), key=lambda t: t[2])
    med = float(np.median(yf - predict(A.to_numpy(float) if full[0] == 'full' else A[['gap']].to_numpy(float), full[4])))
    rules = []
    for name, edge in (('rebuilt', ch.rebuilt + shift - ch[line]), ('best anchored', full[3] + med)):
        edge = np.asarray(edge, float)
        for k in THRESHOLDS:
            r = record(np.where(np.abs(edge) >= k, edge, 0.0), yc); ok = r['n'] >= 100 and r['rate'] >= .524 and r['low'] > .5
            rules.append((name, k, r, ok)); print(f"  pick {name:13s} gap >= {k}: {show_record(r)} over {np.mean(edge[np.abs(edge) >= k] > 0) if (np.abs(edge) >= k).any() else float('nan'):.0%}{'  QUALIFIES' if ok else ''}")
    print('  official, every game:', show_record(record((ch[off] - ch[line]).to_numpy(float), yc)))
    return dict(chosen=chosen, family=fam, alpha=alpha, anchor=best[0], anchor_alpha=best[1], rules=[r[:2] for r in rules if r[3]])


# Chosen on fit + choose seasons only; see "Changes after the plan" in lab/TOTALS-PLAN.md.
PICKED = {
    'nfl': dict(ratings={'pts': 'p6_c0.7_h0'}, family='C', alpha=1000, anchors={'closing': ('full', 3000), 'early': ('gap', 0)}, rule=None),
    'cfb': dict(ratings={'pts': 'p6_c0.7_h0', 'plays': 'p3_c0.7_h0', 'ypp': 'p6_c0.7_h45', 'epa': 'p3_c0.7_h0'},
                family='C', alpha=1000, anchors={'closing': ('gap', 0), 'early': ('gap', 0)}, rule=dict(kind='rebuilt', at_least=4.0)),
}


def fit_final(sport, d, last):
    """Refit the picked settings on every season from the start of the fit window through `last`."""
    k = PICKED[sport]; cols = FAMILIES[sport][k['family']]
    x = d[d.season.between(FIT[sport][0], last)].copy()
    b, c = ridge(x[cols].to_numpy(float), x.total.to_numpy(float), k['alpha'])
    x['rebuilt'] = out_of_fold(x, cols, k['alpha'])
    shift = float(np.median(x.total - x.rebuilt))
    out = dict(sport=sport, seasons=[FIT[sport][0], last], n=int(len(x)), inputs=cols, weights=[float(v) for v in b], constant=c, middle_shift=shift, anchors={})
    for name, line in (('closing', 'line'), ('early', 'open')):
        if line not in x:
            continue
        z = x[x[line].notna()]
        gap_only, penalty = k['anchors'][name][0] == 'gap', k['anchors'][name][1]
        A = pd.DataFrame({'gap': z.rebuilt - z[line]}) if gap_only else anchor_table(z, line, sport)
        y = (z.total - z[line]).to_numpy(float)
        ab, ac = ridge(A.to_numpy(float), y, 0.0 if gap_only else penalty)
        med = float(np.median(y - predict(A.to_numpy(float), (ab, ac))))
        out['anchors'][name] = dict(n=int(len(z)), inputs=list(A.columns), weights=[float(v) for v in ab], constant=ac, middle_shift=med)
    return out


def project(cfg, x, line=None, anchor=None):
    """Rebuilt number, and with a line the anchored number and its middle-value edge."""
    r = x[cfg['inputs']].to_numpy(float) @ np.array(cfg['weights']) + cfg['constant']
    if line is None:
        return r
    a = cfg['anchors'][anchor]
    X = pd.DataFrame({'gap': r - line, 'lineDev': line - x.level.to_numpy(float)})
    for s in SITUATIONS[cfg['sport']]:
        X[s] = x[s].to_numpy(float)
    c = X[a['inputs']].to_numpy(float) @ np.array(a['weights']) + a['constant']
    return r, line + c, c + a['middle_shift']


def freeze(data):
    out = {'version': {'nfl': 'nfl-totals-lab-v1', 'cfb': 'cfb-totals-lab-v1'}, 'note': 'Lab measurement, not a bet. Frozen before any 2025 or 2026 game was scored.', 'fit_through': 2024, 'sports': {}}
    for sport in ('nfl', 'cfb'):
        k = PICKED[sport]; d, _ = prepare(sport, data, chosen=k['ratings'])
        cfg = fit_final(sport, d, 2024); cfg.update(ratings=k['ratings'], rule=k['rule'], inputs_cutoff='Tuesday 12:00 UTC before the game' if sport == 'nfl' else 'Sunday 10:00 UTC before the game')
        out['sports'][sport] = cfg
        print(sport, 'n', cfg['n'], 'anchors', {a: (round(v['weights'][0], 3), round(v['constant'], 2), round(v['middle_shift'], 2), v['n']) for a, v in cfg['anchors'].items()})
    json.dump(out, open(os.path.join(HERE, 'totals-lab-v1.json'), 'w'), indent=1)
    return out


def score(x, pred, line=None):
    e = np.asarray(pred, float) - x.total.to_numpy(float)
    o = dict(n=int(len(e)), mae=float(np.abs(e).mean()), rmse=rmse(e), bias=float(e.mean()))
    return o


def versus(x, a, b):
    """Average miss of a minus average miss of b, with a 95% range over whole weeks."""
    y = x.total.to_numpy(float); d = np.abs(np.asarray(a, float) - y) - np.abs(np.asarray(b, float) - y)
    lo, hi = boot(d, x.wk) if len(x) > 1 else (np.nan, np.nan)
    return dict(n=int(len(x)), diff=float(d.mean()), low=lo, high=hi)


def evaluate(sport, cfg, x):
    """x: rows with line (closing), first_line (the app's or archive's early number) and close_app."""
    out = {}
    off = 'official_cap' if sport == 'nfl' else 'official'
    c = x[x.line.notna() & x[off].notna()]
    if len(c):
        r, a, edge = project(cfg, c, c.line.to_numpy(float), 'closing')
        out['closing'] = dict(line=score(c, c.line), official=score(c, c[off]), rebuilt=score(c, r), anchored=score(c, a),
                              rebuilt_vs_official=versus(c, r, c[off]), rebuilt_vs_line=versus(c, r, c.line), official_vs_line=versus(c, c[off], c.line), anchored_vs_line=versus(c, a, c.line))
        y = (c.total - c.line).to_numpy(float); m = r + cfg['middle_shift'] - c.line.to_numpy(float)
        out['closing']['record'] = dict(official=record((c[off] - c.line).to_numpy(float), y), rebuilt=record(m, y), rebuilt_3plus=record(np.where(np.abs(m) >= 3, m, 0), y), overs=record(np.ones(len(y)), y))
        if sport == 'cfb':
            out['closing']['official_no_offset'] = score(c, c.official_raw); out['closing']['rebuilt_vs_official_no_offset'] = versus(c, r, c.official_raw)
        if sport == 'nfl':
            out['closing']['ppp_blend'] = score(c, .75 * c.official_cap + .25 * c.ppp_cap)
    e = x[x.first_line.notna() & x[off].notna()]
    if len(e):
        L = e.first_line.to_numpy(float); y = e.total.to_numpy(float) - L
        an = 'early' if 'early' in cfg['anchors'] else 'closing'
        r, a, edge = project(cfg, e, L, an); m = r + cfg['middle_shift'] - L; o = (e[off] - e.first_line).to_numpy(float)
        side = m if (cfg['rule'] or {}).get('kind') == 'rebuilt' else edge
        rule = np.where(np.abs(side) >= cfg['rule']['at_least'], side, 0) if cfg['rule'] else np.zeros(len(e))
        mv = (e.close_app - e.first_line).to_numpy(float)
        def clv(s):
            k = (s != 0) & np.isfinite(mv); v = (np.sign(s) * mv)[k]
            return dict(n=int(k.sum()), mean=float(v.mean()) if k.any() else None, se=float(v.std(ddof=1) / len(v) ** .5) if k.sum() > 1 else None)
        if 'saved' in e and e.saved.notna().any():
            v = e[e.saved.notna()]; out['saved'] = dict(line=score(v, v.first_line), official=score(v, v.saved), rebuilt=score(v, project(cfg, v)), anchored=score(v, project(cfg, v, v.first_line.to_numpy(float), an)[1]),
                rebuilt_vs_official=versus(v, project(cfg, v), v.saved), rebuilt_vs_line=versus(v, project(cfg, v), v.first_line), anchored_vs_line=versus(v, project(cfg, v, v.first_line.to_numpy(float), an)[1], v.first_line), official_vs_line=versus(v, v.saved, v.first_line),
                record=dict(saved_picks=record((v.saved - v.first_line).to_numpy(float), (v.total - v.first_line).to_numpy(float))))
        out['early'] = dict(line=score(e, L), official=score(e, e[off]), rebuilt=score(e, r), anchored=score(e, a), rebuilt_vs_official=versus(e, r, e[off]), rebuilt_vs_line=versus(e, r, L), anchored_vs_line=versus(e, a, L), official_vs_line=versus(e, e[off], L),
                            record=dict(official=record(o, y), rebuilt=record(m, y), **{f'rebuilt_{k}plus': record(np.where(np.abs(m) >= k, m, 0), y) for k in (1, 2, 3, 4)}, rule=record(rule, y), overs=record(np.ones(len(y)), y)),
                            clv=dict(official=clv(o), rebuilt=clv(m), rebuilt_3plus=clv(np.where(np.abs(m) >= 3, m, 0)), rule=clv(rule)))
        k = rule != 0
        if k.any():
            out['early']['rule_overs'] = record(np.where(rule > 0, rule, 0), y); out['early']['rule_unders'] = record(np.where(rule < 0, rule, 0), y)
    return out


def walk(data):
    """Each past season predicted from earlier seasons only, against early lines. Nothing after 2024."""
    for sport, years in (('cfb', [2015, 2016, 2017, 2018, 2019, 2021, 2022, 2023, 2024]), ('nfl', range(2014, 2022))):
        d, _ = prepare(sport, data, chosen=PICKED[sport]['ratings']); acc = {}
        for yr in years:
            cfg = fit_final(sport, d, yr - 1); x = d[(d.season == yr) & d.open.notna()]
            L = x.open.to_numpy(float); y = x.total.to_numpy(float) - L; r, _, edge = project(cfg, x, L, 'early'); m = r + cfg['middle_shift'] - L
            rules = {'anchored 1+': np.where(np.abs(edge) >= 1, edge, 0), 'always under': -np.ones(len(y)), 'official, every game': (x['official_cap' if sport == 'nfl' else 'official'] - x.open).to_numpy(float)}
            rules.update({f'rebuilt {k}+': np.where(np.abs(m) >= k, m, 0) for k in THRESHOLDS})
            for k, v in rules.items():
                acc.setdefault(k, []).append(np.c_[v, y, (x.line - x.open).to_numpy(float), np.full(len(y), yr)])
        print('==', sport, 'walk-forward against early lines')
        for k, v in acc.items():
            v = np.concatenate(v); v = v[np.isfinite(v[:, 0]) & (v[:, 0] != 0)]; c = np.sign(v[:, 0]) * v[:, 2]
            print(f"  {k:22s} {show_record(record(v[:, 0], v[:, 1]))} | line moved toward pick {np.nanmean(c):+.2f} | overs {np.mean(v[:, 0] > 0):.0%}")


def app_lines(sport, data):
    """The number the app saved with its own pick, and its last pregame quote inside three hours."""
    ver, fn = {'nfl': ('nfl-football-v1', 'nfl_totals_official.json'), 'cfb': ('v239', 'cfb_totals.json')}[sport]
    t = lambda s: pd.Timestamp(s).timestamp()
    early = {r['event_id']: float(r['line']) for r in json.load(open(f'{data}/{fn}')) if r['model_version'] == ver}
    saved = {r['event_id']: float(r['projection']) for r in json.load(open(f'{data}/{fn}')) if r['model_version'] == ver}
    q = {}
    for r in json.load(open(f'{data}/quotes_total_changes.json')):
        if r['sport'] == sport and r['line'] is not None and 0 < t(r['scheduled_start_at']) - t(r['observed_at']) <= 3 * 3600:
            q.setdefault(r['event_id'], []).append((t(r['observed_at']), float(r['line'])))
    return early, saved, {k: max(v)[1] for k, v in q.items()}


def show(name, r):
    w = lambda k: '' if not k else (f"{k['wins']}-{k['losses']} {k['rate']:.1%} ({k['low']:.1%}-{k['high']:.1%})" if k['n'] else 'none')
    d = lambda k: f"{k['diff']:+.2f} ({k['low']:+.2f} to {k['high']:+.2f})"
    for kind, o in r.items():
        print(f"{name} | {kind} line | n={o['line']['n']} | MAE line {o['line']['mae']:.2f} official {o['official']['mae']:.2f} rebuilt {o['rebuilt']['mae']:.2f} anchored {o['anchored']['mae']:.2f}")
        print(f"     rebuilt-official {d(o['rebuilt_vs_official'])} | rebuilt-line {d(o['rebuilt_vs_line'])} | anchored-line {d(o['anchored_vs_line'])} | official-line {d(o['official_vs_line'])}")
        print('     record: ' + ' | '.join(f'{k} {w(v)}' for k, v in o['record'].items()))
        if 'clv' in o:
            print('     line moved toward pick: ' + ' | '.join(f"{k} {v['mean']:+.2f} (SE {v['se']:.2f}, n={v['n']})" for k, v in o['clv'].items() if v['n'] > 1))


def clean(v):
    """NaN is not valid JSON; an empty record is written as null."""
    if isinstance(v, dict):
        return {k: clean(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [clean(x) for x in v]
    return None if isinstance(v, float) and not np.isfinite(v) else v


def pack(sport, cfg, windows):
    res = {}
    for name, x in windows.items():
        if len(x):
            res[name] = evaluate(sport, cfg, x); show(f'{sport} {name}', res[name])
    return res


def rehearse(data):
    """Same code on old seasons only: fit through 2020, then 2021 split at Dec 1 and 2024 play the test windows."""
    for sport in ('nfl', 'cfb'):
        d, _ = prepare(sport, data, chosen=PICKED[sport]['ratings'])
        cfg = fit_final(sport, d, 2020); cfg['rule'] = PICKED[sport]['rule']
        d['first_line'] = d.open; d['close_app'] = d.line; cut = pd.Timestamp('2021-12-01T00:00:00Z').timestamp()
        s = d[d.season == 2021]
        pack(sport, cfg, {'rehearsal 1 (2024)': d[d.season == 2024], 'rehearsal 2': s[s.start < cut], 'rehearsal 3': s[s.start >= cut]})


def test(data, outfile):
    """Opens the sealed games. Run once, after the frozen config is committed."""
    C = json.load(open(os.path.join(HERE, 'totals-lab-v1.json'))); res = {'opened_at': pd.Timestamp.now(tz='UTC').isoformat(), 'config': C['version'], 'sports': {}}
    for sport in ('nfl', 'cfb'):
        cfg = C['sports'][sport]; d, _ = prepare(sport, data, sealed=True, chosen=cfg['ratings'])
        early, saved, close = app_lines(sport, data)
        d['first_line'] = np.where(d.season == 2026, d.event.map(early), d.open if 'open' in d else np.nan).astype(float)
        d['close_app'] = np.where(d.season == 2026, d.event.map(close), d.line).astype(float)
        d['saved'] = np.where(d.season == 2026, d.event.map(saved), np.nan).astype(float)
        r = project(cfg, d); keep = d[['id', 'season', 'week', 'type', 'start', 'home', 'away', 'total', 'line', 'first_line', 'close_app', 'saved']].copy(); keep['official'] = d['official_cap' if sport == 'nfl' else 'official']; keep['rebuilt'] = r
        keep[keep.season >= 2025].to_csv(f'{data}/test_games_{sport}.csv', index=False)
        a, s = d[d.season == 2025], d[d.season == 2026]
        w = {'test 1: season 2025': a, 'test 2: 2026 before Dec 1': s[s.start < SPLIT], 'test 3: 2026 from Dec 1': s[s.start >= SPLIT]}
        w['tests 1-3 pooled'] = pd.concat([a, s]); w['tests 2-3 pooled'] = s
        res['sports'][sport] = pack(sport, cfg, w)
    json.dump(clean(res), open(outfile, 'w'), indent=1, allow_nan=False)


def lean_rule(line):
    """+1 (over) when the line is below that sample's average, -1 (under) when above."""
    return np.where(line > np.mean(line), -1.0, 1.0)


def history(data, outfile):
    """After the test: today's official formulas on every past season against the closing line."""
    out = {}
    for sport, off in (('nfl', 'official_cap'), ('cfb', 'official')):
        d = pd.read_pickle(f'{data}/{sport}_rows.pkl'); d = d[(d.season <= 2025) & d[off].notna() & d.line.notna() & d.total.notna()]
        d['wk'] = d.season * 1000 + ((d.start - 1.2e9) // (7 * 86400)).astype(int) % 1000
        L, P, T = (d[c].to_numpy(float) for c in ('line', off, 'total')); gap = P - L; k = (gap != 0) & (L != L.mean())
        out[sport] = dict(seasons=[int(d.season.min()), int(d.season.max())], n=int(len(d)), record=record(gap, T - L), official_vs_line=versus(d, P, L),
                          side_is_against_the_lean=float(np.mean((np.sign(gap) == lean_rule(L))[k])), lean_rule_record=record(lean_rule(L), T - L))
        o = out[sport]; print(sport, o['seasons'], 'official', show_record(o['record']), 'miss vs line', {a: round(b, 2) for a, b in o['official_vs_line'].items()}, 'against the lean', f"{o['side_is_against_the_lean']:.0%}", show_record(o['lean_rule_record']))
    json.dump(clean(out), open(outfile, 'w'), indent=1, allow_nan=False)


def view(results, past, outfile):
    """The small file the app reads: rounded averages and counts only."""
    R, H = json.load(open(results)), json.load(open(past)); r1 = lambda v: round(v, 1)
    leagues = []
    for sport, name in (('nfl', 'NFL'), ('cfb', 'College')):
        w = R['sports'][sport]; c = w['tests 1-3 pooled']['closing']; h = H[sport]
        leagues.append(dict(sport=sport, name=name, games=c['line']['n'], line=r1(c['line']['mae']), official=r1(c['official']['mae']), rebuilt=r1(c['rebuilt']['mae']),
                            rebuiltBetter=c['rebuilt_vs_official']['high'] < 0, beatsLine=c['rebuilt_vs_line']['high'] < 0,
                            past=dict(from_=h['seasons'][0], to=h['seasons'][1], n=h['record']['n'], rate=round(100 * h['record']['rate'], 1))))
    for l in leagues:
        l['past']['from'] = l['past'].pop('from_')
    doc = dict(schema=1, kind='football-totals-lab', testedAt=R['opened_at'], breakEven=52.4, picks=False, leagues=leagues)
    json.dump(doc, open(outfile, 'w'), indent=1); print(json.dumps(doc))


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'choose':
        sport, data = sys.argv[2:4]
        for ln in (['line'] if sport == 'nfl' else ['open', 'line']):
            print(json.dumps(choose(sport, data, ln)))
    elif cmd == 'walk':
        walk(sys.argv[2])
    elif cmd == 'freeze':
        freeze(sys.argv[2])
    elif cmd == 'rehearse':
        rehearse(sys.argv[2])
    elif cmd == 'test':
        test(sys.argv[2], sys.argv[3])
    elif cmd == 'history':
        history(sys.argv[2], sys.argv[3])
    elif cmd == 'view':
        view(*sys.argv[2:5])
