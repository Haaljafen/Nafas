import copy
import json
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text

from api.app import cache
from api.app.db import Device, Event, Profile, Reading, User, get_engine
from api.app.main import app
from sqlalchemy.orm import Session
from simulator import generator
from simulator.virtual_device import load_scenario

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


# --- decision engine behind the endpoint: events in MySQL, state in Redis ---

STATE_KEYS = list(json.loads((Path(__file__).parents[2] / "contract" / "api-examples" / "device-state.json").read_text()))
T0 = datetime(2026, 12, 7, 5, 0, 0)  # 08:00 in Bahrain


def send(device_id, minute, **overrides):
    """One report `minute` minutes after T0 (clean air unless changed)."""
    props = {"pm25": 8, "pm10": 12, "pm25_rise": 0, "voc": 100, "voc_rise": 0, "nox": 1, "co2": 600,
             "rh": 50, "temp": 25, "event": "none", "simulated": True, **overrides}
    when = (T0 + timedelta(minutes=minute)).strftime("%Y%m%dT%H%M%SZ")
    response = client.post("/ingest/iotda", json=push(device_id, generator.report(props, when)))
    assert response.status_code == 200, response.text
    return response.json()


def events_of(device_id):
    with Session(get_engine()) as s:
        return s.scalars(select(Event).where(Event.device_id == device_id).order_by(Event.ts, Event.id)).all()


def live_state(device_id):
    return json.loads(cache.get_live_state(device_id)["state"])


SMOKE = dict(pm25=96, pm10=110, pm25_rise=40, voc=180, nox=4)


def test_clean_air_is_stay_with_an_open_stay_event_and_no_event_id(device_id):
    result = send(device_id, 0)
    assert (result["decision"], result["event_id"]) == ("Stay", None)
    (event,) = events_of(device_id)
    assert (event.decision, event.type, event.ended_at, event.simulated) == ("Stay", "clean", None, True)
    state = live_state(device_id)
    assert list(state) == STATE_KEYS and state["event_id"] is None and state["decision"] == "Stay"


def test_smoke_is_leave_with_an_event_id_and_the_state_shape(device_id):
    result = send(device_id, 0, **SMOKE)
    (event,) = events_of(device_id)
    assert result["decision"] == "Leave" and result["event_id"] == f"evt-{event.id}"
    assert (event.decision, event.type, event.reason_code, event.advice_code) == ("Leave", "smoke", "pm_rising", "leave_room_inhaler")
    assert event.model_version == "rules" and event.reading_id == readings_of(device_id)[0].id
    state = live_state(device_id)
    assert list(state) == STATE_KEYS
    assert state["event_id"] == f"evt-{event.id}" and state["levels"]["pm25"] == "high" and state["rising"]["pm25"] is True
    assert state["device"] == {"id": device_id, "name": "Nafas", "online": True}
    assert state["updated_at"] == "2026-12-07T08:00:00+03:00" and state["simulated"] is True


def test_same_decision_keeps_one_open_event(device_id):
    send(device_id, 0, **SMOKE)
    send(device_id, 1, **SMOKE)
    assert len(events_of(device_id)) == 1 and events_of(device_id)[0].ended_at is None


def test_a_change_closes_the_event_and_opens_the_next(device_id):
    send(device_id, 0)
    send(device_id, 1, **SMOKE)
    send(device_id, 2)
    stay1, leave, stay2 = events_of(device_id)
    assert [e.decision for e in (stay1, leave, stay2)] == ["Stay", "Leave", "Stay"]
    assert stay1.ended_at == leave.ts == T0 + timedelta(minutes=1)
    assert leave.ended_at == stay2.ts == T0 + timedelta(minutes=2)
    assert stay2.ended_at is None
    assert live_state(device_id)["event_id"] is None  # back to Stay clears the event id


def test_a_change_of_type_with_the_same_decision_is_a_new_event(device_id):
    send(device_id, 0, **SMOKE)
    send(device_id, 1, pm25=70, pm10=220, pm25_rise=1, voc=100, nox=1)  # dust: also Leave
    smoke, dust = events_of(device_id)
    assert (smoke.type, dust.type) == ("smoke", "dust") and smoke.ended_at == dust.ts


def test_a_late_report_does_not_touch_the_events(device_id):
    send(device_id, 5, **SMOKE)
    send(device_id, 2)  # older than the open event
    (event,) = events_of(device_id)
    assert event.decision == "Leave" and event.ended_at is None


def test_co2_rising_uses_the_previous_reading_in_mysql(device_id):
    send(device_id, 0, co2=900)
    send(device_id, 1, co2=1010)
    assert live_state(device_id)["rising"]["co2"] is True
    send(device_id, 2, co2=1030)
    assert live_state(device_id)["rising"]["co2"] is False


def test_sensitive_profile_raises_the_decision(device_id):
    with Session(get_engine()) as s:
        user = User(email=f"{device_id}@example.com", password_hash="x")
        s.add(user)
        s.flush()
        s.add(Profile(user_id=user.id, condition="asthma", is_sensitive=True))
        s.execute(text("INSERT INTO devices (id, user_id, simulated) VALUES (:id, :u, 1)"), {"id": device_id, "u": user.id})
        s.commit()
        user_id = user.id
    try:
        assert send(device_id, 0, pm25=40, pm10=45, pm25_rise=0)["decision"] == "Leave"   # pm25 > 35 and sensitive
        assert send(device_id, 1, pm25=30, pm10=35, co2=1200)["decision"] == "Careful"   # stuffy, pm25 not above 35
    finally:
        with Session(get_engine()) as s:
            s.execute(text("DELETE FROM users WHERE id = :id"), {"id": user_id})
            s.commit()


def test_replaying_a_scenario_gives_the_expected_events(device_id):
    """vape_cafe: two smoke bursts, so two Leave events, and every burst is followed by a Stay."""
    for i, props in enumerate(generator.summaries(load_scenario("vape_cafe"), seed=1)):
        client.post("/ingest/iotda", json=push(device_id, generator.report(props, (T0 + timedelta(minutes=i)).strftime("%Y%m%dT%H%M%SZ"))))
    events = events_of(device_id)
    assert [e.decision for e in events] == ["Stay", "Leave", "Stay", "Leave", "Stay"]
    assert all(e.ended_at == nxt.ts for e, nxt in zip(events, events[1:])) and events[-1].ended_at is None
    assert {e.decision for e in events} <= {"Stay", "Careful", "Leave"}
    assert live_state(device_id)["decision"] == "Stay"
