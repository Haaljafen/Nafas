# ml/ — features, rules and the pollution-type model

Python 3.11, scikit-learn, pandas, joblib.

## Rules
- `features.py`: one function `features(summary: dict) -> dict` with keys `pm25, pm25_rise, fine_ratio, voc_rise, nox, co2`. `fine_ratio = pm25 / max(pm10, 1)`. Used by the API, training and the simulator — keep it pure (no I/O).
- `rules.py`: `rule_baseline(f) -> (label, confidence)`. Starting thresholds (to tune on our own tests):
  co2 > 1000 → stuffy; pm25_rise > 25 and fine_ratio > 0.7 → smoke; pm25 > 35 and fine_ratio > 0.7 → smoke (smoke that stays high once the rise has passed); voc_rise > 100 and pm25_rise < 5 → smell; nox > 20 and pm25_rise < 5 → smell; pm25 > 35 and fine_ratio < 0.5 → dust; else clean. First match wins.
  The SGP41 warm-up is not handled here: the 60-second summary leaves samples where `voc` is 0 out of `voc` and `voc_rise` (see `contract/payload.schema.json`), so the first minute after power-on does not look like a smell.
- `train.py --data <path or obs://...> --out <dir>`: trains `DecisionTreeClassifier(max_depth=6, class_weight="balanced")`, writes `model.joblib` and `metrics.json`. Must run unchanged locally and as a ModelArts training job.
- Split **by session** (one whole recording per class kept aside), never random rows.
- `metrics.json` includes `trained_on: synthetic | real | mixed`. Synthetic results are always reported as simulated.
- Classes are exactly `clean, dust, smoke, smell, stuffy`.
- Tests in `ml/tests/` with small CSV fixtures (one short sequence per class).
