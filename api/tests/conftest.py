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
