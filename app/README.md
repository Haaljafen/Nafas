# Nafas app

React Native + Expo (TypeScript, expo-router) as a **dev build**, not Expo Go. Read [AGENTS.md](AGENTS.md) first.

## First time

```bash
cd app
npm install
cp .env.example .env          # EXPO_PUBLIC_USE_MOCK=true: runs without the backend
```

You need a Mac with Xcode (from the App Store) and its iOS simulator.

## Run (iOS simulator, dev build)

```bash
npm run ios                   # builds and installs the dev client on the simulator, then starts Metro
npm start                     # later runs: only start Metro, open the installed Nafas dev app
```

`npm run ios` creates the native `ios/` folder (git-ignored) on first run. After adding a package with native code, or changing `app.json` plugins, run `npm run prebuild` and `npm run ios` again.

## Real iPhone (national demo)

Free personal Apple ID, no paid developer account:

1. Xcode → Settings → Accounts: add your Apple ID.
2. Connect the iPhone by cable; on the iPhone turn on Settings → Privacy & Security → Developer Mode.
3. `npx expo run:ios --device` and pick the iPhone. If signing fails, open `ios/*.xcworkspace`, select the Nafas target → Signing & Capabilities → Team: your personal team, then run again.
4. First launch: on the iPhone, Settings → General → VPN & Device Management → trust your Apple ID.

A free-account install stops opening after **7 days**: reinstall within 7 days of the demo.

## Checks (run before pushing)

```bash
npm run typecheck             # tsc --noEmit
npm test                      # jest (API layer, translations)
npm run check                 # both
```

## Config (`.env`)

| Variable | Meaning |
|---|---|
| `EXPO_PUBLIC_USE_MOCK` | `true` (default): `src/api/` returns `contract/api-examples/*.json`. `false`: calls the API |
| `EXPO_PUBLIC_API_BASE_URL` | Nafas API: `http://localhost:8000` from the iOS simulator; your laptop's LAN IP from a real iPhone |

`EXPO_PUBLIC_*` values are built into the app. Never put secrets in them. Restart Metro after changing `.env`.

## Run against the real API (`EXPO_PUBLIC_USE_MOCK=false`)

Mock mode is the default and what the tests use. To use the real API from the simulator:

```bash
# 1. the API (from the repo root; MySQL and Redis from `docker compose up -d`)
source .venv/bin/activate
MYSQL_PORT=3307 JWT_SECRET=dev-secret ALERT_MODE=console API_BASE_URL=http://localhost:8001 \
  python -m uvicorn api.app.main:app --port 8001      # MYSQL_PORT = MYSQL_HOST_PORT from .env
# 2. a simulated device reporting (any scenario; the local bridge forwards it to /ingest/iotda)
python -m simulator.virtual_device --device nafas-sim-01 --scenario bakhoor_living_room --fast
# 3. the app
cd app && printf 'EXPO_PUBLIC_USE_MOCK=false\nEXPO_PUBLIC_API_BASE_URL=http://localhost:8001\n' > .env
npm run ios                                            # or `npm start` if the dev build is installed
```

Create an account in the app (Welcome → Create account), add the device ID `nafas-sim-01`, and Home shows the live state.
The token from sign-in is kept in the saved session (`src/session.ts`) and sent on every call. From a real iPhone use your
laptop's LAN IP in `EXPO_PUBLIC_API_BASE_URL`. Restart Metro after changing `.env`.

Check the real client against a running API without the simulator (`npm test` skips this unless the variable is set):

```bash
NAFAS_LIVE_API=http://localhost:8001 npm test -- live-api    # leaves a user and device named live-* in that database
```

## Layout

```
app/              expo-router routes
  (tabs)/         Home (index), History, Contacts, SOS — custom tab bar from the design
  settings.tsx    Settings (dev builds: Developer section → mock state Stay/Careful/Leave, component preview)
  ask.tsx         "What do you see or smell?" (placeholder)
  dev/preview.tsx component preview
locales/          en.json, ar.json — every UI string, both languages
src/theme.ts      colours, fonts, sizes, spacing, radius, shadows (from docs/design/nafas-ui.html)
src/components/   DecisionCard, ReadingChip, PollutionIcon, SimulatedBadge, Button, Text, Icon
src/api/          the only place that talks to the backend (mock or live)
src/hooks/        useDeviceState: polls every 3 s while the screen is open
src/i18n/         i18next setup, language saving, RTL switch
```

## Language and RTL

`setLanguage('ar' | 'en')` from `src/i18n` saves the choice and switches the layout direction. React Native applies a direction change only after a restart, so the app reloads itself once when switching between English and Arabic.

## Later (optional)

Closed-app push (needs a paid Apple Developer account / APNs), an Android APK (`npx expo run:android`, decide after nationals) and store publishing. Keep the code cross-platform so these stay possible.
