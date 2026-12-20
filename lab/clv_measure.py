"""Lab measurement, not a bet. Read-only CLV coverage + value for official picks.

For every settled official pick (one per game per market, earliest capture),
read the last pregame DraftKings quote for the same event/market/provider from
betting_quote_snapshots and compare: spread/total by line points (bettor's
seat, same rule as performance-core closingValue), moneyline by no-vig implied
probability of the picked side at pick vs at the last pregame quote.
Usage: python3 lab/clv_measure.py OUTDIR
"""
import json, sys, os, urllib.request, urllib.parse, datetime as dt
K = 'sb_publishable_d5Jshv1Nakib7ROsgHVIVA_xHjp9QQV'
U = 'https://oqrfdhoyyogjmiqmjhnp.supabase.co/rest/v1/'
OFFICIAL = {'nfl': 'nfl-football-v1', 'cfb': 'v239', 'nba': 'nba-v1', 'cbb': 'cbb-v1'}
LATE_MIN = 60

def get(path):
    req = urllib.request.Request(U + path, headers={'apikey': K, 'Authorization': 'Bearer ' + K})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)

def picks(sport, ver):
    out, off = [], 0
    sel = 'id,event_id,sport,market,model_version,starts_at,captured_at,selection,selection_home,price,line,provider,result,market_probability,snapshot->odds,priced:snapshot->pricedOdds'
    while True:
        rows = get(f'ai_predictions?select={sel}&sport=eq.{sport}&model_version=eq.{ver}&order=id&offset={off}&limit=1000')
        out += rows
        if len(rows) < 1000: return out
        off += 1000

def imp(a):
    a = float(a); return 100 / (a + 100) if a > 0 else -a / (-a + 100)

def novig(p_side, p_other):
    if p_side is None or p_other is None: return None
    a, b = imp(p_side), imp(p_other); return a / (a + b)

def main(outdir):
    os.makedirs(outdir, exist_ok=True)
    rows = []
    for s, v in OFFICIAL.items():
        rows += picks(s, v)
    # one pick per game per market: earliest capture
    best = {}
    for r in rows:
        if r['result'] not in ('win', 'loss', 'push'): continue
        k = (r['sport'], r['event_id'], r['market'])
        if k not in best or r['captured_at'] < best[k]['captured_at']: best[k] = r
    events = {}
    for r in best.values(): events.setdefault((r['sport'], r['event_id'], r['starts_at'], r['provider'] or 'DraftKings'), []).append(r)
    cache_f = os.path.join(outdir, 'quotes.json')
    cache = json.load(open(cache_f)) if os.path.exists(cache_f) else {}
    for (s, e, st, prov) in events:
        key = f'{s}|{e}|{prov}'
        if key in cache: continue
        q = (f'betting_quote_snapshots?sport=eq.{s}&event_id=eq.{e}&provider_name=eq.{urllib.parse.quote(prov)}'
             f'&observed_at=lt.{urllib.parse.quote(st)}&select=market,line,home_price,away_price,over_price,under_price,observed_at'
             f'&order=observed_at.desc&limit=30')
        got = {}
        for x in get(q):
            got.setdefault(x['market'], x)
        cache[key] = got
    json.dump(cache, open(cache_f, 'w'))
    res = {}
    for (s, e, st, prov), rs in events.items():
        qs = cache[f'{s}|{e}|{prov}']
        for r in rs:
            m = r['market']; cell = res.setdefault(f'{s}/{m}', {'n': 0, 'quote': 0, 'late': 0, 'valued': 0, 'sum': 0.0, 'beat': 0, 'worse': 0, 'tied': 0})
            cell['n'] += 1
            q = qs.get(m)
            if not q: continue
            cell['quote'] += 1
            mins = (dt.datetime.fromisoformat(st) - dt.datetime.fromisoformat(q['observed_at'])).total_seconds() / 60
            if mins <= LATE_MIN: cell['late'] += 1
            val = None
            if m in ('spread', 'total') and r['line'] is not None and q['line'] is not None:
                pick, close = float(r['line']), float(q['line'])
                if m == 'spread' and isinstance(r['selection_home'], bool):
                    val = (pick if r['selection_home'] else -pick) - (close if r['selection_home'] else -close)
                elif m == 'total':
                    over = str(r['selection']).upper().startswith('OVER')
                    val = (close - pick) if over else (pick - close)
            elif m == 'moneyline' and isinstance(r['selection_home'], bool):
                # pick-time fair chance of the picked side: the saved market_probability,
                # else the odds the saved price was filled from (pricedOdds), else capture odds
                side_now = r.get('market_probability')
                for o in (r.get('priced') or {}, r.get('odds') or {}):
                    if side_now is not None: break
                    ph, pa = o.get('hML'), o.get('aML')
                    side_now = novig(ph, pa) if r['selection_home'] else novig(pa, ph)
                side_close = novig(q['home_price'], q['away_price']) if r['selection_home'] else novig(q['away_price'], q['home_price'])
                if side_now is not None and side_close is not None:
                    val = 100 * (side_close - side_now)  # +pts = market moved toward the pick
            if val is None: continue
            cell['valued'] += 1; cell['sum'] += val
            cell['beat' if val > 0 else 'worse' if val < 0 else 'tied'] += 1
    for c in res.values(): c['avg'] = round(c['sum'] / c['valued'], 3) if c['valued'] else None; c['sum'] = round(c['sum'], 2)
    json.dump(res, open(os.path.join(outdir, 'clv.json'), 'w'), indent=1, sort_keys=True)
    print(json.dumps(res, sort_keys=True))

if __name__ == '__main__':
    main(sys.argv[1])
