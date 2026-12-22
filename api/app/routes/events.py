"""Events: "I'm OK" on the serious alert (event-ok.json). Feedback and detail come with their own tasks."""
import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from api.app import escalation
from api.app.auth import current_user
from api.app.db import Device, Event, User, get_session
from api.app.decision import public_id
from api.app.times import local_iso

router = APIRouter(tags=["events"])


def owned_event(session: Session, user: User, event_id: str) -> tuple[Event, Device]:
    match = re.fullmatch(r"evt-(\d+)", event_id)
    event = session.get(Event, int(match.group(1))) if match else None
    device = session.get(Device, event.device_id) if event else None
    if not event or not device or device.user_id != user.id:
        raise HTTPException(404, "no such event")
    return event, device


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
