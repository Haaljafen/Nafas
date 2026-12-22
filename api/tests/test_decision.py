import json
import re
from datetime import datetime
from pathlib import Path

import pytest

from api.app import decision as D
from api.app.decision import DECISION_BY_RISK, RISK, decide, device_state
from ml.features import features
from ml.rules import rule_baseline
from simulator import generator
from simulator.virtual_device import load_scenario

ROOT = Path(__file__).parents[2]
EXAMPLES = ROOT / "contract" / "api-examples"
WORDS = {"Stay", "Careful", "Leave"}


def props(**overrides):
    base = {"pm25": 8, "pm10": 12, "pm25_rise": 0, "voc": 100, "voc_rise": 0, "nox": 1, "co2": 600,
            "rh": 50, "temp": 25, "event": "none", "simulated": True}
    return {**base, **overrides}


def go(label, confidence=0.9, sensitive=False, previous_co2=None, **overrides):
    return decide(props(**overrides), label, confidence, sensitive, previous_co2)


# --- the risk table and the decision words ---

def test_risk_table_is_the_agreed_one():
    assert RISK == {"clean": 0, "stuffy": 1, "smell": 1, "dust": 2, "smoke": 2}
    assert DECISION_BY_RISK == {0: "Stay", 1: "Careful", 2: "Leave"}


@pytest.mark.parametrize("label,expected", [("clean", "Stay"), ("stuffy", "Careful"), ("smell", "Careful"),
                                            ("dust", "Leave"), ("smoke", "Leave")])
def test_each_type_gives_its_decision(label, expected):
    assert go(label).decision == expected


def test_decision_words_are_exactly_stay_careful_leave():
    seen = {go(label, c, s, pm25=pm).decision for label in RISK for c in (0.2, 0.9) for s in (False, True) for pm in (8, 50)}
    assert seen == WORDS


# --- sensitive profile and low confidence ---

def test_sensitive_profile_above_35_goes_to_leave():
    d = go("stuffy", sensitive=True, pm25=36, pm10=40)
    assert (d.decision, d.reason_code, d.advice_code) == ("Leave", "pm_high", "leave_room_inhaler")
    assert go("clean", sensitive=True, pm25=40, pm10=45).decision == "Leave"


def test_sensitive_profile_at_35_or_below_changes_nothing():
    assert go("stuffy", sensitive=True, pm25=35).decision == "Careful"


def test_not_sensitive_is_not_raised():
    assert go("stuffy", sensitive=False, pm25=60).decision == "Careful"


def test_low_confidence_caps_at_careful_and_asks_the_user():
    d = go("smoke", confidence=0.59)
    assert (d.decision, d.ask_user) == ("Careful", True)
    assert go("smoke", confidence=0.6).decision == "Leave" and go("smoke", confidence=0.6).ask_user is False


def test_low_confidence_never_raises_the_risk():
    d = go("clean", confidence=0.3)
    assert (d.decision, d.ask_user) == ("Stay", True)


def test_the_cap_also_limits_the_sensitive_uplift():
    assert go("stuffy", confidence=0.5, sensitive=True, pm25=50).decision == "Careful"


# --- reason and advice codes ---

def readme_codes():
    """The reason and advice codes in the two-column table of contract/api-examples/README.md."""
    reasons, advice = set(), set()
    for line in (EXAMPLES / "README.md").read_text().splitlines():
        codes = re.findall(r"\| `(\w+)` \|", line) if line.startswith("| `") else []
        if codes:
            reasons.add(codes[0])
        if len(codes) > 1:
            advice.add(codes[1])
    return reasons, advice


def test_codes_are_the_ones_in_the_api_examples_readme():
    reasons, advice = readme_codes()
    assert set(D.REASONS) == reasons
    assert set(D.ADVICE) == advice


def test_codes_per_type():
    assert (go("clean").reason_code, go("clean").advice_code) == ("air_clean", "none_needed")
    assert (go("stuffy").reason_code, go("stuffy").advice_code) == ("co2_high", "ventilate")
    assert (go("smell").reason_code, go("smell").advice_code) == ("gas_high", "avoid_source")
    assert (go("dust").reason_code, go("dust").advice_code) == ("dust_high", "close_windows")


def test_smoke_reason_follows_the_rise():
    rising = go("smoke", pm25=96, pm25_rise=40)
    steady = go("smoke", pm25=96, pm25_rise=1)
    assert (rising.reason_code, rising.advice_code) == ("pm_rising", "leave_room_inhaler")
    assert (steady.reason_code, steady.advice_code) == ("pm_high", "leave_room_inhaler")


def test_capped_smoke_does_not_say_leave_the_room():
    d = go("smoke", confidence=0.5)
    assert d.decision == "Careful" and d.advice_code == "close_windows"


# --- levels (the table in contract/api-examples/README.md) and rising ---

@pytest.mark.parametrize("pm25,level", [(0, "good"), (35, "good"), (35.1, "moderate"), (36, "moderate"), (75, "moderate"),
                                        (75.1, "high"), (76, "high")])
def test_pm25_levels(pm25, level):
    assert go("clean", pm25=pm25).levels["pm25"] == level


