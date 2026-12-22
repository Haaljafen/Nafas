import os
import uuid

import pytest

# Outside Docker the local MySQL may be published on another port (MYSQL_HOST_PORT in .env.example).
if os.getenv("MYSQL_HOST_PORT"):
    os.environ["MYSQL_PORT"] = os.environ["MYSQL_HOST_PORT"]


@pytest.fixture(scope="session")
def services():
    """The local MySQL and Redis from `docker compose up -d`. Skipped without them, but a failure in CI."""
    from sqlalchemy import text

    from api.app.cache import get_redis
    from api.app.db import get_engine

    try:
        with get_engine().connect() as conn:
            conn.execute(text("SELECT 1 FROM readings LIMIT 1"))
        get_redis().ping()
    except Exception as error:
        if os.getenv("CI"):
            pytest.fail(f"MySQL or Redis not reachable in CI ({type(error).__name__}: {error})")
        pytest.skip(f"MySQL or Redis not reachable ({type(error).__name__})")


@pytest.fixture
def device_id(services):
    """A fresh device id; its rows (readings and events cascade) and Redis hash are removed afterwards."""
    from sqlalchemy import text

    from api.app.cache import device_key, get_redis
    from api.app.db import get_engine

    name = "pytest-" + uuid.uuid4().hex[:10]
    yield name
    with get_engine().begin() as conn:
        conn.execute(text("DELETE FROM devices WHERE id = :id"), {"id": name})
    get_redis().delete(device_key(name))


@pytest.fixture
def me(services, monkeypatch):
    """A signed-in user (with a settings row, like the app creates): the user and the headers of their requests.
    The user and everything they own (contacts, devices' links) are removed afterwards."""
    from sqlalchemy import text

    from api.app.auth import make_token
    from api.app.db import User, get_engine
    from api.app.settings import get_settings
    from sqlalchemy.orm import Session

    monkeypatch.setenv("JWT_SECRET", "test-secret-not-used-anywhere-else")
    get_settings.cache_clear()
    with Session(get_engine()) as s:
        user = User(email=f"pytest-{uuid.uuid4().hex[:10]}@example.com", password_hash="x")
        s.add(user)
        s.commit()
        user_id = user.id
    yield user_id, {"Authorization": f"Bearer {make_token(user_id)}"}
    with get_engine().begin() as conn:
        conn.execute(text("DELETE FROM users WHERE id = :id"), {"id": user_id})
    get_settings.cache_clear()


class World:
    """A signed-in user who owns a simulated device called Salon, with Fatima (opted in) and Noor (pending)."""

    FATIMA = "+97330000001"
    NOOR = "+97330000003"

    def __init__(self, user_id, headers, device_id, fatima_id, noor_id):
        self.user_id, self.headers, self.device_id = user_id, headers, device_id
        self.fatima_id, self.noor_id = fatima_id, noor_id

    def report(self, kind="leave", when=None, event=None, raw=False):
        """One device report through POST /ingest/iotda, stamped now (or `when`)."""
        import copy
        import json
        from datetime import datetime, timezone
        from pathlib import Path

        from fastapi.testclient import TestClient

        from api.app.main import app

        example = json.loads((Path(__file__).parents[2] / "contract" / "payload.schema.json").read_text())["examples"][0]
        body = copy.deepcopy(example)
        service = body["services"][0]
        service["event_time"] = (when or datetime.now(timezone.utc)).strftime("%Y%m%dT%H%M%SZ")
        if event:
            service["properties"]["event"] = event
        if kind == "stay":
            service["properties"].update(pm25=6, pm10=9, pm25_rise=0, voc=70, voc_rise=0, nox=1, co2=610)
        elif kind == "careful":  # a stuffy room
            service["properties"].update(pm25=12, pm10=18, pm25_rise=0, voc=95, voc_rise=0, nox=1, co2=1240)
        push = {"resource": "device.property", "event": "report",
                "notify_data": {"header": {"device_id": self.device_id, "product_id": "test"}, "body": body}}
        response = TestClient(app).post("/ingest/iotda", json=push)
        assert response.status_code == 200, response.text
        return response.json()

    def simulate(self, phases, sos=False):
        """python -m simulator.virtual_device --fast: one report per second (no real waiting here), each stamped a minute
        after the one before on the device's clock. Returns the ingest answers."""
        import json as _json

        from fastapi.testclient import TestClient

        from api.app.main import app
        from simulator import virtual_device as vd

        client, sent = TestClient(app), []

        class Publisher:  # stands in for the MQTT client plus the local bridge
            def publish(_, topic, payload, qos=0):
                push = {"resource": "device.property", "event": "report",
                        "notify_data": {"header": {"device_id": self.device_id, "product_id": "test"}, "body": _json.loads(payload)}}
                response = client.post("/ingest/iotda", json=push)
                assert response.status_code == 200, response.text
                sent.append(response.json())

        waits = []
        vd.run(Publisher(), self.device_id, phases, interval=1, sleep=waits.append, seed=1, sos=sos)
        assert set(waits) <= {1}
        return sent

    def event_number(self, response):
        return int(response["event_id"].split("-")[1])


@pytest.fixture
def world(me, device_id):
    from sqlalchemy import select
    from sqlalchemy.orm import Session

    from api.app import alerts, escalation
    from api.app.db import Contact, Device, Event, get_engine

    user_id, headers = me
    alerts.outbox.clear()
    with Session(get_engine()) as s:
        s.add(Device(id=device_id, user_id=user_id, name="Salon", simulated=True))
        fatima = Contact(user_id=user_id, name="Fatima", relation="mum", phone=World.FATIMA, opted_in=True, optin_token="t" * 32)
        noor = Contact(user_id=user_id, name="Noor", relation="friend", phone=World.NOOR, email="noor@example.com",
                       opted_in=False, optin_token="u" * 32)
        s.add_all([fatima, noor])
        s.commit()
        w = World(user_id, headers, device_id, fatima.id, noor.id)
    yield w
    with Session(get_engine()) as s:
        for event_id in s.scalars(select(Event.id).where(Event.device_id == device_id)):
            escalation.cancel(event_id)
    alerts.outbox.clear()


@pytest.fixture
def account(services, monkeypatch):
    """Creates accounts through POST /auth/register; every account made here is removed afterwards."""
    from sqlalchemy import text

    from api.app.db import get_engine
    from api.app.settings import get_settings

    monkeypatch.setenv("JWT_SECRET", "test-secret-not-used-anywhere-else")
    get_settings.cache_clear()
    made = []

    def register(email=None, password="correct horse battery"):
        email = email or f"pytest-{uuid.uuid4().hex[:10]}@example.com"
        made.append(email.lower())
        return email, password

    register.made = made
    yield register
    with get_engine().begin() as conn:
        for email in made:
            conn.execute(text("DELETE FROM users WHERE email = :e"), {"e": email})
    get_settings.cache_clear()
