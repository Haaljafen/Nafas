"""Nafas API: ingest, decision, state for the app, web pages. OpenAPI page at /docs."""
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from api.app import escalation
from api.app.db import session_factory
from api.app.routes import auth, contacts, devices, events, history, ingest, live, me, sos
from api.app.settings import get_settings

# uvicorn only configures its own loggers; give ours (nafas.*) a handler so INFO lines such as the
# per-request processing time reach the container log.
_log = logging.getLogger("nafas")
if not _log.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    _log.addHandler(_handler)
_log.setLevel(logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Runs the "I'm OK" countdown worker for as long as the API is up."""
    task = asyncio.create_task(escalation.worker(session_factory()))
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(
    lifespan=lifespan,
    title="Nafas API",
    version="0.1.0",
    description="Air-quality decisions (Stay / Careful / Leave) from the Nafas sensor.",
)

app.include_router(ingest.router)
app.include_router(auth.router)
app.include_router(me.router)
app.include_router(devices.router)
app.include_router(history.router)
app.include_router(contacts.router)
app.include_router(events.router)
app.include_router(sos.router)
app.include_router(live.router)


@app.get("/health", tags=["system"])
def health() -> dict:
    """Liveness check for docker compose, ECS and the load balancer. No database calls."""
    return {"status": "ok", "env": get_settings().env}
