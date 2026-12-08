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
import historySummary from '@contract/api-examples/history-summary.json';
import history from '@contract/api-examples/history.json';
import me from '@contract/api-examples/me.json';
import settings from '@contract/api-examples/settings.json';
import sos from '@contract/api-examples/sos.json';

import { addDays, localDate } from '@/i18n/time';

import type { AlertAck, AuthSession, SavedAnswer, Contact, ContactList, Decision, Device, DeviceState, EventDetail, Feedback, History, HistoryEvent, HistorySummary, NewContact, PollutionClass, AdviceCode, ReasonCode, Settings, SosSent, SummaryPeriod, TimeOfDay, User } from './types';

export const mockData = {
  deviceState: deviceState as DeviceState,
  history: history as History,
  historySummary: historySummary as HistorySummary,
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
  const item = mockData.history.events.find((e) => e.id === eventId) ?? findMockEvent(eventId);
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

// ─── History summary (GET /history/summary) ─────────────────────────────────
// Made from history-summary.json: the week ending today is the example itself; older weeks
// repeat it with some events dropped, some Leave turned Careful and more dust in summer,
// so every period has believable, stable numbers. All of it is simulated.
const SUMMARY_EXAMPLE = mockData.historySummary;
const EXAMPLE_END = SUMMARY_EXAMPLE.range.to;
const STAY_EVENT = mockData.history.events.find((e) => e.decision === 'Stay')!;
/** The mock user started Nafas this many days ago ("All"). */
export const MOCK_HISTORY_DAYS = 280;
const PERIOD_DAYS: Record<Exclude<SummaryPeriod, 'all'>, number> = { day: 1, week: 7, month: 30, quarter: 90, year: 365 };
const HOURS_PER_EVENT = { Careful: 2.5, Leave: 1.1 };
const MAX_EVENTS = 100;

const compact = (date: string) => date.split('-').join('');
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Stable pseudo-random number in [0, 1) for a string (FNV-1a). */
function noise(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0) / 2 ** 32;
}

/** The example's events of `from`, moved to `to` (times and ids follow). */
function moveDay<T>(value: T, from: string, to: string): T {
  return JSON.parse(JSON.stringify(value).split(from).join(to).split(compact(from)).join(compact(to)));
}

/** One local day: a calm Stay event at 08:10 plus that weekday's Careful / Leave events (oldest first). */
function mockDayEvents(date: string, today: string): HistoryEvent[] {
  const back = daysBetween(date, today);
  if (back < 0 || back >= MOCK_HISTORY_DAYS) return [];
  const template = addDays(EXAMPLE_END, -(back % 7));
  const alerts = SUMMARY_EXAMPLE.events.filter((e) => e.started_at.startsWith(template)).reverse();
  const day = [STAY_EVENT, ...alerts].map((e) => moveDay(e, e.started_at.slice(0, 10), date));
  if (back < 7) return day;
  const summer = [4, 5, 6, 7].includes(Number(date.slice(5, 7)) - 1);
  return day.flatMap((e): HistoryEvent[] => {
    if (e.decision === 'Stay') return [e];
    if (noise(`${e.id}:keep`) < 0.35) return [];
    const event = { ...e };
    if (event.decision === 'Leave' && noise(`${e.id}:level`) < 0.5) event.decision = 'Careful';
    if (summer && noise(`${e.id}:dust`) < 0.6) {
      Object.assign(event, { type: 'dust', likely_source: null, answer: event.answer && { ...event.answer, label: 'dust', note: 'Dusty wind outside' } });
    }
    return [event];
  });
}

function findMockEvent(eventId: string): HistoryEvent | undefined {
  const m = /^evt-(\d{4})(\d{2})(\d{2})-/.exec(eventId);
  return m ? mockDayEvents(`${m[1]}-${m[2]}-${m[3]}`, localDate()).find((e) => e.id === eventId) : undefined;
}

function days(from: string, to: string): string[] {
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i));
}

