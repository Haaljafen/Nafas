import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app import alerts
from api.app.db import Contact, get_engine
from api.app.main import app
from api.app.routes.contacts import opted_in_contacts

client = TestClient(app)
EXAMPLES = Path(__file__).parents[2] / "contract" / "api-examples"
NEW = {"name": "Mariam", "relation": "other", "relation_label": "Aunt", "phone": "+97330000004", "email": None}


@pytest.fixture(autouse=True)
def clean_outbox():
    alerts.outbox.clear()


def add(headers, **overrides):
    return client.post("/contacts", json={**NEW, **overrides}, headers=headers)


def token_of(contact_id):
    with Session(get_engine()) as s:
        return s.get(Contact, int(contact_id.split("-")[1])).optin_token


# --- sign-in ---

@pytest.mark.parametrize("method,path", [("get", "/contacts"), ("post", "/contacts"), ("post", "/contacts/ct-1/resend")])
def test_contacts_need_a_signed_in_user(method, path):
    assert getattr(client, method)(path).status_code == 401
    assert getattr(client, method)(path, headers={"Authorization": "Bearer nonsense"}).status_code == 401


# --- add ---

def test_new_contact_is_pending_and_has_the_shape_of_the_example(me):
    _, headers = me
    response = add(headers)
    assert response.status_code == 201
    expected = json.loads((EXAMPLES / "contact.json").read_text())
    body = response.json()
    assert set(body) == set(expected)
    assert body["id"].startswith("ct-") and body["status"] == "pending"
    assert (body["name"], body["relation"], body["relation_label"], body["phone"]) == ("Mariam", "other", "Aunt", "+97330000004")


def test_adding_sends_one_confirmation_text_in_both_languages_with_the_link(me):
    _, headers = me
    contact = add(headers).json()
    (sent,) = alerts.outbox
    assert (sent.asked_channel, sent.to) == ("sms", "+97330000004")
    assert f"/contacts/optin?token={token_of(contact['id'])}" in sent.message
    assert "Nafas" in sent.message and "نَفَس" in sent.message


def test_list_has_the_shape_of_the_example_and_only_my_contacts(me):
    _, headers = me
    add(headers)
    add(headers, name="Noor", relation="friend", relation_label=None, phone="+97330000003", email="noor@example.com")
    body = client.get("/contacts", headers=headers).json()
    expected = json.loads((EXAMPLES / "contacts.json").read_text())
    assert set(body) == {"contacts"} and set(body["contacts"][0]) == set(expected["contacts"][0])
    assert [c["name"] for c in body["contacts"]] == ["Mariam", "Noor"]


def test_relation_label_is_kept_only_for_other(me):
    _, headers = me
    assert add(headers, relation="friend", relation_label="Aunt").json()["relation_label"] is None


@pytest.mark.parametrize("overrides", [
    {"phone": "97330000004"}, {"phone": "0030000004"}, {"phone": "+999"}, {"phone": "999"}, {"phone": "+1"},
    {"name": "  "}, {"name": ""}, {"email": "not-an-email"}, {"relation": "boss"}, {"relation_label": "x" * 31},
])
def test_bad_contacts_are_refused_and_nothing_is_sent(me, overrides):
    _, headers = me
    assert add(headers, **overrides).status_code == 422
    assert not alerts.outbox
    assert client.get("/contacts", headers=headers).json() == {"contacts": []}


def test_the_same_number_twice_is_refused(me):
    _, headers = me
    assert add(headers).status_code == 201
    assert add(headers, name="Other name").status_code == 409
    assert len(alerts.outbox) == 1


def test_a_failed_text_still_adds_the_contact_as_pending(me, monkeypatch):
    _, headers = me
    monkeypatch.setattr(alerts, "send_alert", lambda *a: (_ for _ in ()).throw(alerts.AlertError("down")))
    response = add(headers)
    assert response.status_code == 201 and response.json()["status"] == "pending"


# --- opt-in ---

def test_opting_in_confirms_the_contact(me):
    _, headers = me
    contact = add(headers).json()
    token = token_of(contact["id"])
    assert client.post("/contacts/optin", json={"token": token}).json() == {"status": "confirmed"}
    (listed,) = client.get("/contacts", headers=headers).json()["contacts"]
    assert listed["status"] == "confirmed"
    with Session(get_engine()) as s:
        row = s.get(Contact, int(contact["id"].split("-")[1]))
        assert row.opted_in is True and row.optin_ts is not None


def test_opting_in_twice_changes_nothing(me):
    _, headers = me
    token = token_of(add(headers).json()["id"])
    first = client.post("/contacts/optin", json={"token": token})
    second = client.post("/contacts/optin", json={"token": token})
    assert first.status_code == second.status_code == 200


