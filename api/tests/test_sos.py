"""POST /sos (#21): contacts who opted in get the live link at once; nobody else does; 999 is never contacted."""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app import alerts, escalation
from api.app.db import Alert, Contact, LiveLink, get_engine
from api.app.main import app

client = TestClient(app)
EXAMPLES = Path(__file__).parents[2] / "contract" / "api-examples"


def sos(world, device_id=None, headers=None):
    return client.post("/sos", json={"device_id": device_id or world.device_id},
                       headers=world.headers if headers is None else headers)


def test_sos_has_the_shape_of_the_example_and_tells_only_the_opted_in_contact(world):
    response = sos(world)
    assert response.status_code == 200
    body = response.json()
    expected = json.loads((EXAMPLES / "sos.json").read_text())
    assert set(body) == set(expected)
    assert body["device_id"] == world.device_id
    assert body["contact_ids"] == [f"ct-{world.fatima_id}"]        # Noor is pending
    assert body["sent_at"].endswith("+03:00") and body["id"].startswith("sos-")

    assert [(m.asked_channel, m.to) for m in alerts.outbox] == [("sms", world.FATIMA)]
    text = alerts.outbox[0].message
    assert body["live_url"] in text and "SOS" in text and "نداء استغاثة" in text
    assert "[Simulated]" in text                                    # the device is simulated


def test_the_rows_of_one_sos_share_one_live_link(world):
    with Session(get_engine()) as s:
        s.get(Contact, world.noor_id).opted_in = True
        s.commit()
    body = sos(world).json()
    with Session(get_engine()) as s:
        rows = s.scalars(select(Alert).where(Alert.device_id == world.device_id)).all()
        link_ids = {r.live_link_id for r in rows}
        assert len(rows) == 3 and all(r.level == "sos" and r.status == "sent" for r in rows)
        (link_id,) = link_ids
        link = s.get(LiveLink, link_id)
        assert body["id"] == f"sos-{link.id}" and link.kind == "sos" and link.event_id is None
        assert body["live_url"].endswith(f"/live/{link.token}")
    assert sorted(body["contact_ids"]) == sorted([f"ct-{world.fatima_id}", f"ct-{world.noor_id}"])


def test_two_sos_get_two_links(world):
    a, b = sos(world).json(), sos(world).json()
    assert a["id"] != b["id"] and a["live_url"] != b["live_url"]


def test_with_no_opted_in_contact_nothing_is_sent_and_the_app_is_told(world):
    with Session(get_engine()) as s:
        s.get(Contact, world.fatima_id).opted_in = False
        s.commit()
    assert sos(world).status_code == 409
    assert not alerts.outbox


def test_nobody_is_told_if_every_delivery_fails(world, monkeypatch):
    monkeypatch.setattr(alerts, "send_alert", lambda *a: (_ for _ in ()).throw(alerts.AlertError("down")))
    assert sos(world).status_code == 502


def test_a_contact_saved_with_999_is_never_messaged(world):
    with Session(get_engine()) as s:
        s.add(Contact(user_id=world.user_id, name="Bad", phone="112", opted_in=True, optin_token="w" * 32))
        s.commit()
    body = sos(world).json()
    assert body["contact_ids"] == [f"ct-{world.fatima_id}"]
    assert [m.to for m in alerts.outbox] == [world.FATIMA]


def test_sos_needs_sign_in_and_your_own_device(world):
    assert sos(world, headers={}).status_code == 401
    assert sos(world, device_id="nobody-owns-this").status_code == 404
    assert not alerts.outbox


@pytest.mark.parametrize("body", [{}, {"device_id": ""}])
def test_sos_needs_a_device(world, body):
    assert client.post("/sos", json=body, headers=world.headers).status_code == 422


def test_sos_does_not_touch_the_im_ok_countdown(world):
    number = world.event_number(world.report("leave"))
    sos(world)
    assert number in escalation.pending()
