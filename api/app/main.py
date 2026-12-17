"""Nafas API: ingest, decision, state for the app, web pages. OpenAPI page at /docs."""
from fastapi import FastAPI

from api.app.settings import get_settings

app = FastAPI(
    title="Nafas API",
    version="0.1.0",
    description="Air-quality decisions (Stay / Careful / Leave) from the Nafas sensor.",
)


@app.get("/health", tags=["system"])
def health() -> dict:
    """Liveness check for docker compose, ECS and the load balancer. No database calls."""
    return {"status": "ok", "env": get_settings().env}