function countDecisions(events: HistoryEvent[]): Record<Decision, number> {
  const counts = { Stay: 0, Careful: 0, Leave: 0 };
  events.forEach((e) => counts[e.decision]++);
  return counts;
}

const alertCounts = (events: HistoryEvent[]) => {
  const { Careful, Leave } = countDecisions(events);
  return { Careful, Leave };
};

function timeOfDay(iso: string): TimeOfDay {
  const hour = Number(iso.slice(11, 13)); // the device's local time
  return hour >= 6 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : hour >= 18 && hour < 23 ? 'evening' : 'night';
}

/** GET /history/summary?period=…&end=…, worked out from the mock days. */
export function mockHistorySummary(period: SummaryPeriod, end?: string): Promise<HistorySummary> {
  const today = localDate();
  const to = end && end < today ? end : today;
  const first = addDays(today, -(MOCK_HISTORY_DAYS - 1));
  const from = period === 'all' ? first : addDays(to, -(PERIOD_DAYS[period] - 1));
  const range = days(from, to);
  const events = range.flatMap((d) => mockDayEvents(d, today)); // oldest first
  const alerts = events.filter((e) => e.decision !== 'Stay');
  const counts = countDecisions(events);

  const previous =
    period === 'all'
      ? null
      : (() => {
          const prev = { from: addDays(from, -range.length), to: addDays(from, -1) };
          return { range: prev, counts: countDecisions(days(prev.from, prev.to).flatMap((d) => mockDayEvents(d, today))) };
        })();

  const careful = Math.round(counts.Careful * HOURS_PER_EVENT.Careful * 10) / 10;
  const leave = Math.round(counts.Leave * HOURS_PER_EVENT.Leave * 10) / 10;
  const hours = { Stay: Math.round((range.length * 24 - careful - leave) * 10) / 10, Careful: careful, Leave: leave };

  const byType = new Map<PollutionClass, HistoryEvent[]>();
  alerts.forEach((e) => byType.set(e.type, [...(byType.get(e.type) ?? []), e]));
  const top_types = [...byType.entries()]
    .map(([type, list]) => {
      const sources = list.map((e) => e.likely_source).filter((x) => x !== null);
      const likely_source = sources.length ? sources.sort((a, b) => sources.filter((x) => x === b).length - sources.filter((x) => x === a).length)[0] : null;
      return { type, count: list.length, likely_source };
    })
    .sort((a, b) => b.count - a.count);

  const time_of_day: Record<TimeOfDay, number> = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  alerts.forEach((e) => time_of_day[timeOfDay(e.started_at)]++);

  const byMonth = period === 'year' || period === 'all';
  const starts = byMonth ? [...new Set(range.map((d) => `${d.slice(0, 7)}-01`))] : range;
  const items = starts.map((start) => ({ start, ...alertCounts(alerts.filter((e) => e.started_at.startsWith(byMonth ? start.slice(0, 7) : start))) }));

  const worst_days = range
    .map((date) => ({ date, list: alerts.filter((e) => e.started_at.startsWith(date)) }))
    .filter((d) => d.list.length > 0)
    .map(({ date, list }) => {
      const sorted = [...list].sort((a, b) => Number(b.decision === 'Leave') - Number(a.decision === 'Leave') || b.started_at.localeCompare(a.started_at));
      return { date, counts: alertCounts(list), event: sorted[0] };
    })
    .sort((a, b) => b.counts.Leave - a.counts.Leave || b.counts.Careful - a.counts.Careful || b.date.localeCompare(a.date))
    .slice(0, 3);

  const shown = period === 'day' ? events : byMonth ? alerts.filter((e) => e.decision === 'Leave') : alerts;

  return Promise.resolve({
    period,
    range: { from, to },
    devices: JSON.parse(JSON.stringify(SUMMARY_EXAMPLE.devices)),
    counts,
    previous,
    hours,
    top_types,
    time_of_day,
    buckets: { unit: byMonth ? 'month' : 'day', items },
    worst_days,
    events: [...shown].reverse().slice(0, MAX_EVENTS),
    simulated: true,
  });
}
