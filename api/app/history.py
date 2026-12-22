"""
History helpers shared by GET /devices/{id}/history and GET /history/summary: local days, how long each
decision lasted, and the small JSON pieces (an event in a list, an answer).
"""
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app.db import Event, Label
from api.app.ids import public_id
from api.app.times import DEFAULT_TIMEZONE, local_iso, utcnow

DECISION_ORDER = ("Stay", "Careful", "Leave")  # least to most serious


def zone(tz: str | None) -> ZoneInfo:
    return ZoneInfo(tz or DEFAULT_TIMEZONE)


def local_day_bounds(day: date, tz: str | None) -> tuple[datetime, datetime]:
    """[start, end) of a local day as UTC without tzinfo, the way MySQL stores times."""
    z = zone(tz)
    start = datetime.combine(day, time.min, tzinfo=z).astimezone(timezone.utc).replace(tzinfo=None)
    end = datetime.combine(day + timedelta(days=1), time.min, tzinfo=z).astimezone(timezone.utc).replace(tzinfo=None)
    return start, end


def local_date(ts: datetime, tz: str | None) -> date:
    return ts.replace(tzinfo=timezone.utc).astimezone(zone(tz)).date()


def today(tz: str | None) -> date:
    return local_date(utcnow(), tz)


def seconds_in(event: Event, start: datetime, end: datetime, now: datetime | None = None) -> float:
    """How long the event lasted inside [start, end). An open event lasts until now; never negative."""
    now = now or utcnow()
    stop = event.ended_at or max(now, event.ts)
    lo, hi = max(event.ts, start), min(stop, end)
    return max((hi - lo).total_seconds(), 0.0)


def latest_answers(session: Session, event_ids: list[int]) -> dict[int, Label]:
    """The newest label of each event (what the user answered)."""
    if not event_ids:
        return {}
    rows = session.scalars(select(Label).where(Label.event_id.in_(event_ids)).order_by(Label.ts, Label.id))
    return {label.event_id: label for label in rows}  # later rows overwrite earlier ones


def answer_json(label: Label | None, tz: str | None) -> dict | None:
    if label is None:
        return None
    return {"label": label.user_answer, "note": label.note, "answered_at": local_iso(label.ts, tz)}


def history_event_json(event: Event, label: Label | None, tz: str | None) -> dict:
    """One item in a history list (history.json `events`, history-summary.json `events`)."""
    return {
        "id": public_id("evt", event.id),
        "started_at": local_iso(event.ts, tz),
        "decision": event.decision,
        "type": event.type,
        "likely_source": event.likely_source,
        "confidence": event.confidence,
        "answer": answer_json(label, tz),
        "simulated": bool(event.simulated),
    }
