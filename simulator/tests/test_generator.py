import json
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

from simulator import generator as g

SCHEMA = json.loads((Path(__file__).parents[2] / "contract" / "payload.schema.json").read_text())


def minutes(phases, seed=1, warmup=False):
    return list(g.summaries(phases, seed=seed, warmup=warmup))


def after_clean(label, count=3):
    """The summaries of `label`, following three clean minutes."""
    return minutes([("clean", 3), (label, count)])[3:]


def fine_ratio(s):
    return s["pm25"] / max(s["pm10"], 1)


def test_one_summary_per_minute_of_scenario():
    assert len(minutes([("clean", 2), ("smoke", 3)])) == 5


def test_every_report_matches_the_contract_and_says_simulated():
    for label in g.CLASSES:
        for props in minutes([(label, 3)], warmup=True):
            message = g.report(props, "20261216T120000Z")
            Draft202012Validator(SCHEMA).validate(message)
            assert message["services"][0]["properties"]["simulated"] is True


def test_clean_is_low_and_steady():
    for s in minutes([("clean", 10)]):
        assert s["pm25"] < 15 and s["co2"] < 800 and s["voc"] < 130
        assert abs(s["pm25_rise"]) < 5 and abs(s["voc_rise"]) < 20


def test_smoke_is_fine_particles_rising_fast():
    first = after_clean("smoke")[0]
    assert first["pm25_rise"] > 25 and fine_ratio(first) > 0.7


def test_dust_is_mostly_coarse_particles():
    last = after_clean("dust")[-1]
    assert last["pm25"] > 35 and fine_ratio(last) < 0.5


def test_smell_raises_gas_while_particles_stay_flat():
    first = after_clean("smell")[0]
    assert first["voc_rise"] > 100 and first["nox"] > 5 and abs(first["pm25_rise"]) < 5


def test_stuffy_climbs_above_1000_ppm():
    values = [s["co2"] for s in after_clean("stuffy", 10)]
    assert values[0] < values[3] < values[-1] and values[-1] > 1000


def test_air_recovers_after_an_event():
    last = minutes([("smoke", 3), ("clean", 10)])[-1]
    assert last["pm25"] < 15


def test_gas_sensor_reads_zero_while_warming_up():
    state = list(g.raw_readings([("clean", 2)], seed=1, warmup=True))
    assert all(r["voc"] == 0 and r["nox"] == 0 for _, r in state[:22])
    assert state[-1][1]["voc"] > 80


def test_same_seed_gives_same_data():
    assert minutes([("dust", 2)], seed=7) == minutes([("dust", 2)], seed=7)
    assert minutes([("dust", 2)], seed=7) != minutes([("dust", 2)], seed=8)


def test_unknown_class_is_rejected():
    with pytest.raises(ValueError, match="fog"):
        minutes([("fog", 1)])


# --- warm-up: samples where voc is 0 are left out of voc and voc_rise ---

def sample(voc, pm25=8.0):
    return {"pm25": pm25, "pm10": 12.0, "voc": voc, "nox": 1.0, "co2": 600.0, "rh": 50.0, "temp": 25.0}


def test_summary_leaves_out_warming_up_samples():
    window = [sample(0.0)] * 20 + [sample(100.0)] * 10
    out = g.summarize(window)
    assert out["voc"] == 100.0 and out["voc_rise"] == 0.0


def test_summary_is_zero_when_every_voc_sample_is_zero():
    out = g.summarize([sample(0.0)] * 30)
    assert out["voc"] == 0.0 and out["voc_rise"] == 0.0
    assert str(out["voc_rise"]) == "0.0"  # not -0.0


def test_voc_rise_keeps_the_real_time_between_samples():
    # index 100 -> 130 over the last 10 samples (20 s): 3 points per 2 s = 90 per minute, even though 20 are left out
    window = [sample(0.0)] * 20 + [sample(100.0 + 3 * k) for k in range(10)]
    assert g.summarize(window)["voc_rise"] == pytest.approx(90.0, abs=0.1)


def test_one_valid_sample_has_no_slope():
    assert g.summarize([sample(0.0)] * 29 + [sample(120.0)])["voc_rise"] == 0.0


def test_particles_are_not_filtered_during_warmup():
    window = [sample(0.0, pm25=10.0)] * 15 + [sample(100.0, pm25=30.0)] * 15
    assert g.summarize(window)["pm25"] == 20.0


def test_power_on_minute_shows_no_voc_rise():
    first = minutes([("clean", 2)], warmup=True)[0]
    assert abs(first["voc_rise"]) < 30 and 80 < first["voc"] < 120


# --- labels follow the air, not the script (docs/decisions.md, 2026-12-23) ---

def labelled(phases, **kwargs):
    return list(g.labelled_summaries(phases, seed=1, **kwargs))


def test_stuffy_only_while_co2_is_above_1000():
    rows = labelled([("clean", 3), ("stuffy", 15), ("clean", 12)])
    for label, s in rows:
        if abs(s["co2"] - 1000) > 10:  # closer than that, sensor noise can put the reading on the other side
            assert (label == "stuffy") == (s["co2"] > 1000)
    assert rows[3][0] == "clean"    # windows just closed: CO2 is still low
    assert rows[18][0] == "stuffy"  # windows just opened: CO2 is still high
    assert rows[-1][0] == "clean"


def test_smoke_lasts_until_the_particles_have_cleared():
    rows = labelled([("clean", 3), ("smoke", 5), ("clean", 8)])
    assert rows[8][0] == "smoke" and rows[8][1]["pm25"] > 35
    assert rows[-1][0] == "clean" and rows[-1][1]["pm25"] < 35


def test_an_event_too_weak_to_cross_a_threshold_stays_clean():
    assert {label for label, _ in labelled([("clean", 2), ("smell", 6, 0.5)])} == {"clean"}


def test_strength_scales_the_event_and_overlapping_events_add_up():
    weak, strong = (labelled([("smoke", 10, k)])[-1][1]["pm25"] for k in (0.5, 1.5))
    assert weak == pytest.approx(8 + 51, abs=2) and strong == pytest.approx(8 + 153, abs=2)
    both = labelled([("cooking+stuffy", 20)])[-1][1]
    assert both["pm25"] > 80 and both["co2"] > 1500


def test_background_is_where_the_air_starts():
    assert labelled([("clean", 1)], background={"co2": 850.0})[0][1]["co2"] == pytest.approx(850, abs=10)
