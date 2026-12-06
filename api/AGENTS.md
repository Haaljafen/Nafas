# api/ — Nafas API and decision engine

Owner: Hajar. Python 3.11, FastAPI, SQLAlchemy, redis-py, pydantic. Runs in Docker on ECS.

## Rules
- Write the OpenAPI spec (FastAPI `/docs`) before the app needs an endpoint; the app is built against it.
- `POST /ingest/iotda` accepts IoTDA's HTTP push wrapper (see `contract/README.md`). Validate the inner properties against `contract/payload.schema.json`.
- Feature and rule code is imported from `ml/` (`ml.features`, `ml.rules`). Never copy it here.
- Decision engine: `RISK = {clean:0, stuffy:1, smell:1, dust:2, smoke:2}`; sensitive profile and pm25 > 35 → risk 2; confidence < 0.6 → cap risk at 1 and ask the user. Output `Stay | Careful | Leave` plus a reason.
- Live state goes to Redis `dev:{id}` (hash); history to MySQL. Escalations use Redis sorted set `escalate` (score = deadline).
- Every alert goes through `send_alert(channel, to, message)` in `api/app/alerts.py`. With `ALERT_MODE=console` it only logs.
- Keep `/ingest/iotda` under 500 ms. Log the processing time of each request.
- Config only from env vars (`.env.example`).

## Layout (planned)
```
api/
  app/main.py        FastAPI app + routers
  app/routes/        ingest, auth, devices, events, contacts, live, demo
  app/decision.py    decision engine
  app/alerts.py      send_alert + escalation worker
  app/db.py, cache.py, settings.py
  tests/
  Dockerfile, requirements.txt
```

## Endpoints
POST /ingest/iotda · POST /auth/register · POST /auth/login · PUT /me/profile · POST /devices · GET /devices/{id}/state · GET /devices/{id}/history · POST /events/{id}/label · POST /devices/{id}/ok · POST /devices/{id}/sos · GET/POST/DELETE /contacts · POST /contacts/optin · GET /live/{token} · GET /demo · GET /health
