"""#44: GET /history/summary for every period, read from MySQL, in the shape of history-summary.json."""
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from shapes import example, same_shape
from sqlalchemy.orm import Session

from api.app import summary
from api.app.db import Device, Event, Label, User, get_engine
from api.app.main import app

client = TestClient(app)
BAHRAIN = ZoneInfo("Asia/Bahrain")
END = date(2026, 12, 7)
NULLABLE = {"$.previous", "$.top_types.likely_source", "$.events.answer", "$.events.likely_source",
            "$.worst_days.event.answer", "$.worst_days.event.likely_source"}


def utc(day, hh, mm=0):
    """A local (Bahrain) time as UTC without tzinfo, the way MySQL stores it."""
    local = datetime(day.year, day.month, day.day, hh, mm, tzinfo=BAHRAIN)
    return local.astimezone(timezone.utc).replace(tzinfo=None)


def at(month, day, hh, mm=0):
    return utc(date(2026, month, day), hh, mm)


def add(session, device_id, start, end, decision, type_, source=None, confidence=0.9, simulated=True):
    event = Event(device_id=device_id, ts=start, ended_at=end, type=type_, confidence=confidence, decision=decision,
                  likely_source=source, model_version="rules", simulated=simulated)
    session.add(event)
    session.flush()
    return event


@pytest.fixture
def week(world):
    """The week 1-7 Dec 2026 and the week before, written straight into MySQL (all local Bahrain times)."""
    with Session(get_engine()) as s:
        d = world.device_id
        e = {}
        e["E0"] = add(s, d, at(11, 30, 23), at(12, 1, 1), "Careful", "stuffy")                  # starts the week before, runs into it
        e["E1"] = add(s, d, at(12, 1, 7), at(12, 1, 10), "Stay", "clean")
        e["E2"] = add(s, d, at(12, 1, 10), at(12, 1, 10, 30), "Careful", "stuffy")               # morning
        e["E4"] = add(s, d, at(12, 3, 13), at(12, 3, 13, 30), "Careful", "smell")                # afternoon
        e["E3"] = add(s, d, at(12, 3, 22, 10), at(12, 3, 22, 40), "Leave", "smoke", "bakhoor")   # evening
        e["E5"] = add(s, d, at(12, 5, 23, 30), at(12, 6, 0), "Leave", "dust", confidence=0.8)    # night
        e["E8"] = add(s, d, at(12, 7, 8), at(12, 7, 9), "Stay", "clean")
        e["E6"] = add(s, d, at(12, 7, 20, 15), at(12, 7, 20, 45), "Leave", "smoke", "bakhoor", 0.87)
        e["E7"] = add(s, d, at(12, 7, 20, 45), at(12, 7, 21, 15), "Careful", "smoke")
        e["P1"] = add(s, d, at(11, 25, 9), at(11, 25, 10), "Careful", "stuffy")
        e["P2"] = add(s, d, at(11, 28, 18), at(11, 28, 18, 20), "Careful", "smell")
        e["P3"] = add(s, d, at(11, 30, 12), at(11, 30, 12, 30), "Stay", "clean")
        s.add(Label(event_id=e["E6"].id, user_id=world.user_id, user_answer="smoke", note="Bakhoor in the bedroom", ts=at(12, 7, 20, 17)))
        s.commit()
        ids = {k: v.id for k, v in e.items()}
    return world, ids


def get(world, **params):
    return client.get("/history/summary", params=params, headers=world.headers)


def ids_of(body, key="events"):
    return [int(e["id"].split("-")[1]) for e in body[key]]


# --- the shape, for every period ---

