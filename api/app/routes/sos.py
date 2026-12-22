"""POST /sos: the user held the SOS button; opted-in contacts get the live link at once (sos.json)."""
import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from api.app import escalation, texts
from api.app.auth import current_user
from api.app.db import Device, User, get_session
from api.app.routes.contacts import opted_in_contacts, public_id as contact_id
from api.app.times import local_iso

log = logging.getLogger("nafas.sos")

router = APIRouter(tags=["sos"])


class SosIn(BaseModel):
    device_id: str = Field(min_length=1, max_length=64)


@router.post("/sos")
def send_sos(body: SosIn, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    device = session.get(Device, body.device_id)
    if not device or device.user_id != user.id:
        raise HTTPException(404, "no such device")
    contacts = opted_in_contacts(session, user.id)
    if not contacts:
        raise HTTPException(409, "no confirmed contacts to send the SOS to")

    link = escalation.new_link(session, device.id, None, "sos")
    message = texts.sos_text(device.name, escalation.live_url(link.token), bool(device.simulated))
    reached = escalation.notify(session, contacts, link, "sos", message, None)
    session.commit()
    if not reached:
        raise HTTPException(502, "the SOS could not be sent; try again, or call 999")
    return {
        "id": f"sos-{link.id}",
        "device_id": device.id,
        "sent_at": local_iso(link.created_at, device.timezone),
        "contact_ids": [contact_id(c.id) for c in reached],
        "live_url": escalation.live_url(link.token),
    }
