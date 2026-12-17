"""The SQLAlchemy models must match infra/schema.sql as MySQL actually creates it.

Needs the local MySQL from `docker compose up -d` (MYSQL_* in the environment, or the defaults in
.env.example with MYSQL_HOST_PORT if you changed it). Skipped when MySQL is not reachable, so CI
without a database stays green; run it locally before changing either file.
"""
import os

import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import URL

from api.app.db import Base


def _engine():
    url = URL.create(
        "mysql+pymysql",
        os.getenv("MYSQL_USER", "nafas"),
        os.getenv("MYSQL_PASSWORD", "change-me"),
        os.getenv("MYSQL_HOST", "localhost"),
        int(os.getenv("MYSQL_HOST_PORT") or os.getenv("MYSQL_PORT", "3306")),
        os.getenv("MYSQL_DB", "nafas"),
    )
    return create_engine(url, connect_args={"connect_timeout": 2})


@pytest.fixture(scope="module")
def inspector():
    engine = _engine()
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as error:  # no database here
        if os.getenv("CI"):  # CI starts MySQL itself, so a missing database is a real failure there
            pytest.fail(f"MySQL not reachable in CI ({type(error).__name__})")
        pytest.skip(f"MySQL not reachable ({type(error).__name__})")
    return inspect(engine)


def test_same_tables(inspector):
    assert set(inspector.get_table_names()) == set(Base.metadata.tables)


def test_same_columns_and_nullability(inspector):
    for name, table in Base.metadata.tables.items():
        real = {c["name"]: c["nullable"] for c in inspector.get_columns(name)}
        model = {c.name: c.nullable for c in table.columns}
        assert model == real, f"{name}: models and schema.sql differ"


def test_same_foreign_keys(inspector):
    for name, table in Base.metadata.tables.items():
        real = {(tuple(f["constrained_columns"]), f["referred_table"]) for f in inspector.get_foreign_keys(name)}
        model = {((fk.parent.name,), fk.column.table.name) for fk in table.foreign_keys}
        assert model == real, f"{name}: foreign keys differ"
