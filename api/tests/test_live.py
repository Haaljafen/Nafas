"""The live link page (#24): what a contact sees, with no sign-in."""
import time
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from api.app import alerts, escalation
from api.app.db import Device, LiveLink, get_engine
from api.app.main import app
from api.app.times import utcnow

client = TestClient(app)  # never signed in: contacts have no account


def token_of(url):
    return url.rsplit("/", 1)[1]


@pytest.fixture
def escalated(world):
    """A Leave nobody answered; the link Fatima got."""
    r = world.report("leave")
    with Session(get_engine()) as s:
        escalation.process_due(s, now=time.time() + escalation.GRACE_SECONDS + 1)
    (message,) = [m.message for m in alerts.outbox]
    token = message.split("/live/")[1].split()[0]
    return world, r, token


def test_the_page_shows_leave_the_reason_and_that_they_have_not_answered(escalated):
    world, r, token = escalated
    page = client.get(f"/live/{token}")
    assert page.status_code == 200 and page.headers["content-type"].startswith("text/html")
    assert "Leave" in page.text and "Fine particles" in page.text
    assert "Salon" in page.text and "has not responded yet" in page.text
    assert "Simulated" in page.text                               # a simulated device is always labelled
    assert 'class="card leave"' in page.text
    assert page.headers["cache-control"] == "no-store"


def test_the_page_is_in_arabic_and_rtl_on_request(escalated):
    _, _, token = escalated
    page = client.get(f"/live/{token}?lang=ar")
    assert 'dir="rtl"' in page.text and "غادر" in page.text and "لم يردّ بعد" in page.text and "محاكاة" in page.text
    assert 'dir="rtl"' in client.get(f"/live/{token}", headers={"Accept-Language": "ar"}).text


def test_the_emergency_button_is_a_tap_to_call_link_and_nothing_dials_by_itself(escalated):
    _, _, token = escalated
    text = client.get(f"/live/{token}").text
    assert text.count('href="tel:999"') == 1
    script = text.split("<script>")[1].split("</script>")[0]
    assert "tel:" not in script and "999" not in script and "location.href" not in script and "window.open" not in script


def test_after_im_ok_the_page_says_so_and_goes_calm(escalated):
    world, r, token = escalated
    before = client.get(f"/live/{token}/state").json()
    assert before["ok"] is False
    assert client.post(f"/events/{r['event_id']}/ok", headers=world.headers).status_code == 200
    after = client.get(f"/live/{token}/state").json()
    assert after["ok"] is True and after["ok_at"] and after["version"] != before["version"]
    page = client.get(f"/live/{token}").text
    assert "pressed “I’m OK”" in page and 'class="card stay"' in page and "has not responded" not in page


def test_the_page_follows_the_air(escalated):
    world, _, token = escalated
    world.report("stay")
    state = client.get(f"/live/{token}/state").json()
    assert state["decision"] == "Stay" and state["type"] == "clean"
    assert 'class="card stay"' in client.get(f"/live/{token}").text


def test_state_json_has_what_the_page_needs(escalated):
    _, _, token = escalated
    state = client.get(f"/live/{token}/state").json()
    assert set(state) == {"kind", "device", "simulated", "decision", "type", "reason_code", "updated_at",
                          "ok", "ok_at", "sos_at", "expires_at", "version"}
    assert state["kind"] == "escalation" and state["device"] == {"name": "Salon"} and state["simulated"] is True
    assert state["decision"] == "Leave" and state["type"] == "smoke" and state["reason_code"] in ("pm_high", "pm_rising")
    assert state["decision"] in ("Stay", "Careful", "Leave")
    assert client.get(f"/live/{token}/state").headers["cache-control"] == "no-store"


def test_an_sos_link_says_sos_sent_and_has_no_waiting_line(world):
    world.report("stay")
    url = client.post("/sos", json={"device_id": world.device_id}, headers=world.headers).json()["live_url"]
    text = client.get(f"/live/{token_of(url)}").text
    assert "sent an SOS at" in text and "has not responded" not in text
    state = client.get(f"/live/{token_of(url)}/state").json()
    assert state["kind"] == "sos" and state["sos_at"] and state["decision"] == "Stay"


def test_a_link_with_no_reading_yet_still_loads(world):
    url = client.post("/sos", json={"device_id": world.device_id}, headers=world.headers).json()["live_url"]
    page = client.get(f"/live/{token_of(url)}")
    assert page.status_code == 200 and "No recent reading yet." in page.text


def test_unknown_token_is_a_404_page_and_a_404_json(world):
    assert client.get("/live/not-a-real-token").status_code == 404
    assert "not valid" in client.get("/live/not-a-real-token").text
    assert client.get("/live/not-a-real-token/state").status_code == 404


def test_the_link_expires_after_24_hours(escalated):
    _, _, token = escalated
    with Session(get_engine()) as s:
        link = s.scalar(select(LiveLink).where(LiveLink.token == token))
        assert timedelta(hours=23, minutes=59) < link.expires_at - utcnow() <= timedelta(hours=24)
        s.execute(update(LiveLink).where(LiveLink.token == token).values(expires_at=utcnow() - timedelta(seconds=1)))
        s.commit()
    page = client.get(f"/live/{token}")
    assert page.status_code == 410 and "expired" in page.text
    assert client.get(f"/live/{token}/state").status_code == 410


def test_a_device_name_cannot_inject_html(escalated):
    world, _, token = escalated
    with Session(get_engine()) as s:
        s.get(Device, world.device_id).name = '<script>alert(1)</script>'
        s.commit()
    text = client.get(f"/live/{token}").text
    assert "<script>alert(1)</script>" not in text and "&lt;script&gt;alert(1)" in text
