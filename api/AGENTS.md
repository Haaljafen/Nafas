# api/ — Nafas API and decision engine

Python 3.11, FastAPI, SQLAlchemy, redis-py, pydantic. Runs in Docker on ECS.

## Rules
- Write the OpenAPI spec (FastAPI `/docs`) before the app needs an endpoint; the app is built against it.
- `POST /ingest/iotda` accepts IoTDA's HTTP push wrapper (see `contract/README.md`). Validate the inner properties against `contract/payload.schema.json`.
- Feature and rule code is imported from `ml/` (`ml.features`, `ml.rules`). Never copy it here.
- Decision engine: `RISK = {clean:0, stuffy:1, smell:1, dust:2, smoke:2}`; sensitive profile and pm25 > 35 → risk 2; confidence < 0.6 → cap risk at 1 and ask the user. Output `Stay | Careful | Leave` plus a reason.
- Live state goes to Redis `dev:{id}` (hash: the latest readings, `ts`, `ask_user`, and `state` = the device-state JSON); history to MySQL. Escalations use Redis sorted set `escalate` (score = deadline).
- Every alert goes through `send_alert(channel, to, message)` in `api/app/alerts.py`. With `ALERT_MODE=console` it only logs.
- Keep `/ingest/iotda` under 500 ms. Log the processing time of each request.
- Config only from env vars (`.env.example`).

## Layout (planned)
```
api/
  app/main.py        FastAPI app + routers
  app/routes/        ingest, auth, devices, events, contacts, live, demo
  app/decision.py    decision engine
  app/alerts.py      send_alert (console mode; never contacts 999)
  app/escalation.py  the 2-minute "I'm OK" countdown, SOS, live links, background worker
  app/auth.py        passwords (scrypt), bearer tokens, current_user
  app/accounts.py    the user, profile and settings as the API shows them
  app/history.py     local days, time spent in each decision, history list items
  app/summary.py     GET /history/summary (statistics for History and the doctor report)
  app/ids.py         evt-12 style ids
  app/pages.py       small bilingual HTML pages (opt-in, live link)
  app/db.py, cache.py, settings.py
  tests/
  Dockerfile, requirements.txt
```

## Endpoints
Request and response shapes: one example file per endpoint in `contract/api-examples/` (the README there is the source of truth; keep this list in step with it).

| Endpoint | Example |
|---|---|
| `GET /health` | — |
| `POST /ingest/iotda` | IoTDA push wrapper (`contract/README.md`) |
| `POST /auth/register`, `POST /auth/login` | auth-login.json |
| `PUT /me/profile` | me.json |
| `GET /me/settings`, `PUT /me/settings` | settings.json |
| `POST /devices`, `GET /devices/{id}` | device.json |
| `GET /devices/{id}/state` | device-state.json, device-state-stay.json, device-state-careful.json |
| `GET /devices/{id}/history?date=YYYY-MM-DD` | history.json |
| `GET /history/summary?period=day\|week\|month\|quarter\|year\|all&end=YYYY-MM-DD` | history-summary.json |
| `POST /devices/{id}/answers` | answer.json |
| `GET /events/{id}` | event.json |
| `POST /events/{id}/ok` | event-ok.json |
| `POST /events/{id}/feedback` | feedback.json |
| `POST /sos` | sos.json |
| `GET /contacts` | contacts.json |
| `POST /contacts`, `POST /contacts/{id}/resend` | contact.json |
| `POST /contacts/optin`, `POST /contacts/optout`, `GET /contacts/optin?token=` | — (the link in the confirmation SMS is the GET page; its buttons post; #23) |
| `GET /live/{token}`, `GET /live/{token}/state` | — (web page and its JSON, #24) |
| `GET /demo` | — (web page, `web/`) |
