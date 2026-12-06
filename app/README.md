# Nafas app

React Native + Expo (TypeScript, expo-router) as a **dev build**, not Expo Go. Read [AGENTS.md](AGENTS.md) first.

## First time

```bash
cd app
npm install
cp .env.example .env          # EXPO_PUBLIC_USE_MOCK=true: runs without the backend
```

You need Android Studio (SDK + an emulator) or an Android phone with USB debugging, and JDK 17.

## Run (Android dev build)

```bash
npm run android               # builds and installs the dev client, then starts Metro
npm start                     # later runs: only start Metro, open the installed Nafas dev app
```

`npm run android` creates the native `android/` folder (git-ignored) on first run. After adding a package with native code, or changing `app.json` plugins, run `npm run prebuild` and `npm run android` again.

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
| `EXPO_PUBLIC_API_BASE_URL` | Nafas API, e.g. `http://10.0.2.2:8000` from the Android emulator |

`EXPO_PUBLIC_*` values are built into the app. Never put secrets in them. Restart Metro after changing `.env`.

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

## Building the APK (later)

Use EAS Build (`eas build -p android --profile preview`) or `npx expo run:android --variant release`. We share an APK only for the competition; store publishing and iPhone builds are optional and later.
