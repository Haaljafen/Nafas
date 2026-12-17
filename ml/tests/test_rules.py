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
    assert classify(pm25=60, pm10=70, pm25_rise=26)[0] == "smoke"
    assert classify(pm25=60, pm10=70, pm25_rise=25)[0] == "clean"        # rise must be above 25
    assert classify(pm25=60, pm10=200, pm25_rise=26)[0] == "dust"        # coarse: fine_ratio 0.3, so not smoke


def test_smell_needs_flat_particles():
    assert classify(voc_rise=101)[0] == "smell"
    assert classify(nox=21)[0] == "smell"
    assert classify(voc_rise=101, pm25_rise=5)[0] == "clean"             # particles moving: not a smell


def test_dust_needs_high_coarse_particles():
    assert classify(pm25=36, pm10=100)[0] == "dust"
    assert classify(pm25=35, pm10=100)[0] == "clean"                     # pm25 must be above 35
    assert classify(pm25=40, pm10=60)[0] == "clean"                      # fine_ratio 0.67: neither dust nor smoke


def test_stuffy_wins_when_several_rules_match():
    assert classify(co2=1500, pm25=60, pm10=70, pm25_rise=40)[0] == "stuffy"


def test_clean_air_is_clean():
    assert classify() == ("clean", pytest.approx(0.7))


# --- the open problem in docs/decisions.md (2026-12-16) ---
# The starting thresholds get these wrong. They are marked xfail, strict, so the day the rules are
# fixed these tests fail loudly and the marker has to go.

@pytest.mark.xfail(strict=True, reason="open: smoke that stays high after pm25_rise falls to ~0 reads as clean")
def test_smoke_that_stays_high_is_still_smoke():
    for label, s in load("known_misses"):
        if label == "smoke":
            assert rule_baseline(features(s))[0] == "smoke"


@pytest.mark.xfail(strict=True, reason="open: the SGP41 warm-up ramp (VOC index 0 -> 100) reads as smell")
def test_warmup_is_not_a_smell():
    for label, s in load("known_misses"):
        if label == "clean":
            assert rule_baseline(features(s))[0] == "clean"
