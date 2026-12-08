# AGENTS.md — Nafas

Instructions for AI coding agents (Claude Code, Kiro, CodeArts Agent, Copilot, Cursor) and for humans new to the repo.
Read this file fully before changing code. Each folder may have its own `AGENTS.md` with extra rules; the closest one wins.

Any AI agent: this file is the source of truth; tool-specific files only point here (CLAUDE.md, .kiro/steering/, .github/copilot-instructions.md, GEMINI.md, .cursor/rules/nafas.mdc, .windsurfrules; Codex reads this file directly).

## What Nafas is

A small air sensor + app that tells people with asthma whether the air around them is safe.
It names the **pollution type** (dust, smoke/mist, smell/gas, stuffy room, or clean) and gives **one decision**:
**Stay / Careful / Leave**, with the reason and what to do, in Arabic and English.
Users answer "What do you see or smell?" and each answer becomes a training label (human-in-the-loop).

Entry for the 11th Huawei ICT Competition, Innovation track, Topic 1: AI applications on Huawei Cloud.
National round: 6–7 Jan 2027. The entry must be **fully functional and deployed on Huawei Cloud**.

## Architecture (data flow)

```
ESP32-C3 device  (or simulator/ until hardware arrives)
   │  MQTT/TLS, JSON summary every 30–60 s (at once when red)
   ▼
IoTDA  ──HTTP push──►  Nafas API on ECS (FastAPI, Docker)
                          ├─ features → classify (rules, then ModelArts-trained model from OBS)
                          ├─ decide: Stay / Careful / Leave
                          ├─ Redis (DCS): live state per device
                          ├─ MySQL (RDS): history, events, labels, users, contacts
                          └─ alerts: in-app (open app) → SMN email → Message & SMS; push optional later
React Native app  ◄── polls /devices/{id}/state every 3 s while open (iPhone first)
Web pages (live link for contacts, /demo for judges) served by the API
```

## Local first, cloud later

We develop against local stand-ins and switch to Huawei Cloud by changing `.env` only.

| Cloud service | Local stand-in (docker-compose.yml) |
|---|---|
| IoTDA | Mosquitto + `infra/local-bridge` (forwards to the API in IoTDA's HTTP push format) |
| ECS | your laptop |
| RDS for MySQL | `mysql:8.0` |
| DCS for Redis | `redis:7` |
| OBS | local folder `DATA_DIR` (./data); ModelArts jobs map OBS to local paths |
| ModelArts | `python ml/train.py` locally, same script |
| SMN / SMS (push optional later) | `send_alert()` logs to console |

Rules that keep the switch cheap:
1. Every host, port, key and password comes from environment variables (see `.env.example`). Never hard-code them.
2. Use the same MQTT topic and JSON format as IoTDA, even on Mosquitto.
3. `ml/train.py` takes input/output paths as arguments so it runs locally and as a ModelArts job unchanged.
4. All outgoing alerts go through one function, `send_alert(channel, to, message)`.
5. Same versions locally and in the cloud: MySQL 8.0, Redis 7, Python 3.11.

## The contract

`contract/payload.schema.json` is the message the device sends. Firmware, simulator, API and ML all depend on it.
Whoever owns the task decides. Record contract changes in docs/decisions.md and mention them in the commit message so the team sees them.

`contract/api-examples/` holds one example JSON response per API endpoint. The app's mock data reads these files, and the API must return the same shapes. Same rule: Whoever owns the task decides. Record contract changes in docs/decisions.md and mention them in the commit message so the team sees them.

## Hard rules

- **Huawei Cloud only** for deployment. No Firebase, Supabase, AWS, Vercel, Netlify or other clouds. (Disqualification risk.)
- **Simulated data is always labelled.** Every reading, event and metric from the simulator carries `simulated: true`, and the app/demo shows a "Simulated" badge. Never report simulated accuracy as real.
- **Nafas never calls 999 by itself.** It shows a one-tap call button; a person decides. Contacts get alerts only after they opt in.
- **No secrets in git.** `.env` is ignored; only `.env.example` with placeholders is committed.
- **Bilingual.** Every user-facing string exists in English and Arabic (RTL). No hard-coded UI text.
- **Decision words are exactly** `Stay`, `Careful`, `Leave` (Arabic in the app's translation files).
- **Pollution classes are exactly** `clean`, `dust`, `smoke`, `smell`, `stuffy`.
- **The doctor report is informational, not a diagnosis.** It says so on every page, and only the user shares it (nothing is sent by itself).

## Tech choices (already decided)

- Device: ESP32-C3, PMSA003 (particles), SGP41 (VOC/NOx index), SCD40 (CO₂, temp, humidity). Wi-Fi main, BLE backup.
- API: Python 3.11, FastAPI, SQLAlchemy (MySQL), redis-py, pydantic. Runs in Docker.
- ML: scikit-learn `DecisionTreeClassifier(max_depth=6, class_weight="balanced")`, rule baseline first.
  Evaluation holds out whole test sessions (never random rows). Target ≥ 85% per class.
- App: React Native with Expo **dev build** (not Expo Go), i18next. **iPhone first** (the whole team uses iPhones): develop on the iOS simulator; demo at the national round on a real iPhone installed from Xcode with a free personal Apple ID (the install expires after 7 days, so reinstall within 7 days of the demo).
  Alerts show loudly while the app is open; contacts still get SMS/email from the server.
  **Optional, later:** closed-app push (paid Apple Developer account / APNs; Huawei Push Kit only if we add Android), an Android APK (decide after nationals), store publishing. Keep the code cross-platform so these stay possible.
- Targets: event → alert ≤ 60 s; API processing < 500 ms per reading.

## Repo layout

```
contract/    device payload schema, IoTDA device model, api-examples/ (example API responses = app mock data)
simulator/   synthetic data generator + virtual device + scenario scripts
ml/          features.py, rules.py, train.py, evaluate.py (shared with api/)
api/         FastAPI app, decision engine, alerts, tests, Dockerfile
web/         live-link page and /demo dashboard (served by api/)
app/         React Native app
infra/       docker-compose helpers, schema.sql, local-bridge, nafas-provision skill (agent prompts + KooCLI)
firmware/    ESP32-C3 code (after hardware arrives)
docs/        plan, decisions, evidence log, metrics
```

## How we work

- Tasks live on the GitHub Project **Nafas Board** as issues. No fixed roles: anyone takes any task whose "Blocked by" issues are closed. Assign yourself, move it to In Progress.
- Push to `main` directly or via a short branch you merge yourself. No review step; **CI tests are the gate** — don't push red.
- Close the issue from the commit: `Closes #12`.
- Commit messages: `area: what changed` (e.g. `api: add decision engine`, `app: home status card`).
- If you used an AI agent for something notable (provisioning, code generation, a bug fix), add a line to `docs/evidence.md`. The judges score this.

## Commands

```bash
source .venv/bin/activate       # always use the project venv (Python 3.11), never system python3
cp .env.example .env            # first time only
docker compose up -d            # MySQL, Redis, Mosquitto
docker compose ps               # check they are healthy
pytest                          # run all Python tests (api/, ml/, simulator/)
```
App commands are in `app/README.md` once the project is created.

## When unsure

Check `docs/plan.md` and `docs/decisions.md` first. If a choice is still open, pick the simplest option that keeps the rules above, and write it in `docs/decisions.md`.
