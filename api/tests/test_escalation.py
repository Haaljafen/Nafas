"""The 2-minute "I'm OK" countdown (#21): who is told, who is not, and that nothing ever reaches 999."""
import json
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app import alerts, escalation
from api.app.db import Alert, Contact, Event, LiveLink, get_engine
from api.app.main import app

client = TestClient(app)
EXAMPLES = Path(__file__).parents[2] / "contract" / "api-examples"


def process(after=escalation.GRACE_SECONDS + 1):
    """Runs the worker's pass as if `after` seconds had gone by."""
    with Session(get_engine()) as s:
        return escalation.process_due(s, now=time.time() + after)


def mine(results, event_number):
    return [what for number, what in results if number == event_number]


def event_row(event_number):
    with Session(get_engine()) as s:
        return s.get(Event, event_number)


def ok(world, event_id, headers=None):
    return client.post(f"/events/{event_id}/ok", headers=world.headers if headers is None else headers)


def alert_rows(device_id):
    with Session(get_engine()) as s:
        return s.scalars(select(Alert).where(Alert.device_id == device_id).order_by(Alert.id)).all()


# --- the countdown starts ---

def test_a_new_leave_starts_a_two_minute_countdown(world):
    before = time.time()
    r = world.report("leave")
    assert r["decision"] == "Leave"
    deadline = escalation.pending()[world.event_number(r)]
    assert before + 119 <= deadline <= time.time() + 121


def test_stay_starts_nothing(world):
    r = world.report("stay")
    assert r["decision"] == "Stay" and r["event_id"] is None
    assert not [e for e in escalation.pending() if event_row(e) and event_row(e).device_id == world.device_id]


def test_a_report_of_the_same_leave_does_not_restart_the_countdown(world):
    first = world.report("leave")
    number = world.event_number(first)
    deadline = escalation.pending()[number]
    time.sleep(0.01)
    assert world.event_number(world.report("leave")) == number
    assert escalation.pending()[number] == deadline


def test_a_replayed_old_report_starts_nothing(world):
    r = world.report("leave", when=datetime.now(timezone.utc) - timedelta(minutes=30))
    assert r["decision"] == "Leave"
    assert world.event_number(r) not in escalation.pending()


def test_a_countdown_that_is_not_due_yet_sends_nothing(world):
    number = world.event_number(world.report("leave"))
    assert mine(process(after=60), number) == []
    assert number in escalation.pending() and not alerts.outbox


# --- no "I'm OK": the contacts are told ---

def test_without_im_ok_only_the_opted_in_contact_is_told_once(world):
    r = world.report("leave")
    number = world.event_number(r)
    assert mine(process(), number) == ["notified"]

    recipients = [(m.asked_channel, m.to) for m in alerts.outbox]
    assert recipients == [("sms", world.FATIMA)]          # Noor is pending: no text, no email
    assert all(m.to != world.NOOR and m.to != "noor@example.com" for m in alerts.outbox)

    text = alerts.outbox[0].message
    assert "[Simulated]" in text and "[محاكاة]" in text    # simulated data is always labelled
    assert "Salon" in text and "/live/" in text and "dust" not in text.lower()
    assert "Fine particles" in text and "الجسيمات الدقيقة" in text
    assert event_row(number).contacts_notified is True
    assert number not in escalation.pending()

    assert mine(process(after=600), number) == []           # once only
    assert len(alerts.outbox) == 1


def test_the_alert_rows_and_the_live_link_are_recorded(world):
    number = world.event_number(world.report("leave"))
    process()
    (row,) = alert_rows(world.device_id)
    assert (row.contact_id, row.event_id, row.level, row.channel, row.target, row.status) == \
           (world.fatima_id, number, "2", "console", world.FATIMA, "sent")
    with Session(get_engine()) as s:
        link = s.get(LiveLink, row.live_link_id)
        assert (link.kind, link.event_id, link.device_id) == ("escalation", number, world.device_id)
        assert timedelta(hours=23, minutes=59) < link.expires_at - link.created_at <= timedelta(hours=24)
        assert link.token in alerts.outbox[0].message


