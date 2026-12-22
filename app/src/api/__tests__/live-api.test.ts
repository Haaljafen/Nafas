/**
 * The app's real client (EXPO_PUBLIC_USE_MOCK=false) against a running Nafas API (#39).
 * It calls the same functions the screens call, and compares every response with its file in contract/api-examples.
 *
 * Skipped unless NAFAS_LIVE_API is set, so `npm test` still needs no backend:
 *   (start the API, e.g. uvicorn on :8001 with MySQL and Redis from docker compose, JWT_SECRET set)
 *   NAFAS_LIVE_API=http://localhost:8001 npm test -- live-api
 * It leaves a user `live-*@example.com` and a device `live-*` in that database.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';

import * as api from '@/api';
import { apiConfig } from '@/api/config';

jest.mock('@/api/config', () => ({ apiConfig: jest.fn() }));

const BASE = (process.env.NAFAS_LIVE_API ?? '').replace(/\/+$/, '');
const EXAMPLES = path.resolve(__dirname, '../../../../contract/api-examples');
const example = (file: string) => JSON.parse(fs.readFileSync(path.join(EXAMPLES, `${file}.json`), 'utf8'));

const kind = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

/** Same keys everywhere, same JSON types; a null in the example (or a path in `nullable`) may be null or text. */
function shapeProblems(actual: any, expected: any, where: string, nullable: string[]): string[] {
  const p = where.replace(/\[\d+\]/g, '');
  if (actual === null && nullable.includes(p)) return [];
  if (expected !== null && typeof expected === 'object' && !Array.isArray(expected)) {
    if (kind(actual) !== 'object') return [`${p}: expected an object, got ${JSON.stringify(actual)}`];
    const missing = Object.keys(expected).filter((k) => !(k in actual));
    const extra = Object.keys(actual).filter((k) => !(k in expected));
    return [
      ...(missing.length || extra.length ? [`${p}: missing [${missing}] unexpected [${extra}]`] : []),
      ...Object.keys(expected).filter((k) => k in actual).flatMap((k) => shapeProblems(actual[k], expected[k], `${where}.${k}`, nullable)),
    ];
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return [`${p}: expected a list`];
    return expected.length ? actual.flatMap((item, i) => shapeProblems(item, expected[0], `${where}[${i}]`, nullable)) : [];
  }
  if (expected === null) return actual === null || typeof actual === 'string' || kind(actual) === 'object' ? [] : [`${p}: expected null or text, got ${JSON.stringify(actual)}`];
  return kind(actual) === kind(expected) ? [] : [`${p}: expected ${kind(expected)}, got ${JSON.stringify(actual)}`];
}

function expectShape(actual: unknown, file: string, nullable: string[] = []) {
  expect(shapeProblems(actual, example(file), '$', nullable)).toEqual([]);
}

/**
 * jest-expo's fetch needs the phone's native networking, which does not exist here. This stand-in speaks plain HTTP to
 * the local API with the parts of fetch that src/api/http.ts uses (method, headers, body, signal, ok, status, json).
 */
function nodeFetch(url: string, init: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method: init.method, headers: init.headers, signal: init.signal }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        const status = res.statusCode ?? 0;
        resolve({ ok: status >= 200 && status < 300, status, text: async () => text, json: async () => JSON.parse(text) });
      });
    });
    req.on('error', reject);
    if (init.body) req.write(init.body);
    req.end();
  });
}

const live = BASE ? describe : describe.skip;

