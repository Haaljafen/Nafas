"""Devices: link one (POST /devices), its state for Home, one day of history, and "What do you see or smell?"."""
import json
import re
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app import cache
from api.app.auth import current_user
from api.app.db import CLASSES, Device, Event, Label, User, get_session
from api.app.history import (
    DECISION_ORDER, history_event_json, latest_answers, local_day_bounds, seconds_in, today,
)
from api.app.ids import public_id
from api.app.times import local_iso, utcnow

router = APIRouter(tags=["devices"])

ONLINE_WITHIN = timedelta(minutes=3)  # the device reports every 30-60 s
DEVICE_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def is_online(device: Device) -> bool:
    return bool(device.last_seen_at and utcnow() - device.last_seen_at <= ONLINE_WITHIN)


def device_json(device: Device) -> dict:
    """device.json"""
    return {"id": device.id, "name": device.name, "mode": device.mode, "online": is_online(device), "simulated": bool(device.simulated)}


def owned_device(session: Session, user: User, device_id: str) -> Device:
    device = session.get(Device, device_id)
    if not device or device.user_id != user.id:
        raise HTTPException(404, "no such device")
    return device


class NewDevice(BaseModel):
    model_config = ConfigDict(extra="forbid")

    device_id: str
    name: str = Field(min_length=1, max_length=100)
    mode: Literal["room", "on_the_go"]

    @field_validator("device_id")
    @classmethod
    def _id(cls, v: str) -> str:
        v = v.strip()
        if not DEVICE_ID.match(v):
            raise ValueError("the device ID has letters, digits, dots, dashes and underscores only")
        return v

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name is required")
        return v


@router.post("/devices", status_code=201)
def add_device(body: NewDevice, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    """Links the device to the signed-in user. A device that already reported (it registers itself) is claimed;
    one that belongs to someone else is refused."""
    device = session.get(Device, body.device_id)
    if device is None:
        device = Device(id=body.device_id, user_id=user.id, name=body.name, mode=body.mode, simulated=False)
        session.add(device)
    elif device.user_id not in (None, user.id):
        raise HTTPException(409, "this device is already linked to another account")
    else:
        device.user_id, device.name, device.mode = user.id, body.name, body.mode
    session.commit()
    return device_json(device)


@router.get("/devices/{device_id}")
def get_device(device_id: str, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    return device_json(owned_device(session, user, device_id))


@router.get("/devices/{device_id}/state")
def get_state(device_id: str, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    """The live state (device-state*.json), from Redis. The name and the online flag are looked up now."""
    device = owned_device(session, user, device_id)
    try:
        state = json.loads(cache.get_live_state(device.id).get("state") or "null")
    except Exception:
        raise HTTPException(503, "live state is not available right now")
    if not state:
        raise HTTPException(404, "this device has not reported yet")
    state["device"] = {"id": device.id, "name": device.name, "online": is_online(device)}
    return state


@router.get("/devices/{device_id}/history")
def get_history(
    device_id: str, date_: date | None = Query(default=None, alias="date"),
    user: User = Depends(current_user), session: Session = Depends(get_session),
) -> dict:
    """One local day of one device (history.json): every event that started that day, oldest first."""
    device = owned_device(session, user, device_id)
    day = date_ or today(device.timezone)
    start, end = local_day_bounds(day, device.timezone)
    events = list(session.scalars(select(Event).where(Event.device_id == device.id, Event.ts >= start, Event.ts < end)
                                  .order_by(Event.ts, Event.id)))
    answers = latest_answers(session, [e.id for e in events])

    counts = {d: 0 for d in DECISION_ORDER}
    seconds = {d: 0.0 for d in DECISION_ORDER}
    now = utcnow()
    for e in events:
        counts[e.decision] += 1
        seconds[e.decision] += seconds_in(e, start, end, now)
    # most_of_day: where the day was spent; on a tie the more serious decision
    most = max(DECISION_ORDER, key=lambda d: (seconds[d], DECISION_ORDER.index(d))) if any(seconds.values()) else "Stay"
    return {
        "device": {"id": device.id, "name": device.name},
        "date": day.isoformat(),
        "summary": {"most_of_day": most, "counts": counts},
        "events": [history_event_json(e, answers.get(e.id), device.timezone) for e in events],
        "simulated": bool(device.simulated),
    }


class AnswerIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: Literal[*CLASSES, "unsure"]
    note: str | None = Field(default=None, max_length=255)

    @field_validator("note")
    @classmethod
    def _note(cls, v: str | None) -> str | None:
        return (v or "").strip() or None


@router.post("/devices/{device_id}/answers", status_code=201)
def send_answer(device_id: str, body: AnswerIn, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    """"What do you see or smell?" (answer.json). It is saved as a label on the device's current event, which is
    how every answer becomes training data (`unsure` is kept but not used for training)."""
    device = owned_device(session, user, device_id)
    event = session.scalars(select(Event).where(Event.device_id == device.id).order_by(Event.ts.desc(), Event.id.desc()).limit(1)).first()
    if event is None:
        raise HTTPException(409, "this device has not reported yet, so there is nothing to answer about")
    label = Label(event_id=event.id, user_id=user.id, user_answer=body.label, note=body.note, ts=utcnow())
    session.add(label)
    session.commit()
    return {
        "id": public_id("ans", label.id),
        "device_id": device.id,
        "event_id": public_id("evt", event.id),
        "label": label.user_answer,
        "note": label.note,
        "answered_at": local_iso(label.ts, device.timezone),
        "simulated": bool(event.simulated),
    }
