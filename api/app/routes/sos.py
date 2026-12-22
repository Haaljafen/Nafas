"""POST /sos: the user held the SOS button; opted-in contacts get the live link at once (sos.json).
The same path serves an SOS pressed on the device itself (see api/app/routes/ingest.py)."""
import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from api.app import escalation
from api.app.auth import current_user
from api.app.db import Device, User, get_session
from api.app.routes.contacts import public_id as contact_id
from api.app.times import local_iso

log = logging.getLogger("nafas.sos")

router = APIRouter(tags=["sos"])

STATUS = {"no-owner": 409, "no-contacts": 409, "delivery-failed": 502}


class SosIn(BaseModel):
    device_id: str = Field(min_length=1, max_length=64)


def sos_json(device: Device, link, reached) -> dict:
    return {
        "id": f"sos-{link.id}",
        "device_id": device.id,
        "sent_at": local_iso(link.created_at, device.timezone),
        "contact_ids": [contact_id(c.id) for c in reached],
        "live_url": escalation.live_url(link.token),
    }


@router.post("/sos")
def send_sos(body: SosIn, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    device = session.get(Device, body.device_id)
    if not device or device.user_id != user.id:
        raise HTTPException(404, "no such device")
    try:
        link, reached = escalation.send_sos(session, device)
    except escalation.SosError as error:
        raise HTTPException(STATUS[error.reason], error.message)
    return sos_json(device, link, reached)
