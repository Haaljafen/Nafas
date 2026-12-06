# app/ — Nafas mobile app

React Native with Expo **dev build** (Huawei Push Kit needs native code, so not Expo Go). TypeScript.

**Scope:** for the competition we build and share an **Android APK** only. Optional, later: Google Play / AppGallery publishing, iPhone build, App Store release. Keep code cross-platform (no Android-only APIs without an iOS fallback), but don't set up iOS signing, store listings or store builds now.

## Rules
- All text through i18next: `locales/en.json` and `locales/ar.json`. Arabic is RTL; test every screen in both.
- Decisions shown exactly as Stay / Careful / Leave (Arabic in `ar.json`), each with a colour (green / amber / red), the reason and what to do.
- Show a clear "Simulated" badge whenever the state comes from a simulated device.
- Live state: poll `GET /devices/{id}/state` every 3 s while the screen is open; Push Kit when the app is closed.
- API base URL from config (`EXPO_PUBLIC_API_BASE_URL`), never hard-coded.
- The SOS screen offers a one-tap call to 999; the app never dials by itself.
- Accessibility: large text for the decision, colour is never the only signal.

## Screens
Login/Register · Profile (condition) · Add device · Home (live status) · "What do you see or smell?" sheet · History · Contacts · SOS · Settings (language, night mode)

## Design first, mock data, wire later
- The UI design (link in docs/design.md) is the source of truth for screens; follow it, and note deviations in docs/decisions.md.
- All data goes through `app/src/api/`. Screens never call fetch directly.
- `EXPO_PUBLIC_USE_MOCK=true` → `app/src/api/` returns data from `contract/api-examples/`; `false` → calls `EXPO_PUBLIC_API_BASE_URL`. Wiring = flipping this switch, not editing screens.
- Mock data is UI example data, not simulator sensor data. Still show the Simulated badge when `simulated: true`.