def test_a_wrong_token_does_not_confirm_anyone(me):
    _, headers = me
    add(headers)
    assert client.post("/contacts/optin", json={"token": "x" * 32}).status_code == 404
    assert client.get("/contacts", headers=headers).json()["contacts"][0]["status"] == "pending"


def test_opening_the_link_does_not_confirm_only_the_button_does(me):
    _, headers = me
    token = token_of(add(headers).json()["id"])
    page = client.get(f"/contacts/optin?token={token}")
    assert page.status_code == 200 and "agree" in page.text and 'data-action="optin"' in page.text
    assert client.get("/contacts", headers=headers).json()["contacts"][0]["status"] == "pending"


def test_optin_page_in_arabic_is_rtl(me):
    _, headers = me
    token = token_of(add(headers).json()["id"])
    page = client.get(f"/contacts/optin?token={token}&lang=ar")
    assert 'dir="rtl"' in page.text and "أوافق" in page.text
    assert client.get(f"/contacts/optin?token={token}", headers={"Accept-Language": "ar-BH,ar;q=0.9"}).text.count('dir="rtl"') == 1


def test_optin_page_with_a_bad_token_is_a_404_page():
    response = client.get("/contacts/optin?token=nope-nope-nope")
    assert response.status_code == 404 and "<html" in response.text


# --- resend ---

def test_resend_sends_a_new_link_and_the_old_one_stops_working(me):
    _, headers = me
    contact = add(headers).json()
    old = token_of(contact["id"])
    alerts.outbox.clear()
    response = client.post(f"/contacts/{contact['id']}/resend", headers=headers)
    assert response.status_code == 200 and response.json()["status"] == "pending"
    (sent,) = alerts.outbox
    new = token_of(contact["id"])
    assert new != old and new in sent.message
    assert client.post("/contacts/optin", json={"token": old}).status_code == 404


def test_resend_to_a_confirmed_contact_sends_nothing(me):
    _, headers = me
    contact = add(headers).json()
    client.post("/contacts/optin", json={"token": token_of(contact["id"])})
    alerts.outbox.clear()
    assert client.post(f"/contacts/{contact['id']}/resend", headers=headers).json()["status"] == "confirmed"
    assert not alerts.outbox


def test_a_failed_resend_says_so(me, monkeypatch):
    _, headers = me
    contact = add(headers).json()
    monkeypatch.setattr(alerts, "send_alert", lambda *a: (_ for _ in ()).throw(alerts.AlertError("down")))
    assert client.post(f"/contacts/{contact['id']}/resend", headers=headers).status_code == 502


def test_nobody_can_resend_or_see_someone_elses_contact(me):
    _, headers = me
    contact = add(headers).json()
    assert client.post("/contacts/ct-999999999/resend", headers=headers).status_code == 404
    assert client.post("/contacts/nonsense/resend", headers=headers).status_code == 404
    # a second user
    from api.app.auth import make_token
    from api.app.db import User
    with Session(get_engine()) as s:
        other = User(email=me[0].__str__() + "-other@example.com", password_hash="x")
        s.add(other)
        s.commit()
        other_id = other.id
    try:
        other_headers = {"Authorization": f"Bearer {make_token(other_id)}"}
        assert client.post(f"/contacts/{contact['id']}/resend", headers=other_headers).status_code == 404
        assert client.get("/contacts", headers=other_headers).json() == {"contacts": []}
    finally:
        with Session(get_engine()) as s:
            s.delete(s.get(User, other_id))
            s.commit()


# --- who may be alerted ---

def test_only_opted_in_contacts_are_returned_for_alerts(me):
    user_id, headers = me
    a = add(headers).json()
    add(headers, name="Noor", relation="friend", relation_label=None, phone="+97330000003")
    client.post("/contacts/optin", json={"token": token_of(a["id"])})
    with Session(get_engine()) as s:
        assert [c.name for c in opted_in_contacts(s, user_id)] == ["Mariam"]


# --- the response shapes of the examples (#23 "Done when") ---

def same_shape(actual, example):
    """Same keys; where the example has a value its type matches; where it has null we accept null or text."""
    assert set(actual) == set(example)
    for key, value in example.items():
        assert (actual[key] is None or isinstance(actual[key], str)) if value is None else type(actual[key]) is type(value), key


