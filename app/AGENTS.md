# app/ — Nafas mobile app

React Native with Expo **dev build** (not Expo Go, so native modules such as push can be added later without changing the workflow). TypeScript.

**Scope: iPhone first.** The team uses iPhones. Develop on the iOS simulator; demo at the national round on a real iPhone installed from Xcode with a free personal Apple ID (the install expires after 7 days: reinstall within 7 days of the demo). Alerts show loudly while the app is open; contacts still get SMS/email from the server. Optional, later: closed-app push (paid Apple Developer account / APNs; Huawei Push Kit only if we add Android), Android APK (decide after nationals), store publishing. Keep code cross-platform (no iOS-only or Android-only APIs without a fallback).

## Rules
- All text through i18next: `locales/en.json` and `locales/ar.json`. Arabic is RTL; test every screen in both.
- Decisions shown exactly as Stay / Careful / Leave (Arabic in `ar.json`), each with a colour (green / amber / red), the reason and what to do.
- Show a clear "Simulated" badge whenever the state comes from a simulated device.
- Live state: poll `GET /devices/{id}/state` every 3 s while the screen is open. Serious alerts show loudly in the app while it is open; closed-app push is optional, later.
- API base URL from config (`EXPO_PUBLIC_API_BASE_URL`), never hard-coded.
- The SOS screen offers a one-tap call to 999; the app never dials by itself.
- Accessibility: large text for the decision, colour is never the only signal.

## Screens
Login/Register · Profile (condition) · Profile details (optional) · Add device · Home (live status) · "What do you see or smell?" sheet · History (Day / Week / Month / Year / All) · Report for your doctor · Contacts · SOS · Settings (language, night mode, profile details)

## History and doctor report
- Statistics come from `GET /history/summary?period=…` through `app/src/api/` (mock first: `contract/api-examples/history-summary.json`). Screens never compute statistics from raw readings.
- The doctor report PDF is generated on the phone (expo-print) from the same summary, in the current app language (the user can pick the other one on the report screen). It is shared only when the user taps Share or Save (expo-sharing); nothing is uploaded or sent by itself.
- The report always says "Not a medical diagnosis" and shows "Simulated data" when `simulated: true`. No location, phone number or email in it.

## Profile details
- Optional: who it is for, severity, triggers, reliever inhaler (yes / no) and a short note. Skippable in onboarding; editable and clearable in Settings.
- No medication names or doses: ask only whether there is a reliever inhaler.
- Used only to tailor the wording: a "sensitive" note on Home when severity is severe or a trigger matches the current air; the advice mentions the inhaler only when `has_reliever` is true. It never changes the decision itself.

## Design first, mock data, wire later
- The UI design (link in docs/design.md) is the source of truth for screens; follow it, and note deviations in docs/decisions.md.
- All data goes through `app/src/api/`. Screens never call fetch directly.
- `EXPO_PUBLIC_USE_MOCK=true` → `app/src/api/` returns data from `contract/api-examples/`; `false` → calls `EXPO_PUBLIC_API_BASE_URL`. Wiring = flipping this switch, not editing screens.
- Mock data is UI example data, not simulator sensor data. Still show the Simulated badge when `simulated: true`.