@pytest.mark.parametrize("period", ["day", "week", "month", "quarter", "year", "all"])
def test_every_period_returns_the_shape_of_the_example(week, period):
    world, _ = week
    response = get(world, period=period, end="2026-12-07")
    assert response.status_code == 200, response.text
    same_shape(response.json(), example("history-summary"), nullable=NULLABLE)
    body = response.json()
    assert body["period"] == period and body["range"]["to"] == "2026-12-07" and body["simulated"] is True
    assert body["devices"] == [{"id": world.device_id, "name": "Salon", "mode": "room"}]
    assert set(body["counts"]) == {"Stay", "Careful", "Leave"} and set(body["hours"]) == {"Stay", "Careful", "Leave"}
    assert set(body["time_of_day"]) == {"morning", "afternoon", "evening", "night"}


def test_an_empty_account_still_returns_the_shape(account):
    email, password = account()
    token = client.post("/auth/register", json={"email": email, "password": password}).json()["access_token"]
    for period in ("day", "week", "all"):
        body = client.get("/history/summary", params={"period": period, "end": "2026-12-07"}, headers={"Authorization": f"Bearer {token}"}).json()
        same_shape(body, example("history-summary"), nullable=NULLABLE | {"$.devices", "$.worst_days", "$.events", "$.top_types"})
        assert body["counts"] == {"Stay": 0, "Careful": 0, "Leave": 0} and body["events"] == [] and body["worst_days"] == []
        assert body["devices"] == [] and body["simulated"] is False


# --- week: the numbers ---

def test_week_range_counts_and_previous(week):
    world, _ = week
    body = get(world, period="week", end="2026-12-07").json()
    assert body["range"] == {"from": "2026-12-01", "to": "2026-12-07"}
    assert body["counts"] == {"Stay": 2, "Careful": 3, "Leave": 3}
    assert body["previous"] == {"range": {"from": "2026-11-24", "to": "2026-11-30"}, "counts": {"Stay": 1, "Careful": 3, "Leave": 0}}


def test_hours_are_time_spent_in_each_decision_clipped_to_the_range(week):
    world, _ = week
    body = get(world, period="week", end="2026-12-07").json()
    # Stay 3 h + 1 h; Careful 0.5 + 0.5 + 0.5 and 1 h of E0 that ran into the week; Leave 0.5 x 3
    assert body["hours"] == {"Stay": 4.0, "Careful": 2.5, "Leave": 1.5}


def test_an_open_event_counts_until_now(world):
    now = datetime(2026, 12, 7, 12, 0)                       # UTC
    with Session(get_engine()) as s:
        add(s, world.device_id, datetime(2026, 12, 7, 9, 0), None, "Leave", "smoke")
        s.commit()
        user = s.get(User, world.user_id)
        body = summary.summarize(s, user, "day", date(2026, 12, 7), now=now)
    assert body["hours"]["Leave"] == 3.0 and body["counts"]["Leave"] == 1


def test_top_types_count_careful_and_leave_and_name_the_usual_source(week):
    world, _ = week
    body = get(world, period="week", end="2026-12-07").json()
    assert body["top_types"] == [
        {"type": "smoke", "count": 3, "likely_source": "bakhoor"}, {"type": "dust", "count": 1, "likely_source": None},
        {"type": "smell", "count": 1, "likely_source": None}, {"type": "stuffy", "count": 1, "likely_source": None},
    ]


def test_time_of_day_uses_the_local_start_time(week):
    world, _ = week
    assert get(world, period="week", end="2026-12-07").json()["time_of_day"] == {"morning": 1, "afternoon": 1, "evening": 3, "night": 1}


@pytest.mark.parametrize("hour,minute,expected", [(5, 59, "night"), (6, 0, "morning"), (11, 59, "morning"), (12, 0, "afternoon"),
                                                  (17, 59, "afternoon"), (18, 0, "evening"), (22, 59, "evening"), (23, 0, "night"), (0, 0, "night")])
def test_time_of_day_edges(hour, minute, expected):
    assert summary.time_of_day(hour) == expected


