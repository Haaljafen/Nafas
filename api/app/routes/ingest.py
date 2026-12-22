"""
POST /ingest/iotda: IoTDA's HTTP push of a device report (wrapper in contract/README.md).

Unwrap, validate the inner report against contract/payload.schema.json, store the reading in MySQL
and write the live state to Redis `dev:{id}`. The same code runs behind the local bridge and behind
the real IoTDA data forwarding rule.
"""
import json
import logging
import time
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from jsonschema import Draft202012Validator
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.dialects.mysql import insert
from sqlalchemy.orm import Session

from api.app import cache, escalation
from api.app.db import Device, Profile, Reading, get_session
from api.app.decision import decide, device_state
from api.app.events import update_event
from api.app.routes.contacts import public_id as contact_id
from api.app.times import utcnow
from ml.features import features
from ml.rules import rule_baseline

log = logging.getLogger("nafas.ingest")

BUDGET_MS = 500  # api/AGENTS.md: keep /ingest/iotda under 500 ms

SCHEMA = json.loads((Path(__file__).parents[3] / "contract" / "payload.schema.json").read_text())
VALIDATOR = Draft202012Validator(SCHEMA)

router = APIRouter(tags=["ingest"])


class Header(BaseModel):
    model_config = ConfigDict(extra="allow")
    device_id: str = Field(min_length=1, max_length=64)


class NotifyData(BaseModel):
    model_config = ConfigDict(extra="allow")
    header: Header
    body: dict


class IoTDAPush(BaseModel):
    model_config = ConfigDict(extra="allow")
    resource: str
    event: str
    notify_data: NotifyData


def parse_event_time(value: str | None) -> datetime:
    """IoTDA format yyyyMMddTHHmmssZ, as UTC without tzinfo (how MySQL stores it). Missing: now."""
    if not value:
        return datetime.now(timezone.utc).replace(tzinfo=None)
    try:
        return datetime.strptime(value, "%Y%m%dT%H%M%SZ")
    except ValueError:
        raise HTTPException(422, detail=[f"event_time {value!r} is not yyyyMMddTHHmmssZ"])


def device_sos(session: Session, device_id: str, ts: datetime) -> dict:
    """Tells the owner's opted-in contacts about an SOS report. Returns what happened, for the response and the log."""
    if (utcnow() - ts).total_seconds() > escalation.MAX_REPORT_AGE_SECONDS:
        log.warning("device %s: ignored an SOS in an old report (%s)", device_id, ts)
        return {"sent": False, "reason": "old-report"}
    try:
        if escalation.recent_sos(session, device_id):
            return {"sent": False, "reason": "duplicate"}
        link, reached = escalation.send_sos(session, session.get(Device, device_id))
        return {"sent": True, "id": f"sos-{link.id}", "contact_ids": [contact_id(c.id) for c in reached]}
    except escalation.SosError as error:
        log.warning("device %s: SOS not sent (%s)", device_id, error.reason)
        return {"sent": False, "reason": error.reason}
    except Exception:
        session.rollback()
        log.exception("device %s: the SOS failed", device_id)
        return {"sent": False, "reason": "error"}


@router.post("/ingest/iotda")
def ingest_iotda(push: IoTDAPush, session: Session = Depends(get_session)) -> dict:
    started = time.perf_counter()

    # Only property reports are ours; answer 2xx to anything else the rule might forward.
    if (push.resource, push.event) != ("device.property", "report"):
        return {"status": "ignored", "resource": push.resource, "event": push.event}

    errors = sorted(
        f"{'/'.join(str(p) for p in e.absolute_path) or '(report)'}: {e.message}" for e in VALIDATOR.iter_errors(push.notify_data.body)
    )
    if errors:
        log.warning("rejected a report from %s: %s", push.notify_data.header.device_id, errors)
        raise HTTPException(422, detail=errors)

    device_id = push.notify_data.header.device_id
    # Until a trained model is loaded from OBS, the rule baseline classifies (MODEL_VERSION=rules).
    model_version = "rules"
    stored = []
    countdowns = []  # Leave events opened by these reports: the "I'm OK" countdown starts after the commit
    for service in push.notify_data.body["services"]:
        props = service["properties"]
        ts = parse_event_time(service.get("event_time"))

        # An unknown device registers itself (no owner yet); a known one updates last_seen_at and the simulated flag
        # (a device added in the app before its first report starts as not simulated).
        session.execute(
            insert(Device)
            .values(id=device_id, simulated=props["simulated"], last_seen_at=ts)
            .on_duplicate_key_update(last_seen_at=ts, simulated=props["simulated"])
        )
        previous_co2 = session.scalar(
            select(Reading.co2).where(Reading.device_id == device_id, Reading.ts < ts).order_by(Reading.ts.desc()).limit(1)
        )
        reading = Reading(device_id=device_id, ts=ts, **props)
        session.add(reading)
        session.flush()

        device = session.get(Device, device_id)
        sensitive = bool(device.user_id and session.scalar(select(Profile.is_sensitive).where(Profile.user_id == device.user_id)))
        label, confidence = rule_baseline(features(props))
        decision = decide(props, label, confidence, sensitive=sensitive, previous_co2=previous_co2)
        event, opened = update_event(session, device_id, reading, decision, model_version)
        if opened and event.decision == "Leave" and (utcnow() - ts).total_seconds() <= escalation.MAX_REPORT_AGE_SECONDS:
            countdowns.append(event.id)  # an old report (a replay) never starts one
        state = device_state(
            decision, props, ts, {"id": device.id, "name": device.name, "timezone": device.timezone}, event.id, model_version
        )
        stored.append((reading, ts, props, decision, state))
    session.commit()

    for event_id in countdowns:
        try:
            escalation.schedule(event_id)
        except Exception:
            # Without the countdown the contacts would not be told, so this is an error, not a warning.
            # The worker's recovery pass at the next start picks the event up again.
            log.exception("device %s: could not start the countdown for event %s", device_id, event_id)

    # An SOS pressed on the device: the same path as the app's POST /sos. It never makes ingest fail, because the
    # reading is already stored and IoTDA would retry (and store it twice).
    sos = None
    for _, ts, props, _, _ in stored:
        if props.get("event") == "sos":
            sos = device_sos(session, device_id, ts)

    # The reading is safe in MySQL. A Redis failure must not make IoTDA retry and store it twice;
    # the next summary (at most 60 s later) refreshes the live state.
    cached = True
    try:
        reading, ts, props, decision, state = stored[-1]
        cache.set_live_state(device_id, {
            **props, "ts": ts.isoformat(), "reading_id": reading.id,
            "state": json.dumps(state), "ask_user": decision.ask_user,
        })
    except Exception:
        cached = False
        log.exception("device %s: the reading is stored but the live state could not be written to Redis", device_id)

    took_ms = (time.perf_counter() - started) * 1000
    log.log(logging.WARNING if took_ms > BUDGET_MS else logging.INFO,
            "ingest device=%s readings=%d took_ms=%.1f", device_id, len(stored), took_ms)
    last = stored[-1][4]
    answer = {
        "status": "ok", "device_id": device_id, "readings": len(stored), "decision": last["decision"],
        "event_id": last["event_id"], "cached": cached, "took_ms": round(took_ms, 1),
    }
    if sos is not None:
        answer["sos"] = sos
    return answer
