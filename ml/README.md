# ml/: regenerate the data and the model

`data/` and the model files are not in git. Everything below is **simulated** and can be rebuilt on any laptop in under a minute.
Run from the repo root.

```bash
source .venv/bin/activate
pip install -r ml/requirements.txt -r simulator/requirements.txt    # first time only

# 1. Data: 256 simulated sessions, one labelled CSV each. The folder must be new or empty.
python -m simulator.dataset --out data/simulated-v3 --seed 0

# 2. Model: writes model.joblib and metrics.json
python ml/train.py --data data/simulated-v3 --out data/models/2026-12-23-synthetic-v3

# 3. Optional: score a saved model on sessions it has not seen (another seed = new sessions)
python -m simulator.dataset --out data/simulated-check --seed 1
python ml/evaluate.py --data data/simulated-check --model data/models/2026-12-23-synthetic-v3/model.joblib

# Tests
pytest ml simulator
```

If your `DATA_DIR` is not `./data`, use that folder instead of `data`.

- The same seed gives the same CSV files. The numbers in `docs/metrics.md` were made with scikit-learn 1.9.1; `metrics.json` records the version used.
- `metrics.json` lists the held-out sessions, the scores per class, the confusion matrix, the false `stuffy` count and the rules' scores on the same rows.
- What the sessions vary (strength, length, start, background, humidity, overlapping events) is at the top of `simulator/dataset.py`.
- How to read the results, and what they do not show: `docs/metrics.md`.