def test_every_contact_response_has_the_shape_of_the_examples(me):
    _, headers = me
    example = json.loads((EXAMPLES / "contact.json").read_text())
    listed = json.loads((EXAMPLES / "contacts.json").read_text())["contacts"]
    created = add(headers).json()
    same_shape(created, example)
    same_shape(client.post(f"/contacts/{created['id']}/resend", headers=headers).json(), example)
    (one,) = client.get("/contacts", headers=headers).json()["contacts"]
    same_shape(one, listed[0])
    assert one["status"] in ("pending", "confirmed") and one["relation"] in (None, "mum", "dad", "sibling", "partner", "friend", "teacher", "doctor", "other")
    assert created["id"].startswith("ct-") and created["id"][3:].isdigit()
    client.post("/contacts/optin", json={"token": token_of(created["id"])})
    same_shape(client.get("/contacts", headers=headers).json()["contacts"][0], listed[0])


# --- opt-out ---

def optin_for(headers, **overrides):
    contact = add(headers, **overrides).json()
    token = token_of(contact["id"])
    assert client.post("/contacts/optin", json={"token": token}).status_code == 200
    return contact, token


def test_a_confirmed_contact_can_stop_alerts(me):
    user_id, headers = me
    contact, token = optin_for(headers)
    assert client.post("/contacts/optout", json={"token": token}).json() == {"status": "stopped"}
    assert client.get("/contacts", headers=headers).json()["contacts"][0]["status"] == "pending"
    with Session(get_engine()) as s:
        row = s.get(Contact, int(contact["id"].split("-")[1]))
        assert row.opted_in is False and row.opted_out_at is not None
        assert opted_in_contacts(s, user_id) == []


def test_stopping_twice_changes_nothing_and_keeps_the_first_time(me):
    _, headers = me
    contact, token = optin_for(headers)
    client.post("/contacts/optout", json={"token": token})
    with Session(get_engine()) as s:
        first = s.get(Contact, int(contact["id"].split("-")[1])).opted_out_at
    assert client.post("/contacts/optout", json={"token": token}).status_code == 200
    with Session(get_engine()) as s:
        assert s.get(Contact, int(contact["id"].split("-")[1])).opted_out_at == first


def test_saying_no_thanks_to_the_invitation_is_an_opt_out_too(me):
    _, headers = me
    contact = add(headers).json()
    assert client.post("/contacts/optout", json={"token": token_of(contact["id"])}).status_code == 200
    with Session(get_engine()) as s:
        row = s.get(Contact, int(contact["id"].split("-")[1]))
        assert row.opted_in is False and row.opted_out_at is not None


def test_opting_out_with_a_wrong_token_changes_nobody(me):
    _, headers = me
    optin_for(headers)
    assert client.post("/contacts/optout", json={"token": "x" * 32}).status_code == 404
    assert client.get("/contacts", headers=headers).json()["contacts"][0]["status"] == "confirmed"


def test_the_user_cannot_resend_to_someone_who_opted_out(me):
    _, headers = me
    contact, token = optin_for(headers)
    client.post("/contacts/optout", json={"token": token})
    alerts.outbox.clear()
    assert client.post(f"/contacts/{contact['id']}/resend", headers=headers).status_code == 409
    assert not alerts.outbox


def test_the_contact_can_turn_alerts_back_on_from_their_own_link(me):
    user_id, headers = me
    contact, token = optin_for(headers)
    client.post("/contacts/optout", json={"token": token})
    assert client.post("/contacts/optin", json={"token": token}).json() == {"status": "confirmed"}
    with Session(get_engine()) as s:
        row = s.get(Contact, int(contact["id"].split("-")[1]))
        assert row.opted_in is True and row.opted_out_at is None
        assert [c.name for c in opted_in_contacts(s, user_id)] == ["Mariam"]


def test_the_link_page_offers_the_right_button_for_each_state_in_both_languages(me):
    _, headers = me
    contact = add(headers).json()
    token = token_of(contact["id"])
    pending = client.get(f"/contacts/optin?token={token}").text
    assert 'data-action="optin"' in pending and 'data-action="optout"' in pending and "No thanks" in pending
    client.post("/contacts/optin", json={"token": token})
    confirmed = client.get(f"/contacts/optin?token={token}").text
    assert 'data-action="optout"' in confirmed and 'data-action="optin"' not in confirmed and "Stop alerts" in confirmed
    assert "أوقف التنبيهات" in client.get(f"/contacts/optin?token={token}&lang=ar").text
    client.post("/contacts/optout", json={"token": token})
    stopped = client.get(f"/contacts/optin?token={token}").text
    assert "Alerts are stopped" in stopped and 'data-action="optin"' in stopped and "Turn alerts back on" in stopped
    assert "تم إيقاف التنبيهات" in client.get(f"/contacts/optin?token={token}&lang=ar").text
