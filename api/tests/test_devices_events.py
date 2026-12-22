"""#15: devices, state, one day of history, answers, event detail and feedback, compared with the examples."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from shapes import example, same_shape
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app import cache
from api.app.db import Device, Event, Label, get_engine
from api.app.main import app

client = TestClient(app)
NULLABLE = {"$.answer", "$.likely_source", "$.user_confirmed"}


def get(world, path, **kw):
    return client.get(path, headers=world.headers, **kw)


def post(world, path, body=None):
    return client.post(path, json=body, headers=world.headers)


# --- POST /devices, GET /devices/{id} (device.json) ---

def test_adding_a_new_device_has_the_shape_of_the_example(me):
    _, headers = me
    new_id = "pytest-add-" + uuid.uuid4().hex[:8]
    try:
        response = client.post("/devices", json={"device_id": new_id, "name": "Bedroom", "mode": "room"}, headers=headers)
        assert response.status_code == 201
        same_shape(response.json(), example("device"))
        assert response.json() == {"id": new_id, "name": "Bedroom", "mode": "room", "online": False, "simulated": False}
        assert client.get(f"/devices/{new_id}", headers=headers).json() == response.json()
    finally:
        with Session(get_engine()) as s:
            if (d := s.get(Device, new_id)):
                s.delete(d)
                s.commit()


def test_a_device_that_already_reported_is_claimed_and_keeps_its_simulated_flag(me, device_id):
    from conftest import World
    _, headers = me
    World(0, headers, device_id, 0, 0).report("stay")            # registers itself, no owner
    response = client.post("/devices", json={"device_id": device_id, "name": "Salon", "mode": "on_the_go"}, headers=headers)
    assert response.status_code == 201
    assert response.json() == {"id": device_id, "name": "Salon", "mode": "on_the_go", "online": True, "simulated": True}


def test_a_device_added_before_its_first_report_becomes_simulated_when_it_reports(me, device_id):
    from conftest import World
    _, headers = me
    client.post("/devices", json={"device_id": device_id, "name": "Salon", "mode": "room"}, headers=headers)
    assert client.get(f"/devices/{device_id}", headers=headers).json()["simulated"] is False
    World(0, headers, device_id, 0, 0).report("stay")
    assert client.get(f"/devices/{device_id}", headers=headers).json()["simulated"] is True


def test_a_device_of_someone_else_cannot_be_taken_or_read(world, account):
    email, password = account()
    other = client.post("/auth/register", json={"email": email, "password": password}).json()["access_token"]
    other_headers = {"Authorization": f"Bearer {other}"}
    world.report("stay")
    taken = client.post("/devices", json={"device_id": world.device_id, "name": "Mine now", "mode": "room"}, headers=other_headers)
    assert taken.status_code == 409
    for path in (f"/devices/{world.device_id}", f"/devices/{world.device_id}/state", f"/devices/{world.device_id}/history"):
        assert client.get(path, headers=other_headers).status_code == 404
    assert client.post(f"/devices/{world.device_id}/answers", json={"label": "dust"}, headers=other_headers).status_code == 404


@pytest.mark.parametrize("body", [
    {"device_id": "has space", "name": "x", "mode": "room"}, {"device_id": "", "name": "x", "mode": "room"},
    {"device_id": "ok-id", "name": " ", "mode": "room"}, {"device_id": "ok-id", "name": "x", "mode": "portable"},
    {"device_id": "ok-id", "mode": "room"}, {"device_id": "x" * 65, "name": "x", "mode": "room"},
])
def test_bad_devices_are_refused(me, body):
    assert client.post("/devices", json=body, headers=me[1]).status_code == 422


def test_the_online_flag_follows_the_last_report(world):
    world.report("stay")
    assert get(world, f"/devices/{world.device_id}").json()["online"] is True
    with Session(get_engine()) as s:
        s.get(Device, world.device_id).last_seen_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=10)
        s.commit()
    assert get(world, f"/devices/{world.device_id}").json()["online"] is False
    assert get(world, f"/devices/{world.device_id}/state").json()["device"]["online"] is False


# --- GET /devices/{id}/state (device-state*.json) ---

@pytest.mark.parametrize("kind,name,decision", [("leave", "device-state", "Leave"), ("stay", "device-state-stay", "Stay"),
                                                ("careful", "device-state-careful", "Careful")])
def test_state_has_the_shape_of_its_example(world, kind, name, decision):
    world.report(kind)
    response = get(world, f"/devices/{world.device_id}/state")
    assert response.status_code == 200
    same_shape(response.json(), example(name), nullable={"$.event_id", "$.likely_source"})
    body = response.json()
    assert body["decision"] == decision and body["device"] == {"id": world.device_id, "name": "Salon", "online": True}
    assert body["simulated"] is True and body["decision"] in ("Stay", "Careful", "Leave")


def test_state_shows_the_current_device_name_and_event(world):
    leave = world.report("leave")
    with Session(get_engine()) as s:
        s.get(Device, world.device_id).name = "Renamed"
        s.commit()
    body = get(world, f"/devices/{world.device_id}/state").json()
    assert body["device"]["name"] == "Renamed" and body["event_id"] == leave["event_id"]


def test_state_before_the_first_report_is_a_404(world):
    assert get(world, f"/devices/{world.device_id}/state").status_code == 404


def test_state_says_so_when_redis_is_down(world, monkeypatch):
    world.report("stay")
    monkeypatch.setattr(cache, "get_live_state", lambda _id: (_ for _ in ()).throw(ConnectionError("down")))
    assert get(world, f"/devices/{world.device_id}/state").status_code == 503


# --- GET /devices/{id}/history (history.json) ---

def test_history_has_the_shape_of_the_example(world):
    now = datetime.now(timezone.utc)
    world.report("stay", when=now - timedelta(minutes=30))
    world.report("leave", when=now - timedelta(minutes=20))
    world.report("stay", when=now - timedelta(minutes=10))
    day = (now + timedelta(hours=3)).date().isoformat()                                 # the device's local day (Bahrain)
    response = get(world, f"/devices/{world.device_id}/history", params={"date": day})
    assert response.status_code == 200
    body = response.json()
    same_shape(body, example("history"), nullable={"$.events.answer", "$.events.likely_source"})
    assert body["date"] == day and body["device"] == {"id": world.device_id, "name": "Salon"} and body["simulated"] is True
    assert [e["decision"] for e in body["events"]] == ["Stay", "Leave", "Stay"]     # oldest first
    assert body["summary"]["counts"] == {"Stay": 2, "Careful": 0, "Leave": 1}
    assert body["summary"]["most_of_day"] in ("Stay", "Careful", "Leave")


def test_history_defaults_to_today_and_an_empty_day_is_quiet(world):
    assert get(world, f"/devices/{world.device_id}/history").json()["date"] == (datetime.now(timezone.utc) + timedelta(hours=3)).date().isoformat()
    body = get(world, f"/devices/{world.device_id}/history", params={"date": "2020-01-01"}).json()
    assert body["events"] == [] and body["summary"] == {"most_of_day": "Stay", "counts": {"Stay": 0, "Careful": 0, "Leave": 0}}


def test_history_events_carry_the_latest_answer(world):
    leave = world.report("leave")
    post(world, f"/devices/{world.device_id}/answers", {"label": "dust", "note": "first guess"})
    post(world, f"/devices/{world.device_id}/answers", {"label": "smoke", "note": "bakhoor"})
    day = (datetime.now(timezone.utc) + timedelta(hours=3)).date().isoformat()
    (event,) = [e for e in get(world, f"/devices/{world.device_id}/history", params={"date": day}).json()["events"] if e["id"] == leave["event_id"]]
    assert event["answer"]["label"] == "smoke" and event["answer"]["note"] == "bakhoor" and event["answer"]["answered_at"].endswith("+03:00")


@pytest.mark.parametrize("date_", ["yesterday", "2026-13-01", "12/07/2026"])
def test_a_bad_date_is_refused(world, date_):
    assert get(world, f"/devices/{world.device_id}/history", params={"date": date_}).status_code == 422


# --- POST /devices/{id}/answers (answer.json) ---

def test_an_answer_has_the_shape_of_the_example_and_is_saved_as_a_label(world):
    leave = world.report("leave")
    response = post(world, f"/devices/{world.device_id}/answers", {"label": "smoke", "note": None})
    assert response.status_code == 201
    same_shape(response.json(), example("answer"), nullable={"$.note"})
    body = response.json()
    assert body["event_id"] == leave["event_id"] and body["device_id"] == world.device_id and body["label"] == "smoke"
    assert body["id"].startswith("ans-") and body["simulated"] is True and body["answered_at"].endswith("+03:00")
    with Session(get_engine()) as s:
        label = s.scalar(select(Label).where(Label.event_id == int(leave["event_id"].split("-")[1])))
        assert (label.user_answer, label.user_id) == ("smoke", world.user_id)


@pytest.mark.parametrize("label", ["dust", "smoke", "smell", "stuffy", "clean", "unsure"])
def test_every_answer_the_sheet_offers_is_accepted(world, label):
    world.report("stay")
    response = post(world, f"/devices/{world.device_id}/answers", {"label": label, "note": "x"})
    assert response.status_code == 201 and response.json()["label"] == label and response.json()["note"] == "x"


@pytest.mark.parametrize("body", [{"label": "nothing"}, {"label": "Dust"}, {}, {"label": "dust", "note": "x" * 256}, {"label": "dust", "extra": 1}])
def test_bad_answers_are_refused(world, body):
    world.report("stay")
    assert post(world, f"/devices/{world.device_id}/answers", body).status_code == 422


def test_an_answer_before_the_first_report_says_there_is_nothing_to_answer_about(world):
    assert post(world, f"/devices/{world.device_id}/answers", {"label": "dust"}).status_code == 409


# --- GET /events/{id} (event.json) ---

def test_event_detail_has_the_shape_of_the_example(world):
    leave = world.report("leave")
    post(world, f"/devices/{world.device_id}/answers", {"label": "smoke", "note": "Bakhoor"})
    response = get(world, f"/events/{leave['event_id']}")
    assert response.status_code == 200
    same_shape(response.json(), example("event"), nullable=NULLABLE)
    body = response.json()
    assert body["id"] == leave["event_id"] and body["decision"] == "Leave" and body["device"] == {"id": world.device_id, "name": "Salon"}
    assert body["readings"] == {"pm25": 48, "pm10": 60, "voc": 312, "nox": 5, "co2": 850}
    assert body["levels"] == {"pm25": "moderate", "voc": "high", "co2": "good"}
    assert body["rising"] == {"pm25": True, "voc": True, "co2": False}
    assert body["answer"]["label"] == "smoke" and body["user_confirmed"] is None and body["model_version"] == "rules"


def test_event_detail_matches_the_state_it_came_from(world):
    leave = world.report("leave")
    state = get(world, f"/devices/{world.device_id}/state").json()
    event = get(world, f"/events/{leave['event_id']}").json()
    for key in ("decision", "type", "confidence", "reason_code", "advice_code", "readings", "levels", "rising", "simulated"):
        assert event[key] == state[key], key


@pytest.mark.parametrize("event_id", ["evt-999999999", "nonsense", "usr-1"])
def test_unknown_events_are_404(world, event_id):
    assert get(world, f"/events/{event_id}").status_code == 404


# --- POST /events/{id}/feedback (feedback.json) ---

def test_feedback_yes_has_the_shape_of_the_example(world):
    leave = world.report("leave")
    response = post(world, f"/events/{leave['event_id']}/feedback", {"correct": True, "label": None})
    assert response.status_code == 200
    same_shape(response.json(), example("feedback"), nullable={"$.label"})
    assert response.json()["label"] is None and response.json()["event_id"] == leave["event_id"]
    assert get(world, f"/events/{leave['event_id']}").json()["user_confirmed"] is True


def test_feedback_no_saves_the_correction_as_a_training_label(world):
    leave = world.report("leave")
    body = post(world, f"/events/{leave['event_id']}/feedback", {"correct": False, "label": "dust"}).json()
    assert body["correct"] is False and body["label"] == "dust"
    assert get(world, f"/events/{leave['event_id']}").json()["user_confirmed"] is False
    with Session(get_engine()) as s:
        number = int(leave["event_id"].split("-")[1])
        assert s.get(Event, number).feedback_label == "dust"
        assert [l.user_answer for l in s.scalars(select(Label).where(Label.event_id == number))] == ["dust"]


def test_feedback_no_with_not_sure_is_kept_but_makes_no_training_label_class(world):
    leave = world.report("leave")
    assert post(world, f"/events/{leave['event_id']}/feedback", {"correct": False, "label": "unsure"}).json()["label"] == "unsure"
    with Session(get_engine()) as s:
        assert s.get(Event, int(leave["event_id"].split("-")[1])).feedback_label is None


def test_feedback_yes_ignores_a_label(world):
    leave = world.report("leave")
    assert post(world, f"/events/{leave['event_id']}/feedback", {"correct": True, "label": "dust"}).json()["label"] is None
    with Session(get_engine()) as s:
        assert s.scalars(select(Label).where(Label.event_id == int(leave["event_id"].split("-")[1]))).first() is None


@pytest.mark.parametrize("body", [{"correct": False}, {"correct": False, "label": "nothing"}, {"label": "dust"}, {"correct": "maybe"}])
def test_bad_feedback_is_refused(world, body):
    leave = world.report("leave")
    assert post(world, f"/events/{leave['event_id']}/feedback", body).status_code == 422


def test_feedback_belongs_to_the_owner_only(world, account):
    leave = world.report("leave")
    email, password = account()
    token = client.post("/auth/register", json={"email": email, "password": password}).json()["access_token"]
    assert client.post(f"/events/{leave['event_id']}/feedback", json={"correct": True}, headers={"Authorization": f"Bearer {token}"}).status_code == 404
    assert client.get(f"/events/{leave['event_id']}", headers={"Authorization": f"Bearer {token}"}).status_code == 404


# --- the other endpoints of the list still match their examples (sos, ok, contacts are in their own tests) ---

def test_ok_has_the_shape_of_the_example(world):
    leave = world.report("leave")
    same_shape(post(world, f"/events/{leave['event_id']}/ok").json(), example("event-ok"))


def test_sos_has_the_shape_of_the_example(world):
    same_shape(post(world, "/sos", {"device_id": world.device_id}).json(), example("sos"))
