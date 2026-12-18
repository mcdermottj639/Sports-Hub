"""Lab measurement, not a bet. Moneyline calibration bands + held-out contest:
model vs no-vig market vs model blended with the no-vig market.
Split (LAB-PLAN.md, written once): fit < 2026-12-01T00:00Z, held-out >= it.
One pick per game per market (earliest capture), official versions only.
Blend weight w (p = w*model + (1-w)*market) is chosen on FIT games only by log loss,
per sport, grid 0..1 step 0.05; held-out is never used to choose anything.
Usage: python3 lab/calibration_contest.py OUTFILE [LEADERBOARD_JSON]
"""
import json, sys, math, urllib.request
K = 'sb_publishable_d5Jshv1Nakib7ROsgHVIVA_xHjp9QQV'
U = 'https://oqrfdhoyyogjmiqmjhnp.supabase.co/rest/v1/'
OFFICIAL = {'nfl': 'nfl-football-v1', 'cfb': 'v239', 'mlb': 'v239', 'nba': 'nba-v1', 'cbb': 'cbb-v1'}
SPLIT = '2026-12-01T00:00:00+00:00'
BANDS = [(0.5, 0.55), (0.55, 0.6), (0.6, 0.65), (0.65, 0.7), (0.7, 0.8), (0.8, 1.01)]

def get(path):
    req = urllib.request.Request(U + path, headers={'apikey': K, 'Authorization': 'Bearer ' + K})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)

def rows(sport, ver):
    out, off = [], 0
    sel = 'event_id,sport,starts_at,captured_at,model_probability,market_probability,price,result'
    while True:
        b = get(f'ai_predictions?select={sel}&sport=eq.{sport}&model_version=eq.{ver}&market=eq.moneyline&order=id&offset={off}&limit=1000')
        out += b
        if len(b) < 1000: return out
        off += 1000

def ll(p, y):
    p = min(max(p, 1e-6), 1 - 1e-6); return -(y * math.log(p) + (1 - y) * math.log(1 - p))

def score(ps, ys):
    n = len(ys)
    if not n: return None
    return {'n': n, 'logloss': round(sum(ll(p, y) for p, y in zip(ps, ys)) / n, 4),
            'brier': round(sum((p - y) ** 2 for p, y in zip(ps, ys)) / n, 4)}

def pick_games(raw):
    best = {}
    for r in raw:
        if r['result'] not in ('win', 'loss'): continue
        if r['model_probability'] is None: continue
        k = r['event_id']
        if k not in best or r['captured_at'] < best[k]['captured_at']: best[k] = r
    return list(best.values())

def evaluate(games):
    """games: list of dicts with pm (model prob of picked side), pk (no-vig market prob of same side or None), y, st"""
    fit = [g for g in games if g['st'] < SPLIT]
    ho = [g for g in games if g['st'] >= SPLIT]
    out = {'fit_n': len(fit), 'heldout_n': len(ho)}
    bands = []
    for lo, hi in BANDS:
        b = [g for g in games if lo <= g['pm'] < hi]
        if b: bands.append({'band': f'{int(lo*100)}-{min(int(hi*100),100)}', 'n': len(b),
                            'stated': round(sum(g['pm'] for g in b) / len(b), 3),
                            'actual': round(sum(g['y'] for g in b) / len(b), 3)})
    out['bands'] = bands
    out['gap_all'] = round(sum(g['y'] for g in games) / len(games) - sum(g['pm'] for g in games) / len(games), 3) if games else None
    fitm = [g for g in fit if g['pk'] is not None]
    hom = [g for g in ho if g['pk'] is not None]
    out['fit_priced'] = len(fitm); out['heldout_priced'] = len(hom)
    if len(fitm) >= 30:
        best = min((sum(ll(w / 20 * g['pm'] + (1 - w / 20) * g['pk'], g['y']) for g in fitm), w / 20) for w in range(21))
        w = best[1]; out['blend_w_model'] = w
        # shrink toward 50%: p' = 0.5 + k*(p-0.5), k chosen on FIT games only (grid 0..1.5 step 0.05)
        k = min((sum(ll(0.5 + j / 20 * (g['pm'] - 0.5), g['y']) for g in fitm), j / 20) for j in range(31))[1]
        out['shrink_k'] = k
        if hom:
            ys = [g['y'] for g in hom]
            out['heldout'] = {'model': score([g['pm'] for g in hom], ys),
                              'market': score([g['pk'] for g in hom], ys),
                              'blend': score([w * g['pm'] + (1 - w) * g['pk'] for g in hom], ys),
                              'shrunk_model': score([0.5 + k * (g['pm'] - 0.5) for g in hom], ys)}
    elif hom:  # no fit sample: only untuned entrants can be scored
        ys = [g['y'] for g in hom]
        out['heldout'] = {'model': score([g['pm'] for g in hom], ys), 'market': score([g['pk'] for g in hom], ys)}
    return out

def main(path):
    res = {'split': SPLIT, 'sports': {}}
    allg = []
    for s, v in OFFICIAL.items():
        games = []
        for r in pick_games(rows(s, v)):
            pk = r['market_probability']
            games.append({'pm': float(r['model_probability']), 'pk': float(pk) if pk is not None else None,
                          'y': 1 if r['result'] == 'win' else 0, 'st': r['starts_at'], 's': s})
        allg += games
        res['sports'][s] = evaluate(games)
    json.dump(res, open(path, 'w'), indent=1)
    board = {'note': 'Lab measurement, not a bet. Held-out moneyline games only (start >= split). Lower log loss is better. Under n=30 a row is not shown yet.',
             'split': SPLIT, 'sports': {}}
    for s, o in res['sports'].items():
        h = o.get('heldout')
        if not h: continue
        ranked = sorted(({'entrant': k, **v} for k, v in h.items() if v), key=lambda r: r['logloss'])
        board['sports'][s] = {'n': o['heldout_priced'], 'shown': o['heldout_priced'] >= 30,
                              'blend_w_model': o.get('blend_w_model'), 'shrink_k': o.get('shrink_k'), 'rows': ranked}
    if len(sys.argv) > 2: json.dump(board, open(sys.argv[2], 'w'), indent=1)
    return res

if __name__ == '__main__':
    r = main(sys.argv[1])
    for s, o in r['sports'].items():
        print(s, 'n', o['fit_n'] + o['heldout_n'], 'fit/ho priced', o['fit_priced'], o['heldout_priced'], 'gap', o['gap_all'],
              'w', o.get('blend_w_model'), json.dumps(o.get('heldout')))
        print('   bands', ' '.join(f"{b['band']}:{b['stated']}->{b['actual']}(n{b['n']})" for b in o['bands']))
