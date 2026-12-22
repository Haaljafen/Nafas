import csv
import json
import subprocess
import sys
from pathlib import Path

import joblib
import pandas as pd
import pytest

from ml import train as trainer
from ml.evaluate import evaluate, false_stuffy, feature_rows, load_data, score, split_sessions
from ml.features import FEATURE_NAMES, features
from ml.rules import CLASSES

ROOT = Path(__file__).parents[2]
FIXTURES = Path(__file__).parent / "fixtures"


def write_sessions(folder, copies=3, simulated=True):
    """The class fixtures as `copies` recordings each, in the simulator's CSV layout."""
    folder.mkdir(parents=True, exist_ok=True)
    for name in CLASSES:
        rows = list(csv.DictReader((FIXTURES / f"{name}.csv").open()))
        for n in range(copies):
            session = f"{name}-{n}"
            with (folder / f"{session}.csv").open("w", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=["session", "minute", *rows[0]])
                writer.writeheader()
                for i, row in enumerate(rows):
                    writer.writerow({"session": session, "minute": i, **row, "simulated": simulated})
    return folder


@pytest.fixture
def data(tmp_path):
    return load_data(write_sessions(tmp_path / "simulated"))


# --- split ---

def test_split_keeps_whole_sessions_together(data):
    train, test = split_sessions(data)
    assert not set(train["session"]) & set(test["session"])
    assert len(train) + len(test) == len(data)
    for session, rows in test.groupby("session"):
        assert len(rows) == (data["session"] == session).sum()


def test_every_class_is_on_both_sides(data):
    train, test = split_sessions(data)
    assert set(train["label"]) == set(test["label"]) == set(CLASSES)


def test_split_is_repeatable(data):
    assert set(split_sessions(data, seed=4)[1]["session"]) == set(split_sessions(data, seed=4)[1]["session"])


def test_split_needs_two_sessions_per_class(tmp_path):
    with pytest.raises(ValueError, match="at least 2"):
        split_sessions(load_data(write_sessions(tmp_path / "one", copies=1)))


def test_every_scenario_is_held_out_when_the_data_names_them(data):
    named = data.assign(scenario=data["session"].str.replace("-0", "-a").str.replace("-1", "-a").str.replace("-2", "-a"))
    extra = named[named["label"] == "smoke"].assign(scenario="stuffy+smoke")
    extra["session"] = "mixed-" + extra["session"]
    train, test = split_sessions(pd.concat([named, extra]))
    assert set(train["scenario"]) == set(test["scenario"]) == {*(f"{c}-a" for c in CLASSES), "stuffy+smoke"}


def test_split_needs_every_class(data):
    with pytest.raises(ValueError, match="no dust in the training"):
        split_sessions(data[data["label"] != "dust"])


# --- loading ---

@pytest.mark.parametrize("change, message", [
    (lambda d: d.drop(columns="simulated"), "missing columns simulated"),
    (lambda d: d.assign(label="fog"), "unknown labels: fog"),
    (lambda d: d.assign(co2=None), "empty values"),
    (lambda d: d.assign(simulated="maybe"), "True or False"),
])
def test_bad_data_is_rejected(data, tmp_path, change, message):
    path = tmp_path / "bad.csv"
    change(data).to_csv(path, index=False)
    with pytest.raises(ValueError, match=message):
        load_data(path)


def test_empty_folder_and_obs_url_are_rejected(tmp_path):
    with pytest.raises(ValueError, match="no CSV"):
        load_data(tmp_path)
    with pytest.raises(ValueError, match="maps OBS"):
        load_data("obs://nafas/simulated")


def test_feature_rows_follow_the_agreed_order(data):
    first = features(data.to_dict("records")[0])
    assert feature_rows(data)[0] == [first[name] for name in FEATURE_NAMES]


# --- scores ---

def test_scores_on_a_known_case():
    result = score(["clean", "clean", "smoke", "smoke"], ["clean", "smoke", "smoke", "smoke"])
    assert result["accuracy"] == 0.75
    assert result["per_class"]["clean"] == {"precision": 1.0, "recall": 0.5, "f1": 0.6667, "rows": 2}
    assert result["per_class"]["smoke"] == {"precision": 0.6667, "recall": 1.0, "f1": 0.8, "rows": 2}
    matrix = result["confusion_matrix"]
    clean, smoke = matrix["labels"].index("clean"), matrix["labels"].index("smoke")
    assert matrix["matrix"][clean][smoke] == 1 and matrix["matrix"][smoke][clean] == 0  # rows are the truth


def test_false_stuffy_counts_only_rows_at_or_below_1000_ppm():
    rows = pd.DataFrame({"co2": [600, 1000, 1001, 700]})
    assert false_stuffy(rows, ["stuffy", "stuffy", "stuffy", "clean"]) == {
        "rows_at_or_below_1000_ppm": 3, "called_stuffy": 2}


# --- training ---

def test_model_settings_and_classes(data):
    model, _ = trainer.train(data)
    assert model.max_depth == 6 and model.class_weight == "balanced"
    assert set(model.classes_) == set(CLASSES)


def test_saved_model_was_not_trained_on_the_test_sessions(data, monkeypatch):
    seen = {}
    fit = trainer.DecisionTreeClassifier.fit
    monkeypatch.setattr(trainer.DecisionTreeClassifier, "fit",
                        lambda self, x, y: seen.update(rows=len(x)) or fit(self, x, y))
    _, metrics = trainer.train(data)
    assert seen["rows"] == metrics["train"]["rows"] == len(data) - metrics["test"]["rows"]


def test_trained_on_says_where_the_data_came_from(data):
    assert trainer.train(data)[1]["trained_on"] == "synthetic"
    assert trainer.train(data.assign(simulated=False))[1]["trained_on"] == "real"
    mixed = pd.concat([data, data.assign(simulated=False, session="real-" + data["session"])])
    assert trainer.train(mixed)[1]["trained_on"] == "mixed"


def test_script_writes_model_and_metrics(tmp_path):
    """Run as a file from another folder, the way a ModelArts job starts it."""
    folder = write_sessions(tmp_path / "simulated")
    out = tmp_path / "models" / "v-test"
    subprocess.run([sys.executable, ROOT / "ml" / "train.py", "--data", folder, "--out", out],
                   check=True, cwd=tmp_path, capture_output=True)
    metrics = json.loads((out / "metrics.json").read_text())
    assert metrics["trained_on"] == metrics["test"]["evaluated_on"] == "synthetic"
    assert set(metrics["test"]["per_class"]) == set(CLASSES)
    data = load_data(folder)
    held_out = data[data["session"].isin(metrics["test"]["sessions"])]
    again = evaluate(joblib.load(out / "model.joblib"), held_out)
    assert again == metrics["test"]
