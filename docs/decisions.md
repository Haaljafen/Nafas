# Decisions

Newest first. One line each: date · decision · why. Add a line whenever you settle something others depend on.

| Date | Decision | Why |
|---|---|---|
| 2026-12-06 | iPhone first: iOS simulator for dev, real iPhone via free Apple ID for the national demo; push and Android decided later | Whole team uses iPhones; no paid Apple account yet |
| 2026-12-06 | Dropped MinIO; local folder DATA_DIR stands in for OBS | minio/minio image removed from Docker Hub; ModelArts uses local paths for OBS data anyway |
| 2026-12-06 | Home: polls every 3 s only while focused and in the foreground; mock mode stamps `updated_at` as if the device reported every 30 s; Stay / Careful / Leave mock states switchable in Settings → Developer (dev builds only); component preview moved to `/dev/preview`. Deviations from the design: "What do you see or smell?" uses the standard 52 pt button (design 54); typed routes turned off (generated types in `.expo/` differ between laptop and CI) | Issue #17; reuse the shared components without restyling |
| 2026-12-06 | Contract: `reason_code` / `advice_code` (app translates; `reason` / `advice` stay as English fallback), `levels` (good / moderate / high) + `rising` for pm25, voc, co2, optional `likely_source` (null / bakhoor / vape / cooking / perfume) in device-state, event (history: likely_source only). Chip colours follow the design (green good, amber moderate, red high; rising adds ↑ and "· rising"); only the example data is set by the level thresholds (CO₂ < 1000 / 1000–1500 / > 1500 ppm, PM2.5 ≤ 35 / 36–75 / > 75 µg/m³, VOC ≤ 150 / 151–250 / > 250), so CO₂ 1240 is moderate (amber), as in the design | Agreed by the team: bilingual reasons, levels decided by the API, source word only when known |
| 2026-12-06 | App: Expo SDK 58 + expo-router + dev client; `EXPO_PUBLIC_USE_MOCK` defaults to true; mock data imported from `contract/api-examples` (Metro watches `../contract`) | One source of truth for app mocks and API shapes; app runs with no backend |
| 2026-12-06 | Language saved on the phone; switching EN ↔ AR flips `I18nManager` and reloads the app once | React Native applies RTL only after a restart |
| 2026-12-06 | Fonts: IBM Plex Sans (EN) / IBM Plex Sans Arabic (AR), bundled; Western digits kept in Arabic, as in the design | Matches the design; Android ignores fontWeight on custom fonts, so one family per weight |
| 2026-12-06 | Draft API examples added: history, event, contacts, auth-login (`answer.label`: pollution class or `unsure`; contact `status`: confirmed / pending) | Needed by the screens; **to confirm as a team** |
| 2026-12-06 | UI designed first; screens built on mock data from contract/api-examples via a USE_MOCK switch, then wired to the API | Parallel work; wiring without rewriting screens |
| 2026-12-06 | Local stand-ins (MySQL, Redis, Mosquitto, MinIO) until the Huawei Cloud account is ready; switch via `.env` | Start coding now; cloud account pending |
| 2026-12-06 | No code review; CI tests are the only gate. Tasks on the Nafas Board | Small team, all developers |
| 2026-12-06 | Model trained on ModelArts, stored in OBS, loaded inside the API (no always-on inference service) | Decision tree is tiny; saves credits, < 500 ms |
| 2026-12-06 | App polls state every 3 s; Push Kit for closed app | Simpler than WebSockets; meets the 60 s target |
| 2026-12-06 | Competition: Android APK only. Optional later: Google Play / AppGallery publishing, iPhone build, App Store | Free and fast; iPhone needs a paid Apple account |
| 2026-11-28 | Wi-Fi main link to IoTDA, BLE backup | Supervisor feedback; works as a room monitor |
| 2026-11-27 | SGP41 gas sensor (VOC + NOx); React Native app | Indoor NOx; one codebase for Android and iPhone |
| 2026-11-11 | Start with synthetic data, replace with real tests | Hardware arrives later |