def test_buckets_are_one_item_per_local_day_with_zeros(week):
    world, _ = week
    buckets = get(world, period="week", end="2026-12-07").json()["buckets"]
    assert buckets["unit"] == "day" and [i["start"] for i in buckets["items"]] == [f"2026-12-0{n}" for n in range(1, 8)]
    assert [(i["Careful"], i["Leave"]) for i in buckets["items"]] == [(1, 0), (0, 0), (1, 1), (0, 0), (0, 1), (0, 0), (1, 1)]
    assert all(set(i) == {"start", "Careful", "Leave"} for i in buckets["items"])


def test_worst_days_most_leave_then_most_careful_newer_first_with_the_worst_event(week):
    world, ids = week
    worst = get(world, period="week", end="2026-12-07").json()["worst_days"]
    assert [w["date"] for w in worst] == ["2026-12-07", "2026-12-03", "2026-12-05"]
    assert worst[0]["counts"] == {"Careful": 1, "Leave": 1} and worst[2]["counts"] == {"Careful": 0, "Leave": 1}
    assert [int(w["event"]["id"].split("-")[1]) for w in worst] == [ids["E6"], ids["E3"], ids["E5"]]
    assert worst[0]["event"]["answer"] == {"label": "smoke", "note": "Bakhoor in the bedroom", "answered_at": "2026-12-07T20:17:00+03:00"}
    assert len(get(world, period="month", end="2026-12-07").json()["worst_days"]) == 3


def test_week_events_are_careful_and_leave_newest_first(week):
    world, ids = week
    body = get(world, period="week", end="2026-12-07").json()
    assert ids_of(body) == [ids[k] for k in ("E7", "E6", "E5", "E3", "E4", "E2")]
    assert all(e["decision"] in ("Careful", "Leave") for e in body["events"])
    first = body["events"][1]
    assert first["started_at"] == "2026-12-07T20:15:00+03:00" and first["likely_source"] == "bakhoor" and first["simulated"] is True


# --- day, month, quarter, year, all ---

def test_day_lists_every_event_including_stay(week):
    world, ids = week
    body = get(world, period="day", end="2026-12-07").json()
    assert body["range"] == {"from": "2026-12-07", "to": "2026-12-07"}
    assert body["counts"] == {"Stay": 1, "Careful": 1, "Leave": 1}
    assert ids_of(body) == [ids[k] for k in ("E7", "E6", "E8")]
    assert body["previous"]["range"] == {"from": "2026-12-06", "to": "2026-12-06"}
    assert body["buckets"]["items"] == [{"start": "2026-12-07", "Careful": 1, "Leave": 1}]


def test_month_and_quarter_cover_30_and_90_days(week):
    world, _ = week
    month = get(world, period="month", end="2026-12-07").json()
    assert month["range"] == {"from": "2026-11-08", "to": "2026-12-07"} and month["buckets"]["unit"] == "day" and len(month["buckets"]["items"]) == 30
    assert month["previous"]["range"] == {"from": "2026-10-09", "to": "2026-11-07"}
    assert month["counts"] == {"Stay": 3, "Careful": 6, "Leave": 3}
    quarter = get(world, period="quarter", end="2026-12-07").json()
    assert quarter["range"]["from"] == "2026-09-09" and len(quarter["buckets"]["items"]) == 90
    assert len(quarter["events"]) == 9                       # Careful + Leave only


def test_year_is_365_days_leave_only_with_one_bucket_per_month(week):
    world, ids = week
    body = get(world, period="year", end="2026-12-07").json()
    assert body["range"] == {"from": "2025-12-08", "to": "2026-12-07"}
    assert body["previous"]["range"] == {"from": "2024-12-08", "to": "2025-12-07"} and body["previous"]["counts"] == {"Stay": 0, "Careful": 0, "Leave": 0}
    assert ids_of(body) == [ids["E6"], ids["E5"], ids["E3"]] and all(e["decision"] == "Leave" for e in body["events"])
    assert body["buckets"]["unit"] == "month" and len(body["buckets"]["items"]) == 13
    assert body["buckets"]["items"][0]["start"] == "2025-12-01" and body["buckets"]["items"][-1] == {"start": "2026-12-01", "Careful": 3, "Leave": 3}
    nov = next(i for i in body["buckets"]["items"] if i["start"] == "2026-11-01")
    assert (nov["Careful"], nov["Leave"]) == (3, 0)


