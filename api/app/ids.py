"""Ids are numbers in MySQL and prefixed strings in the API (evt-12, ct-7, usr-1, ans-3, sos-9)."""
import re

from fastapi import HTTPException


def public_id(prefix: str, number: int) -> str:
    return f"{prefix}-{number}"


def parse_id(prefix: str, value: str, what: str = "record") -> int:
    """`evt-12` -> 12. Anything else is a 404, the same as an id that does not exist."""
    match = re.fullmatch(rf"{re.escape(prefix)}-(\d+)", value or "")
    if not match:
        raise HTTPException(404, f"no such {what}")
    return int(match.group(1))