def test_a_contact_with_an_email_gets_it_too_after_opting_in(world):
    with Session(get_engine()) as s:
        s.get(Contact, world.noor_id).opted_in = True
        s.commit()
    number = world.event_number(world.report("leave"))
    process()
    assert sorted((m.asked_channel, m.to) for m in alerts.outbox) == \
           [("email", "noor@example.com"), ("sms", world.FATIMA), ("sms", world.NOOR)]
    assert len(alert_rows(world.device_id)) == 3
    assert event_row(number).contacts_notified


def test_one_contact_failing_does_not_stop_the_others(world, monkeypatch):
    with Session(get_engine()) as s:
        s.get(Contact, world.noor_id).opted_in = True
        s.commit()
    real = alerts.send_alert

    def flaky(channel, to, message):
        if to == world.FATIMA:
            raise alerts.AlertError("down")
        return real(channel, to, message)

    monkeypatch.setattr(alerts, "send_alert", flaky)
    number = world.event_number(world.report("leave"))
    assert mine(process(), number) == ["notified"]
    status = {r.target: r.status for r in alert_rows(world.device_id)}
    assert status[world.FATIMA] == "failed" and status[world.NOOR] == "sent"


def test_when_nobody_can_be_reached_the_event_stays_unnotified(world, monkeypatch):
    monkeypatch.setattr(alerts, "send_alert", lambda *a: (_ for _ in ()).throw(alerts.AlertError("down")))
    number = world.event_number(world.report("leave"))
    assert mine(process(), number) == ["delivery-failed"]
    assert event_row(number).contacts_notified is False


def test_with_no_opted_in_contacts_nobody_is_told(world):
    with Session(get_engine()) as s:
        s.get(Contact, world.fatima_id).opted_in = False
        s.commit()
    number = world.event_number(world.report("leave"))
    assert mine(process(), number) == ["no-contacts"]
    assert not alerts.outbox and not alert_rows(world.device_id)
    with Session(get_engine()) as s:
        assert s.scalars(select(LiveLink).where(LiveLink.device_id == world.device_id)).first() is None


def test_a_device_with_no_owner_tells_nobody(world):
    from api.app.db import Device
    with Session(get_engine()) as s:
        s.get(Device, world.device_id).user_id = None
        s.commit()
    number = world.event_number(world.report("leave"))
    assert mine(process(), number) == ["no-owner"] and not alerts.outbox


def test_if_the_air_has_cleared_by_the_deadline_the_contact_is_still_told_more_gently(world):
    number = world.event_number(world.report("leave"))
    assert world.report("stay")["decision"] == "Stay"
    assert mine(process(), number) == ["notified-cleared"]
    (sent,) = alerts.outbox
    assert sent.to == world.FATIMA
    assert "The air has since cleared, but they haven't confirmed they're OK." in sent.message
    assert "صفا الهواء منذ ذلك الحين" in sent.message
    assert "is unsafe" not in sent.message and "have not answered" not in sent.message
    assert "/live/" in sent.message and "[Simulated]" in sent.message
    assert event_row(number).contacts_notified is True


def test_a_cleared_alert_still_goes_only_to_opted_in_contacts_and_once(world):
    number = world.event_number(world.report("leave"))
    world.report("stay")
    process()
    assert [m.to for m in alerts.outbox] == [world.FATIMA]
    assert mine(process(after=600), number) == [] and len(alerts.outbox) == 1


def test_the_normal_wording_is_used_while_the_air_is_still_bad(world):
    world.report("leave")
    process()
    assert "is unsafe" in alerts.outbox[0].message and "since cleared" not in alerts.outbox[0].message


def test_im_ok_before_the_air_clears_still_means_nobody_is_told(world):
    r = world.report("leave")
    ok(world, r["event_id"])
    world.report("stay")
    assert mine(process(), world.event_number(r)) == [] and not alerts.outbox


# --- "I'm OK" ---