@pytest.mark.parametrize("voc,level", [(0, "good"), (150, "good"), (151, "moderate"), (250, "moderate"), (251, "high")])
def test_voc_levels(voc, level):
    assert go("clean", voc=voc).levels["voc"] == level


@pytest.mark.parametrize("co2,level", [(400, "good"), (999, "good"), (1000, "moderate"), (1500, "moderate"), (1501, "high")])
def test_co2_levels(co2, level):
    assert go("clean", co2=co2).levels["co2"] == level


def test_rising_thresholds():
    assert go("clean", pm25_rise=25).rising["pm25"] is False and go("clean", pm25_rise=26).rising["pm25"] is True
    assert go("clean", voc_rise=100).rising["voc"] is False and go("clean", voc_rise=101).rising["voc"] is True


def test_co2_rising_compares_with_the_previous_report():
    assert go("clean", co2=650, previous_co2=600).rising["co2"] is False   # +50 is not more than 50
    assert go("clean", co2=651, previous_co2=600).rising["co2"] is True
    assert go("clean", co2=900, previous_co2=None).rising["co2"] is False  # first report: nothing to compare
    assert go("clean", co2=500, previous_co2=900).rising["co2"] is False   # falling


# --- the state has the shape of device-state*.json ---

DEVICE = {"id": "nafas-sim-01", "name": "Bedroom", "timezone": "Asia/Bahrain"}
EXAMPLE_CASES = [  # (file, type, confidence, the report behind it)
    ("device-state", "smoke", 0.87, dict(pm25=96, pm10=110, pm25_rise=40, voc=180, voc_rise=10, nox=4, co2=820)),
    ("device-state-stay", "clean", 0.94, dict(pm25=6, pm10=9, voc=70, nox=1, co2=610)),
    ("device-state-careful", "stuffy", 0.82, dict(pm25=12, pm10=18, voc=95, nox=1, co2=1240)),
]


@pytest.mark.parametrize("name,label,confidence,overrides", EXAMPLE_CASES)
def test_state_reproduces_the_example(name, label, confidence, overrides):
    example = json.loads((EXAMPLES / f"{name}.json").read_text())
    p = props(**overrides)
    state = device_state(decide(p, label, confidence), p, datetime(2026, 12, 7, 5, 10, 10), DEVICE, 7, "rules")

    assert list(state) == list(example)                      # same keys, same order
    # Not derived from the report: ids are numbers + prefix here, and likely_source has no rule yet.
    for key in ("event_id", "likely_source", "updated_at"):
        state.pop(key), example.pop(key)
    assert state == example


def test_state_event_id_is_set_for_careful_and_leave_only():
    p = props(co2=1240)
    careful = device_state(decide(p, "stuffy", 0.8), p, datetime(2026, 12, 7), DEVICE, 12, "rules")
    stay = device_state(decide(props(), "clean", 0.8), props(), datetime(2026, 12, 7), DEVICE, 13, "rules")
    assert careful["event_id"] == "evt-12" and stay["event_id"] is None


def test_state_times_use_the_device_offset():
    state = device_state(go("clean"), props(), datetime(2026, 12, 7, 5, 10, 10), DEVICE, 1, "rules")
    assert state["updated_at"] == "2026-12-07T08:10:10+03:00"


# --- every simulator scenario ---

SCENARIOS = sorted(p.stem for p in (ROOT / "simulator" / "scenarios").glob("*.json"))


def run_scenario(name, seed=1):
    """(true class of the phase, decision) per minute, with the rule baseline and a non-sensitive profile."""
    out, previous = [], None
    for label, p in generator.labelled_summaries(load_scenario(name), seed=seed):
        kind, confidence = rule_baseline(features(p))
        d = decide(p, kind, confidence, previous_co2=previous)
        previous = p["co2"]
        out.append((label, d.decision))
    return out


@pytest.mark.parametrize("name", SCENARIOS)
def test_scenario_settles_to_the_expected_decision_in_every_phase(name):
    """By the last minute of a phase the air is what the phase says, so the decision is its class's.
    (Right after a phase starts or ends the air still lags: smoke and dust take a minute to clear and
    CO2 about four, so those minutes are not asserted.)"""
    minutes = run_scenario(name)
    end = 0
    for label, length in load_scenario(name):
        end += length
        assert minutes[end - 1][1] == DECISION_BY_RISK[RISK[label]], f"{name}: end of the {label} phase"


@pytest.mark.parametrize("name,peak", [("bakhoor_living_room", "Leave"), ("vape_cafe", "Leave"), ("dust_storm", "Leave"),
                                       ("perfume_bedroom", "Careful"), ("stuffy_classroom", "Careful"), ("clean_day", "Stay")])
def test_scenario_peak_decision(name, peak):
    order = ["Stay", "Careful", "Leave"]
    assert max((d for _, d in run_scenario(name)), key=order.index) == peak


def test_every_scenario_is_covered():
    assert set(SCENARIOS) == {"bakhoor_living_room", "vape_cafe", "dust_storm", "perfume_bedroom", "stuffy_classroom", "clean_day"}
