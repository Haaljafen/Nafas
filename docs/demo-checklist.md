# Demo checklist: real iPhone only

These checks can't be done on the iOS simulator. Run them on the demo iPhone, installed from Xcode with a free Apple ID (#31).
Reinstall within 7 days of the national round (6–7 Jan 2027), because the free install expires after 7 days. Then run the whole list again.

Run each check in **English and Arabic**. Write the date, the build and the result in the table at the bottom.

## Calls and alerts

- [ ] **Call 999** (SOS tab and the serious-alert screen): one tap opens the Phone app with 999 filled in, and nothing dials until the person presses call. Don't place the call. Cancel in the Phone app.
- [ ] **Alert countdown reaches zero**: leave the serious alert open without tapping "I'm OK". When the countdown ends, the screen says the contacts were told (with the real API, they get the SMS). Nafas does **not** call 999 by itself.
- [ ] **Alert while the app is open**: a Leave reading opens the full-screen alert on its own. Try it with the phone locked and unlocked, and with silent mode on and off. Write down what happens: closed-app push is not built yet.

## Input and accessibility

- [ ] **On-screen keyboard**: on Sign in, Add device, Contacts (add form) and the "Other" note in the ask sheet:
  - the keyboard never covers the field you're typing in or the main button;
  - the phone field opens the phone pad and the email field opens the email keyboard;
  - Return moves to the next field;
  - the Arabic keyboard types right-to-left.
- [ ] **VoiceOver**: Home, Ask sheet, Serious alert, SOS, History, Event, Contacts and Settings.
  - Every button reads a clear label.
  - The decision is read as Stay / Careful / Leave.
  - Holding SOS works through the VoiceOver "activate" action.
  - Arabic reads in Arabic.
- [ ] **Dynamic Type** at the largest size: no clipped text on Home, Alert or SOS.

## Real API and messages (after #39)

- [ ] **Real API** (`USE_MOCK=false`, pointing to the ECS API): sign in, add device, live state updates every 3 s, history, event, answer saved.
- [ ] **SMS to a confirmed contact**: a Leave event (or SOS) reaches the contact's phone within 60 s, with the live link.
- [ ] **Unconfirmed contact gets nothing**: a contact who hasn't replied gets no alert. "Resend" sends the confirmation SMS again.
- [ ] **Simulated data is labelled**: the "Simulated" badge shows whenever the data comes from the simulator.

## Results

| Date | Build | Language | Check | Pass / Fail | Notes |
|---|---|---|---|---|---|
| | | | | | |
