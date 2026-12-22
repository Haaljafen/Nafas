"""
Decision engine: pollution type + confidence + profile -> Stay / Careful / Leave, with a reason and advice.

Pure functions, no I/O (events and Redis are written by ingest). Shapes follow
contract/api-examples/device-state*.json; level thresholds are the table in
contract/api-examples/README.md.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

RISK = {"clean": 0, "stuffy": 1, "smell": 1, "dust": 2, "smoke": 2}
DECISION_BY_RISK = {0: "Stay", 1: "Careful", 2: "Leave"}

MIN_CONFIDENCE = 0.6        # below this: cap the risk at Careful and ask the user
SENSITIVE_PM25 = 35         # a sensitive profile goes to Leave above this PM2.5

# "Rising" (decided 2026-12-17): the two numbers already in the rule baseline, and CO2 against the previous report.
RISING_PM25_RISE = 25       # ug/m3 per minute
RISING_VOC_RISE = 100       # index points per minute
RISING_CO2_PPM = 50         # ppm above the previous report

# English fallbacks for the codes in contract/api-examples/README.md (the app translates the codes).
REASONS = {
    "air_clean": "The air is clean",
    "co2_high": "CO2 is high",
    "pm_rising": "Fine particles are rising fast",
    "pm_high": "Fine particles are high",
    "dust_high": "There is a lot of dust in the air",
    "gas_high": "Gas or a strong smell is in the air",
}
ADVICE = {
    "none_needed": "Nothing to do right now. Nafas keeps watching",
    "ventilate": "Open a window or step out for fresh air",
    "leave_room_inhaler": "Leave the room and keep your inhaler ready",
    "close_windows": "Close windows and doors, and keep your inhaler close",
    "avoid_source": "Move away from the smell and let fresh air in",
}
REASON_BY_TYPE = {"clean": "air_clean", "stuffy": "co2_high", "smell": "gas_high", "dust": "dust_high", "smoke": "pm_high"}
ADVICE_BY_TYPE = {"clean": "none_needed", "stuffy": "ventilate", "smell": "avoid_source", "dust": "close_windows", "smoke": "close_windows"}


def level_pm25(v: float) -> str:
    return "good" if v <= 35 else "moderate" if v <= 75 else "high"


def level_voc(v: float) -> str:
    return "good" if v <= 150 else "moderate" if v <= 250 else "high"


def level_co2(v: float) -> str:
    return "good" if v < 1000 else "moderate" if v <= 1500 else "high"


def rising_flags(props: dict, previous_co2: float | None) -> dict:
    return {
        "pm25": props["pm25_rise"] > RISING_PM25_RISE,
        "voc": props["voc_rise"] > RISING_VOC_RISE,
        "co2": previous_co2 is not None and props["co2"] - previous_co2 > RISING_CO2_PPM,
    }


def levels_of(props: dict) -> dict:
    return {"pm25": level_pm25(props["pm25"]), "voc": level_voc(props["voc"]), "co2": level_co2(props["co2"])}


@dataclass(frozen=True)
class Decision:
    decision: str            # Stay | Careful | Leave
    risk: int                # 0 | 1 | 2
    type: str
    confidence: float
    reason_code: str
    advice_code: str
    ask_user: bool           # confidence too low: ask "What do you see or smell?"
    levels: dict
    rising: dict

    @property
    def reason(self) -> str:
        return REASONS[self.reason_code]

    @property
    def advice(self) -> str:
        return ADVICE[self.advice_code]


def decide(props: dict, label: str, confidence: float, sensitive: bool = False, previous_co2: float | None = None) -> Decision:
    """props = the report's properties; label, confidence = from the classifier; sensitive = the user's profile."""
    risk = RISK[label]
    uplifted = sensitive and props["pm25"] > SENSITIVE_PM25 and risk < 2
    if uplifted:
        risk = 2
    ask_user = confidence < MIN_CONFIDENCE
    if ask_user:
        risk = min(risk, 1)
    decision = DECISION_BY_RISK[risk]

    rising = rising_flags(props, previous_co2)

    if label == "smoke":
        reason = "pm_rising" if rising["pm25"] else "pm_high"
    elif uplifted and risk == 2:
        reason = "pm_high"
    else:
        reason = REASON_BY_TYPE[label]

    if decision == "Leave" and (label == "smoke" or uplifted):
        advice = "leave_room_inhaler"
    else:
        advice = ADVICE_BY_TYPE[label]

    return Decision(
        decision=decision, risk=risk, type=label, confidence=confidence,
        reason_code=reason, advice_code=advice, ask_user=ask_user,
        levels={"pm25": level_pm25(props["pm25"]), "voc": level_voc(props["voc"]), "co2": level_co2(props["co2"])},
        rising=rising,
    )


def public_id(prefix: str, number: int) -> str:
    """Ids are numbers in MySQL and prefixed strings in the API (evt-12)."""
    return f"{prefix}-{number}"


def device_state(d: Decision, props: dict, ts: datetime, device: dict, event_id: int | None, model_version: str) -> dict:
    """The body of GET /devices/{id}/state (device-state.json). ts is UTC; times are shown in the device's zone."""
    local = ts.replace(tzinfo=timezone.utc).astimezone(ZoneInfo(device.get("timezone") or "Asia/Bahrain"))
    return {
        "event_id": public_id("evt", event_id) if event_id and d.decision != "Stay" else None,
        "decision": d.decision,
        "type": d.type,
        "likely_source": None,  # no rule for it yet (bakhoor / vape / cooking / perfume)
        "confidence": d.confidence,
        "reason_code": d.reason_code,
        "reason": d.reason,
        "advice_code": d.advice_code,
        "advice": d.advice,
        "readings": {k: props[k] for k in ("pm25", "pm10", "voc", "nox", "co2")},
        "levels": d.levels,
        "rising": d.rising,
        "device": {"id": device["id"], "name": device["name"], "online": True},
        "model_version": model_version,
        "simulated": props["simulated"],
        "updated_at": local.isoformat(timespec="seconds"),
    }
