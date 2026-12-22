"""#15: auth, profile and settings. Every response is compared with its example in contract/api-examples."""
import pytest
from fastapi.testclient import TestClient
from shapes import example, same_shape
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from api.app.db import Profile, User, get_engine
from api.app.main import app

client = TestClient(app)


def register(account, **kw):
    email, password = account(**kw)
    response = client.post("/auth/register", json={"email": email, "password": password})
    return email, password, response


def bearer(response):
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


# --- the API is documented ---

def test_the_openapi_spec_lists_every_endpoint_of_the_readme():
    spec = client.get("/openapi.json").json()["paths"]
    assert client.get("/docs").status_code == 200
    wanted = {
        ("post", "/auth/register"), ("post", "/auth/login"), ("put", "/me/profile"), ("get", "/me/settings"),
        ("put", "/me/settings"), ("post", "/devices"), ("get", "/devices/{device_id}"), ("get", "/devices/{device_id}/state"),
        ("get", "/devices/{device_id}/history"), ("post", "/devices/{device_id}/answers"), ("get", "/events/{event_id}"),
        ("post", "/events/{event_id}/ok"), ("post", "/events/{event_id}/feedback"), ("post", "/sos"), ("get", "/contacts"),
        ("post", "/contacts"), ("post", "/contacts/{contact_id}/resend"), ("post", "/contacts/optin"), ("post", "/ingest/iotda"),
    }
    have = {(m, p) for p, methods in spec.items() for m in methods}
    assert wanted <= have, sorted(wanted - have)


# --- register and login (auth-login.json) ---

def test_register_returns_the_shape_of_auth_login(account):
    email, _, response = register(account)
    assert response.status_code == 200
    same_shape(response.json(), example("auth-login"), nullable={"$.user.condition"})
    body = response.json()
    assert body["token_type"] == "bearer" and body["user"]["email"] == email
    assert body["user"]["id"].startswith("usr-") and body["user"]["condition"] is None and body["user"]["profile"] is None
    assert body["user"]["language"] == "en"


