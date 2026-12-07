/**
 * Mock data = the contract examples, so the app and the API share one source of truth.
 * JSON imports widen "Leave" to string, hence the casts; src/api/__tests__ checks the values.
 */
import answer from '@contract/api-examples/answer.json';
import authLogin from '@contract/api-examples/auth-login.json';
import contact from '@contract/api-examples/contact.json';
import contacts from '@contract/api-examples/contacts.json';
import device from '@contract/api-examples/device.json';
import deviceStateCareful from '@contract/api-examples/device-state-careful.json';
import deviceStateStay from '@contract/api-examples/device-state-stay.json';
import deviceState from '@contract/api-examples/device-state.json';
import eventOk from '@contract/api-examples/event-ok.json';
import event from '@contract/api-examples/event.json';
import feedback from '@contract/api-examples/feedback.json';
import history from '@contract/api-examples/history.json';
import me from '@contract/api-examples/me.json';
import settings from '@contract/api-examples/settings.json';
import sos from '@contract/api-examples/sos.json';

import type { AlertAck, AuthSession, SavedAnswer, Contact, ContactList, Decision, Device, DeviceState, EventDetail, Feedback, History, NewContact, PollutionClass, AdviceCode, ReasonCode, Settings, SosSent, User } from './types';

export const mockData = {
  deviceState: deviceState as DeviceState,
  history: history as History,
  event: event as EventDetail,
  contacts: contacts as ContactList,
  contact: contact as Contact,
  authLogin: authLogin as AuthSession,
  me: me as User,
  device: device as Device,
  answer: answer as SavedAnswer,
  eventOk: eventOk as AlertAck,
  sos: sos as SosSent,
  settings: settings as Settings,
  feedback: feedback as Feedback,
};

/** Fresh copy each call, so a screen can never mutate the shared example. */
export function mock<K extends keyof typeof mockData>(key: K): Promise<(typeof mockData)[K]> {
  return Promise.resolve(JSON.parse(JSON.stringify(mockData[key])));
}

/** For POST/PUT: the example with the request's fields on top, as the API would echo them back. */
export function mockWith<K extends keyof typeof mockData>(key: K, patch: Partial<(typeof mockData)[K]>): Promise<(typeof mockData)[K]> {
  return mock(key).then((value) => ({ ...value, ...patch }));
}

// ─── Device state scenarios (dev switch in Settings → Developer) ─────────────
export const MOCK_SCENARIOS: Record<Decision, DeviceState> = {
  Stay: deviceStateStay as DeviceState,
  Careful: deviceStateCareful as DeviceState,
  Leave: deviceState as DeviceState,
};

let scenario: Decision = 'Leave'; // device-state.json, the endpoint's main example

export function getMockScenario(): Decision {
  return scenario;
}

export function setMockScenario(next: Decision): void {
  scenario = next;
}

/** Pretend the device reports every 30 s, so "Updated N s ago" behaves like a real device. */
const REPORT_EVERY_MS = 30_000;

export function mockDeviceState(now = Date.now()): Promise<DeviceState> {
  const state: DeviceState = JSON.parse(JSON.stringify(MOCK_SCENARIOS[scenario]));
  state.updated_at = new Date(Math.floor(now / REPORT_EVERY_MS) * REPORT_EVERY_MS).toISOString();
  return Promise.resolve(state);
}

// ─── History and events ──────────────────────────────────────────────────────
const EXAMPLE_DAY = mockData.history.date;

/** history.json moved to the requested day, so every day in the strip has data. */
export function mockHistory(date?: string): Promise<History> {
  const day = date ?? EXAMPLE_DAY;
  return Promise.resolve(JSON.parse(JSON.stringify(mockData.history).split(EXAMPLE_DAY).join(day)));
}

const CODES_FOR_TYPE: Record<PollutionClass, [ReasonCode, AdviceCode]> = {
  clean: ['air_clean', 'none_needed'],
  dust: ['dust_high', 'close_windows'],
  smoke: ['pm_rising', 'leave_room_inhaler'],
  smell: ['gas_high', 'avoid_source'],
  stuffy: ['co2_high', 'ventilate'],
};

/** event.json for its own id; any other history event gets readings from the example for its decision. */
export async function mockEvent(eventId: string): Promise<EventDetail> {
  const detail = await mock('event');
  if (eventId === detail.id) return detail;
  const item = mockData.history.events.find((e) => e.id === eventId);
  if (!item) return { ...detail, id: eventId };
  const example = item.decision === 'Leave' ? detail : MOCK_SCENARIOS[item.decision];
  const [reason_code, advice_code] = CODES_FOR_TYPE[item.type];
  return {
    ...detail,
    ...JSON.parse(JSON.stringify({ readings: example.readings, levels: example.levels, rising: example.rising })),
    ...item,
    id: eventId,
    reason_code,
    advice_code,
    user_confirmed: null,
  };
}

// ─── Contacts added in this session (mock only; the API stores them) ────────
let addedContacts: Contact[] = [];

export async function mockContacts(): Promise<ContactList> {
  const list = await mock('contacts');
  return { contacts: [...list.contacts, ...JSON.parse(JSON.stringify(addedContacts))] };
}

export async function mockAddContact(body: NewContact): Promise<Contact> {
  const saved = await mockWith('contact', { ...body, id: `ct-${100 + addedContacts.length}` });
  addedContacts = [...addedContacts, saved];
  return saved;
}

export function resetMockContacts(): void {
  addedContacts = [];
}

// ─── Settings changed in this session (mock only) ───────────────────────────
let settingsPatch: Partial<Settings> = {};

export async function mockSettings(patch: Partial<Settings> = {}): Promise<Settings> {
  settingsPatch = { ...settingsPatch, ...patch };
  return { ...(await mock('settings')), ...settingsPatch };
}

export function resetMockSettings(): void {
  settingsPatch = {};
}
