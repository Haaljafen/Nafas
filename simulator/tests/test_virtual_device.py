import csv
import json

import pytest

from simulator import generator, virtual_device as vd

NAMES = ["bakhoor_living_room", "clean_day", "dust_storm", "perfume_bedroom", "stuffy_classroom", "vape_cafe"]


class FakeClient:
    """Stands in for the MQTT broker connection."""

    def __init__(self):
        self.sent = []

    def publish(self, topic, payload, qos):
        self.sent.append((topic, json.loads(payload), qos))


def props(message):
    return message[1]["services"][0]["properties"]


@pytest.mark.parametrize("name", NAMES)
def test_every_planned_scenario_loads(name):
    assert vd.load_scenario(name)


def test_scenarios_together_cover_all_classes():
    """Training data comes from the scenario CSVs, so each class needs at least one."""
    covered = {label for name in NAMES for label, _ in vd.load_scenario(name)}
    assert covered == set(generator.CLASSES)


def test_publishes_on_the_iotda_topic_with_qos_1():
    client = FakeClient()
    vd.run(client, "nafas-sim-01", [("clean", 3)], interval=60, sleep=lambda s: None)
    assert len(client.sent) == 3
    assert {(t, q) for t, _, q in client.sent} == {("$oc/devices/nafas-sim-01/sys/properties/report", 1)}


def test_waits_between_reports_and_event_times_are_a_minute_apart():
    client, waits = FakeClient(), []
    vd.run(client, "d", [("clean", 3)], interval=1, sleep=waits.append)
    assert waits == [1, 1]
    times = [m[1]["services"][0]["event_time"] for m in client.sent]
    assert len(set(times)) == 3 and times == sorted(times)


def test_sos_marks_only_the_first_report():
    client = FakeClient()
    vd.run(client, "d", [("clean", 3)], interval=0, sleep=lambda s: None, sos=True)
    assert [props(m)["event"] for m in client.sent] == ["sos", "none", "none"]


def test_csv_is_labelled_marked_simulated_and_kept_in_data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    path = vd.write_csv("bakhoor_living_room", [("clean", 1), ("smoke", 2)], seed=3)
    assert path.parent == tmp_path / "simulated"
    rows = list(csv.DictReader(path.open()))
    assert [r["label"] for r in rows] == ["clean", "smoke", "smoke"]
    assert {r["simulated"] for r in rows} == {"True"} and {r["session"] for r in rows} == {"bakhoor_living_room-3"}


def test_scenario_csvs_cover_all_classes_and_every_row_validates(tmp_path, monkeypatch):
    """Done-when of #5: a labelled CSV for all 5 classes, all simulated, summaries match the contract."""
    from pathlib import Path

    from jsonschema import Draft202012Validator

    schema = json.loads((Path(__file__).parents[2] / "contract" / "payload.schema.json").read_text())
    validator = Draft202012Validator(schema)
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    rows = [
        row
        for name in NAMES
        for row in csv.DictReader(vd.write_csv(name, vd.load_scenario(name), seed=0).open())
    ]
    assert {r["label"] for r in rows} == set(generator.CLASSES)
    assert {r["simulated"] for r in rows} == {"True"}
    for r in rows:
        numbers = {k: float(r[k]) for k in ("pm25", "pm10", "pm25_rise", "voc", "voc_rise", "nox", "co2", "rh", "temp")}
        validator.validate(generator.report({**numbers, "event": r["event"], "simulated": True}, "20261217T120000Z"))
