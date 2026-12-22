"""POST /auth/register and POST /auth/login: the same response (auth-login.json)."""
import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from api.app.accounts import get_profile, get_settings_row, user_json
from api.app.auth import TOKEN_DAYS, hash_password, make_token, verify_password
from api.app.db import User, get_session
from api.app.settings import get_settings

router = APIRouter(tags=["auth"])

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class Credentials(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip().lower()
        if not EMAIL.match(v):
            raise ValueError("email is not valid")
        return v


class NewAccount(Credentials):
    password: str = Field(min_length=8, max_length=128)


def session_response(user: User, session: Session) -> dict:
    if not get_settings().jwt_secret:
        raise HTTPException(503, "sign-in is not configured (JWT_SECRET)")
    return {
        "access_token": make_token(user.id),
        "token_type": "bearer",
        "expires_in": TOKEN_DAYS * 86400,
        "user": user_json(user, get_profile(session, user.id)),
    }


@router.post("/auth/register")
def register(body: NewAccount, session: Session = Depends(get_session)) -> dict:
    if session.scalar(select(User.id).where(User.email == body.email)):
        raise HTTPException(409, "an account with this email already exists")
    user = User(email=body.email, password_hash=hash_password(body.password))
    session.add(user)
    try:
        session.flush()
    except IntegrityError:  # two sign-ups with the same email at once
        session.rollback()
        raise HTTPException(409, "an account with this email already exists")
    get_settings_row(session, user)
    session.commit()
    return session_response(user, session)


@router.post("/auth/login")
def login(body: Credentials, session: Session = Depends(get_session)) -> dict:
    user = session.scalar(select(User).where(User.email == body.email))
    if not verify_password(body.password, user.password_hash if user else None) or user is None:
        raise HTTPException(401, "wrong email or password")
    return session_response(user, session)
