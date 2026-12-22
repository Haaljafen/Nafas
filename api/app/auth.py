"""
Who is calling: a signed bearer token whose `sub` is the user id. /auth/register and /auth/login (their own task)
will issue these with make_token(); every route that touches a user's data depends on current_user().
With no JWT_SECRET configured nothing is accepted.
"""
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from api.app.db import User, get_session
from api.app.settings import get_settings

ALGORITHM = "HS256"
TOKEN_DAYS = 30


def make_token(user_id: int) -> str:
    secret = get_settings().jwt_secret
    if not secret:
        raise RuntimeError("JWT_SECRET is not set")
    exp = datetime.now(timezone.utc) + timedelta(days=TOKEN_DAYS)
    return jwt.encode({"sub": str(user_id), "exp": exp}, secret, algorithm=ALGORITHM)


def current_user(authorization: str | None = Header(default=None), session: Session = Depends(get_session)) -> User:
    secret = get_settings().jwt_secret
    scheme, _, token = (authorization or "").partition(" ")
    if not secret or scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "sign in first", headers={"WWW-Authenticate": "Bearer"})
    try:
        user_id = int(jwt.decode(token, secret, algorithms=[ALGORITHM])["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(401, "invalid or expired token", headers={"WWW-Authenticate": "Bearer"})
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(401, "unknown user", headers={"WWW-Authenticate": "Bearer"})
    return user
