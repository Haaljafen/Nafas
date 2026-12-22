"""GET /history/summary: History (Day / Week / Month / Year / All) and the doctor report (history-summary.json)."""
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from api.app.auth import current_user
from api.app.db import User, get_session
from api.app.summary import summarize

router = APIRouter(tags=["history"])


@router.get("/history/summary")
def history_summary(
    period: Literal["day", "week", "month", "quarter", "year", "all"],
    end: date | None = Query(default=None, description="Last local day of the range, YYYY-MM-DD; today when omitted"),
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Statistics over all the signed-in user's devices. Rolling ranges of 1, 7, 30, 90 and 365 days end on `end`;
    `all` starts on the first day with data."""
    return summarize(session, user, period, end)
