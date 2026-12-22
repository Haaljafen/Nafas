"""
Trains the pollution-type model and writes model.joblib and metrics.json.

  python ml/train.py --data $DATA_DIR/simulated --out $DATA_DIR/models/<version>

The same script runs as a ModelArts training job, where OBS folders appear as local paths.
The saved model is the one that was scored: it never saw the held-out sessions in metrics.json.
"""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import sklearn
from sklearn.tree import DecisionTreeClassifier

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # `python ml/train.py` finds the ml package

from ml.evaluate import evaluate, feature_rows, load_data, source, split_sessions  # noqa: E402
from ml.features import FEATURE_NAMES  # noqa: E402

SEED = 0


def train(data, seed=SEED):
    """Returns (model, metrics)."""
    train_rows, test_rows = split_sessions(data, seed=seed)
    model = DecisionTreeClassifier(max_depth=6, class_weight="balanced", random_state=seed)
    model.fit(feature_rows(train_rows), list(train_rows["label"]))
    return model, {
        "trained_on": source(train_rows),
        "trained_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sklearn_version": sklearn.__version__,
        "features": list(FEATURE_NAMES),
        "params": {"max_depth": 6, "class_weight": "balanced", "random_state": seed},
        "train": {"sessions": int(train_rows["session"].nunique()), "rows": len(train_rows)},
        "test": evaluate(model, test_rows),
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description="Train the pollution-type model")
    parser.add_argument("--data", required=True, help="CSV file or folder of labelled CSVs")
    parser.add_argument("--out", required=True, help="folder for model.joblib and metrics.json")
    args = parser.parse_args(argv)

    try:
        model, metrics = train(load_data(args.data))
    except (ValueError, OSError) as error:
        parser.error(str(error))

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, out / "model.joblib")
    (out / "metrics.json").write_text(json.dumps(metrics, indent=2) + "\n")

    test = metrics["test"]
    print(f"trained on {metrics['trained_on']} data, scored on {len(test['sessions'])} held-out sessions "
          f"({test['evaluated_on']}): accuracy {test['accuracy']}, rules {test['rule_baseline']['accuracy']}")
    for label, s in test["per_class"].items():
        print(f"  {label:<7} precision {s['precision']:.3f}  recall {s['recall']:.3f}  f1 {s['f1']:.3f}")
    print(out)


if __name__ == "__main__":
    main()
