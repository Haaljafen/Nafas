# API response examples

One file per endpoint, used as the app's mock data (`app/src/api/`, when `EXPO_PUBLIC_USE_MOCK=true`) and as the API's target shape. TypeScript types for them: `app/src/api/types.ts`. **Draft — agree as a team** before the API implements them, and keep the types in step when one changes.

| File | Endpoint | Screens |
|---|---|---|
| device-state.json | `GET /devices/{id}/state` | Home (Stay / Careful / Leave), Serious alert |
| history.json | `GET /devices/{id}/history?date=YYYY-MM-DD` | History (one day: summary + events) |
| event.json | `GET /events/{id}` | Event detail |
| contacts.json | `GET /contacts` | Emergency contacts, SOS |
| auth-login.json | `POST /auth/login`, `POST /auth/register` (same response) | Sign in / Create account |

Conventions:

- Times are ISO 8601 with the device's offset (`+03:00`); dates are the device's local day.
- `decision` is exactly `Stay`, `Careful` or `Leave`; `type` is exactly `clean`, `dust`, `smoke`, `smell` or `stuffy`.
- `confidence` is 0–1 (the app shows a percentage).
- `answer.label` is what the user picked in "What do you see or smell?": a pollution class (`Nothing` → `clean`) or `unsure` (`Not sure`, not used for training).
- Contacts have `status: "pending"` until they confirm by SMS; only `confirmed` contacts get alerts.
- Anything from the simulator has `simulated: true`. Phone numbers and emails here are fake.

Still to add, when those screens are built: `POST /devices` (add device), `POST /devices/{id}/answers` (the sheet), `POST /events/{id}/ok` (I'm OK), `POST /events/{id}/feedback` (Was this right?), `POST /contacts`, `POST /sos`, `GET`/`PUT /me/settings`, `PUT /me/profile`, `GET /live/{token}` (live-link page).
