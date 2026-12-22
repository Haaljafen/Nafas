"""
Every outgoing alert goes through send_alert(channel, to, message) (AGENTS.md, local-first rule 4).

ALERT_MODE=console only logs (and keeps the last messages in `outbox`, for tests and /demo).
ALERT_MODE=cloud will send through SMN (email) and Message & SMS; that part is the cloud task (#9).

Nafas never calls 999 by itself: send_alert refuses an emergency number as a recipient, so no code path
can message or dial one. The one-tap call button in the app and on the live page is the only route to 999,
and a person taps it.
"""
import logging
import re
from collections import deque
from dataclasses import dataclass

from api.app.settings import get_settings

log = logging.getLogger("nafas.alerts")

CHANNELS = ("sms", "email")
EMERGENCY_NUMBERS = frozenset({"999", "112", "911", "995", "996", "997", "998"})

# The last messages sent in console mode, newest last. Not a log of record (alerts are rows in MySQL).
outbox: deque["AlertResult"] = deque(maxlen=200)


class AlertError(Exception):
    """The alert could not be delivered."""


class EmergencyNumberError(ValueError):
    """Nafas never contacts an emergency number by itself."""


@dataclass(frozen=True)
class AlertResult:
    channel: str       # how it went out: "console" in console mode, else the channel asked for
    asked_channel: str
    to: str
    message: str


def is_emergency_number(to: str) -> bool:
    digits = re.sub(r"\D", "", to or "")
    return digits in EMERGENCY_NUMBERS or (digits.startswith("00") and digits[2:] in EMERGENCY_NUMBERS)


def send_alert(channel: str, to: str, message: str) -> AlertResult:
    """Sends one message to one recipient. Raises AlertError when it cannot be delivered."""
    if channel not in CHANNELS:
        raise ValueError(f"unknown alert channel {channel!r}; use one of {CHANNELS}")
    if not to or not to.strip():
        raise ValueError("an alert needs a recipient")
    if is_emergency_number(to):
        raise EmergencyNumberError("Nafas never contacts an emergency number by itself")

    mode = get_settings().alert_mode
    if mode == "console":
        result = AlertResult(channel="console", asked_channel=channel, to=to, message=message)
        outbox.append(result)
        log.info("ALERT [console] %s to %s: %s", channel, to, message.replace("\n", " | "))
        return result
    raise AlertError(f"ALERT_MODE={mode!r}: delivery through SMN / Message & SMS is not built yet (cloud task #9)")
