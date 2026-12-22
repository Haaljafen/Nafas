"""Events: detail (event.json), "Was this right?" (feedback.json) and "I'm OK" (event-ok.json)."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app import escalation
from api.app.auth import current_user
from api.app.db import CLASSES, Device, Event, Label, Reading, User, get_session
from api.app.decision import levels_of, rising_flags
from api.app.history import answer_json, latest_answers
from api.app.ids import parse_id, public_id
from api.app.times import local_iso, utcnow

router = APIRouter(tags=["events"])


def owned_event(session: Session, user: User, event_id: str) -> tuple[Event, Device]:
    event = session.get(Event, parse_id("evt", event_id, "event"))
    device = session.get(Device, event.device_id) if event else None
    if not event or not device or device.user_id != user.id:
        raise HTTPException(404, "no such event")
    return event, device


@router.get("/events/{event_id}")
def get_event(event_id: str, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    """One event with the readings it was decided on (event.json)."""
    event, device = owned_event(session, user, event_id)
    reading = session.get(Reading, event.reading_id) if event.reading_id else None
    if reading is None:
        raise HTTPException(404, "the readings of this event are gone")
    previous_co2 = session.scalar(
        select(Reading.co2).where(Reading.device_id == device.id, Reading.ts < reading.ts).order_by(Reading.ts.desc()).limit(1))
    props = {k: getattr(reading, k) for k in ("pm25", "pm10", "pm25_rise", "voc", "voc_rise", "nox", "co2")}
    answer = latest_answers(session, [event.id]).get(event.id)
    return {
        "id": public_id("evt", event.id),
        "device": {"id": device.id, "name": device.name},
        "started_at": local_iso(event.ts, device.timezone),
        "decision": event.decision,
        "type": event.type,
        "likely_source": event.likely_source,
        "confidence": event.confidence,
        "reason_code": event.reason_code,
        "reason": event.reason,
        "advice_code": event.advice_code,
        "advice": event.advice,
        "readings": {k: props[k] for k in ("pm25", "pm10", "voc", "nox", "co2")},
        "levels": levels_of(props),
        "rising": rising_flags(props, previous_co2),
        "answer": answer_json(answer, device.timezone),
        "user_confirmed": event.user_confirmed,
        "model_version": event.model_version,
        "simulated": bool(event.simulated),
    }


class FeedbackIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    correct: bool
    label: Literal[*CLASSES, "unsure"] | None = None


@router.post("/events/{event_id}/feedback")
def send_feedback(event_id: str, body: FeedbackIn, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    """"Was this right?" (feedback.json). A correction is saved as a training label; `unsure` is kept but not used."""
    event, device = owned_event(session, user, event_id)
    if not body.correct and body.label is None:
        raise HTTPException(422, "say what it was when the answer is \"no\"")
    label = None if body.correct else body.label  # nothing to correct when it was right
    now = utcnow()
    event.user_confirmed = body.correct
    event.feedback_label = label if label in CLASSES else None
    event.feedback_at = now
    if label:
        session.add(Label(event_id=event.id, user_id=user.id, user_answer=label, note=None, ts=now))
    session.commit()
    return {"event_id": public_id("evt", event.id), "correct": body.correct, "label": label, "answered_at": local_iso(now, device.timezone)}


@router.post("/events/{event_id}/ok")
def im_ok(event_id: str, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    """"I'm OK": stops the countdown, so contacts hear nothing. Pressing it again changes nothing."""
    event, device = owned_event(session, user, event_id)
    escalation.acknowledge(session, event)
    return {
        "event_id": public_id("evt", event.id),
        "acknowledged_at": local_iso(event.acknowledged_at, device.timezone),
        "contacts_notified": bool(event.contacts_notified),
    }
