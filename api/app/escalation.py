"""
The 2-minute "I'm OK" countdown, the SOS, and the live link behind both (#21, #24).

A new Leave event starts a 2-minute countdown on the server: Redis sorted set `escalate`, member = event id,
score = the deadline. "I'm OK" removes it. If it runs out and nobody answered, every opted-in contact is told
once, with a live link (softer wording if the air has cleared since). SOS tells them at once. Pending contacts are never
alerted, and nothing here ever contacts 999 (send_alert refuses it).
"""
import asyncio
import logging
import secrets
import time
from collections.abc import Callable
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from api.app import alerts, cache, texts
from api.app.db import Alert, Contact, Device, Event, LiveLink
from api.app.routes.contacts import opted_in_contacts, optin_link
from api.app.settings import get_settings
from api.app.times import utcnow

log = logging.getLogger("nafas.escalation")

KEY = "escalate"
GRACE_SECONDS = 120                 # "I'm OK" window (design: the 2:00 countdown)
LINK_LIFETIME = timedelta(hours=24)  # web/AGENTS.md
MAX_REPORT_AGE_SECONDS = 300        # a Leave from a report older than this (a replay) never starts a countdown
RECOVER_WINDOW = timedelta(minutes=10)
POLL_SECONDS = 1.0

LEVEL_CONTACTS = "2"                # alerts.level: 1 = shown in the app (no row), 2 = contacts after no "I'm OK", sos = SOS


def live_url(token: str) -> str:
    return f"{get_settings().api_base_url.rstrip('/')}/live/{token}"


# --- the countdown ---

def schedule(event_id: int, now: float | None = None) -> None:
    """Starts the countdown for a Leave event. Does nothing if one is already running for it."""
    deadline = (now if now is not None else time.time()) + GRACE_SECONDS
    cache.get_redis().zadd(KEY, {str(event_id): deadline}, nx=True)


def cancel(event_id: int) -> None:
    cache.get_redis().zrem(KEY, str(event_id))


def pending() -> dict[int, float]:
    """event id -> deadline, for tests and /demo."""
    return {int(m): s for m, s in cache.get_redis().zrange(KEY, 0, -1, withscores=True)}


def acknowledge(session: Session, event: Event) -> Event:
    """"I'm OK": the first one counts; the countdown stops and contacts are not told."""
    if event.acknowledged_at is None:
        event.acknowledged_at = utcnow()
        session.commit()
    cancel(event.id)
    return event


# --- telling contacts ---

def new_link(session: Session, device_id: str, event_id: int | None, kind: str) -> LiveLink:
    link = LiveLink(token=secrets.token_urlsafe(16), device_id=device_id, event_id=event_id, kind=kind,
                    expires_at=utcnow() + LINK_LIFETIME)
    session.add(link)
    session.flush()
    return link


def stop_link(contact: Contact) -> str | None:
    """The contact's own link: its page has the Stop alerts button. Put at the end of every alert text."""
    return optin_link(contact.optin_token) if contact.optin_token else None


def notify(session: Session, contacts: list[Contact], link: LiveLink, level: str, message: str | Callable[[Contact], str],
           event_id: int | None) -> list[Contact]:
    """Sends the message to each contact (text, and email when they have one), one alerts row per message.
    `message` may be a function of the contact, so each text carries that contact's own stop link.
    Returns the contacts who got at least one. A failure for one contact does not stop the others."""
    reached = []
    for contact in contacts:
        text = message(contact) if callable(message) else message
        got = False
        for channel, to in (("sms", contact.phone), ("email", contact.email)):
            if not to:
                continue
            try:
                result = alerts.send_alert(channel, to, text)
                status, used = "sent", result.channel
            except (alerts.AlertError, alerts.EmergencyNumberError):
                # Not delivered (or a number Nafas refuses to message, such as 999): recorded, and the others still go out.
                log.exception("alert to contact %s by %s failed", contact.id, channel)
                status, used = "failed", channel
            session.add(Alert(event_id=event_id, device_id=link.device_id, contact_id=contact.id, live_link_id=link.id,
                              level=level, channel=used, target=to, status=status))
            got = got or status == "sent"
        if got:
            reached.append(contact)
    return reached


