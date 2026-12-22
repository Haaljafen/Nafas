"""Every alert text ends with the contact's own link to stop alerts (opt-out, #23); following it works."""
import re

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from api.app import alerts, escalation, texts
from api.app.db import Contact, get_engine
from api.app.main import app

client = TestClient(app)
FATIMA_TOKEN = "t" * 32


def process():
    import time
    with Session(get_engine()) as s:
        return escalation.process_due(s, now=time.time() + escalation.GRACE_SECONDS + 1)


def stop_links(message):
    return re.findall(r"/contacts/optin\?token=(\w+)", message)


def test_the_escalation_text_ends_with_the_contacts_own_stop_link_in_both_languages(world):
    world.report("leave")
    process()
    (sent,) = alerts.outbox
    assert stop_links(sent.message) == [FATIMA_TOKEN, FATIMA_TOKEN]            # the English line and the Arabic line
    assert "To stop these alerts:" in sent.message and "لإيقاف هذه التنبيهات" in sent.message
    last_two = sent.message.splitlines()[-2:]
    assert last_two[0].startswith("To stop these alerts:") and last_two[1].startswith("لإيقاف هذه التنبيهات")


def test_the_cleared_text_has_it_too(world):
    world.report("leave")
    world.report("stay")
    process()
    (sent,) = alerts.outbox
    assert "since cleared" in sent.message and stop_links(sent.message) == [FATIMA_TOKEN] * 2


def test_the_sos_text_has_it_too(world):
    assert client.post("/sos", json={"device_id": world.device_id}, headers=world.headers).status_code == 200
    (sent,) = alerts.outbox
    assert "Nafas SOS" in sent.message and stop_links(sent.message) == [FATIMA_TOKEN] * 2


def test_each_contact_gets_their_own_link_not_someone_elses(world):
    with Session(get_engine()) as s:
        s.get(Contact, world.noor_id).opted_in = True
        s.commit()
    world.report("leave")
    process()
    tokens = {m.to: set(stop_links(m.message)) for m in alerts.outbox}
    assert tokens[world.FATIMA] == {FATIMA_TOKEN} and tokens[world.NOOR] == {"u" * 32} == tokens["noor@example.com"]


def test_a_contact_with_no_token_gets_the_text_without_a_stop_line(world):
    with Session(get_engine()) as s:
        s.get(Contact, world.fatima_id).optin_token = None
        s.commit()
    world.report("leave")
    process()
    (sent,) = alerts.outbox
    assert "To stop" not in sent.message and "/contacts/optin" not in sent.message and "/live/" in sent.message


def test_following_the_link_from_the_text_stops_the_next_alert(world):
    world.report("leave")
    process()
    token = stop_links(alerts.outbox[0].message)[0]
    page = client.get(f"/contacts/optin?token={token}")
    assert page.status_code == 200 and 'data-action="optout"' in page.text and "Stop alerts" in page.text
    assert client.post("/contacts/optout", json={"token": token}).json() == {"status": "stopped"}
    alerts.outbox.clear()
    assert client.post("/sos", json={"device_id": world.device_id}, headers=world.headers).status_code == 409
    world.report("stay")
    world.report("leave")                                                       # a new Leave event
    process()
    assert not alerts.outbox


def test_the_text_helpers_leave_the_old_signature_working():
    assert texts.stop_text(None) == "" and texts.stop_text("https://x/y").count("https://x/y") == 2
    assert "To stop" not in texts.sos_text("Salon", "https://x/live/a", False)
