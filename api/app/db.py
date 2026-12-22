"""
SQLAlchemy models. They mirror infra/schema.sql, which stays the source of truth (it is what MySQL
and RDS run). api/tests/test_db_schema.py fails when the two drift apart.
"""
from datetime import datetime, time
from functools import lru_cache

from sqlalchemy import (
    JSON, BigInteger, Boolean, DateTime, Enum, Float, ForeignKey, Index, String, Time, create_engine, func,
)
from sqlalchemy.dialects.mysql import SET
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from api.app.settings import Settings, get_settings

CLASSES = ("clean", "dust", "smoke", "smell", "stuffy")
DECISIONS = ("Stay", "Careful", "Leave")
CONDITIONS = ("asthma", "allergy", "copd", "child", "none")
RELATIONS = ("mum", "dad", "sibling", "partner", "friend", "teacher", "doctor", "other")
SOURCES = ("bakhoor", "vape", "cooking", "perfume")
TRIGGERS = ("dust", "smoke", "perfume", "cooking", "cold_air", "other")


class Base(DeclarativeBase):
    pass


def _id():
    return mapped_column(BigInteger, primary_key=True, autoincrement=True)


def _now():
    return mapped_column(DateTime, server_default=func.current_timestamp())


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = _id()
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    language: Mapped[str] = mapped_column(Enum("en", "ar"), server_default="en")
    created_at: Mapped[datetime] = _now()


class Profile(Base):
    __tablename__ = "profiles"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    condition: Mapped[str | None] = mapped_column("condition", Enum(*CONDITIONS))
    is_sensitive: Mapped[bool] = mapped_column(Boolean, server_default="0")
    for_whom: Mapped[str | None] = mapped_column(Enum("self", "child", "other"))
    severity: Mapped[str | None] = mapped_column(Enum("mild", "moderate", "severe"))
    triggers: Mapped[str | None] = mapped_column(SET(*TRIGGERS))
    has_reliever: Mapped[bool | None] = mapped_column(Boolean)
    notes: Mapped[str | None] = mapped_column(String(200))


class UserSettings(Base):
    __tablename__ = "user_settings"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    night_mode: Mapped[bool] = mapped_column(Boolean, server_default="1")
    night_start: Mapped[time] = mapped_column(Time, server_default="22:00:00")
    night_end: Mapped[time] = mapped_column(Time, server_default="06:00:00")
    dim_device_light: Mapped[bool] = mapped_column(Boolean, server_default="1")
    night_serious_only: Mapped[bool] = mapped_column(Boolean, server_default="1")
    morning_summary: Mapped[bool] = mapped_column(Boolean, server_default="1")


class Device(Base):
    __tablename__ = "devices"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(100), server_default="Nafas")
    mode: Mapped[str] = mapped_column(Enum("room", "on_the_go"), server_default="room")
    timezone: Mapped[str] = mapped_column(String(64), server_default="Asia/Bahrain")
    simulated: Mapped[bool] = mapped_column(Boolean, server_default="0")
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = _now()


class Reading(Base):
    __tablename__ = "readings"
    __table_args__ = (Index("idx_readings_device_ts", "device_id", "ts"),)
    id: Mapped[int] = _id()
    device_id: Mapped[str] = mapped_column(ForeignKey("devices.id", ondelete="CASCADE"))
    ts: Mapped[datetime] = mapped_column(DateTime)
    pm25: Mapped[float | None] = mapped_column(Float)
    pm10: Mapped[float | None] = mapped_column(Float)
    pm25_rise: Mapped[float | None] = mapped_column(Float)
    voc: Mapped[float | None] = mapped_column(Float)
    voc_rise: Mapped[float | None] = mapped_column(Float)
    nox: Mapped[float | None] = mapped_column(Float)
    co2: Mapped[float | None] = mapped_column(Float)
    rh: Mapped[float | None] = mapped_column(Float)
    temp: Mapped[float | None] = mapped_column(Float)
    event: Mapped[str] = mapped_column(Enum("none", "sos"), server_default="none")
    simulated: Mapped[bool] = mapped_column(Boolean)


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (Index("idx_events_device_ts", "device_id", "ts"),)
    id: Mapped[int] = _id()
    device_id: Mapped[str] = mapped_column(ForeignKey("devices.id", ondelete="CASCADE"))
    reading_id: Mapped[int | None] = mapped_column(ForeignKey("readings.id", ondelete="SET NULL"))
    ts: Mapped[datetime] = mapped_column(DateTime)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime)
    type: Mapped[str] = mapped_column(Enum(*CLASSES))
    confidence: Mapped[float] = mapped_column(Float)
    decision: Mapped[str] = mapped_column(Enum(*DECISIONS))
    reason: Mapped[str | None] = mapped_column(String(255))
    reason_code: Mapped[str | None] = mapped_column(String(64))
    advice: Mapped[str | None] = mapped_column(String(255))
    advice_code: Mapped[str | None] = mapped_column(String(64))
    likely_source: Mapped[str | None] = mapped_column(Enum(*SOURCES))
    model_version: Mapped[str] = mapped_column(String(64))
    simulated: Mapped[bool] = mapped_column(Boolean)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime)
    contacts_notified: Mapped[bool] = mapped_column(Boolean, server_default="0")
    user_confirmed: Mapped[bool | None] = mapped_column(Boolean)
    feedback_label: Mapped[str | None] = mapped_column(Enum(*CLASSES))
    feedback_at: Mapped[datetime | None] = mapped_column(DateTime)


