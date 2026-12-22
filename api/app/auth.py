"""
Who is calling: a signed bearer token whose `sub` is the user id. /auth/register and /auth/login (their own task)
will issue these with make_token(); every route that touches a user's data depends on current_user().
With no JWT_SECRET configured nothing is accepted.
"""
import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from api.app.db import User, get_session
from api.app.settings import get_settings

ALGORITHM = "HS256"
TOKEN_DAYS = 30


SCRYPT = {"n": 2**14, "r": 8, "p": 1}


def hash_password(password: str) -> str:
    """scrypt with a random salt, stored as scrypt$n$r$p$salt$hash (all hex), at most 255 characters."""
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, dklen=32, **SCRYPT)
    return f"scrypt${SCRYPT['n']}${SCRYPT['r']}${SCRYPT['p']}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    """Always does the same work, also for an unknown user (stored=None), so timing does not reveal who has an account."""
    try:
        _, n, r, p, salt, digest = (stored or "").split("$")
        expected = bytes.fromhex(digest)
        actual = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=int(n), r=int(r), p=int(p), dklen=len(expected))
        return hmac.compare_digest(actual, expected) and stored is not None
    except ValueError:
        hashlib.scrypt(password.encode(), salt=b"\0" * 16, dklen=32, **SCRYPT)
        return False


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
