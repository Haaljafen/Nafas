"""An SOS pressed on the device (a report with event "sos") goes through the same path as the app's POST /sos."""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app import alerts, escalation
from api.app.db import Alert, Contact, Device, LiveLink, Reading, get_engine
from api.app.main import app

client = TestClient(app)


def sos_rows(device_id):
    with Session(get_engine()) as s:
        return s.scalars(select(Alert).where(Alert.device_id == device_id, Alert.level == "sos").order_by(Alert.id)).all()


def test_a_device_sos_tells_only_the_opted_in_contact(world):
    answer = world.report("stay", event="sos")
    assert answer["status"] == "ok" and answer["sos"]["sent"] is True
    assert answer["sos"]["contact_ids"] == [f"ct-{world.fatima_id}"] and answer["sos"]["id"].startswith("sos-")
    assert [(m.asked_channel, m.to) for m in alerts.outbox] == [("sms", world.FATIMA)]   # Noor is pending
    text = alerts.outbox[0].message
    assert "Nafas SOS: Salon sent an SOS" in text and "[Simulated]" in text and "/live/" in text and "/contacts/optin?token=" in text
    (row,) = sos_rows(world.device_id)
    assert (row.contact_id, row.level, row.status) == (world.fatima_id, "sos", "sent")


def test_the_reading_is_stored_with_event_sos_and_the_decision_is_unchanged(world):
    answer = world.report("stay", event="sos")
    assert answer["decision"] == "Stay"
    with Session(get_engine()) as s:
        assert s.scalars(select(Reading.event).where(Reading.device_id == world.device_id)).all() == ["sos"]


def test_it_is_the_same_text_and_the_same_live_link_kind_as_the_apps_button(world):
    world.report("stay", event="sos")
    device_text = alerts.outbox[-1].message
    assert client.post("/sos", json={"device_id": world.device_id}, headers=world.headers).status_code == 200
    app_text = alerts.outbox[-1].message
    scrub = lambda t: t.replace(t.split("/live/")[1].split()[0], "TOKEN")
    assert scrub(device_text) == scrub(app_text)
    with Session(get_engine()) as s:
        assert [l.kind for l in s.scalars(select(LiveLink).where(LiveLink.device_id == world.device_id))] == ["sos", "sos"]


def test_the_live_link_in_the_text_opens(world):
    world.report("leave", event="sos")
    token = alerts.outbox[0].message.split("/live/")[1].split()[0]
    page = client.get(f"/live/{token}")
    assert page.status_code == 200 and "sent an SOS at" in page.text and "Leave" in page.text


def test_a_repeated_sos_report_is_one_sos(world):
    first = world.report("stay", event="sos")
    second = world.report("stay", event="sos")
    assert first["sos"]["sent"] is True and second["sos"] == {"sent": False, "reason": "duplicate"}
    assert len(alerts.outbox) == 1


def test_a_report_without_sos_sends_nothing_and_has_no_sos_key(world):
    answer = world.report("leave", event="none")
    assert "sos" not in answer and not alerts.outbox


def test_with_no_confirmed_contact_ingest_still_succeeds_and_says_why(world):
    with Session(get_engine()) as s:
        s.get(Contact, world.fatima_id).opted_in = False
        s.commit()
    answer = world.report("stay", event="sos")
    assert answer["status"] == "ok" and answer["sos"] == {"sent": False, "reason": "no-contacts"}
    assert not alerts.outbox and not sos_rows(world.device_id)


def test_a_device_with_no_owner_tells_nobody(world):
    with Session(get_engine()) as s:
        s.get(Device, world.device_id).user_id = None
        s.commit()
    assert world.report("stay", event="sos")["sos"] == {"sent": False, "reason": "no-owner"}
    assert not alerts.outbox


def test_an_sos_in_an_old_report_is_not_sent(world):
    answer = world.report("stay", event="sos", when=datetime.now(timezone.utc) - timedelta(minutes=30))
    assert answer["sos"] == {"sent": False, "reason": "old-report"} and not alerts.outbox


def test_a_failed_delivery_is_reported_but_the_reading_is_kept(world, monkeypatch):
    monkeypatch.setattr(alerts, "send_alert", lambda *a: (_ for _ in ()).throw(alerts.AlertError("down")))
    answer = world.report("stay", event="sos")
    assert answer["status"] == "ok" and answer["sos"] == {"sent": False, "reason": "delivery-failed"}
    with Session(get_engine()) as s:
        assert s.scalars(select(Reading.id).where(Reading.device_id == world.device_id)).first() is not None
    assert {r.status for r in sos_rows(world.device_id)} == {"failed"}


def test_an_unexpected_error_in_the_sos_never_fails_the_ingest(world, monkeypatch):
    monkeypatch.setattr(escalation, "send_sos", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("boom")))
    answer = world.report("stay", event="sos")
    assert answer["status"] == "ok" and answer["sos"] == {"sent": False, "reason": "error"}


def test_a_contact_saved_with_an_emergency_number_is_never_messaged(world):
    with Session(get_engine()) as s:
        s.add(Contact(user_id=world.user_id, name="Bad", phone="999", opted_in=True, optin_token="x" * 32))
        s.commit()
    answer = world.report("stay", event="sos")
    assert answer["sos"]["contact_ids"] == [f"ct-{world.fatima_id}"]
    assert [m.to for m in alerts.outbox] == [world.FATIMA]


def test_the_simulators_sos_flag_triggers_it_once(world):
    sent = world.simulate([("clean", 3)], sos=True)
    assert [r.get("sos", {}).get("sent") for r in sent] == [True, None, None]
    assert [m.to for m in alerts.outbox] == [world.FATIMA]
