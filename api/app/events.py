"""Events in MySQL: one row per stretch of one decision and type (history counts them, the app alerts once per Leave)."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app.db import Event, Reading
from api.app.decision import Decision


def update_event(session: Session, device_id: str, reading: Reading, d: Decision, model_version: str) -> tuple[Event, bool]:
    """Keeps the open event while decision and type stay the same; otherwise closes it and opens the next.

    A new event starts on any change of decision or type (no hold time; decided 2026-12-17).
    A reading older than the open event (a late or replayed report) changes nothing.
    Returns the event and whether it was just opened.
    """
    open_event = session.scalars(
        select(Event).where(Event.device_id == device_id, Event.ended_at.is_(None)).order_by(Event.ts.desc()).limit(1)
    ).first()

    if open_event:
        if reading.ts < open_event.ts or (open_event.decision, open_event.type) == (d.decision, d.type):
            return open_event, False
        open_event.ended_at = reading.ts

    event = Event(
        device_id=device_id,
        reading_id=reading.id,
        ts=reading.ts,
        type=d.type,
        confidence=d.confidence,
        decision=d.decision,
        reason=d.reason,
        reason_code=d.reason_code,
        advice=d.advice,
        advice_code=d.advice_code,
        likely_source=None,
        model_version=model_version,
        simulated=reading.simulated,
    )
    session.add(event)
    session.flush()
    return event, True