def escalate(session: Session, event_id: int) -> str:
    """The countdown ran out. Returns what happened, for the log and the tests."""
    event = session.get(Event, event_id)
    if event is None:
        return "no-event"
    if event.acknowledged_at is not None:
        return "acknowledged"
    if event.contacts_notified:
        return "already-notified"
    device = session.get(Device, event.device_id)
    if device is None or device.user_id is None:
        return "no-owner"
    contacts = opted_in_contacts(session, device.user_id)
    if not contacts:
        return "no-contacts"
    link = new_link(session, device.id, event.id, "escalation")
    # The air may be fine again by now. Nobody has said they are OK, so the contacts are still told, more gently.
    cleared = event.decision != "Leave" or event.ended_at is not None
    url = live_url(link.token)

    def message(contact: Contact) -> str:
        return texts.escalation_text(device.name, event.reason_code, url, event.simulated, cleared=cleared, stop_link=stop_link(contact))

    reached = notify(session, contacts, link, LEVEL_CONTACTS, message, event.id)
    event.contacts_notified = bool(reached)
    session.commit()
    log.info("event %s: no \"I'm OK\" in %ss; told %d of %d opted-in contacts", event.id, GRACE_SECONDS, len(reached), len(contacts))
    if not reached:
        return "delivery-failed"
    return "notified-cleared" if cleared else "notified"


def process_due(session: Session, now: float | None = None) -> list[tuple[int, str]]:
    """Handles every countdown that has run out. ZREM decides who owns one, so two workers never both send."""
    now = now if now is not None else time.time()
    done = []
    for member in cache.get_redis().zrangebyscore(KEY, "-inf", now):
        if cache.get_redis().zrem(KEY, member) != 1:
            continue
        try:
            done.append((int(member), escalate(session, int(member))))
        except Exception:
            session.rollback()
            log.exception("escalation of event %s failed", member)
            done.append((int(member), "error"))
    return done


def recover(session: Session, now: datetime | None = None) -> int:
    """After a Redis loss or a restart: start the countdown again for recent Leave events nobody answered.
    The deadline is the event's start plus 2 minutes (already past for old ones, so they are handled at once)."""
    now = now or utcnow()
    rows = session.scalars(select(Event).where(
        Event.decision == "Leave", Event.ended_at.is_(None), Event.acknowledged_at.is_(None),
        Event.contacts_notified.is_(False), Event.ts > now - RECOVER_WINDOW,
    ))
    count = 0
    for event in rows:
        deadline = event.ts.replace(tzinfo=timezone.utc).timestamp() + GRACE_SECONDS  # MySQL holds UTC
        cache.get_redis().zadd(KEY, {str(event.id): deadline}, nx=True)
        count += 1
    return count


def _pass(session_factory) -> None:
    with session_factory() as session:
        process_due(session)


async def worker(session_factory) -> None:
    """Background task in the API process: looks for countdowns that have run out every second."""
    log.info("escalation worker started")
    try:
        with session_factory() as session:
            log.info("escalation: %d recent Leave events put back on the countdown", recover(session))
    except Exception:
        log.exception("escalation recovery failed")
    while True:
        try:
            await asyncio.to_thread(_pass, session_factory)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("escalation worker pass failed")
        await asyncio.sleep(POLL_SECONDS)


# --- SOS ---

class SosError(Exception):
    """An SOS that could not go out. `reason` is a short code for the log and the ingest answer."""

    def __init__(self, reason: str, message: str):
        super().__init__(message)
        self.reason, self.message = reason, message


def send_sos(session: Session, device: Device, now: datetime | None = None) -> tuple[LiveLink, list[Contact]]:
    """The one SOS path: `POST /sos` (the app's button) and a device report with event "sos" (the device's own
    button) both come here. Tells every opted-in contact of the device's owner at once, with a new live link.
    Raises SosError when nobody can be told (no owner, no opted-in contacts, every delivery failed)."""
    if device.user_id is None:
        raise SosError("no-owner", "this device is not linked to an account, so there is nobody to tell")
    contacts = opted_in_contacts(session, device.user_id)
    if not contacts:
        raise SosError("no-contacts", "no confirmed contacts to send the SOS to")
    link = new_link(session, device.id, None, "sos")
    url = live_url(link.token)
    reached = notify(session, contacts, link, "sos",
                     lambda c: texts.sos_text(device.name, url, bool(device.simulated), stop_link=stop_link(c)), None)
    session.commit()
    if not reached:
        raise SosError("delivery-failed", "the SOS could not be sent; try again, or call 999")
    return link, reached


SOS_DEDUPE = timedelta(minutes=2)  # a device that repeats its SOS report (QoS 1 retry, button held) is one SOS


def recent_sos(session: Session, device_id: str, now: datetime | None = None) -> bool:
    now = now or utcnow()
    return session.scalar(select(LiveLink.id).where(
        LiveLink.device_id == device_id, LiveLink.kind == "sos", LiveLink.created_at > now - SOS_DEDUPE).limit(1)) is not None
