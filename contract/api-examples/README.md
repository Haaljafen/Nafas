# API response examples

One file per endpoint, used as the app's mock data (`app/src/api/`, when `EXPO_PUBLIC_USE_MOCK=true`) and as the API's target shape. TypeScript types for them: `app/src/api/types.ts`. Whoever owns the task decides. Record contract changes in docs/decisions.md and mention them in the commit message so the team sees them. Keep the types in step when one changes.

| File | Endpoint | Screens |
|---|---|---|
| device-state.json | `GET /devices/{id}/state` (Leave example) | Home – Leave, Serious alert |
| device-state-stay.json | `GET /devices/{id}/state` (Stay example) | Home – Stay |
| device-state-careful.json | `GET /devices/{id}/state` (Careful example) | Home – Careful |
| history.json | `GET /devices/{id}/history?date=YYYY-MM-DD` | One day of one device: summary + events |
| history-summary.json | `GET /history/summary?period=week&end=YYYY-MM-DD` (`period`: `day` \| `week` \| `month` \| `quarter` \| `year` \| `all`; `end` defaults to today) | History (Day / Week / Month / Year / All), Report for your doctor |
| event.json | `GET /events/{id}` | Event detail |
| contacts.json | `GET /contacts` | Emergency contacts, SOS |
| auth-login.json | `POST /auth/login`, `POST /auth/register` (same response) | Sign in / Create account |
| device.json | `POST /devices` (request `{ "device_id": "NF-2048-BH", "name": "Bedroom", "mode": "room" }`), `GET /devices/{id}` | Add device, Settings → Device |
| answer.json | `POST /devices/{id}/answers` (request `{ "label": "stuffy", "note": null }`) | "What do you see or smell?" |
| event-ok.json | `POST /events/{id}/ok` (no body) | Serious alert → "I'm OK" |
| me.json | `PUT /me/profile` (request: any subset of `{ "condition": "asthma", "profile": { … } }`; `"profile": null` clears the details; response = the user) | Your profile, Profile details, Settings |
| sos.json | `POST /sos` (request `{ "device_id": "nafas-sim-01" }`) | SOS (hold 3 s) |
| feedback.json | `POST /events/{id}/feedback` (request `{ "correct": false, "label": "dust" }`; `label` is null when `correct` is true) | Event detail → "Was this right?" |
| contact.json | `POST /contacts` (request `{ "name": "Mariam", "relation": "other", "relation_label": "Aunt", "phone": "+97330000004", "email": null }`), `POST /contacts/{id}/resend` (no body; resends the confirmation SMS) | Emergency contacts → Add a contact, Resend SMS |
| settings.json | `GET /me/settings`, `PUT /me/settings` (request: any subset, e.g. `{ "morning_summary": false }`; response: the whole object) | Settings |

Conventions:

- Times are ISO 8601 with the device's offset (`+03:00`); dates are the device's local day.
- `decision` is exactly `Stay`, `Careful` or `Leave`; `type` is exactly `clean`, `dust`, `smoke`, `smell` or `stuffy`.
- `confidence` is 0–1 (the app shows a percentage).
- `reason_code` / `advice_code`: the app shows the translation from `app/locales/{en,ar}.json`. `reason` / `advice` are the English fallback for a code the app doesn't know yet. Add a new code to both locale files and `app/src/api/types.ts` first.
- `levels` (`good` | `moderate` | `high`) and `rising` (true / false) for `pm25`, `voc`, `co2`: decided by the API, shown on the reading chips.
  Thresholds (the API applies them; the app only displays the result):

  | Reading | good | moderate | high |
  |---|---|---|---|
  | `co2` (ppm) | < 1000 | 1000–1500 | > 1500 |
  | `pm25` (µg/m³) | ≤ 35 | > 35 and ≤ 75 (36–75) | > 75 |
  | `voc` (index) | ≤ 150 | > 150 and ≤ 250 (151–250) | > 250 |