def test_im_ok_sends_nothing_to_anyone(world):
    r = world.report("leave")
    number = world.event_number(r)
    response = ok(world, r["event_id"])
    assert response.status_code == 200
    expected = json.loads((EXAMPLES / "event-ok.json").read_text())
    assert set(response.json()) == set(expected)
    assert response.json()["event_id"] == r["event_id"] and response.json()["contacts_notified"] is False
    assert response.json()["acknowledged_at"].endswith("+03:00")

    assert number not in escalation.pending()
    assert mine(process(after=600), number) == []
    assert not alerts.outbox                     # nothing sent, now or at the deadline
    assert not alert_rows(world.device_id)
    assert event_row(number).acknowledged_at is not None


def test_im_ok_twice_keeps_the_first_time(world):
    r = world.report("leave")
    first = ok(world, r["event_id"]).json()["acknowledged_at"]
    time.sleep(1.1)
    assert ok(world, r["event_id"]).json()["acknowledged_at"] == first


def test_im_ok_after_the_contacts_were_told_says_so_and_sends_nothing_more(world):
    r = world.report("leave")
    process()
    sent = len(alerts.outbox)
    assert ok(world, r["event_id"]).json()["contacts_notified"] is True
    assert len(alerts.outbox) == sent


def test_im_ok_needs_sign_in_and_the_owner(world, me):
    r = world.report("leave")
    assert ok(world, r["event_id"], headers={}).status_code == 401
    from api.app.auth import make_token
    from api.app.db import User
    with Session(get_engine()) as s:
        stranger = User(email=f"stranger-{world.device_id}@example.com", password_hash="x")
        s.add(stranger)
        s.commit()
        stranger_id = stranger.id
    try:
        headers = {"Authorization": f"Bearer {make_token(stranger_id)}"}
        assert ok(world, r["event_id"], headers=headers).status_code == 404
        assert world.event_number(r) in escalation.pending()      # a stranger cannot stop it
    finally:
        with Session(get_engine()) as s:
            s.delete(s.get(User, stranger_id))
            s.commit()


@pytest.mark.parametrize("event_id", ["evt-999999999", "nonsense", "evt-"])
def test_im_ok_for_an_unknown_event_is_404(world, event_id):
    assert ok(world, event_id).status_code == 404


# --- recovery after a restart or a Redis loss ---

def test_recovery_puts_a_recent_unanswered_leave_back_on_the_countdown(world):
    number = world.event_number(world.report("leave"))
    escalation.cancel(number)                                    # Redis lost it
    with Session(get_engine()) as s:
        assert escalation.recover(s) >= 1
    assert number in escalation.pending()
    assert mine(process(), number) == ["notified"]


def test_recovery_skips_answered_and_old_events(world):
    r = world.report("leave")
    number = world.event_number(r)
    ok(world, r["event_id"])
    with Session(get_engine()) as s:
        escalation.recover(s)
    assert number not in escalation.pending()


# --- nothing ever calls 999 ---

def test_a_contact_saved_with_999_is_never_messaged_and_the_others_still_are(world):
    with Session(get_engine()) as s:
        s.add(Contact(user_id=world.user_id, name="Bad", phone="999", opted_in=True, optin_token="v" * 32))
        s.commit()
    number = world.event_number(world.report("leave"))
    assert mine(process(), number) == ["notified"]
    assert [m.to for m in alerts.outbox] == [world.FATIMA]
    assert not any(alerts.is_emergency_number(m.to) for m in alerts.outbox)
    assert {r.target: r.status for r in alert_rows(world.device_id)}["999"] == "failed"


def test_every_recipient_in_a_whole_day_of_alerts_is_an_opted_in_contact(world):
    for _ in range(3):
        world.report("leave")
        process()
        world.report("stay")
    for m in alerts.outbox:
        assert m.to in {world.FATIMA}
        assert not alerts.is_emergency_number(m.to)


def test_the_code_has_no_way_to_dial_only_the_live_page_offers_a_tap_to_call_link():
    root = Path(__file__).parents[1] / "app"
    holders = {str(p.relative_to(root)) for p in root.rglob("*.py") if "tel:" in p.read_text()}
    assert holders == {"routes/live.py"}
    sources = "\n".join(p.read_text() for p in root.rglob("*.py"))
    for forbidden in ("twilio", "make_call", "dial(", "calls.create", "voice"):
        assert forbidden not in sources.lower()


