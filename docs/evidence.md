# Evidence log (for the judges)

The entry form promises proof of how Huawei Cloud AI agents (CodeArts Agent, MCP Server / KooCLI) helped us. Add a row as it happens, with a screenshot in `docs/img/` where possible.

## Provisioning with the agent
| Date | What was created | Time with agent | Time by hand (estimate or measured) | Prompt / skill file | Screenshot |
|---|---|---|---|---|---|

## Code the agent drafted
| Date | Area | What it drafted | What we changed after review | Who |
|---|---|---|---|---|
| 2026-12-23 | ml | Claude Code: changed the rules to highest risk first and PM2.5 > 35 never `clean`, retrained on the new labels (simulated), ran the decision engine's tests with the new rules | The owner of #12 decided both rule changes after Claude Code showed that `stuffy` hid smoke and dust | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-23 | simulator, ml | Claude Code: labels from the air's thresholds, varied and mixed training sessions (`simulator/dataset.py`), retrained model and rules-vs-model comparison (simulated); found that `stuffy` hides smoke and dust when both are present | The owner of #12 decided the label meaning and asked for the harder held-out test after the first model's false `stuffy` answers | Claude Code (Anthropic), not a Huawei Cloud agent |
| 2026-12-23 | ml | Claude Code: `ml/train.py` and `ml/evaluate.py` with tests; first model trained locally on simulated sessions (not on ModelArts yet); found that the simulator's labels around CO₂ events cause all of its errors | (fill in after review) | Claude Code (Anthropic), not a Huawei Cloud agent |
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
