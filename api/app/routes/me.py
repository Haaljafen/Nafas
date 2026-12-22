"""The signed-in user: PUT /me/profile (me.json) and GET / PUT /me/settings (settings.json)."""
import re
from datetime import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from api.app.accounts import get_profile, get_settings_row, is_sensitive, settings_json, user_json
from api.app.auth import current_user
from api.app.db import Profile, User, get_session

router = APIRouter(tags=["me"])

Trigger = Literal["dust", "smoke", "perfume", "cooking", "cold_air", "other"]


class ProfileDetails(BaseModel):
    """me.json `profile`. Every field is optional; there is no field for medication names or doses."""
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    for_whom: Literal["self", "child", "other"] | None = Field(default=None, alias="for")
    severity: Literal["mild", "moderate", "severe"] | None = None
    triggers: list[Trigger] | None = None
    has_reliever: bool | None = None
    notes: str | None = Field(default=None, max_length=200)

    @field_validator("notes")
    @classmethod
    def _notes(cls, v: str | None) -> str | None:
        return (v or "").strip() or None


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    condition: Literal["asthma", "allergy", "copd", "child", "none"] | None = None
    profile: ProfileDetails | None = None


@router.put("/me/profile")
def update_profile(body: ProfileUpdate, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    """Any subset of {condition, profile}. `profile: null` clears the details; a `profile` object replaces them."""
    row = get_profile(session, user.id)
    if row is None:
        row = Profile(user_id=user.id, is_sensitive=False)
        session.add(row)
    given = body.model_fields_set
    if "condition" in given and body.condition is not None:
        row.condition = body.condition
        row.is_sensitive = is_sensitive(body.condition)  # the decision engine reads this
    if "profile" in given:
        details = body.profile
        row.for_whom = details.for_whom if details else None
        row.severity = details.severity if details else None
        row.triggers = set(details.triggers) if details and details.triggers else None
        row.has_reliever = details.has_reliever if details else None
        row.notes = details.notes if details else None
    session.commit()
    return user_json(user, row)


TIME = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")


class SettingsPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    language: Literal["en", "ar"] | None = None
    night_mode: bool | None = None
    night_start: str | None = None
    night_end: str | None = None
    dim_device_light: bool | None = None
    night_serious_only: bool | None = None
    morning_summary: bool | None = None

    @field_validator("night_start", "night_end")
    @classmethod
    def _time(cls, v: str | None) -> str | None:
        if v is not None and not TIME.match(v):
            raise ValueError("use HH:MM, like 22:00")
        return v


@router.get("/me/settings")
def get_my_settings(user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    row = get_settings_row(session, user)
    session.commit()
    return settings_json(user, row)


@router.put("/me/settings")
def put_my_settings(body: SettingsPatch, user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    """Any subset; the whole object comes back. A field sent as null is refused, not ignored."""
    row = get_settings_row(session, user)
    patch = body.model_dump(exclude_unset=True)
    if any(v is None for v in patch.values()):
        raise HTTPException(422, "a setting cannot be null")
    if "language" in patch:
        user.language = patch.pop("language")
    for key in ("night_start", "night_end"):
        if key in patch:
            hh, mm = patch[key].split(":")
            patch[key] = time(int(hh), int(mm))
    for key, value in patch.items():
        setattr(row, key, value)
    session.commit()
    return settings_json(user, row)
