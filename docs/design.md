# UI design

Link: [docs/design/nafas-ui.html](design/nafas-ui.html) (open in a browser; a self-contained export of the Claude Design board)

Frame: iPhone 15 Pro, 393 × 852 (design only; the competition build is an Android APK).
Fonts: IBM Plex Sans + IBM Plex Sans Arabic. Tokens are extracted into `app/src/theme.ts`.

## Screens in the design

| # | Screen | Notes |
|---|---|---|
| 1 | Welcome | Stay / Careful / Leave preview, language choice (English / العربية), Sign in link |
| 2 | Sign in / Create account | Step 1 of 3. Tabs Sign in / Create account; email, password (≥ 8 chars) |
| 3 | Your profile | Step 2 of 3. Condition: Asthma, Allergy, COPD, Child, None. Sensitive profiles get earlier warnings |
| 4 | Add your Nafas device | Step 3 of 3. Scan QR or enter device ID; mode (Room monitor / On the go); name with quick picks (Bedroom, Living room, Majlis, Car) |
| 5a | Home – Stay | Device header (online, updated, Simulated badge), decision card, Why / What to do, 3 reading chips (PM2.5, Gas VOC, CO₂), "What do you see or smell?" button, tab bar |
| 5b | Home – Careful | Same layout, amber card (stuffy room, CO₂ high) |
| 5c | Home – Leave | Same layout, red card (smoke or mist · bakhoor, PM2.5 rising) |
| 6 | What do you see or smell? | Bottom sheet over Home: Dust, Smoke or mist, Smell or gas, Stuffy room, Nothing, Not sure → Send answer |
| 7 | Serious alert | Full-screen red: "Leave now – smoke detected", contacts told in 1:45 countdown, I'm OK, Call 999 (never auto-dials) |
| 8 | History – Day | Period tabs Day / Week / Month / Year / All; 7-day strip with a dot for the worst decision; Leave / Careful counts and % time in Stay; event list with the user's answers; "Report for your doctor" card |
| 8b | History – Week / Month / All (+ Arabic Week) | Range with ‹ › arrows; Leave and Careful events vs the previous period; most common trigger and time of day; time in each decision; events per day (per month for Year / All); worst days; event list |
| 8c | Report for your doctor – preview (+ Arabic) | Period Week / 30 days / 3 months, report language, A4 preview, Save PDF / Share |
| 8d | Doctor report (+ Arabic) | One-page "Air exposure report": patient, condition, period, sensors; summary; time in each decision; top triggers; time-of-day pattern; serious (Leave) events; "Not a medical diagnosis" |
| 9 | Event detail | Decision, Why / What to do, readings at the time (PM2.5, PM10, VOC, NOx, CO₂, confidence), your answer, "Was this right?" Yes / No, correct it |
| 10 | Emergency contacts | Contacts with Confirmed / Waiting for confirmation (SMS opt-in), Resend inline on the waiting contact's row, add contact form (name, phone, email) |
| 11 | SOS | Hold 3 s to send live status to contacts; one-tap Call 999 |
| 12 | Settings | Language, Night mode (22:00–06:00, dim light, only serious alerts), Morning summary, Device info, Data source, Sign out |
| 13 | Live link – Leave | Web page for contacts (no sign-in): status, time, place, "hasn't responded yet", Call, Emergency 999 |
| 13b | Live link – after I'm OK | Same page back to Stay after the user pressed "I'm OK" |
| AR | Welcome, Home – Stay / Careful / Leave, What do you see or smell?, Serious alert | Arabic RTL versions |
| — | Not in the design (built in the same style, see docs/decisions.md) | Profile details (optional, after Your profile and in Settings); relation chips on Add a contact |
| — | Component sheet | Decision card (3 states), type scale, pollution type icons, decision icons, reading chip, badges, buttons, colours |
