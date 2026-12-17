import copy
import json
import time
from datetime import timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from api.app import cache
from api.app.db import Device, Reading, get_engine
from api.app.main import app
from sqlalchemy.orm import Session

client = TestClient(app)
EXAMPLE = json.loads((Path(__file__).parents[2] / "contract" / "payload.schema.json").read_text())["examples"][0]


def push(device_id, body=None, **overrides):
    """An IoTDA HTTP push, the shape in contract/README.md."""
    wrapper = {
        "resource": "device.property",
        "event": "report",
        "notify_data": {"header": {"device_id": device_id, "product_id": "test"}, "body": copy.deepcopy(EXAMPLE) if body is None else body},
    }
    wrapper.update(overrides)
    return wrapper


def properties(body):
    return body["services"][0]["properties"]


def readings_of(device_id):
    with Session(get_engine()) as s:
        return s.scalars(select(Reading).where(Reading.device_id == device_id).order_by(Reading.id)).all()


# --- valid ---

def test_valid_push_is_stored_in_mysql(device_id):
    response = client.post("/ingest/iotda", json=push(device_id))
    assert response.status_code == 200
    assert response.json()["status"] == "ok" and response.json()["readings"] == 1

    (reading,) = readings_of(device_id)
    assert (reading.pm25, reading.pm10, reading.pm25_rise, reading.voc, reading.voc_rise) == (48, 60, 30, 312, 120)
    assert (reading.nox, reading.co2, reading.rh, reading.temp) == (5, 850, 62, 27)
    assert reading.event == "none" and reading.simulated is True
    assert reading.ts.isoformat() == "2026-12-07T08:15:00"  # event_time is UTC


def test_unknown_device_registers_itself_with_the_simulated_flag(device_id):
    client.post("/ingest/iotda", json=push(device_id))
    with Session(get_engine()) as s:
        device = s.get(Device, device_id)
    assert device.user_id is None and device.simulated is True
    assert device.last_seen_at.isoformat() == "2026-12-07T08:15:00"


def test_live_state_goes_to_redis_hash(device_id):
    client.post("/ingest/iotda", json=push(device_id))
    state = cache.get_live_state(device_id)
    assert state["pm25"] == "48.0" or state["pm25"] == "48"
    assert state["co2"] in ("850", "850.0") and state["event"] == "none"
    assert state["simulated"] == "1" and state["ts"] == "2026-12-07T08:15:00"
    assert state["reading_id"] == str(readings_of(device_id)[0].id)


def test_second_report_adds_a_reading_and_refreshes_the_state(device_id):
    client.post("/ingest/iotda", json=push(device_id))
    later = copy.deepcopy(EXAMPLE)
    later["services"][0]["event_time"] = "20261207T081600Z"
    properties(later)["pm25"] = 12
    client.post("/ingest/iotda", json=push(device_id, later))

    assert len(readings_of(device_id)) == 2
    state = cache.get_live_state(device_id)
    assert float(state["pm25"]) == 12 and state["ts"] == "2026-12-07T08:16:00"


def test_sos_event_is_kept(device_id):
    body = copy.deepcopy(EXAMPLE)
    properties(body)["event"] = "sos"
    assert client.post("/ingest/iotda", json=push(device_id, body)).status_code == 200
    assert readings_of(device_id)[0].event == "sos"
    assert cache.get_live_state(device_id)["event"] == "sos"


def test_missing_event_time_uses_now(device_id):
    body = copy.deepcopy(EXAMPLE)
    del body["services"][0]["event_time"]
    assert client.post("/ingest/iotda", json=push(device_id, body)).status_code == 200
    assert abs(time.time() - readings_of(device_id)[0].ts.replace(tzinfo=timezone.utc).timestamp()) < 60


def test_a_report_is_processed_well_under_500_ms(device_id):
    client.post("/ingest/iotda", json=push(device_id))  # warm up the connections
    started = time.perf_counter()
    response = client.post("/ingest/iotda", json=push(device_id))
    assert (time.perf_counter() - started) * 1000 < 500
    assert response.json()["took_ms"] < 500


def test_other_resources_are_ignored_with_2xx(device_id):
    response = client.post("/ingest/iotda", json=push(device_id, resource="device.status", event="update"))
    assert response.status_code == 200 and response.json()["status"] == "ignored"
    assert readings_of(device_id) == [] and cache.get_live_state(device_id) == {}


# --- invalid: rejected with 422, nothing stored ---

def broken(mutate):
    body = copy.deepcopy(EXAMPLE)
    mutate(properties(body))
    return body


INVALID_REPORTS = {
    "negative pm25": broken(lambda p: p.update(pm25=-1)),
    "voc above 500": broken(lambda p: p.update(voc=501)),
    "rh above 100": broken(lambda p: p.update(rh=101)),
    "unknown event": broken(lambda p: p.update(event="fire")),
    "missing simulated": broken(lambda p: p.pop("simulated")),
    "missing co2": broken(lambda p: p.pop("co2")),
    "extra field": broken(lambda p: p.update(color="red")),
    "text instead of number": broken(lambda p: p.update(pm25="48")),
    "no services": {"services": []},
    "no services key": {},
    "wrong service id": {"services": [{"service_id": "Water", "properties": properties(EXAMPLE)}]},
}


@pytest.mark.parametrize("name", INVALID_REPORTS)
def test_invalid_report_is_rejected_and_not_stored(device_id, name):
    response = client.post("/ingest/iotda", json=push(device_id, INVALID_REPORTS[name]))
    assert response.status_code == 422, response.text
    assert readings_of(device_id) == [] and cache.get_live_state(device_id) == {}
    with Session(get_engine()) as s:
        assert s.get(Device, device_id) is None


def test_bad_event_time_is_rejected(device_id):
    body = copy.deepcopy(EXAMPLE)
    body["services"][0]["event_time"] = "yesterday"
    assert client.post("/ingest/iotda", json=push(device_id, body)).status_code == 422
    assert readings_of(device_id) == []


@pytest.mark.parametrize("wrapper", [
    {},
    {"resource": "device.property", "event": "report"},
    {"resource": "device.property", "event": "report", "notify_data": {"body": EXAMPLE}},
    {"resource": "device.property", "event": "report", "notify_data": {"header": {"device_id": ""}, "body": EXAMPLE}},
    {"resource": "device.property", "event": "report", "notify_data": {"header": {"device_id": "x" * 65}, "body": EXAMPLE}},
])
def test_broken_wrapper_is_rejected(services, wrapper):
    assert client.post("/ingest/iotda", json=wrapper).status_code == 422


def test_error_says_what_is_wrong(device_id):
    detail = client.post("/ingest/iotda", json=push(device_id, INVALID_REPORTS["negative pm25"])).json()["detail"]
    assert any("pm25" in line for line in detail)


# --- Redis failure must not lose a stored reading ---

def test_redis_failure_keeps_the_reading_and_says_so(device_id, monkeypatch):
    def down(*args, **kwargs):
        raise ConnectionError("redis is down")

    monkeypatch.setattr(cache, "set_live_state", down)
    response = client.post("/ingest/iotda", json=push(device_id))
    assert response.status_code == 200 and response.json()["cached"] is False
    assert len(readings_of(device_id)) == 1
