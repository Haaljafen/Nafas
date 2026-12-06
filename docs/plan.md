# Nafas software plan (short version)

Full plan with data model, API and risks: the "Nafas – Software Plan" doc (ask Hajar for the link).
Tasks: GitHub Project **Nafas Board** (32 issues, 4 weekly milestones).

## Goal
By the national round (6–7 Jan 2027) Nafas runs end to end on Huawei Cloud: reading in → pollution type → Stay / Careful / Leave in the app → "What do you smell?" answer saved → alert to a contact.

## Core idea
A **virtual device** (`simulator/`) sends exactly what the ESP32 will send. Everything after IoTDA is built on it. When the hardware arrives, only the sender changes.
We develop locally (docker-compose) and switch to Huawei Cloud by changing `.env`.

## Weeks
| Week | Done when |
|---|---|
| 1 · 7–13 Dec | A simulated reading travels end to end into Redis within 60 s |
| 2 · 14–20 Dec | A scenario gives the right Stay / Careful / Leave in the app |
| 3 · 21–27 Dec | No "I'm OK" → a contact gets the live link |
| 4 · 28 Dec–3 Jan | Full demo runs 3 times without fixes; video recorded |
| 4–5 Jan | Freeze and rehearse |

## Roles
| Person | Owns |
|---|---|
| Hajar | Cloud + provisioning skill, API, decision engine, alerts, CI |
| Rawan | Mobile app, live link page UI |
| Mariam | Simulator, synthetic data, ModelArts training, metrics, demo charts |

## Key dates
- Huawei Cloud account needed by ~14 Dec. Free-trial offer for new accounts ends 31 Dec 2026.
- Preliminary evaluation 20–24 Dec. National round 6–7 Jan 2027 (tentative).