live('the real client against the API', () => {
  const stamp = Date.now();
  const email = `live-${stamp}@example.com`;
  const password = 'correct horse battery';
  const deviceId = `live-${stamp}`;
  let eventId = '';

  beforeAll(() => {
    jest.spyOn(global, 'fetch').mockImplementation(nodeFetch as unknown as typeof fetch);
    jest.mocked(apiConfig).mockReturnValue({ useMock: false, baseUrl: BASE, deviceId });
    api.setAuthToken(null);
  });

  /** What the local bridge does for the simulator: one report in IoTDA's push format, sent to the API. */
  async function report(properties: Record<string, unknown>) {
    const payload = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../contract/payload.schema.json'), 'utf8')).examples[0];
    const service = payload.services[0];
    service.event_time = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    service.properties = { ...service.properties, ...properties };
    const res = await fetch(`${BASE}/ingest/iotda`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource: 'device.property', event: 'report', notify_data: { header: { device_id: deviceId, product_id: 'live' }, body: payload } }),
    });
    expect(res.status).toBe(200);
  }

  it('a wrong password is an ApiError 401', async () => {
    await expect(api.login({ email: 'nobody@example.com', password: 'x'.repeat(8) })).rejects.toMatchObject({ name: 'ApiError', status: 401 });
  });

  it('register returns the session and keeps the token for the next calls', async () => {
    const session = await api.register({ email, password });
    expectShape(session, 'auth-login', ['$.user.condition']);
    expect(session.user.email).toBe(email);
    await expect(api.getSettings()).resolves.toBeDefined(); // would be 401 without the stored token
  });

  it('login with the same account works too', async () => {
    api.setAuthToken(null);
    await expect(api.getSettings()).rejects.toMatchObject({ status: 401 });
    expectShape(await api.login({ email, password }), 'auth-login', ['$.user.condition']);
  });

  it('updateProfile saves the condition and the details, and null clears them', async () => {
    const me = await api.updateProfile({ condition: 'asthma', profile: { for: 'self', severity: 'moderate', triggers: ['dust', 'smoke'], has_reliever: true, notes: null } });
    expectShape(me, 'me');
    expect(me.profile?.triggers).toEqual(['dust', 'smoke']);
    expect((await api.updateProfile({ profile: null })).profile).toBeNull();
  });

  it('addDevice links the device', async () => {
    const device = await api.addDevice({ device_id: deviceId, name: 'Bedroom', mode: 'room' });
    expectShape(device, 'device');
    expect(device).toMatchObject({ id: deviceId, name: 'Bedroom', mode: 'room' });
  });

  it('the state of a device that has not reported is a clear ApiError 404', async () => {
    await expect(api.getDeviceState(deviceId)).rejects.toMatchObject({ status: 404 });
  });

  it('getDeviceState, getDevice and getHistory follow a Leave report', async () => {
    await report({});
    const state = await api.getDeviceState(deviceId);
    expectShape(state, 'device-state', ['$.event_id', '$.likely_source']);
    expect(state).toMatchObject({ decision: 'Leave', type: 'smoke', device: { id: deviceId, name: 'Bedroom', online: true } });
    expect(state.event_id).toMatch(/^evt-\d+$/);
    eventId = state.event_id!;

    expectShape(await api.getDevice(deviceId), 'device');
    const history = await api.getHistory(deviceId);
    expectShape(history, 'history', ['$.events.answer', '$.events.likely_source']);
    expect(history.events.map((e) => e.id)).toContain(eventId);
  });

  it('a Stay report gives the Stay state', async () => {
    await report({ pm25: 6, pm10: 9, pm25_rise: 0, voc: 70, voc_rise: 0, nox: 1, co2: 610 });
    const state = await api.getDeviceState(deviceId);
    expectShape(state, 'device-state-stay', ['$.event_id', '$.likely_source']);
    expect(state.decision).toBe('Stay');
    expect(state.event_id).toBeNull();
  });

  it.each(api.SUMMARY_PERIODS)('getHistorySummary(%s) has the shape of history-summary.json', async (period) => {
    const summary = await api.getHistorySummary(period);
    expectShape(summary, 'history-summary', ['$.previous', '$.top_types.likely_source', '$.events.answer', '$.events.likely_source', '$.worst_days.event.answer', '$.worst_days.event.likely_source']);
    expect(summary.period).toBe(period);
    expect(summary.counts.Leave).toBeGreaterThanOrEqual(1);
  });

  it('sendAnswer saves a label on the current event', async () => {
    const saved = await api.sendAnswer(deviceId, { label: 'smoke', note: 'Bakhoor' });
    expectShape(saved, 'answer', ['$.note']);
    expect(saved).toMatchObject({ device_id: deviceId, label: 'smoke', note: 'Bakhoor', simulated: true });
  });

  it('getEvent returns the detail, with the answer', async () => {
    const event = await api.getEvent(eventId);
    expectShape(event, 'event', ['$.answer', '$.likely_source', '$.user_confirmed']);
    expect(event).toMatchObject({ id: eventId, decision: 'Leave', device: { id: deviceId } });
  });

  it('sendFeedback saves the correction', async () => {
    const feedback = await api.sendFeedback(eventId, { correct: false, label: 'dust' });
    expectShape(feedback, 'feedback', ['$.label']);
    expect(feedback).toMatchObject({ event_id: eventId, correct: false, label: 'dust' });
    expect((await api.getEvent(eventId)).user_confirmed).toBe(false);
  });

  it('acknowledgeAlert ("I\'m OK") says contacts were not told', async () => {
    const ack = await api.acknowledgeAlert(eventId);
    expectShape(ack, 'event-ok');
    expect(ack).toMatchObject({ event_id: eventId, contacts_notified: false });
  });

  it('settings: defaults, then a change that comes back whole', async () => {
    expect(await api.getSettings()).toEqual(example('settings'));
    const changed = await api.updateSettings({ morning_summary: false, night_start: '23:00' });
    expectShape(changed, 'settings');
    expect(changed).toEqual({ ...example('settings'), morning_summary: false, night_start: '23:00' });
  });

  it('contacts: add (pending), list, resend', async () => {
    const added = await api.addContact({ name: 'Mariam', relation: 'other', relation_label: 'Aunt', phone: `+9733${String(stamp).slice(-7)}`, email: null });
    expectShape(added, 'contact');
    expect(added.status).toBe('pending');
    const list = await api.getContacts();
    expectShape(list, 'contacts');
    expect(list.contacts.map((c) => c.id)).toContain(added.id);
    expectShape(await api.resendContactSms(added.id), 'contact');
  });

  it('SOS with no confirmed contact is an ApiError 409 the screen can show', async () => {
    await expect(api.sendSos({ device_id: deviceId })).rejects.toMatchObject({ name: 'ApiError', status: 409 });
  });
});
