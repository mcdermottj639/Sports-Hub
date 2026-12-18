"""Lab test: the held-out split is honoured and the blend weight comes from fit games only."""
import sys; sys.path.insert(0, 'lab')
import calibration_contest as c
fit = [{'pm': 0.9, 'pk': 0.6, 'y': 1 if i % 10 < 6 else 0, 'st': '2026-11-01T00:00:00+00:00'} for i in range(40)]
ho = [{'pm': 0.9, 'pk': 0.6, 'y': 1, 'st': '2026-12-05T00:00:00+00:00'} for _ in range(10)]
o = c.evaluate(fit + ho)
assert o['fit_n'] == 40 and o['heldout_n'] == 10
assert o['blend_w_model'] == 0.0, o['blend_w_model']   # market is right on fit; held-out (model right) must not move w
assert o['heldout']['model']['logloss'] < o['heldout']['market']['logloss']
assert c.pick_games([{'event_id': 1, 'result': 'win', 'model_probability': 0.6, 'captured_at': 'b'},
                     {'event_id': 1, 'result': 'win', 'model_probability': 0.7, 'captured_at': 'a'},
                     {'event_id': 2, 'result': 'push', 'model_probability': 0.6, 'captured_at': 'a'}])[0]['model_probability'] == 0.7
assert o['shrink_k'] == 0.25, o['shrink_k']   # 0.5+k*0.4=0.6 on fit; held-out all-wins must not move k
assert 'shrunk_model' in o['heldout']
print('ok')
