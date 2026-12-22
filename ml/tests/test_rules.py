import csv
from pathlib import Path

import pytest

from ml.features import FEATURE_NAMES, features
from ml.rules import CLASSES, rule_baseline

FIXTURES = Path(__file__).parent / "fixtures"
NUMBERS = ("pm25", "pm10", "pm25_rise", "voc", "voc_rise", "nox", "co2", "rh", "temp")


def load(name):
    """Rows of a fixture as (label, summary), the summary shaped like the contract's properties."""
    rows = []
    for row in csv.DictReader((FIXTURES / f"{name}.csv").open()):
        assert row["simulated"] == "True"
        summary = {k: float(row[k]) for k in NUMBERS}
        rows.append((row["label"], {**summary, "event": row["event"], "simulated": True}))
    return rows


def summary(**overrides):
    """A clean-air summary with some values changed."""
    base = {"pm25": 8, "pm10": 12, "pm25_rise": 0, "voc": 100, "voc_rise": 0, "nox": 1, "co2": 600,
            "rh": 50, "temp": 25, "event": "none", "simulated": True}
    return {**base, **overrides}


def classify(**overrides):
    return rule_baseline(features(summary(**overrides)))


# --- features ---

def test_features_has_exactly_the_agreed_keys():
    assert set(features(summary())) == set(FEATURE_NAMES) == {"pm25", "pm25_rise", "fine_ratio", "voc_rise", "nox", "co2"}


def test_fine_ratio_is_pm25_over_pm10():
    assert features(summary(pm25=60, pm10=80))["fine_ratio"] == pytest.approx(0.75)


def test_fine_ratio_does_not_divide_by_zero():
    assert features(summary(pm25=0, pm10=0))["fine_ratio"] == 0
    assert features(summary(pm25=0.5, pm10=0))["fine_ratio"] == 0.5  # divides by 1, as agreed


def test_features_do_not_change_the_input():
    s = summary()
    before = dict(s)
    features(s)
    assert s == before


def test_features_rejects_a_summary_with_a_missing_value():
    s = summary()
    del s["pm10"]
    with pytest.raises(KeyError):
        features(s)


# --- each class, from its fixture ---

@pytest.mark.parametrize("name", CLASSES)
def test_fixture_rows_get_their_class(name):
    rows = load(name)
    assert rows
    for label, s in rows:
        assert label == name
        assert rule_baseline(features(s))[0] == name


def test_confidence_is_between_0_and_1():
    for name in CLASSES:
        for _, s in load(name):
            label, confidence = rule_baseline(features(s))
            assert label in CLASSES and 0 <= confidence <= 1


# --- thresholds and edge cases (the starting values in ml/AGENTS.md) ---

def test_co2_threshold_is_above_1000():
    assert classify(co2=1000)[0] == "clean"
    assert classify(co2=1001)[0] == "stuffy"


def test_smoke_needs_a_fast_rise_of_fine_particles():
    # pm25 is kept at 35 or below here, so only the rise rule can answer (the level rule is tested below)
    assert classify(pm25=30, pm10=35, pm25_rise=26)[0] == "smoke"
    assert classify(pm25=30, pm10=35, pm25_rise=25)[0] == "clean"        # rise must be above 25
    assert classify(pm25=30, pm10=100, pm25_rise=26)[0] == "clean"       # coarse: fine_ratio 0.3, so not smoke
    assert classify(pm25=60, pm10=200, pm25_rise=26)[0] == "dust"        # coarse and high: dust, not smoke


def test_smell_needs_flat_particles():
    assert classify(voc_rise=101)[0] == "smell"
    assert classify(nox=21)[0] == "smell"
    assert classify(voc_rise=101, pm25_rise=5)[0] == "clean"             # particles moving: not a smell


def test_dust_needs_high_coarse_particles():
    assert classify(pm25=36, pm10=100)[0] == "dust"
    assert classify(pm25=35, pm10=100)[0] == "clean"                     # pm25 must be above 35
    assert classify(pm25=59, pm10=100)[0] == "dust"                      # fine_ratio 0.59: just below smoke


# Signals that each match one class on their own; pm25_rise stays below 5 so the smell rules can match too.
SIGNALS = {
    "smoke": {"pm25": 60, "pm10": 70},
    "dust": {"pm25": 60, "pm10": 200},
    "smell": {"nox": 30, "voc_rise": 120},
    "stuffy": {"co2": 1500},
}


@pytest.mark.parametrize("high, low", [("smoke", "smell"), ("smoke", "stuffy"), ("dust", "smell"),
                                       ("dust", "stuffy"), ("smell", "stuffy")])
def test_highest_risk_wins_when_several_are_present(high, low):
    """smoke > dust > smell > stuffy > clean (docs/decisions.md, 2026-12-23)."""
    assert classify(**SIGNALS[high])[0] == high and classify(**SIGNALS[low])[0] == low
    assert classify(**SIGNALS[low], **SIGNALS[high])[0] == high


def test_starting_smoke_wins_over_stuffy():
    assert classify(co2=1500, pm25=30, pm10=35, pm25_rise=40)[0] == "smoke"


@pytest.mark.parametrize("co2", [600, 1500])
@pytest.mark.parametrize("pm10", [36, 45, 55, 60, 61, 70, 100, 300])
def test_pm25_above_35_is_always_smoke_or_dust(pm10, co2):
    assert classify(pm25=36, pm10=pm10, co2=co2)[0] == ("smoke" if 36 / pm10 >= 0.6 else "dust")


def test_clean_air_is_clean():
    assert classify() == ("clean", pytest.approx(0.7))


# --- the two cases that were open in docs/decisions.md (2026-12-16), settled 2026-12-17 ---

def test_smoke_that_stays_high_is_still_smoke():
    """The rise passes after a minute or two; the air is still smoke (the level rule catches it)."""
    rows = load("smoke")
    assert len(rows) >= 3 and all(f["pm25_rise"] < 25 for f in (features(s) for _, s in rows[1:]))
    for _, s in rows:
        assert rule_baseline(features(s))[0] == "smoke"


def test_smoke_level_rule_needs_fine_particles_above_35():
    assert classify(pm25=36, pm10=40)[0] == "smoke"
    assert classify(pm25=35, pm10=40)[0] == "clean"                      # pm25 must be above 35
    assert classify(pm25=60, pm10=100)[0] == "smoke"                     # fine_ratio 0.6 is smoke
    assert classify(pm25=60, pm10=200)[0] == "dust"                      # coarse stays dust


def test_warmup_is_not_a_smell():
    """Power-on minute: the VOC index ramp is left out of the summary, so no false smell."""
    rows = load("warmup")
    assert rows
    for label, s in rows:
        assert rule_baseline(features(s))[0] == label == "clean"