def test_all_starts_on_the_first_day_with_data_and_has_no_previous(week):
    world, ids = week
    body = get(world, period="all", end="2026-12-07").json()
    assert body["range"] == {"from": "2026-11-25", "to": "2026-12-07"} and body["previous"] is None
    assert body["buckets"]["unit"] == "month" and [i["start"] for i in body["buckets"]["items"]] == ["2026-11-01", "2026-12-01"]
    assert ids_of(body) == [ids["E6"], ids["E5"], ids["E3"]]


def test_end_defaults_to_today(world):
    body = get(world, period="week").json()
    today = (datetime.now(timezone.utc) + timedelta(hours=3)).date()
    assert body["range"]["to"] == today.isoformat() and body["range"]["from"] == (today - timedelta(days=6)).isoformat()


def test_a_range_with_no_data_is_quiet(week):
    world, _ = week
    body = get(world, period="week", end="2026-06-30").json()
    assert body["counts"] == {"Stay": 0, "Careful": 0, "Leave": 0} and body["events"] == [] and body["worst_days"] == []
    assert body["top_types"] == [] and body["hours"] == {"Stay": 0.0, "Careful": 0.0, "Leave": 0.0}


# --- limits, several devices, other people ---

def test_events_are_capped_at_100_newest_first(world):
    with Session(get_engine()) as s:
        for i in range(120):
            start = at(12, 6, 0) + timedelta(minutes=10 * i)
            add(s, world.device_id, start, start + timedelta(minutes=5), "Careful", "stuffy")
        s.commit()
    body = get(world, period="week", end="2026-12-07").json()
    assert len(body["events"]) == 100 and body["counts"]["Careful"] == 120
    starts = [e["started_at"] for e in body["events"]]
    assert starts == sorted(starts, reverse=True)


def test_every_device_of_the_user_is_counted(week):
    world, _ = week
    other = "pytest-kitchen-" + world.device_id[-6:]
    with Session(get_engine()) as s:
        s.add(Device(id=other, user_id=world.user_id, name="Kitchen", mode="on_the_go", simulated=False))
        s.flush()
        add(s, other, at(12, 4, 9), at(12, 4, 9, 30), "Leave", "smell", simulated=False)
        s.commit()
    try:
        body = get(world, period="week", end="2026-12-07").json()
        assert body["counts"]["Leave"] == 4 and {d["id"] for d in body["devices"]} == {world.device_id, other}
        assert next(d for d in body["devices"] if d["id"] == other)["mode"] == "on_the_go"
        assert any(e["type"] == "smell" and e["decision"] == "Leave" for e in body["events"])
    finally:
        with Session(get_engine()) as s:
            s.delete(s.get(Device, other))
            s.commit()


def test_nobody_sees_someone_elses_events(week, account):
    email, password = account()
    token = client.post("/auth/register", json={"email": email, "password": password}).json()["access_token"]
    body = client.get("/history/summary", params={"period": "all", "end": "2026-12-07"}, headers={"Authorization": f"Bearer {token}"}).json()
    assert body["counts"] == {"Stay": 0, "Careful": 0, "Leave": 0} and body["events"] == []


@pytest.mark.parametrize("params", [{}, {"period": "decade"}, {"period": "week", "end": "tomorrow"}, {"period": "week", "end": "2026-02-30"}])
def test_bad_requests_are_refused(world, params):
    assert get(world, **params).status_code == 422


def test_it_needs_sign_in():
    assert client.get("/history/summary", params={"period": "week"}).status_code == 401