# --- the background worker (what runs in the API process) ---

def test_the_worker_started_with_the_app_tells_the_contact_when_the_countdown_runs_out(world):
    number = world.event_number(world.report("leave"))
    escalation.cancel(number)
    escalation.schedule(number, now=time.time() - escalation.GRACE_SECONDS - 5)   # already past its deadline
    with TestClient(app):                                                           # runs the app's lifespan
        deadline = time.time() + 5
        while time.time() < deadline and not alerts.outbox:
            time.sleep(0.1)
    assert [m.to for m in alerts.outbox] == [world.FATIMA]
    assert event_row(number).contacts_notified is True


# --- the 5-minute rule, and the simulator's --fast mode ---

@pytest.mark.parametrize("minutes_old,starts", [(0, True), (4, True), (6, False), (60, False)])
def test_only_reports_up_to_five_minutes_old_start_a_countdown(world, minutes_old, starts):
    r = world.report("leave", when=datetime.now(timezone.utc) - timedelta(minutes=minutes_old))
    assert (world.event_number(r) in escalation.pending()) is starts


class IngestClient:
    """Stands in for the MQTT client: what the local bridge does, a report in IoTDA's push format to /ingest/iotda."""

    def __init__(self, device_id):
        self.device_id, self.sent = device_id, []

    def publish(self, topic, payload, qos=0):
        push = {"resource": "device.property", "event": "report",
                "notify_data": {"header": {"device_id": self.device_id, "product_id": "test"}, "body": json.loads(payload)}}
        response = client.post("/ingest/iotda", json=push)
        assert response.status_code == 200, response.text
        self.sent.append(response.json())


def run_fast(world, phases):
    """python -m simulator.virtual_device --fast: one report per second (no real waiting here), each stamped a minute
    after the one before on the device's clock, so every report after the first is dated in the future."""
    from simulator import virtual_device as vd
    waits, device = [], IngestClient(world.device_id)
    vd.run(device, world.device_id, phases, interval=1, sleep=waits.append, seed=1)
    assert set(waits) == {1}
    return device.sent


def test_fast_simulator_reports_still_start_the_countdown(world):
    sent = run_fast(world, [("clean", 2), ("smoke", 4)])
    leave = [r for r in sent if r["decision"] == "Leave"]
    assert leave, [r["decision"] for r in sent]
    number = world.event_number(leave[0])
    assert number in escalation.pending()
    assert escalation.pending()[number] - time.time() == pytest.approx(escalation.GRACE_SECONDS, abs=5)   # server clock, not the device's
    assert mine(process(), number) == ["notified"]
    assert [m.to for m in alerts.outbox] == [world.FATIMA] and "is unsafe" in alerts.outbox[0].message


def test_a_fast_run_that_clears_before_the_deadline_still_ends_with_the_softer_alert(world):
    sent = run_fast(world, [("smoke", 3), ("clean", 3)])
    assert sent[-1]["decision"] == "Stay"
    number = world.event_number(next(r for r in sent if r["decision"] == "Leave"))
    assert mine(process(), number) == ["notified-cleared"]
    assert "since cleared" in alerts.outbox[0].message


def test_a_fast_run_starts_one_countdown_per_leave_event_not_per_report(world):
    sent = run_fast(world, [("smoke", 4)])
    numbers = {world.event_number(r) for r in sent if r["decision"] == "Leave"}
    assert len(numbers) == 1 and numbers <= set(escalation.pending())


# --- opting out while a countdown is running ---

def test_a_contact_who_opts_out_before_the_deadline_is_not_told(world):
    number = world.event_number(world.report("leave"))
    assert client.post("/contacts/optout", json={"token": "t" * 32}).status_code == 200     # Fatima's own link
    assert mine(process(), number) == ["no-contacts"]
    assert not alerts.outbox and not alert_rows(world.device_id)


def test_a_contact_who_opts_out_is_not_sent_the_sos(world):
    client.post("/contacts/optout", json={"token": "t" * 32})
    assert client.post("/sos", json={"device_id": world.device_id}, headers=world.headers).status_code == 409
    assert not alerts.outbox
