"""Times: MySQL holds UTC without tzinfo; the API shows them with the device's offset (docs/decisions.md)."""
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

DEFAULT_TIMEZONE = "Asia/Bahrain"


def utcnow() -> datetime:
    """Now in UTC without tzinfo, the way MySQL stores it. Whole seconds: DATETIME rounds fractions, so what we
    return and what we read back later would differ by a second."""
    return datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)


def local(ts: datetime, tz: str | None) -> datetime:
    return ts.replace(tzinfo=timezone.utc).astimezone(ZoneInfo(tz or DEFAULT_TIMEZONE))


def local_iso(ts: datetime, tz: str | None) -> str:
    return local(ts, tz).isoformat(timespec="seconds")
