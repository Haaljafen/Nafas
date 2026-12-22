# Evidence log (for the judges)

The entry form promises proof of how Huawei Cloud AI agents (CodeArts Agent, MCP Server / KooCLI) helped us. Add a row as it happens, with a screenshot in `docs/img/` where possible.

## Provisioning with the agent
| Date | What was created | Time with agent | Time by hand (estimate or measured) | Prompt / skill file | Screenshot |
|---|---|---|---|---|---|

## Code the agent drafted
| Date | Area | What it drafted | What we changed after review | Who |
|---|---|---|---|---|
| 2026-12-23 | app | Claude Code: #39, wiring the app to the real API — a live test that runs the app's own client functions against a running API and compares all 21 responses with the contract examples (no mismatch found), README steps, and a real run on the iOS simulator with `USE_MOCK=false` (a dev build compiled, a saved session written into the simulator, screenshots of Home, History and Contacts showing live data from a seeded simulated device) | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-23 | api, contract, app | Claude Code: the stop link in every alert text (built per contact), the `opted_out` contact status across contract, API and app (Contacts row in English and Arabic, no Resend), and device-side SOS in `/ingest/iotda` through the same function as `POST /sos` — 25 new API tests and 2 app tests (an SOS problem must never fail an ingest, a repeated SOS is one SOS, a contact saved with 999 is never messaged) | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-23 | api | Claude Code: #44, `GET /history/summary` for day, week, month, quarter, year and all — counts and previous counts, hours clipped to the range, top types, time-of-day buckets, daily or monthly buckets, worst three days, capped event list — read from MySQL, with 38 tests that build a fortnight of events by hand and check every number, plus the shape of `history-summary.json` for each period | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-23 | api | Claude Code: #15, the app endpoints — register / login (scrypt, bearer tokens), profile and settings, add and read a device, live state from Redis, one day of history, "What do you see or smell?" answers saved as labels, event detail and "Was this right?" feedback; 100+ tests that compare every response's keys and types with its file in `contract/api-examples/`, plus a test that keeps api/AGENTS.md, the README and the OpenAPI spec in step. It also fixed a gap: a device added in the app before its first report was not labelled simulated | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-22 | api, infra | Claude Code: the alerts chain on branch `alerts-21-23-24` — `send_alert` with console mode and a guard that refuses emergency numbers; emergency contacts with SMS opt-in; the 2-minute "I'm OK" countdown with a background worker and recovery; SOS; the bilingual live-link page; schema change (`live_links`); about 120 new tests proving that only opted-in contacts are alerted, "I'm OK" sends nothing, and nothing ever reaches 999; later the same day: softer alert when the air cleared, a test for `--fast` simulator runs, and contact opt-out. It found a real bug on the way (MySQL rounds DATETIME fractions, so "I'm OK" showed a different second than it stored) | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-22 | api | Claude Code: the decision engine (`api/app/decision.py`, `api/app/events.py`) wired into `/ingest/iotda`: risk table, sensitive-profile rule, confidence cap, levels and rising flags, one event per stretch of one decision and type, and the `device-state` body; 39 new tests, including every simulator scenario and the three api-example states. Run against local MySQL and Redis: 157 passed, 0 skipped | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-17 | simulator, ml, api, infra, contract | Claude Code: the smell scenario; `ml/features.py` and `ml/rules.py` with fixtures and tests; the FastAPI skeleton with `/health`, settings and Dockerfile; RDS schema v1.0 checked against every api-example plus SQLAlchemy models and a test that fails when they drift from MySQL; the Mosquitto-to-`/ingest/iotda` local bridge. It found that the draft schema did not load on MySQL 8.0 (reserved word `sensitive`), then proposed two rule fixes for the open smoke/smell problem; we chose the smoke level rule and a warm-up fix in the summary calculation (contract descriptions changed, recorded in docs/decisions.md) | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-16 | simulator | Claude: virtual device, synthetic data generator, five scenarios and 20 tests; found that the planned rules miss sustained smoke | (fill in after review) | Claude (Anthropic), not a Huawei Cloud agent |
| 2026-12-08 | app, contract, docs | Claude Code: end-to-end test of every screen on the iOS simulator in EN and AR (onboarding, Home, alert, History, report, contacts, settings); History periods with statistics, doctor report PDF, contacts relation + inline resend, profile details (contract changes recorded in docs/decisions.md); real-iPhone demo checklist; enriched all 35 open issues (context, files, contract, steps, done when, blockers) and the issue template; pointer files so Copilot, Gemini CLI, Cursor and Windsurf follow AGENTS.md; API endpoint list in api/AGENTS.md matched to contract/api-examples | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-08 | app, contract | Claude Code: the remaining 10 app screens (Welcome, Sign in, Profile, Add device, answer sheet, Serious alert, SOS, History + Event detail, Contacts, Settings) in EN/AR with onboarding navigation, 8 draft API examples, 200+ tests; each screen compared with its design frame on the iOS simulator in both languages | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-06 | app, contract | Claude Code: Expo app setup, theme tokens extracted from the design HTML, base components, i18n (EN/AR + RTL), mock API layer + tests, 4 draft API example files | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |

## Bugs the agent helped fix
| Date | Bug | How it was found | Fix | Commit |
|---|---|---|---|---|
| 2026-12-08 | “What do you see or smell?” closed instantly with no sign the answer was saved | Claude Code end-to-end test on the iOS simulator (EN + AR) | Shows “Thanks, your answer is saved” for 1.2 s, then closes | 3879bfe |
| 2026-12-08 | Sign out landed on the wrong screen | Claude Code end-to-end test on the iOS simulator (EN + AR) | Sign out opens Sign in | d266b0c |
| 2026-12-08 | Contact form showed only one error when both phone and email were wrong | Claude Code end-to-end test on the iOS simulator (EN + AR) | Both errors shown | 2b05350 |
| 2026-12-08 | Example phone number was scrambled in Arabic (RTL) | Claude Code end-to-end test on the iOS simulator (EN + AR) | Kept left-to-right inside Arabic text | d177e82 |
| 2026-12-08 | Component preview row in Settings → Developer was misstyled | Claude Code end-to-end test on the iOS simulator (EN + AR) | Row styling fixed | c3f456e |

## Milestones
| Date | Milestone | Notes |
|---|---|---|
| | First commit | |
| | First simulated reading end to end | |
| | First model trained on ModelArts | |
