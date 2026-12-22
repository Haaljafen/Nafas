"""The user as the API shows them (me.json, auth-login.json `user`) and the profile / settings rows behind them."""
from datetime import time

from sqlalchemy.orm import Session

from api.app.db import Profile, User, UserSettings
from api.app.ids import public_id

# "Sensitive conditions get earlier warnings" (contract README): any condition except `none` makes the profile sensitive.
SENSITIVE_CONDITIONS = frozenset({"asthma", "allergy", "copd", "child"})


def is_sensitive(condition: str | None) -> bool:
    return condition in SENSITIVE_CONDITIONS


def profile_details(profile: Profile | None) -> dict | None:
    """The optional details (me.json `profile`); None until the user gives some. Unset fields are left out."""
    if profile is None:
        return None
    triggers = sorted(profile.triggers) if isinstance(profile.triggers, (set, frozenset)) else (
        [t for t in (profile.triggers or "").split(",") if t])
    given = {
        "for": profile.for_whom, "severity": profile.severity, "has_reliever": profile.has_reliever,
    }
    if all(v is None for v in given.values()) and not triggers and profile.notes is None:
        return None
    return {**{k: v for k, v in given.items() if v is not None}, "triggers": triggers, "notes": profile.notes}


def user_json(user: User, profile: Profile | None) -> dict:
    return {
        "id": public_id("usr", user.id),
        "email": user.email,
        "condition": profile.condition if profile else None,
        "language": user.language,
        "profile": profile_details(profile),
    }


def get_profile(session: Session, user_id: int) -> Profile | None:
    return session.get(Profile, user_id)


def get_settings_row(session: Session, user: User) -> UserSettings:
    """The user's settings; created with the defaults on first use."""
    row = session.get(UserSettings, user.id)
    if row is None:
        row = UserSettings(user_id=user.id, night_mode=True, night_start=time(22, 0), night_end=time(6, 0),
                           dim_device_light=True, night_serious_only=True, morning_summary=True)
        session.add(row)
        session.flush()
    return row


def settings_json(user: User, row: UserSettings) -> dict:
    return {
        "language": user.language,
        "night_mode": bool(row.night_mode),
        "night_start": row.night_start.strftime("%H:%M"),
        "night_end": row.night_end.strftime("%H:%M"),
        "dim_device_light": bool(row.dim_device_light),
        "night_serious_only": bool(row.night_serious_only),
        "morning_summary": bool(row.morning_summary),
    }