- `event_id` in device-state: the open event behind a Careful / Leave decision (`null` for Stay). The app shows the serious alert once per Leave event and sends "I'm OK" for it; the API tells contacts if there is no "I'm OK" within 2 minutes (issue #21).
- `likely_source`: `null` | `bakhoor` | `vape` | `cooking` | `perfume`. The app adds it after the pollution type ("Smoke or mist · bakhoor") only when it is not null.
- `answer.label` is what the user picked in "What do you see or smell?": a pollution class (`Nothing` → `clean`) or `unsure` (`Not sure`, not used for training).
- Device `mode` is `room` (Room monitor) or `on_the_go` (On the go).
- `condition` is `asthma` | `allergy` | `copd` | `child` | `none` (`null` until the profile step is done). Sensitive conditions get earlier warnings.
- `profile` (optional details, `null` until given; every field optional): `for` `self` | `child` | `other`; `severity` `mild` | `moderate` | `severe`; `triggers` any of `dust` | `smoke` | `perfume` | `cooking` | `cold_air` | `other`; `has_reliever` (has a reliever inhaler); `notes` (short free text). No medication names. The app shows a "sensitive" note on Home when severity is `severe` or a trigger matches the current air, and mentions the inhaler only when `has_reliever` is true.
- History summary: `range` is `from`–`to` inclusive, local days; `day` = 1 day, `week` = 7, `month` = 30, `quarter` = 90, `year` = 365 ending on `end`; `all` starts on the first day with data. It covers all the user's devices (`devices`).
  `counts` = events per decision; `previous` = the same-length range just before (`null` for `all`); `hours` = hours spent in each decision.
  `top_types` = Careful + Leave events per pollution type, most first, with the most common `likely_source`.
  `time_of_day` = Careful + Leave events by start time: `morning` 06–12, `afternoon` 12–18, `evening` 18–23, `night` 23–06.
  `buckets` = Careful and Leave events per `day` (day, week, month, quarter) or per `month` (year, all; `start` is the 1st).
  `worst_days` = up to 3 days, most Leave then most Careful, newer first on a tie, each with its most serious event.
  `events` newest first, at most 100: every event for `day`, Careful + Leave for `week` / `month` / `quarter`, Leave only for `year` / `all`.
- For `POST` / `PUT`, the app's mock returns the example with the request's fields on top, as the API would echo them back.
- History mock: `history.json` is moved to the requested `date`, so every day in the app has data. Event mock: `event.json` for its own id; other history events get the readings of the device-state example with the same decision.
- Contact `status`: `pending` until they confirm by SMS, `confirmed` after they agree, `opted_out` after they stopped alerts or said no thanks from the link in their texts. Only `confirmed` contacts get alerts. A new contact starts `pending`; `phone` is E.164 (the app asks for the country code). For an `opted_out` contact the app shows "Stopped alerts" and no Resend: `POST /contacts/{id}/resend` answers 409, and only the contact can turn alerts back on.
- Contact `relation` is `mum` | `dad` | `sibling` | `partner` | `friend` | `teacher` | `doctor` | `other` | `null`; `relation_label` is the user's own word for `other` (else `null`). The app shows `relation_label` when set, otherwise the translated relation.
- Anything from the simulator has `simulated: true`. Phone numbers and emails here are fake.

| Reason code | English | | Advice code | English |
|---|---|---|---|---|
| `air_clean` | The air is clean. | | `none_needed` | Nothing to do right now. Nafas keeps watching. |
| `co2_high` | CO₂ is high. | | `ventilate` | Open a window or step out for fresh air. |
| `pm_rising` | Fine particles are rising fast. | | `leave_room_inhaler` | Leave the room and keep your inhaler ready. |
| `pm_high` | Fine particles are high. | | `close_windows` | Close windows and doors, and keep your inhaler close. |
| `dust_high` | There is a lot of dust in the air. | | `avoid_source` | Move away from the smell and let fresh air in. |
| `gas_high` | Gas or a strong smell is in the air. | | | |

`GET /live/{token}` is a web page (HTML) and `GET /live/{token}/state` its JSON; they have no example file (see docs/decisions.md, 2026-12-22).