def test_login_returns_the_same_shape_and_a_working_token(account):
    email, password, _ = register(account)
    response = client.post("/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    same_shape(response.json(), example("auth-login"), nullable={"$.user.condition"})
    assert client.get("/me/settings", headers=bearer(response)).status_code == 200


def test_email_is_not_case_sensitive(account):
    email, password, _ = register(account)
    assert client.post("/auth/login", json={"email": email.upper(), "password": password}).status_code == 200
    assert client.post("/auth/register", json={"email": email.upper(), "password": password}).status_code == 409


def test_the_password_is_stored_hashed(account):
    email, password, _ = register(account)
    with Session(get_engine()) as s:
        stored = s.scalar(select(User.password_hash).where(User.email == email))
    assert password not in stored and stored.startswith("scrypt$")


def test_wrong_password_and_unknown_email_look_the_same(account):
    email, _, _ = register(account)
    wrong = client.post("/auth/login", json={"email": email, "password": "not the password"})
    unknown = client.post("/auth/login", json={"email": "nobody-here@example.com", "password": "not the password"})
    assert wrong.status_code == unknown.status_code == 401 and wrong.json() == unknown.json()


@pytest.mark.parametrize("body", [
    {"email": "nope", "password": "long enough password"}, {"email": "a@b.co", "password": "short"},
    {"email": "a@b.co"}, {"password": "long enough password"}, {},
])
def test_bad_registrations_are_refused(body):
    assert client.post("/auth/register", json=body).status_code == 422


def test_signing_in_needs_a_configured_secret(account, monkeypatch):
    email, password, _ = register(account)
    monkeypatch.setenv("JWT_SECRET", "")
    from api.app.settings import get_settings
    get_settings.cache_clear()
    assert client.post("/auth/login", json={"email": email, "password": password}).status_code == 503


# --- profile (me.json) ---

FULL = {"condition": "asthma", "profile": {"for": "self", "severity": "moderate", "triggers": ["dust", "smoke"],
                                            "has_reliever": True, "notes": None}}


def test_put_profile_returns_the_user_in_the_shape_of_me(account):
    _, _, r = register(account)
    response = client.put("/me/profile", json=FULL, headers=bearer(r))
    assert response.status_code == 200
    same_shape(response.json(), example("me"))
    body = response.json()
    assert body["condition"] == "asthma" and body["profile"] == FULL["profile"]


def test_condition_alone_leaves_the_details_empty(account):
    _, _, r = register(account)
    body = client.put("/me/profile", json={"condition": "allergy"}, headers=bearer(r)).json()
    assert body["condition"] == "allergy" and body["profile"] is None


def test_details_without_a_condition_keep_the_condition(account):
    _, _, r = register(account)
    client.put("/me/profile", json={"condition": "copd"}, headers=bearer(r))
    body = client.put("/me/profile", json={"profile": {"severity": "severe", "notes": " cold mornings "}}, headers=bearer(r)).json()
    assert body["condition"] == "copd"
    assert body["profile"] == {"severity": "severe", "triggers": [], "notes": "cold mornings"}


def test_profile_null_clears_the_details_and_keeps_the_condition(account):
    _, _, r = register(account)
    client.put("/me/profile", json=FULL, headers=bearer(r))
    body = client.put("/me/profile", json={"profile": None}, headers=bearer(r)).json()
    assert body["profile"] is None and body["condition"] == "asthma"


def test_the_profile_is_saved_for_the_next_sign_in(account):
    email, password, r = register(account)
    client.put("/me/profile", json=FULL, headers=bearer(r))
    again = client.post("/auth/login", json={"email": email, "password": password}).json()
    assert again["user"]["condition"] == "asthma" and again["user"]["profile"]["triggers"] == ["dust", "smoke"]


@pytest.mark.parametrize("body", [
    {"condition": "flu"}, {"profile": {"severity": "awful"}}, {"profile": {"triggers": ["pollen"]}},
    {"profile": {"notes": "x" * 201}}, {"profile": {"medication": "salbutamol 100mcg"}}, {"unknown": 1}, {"profile": {"for": "cat"}},
])
def test_bad_profiles_are_refused(account, body):
    _, _, r = register(account)
    assert client.put("/me/profile", json=body, headers=bearer(r)).status_code == 422


def test_a_sensitive_condition_is_what_the_decision_engine_reads(account):
    _, _, r = register(account)
    client.put("/me/profile", json={"condition": "asthma"}, headers=bearer(r))
    with Session(get_engine()) as s:
        uid = s.scalar(select(User.id).where(User.email == r.json()["user"]["email"]))
        assert s.get(Profile, uid).is_sensitive is True
    client.put("/me/profile", json={"condition": "none"}, headers=bearer(r))
    with Session(get_engine()) as s:
        assert s.get(Profile, uid).is_sensitive is False


# --- settings (settings.json) ---

def test_settings_default_to_the_example_and_have_its_shape(account):
    _, _, r = register(account)
    response = client.get("/me/settings", headers=bearer(r))
    same_shape(response.json(), example("settings"))
    assert response.json() == example("settings")


def test_put_settings_changes_a_subset_and_returns_everything(account):
    _, _, r = register(account)
    response = client.put("/me/settings", json={"morning_summary": False, "night_start": "23:30", "language": "ar"}, headers=bearer(r))
    same_shape(response.json(), example("settings"))
    assert response.json() == {**example("settings"), "morning_summary": False, "night_start": "23:30", "language": "ar"}
    assert client.get("/me/settings", headers=bearer(r)).json() == response.json()
    assert client.post("/auth/login", json={"email": r.json()["user"]["email"], "password": "correct horse battery"}).json()["user"]["language"] == "ar"


@pytest.mark.parametrize("body", [{"night_start": "25:00"}, {"night_end": "6am"}, {"language": "fr"}, {"night_mode": None},
                                  {"night_mode": "yes please"}, {"volume": 11}])
def test_bad_settings_are_refused(account, body):
    _, _, r = register(account)
    assert client.put("/me/settings", json=body, headers=bearer(r)).status_code == 422


@pytest.mark.parametrize("method,path", [("get", "/me/settings"), ("put", "/me/settings"), ("put", "/me/profile")])
def test_me_needs_sign_in(method, path):
    assert getattr(client, method)(path, **({"json": {}} if method == "put" else {})).status_code == 401
