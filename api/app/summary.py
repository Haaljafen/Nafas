"""
GET /history/summary (#44): statistics over all of a user's devices for History and the doctor report.
Rules: contract/api-examples/README.md ("History summary") and docs/decisions.md (2026-12-08).
Everything is read from MySQL; days are local days in the user's first device's time zone.
"""
from collections import Counter
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from api.app.db import Device, Event, User
from api.app.history import (
    DECISION_ORDER, history_event_json, latest_answers, local_date, local_day_bounds, seconds_in, today, zone,
)
from api.app.times import DEFAULT_TIMEZONE, utcnow

PERIODS = ("day", "week", "month", "quarter", "year", "all")
DAYS = {"day": 1, "week": 7, "month": 30, "quarter": 90, "year": 365}
MAX_EVENTS = 100
MAX_WORST_DAYS = 3
ALERTS = ("Careful", "Leave")  # Stay is the quiet decision: statistics about problems skip it
TIMES_OF_DAY = ("morning", "afternoon", "evening", "night")


def time_of_day(hour: int) -> str:
    """morning 06-12, afternoon 12-18, evening 18-23, night 23-06 (local start time of the event)."""
    if 6 <= hour < 12:
        return "morning"
    if 12 <= hour < 18:
        return "afternoon"
    if 18 <= hour < 23:
        return "evening"
    return "night"


def user_timezone(devices: list[Device]) -> str:
    return devices[0].timezone if devices else DEFAULT_TIMEZONE


def listed_decisions(period: str) -> tuple[str, ...]:
    """Which decisions the `events` list holds: every one for a day, Careful + Leave up to a quarter, Leave only beyond."""
    return DECISION_ORDER if period == "day" else ALERTS if period in ("week", "month", "quarter") else ("Leave",)


def counts_of(events, decisions=DECISION_ORDER) -> dict:
    c = Counter(e["decision"] for e in events)
    return {d: c.get(d, 0) for d in decisions}


def month_starts(first: date, last: date) -> list[date]:
    out, y, m = [], first.year, first.month
    while (y, m) <= (last.year, last.month):
        out.append(date(y, m, 1))
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


def summarize(session: Session, user: User, period: str, end: date | None = None, now: datetime | None = None) -> dict:
    now = now or utcnow()
    devices = list(session.scalars(select(Device).where(Device.user_id == user.id).order_by(Device.created_at, Device.id)))
    tz = user_timezone(devices)
    end = end or today(tz)
    ids = [d.id for d in devices]

    first_day = None
    if period == "all":
        first_ts = session.scalar(select(func.min(Event.ts)).where(Event.device_id.in_(ids))) if ids else None
        first_day = min(local_date(first_ts, tz), end) if first_ts else end
    start_day = first_day if period == "all" else end - timedelta(days=DAYS[period] - 1)
    length = (end - start_day).days + 1
    prev_range = None if period == "all" else (start_day - timedelta(days=length), start_day - timedelta(days=1))

    lo_day = prev_range[0] if prev_range else start_day
    range_start, _ = local_day_bounds(start_day, tz)
    _, range_end = local_day_bounds(end, tz)
    fetch_from, _ = local_day_bounds(lo_day, tz)

    rows = []
    if ids:  # everything that started before the end and was still going after the earliest second we need
        rows = list(session.scalars(select(Event).where(
            Event.device_id.in_(ids), Event.ts < range_end, or_(Event.ended_at.is_(None), Event.ended_at > fetch_from),
        ).order_by(Event.ts, Event.id)))

    def started_in(e, a, b):
        return a <= e.ts < b

    here = [e for e in rows if started_in(e, range_start, range_end)]
    counts = {d: sum(1 for e in here if e.decision == d) for d in DECISION_ORDER}

    previous = None
    if prev_range:
        prev_start, _ = local_day_bounds(prev_range[0], tz)
        before = [e for e in rows if started_in(e, prev_start, range_start)]
        previous = {"range": {"from": prev_range[0].isoformat(), "to": prev_range[1].isoformat()},
                    "counts": {d: sum(1 for e in before if e.decision == d) for d in DECISION_ORDER}}

    hours = {d: 0.0 for d in DECISION_ORDER}
    for e in rows:
        hours[e.decision] += seconds_in(e, range_start, range_end, now) / 3600
    hours = {d: round(h, 1) for d, h in hours.items()}

    alerts = [e for e in here if e.decision in ALERTS]

    by_type = Counter(e.type for e in alerts)
    top_types = []
    for type_, count in sorted(by_type.items(), key=lambda kv: (-kv[1], kv[0])):
        sources = Counter(e.likely_source for e in alerts if e.type == type_ and e.likely_source)
        top_types.append({"type": type_, "count": count, "likely_source": sources.most_common(1)[0][0] if sources else None})

    parts = Counter(time_of_day(e.ts.replace(tzinfo=timezone.utc).astimezone(zone(tz)).hour) for e in alerts)
    time_of_day_counts = {k: parts.get(k, 0) for k in TIMES_OF_DAY}

    per_day: dict[date, Counter] = {}
    for e in alerts:
        per_day.setdefault(local_date(e.ts, tz), Counter())[e.decision] += 1

    if period in ("year", "all"):
        unit = "month"
        items = []
        for first in month_starts(start_day, end):
            c = Counter()
            for day, dc in per_day.items():
                if (day.year, day.month) == (first.year, first.month):
                    c.update(dc)
            items.append({"start": first.isoformat(), "Careful": c.get("Careful", 0), "Leave": c.get("Leave", 0)})
    else:
        unit = "day"
        items = [{"start": (start_day + timedelta(days=i)).isoformat(),
                  "Careful": per_day.get(start_day + timedelta(days=i), Counter()).get("Careful", 0),
                  "Leave": per_day.get(start_day + timedelta(days=i), Counter()).get("Leave", 0)} for i in range(length)]

    worst = sorted(per_day.items(), key=lambda kv: (-kv[1].get("Leave", 0), -kv[1].get("Careful", 0), -kv[0].toordinal()))[:MAX_WORST_DAYS]
    worst_events = {}
    for day, _ in worst:
        day_events = [e for e in alerts if local_date(e.ts, tz) == day]
        worst_events[day] = max(day_events, key=lambda e: (DECISION_ORDER.index(e.decision), e.confidence, e.ts))

    listed = sorted((e for e in here if e.decision in listed_decisions(period)), key=lambda e: (e.ts, e.id), reverse=True)[:MAX_EVENTS]
    answers = latest_answers(session, [e.id for e in {*listed, *worst_events.values()}])

    def shown(e):
        return history_event_json(e, answers.get(e.id), tz)

    return {
        "period": period,
        "range": {"from": start_day.isoformat(), "to": end.isoformat()},
        "devices": [{"id": d.id, "name": d.name, "mode": d.mode} for d in devices],
        "counts": counts,
        "previous": previous,
        "hours": hours,
        "top_types": top_types,
        "time_of_day": time_of_day_counts,
        "buckets": {"unit": unit, "items": items},
        "worst_days": [
            {"date": day.isoformat(), "counts": {"Careful": c.get("Careful", 0), "Leave": c.get("Leave", 0)}, "event": shown(worst_events[day])}
            for day, c in worst
        ],
        "events": [shown(e) for e in listed],
        "simulated": any(d.simulated for d in devices),
    }