class Label(Base):
    __tablename__ = "labels"
    id: Mapped[int] = _id()
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    user_answer: Mapped[str] = mapped_column(Enum(*CLASSES, "unsure"))
    note: Mapped[str | None] = mapped_column(String(255))
    ts: Mapped[datetime] = _now()


class Contact(Base):
    __tablename__ = "contacts"
    id: Mapped[int] = _id()
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(100))
    relation: Mapped[str | None] = mapped_column(Enum(*RELATIONS))
    relation_label: Mapped[str | None] = mapped_column(String(100))
    phone: Mapped[str | None] = mapped_column(String(32))
    email: Mapped[str | None] = mapped_column(String(255))
    opted_in: Mapped[bool] = mapped_column(Boolean, server_default="0")
    optin_ts: Mapped[datetime | None] = mapped_column(DateTime)
    opted_out_at: Mapped[datetime | None] = mapped_column(DateTime)
    optin_token: Mapped[str | None] = mapped_column(String(64), unique=True)


class LiveLink(Base):
    __tablename__ = "live_links"
    id: Mapped[int] = _id()
    token: Mapped[str] = mapped_column(String(64), unique=True)
    device_id: Mapped[str] = mapped_column(ForeignKey("devices.id", ondelete="CASCADE"))
    event_id: Mapped[int | None] = mapped_column(ForeignKey("events.id", ondelete="SET NULL"))
    kind: Mapped[str] = mapped_column(Enum("escalation", "sos"))
    created_at: Mapped[datetime] = _now()
    expires_at: Mapped[datetime] = mapped_column(DateTime)


class Alert(Base):
    __tablename__ = "alerts"
    id: Mapped[int] = _id()
    event_id: Mapped[int | None] = mapped_column(ForeignKey("events.id", ondelete="SET NULL"))
    device_id: Mapped[str] = mapped_column(ForeignKey("devices.id", ondelete="CASCADE"))
    contact_id: Mapped[int | None] = mapped_column(ForeignKey("contacts.id", ondelete="SET NULL"))
    live_link_id: Mapped[int | None] = mapped_column(ForeignKey("live_links.id", ondelete="SET NULL"))
    level: Mapped[str] = mapped_column(Enum("1", "2", "3", "sos"))
    channel: Mapped[str] = mapped_column(Enum("device", "push", "sms", "email", "console"))
    target: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(Enum("sent", "failed", "cancelled"))
    ts: Mapped[datetime] = _now()


class ModelVersion(Base):
    __tablename__ = "model_versions"
    version: Mapped[str] = mapped_column(String(64), primary_key=True)
    obs_path: Mapped[str] = mapped_column(String(255))
    accuracy: Mapped[float | None] = mapped_column(Float)
    f1_per_class: Mapped[dict | None] = mapped_column(JSON)
    trained_on: Mapped[str] = mapped_column(Enum("synthetic", "real", "mixed"))
    is_live: Mapped[bool] = mapped_column(Boolean, server_default="0")
    created_at: Mapped[datetime] = _now()


def database_url(s: Settings) -> str:
    from sqlalchemy.engine import URL

    return URL.create("mysql+pymysql", s.mysql_user, s.mysql_password, s.mysql_host, s.mysql_port, s.mysql_db)


def get_engine():
    return create_engine(database_url(get_settings()), pool_pre_ping=True)


@lru_cache
def _session_factory():
    return sessionmaker(bind=get_engine(), expire_on_commit=False)


def session_factory():
    return _session_factory()


def get_session():
    """FastAPI dependency: one session per request."""
    with _session_factory()() as session:
        yield session
