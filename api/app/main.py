"""Nafas API: ingest, decision, state for the app, web pages. OpenAPI page at /docs."""
import logging

from fastapi import FastAPI

from api.app.routes import contacts, ingest
from api.app.settings import get_settings

# uvicorn only configures its own loggers; give ours (nafas.*) a handler so INFO lines such as the
# per-request processing time reach the container log.
_log = logging.getLogger("nafas")
if not _log.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    _log.addHandler(_handler)
_log.setLevel(logging.INFO)

app = FastAPI(
    title="Nafas API",
    version="0.1.0",
    description="Air-quality decisions (Stay / Careful / Leave) from the Nafas sensor.",
)

app.include_router(ingest.router)
app.include_router(contacts.router)


@app.get("/health", tags=["system"])
def health() -> dict:
    """Liveness check for docker compose, ECS and the load balancer. No database calls."""
    return {"status": "ok", "env": get_settings().env}
