"""
Evaluation: hold out whole sessions, then precision / recall / F1 per class and a confusion matrix.

Rows of one session are minutes of the same recording, so a random row split would put near-copies
of the training rows in the test set. A session is always entirely in one side.

Score a saved model on labelled CSVs it has not seen:

  python ml/evaluate.py --data <folder or csv> --model <dir>/model.joblib
"""
import argparse
import json
import random
import sys
from pathlib import Path

import joblib
import pandas as pd
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # `python ml/evaluate.py` finds the ml package

from ml.features import FEATURE_NAMES, features  # noqa: E402
from ml.rules import CLASSES, rule_baseline  # noqa: E402

COLUMNS = {"session", "label", "simulated", "pm25", "pm10", "pm25_rise", "voc_rise", "nox", "co2"}
STUFFY_CO2 = 1000


def load_data(path):
    """All labelled rows under `path`: one CSV, or every CSV in a folder and its subfolders."""
    if str(path).startswith("obs://"):
        raise ValueError("obs:// is not read directly: ModelArts maps OBS to a local folder, pass that folder")
    path = Path(path)
    files = sorted(path.rglob("*.csv")) if path.is_dir() else [path]
    if not files:
        raise ValueError(f"no CSV files in {path}")
    frames = []
    for file in files:
        frame = pd.read_csv(file)
        missing = COLUMNS - set(frame.columns)
        if missing:
            raise ValueError(f"{file}: missing columns {', '.join(sorted(missing))}")
        frames.append(frame)
    data = pd.concat(frames, ignore_index=True)
    if data[sorted(COLUMNS)].isna().any().any():
        raise ValueError("empty values in the data")
    unknown = set(data["label"]) - set(CLASSES)
    if unknown:
        raise ValueError(f"unknown labels: {', '.join(sorted(map(str, unknown)))}")
    if data["simulated"].dtype != bool:
        raise ValueError("the simulated column must be True or False on every row")
    return data


def feature_rows(data):
    """Model input, columns in FEATURE_NAMES order, through the same features() the API uses."""
    rows = (features(summary) for summary in data.to_dict("records"))
    return [[f[name] for name in FEATURE_NAMES] for f in rows]


def source(data):
    """synthetic | real | mixed"""
    if data["simulated"].all():
        return "synthetic"
    return "mixed" if data["simulated"].any() else "real"


def split_sessions(data, test_share=0.2, seed=0):
    """Returns (train, test) with whole sessions on each side.

    `test_share` of the sessions of each kind is held out, at least one. The kind is the `scenario`
    column when there is one (so every mix of events is tested), else the session's most common
    label that is not clean.
    """
    groups = {}
    for session, rows in data.groupby("session"):
        events = rows["label"][rows["label"] != "clean"]
        kind = "clean" if events.empty else events.mode()[0]
        if "scenario" in rows and pd.notna(rows["scenario"].iloc[0]):
            kind = rows["scenario"].iloc[0]
        groups.setdefault(kind, []).append(session)

    rng = random.Random(seed)
    held_out = set()
    for kind, sessions in sorted(groups.items()):
        if len(sessions) < 2:
            raise ValueError(f"{kind}: 1 session, at least 2 are needed to hold one out")
        count = min(max(1, round(len(sessions) * test_share)), len(sessions) - 1)
        held_out.update(rng.sample(sorted(sessions), count))
    is_test = data["session"].isin(held_out)
    train, test = data[~is_test], data[is_test]
    for side, rows in (("training", train), ("held-out", test)):
        missing = set(CLASSES) - set(rows["label"])
        if missing:
            raise ValueError(f"no {', '.join(sorted(missing))} in the {side} sessions; add sessions with it")
    return train, test


def score(truth, predicted):
    """Accuracy, per-class precision / recall / F1 / rows, and the confusion matrix (rows = truth)."""
    labels = list(CLASSES)
    precision, recall, f1, support = precision_recall_fscore_support(
        truth, predicted, labels=labels, zero_division=0)
    return {
        "accuracy": round(float(accuracy_score(truth, predicted)), 4),
        "per_class": {
            label: {"precision": round(float(precision[i]), 4), "recall": round(float(recall[i]), 4),
                    "f1": round(float(f1[i]), 4), "rows": int(support[i])}
            for i, label in enumerate(labels)
        },
        "confusion_matrix": {
            "labels": labels,
            "rows_are": "true class",
            "matrix": confusion_matrix(truth, predicted, labels=labels).tolist(),
        },
    }


def false_stuffy(data, predicted):
    """How often `stuffy` was answered while CO2 was at or below 1000 ppm."""
    low = [label for co2, label in zip(data["co2"], predicted) if co2 <= STUFFY_CO2]
    return {"rows_at_or_below_1000_ppm": len(low), "called_stuffy": low.count("stuffy")}


def evaluate(model, data):
    """The model's scores on `data`, with the rule baseline on the same rows to compare with.

    Simulated labels come from the rule thresholds on noise-free air (simulator/generator.py), so on
    synthetic data the rules can only miss through sensor noise: the comparison favours them.
    """
    truth = list(data["label"])
    predicted = list(model.predict(feature_rows(data)))
    rules = [rule_baseline(features(summary))[0] for summary in data.to_dict("records")]
    return {
        "evaluated_on": source(data),
        "sessions": sorted(data["session"].unique().tolist()),
        "rows": len(data),
        **score(truth, predicted),
        "false_stuffy": false_stuffy(data, predicted),
        "rule_baseline": {**score(truth, rules), "false_stuffy": false_stuffy(data, rules)},
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description="Score a trained model on labelled sessions it has not seen")
    parser.add_argument("--data", required=True, help="CSV file or folder of CSVs")
    parser.add_argument("--model", required=True, help="path to model.joblib")
    args = parser.parse_args(argv)
    try:
        data = load_data(args.data)
    except (ValueError, OSError) as error:
        parser.error(str(error))
    print(json.dumps(evaluate(joblib.load(args.model), data), indent=2))


if __name__ == "__main__":
    main()
