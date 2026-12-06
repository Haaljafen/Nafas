# Decisions

Newest first. One line each: date · decision · why. Add a line whenever you settle something others depend on.

| Date | Decision | Why |
|---|---|---|
| 2026-12-06 | UI designed first; screens built on mock data from contract/api-examples via a USE_MOCK switch, then wired to the API | Parallel work; wiring without rewriting screens |
| 2026-12-06 | Local stand-ins (MySQL, Redis, Mosquitto, MinIO) until the Huawei Cloud account is ready; switch via `.env` | Start coding now; cloud account pending |
| 2026-12-06 | No code review; CI tests are the only gate. Tasks on the Nafas Board | Small team, all developers |
| 2026-12-06 | Model trained on ModelArts, stored in OBS, loaded inside the API (no always-on inference service) | Decision tree is tiny; saves credits, < 500 ms |
| 2026-12-06 | App polls state every 3 s; Push Kit for closed app | Simpler than WebSockets; meets the 60 s target |
| 2026-12-06 | Competition: Android APK only. Optional later: Google Play / AppGallery publishing, iPhone build, App Store | Free and fast; iPhone needs a paid Apple account |
| 2026-11-28 | Wi-Fi main link to IoTDA, BLE backup | Supervisor feedback; works as a room monitor |
| 2026-11-27 | SGP41 gas sensor (VOC + NOx); React Native app | Indoor NOx; one codebase for Android and iPhone |
| 2026-11-11 | Start with synthetic data, replace with real tests | Hardware arrives later |
