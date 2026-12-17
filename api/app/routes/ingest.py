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
from sqlalchemy.dialects.mysql import insert
from sqlalchemy.orm import Session

from api.app import cache
from api.app.db import Device, Reading, get_session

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
    stored = []
    for service in push.notify_data.body["services"]:
        props = service["properties"]
        ts = parse_event_time(service.get("event_time"))

        # An unknown device registers itself (no owner yet); a known one only updates last_seen_at.
        session.execute(
            insert(Device)
            .values(id=device_id, simulated=props["simulated"], last_seen_at=ts)
            .on_duplicate_key_update(last_seen_at=ts)
        )
        reading = Reading(device_id=device_id, ts=ts, **props)
        session.add(reading)
        session.flush()
        stored.append((reading, ts, props))
    session.commit()

    # The reading is safe in MySQL. A Redis failure must not make IoTDA retry and store it twice;
    # the next summary (at most 60 s later) refreshes the live state.
    cached = True
    try:
        reading, ts, props = stored[-1]
        cache.set_live_state(device_id, {**props, "ts": ts.isoformat(), "reading_id": reading.id})
    except Exception:
        cached = False
        log.exception("device %s: the reading is stored but the live state could not be written to Redis", device_id)

    took_ms = (time.perf_counter() - started) * 1000
    log.log(logging.WARNING if took_ms > BUDGET_MS else logging.INFO,
            "ingest device=%s readings=%d took_ms=%.1f", device_id, len(stored), took_ms)
    return {"status": "ok", "device_id": device_id, "readings": len(stored), "cached": cached, "took_ms": round(took_ms, 1)}
